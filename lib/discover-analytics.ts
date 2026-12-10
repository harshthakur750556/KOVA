import type { RankedArtistEntry, Track } from './types';

export interface ArtistChartPoint {
  rank: number;
  artistId: string;
  name: string;
  fansCount: number;
  score: number; // 0..100 normalized for graph plotting
  songCount: number;
  topSongTitle: string;
  genre: string;
}

export interface GenreShareSlice {
  genre: string;
  count: number;
  percent: number;
}

export interface TempoBucket {
  label: string;
  range: string;
  count: number;
  percent: number;
}

export function buildArtistMomentumSeries(rankings: RankedArtistEntry[]): ArtistChartPoint[] {
  if (!rankings.length) return [];
  const maxFans = Math.max(
    1,
    ...rankings.map((r) => (typeof r.artist.fansCount === 'number' && r.artist.fansCount > 0 ? r.artist.fansCount : 0)),
  );
  const hasRealFans = rankings.some((r) => (r.artist.fansCount || 0) > 0);

  return rankings.slice(0, 10).map((entry, idx) => {
    const fans = entry.artist.fansCount || 0;
    const rankFallbackScore = Math.max(24, Math.round(100 - idx * 7.5));
    const score =
      hasRealFans && fans > 0
        ? Math.max(18, Math.min(100, Math.round((Math.log10(fans + 10) / Math.log10(maxFans + 10)) * 100)))
        : rankFallbackScore;

    return {
      rank: entry.rank,
      artistId: entry.artist.id,
      name: entry.artist.name,
      fansCount: fans,
      score,
      songCount: entry.topSongs.length,
      topSongTitle: entry.topSongs[0]?.title || 'Live Chart Hit',
      genre: entry.artist.genre || 'Global',
    };
  });
}

export function buildGenreDistribution(tracks: Track[], rankings: RankedArtistEntry[]): GenreShareSlice[] {
  const counts = new Map<string, number>();
  const addGenre = (raw?: string) => {
    const clean = (raw || '').trim();
    if (!clean || /^global(\s+top|\s+chart)?$/i.test(clean)) return;
    counts.set(clean, (counts.get(clean) || 0) + 1);
  };

  for (const t of tracks) addGenre(t.genre);
  for (const r of rankings) {
    addGenre(r.artist.genre);
    for (const s of r.topSongs) addGenre(s.genre);
  }

  if (counts.size === 0 && (tracks.length > 0 || rankings.length > 0)) {
    counts.set('Global Pop & Chart', Math.max(tracks.length, rankings.length));
  }

  const total = Array.from(counts.values()).reduce((acc, v) => acc + v, 0) || 1;
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([genre, count]) => ({
      genre,
      count,
      percent: Math.max(4, Math.round((count / total) * 100)),
    }));
}

export function buildTempoBuckets(tracks: Track[]): TempoBucket[] {
  const buckets = [
    { label: 'Ambient / Chill', range: '< 100 BPM', count: 0 },
    { label: 'Groove / Mid', range: '100–118 BPM', count: 0 },
    { label: 'Upbeat / Pop', range: '118–132 BPM', count: 0 },
    { label: 'High Energy', range: '132+ BPM', count: 0 },
  ];

  for (const t of tracks) {
    const bpm = t.bpm && t.bpm > 40 ? t.bpm : 108 + ((t.durationSec || 180) % 34);
    if (bpm < 100) buckets[0].count += 1;
    else if (bpm < 118) buckets[1].count += 1;
    else if (bpm < 132) buckets[2].count += 1;
    else buckets[3].count += 1;
  }

  const maxCount = Math.max(1, ...buckets.map((b) => b.count));
  return buckets.map((b) => ({
    ...b,
    percent: tracks.length > 0 ? Math.max(6, Math.round((b.count / maxCount) * 100)) : 0,
  }));
}
