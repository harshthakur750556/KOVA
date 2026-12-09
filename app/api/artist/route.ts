import { NextRequest, NextResponse } from 'next/server';
import { fetchArtistPageData } from '@/lib/music-backend';

export async function GET(req: NextRequest) {
  const name = (req.nextUrl.searchParams.get('name') || '').trim();
  const id = (req.nextUrl.searchParams.get('id') || '').trim() || undefined;

  if (!name) {
    return NextResponse.json({ ok: false, error: 'Missing artist name.' }, { status: 400 });
  }

  try {
    const data = await fetchArtistPageData({ name, artistId: id });
    return NextResponse.json({ ok: true, ...data });
  } catch {
    return NextResponse.json({ ok: false, error: 'Failed to load synced artist catalog.' }, { status: 502 });
  }
}
