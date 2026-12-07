import { NextRequest, NextResponse } from 'next/server';
import { resolveFullAudioCandidates } from '@/lib/music-backend';

export async function GET(req: NextRequest) {
  const title = (req.nextUrl.searchParams.get('title') || '').trim().slice(0, 180);
  const artist = (req.nextUrl.searchParams.get('artist') || '').trim().slice(0, 140);

  if (!title) {
    return NextResponse.json({ ok: false, error: 'Track title is required.' }, { status: 400 });
  }

  try {
    const result = await resolveFullAudioCandidates(title, artist);
    return NextResponse.json({
      ok: true,
      videoIds: result.videoIds,
      primaryVideoId: result.videoIds[0] || null,
      durationSec: result.durationSec,
    });
  } catch {
    return NextResponse.json({ ok: false, videoIds: [], primaryVideoId: null, durationSec: null }, { status: 502 });
  }
}
