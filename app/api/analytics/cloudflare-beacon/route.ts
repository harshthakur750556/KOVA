import { NextRequest, NextResponse } from 'next/server';
import {
  getCloudflareDailySummaries,
  getUtcDayKey,
  hashDailyVisitorKey,
  recordCloudflareDailyVisit,
} from '@/lib/cloudflare-analytics';
import { isScraperUserAgent } from '@/lib/security-shield';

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

  const body = (await req.json().catch(() => null)) as { route?: string } | null;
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

  const summary = recordCloudflareDailyVisit({
    visitorHash,
    route: typeof body?.route === 'string' ? body.route : '/',
    country,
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
  const daysParam = Number(req.nextUrl.searchParams.get('days') || '14');
  const days = Number.isFinite(daysParam) ? Math.max(1, Math.min(31, Math.round(daysParam))) : 14;
  const daily = getCloudflareDailySummaries(days);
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
      note: 'Privacy-preserving UTC-rotating visitor counts (no raw IPs stored). Pair with NEXT_PUBLIC_CF_WEB_ANALYTICS_TOKEN for full Cloudflare Dashboard graphs.',
    },
    { status: 200, headers: { ...CORS_HEADERS, 'Cache-Control': 'private, max-age=30' } },
  );
}
