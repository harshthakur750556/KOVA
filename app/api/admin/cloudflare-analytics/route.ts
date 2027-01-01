import { NextRequest, NextResponse } from 'next/server';
import {
  getCloudflareBeaconMeta,
  getCloudflareBeaconToken,
  getCloudflareDailySummaries,
  getUtcDayKey,
} from '@/lib/cloudflare-analytics';
import { canAccessAdmin, isCreatorAccount } from '@/lib/rbac';
import { verifyFirebaseRequest } from '@/lib/server-auth';

export const runtime = 'nodejs';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

interface CloudflareZoneDay {
  date: string;
  requests: number;
  pageViews: number;
  uniques: number;
  bytes: number;
}

export async function GET(req: NextRequest) {
  const session = await verifyFirebaseRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401, headers: CORS_HEADERS });
  }
  if (!canAccessAdmin(session.role) || !isCreatorAccount(session.email, session.emailVerified)) {
    return NextResponse.json({ error: 'Forbidden — Creator access only' }, { status: 403, headers: CORS_HEADERS });
  }

  const beaconToken = getCloudflareBeaconToken();
  const hasBeaconToken = Boolean(beaconToken);
  const apiToken = (process.env.CLOUDFLARE_API_TOKEN || '').trim();
  const zoneId = (process.env.CLOUDFLARE_ZONE_ID || '').trim();
  const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const hasApiToken = Boolean(apiToken);
  const hasZoneId = Boolean(zoneId);

  const missingEnvVars: string[] = [];
  if (!hasBeaconToken) missingEnvVars.push('NEXT_PUBLIC_CF_WEB_ANALYTICS_TOKEN');
  if (!hasApiToken) missingEnvVars.push('CLOUDFLARE_API_TOKEN');
  if (!hasZoneId) missingEnvVars.push('CLOUDFLARE_ZONE_ID');

  let cloudflareApiConnected = false;
  let apiError: string | null = null;
  let zoneDays: CloudflareZoneDay[] = [];

  if (hasApiToken && hasZoneId) {
    try {
      const endDate = new Date();
      const startDate = new Date(endDate.getTime() - 89 * 24 * 60 * 60 * 1000);
      const startStr = startDate.toISOString().slice(0, 10);
      const endStr = endDate.toISOString().slice(0, 10);
      const query = `
        query ($zoneTag: string, $start: Date, $end: Date) {
          viewer {
            zones(filter: { zoneTag: $zoneTag }) {
              httpRequests1dGroups(
                limit: 90
                orderBy: [date_DESC]
                filter: { date_geq: $start, date_leq: $end }
              ) {
                dimensions { date }
                sum { requests pageViews bytes }
                uniq { uniques }
              }
            }
          }
        }
      `;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      const res = await fetch('https://api.cloudflare.com/client/v4/graphql', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query,
          variables: { zoneTag: zoneId, start: startStr, end: endStr },
        }),
        signal: controller.signal,
        cache: 'no-store',
      });
      clearTimeout(timer);

      if (res.ok) {
        const json = (await res.json()) as {
          errors?: Array<{ message?: string }>;
          data?: {
            viewer?: {
              zones?: Array<{
                httpRequests1dGroups?: Array<{
                  dimensions?: { date?: string };
                  sum?: { requests?: number; pageViews?: number; bytes?: number };
                  uniq?: { uniques?: number };
                }>;
              }>;
            };
          };
        };

        if (json.errors && json.errors.length > 0) {
          apiError = json.errors[0]?.message || 'Cloudflare GraphQL API returned an error.';
        } else {
          const groups = json.data?.viewer?.zones?.[0]?.httpRequests1dGroups || [];
          zoneDays = groups
            .filter((g) => Boolean(g.dimensions?.date))
            .map((g) => ({
              date: g.dimensions!.date!,
              requests: Number(g.sum?.requests || 0),
              pageViews: Number(g.sum?.pageViews || 0),
              uniques: Number(g.uniq?.uniques || 0),
              bytes: Number(g.sum?.bytes || 0),
            }));
          cloudflareApiConnected = true;
        }
      } else {
        apiError = `Cloudflare GraphQL API returned HTTP ${res.status}. Verify CLOUDFLARE_API_TOKEN and CLOUDFLARE_ZONE_ID.`;
      }
    } catch (err) {
      apiError =
        err instanceof Error && err.name === 'AbortError'
          ? 'Cloudflare GraphQL API request timed out.'
          : 'Unable to reach Cloudflare GraphQL API from this environment.';
    }
  }

  const daily = getCloudflareDailySummaries(366);
  const beaconMeta = getCloudflareBeaconMeta();
  const todayKey = getUtcDayKey();
  const today = daily.find((d) => d.day === todayKey) || {
    day: todayKey,
    uniqueVisitors: 0,
    pageviews: 0,
    countries: {},
    routes: {},
  };

  const hostedSince =
    process.env.KOVA_HOSTED_SINCE ||
    process.env.NEXT_PUBLIC_KOVA_HOSTED_SINCE ||
    beaconMeta.firstSeenDay ||
    null;

  return NextResponse.json(
    {
      ok: true,
      hasBeaconToken,
      hasApiToken,
      hasZoneId,
      hasAccountId: Boolean(accountId),
      cloudflareApiConnected,
      missingEnvVars,
      apiError,
      source: cloudflareApiConnected
        ? 'cloudflare_graphql_plus_beacon'
        : 'cloudflare_daily_beacon',
      today,
      daily,
      zoneDays,
      hostedSince,
      checkedAt: new Date().toISOString(),
    },
    { status: 200, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } },
  );
}
