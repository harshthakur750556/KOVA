import { NextRequest, NextResponse } from 'next/server';
import { resolveOfficialMusicVideo } from '@/lib/music-backend';

export async function GET(req: NextRequest) {
  const title = (req.nextUrl.searchParams.get('title') || '').trim();
  const artist = (req.nextUrl.searchParams.get('artist') || '').trim();
  const durRaw = Number(req.nextUrl.searchParams.get('duration') || '0');
  const expectedDurationSec = Number.isFinite(durRaw) && durRaw > 20 ? durRaw : undefined;

  if (!title || title.length > 180) {
    return NextResponse.json({ error: 'Provide a valid track title.' }, { status: 400 });
  }

  try {
    const video = await resolveOfficialMusicVideo(title, artist, expectedDurationSec);
    return NextResponse.json({
      ok: true,
      title,
      artist,
      ...video,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Failed to resolve official music video.' },
      { status: 502 },
    );
  }
}
