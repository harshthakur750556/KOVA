import { NextRequest, NextResponse } from 'next/server';
import { resolveFullAudioCandidates } from '@/lib/music-backend';
import { sanitizeAddonUrl } from '@/lib/sources-config';
import type { AudioSourceId } from '@/lib/types';

const ALLOWED_SOURCE_IDS = new Set<AudioSourceId>([
  'jiosaavn',
  'saavn_mirror',
  'audius',
  'archive_org',
  'soundcloud',
  'invidious',
  'piped',
  'jamendo',
  'youtube_music',
]);

const MAX_CONCURRENT_RESOLVES = 6;
let activeResolveCount = 0;
const inFlightFullAudioResolves = new Map<
  string,
  Promise<Awaited<ReturnType<typeof resolveFullAudioCandidates>>>
>();

export async function GET(req: NextRequest) {
  const startedAt = Date.now();
  const traceId = (req.headers.get('x-trace-id') || '').trim().slice(0, 80) || `wk_${startedAt.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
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
  const probeAll = req.nextUrl.searchParams.get('probeAll') === '1';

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
    return NextResponse.json(
      { ok: false, error: 'Track title is required.' },
      { status: 400, headers: { 'x-trace-id': traceId } },
    );
  }

  const dedupeKey = [
    title.toLowerCase(),
    artist.toLowerCase(),
    expectedDurationSec ? Math.round(expectedDurationSec) : 0,
    preferredSource || '',
    strictSource ? '1' : '0',
    broad ? '1' : '0',
    probeAll ? '1' : '0',
    quality || '',
    (sourceOrder || []).join(','),
  ].join('|');

  let coalesced = inFlightFullAudioResolves.get(dedupeKey);
  if (!coalesced && activeResolveCount >= MAX_CONCURRENT_RESOLVES) {
    console.warn(
      JSON.stringify({
        source: 'worker',
        category: 'RESOLVER',
        event: 'full_audio_overloaded',
        traceId,
        path: '/api/full-audio',
        status: 503,
        activeResolveCount,
        maxConcurrent: MAX_CONCURRENT_RESOLVES,
      }),
    );
    return NextResponse.json(
      {
        ok: false,
        error: 'Resolver busy — please retry shortly.',
        reason: 'overloaded',
        directAudioUrl: null,
        directAudioCandidates: [],
        sourceId: null,
        sourceLabel: null,
        videoIds: [],
        primaryVideoId: null,
        durationSec: null,
        verifiedFull: false,
        traceId,
      },
      {
        status: 503,
        headers: {
          'x-trace-id': traceId,
          'Retry-After': '2',
        },
      },
    );
  }

  try {
    let wasCoalesced = true;
    if (!coalesced) {
      wasCoalesced = false;
      activeResolveCount += 1;
      coalesced = resolveFullAudioCandidates(title, artist, expectedDurationSec, {
        sourceOrder,
        addonUrls,
        broad,
        preferredSource,
        strictSource,
        bypassCache,
        probeAllSources: probeAll,
        quality,
      }).finally(() => {
        activeResolveCount = Math.max(0, activeResolveCount - 1);
        inFlightFullAudioResolves.delete(dedupeKey);
      });
      inFlightFullAudioResolves.set(dedupeKey, coalesced);
    }

    const result = await coalesced;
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
    const sourceId = candidates[0]?.sourceId || result.sourceId;
    console.info(
      JSON.stringify({
        source: 'worker',
        category: 'RESOLVER',
        event: 'full_audio_resolved',
        traceId,
        path: '/api/full-audio',
        status: 200,
        latencyMs: Date.now() - startedAt,
        provider: sourceId || null,
        candidateCount: candidates.length,
        videoIdCount: result.videoIds.length,
        broad,
        probeAll,
        coalesced: wasCoalesced,
        quality: quality || 'default',
        ...(candidates.length === 0 && result.diagnostics
          ? { upstreamDiagnostics: result.diagnostics }
          : {}),
      }),
    );
    return NextResponse.json(
      {
        ok: true,
        directAudioUrl: primaryDirect,
        directAudioCandidates: candidates,
        sourceId,
        sourceLabel: candidates[0]?.sourceLabel || result.sourceLabel,
        videoIds: result.videoIds,
        primaryVideoId: result.videoIds[0] || null,
        durationSec: result.durationSec,
        verifiedFull: Boolean(primaryDirect || result.videoIds.length > 0),
        diagnostics: result.diagnostics || [],
        traceId,
      },
      { headers: { 'x-trace-id': traceId } },
    );
  } catch (err) {
    console.error(
      JSON.stringify({
        source: 'worker',
        category: 'RESOLVER',
        event: 'full_audio_error',
        traceId,
        path: '/api/full-audio',
        status: 502,
        latencyMs: Date.now() - startedAt,
        error: err instanceof Error ? err.message : String(err),
      }),
    );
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
        traceId,
      },
      { status: 502, headers: { 'x-trace-id': traceId } },
    );
  }
}
