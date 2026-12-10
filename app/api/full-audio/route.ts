import { NextRequest, NextResponse } from 'next/server';
import { resolveFullAudioCandidates } from '@/lib/music-backend';
import { sanitizeAddonUrl } from '@/lib/sources-config';
import type { AudioSourceId } from '@/lib/types';

const ALLOWED_SOURCE_IDS = new Set<AudioSourceId>([
  'jiosaavn',
  'saavn_mirror',
  'audius',
  'invidious',
  'piped',
  'jamendo',
  'youtube_music',
]);

export async function GET(req: NextRequest) {
  const title = (req.nextUrl.searchParams.get('title') || '').trim().slice(0, 180);
  const artist = (req.nextUrl.searchParams.get('artist') || '').trim().slice(0, 140);
  const durRaw = Number(req.nextUrl.searchParams.get('duration') || '0');
  const expectedDurationSec = Number.isFinite(durRaw) && durRaw > 20 ? durRaw : undefined;

  const orderRaw = (req.nextUrl.searchParams.get('order') || '').trim();
  const sourceOrder = orderRaw
    ? orderRaw
        .split(',')
        .map((s) => s.trim() as AudioSourceId)
        .filter((s) => ALLOWED_SOURCE_IDS.has(s))
    : undefined;

  const preferredRaw = (req.nextUrl.searchParams.get('preferredSource') || '').trim() as AudioSourceId;
  const preferredSource = ALLOWED_SOURCE_IDS.has(preferredRaw) ? preferredRaw : undefined;
  const bypassCache = req.nextUrl.searchParams.get('bypassCache') === '1';

  const addonsRaw = (req.nextUrl.searchParams.get('addons') || '').trim();
  const addonUrls = addonsRaw
    ? addonsRaw
        .split(',')
        .map((u) => sanitizeAddonUrl(u))
        .filter((u): u is string => Boolean(u))
        .slice(0, 4)
    : undefined;

  const broad = req.nextUrl.searchParams.get('broad') === '1';

  if (!title) {
    return NextResponse.json({ ok: false, error: 'Track title is required.' }, { status: 400 });
  }

  try {
    const result = await resolveFullAudioCandidates(title, artist, expectedDurationSec, {
      sourceOrder,
      addonUrls,
      broad,
      preferredSource,
      bypassCache,
    });
    return NextResponse.json({
      ok: true,
      directAudioUrl: result.directAudioUrl,
      directAudioCandidates: result.directAudioCandidates,
      sourceId: result.sourceId,
      sourceLabel: result.sourceLabel,
      videoIds: result.videoIds,
      primaryVideoId: result.videoIds[0] || null,
      durationSec: result.durationSec,
      verifiedFull: Boolean(result.directAudioUrl || result.videoIds.length > 0),
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        directAudioUrl: null,
        directAudioCandidates: [],
        sourceId: null,
        sourceLabel: null,
        videoIds: [],
        primaryVideoId: null,
        durationSec: null,
        verifiedFull: false,
      },
      { status: 502 },
    );
  }
}
