import type { ListeningEvent, Track } from './types';
import { getTrackDedupeKey, mergeUniqueTracks } from './queue-engine';

export type InfiniteMixMode = 'remix' | 'mix';

export interface HomeMixCard {
  id: string;
  title: string;
  subtitle: string;
  seedQuery: string;
  mode: InfiniteMixMode;
  accentHex: string;
  coverUrl: string;
  seedTracks: Track[];
}

export const INFINITE_REMIX_QUERIES: string[] = [
  'club remix electronic hits',
  'pop dance remix',
  'synthwave retrowave remix',
  'deep house vocal remix',
  'lofi hip hop remix chill',
  'r&b remix edit',
  'future bass melodic remix',
  'afrobeats dance remix',
  'indie electronic remix',
  'nu disco funk remix',
  'hip hop remix hits',
  'uk garage house mix',
  'latin reggaeton remix',
  'phonk drift remix',
  'acoustic stripped version',
  'drum and bass liquid remix',
  'chillout downtempo mix',
  'festival edm remix',
];

export const INFINITE_DISCOVERY_QUERIES: string[] = [
  'top pop hits 2025',
  'indie alternative essentials',
  'hip hop rap trending',
  'electronic dance energy',
  'r&b soul smooth',
  'chill lo-fi focus beats',
  'rock anthems modern',
  'latin global hits',
  'afrobeats vibes',
  'k-pop global chart',
  'synthwave night drive',
  'acoustic indie folk',
  'bollywood modern hits',
  'jazz fusion instrumental',
];

export function buildRecentlyPlayedTracks(
  events: ListeningEvent[],
  catalog: Track[],
  limit = 16,
): Track[] {
  if (!events.length) return [];

  const catalogById = new Map<string, Track>();
  const catalogByKey = new Map<string, Track>();
  for (const track of catalog) {
    catalogById.set(track.id, track);
    catalogByKey.set(getTrackDedupeKey(track), track);
  }

  const sorted = [...events].sort(
    (a, b) => new Date(b.playedAt).getTime() - new Date(a.playedAt).getTime(),
  );

  const seen = new Set<string>();
  const result: Track[] = [];

  for (const ev of sorted) {
    const key = getTrackDedupeKey({ title: ev.title, artist: ev.artist });
    if (seen.has(ev.trackId) || seen.has(key)) continue;

    const match = catalogById.get(ev.trackId) || catalogByKey.get(key);
    if (match) {
      seen.add(match.id);
      seen.add(getTrackDedupeKey(match));
      result.push(match);
    } else if (ev.title && ev.artist) {
      seen.add(ev.trackId);
      seen.add(key);
      result.push({
        id: ev.trackId,
        title: ev.title,
        artist: ev.artist,
        album: ev.album || 'Recently Played',
        year: new Date(ev.playedAt).getFullYear() || 2025,
        durationSec: Math.max(120, Math.round(ev.durationListenedSec || 210)),
        codec: ev.codec || 'FLAC',
        bitDepth: 24,
        sampleRateKhz: 96,
        fileSizeBytes: 12_000_000,
        coverUrl: ev.coverUrl || '/covers/solstice-drift.webp',
        source: 'backend',
        genre: ev.genre || 'Pop',
        synthPreset: 'chrome',
        addedAt: ev.playedAt,
      });
    }

    if (result.length >= limit) break;
  }

  return result;
}

export function buildHomeMixes(params: {
  trending: Track[];
  latest: Track[];
  library: Track[];
  recent: Track[];
}): HomeMixCard[] {
  const pool = mergeUniqueTracks(params.recent, params.trending, params.latest, params.library);
  const pickSlice = (start: number, count: number): Track[] => {
    if (pool.length === 0) return [];
    const out: Track[] = [];
    for (let i = 0; i < Math.min(count, pool.length); i++) {
      out.push(pool[(start + i) % pool.length]);
    }
    return out;
  };

  const primaryArtist =
    params.recent[0]?.artist?.split(',')[0]?.trim() ||
    params.trending[0]?.artist?.split(',')[0]?.trim() ||
    'The Weeknd';

  const secondArtist =
    params.trending[2]?.artist?.split(',')[0]?.trim() ||
    params.library[1]?.artist?.split(',')[0]?.trim() ||
    'Dua Lipa';

  const mixes: Array<{
    id: string;
    title: string;
    subtitle: string;
    seedQuery: string;
    mode: InfiniteMixMode;
    accentHex: string;
    tracks: Track[];
  }> = [
    {
      id: 'infinite-remix-radio',
      title: 'Infinite Remixes',
      subtitle: 'Non-stop club edits, dance flips & continuous remixes',
      seedQuery: `${primaryArtist} remix`,
      mode: 'remix',
      accentHex: '#e5531a',
      tracks: pickSlice(0, 14),
    },
    {
      id: 'daily-mix-1',
      title: 'Daily Mix 1',
      subtitle: `${primaryArtist} and similar favorites`,
      seedQuery: `${primaryArtist} radio`,
      mode: 'mix',
      accentHex: '#0284c7',
      tracks: mergeUniqueTracks(params.recent.slice(0, 6), params.trending.slice(0, 8)),
    },
    {
      id: 'new-wave-mix',
      title: 'Fresh Drops Mix',
      subtitle: 'Latest releases blended for continuous listening',
      seedQuery: 'new music releases 2025',
      mode: 'mix',
      accentHex: '#059669',
      tracks: params.latest.length > 0 ? params.latest.slice(0, 14) : pickSlice(4, 14),
    },
    {
      id: 'energy-remix-session',
      title: 'High-Energy Remixes',
      subtitle: 'Upbeat electronic flips & nonstop festival tempo',
      seedQuery: `${secondArtist} dance remix`,
      mode: 'remix',
      accentHex: '#e11d48',
      tracks: pickSlice(6, 14),
    },
    {
      id: 'chill-focus-mix',
      title: 'Chill & Focus Mix',
      subtitle: 'Smooth lo-fi, indie synth & late-night acoustics',
      seedQuery: 'lofi chill indie electronic mix',
      mode: 'mix',
      accentHex: '#4f46e5',
      tracks: pickSlice(10, 14),
    },
    {
      id: 'xeno-essential-mix',
      title: 'Library Radio',
      subtitle: 'Infinite flow inspired by your saved playlists',
      seedQuery: 'global top hits mix',
      mode: 'mix',
      accentHex: '#d97706',
      tracks: params.library.length > 0 ? params.library.slice(0, 14) : pickSlice(2, 14),
    },
  ];

  return mixes.map((m) => ({
    id: m.id,
    title: m.title,
    subtitle: m.subtitle,
    seedQuery: m.seedQuery,
    mode: m.mode,
    accentHex: m.accentHex,
    coverUrl: m.tracks[0]?.coverUrl || '/covers/solstice-drift.webp',
    seedTracks: m.tracks,
  }));
}

export function shouldPrefetchInfiniteQueue(params: {
  queueLength: number;
  currentIndex: number;
  threshold?: number;
}): boolean {
  const threshold = params.threshold ?? 4;
  if (params.queueLength <= 0) return true;
  if (params.currentIndex < 0) return params.queueLength <= threshold;
  const remaining = params.queueLength - 1 - params.currentIndex;
  return remaining <= threshold;
}

export function pickNextInfiniteBatchQuery(params: {
  step: number;
  mode: InfiniteMixMode;
  recentArtists: string[];
  currentTrack?: Track | null;
}): { query: string; artistSeed?: string; offset: number } {
  const cleanArtists = Array.from(
    new Set(
      [
        params.currentTrack?.artist?.split(',')[0]?.trim(),
        ...params.recentArtists.map((a) => a.split(',')[0]?.trim()),
      ].filter((a): a is string => Boolean(a && a.length >= 2)),
    ),
  );

  const step = Math.max(0, Math.floor(params.step));
  const table = params.mode === 'remix' ? INFINITE_REMIX_QUERIES : INFINITE_DISCOVERY_QUERIES;

  // Alternate between artist-anchored remix/radio queries and broad curated queries so we NEVER stall on duplicates
  if (cleanArtists.length > 0 && step % 2 === 0) {
    const artist = cleanArtists[Math.floor(step / 2) % cleanArtists.length];
    const suffix = params.mode === 'remix' ? 'remix' : 'hits';
    const cycle = Math.floor(step / (cleanArtists.length * 2));
    return {
      query: `${artist} ${suffix}`,
      artistSeed: artist,
      offset: (cycle % 4) * 16,
    };
  }

  const queryIdx = step % table.length;
  const cycle = Math.floor(step / table.length);
  return {
    query: table[queryIdx],
    artistSeed: cleanArtists[step % Math.max(1, cleanArtists.length)],
    offset: (cycle % 4) * 16,
  };
}

export function appendUniqueInfiniteTracks(
  existing: Track[],
  incoming: Track[],
  maxBuffer = 240,
): { queue: Track[]; addedCount: number } {
  const merged = mergeUniqueTracks(existing, incoming);
  const addedCount = Math.max(0, merged.length - existing.length);
  const capped = merged.length > maxBuffer ? merged.slice(merged.length - maxBuffer) : merged;
  return { queue: capped, addedCount };
}
