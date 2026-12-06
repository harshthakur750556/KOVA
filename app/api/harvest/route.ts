import { NextRequest, NextResponse } from 'next/server';
import { detectHarvestProvider, parseArtistAndTitle, pickCoverForSeed } from '@/lib/audio-utils';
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
    const data = (await res.json()) as { title?: string; author_name?: string };
    return {
      title: typeof data.title === 'string' ? data.title.trim() : '',
      author: typeof data.author_name === 'string' ? data.author_name.trim() : '',
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(req: NextRequest) {
  let body: HarvestBody;
  try {
    body = (await req.json()) as HarvestBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const rawQuery = typeof body.query === 'string' ? body.query.trim() : '';
  if (!rawQuery || rawQuery.length > 320) {
    return NextResponse.json({ error: 'Enter a Spotify URL, YouTube Music URL, or Artist - Track query.' }, { status: 400 });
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

  const codec: AudioCodec = body.targetCodec && ALLOWED_CODECS.has(body.targetCodec) ? body.targetCodec : 'FLAC';
  const bitDepth = codec === 'DSD64' || codec === 'DSD128' ? 1 : codec === 'MP3' || codec === 'AAC' || codec === 'OPUS' ? 16 : 24;
  const sampleRateKhz = codec === 'DSD128' ? 5644.8 : codec === 'DSD64' ? 2822.4 : bitDepth === 24 ? 96 : 44.1;
  const bitrateKbps = codec === 'DSD64' ? 5644 : codec === 'WAV' || codec === 'AIFF' ? 4608 : bitDepth === 24 ? 2890 : 320;

  let title = '';
  let artist = '';
  let externalUrl: string | undefined;

  if (detected === 'spotify' || detected === 'youtube') {
    externalUrl = rawQuery.startsWith('http') ? rawQuery : undefined;
    if (externalUrl) {
      const oembed = await fetchOEmbedMetadata(detected, externalUrl);
      if (oembed?.title) {
        const parsed = parseArtistAndTitle(oembed.title);
        title = parsed.title;
        artist = oembed.author && parsed.artist === 'Local Master' ? oembed.author : parsed.artist;
      }
    }
    if (!title) {
      const slug = rawQuery.split('/').pop()?.split('?')[0] || 'Harvested Master';
      title = `${resolvedSource === 'spotify' ? 'Spotify' : 'YouTube'} Master ${slug.slice(0, 12)}`;
      artist = resolvedSource === 'spotify' ? 'Spotify Vault Bridge' : 'YouTube Music Bridge';
    }
  } else {
    const parsed = parseArtistAndTitle(rawQuery);
    artist = parsed.artist === 'Local Master' ? (resolvedSource === 'spotify' ? 'Spotify Session' : 'YouTube Music Session') : parsed.artist;
    title = parsed.title;
    externalUrl =
      resolvedSource === 'spotify'
        ? `https://open.spotify.com/search/${encodeURIComponent(rawQuery)}`
        : `https://music.youtube.com/search?q=${encodeURIComponent(rawQuery)}`;
  }

  const seed = `${artist}::${title}::${resolvedSource}`;
  const { coverUrl, preset } = pickCoverForSeed(seed);
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  const durationSec = 192 + (hash % 116);
  const fileSizeBytes = Math.round(((bitrateKbps * 1000) / 8) * durationSec);

  const track: Track = {
    id: `kova-hrv-${Date.now().toString(36)}-${(hash % 9999).toString(36)}`,
    title,
    artist,
    album: `${resolvedSource === 'spotify' ? 'Spotify' : 'YouTube Music'} Harvest`,
    year: new Date().getFullYear(),
    durationSec,
    codec,
    bitDepth,
    sampleRateKhz,
    bitrateKbps,
    fileSizeBytes,
    coverUrl,
    source: resolvedSource,
    externalUrl,
    synthPreset: preset,
    liked: false,
    offlineCached: true,
    addedAt: new Date().toISOString(),
  };

  return NextResponse.json({
    ok: true,
    latencyMs: 14,
    provider: resolvedSource,
    track,
  });
}
