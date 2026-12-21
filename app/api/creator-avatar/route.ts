import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const DEFAULT_CREATOR_HANDLE = process.env.GITHUB_CREATOR_HANDLE || 'harshthakur750556';

export async function GET() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`https://github.com/${encodeURIComponent(DEFAULT_CREATOR_HANDLE)}.png?size=256`, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'KOVA-App/2.0',
      },
      next: { revalidate: 3600 },
    });
    clearTimeout(timer);

    if (res.ok && res.body) {
      const contentType = res.headers.get('content-type') || 'image/png';
      const bytes = await res.arrayBuffer();
      return new NextResponse(bytes, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Cache-Control': 'public, max-age=3600, s-maxage=3600',
        },
      });
    }
  } catch {
    // Fallback below
  }

  return NextResponse.json({ ok: false }, { status: 404 });
}
