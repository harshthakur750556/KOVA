import { NextRequest, NextResponse } from 'next/server';

const ALLOWED_AUDIO_HOSTS = [
  'p.scdn.co',
  'audio-ssl.itunes.apple.com',
  'video-ssl.itunes.apple.com',
];

function isAllowedMediaHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (ALLOWED_AUDIO_HOSTS.includes(h)) return true;
  if (h.endsWith('.dzcdn.net')) return true;
  return false;
}

export async function GET(req: NextRequest) {
  const rawUrl = (req.nextUrl.searchParams.get('url') || '').trim();
  if (!rawUrl || rawUrl.length > 1200) {
    return NextResponse.json({ error: 'Missing media url.' }, { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return NextResponse.json({ error: 'Invalid media url.' }, { status: 400 });
  }

  if (parsed.protocol !== 'https:' || !isAllowedMediaHost(parsed.hostname)) {
    return NextResponse.json({ error: 'Unsupported media host.' }, { status: 403 });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const upstream = await fetch(parsed.toString(), {
      signal: controller.signal,
      headers: {
        'User-Agent': 'KOVA-Audio-Engine/1.0',
      },
    });
    if (!upstream.ok) {
      return NextResponse.json({ error: 'Upstream stream unavailable.' }, { status: 502 });
    }

    const contentType = upstream.headers.get('content-type') || 'audio/mpeg';
    const body = await upstream.arrayBuffer();

    return new NextResponse(body, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=3600',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Failed to proxy media stream.' }, { status: 502 });
  } finally {
    clearTimeout(timer);
  }
}
