import type { ListeningEvent } from './types';

export interface TopTrackStat {
  trackId: string;
  title: string;
  artist: string;
  coverUrl?: string;
  plays: number;
  totalSec: number;
}

export interface ListeningInsightsSummary {
  totalPlays: number;
  totalSeconds: number;
  totalMinutes: number;
  hiResPercent: number;
  uniqueArtists: number;
  topArtists: Array<{ name: string; plays: number; totalSec: number }>;
  topTracks: TopTrackStat[];
  topGenres: Array<{ name: string; percent: number }>;
  peakHourLabel: string;
  recentHistory: ListeningEvent[];
}

export function computeListeningInsights(events: ListeningEvent[]): ListeningInsightsSummary {
  if (events.length === 0) {
    return {
      totalPlays: 0,
      totalSeconds: 0,
      totalMinutes: 0,
      hiResPercent: 0,
      uniqueArtists: 0,
      topArtists: [],
      topTracks: [],
      topGenres: [],
      peakHourLabel: '—',
      recentHistory: [],
    };
  }

  let totalSec = 0;
  let hiResCount = 0;
  const artistMap = new Map<string, { plays: number; totalSec: number }>();
  const trackMap = new Map<string, TopTrackStat>();
  const genreMap = new Map<string, number>();
  const hourBuckets = new Array<number>(24).fill(0);

  for (const ev of events) {
    const dur = Math.max(0, Math.round(ev.durationListenedSec || 0));
    totalSec += dur;
    if (ev.qualityMode === 'original' || ev.qualityMode === 'lossless_16') hiResCount += 1;

    const aPrev = artistMap.get(ev.artist) || { plays: 0, totalSec: 0 };
    artistMap.set(ev.artist, { plays: aPrev.plays + 1, totalSec: aPrev.totalSec + dur });

    const tPrev = trackMap.get(ev.trackId);
    if (tPrev) {
      tPrev.plays += 1;
      tPrev.totalSec += dur;
      if (!tPrev.coverUrl && ev.coverUrl) tPrev.coverUrl = ev.coverUrl;
    } else {
      trackMap.set(ev.trackId, {
        trackId: ev.trackId,
        title: ev.title,
        artist: ev.artist,
        coverUrl: ev.coverUrl,
        plays: 1,
        totalSec: dur,
      });
    }

    const genre = ev.genre || 'Music';
    genreMap.set(genre, (genreMap.get(genre) || 0) + 1);
    const dt = new Date(ev.playedAt);
    if (!Number.isNaN(dt.getTime())) {
      hourBuckets[dt.getHours()] += 1;
    }
  }

  const topArtists = Array.from(artistMap.entries())
    .map(([name, stat]) => ({ name, plays: stat.plays, totalSec: stat.totalSec }))
    .sort((a, b) => b.plays - a.plays || b.totalSec - a.totalSec)
    .slice(0, 6);

  const topTracks = Array.from(trackMap.values())
    .sort((a, b) => b.plays - a.plays || b.totalSec - a.totalSec)
    .slice(0, 6);

  const topGenres = Array.from(genreMap.entries())
    .map(([name, count]) => ({ name, percent: Math.round((count / events.length) * 100) }))
    .sort((a, b) => b.percent - a.percent)
    .slice(0, 5);

  let peakHour = 0;
  for (let h = 1; h < 24; h++) {
    if (hourBuckets[h] > hourBuckets[peakHour]) peakHour = h;
  }
  const suffix = peakHour >= 12 ? 'PM' : 'AM';
  const displayHour = peakHour % 12 === 0 ? 12 : peakHour % 12;

  const recentHistory = [...events]
    .sort((a, b) => new Date(b.playedAt).getTime() - new Date(a.playedAt).getTime())
    .slice(0, 12);

  return {
    totalPlays: events.length,
    totalSeconds: totalSec,
    totalMinutes: Math.round(totalSec / 60),
    hiResPercent: Math.round((hiResCount / events.length) * 100),
    uniqueArtists: artistMap.size,
    topArtists,
    topTracks,
    topGenres,
    peakHourLabel: `${displayHour}:00 ${suffix}`,
    recentHistory,
  };
}
