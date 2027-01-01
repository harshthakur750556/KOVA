import { NextRequest, NextResponse } from 'next/server';
import {
  getCloudflareBeaconMeta,
  getCloudflareDailySummaries,
  getUtcDayKey,
  hashDailyVisitorKey,
  recordCloudflareDailyVisit,
} from '@/lib/cloudflare-analytics';
import { isScraperUserAgent } from '@/lib/security-shield';
import { normalizeReferrerHost, parseUserAgentInfo } from '@/lib/vercel-analytics-bridge';

export const runtime = 'nodejs';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  const ua = req.headers.get('user-agent') || '';
  if (isScraperUserAgent(ua)) {
    return NextResponse.json(
      { ok: false, ignored: 'bot' },
      { status: 202, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } },
    );
  }

  const body = (await req.json().catch(() => null)) as {
    route?: string;
    referrer?: string;
    viewportWidth?: number;
  } | null;

  const ip =
    req.headers.get('cf-connecting-ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'anon';
  const country = req.headers.get('cf-ipcountry') || req.headers.get('x-vercel-ip-country') || 'XX';
  const dayKey = getUtcDayKey();
  const visitorHash = hashDailyVisitorKey({
    ip,
    userAgent: ua,
    dayKey,
    salt: process.env.CF_VISITOR_HASH_SALT || 'kova_cf_v1',
  });

  const viewportWidth =
    typeof body?.viewportWidth === 'number' && Number.isFinite(body.viewportWidth)
      ? Math.max(100, Math.min(12000, Math.round(body.viewportWidth)))
      : 1280;
  const uaInfo = parseUserAgentInfo(ua, viewportWidth);
  const currentHost = req.headers.get('x-forwarded-host') || req.headers.get('host') || undefined;
  const referrer = normalizeReferrerHost(
    typeof body?.referrer === 'string' ? body.referrer : req.headers.get('referer'),
    currentHost,
  );

  const summary = recordCloudflareDailyVisit({
    visitorHash,
    route: typeof body?.route === 'string' ? body.route : '/',
    country,
    device: uaInfo.device,
    os: uaInfo.os,
    browser: uaInfo.browser,
    referrer,
  });

  return NextResponse.json(
    {
      ok: true,
      day: summary.day,
      uniqueVisitors: summary.uniqueVisitors,
      pageviews: summary.pageviews,
      cfRay: req.headers.get('cf-ray') ? 'present' : 'none',
    },
    { status: 200, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } },
  );
}

export async function GET(req: NextRequest) {
  const daysParam = Number(req.nextUrl.searchParams.get('days') || '30');
  const days = Number.isFinite(daysParam) ? Math.max(1, Math.min(366, Math.round(daysParam))) : 30;
  const daily = getCloudflareDailySummaries(days);
  const meta = getCloudflareBeaconMeta();
  const todayKey = getUtcDayKey();
  const today = daily.find((d) => d.day === todayKey) || {
    day: todayKey,
    uniqueVisitors: 0,
    pageviews: 0,
    countries: {},
    routes: {},
  };

  return NextResponse.json(
    {
      ok: true,
      source: 'cloudflare_daily_visitors',
      today,
      daily,
      meta,
      hostedSince:
        process.env.KOVA_HOSTED_SINCE || process.env.NEXT_PUBLIC_KOVA_HOSTED_SINCE || meta.firstSeenDay,
      note: 'Privacy-preserving UTC-rotating visitor counts (no raw IPs stored). Pair with NEXT_PUBLIC_CF_WEB_ANALYTICS_TOKEN for full Cloudflare Dashboard graphs.',
    },
    { status: 200, headers: { ...CORS_HEADERS, 'Cache-Control': 'private, max-age=30' } },
  );
}
