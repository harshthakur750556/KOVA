import { NextRequest, NextResponse } from 'next/server';
import { fetchLiveCatalogFeed } from '@/lib/music-backend';

export async function GET(req: NextRequest) {
  const category = (req.nextUrl.searchParams.get('category') || 'all').trim().toLowerCase();
  try {
    const feed = await fetchLiveCatalogFeed(category);
    return NextResponse.json({
      ok: true,
      category,
      source: 'live_backend',
      count: feed.tracks.length,
      defaultPlaylist: feed.defaultPlaylist,
      defaultPlaylistTracks: feed.defaultPlaylistTracks,
      trending: feed.trending,
      featured: feed.featured,
      tracks: feed.tracks,
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: 'Failed to retrieve live catalog from backend.',
        defaultPlaylist: null,
        defaultPlaylistTracks: [],
        tracks: [],
        trending: [],
        featured: [],
      },
      { status: 502 },
    );
  }
}
