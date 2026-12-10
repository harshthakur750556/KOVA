import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildArtistMomentumSeries,
  buildGenreDistribution,
  buildTempoBuckets,
} from './discover-analytics';
import type { RankedArtistEntry, Track } from './types';

function makeTrack(id: string, title: string, genre: string, bpm: number): Track {
  return {
    id,
    title,
    artist: 'Artist A',
    album: 'Album A',
    year: 2026,
    durationSec: 210,
    codec: 'AAC',
    bitDepth: 16,
    sampleRateKhz: 44.1,
    fileSizeBytes: 5_000_000,
    coverUrl: 'https://example.com/a.jpg',
    source: 'spotify',
    genre,
    bpm,
    synthPreset: 'solstice',
    addedAt: '2026-01-01T00:00:00.000Z',
  };
}

test('buildArtistMomentumSeries normalizes ranked artist reach scores into 0..100 chart points', () => {
  const rankings: RankedArtistEntry[] = [
    {
      rank: 1,
      year: 2026,
      sourceLabel: 'Live Spotify Global',
      artist: { id: 'a1', name: 'The Weeknd', imageUrl: '', genre: 'Pop', fansCount: 25_000_000, source: 'spotify' },
      topSongs: [makeTrack('t1', 'Blinding Lights', 'Pop', 171)],
    },
    {
      rank: 2,
      year: 2026,
      sourceLabel: 'Live Spotify Global',
      artist: { id: 'a2', name: 'Fred again..', imageUrl: '', genre: 'Electronic', fansCount: 2_500_000, source: 'spotify' },
      topSongs: [makeTrack('t2', 'Delilah', 'Electronic', 132)],
    },
  ];
  const points = buildArtistMomentumSeries(rankings);
  assert.equal(points.length, 2);
  assert.equal(points[0].score, 100);
  assert.ok(points[1].score < points[0].score && points[1].score >= 18);
  assert.equal(points[0].topSongTitle, 'Blinding Lights');
});

test('buildGenreDistribution and buildTempoBuckets summarize live discover tracks accurately', () => {
  const tracks = [
    makeTrack('1', 'A', 'Pop', 92),
    makeTrack('2', 'B', 'Pop', 112),
    makeTrack('3', 'C', 'Electronic', 128),
    makeTrack('4', 'D', 'Hip-Hop', 142),
  ];
  const genres = buildGenreDistribution(tracks, []);
  assert.equal(genres[0].genre, 'Pop');
  assert.equal(genres[0].count, 2);

  const tempos = buildTempoBuckets(tracks);
  assert.equal(tempos.length, 4);
  assert.deepEqual(
    tempos.map((b) => b.count),
    [1, 1, 1, 1],
  );
});
