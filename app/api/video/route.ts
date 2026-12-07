import { NextRequest, NextResponse } from 'next/server';
import { resolveOfficialMusicVideo } from '@/lib/music-backend';

export async function GET(req: NextRequest) {
  const title = (req.nextUrl.searchParams.get('title') || '').trim();
  const artist = (req.nextUrl.searchParams.get('artist') || '').trim();

  if (!title || title.length > 180) {
    return NextResponse.json({ error: 'Provide a valid track title.' }, { status: 400 });
  }

  try {
    const video = await resolveOfficialMusicVideo(title, artist);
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
