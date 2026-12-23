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
  const strictSource = req.nextUrl.searchParams.get('strictSource') === '1';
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
  const quality = (req.nextUrl.searchParams.get('quality') || '').trim().toLowerCase();

  if (!title) {
    return NextResponse.json({ ok: false, error: 'Track title is required.' }, { status: 400 });
  }

  try {
    const result = await resolveFullAudioCandidates(title, artist, expectedDurationSec, {
      sourceOrder,
      addonUrls,
      broad,
      preferredSource,
      strictSource,
      bypassCache,
      quality,
    });
    const candidates = Array.isArray(result.directAudioCandidates)
      ? [...result.directAudioCandidates]
      : [];
    if (quality === 'data_saver' && candidates.length > 1) {
      candidates.sort((a, b) => {
        const score = (label = '', url = '') => {
          const hay = `${label} ${url}`.toLowerCase();
          if (hay.includes('96')) return 1;
          if (hay.includes('128')) return 2;
          if (hay.includes('160')) return 3;
          if (hay.includes('192')) return 4;
          if (hay.includes('320')) return 6;
          return 5;
        };
        return score(a.sourceLabel, a.url) - score(b.sourceLabel, b.url);
      });
    }
    const primaryDirect = candidates[0]?.url || result.directAudioUrl;
    return NextResponse.json({
      ok: true,
      directAudioUrl: primaryDirect,
      directAudioCandidates: candidates,
      sourceId: candidates[0]?.sourceId || result.sourceId,
      sourceLabel: candidates[0]?.sourceLabel || result.sourceLabel,
      videoIds: result.videoIds,
      primaryVideoId: result.videoIds[0] || null,
      durationSec: result.durationSec,
      verifiedFull: Boolean(primaryDirect || result.videoIds.length > 0),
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
