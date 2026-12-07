import { NextRequest, NextResponse } from 'next/server';
import { resolveTrackStreamUrl } from '@/lib/music-backend';

export async function GET(req: NextRequest) {
  const title = (req.nextUrl.searchParams.get('title') || '').trim();
  const artist = (req.nextUrl.searchParams.get('artist') || '').trim();

  if (!title || title.length > 180) {
    return NextResponse.json({ error: 'Provide a valid track title.' }, { status: 400 });
  }

  try {
    const streamUrl = await resolveTrackStreamUrl(title, artist);
    return NextResponse.json({
      ok: Boolean(streamUrl),
      streamUrl,
    });
  } catch {
    return NextResponse.json({ ok: false, streamUrl: null }, { status: 502 });
  }
}
