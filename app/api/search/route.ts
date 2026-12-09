import { NextRequest, NextResponse } from 'next/server';
import { searchFullMusicEcosystem } from '@/lib/music-backend';
import type { SearchMode } from '@/lib/search-engine';

const VALID_MODES = new Set<SearchMode>(['all', 'songs', 'artists', 'albums']);

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') || '').trim();
  const limit = Math.max(1, Math.min(36, Number(req.nextUrl.searchParams.get('limit') || 24)));
  const rawMode = (req.nextUrl.searchParams.get('mode') || 'all').toLowerCase() as SearchMode;
  const mode: SearchMode = VALID_MODES.has(rawMode) ? rawMode : 'all';

  if (!q || q.length > 160) {
    return NextResponse.json({ ok: true, query: q, mode, tracks: [], artists: [], albums: [] });
  }

  try {
    const result = await searchFullMusicEcosystem(q, limit, mode);
    return NextResponse.json({
      ok: true,
      query: q,
      mode,
      count: result.tracks.length,
      tracks: result.tracks,
      artists: result.artists,
      albums: result.albums,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Backend search failed.', mode, tracks: [], artists: [], albums: [] },
      { status: 502 },
    );
  }
}
