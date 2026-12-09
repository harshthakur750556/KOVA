import { NextRequest, NextResponse } from 'next/server';
import { fetchAlbumTracksLive } from '@/lib/music-backend';

export async function GET(req: NextRequest) {
  const albumId = (req.nextUrl.searchParams.get('id') || '').trim();
  const title = (req.nextUrl.searchParams.get('title') || '').trim();
  const artist = (req.nextUrl.searchParams.get('artist') || '').trim();
  const coverUrl = (req.nextUrl.searchParams.get('coverUrl') || '').trim();

  if (!albumId && !title) {
    return NextResponse.json({ ok: false, error: 'Missing album identifier.' }, { status: 400 });
  }

  try {
    const tracks = await fetchAlbumTracksLive({ albumId, title, artist, coverUrl });
    return NextResponse.json({ ok: true, count: tracks.length, tracks });
  } catch {
    return NextResponse.json({ ok: false, error: 'Failed to resolve album tracklist.', tracks: [] }, { status: 502 });
  }
}
