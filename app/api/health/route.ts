import { NextRequest, NextResponse } from 'next/server';
import { detectServerHostingTarget } from '@/lib/hosting';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

export async function GET(req: NextRequest) {
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || req.nextUrl.host || '';
  const hosting = detectServerHostingTarget(process.env, host, req.headers);

  return NextResponse.json(
    {
      ok: true,
      service: 'kova',
      hosting,
      host,
      runtime:
        hosting === 'cloudflare'
          ? 'cloudflare-workers'
          : hosting === 'vercel'
            ? 'vercel-edge'
            : hosting === 'local'
              ? 'local-dev'
              : 'google-ai-studio',
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: CORS_HEADERS,
    },
  );
}
