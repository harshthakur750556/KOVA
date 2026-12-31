import { NextRequest, NextResponse } from 'next/server';
import {
  buildSecurityHeaders,
  evaluateRequestSecurity,
} from '@/lib/security-shield';
import { getUtcDayKey } from '@/lib/cloudflare-analytics';

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isApi = pathname.startsWith('/api/');
  const clientIp =
    req.headers.get('cf-connecting-ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'unknown';

  const result = evaluateRequestSecurity({
    pathname,
    method: req.method,
    userAgent: req.headers.get('user-agent') || '',
    origin: req.headers.get('origin'),
    host: req.headers.get('x-forwarded-host')?.split(',')[0]?.trim() || req.headers.get('host'),
    clientIp,
    hasAuthHeader: Boolean(req.headers.get('authorization')),
  });

  const secHeaders = buildSecurityHeaders(isApi);

  if (!result.allowed) {
    const blockedHeaders: Record<string, string> = {
      ...secHeaders,
      'Cache-Control': 'no-store',
      'X-KOVA-Shield-Reason': result.reason,
    };
    if (result.retryAfterSec) {
      blockedHeaders['Retry-After'] = String(result.retryAfterSec);
    }
    if (result.limit !== undefined) {
      blockedHeaders['X-RateLimit-Limit'] = String(result.limit);
      blockedHeaders['X-RateLimit-Remaining'] = '0';
    }
    return NextResponse.json(
      {
        ok: false,
        error:
          result.reason === 'rate_limited'
            ? 'Too many requests. Please slow down.'
            : 'Automated scraping or disallowed client blocked.',
        reason: result.reason,
      },
      { status: result.status, headers: blockedHeaders },
    );
  }

  const res = NextResponse.next();
  for (const [k, v] of Object.entries(secHeaders)) {
    res.headers.set(k, v);
  }
  res.headers.set('X-KOVA-Day', getUtcDayKey());
  if (result.limit !== undefined && result.remaining !== undefined) {
    res.headers.set('X-RateLimit-Limit', String(result.limit));
    res.headers.set('X-RateLimit-Remaining', String(result.remaining));
  }
  return res;
}

export const config = {
  matcher: [
    '/api/:path*',
    '/auth/:path*',
    '/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-touch-icon.png|pwa-|covers/|assets/|robots.txt|manifest.webmanifest|sw.js).*)',
  ],
};
