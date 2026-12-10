import { NextRequest, NextResponse } from 'next/server';
import { detectHarvestProvider, parseArtistAndTitle } from '@/lib/audio-utils';
import { searchRealMusicBackend } from '@/lib/music-backend';
import type { AudioCodec, Track, TrackSource } from '@/lib/types';

interface HarvestBody {
  query?: string;
  provider?: 'spotify' | 'youtube' | 'auto';
  targetCodec?: AudioCodec;
}

const ALLOWED_CODECS = new Set<AudioCodec>(['FLAC', 'ALAC', 'WAV', 'AIFF', 'DSD64', 'DSD128', 'MP3', 'AAC', 'OPUS']);

async function fetchOEmbedMetadata(provider: 'spotify' | 'youtube', targetUrl: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const endpoint =
      provider === 'spotify'
        ? `https://open.spotify.com/oembed?url=${encodeURIComponent(targetUrl)}`
        : `https://www.youtube.com/oembed?url=${encodeURIComponent(targetUrl)}&format=json`;
    const res = await fetch(endpoint, { signal: controller.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as { title?: string; author_name?: string; thumbnail_url?: string };
    return {
      title: typeof data.title === 'string' ? data.title.trim() : '',
      author: typeof data.author_name === 'string' ? data.author_name.trim() : '',
      thumbnailUrl: typeof data.thumbnail_url === 'string' ? data.thumbnail_url.trim() : '',
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  let body: HarvestBody;
  try {
    body = (await req.json()) as HarvestBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const rawQuery = typeof body.query === 'string' ? body.query.trim() : '';
  if (!rawQuery || rawQuery.length > 320) {
    return NextResponse.json(
      { error: 'Enter a Spotify URL, YouTube Music URL, or Artist - Song title.' },
      { status: 400 },
    );
  }

  const detected = detectHarvestProvider(rawQuery);
  const resolvedSource: TrackSource =
    detected === 'spotify'
      ? 'spotify'
      : detected === 'youtube'
        ? 'youtube'
        : body.provider === 'youtube'
          ? 'youtube'
          : 'spotify';

  const codec: AudioCodec = body.targetCodec && ALLOWED_CODECS.has(body.targetCodec) ? body.targetCodec : 'AAC';
  let searchQuery = rawQuery;
  let externalUrl: string | undefined;

  if ((detected === 'spotify' || detected === 'youtube') && /^https?:\/\//i.test(rawQuery)) {
    externalUrl = rawQuery;
    const oembed = await fetchOEmbedMetadata(detected, rawQuery);
    if (oembed?.title) {
      const parsed = parseArtistAndTitle(oembed.title);
      const authorClean = (oembed.author || '').replace(/\s*-\s*Topic$/i, '').trim();
      searchQuery =
        parsed.artist && parsed.artist !== 'Local Master'
          ? `${parsed.artist} ${parsed.title}`
          : authorClean
            ? `${authorClean} ${parsed.title}`
            : parsed.title;
    }
  } else {
    const parsed = parseArtistAndTitle(rawQuery);
    searchQuery =
      parsed.artist && parsed.artist !== 'Local Master' ? `${parsed.artist} ${parsed.title}` : rawQuery;
  }

  // Resolve real playable track(s) from KOVA's live multi-service catalog backend!
  const hits = await searchRealMusicBackend(searchQuery, 5).catch(() => [] as Track[]);
  if (hits.length === 0) {
    return NextResponse.json(
      { error: `No matching tracks found for "${searchQuery}". Try typing "Artist - Song Title".` },
      { status: 404 },
    );
  }

  const primaryTrack: Track = {
    ...hits[0],
    codec,
    source: resolvedSource,
    externalUrl: externalUrl || hits[0].externalUrl,
    offlineCached: false,
    addedAt: new Date().toISOString(),
  };

  return NextResponse.json({
    ok: true,
    latencyMs: Math.max(12, Date.now() - startedAt),
    provider: resolvedSource,
    track: primaryTrack,
    matches: hits.slice(0, 4).map((t) => ({
      ...t,
      codec,
      source: resolvedSource,
      offlineCached: false,
    })),
  });
}
