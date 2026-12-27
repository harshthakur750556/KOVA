import { NextRequest, NextResponse } from 'next/server';
import {
  buildInvertedEventId,
  formatVercelGeoRegion,
  parseUserAgentInfo,
  type WebVitalMetricName,
} from '@/lib/vercel-analytics-bridge';
import { firestoreSetDoc } from '@/lib/server-auth';

export const runtime = 'nodejs';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

const VALID_KINDS = new Set(['pageview', 'event', 'vital']);
const VALID_DEVICES = new Set(['Desktop', 'Mobile', 'Tablet']);
const VALID_VITALS = new Set<WebVitalMetricName>(['LCP', 'INP', 'CLS', 'FCP', 'TTFB']);

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { ok: false, error: 'Invalid analytics payload' },
        { status: 400, headers: CORS_HEADERS },
      );
    }

    const kindRaw = typeof body.kind === 'string' ? body.kind : '';
    if (!VALID_KINDS.has(kindRaw)) {
      return NextResponse.json(
        { ok: false, error: 'Unsupported event kind' },
        { status: 400, headers: CORS_HEADERS },
      );
    }

    const nowMs = Date.now();
    const rawId = typeof body.id === 'string' ? body.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) : '';
    const safeId = /^va_[0-9]{13}_[a-zA-Z0-9_-]{1,12}$/.test(rawId) ? rawId : buildInvertedEventId('va', nowMs);

    const ua = req.headers.get('user-agent') || '';
    const viewportWidthRaw =
      typeof body.viewportWidth === 'number' && Number.isFinite(body.viewportWidth)
        ? Math.max(100, Math.min(12000, Math.round(body.viewportWidth)))
        : 1280;
    const uaInfo = parseUserAgentInfo(ua, viewportWidthRaw);

    const device =
      typeof body.device === 'string' && VALID_DEVICES.has(body.device)
        ? body.device
        : uaInfo.device;
    const os =
      typeof body.os === 'string' && body.os.trim()
        ? body.os.trim().slice(0, 40)
        : uaInfo.os;
    const browser =
      typeof body.browser === 'string' && body.browser.trim()
        ? body.browser.trim().slice(0, 40)
        : uaInfo.browser;

    // Enrich with real Edge Geo headers on both Vercel and Cloudflare Workers
    const fallbackRegion =
      typeof body.region === 'string' && body.region.trim() ? body.region.trim() : 'Global';
    const region = formatVercelGeoRegion(
      {
        city: req.headers.get('x-vercel-ip-city') || req.headers.get('cf-ipcity'),
        region: req.headers.get('x-vercel-ip-country-region') || req.headers.get('cf-region'),
        country: req.headers.get('x-vercel-ip-country') || req.headers.get('cf-ipcountry'),
      },
      fallbackRegion,
    ).slice(0, 80);

    const rawSessionId =
      typeof body.sessionId === 'string' && body.sessionId.trim()
        ? body.sessionId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120)
        : 'ks_anon';
    const sessionId = rawSessionId.length >= 4 ? rawSessionId : 'ks_anon';
    const rawVisitorId =
      typeof body.visitorId === 'string' && body.visitorId.trim()
        ? body.visitorId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120)
        : 'kv_anon';
    const visitorId = rawVisitorId.length >= 4 ? rawVisitorId : 'kv_anon';

    const parsedCreatedMs = typeof body.createdAt === 'string' ? Date.parse(body.createdAt) : NaN;
    const createdAt = Number.isFinite(parsedCreatedMs)
      ? new Date(Math.min(nowMs + 5 * 60_000, Math.max(nowMs - 30 * 86_400_000, parsedCreatedMs))).toISOString()
      : new Date(nowMs).toISOString();

    const payload: Record<string, unknown> = {
      id: safeId,
      kind: kindRaw,
      name:
        typeof body.name === 'string' && body.name.trim()
          ? body.name.trim().slice(0, 80)
          : kindRaw === 'pageview'
            ? 'pageview'
            : 'event',
      route:
        typeof body.route === 'string' && body.route.trim()
          ? body.route.trim().slice(0, 200)
          : '/',
      referrer:
        typeof body.referrer === 'string' && body.referrer.trim()
          ? body.referrer.trim().slice(0, 100)
          : 'Direct',
      device,
      os,
      browser,
      region,
      viewportWidth: viewportWidthRaw,
      sessionId,
      visitorId,
      createdAt,
    };

    if (typeof body.utmSource === 'string' && body.utmSource.trim()) {
      payload.utmSource = body.utmSource.trim().slice(0, 80);
    }
    if (typeof body.utmMedium === 'string' && body.utmMedium.trim()) {
      payload.utmMedium = body.utmMedium.trim().slice(0, 80);
    }
    if (typeof body.utmCampaign === 'string' && body.utmCampaign.trim()) {
      payload.utmCampaign = body.utmCampaign.trim().slice(0, 100);
    }
    if (typeof body.durationMs === 'number' && Number.isFinite(body.durationMs)) {
      payload.durationMs = Math.max(0, Math.min(86_400_000, Math.round(body.durationMs)));
    }
    if (typeof body.vitalName === 'string' && VALID_VITALS.has(body.vitalName as WebVitalMetricName)) {
      payload.vitalName = body.vitalName;
    }
    if (typeof body.vitalValue === 'number' && Number.isFinite(body.vitalValue)) {
      payload.vitalValue = Math.max(0, Math.min(600_000, Number(body.vitalValue.toFixed(3))));
    }
    if (typeof body.propsSummary === 'string' && body.propsSummary.trim()) {
      payload.propsSummary = body.propsSummary.trim().slice(0, 300);
    }

    const authHeader = req.headers.get('authorization') || '';
    const bearerMatch = authHeader.match(/^Bearer\s+(\S+)$/i);
    const idToken = bearerMatch ? bearerMatch[1] : '';
    if (!idToken) {
      return NextResponse.json(
        { ok: true, id: safeId, region, skipped: 'unauthenticated' },
        { status: 202, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } },
      );
    }

    const result = await firestoreSetDoc(`analyticsEvents/${safeId}`, payload, idToken);
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: 'Failed to persist analytics event', status: result.status },
        { status: result.status === 401 || result.status === 403 ? result.status : 502, headers: CORS_HEADERS },
      );
    }

    return NextResponse.json(
      { ok: true, id: safeId, region },
      { status: 200, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Unexpected analytics ingestion error' },
      { status: 500, headers: CORS_HEADERS },
    );
  }
}
