import { NextRequest, NextResponse } from 'next/server';
import {
  fetchDiscoverFeed,
  fetchDiscoverTopArtistsRanking,
  fetchHomeMusicHub,
  fetchLiveCatalogFeed,
  fetchLiveDiscoverGenres,
} from '@/lib/music-backend';

export async function GET(req: NextRequest) {
  const category = (req.nextUrl.searchParams.get('category') || 'all').trim().toLowerCase();
  const forceRefresh = req.nextUrl.searchParams.get('fresh') === '1';

  try {
    if (category === 'home') {
      const hub = await fetchHomeMusicHub(forceRefresh);
      return NextResponse.json({
        ok: true,
        category: 'home',
        source: 'multi_service_scraper',
        ...hub,
      });
    }

    if (category === 'discover_genres') {
      const genres = await fetchLiveDiscoverGenres();
      return NextResponse.json({ ok: true, genres });
    }

    if (category === 'discover_rankings') {
      const limit = Math.min(12, Math.max(4, Number(req.nextUrl.searchParams.get('limit') || '10') || 10));
      const rankings = await fetchDiscoverTopArtistsRanking(limit, forceRefresh);
      return NextResponse.json({
        ok: true,
        category: 'discover_rankings',
        year: rankings[0]?.year || new Date().getFullYear(),
        rankings,
      });
    }

    if (category === 'discover') {
      const genreId = req.nextUrl.searchParams.get('genreId') || '0';
      const genreLabel = req.nextUrl.searchParams.get('genreLabel') || 'Global Top';
      const vibeQuery = req.nextUrl.searchParams.get('vibe') || '';
      const offset = Math.max(0, Number(req.nextUrl.searchParams.get('offset') || '0') || 0);
      const limit = Math.min(40, Math.max(12, Number(req.nextUrl.searchParams.get('limit') || '24') || 24));
      const feed = await fetchDiscoverFeed({ genreId, genreLabel, vibeQuery, offset, limit });
      return NextResponse.json({
        ok: true,
        category: 'discover',
        genreId,
        genreLabel,
        vibe: vibeQuery,
        offset,
        ...feed,
      });
    }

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
        latestReleases: [],
        topArtists: [],
        featuredAlbums: [],
        sources: [],
      },
      { status: 502 },
    );
  }
}
