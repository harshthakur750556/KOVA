import test from 'node:test';
import assert from 'node:assert/strict';
import { computeListeningInsights } from './platinum-analytics.ts';
import type { ListeningEvent } from './types.ts';

test('computeListeningInsights returns honest zeros when no events exist', () => {
  const empty = computeListeningInsights([]);
  assert.equal(empty.totalPlays, 0);
  assert.equal(empty.totalMinutes, 0);
  assert.equal(empty.hiResPercent, 0);
  assert.equal(empty.topArtists.length, 0);
  assert.equal(empty.topTracks.length, 0);
  assert.equal(empty.peakHourLabel, '—');
});

test('computeListeningInsights summarizes real plays, top tracks, artists, and Hi-Res ratio', () => {
  const events: ListeningEvent[] = [
    { id: '1', trackId: 't1', title: 'One More Time', artist: 'Daft Punk', genre: 'Electronic', codec: 'FLAC', qualityMode: 'original', durationListenedSec: 240, playedAt: '2026-05-01T22:15:00.000Z' },
    { id: '2', trackId: 't1', title: 'One More Time', artist: 'Daft Punk', genre: 'Electronic', codec: 'FLAC', qualityMode: 'original', durationListenedSec: 180, playedAt: '2026-05-01T22:25:00.000Z' },
    { id: '3', trackId: 't3', title: 'Nights', artist: 'Frank Ocean', genre: 'R&B', codec: 'ALAC', qualityMode: 'data_saver', durationListenedSec: 180, playedAt: '2026-05-01T22:35:00.000Z' },
  ];
  const summary = computeListeningInsights(events);
  assert.equal(summary.totalPlays, 3);
  assert.equal(summary.totalMinutes, 10);
  assert.equal(summary.hiResPercent, 67);
  assert.equal(summary.uniqueArtists, 2);
  assert.equal(summary.topArtists[0].name, 'Daft Punk');
  assert.equal(summary.topTracks[0].title, 'One More Time');
  assert.equal(summary.topTracks[0].plays, 2);
  assert.equal(summary.recentHistory[0].id, '3');
});
