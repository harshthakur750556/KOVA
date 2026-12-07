import { NextRequest, NextResponse } from 'next/server';
import { searchRealMusicBackend } from '@/lib/music-backend';

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') || '').trim();
  const limit = Math.max(1, Math.min(30, Number(req.nextUrl.searchParams.get('limit') || 20)));

  if (!q || q.length > 160) {
    return NextResponse.json({ ok: true, query: q, tracks: [] });
  }

  try {
    const tracks = await searchRealMusicBackend(q, limit);
    return NextResponse.json({
      ok: true,
      query: q,
      count: tracks.length,
      tracks,
    });
  } catch {
    return NextResponse.json({ ok: false, error: 'Backend search failed.', tracks: [] }, { status: 502 });
  }
}
