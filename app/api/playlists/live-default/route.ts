import { NextRequest, NextResponse } from 'next/server';
import {
  DEFAULT_SPOTIFY_PLAYLIST_ID,
  DEFAULT_SPOTIFY_PLAYLIST_URL,
  fetchSpotifyPublicPlaylist,
} from '@/lib/music-backend';

export async function GET(req: NextRequest) {
  const fresh = req.nextUrl.searchParams.get('fresh') === '1';
  const customUrl = (req.nextUrl.searchParams.get('url') || '').trim();
  const target = customUrl || DEFAULT_SPOTIFY_PLAYLIST_ID;

  try {
    const result = await fetchSpotifyPublicPlaylist(target, {
      isDefaultSet: !customUrl,
      enrichTopArtwork: 16,
      bypassCache: fresh,
    });

    if (!result) {
      return NextResponse.json(
        { ok: false, error: 'Unable to fetch Spotify playlist right now.' },
        { status: 502 },
      );
    }

    return NextResponse.json(
      {
        ok: true,
        syncedAt: new Date().toISOString(),
        sourceUrl: customUrl || DEFAULT_SPOTIFY_PLAYLIST_URL,
        playlist: result.playlist,
        tracks: result.tracks,
      },
      {
        headers: {
          'Cache-Control': fresh ? 'no-store' : 'public, max-age=60',
        },
      },
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Live Spotify playlist sync failed.' },
      { status: 502 },
    );
  }
}
