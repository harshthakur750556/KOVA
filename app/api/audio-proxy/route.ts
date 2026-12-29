import { NextRequest, NextResponse } from 'next/server';

const ALLOWED_EXACT_HOSTS = new Set([
  'p.scdn.co',
  'audio-ssl.itunes.apple.com',
  'video-ssl.itunes.apple.com',
  'discoveryprovider.audius.co',
  'api.audius.co',
]);

function isPrivateOrLocalHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h.startsWith('10.') ||
    h.startsWith('192.168.') ||
    h.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
    h.startsWith('fc') ||
    h.startsWith('fd')
  ) {
    return true;
  }
  return false;
}

function isAllowedMediaHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (isPrivateOrLocalHost(h)) return false;
  if (ALLOWED_EXACT_HOSTS.has(h)) return true;
  if (h.endsWith('.dzcdn.net')) return true;
  if (h === 'saavncdn.com' || h.endsWith('.saavncdn.com') || h.endsWith('.saavncdn.net')) return true;
  if (h === 'jiosaavn.com' || h.endsWith('.jiosaavn.com') || h === 'saavn.com' || h.endsWith('.saavn.com')) return true;
  if (h === 'jamendo.com' || h.endsWith('.jamendo.com')) return true;
  if (h.endsWith('.cloudfront.net') || h.endsWith('.akamaized.net')) return true;
  if (
    h.endsWith('.audius.co') ||
    h.endsWith('.audius.org') ||
    h.includes('creatornode') ||
    h.endsWith('.r2.cloudflarestorage.com') ||
    h.endsWith('.cloudflarestorage.com')
  ) {
    return true;
  }
  if (h === 'archive.org' || h.endsWith('.archive.org')) return true;
  if (h === 'cf-preview-media.sndcdn.com') return false;
  if (h.endsWith('.sndcdn.com') || h.endsWith('.soundcloud.cloud')) return true;
  if (h.endsWith('.googlevideo.com')) return true;
  if (h.includes('piped') || h.includes('invidious')) return true;
  return false;
}

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function handleProxyRequest(req: NextRequest, method: 'GET' | 'HEAD') {
  const rawUrl = (req.nextUrl.searchParams.get('url') || '').trim();
  if (!rawUrl || rawUrl.length > 2000) {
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

  // Connect-only abort timer: cleared immediately once response headers arrive so streaming never cuts mid-track!
  const connectController = new AbortController();
  const connectTimer = setTimeout(() => connectController.abort(), 12000);
  try {
    const reqHeaders: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 KOVA-Audio-Engine/2.2',
      Accept: '*/*',
      Connection: 'keep-alive',
    };
    const rangeHeader = req.headers.get('range');
    if (rangeHeader) {
      reqHeaders.Range = rangeHeader;
    }
    const ifRangeHeader = req.headers.get('if-range');
    if (ifRangeHeader) {
      reqHeaders['If-Range'] = ifRangeHeader;
    }

    const upstream = await fetch(parsed.toString(), {
      method,
      signal: connectController.signal,
      headers: reqHeaders,
      redirect: 'follow',
      cache: 'no-store',
    });
    clearTimeout(connectTimer);

    if (!upstream.ok && upstream.status !== 206) {
      return NextResponse.json({ error: 'Upstream stream unavailable.' }, { status: 502 });
    }

    // Re-check final redirect target against SSRF
    try {
      const finalUrl = new URL(upstream.url || parsed.toString());
      if (finalUrl.protocol !== 'https:' || isPrivateOrLocalHost(finalUrl.hostname)) {
        return NextResponse.json({ error: 'Disallowed redirect host.' }, { status: 403 });
      }
    } catch {
      /* ignore */
    }

    const headers = new Headers();
    headers.set('Content-Type', upstream.headers.get('content-type') || 'audio/mp4');
    headers.set('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
    headers.set('Cache-Control', 'public, max-age=3600');
    headers.set('X-Accel-Buffering', 'no');
    headers.set('Access-Control-Allow-Origin', '*');
    headers.set('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges, Content-Type, ETag');

    const contentRange = upstream.headers.get('content-range');
    if (contentRange) headers.set('Content-Range', contentRange);
    const contentLength = upstream.headers.get('content-length');
    if (contentLength) headers.set('Content-Length', contentLength);
    const etag = upstream.headers.get('etag');
    if (etag) headers.set('ETag', etag);

    return new NextResponse(method === 'HEAD' ? null : upstream.body, {
      status: upstream.status === 206 ? 206 : 200,
      headers,
    });
  } catch {
    clearTimeout(connectTimer);
    return NextResponse.json({ error: 'Failed to proxy media stream.' }, { status: 502 });
  }
}

export async function GET(req: NextRequest) {
  return handleProxyRequest(req, 'GET');
}

export async function HEAD(req: NextRequest) {
  return handleProxyRequest(req, 'HEAD');
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Range, Content-Type',
    },
  });
}
