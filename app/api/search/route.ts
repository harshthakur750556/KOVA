import { NextRequest, NextResponse } from 'next/server';
import { searchFullMusicEcosystem } from '@/lib/music-backend';

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') || '').trim();
  const limit = Math.max(1, Math.min(30, Number(req.nextUrl.searchParams.get('limit') || 20)));

  if (!q || q.length > 160) {
    return NextResponse.json({ ok: true, query: q, tracks: [], artists: [], albums: [] });
  }

  try {
    const result = await searchFullMusicEcosystem(q, limit);
    return NextResponse.json({
      ok: true,
      query: q,
      count: result.tracks.length,
      tracks: result.tracks,
      artists: result.artists,
      albums: result.albums,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Backend search failed.', tracks: [], artists: [], albums: [] },
      { status: 502 },
    );
  }
}
