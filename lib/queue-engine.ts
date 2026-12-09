import type { ListeningEvent, Track } from './types';
import { buildUserTasteProfile, rankSmartAutoplayQueue } from './recommendation-engine';

export function fisherYatesShuffle<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Produces a normalized canonical signature for deduplicating identical songs across providers
 * (e.g. Spotify vs Deezer vs iTunes IDs for the exact same song).
 */
export function getTrackDedupeKey(track: Pick<Track, 'title' | 'artist'>): string {
  const cleanTitle = (track.title || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\((?:feat\.?|ft\.?|with|official[^)]*|remaster(?:ed)?|deluxe|explicit|radio edit|single version)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  const primaryArtist = (track.artist || '')
    .split(/,|&|\bfeat\.?\b|\bft\.?\b/i)[0]
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return `${primaryArtist}::${cleanTitle}`;
}

/**
 * Merges incoming tracks onto a base list while strictly preventing duplicates by BOTH
 * track ID and normalized title+artist signature. Preserves original order.
 */
export function mergeUniqueTracks(base: Track[], incoming: Track[]): Track[] {
  const out: Track[] = [];
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();

  for (const t of [...base, ...incoming]) {
    if (!t || !t.id) continue;
    const key = getTrackDedupeKey(t);
    if (seenIds.has(t.id) || (key !== '::' && seenKeys.has(key))) continue;
    seenIds.add(t.id);
    if (key !== '::') seenKeys.add(key);
    out.push(t);
  }
  return out;
}

/**
 * Builds the Home Endless Mix track list with TOP TRENDING tracks strictly FIRST,
 * followed by newly fetched infinite-scroll tracks and optional fallback catalog, with zero duplicates.
 */
export function buildEndlessMixTracks(
  trending: Track[],
  extraLoaded: Track[],
  fallbackTracks: Track[] = [],
): Track[] {
  const seeded = mergeUniqueTracks(trending, extraLoaded);
  if (seeded.length > 0) {
    return mergeUniqueTracks(seeded, fallbackTracks.slice(0, 12));
  }
  return mergeUniqueTracks(fallbackTracks, extraLoaded);
}

/**
 * Builds the active playlist playback queue:
 * - Sequential mode (shuffle = false): plays playlist tracks in exact order starting from track list order.
 * - Random mode (shuffle = true): keeps currentTrack first/active and Fisher-Yates randomizes
 *   every remaining track in the playlist for the upcoming queue (zero repeats).
 */
export function buildPlaylistQueue(params: {
  currentTrack: Track;
  playlistTracks: Track[];
  shuffle: boolean;
  rng?: () => number;
}): Track[] {
  const { currentTrack, playlistTracks, shuffle, rng = Math.random } = params;
  const deduped = mergeUniqueTracks(playlistTracks, []);
  const hasCurrent = deduped.some((t) => t.id === currentTrack.id);
  if (!hasCurrent) {
    deduped.unshift(currentTrack);
  }

  if (!shuffle) {
    return deduped;
  }

  const others = deduped.filter((t) => t.id !== currentTrack.id);
  return [currentTrack, ...fisherYatesShuffle(others, rng)];
}

/**
 * Builds an instant Spotify-style taste-matched queue whenever playback starts OUTSIDE a playlist
 * (e.g., Home, Search, Discover, or Artist page).
 * Excludes the currently playing song from duplicates and ranks candidates strictly by user taste.
 */
export function buildTasteQueue(params: {
  seedTrack: Track;
  candidatePool: Track[];
  listeningHistory: ListeningEvent[];
  likedTracks: Track[];
  playlistTracks: Track[];
  shuffle: boolean;
  limit?: number;
  rng?: () => number;
}): { queue: Track[]; reasons: Record<string, string> } {
  const {
    seedTrack,
    candidatePool,
    listeningHistory,
    likedTracks,
    playlistTracks,
    shuffle,
    limit = 20,
    rng = Math.random,
  } = params;

  const profile = buildUserTasteProfile({
    playlistTracks: [seedTrack, ...likedTracks.slice(0, 8), ...playlistTracks.slice(0, 6)],
    listeningHistory,
    likedTracks,
    excludeTrackIds: [seedTrack.id],
  });

  // Never exclude other candidates just because they happen to be in a saved playlist when playing outside a playlist;
  // only exclude seedTrack itself so recommendations match full taste smoothly.
  const openProfile = {
    ...profile,
    excludedTrackIds: new Set<string>([seedTrack.id]),
    excludedSignatures: new Set<string>([`${seedTrack.artist.toLowerCase()}::${seedTrack.title.toLowerCase()}`]),
  };

  const ranked = rankSmartAutoplayQueue({
    candidates: candidatePool,
    profile: openProfile,
    limit: Math.max(limit, 24),
  });

  let nextTracks = ranked.map((r) => r.track);
  if (shuffle && nextTracks.length > 1) {
    nextTracks = fisherYatesShuffle(nextTracks, rng);
  }

  const reasons: Record<string, string> = {};
  for (const r of ranked) {
    reasons[r.track.id] = r.reason;
  }

  return {
    queue: [seedTrack, ...nextTracks.slice(0, limit)],
    reasons,
  };
}
