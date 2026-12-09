import type { ArtistProfile, RankedArtistEntry, Track } from './types';

export function formatFansCompact(fansCount?: number): string {
  if (!fansCount || fansCount <= 0) return 'Global Chart';
  if (fansCount >= 1_000_000) return `${(fansCount / 1_000_000).toFixed(1)}M fans`;
  if (fansCount >= 1_000) return `${Math.round(fansCount / 1_000)}K fans`;
  return `${fansCount} fans`;
}

export function buildYearArtistRankings(params: {
  year: number;
  artists: ArtistProfile[];
  topSongsByArtistKey: Record<string, Track[]>;
  sourceLabel?: string;
  limit?: number;
}): RankedArtistEntry[] {
  const { year, artists, topSongsByArtistKey, sourceLabel = 'Spotify · Global Web Charts', limit = 10 } = params;
  const seenNames = new Set<string>();
  const entries: RankedArtistEntry[] = [];

  for (const artist of artists) {
    const key = artist.name.trim().toLowerCase();
    if (!key || seenNames.has(key)) continue;
    const songs = (topSongsByArtistKey[key] || []).slice(0, 5);
    if (songs.length === 0) continue;
    seenNames.add(key);
    entries.push({
      rank: entries.length + 1,
      year,
      artist,
      topSongs: songs,
      sourceLabel,
    });
    if (entries.length >= limit) break;
  }

  return entries;
}
