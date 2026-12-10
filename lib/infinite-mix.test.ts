import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ListeningEvent, Track } from './types';
import {
  appendUniqueInfiniteTracks,
  buildHomeMixes,
  buildRecentlyPlayedTracks,
  pickNextInfiniteBatchQuery,
  shouldPrefetchInfiniteQueue,
} from './infinite-mix';

function makeTrack(id: string, title: string, artist: string): Track {
  return {
    id,
    title,
    artist,
    album: 'Test Album',
    year: 2025,
    durationSec: 210,
    codec: 'FLAC',
    bitDepth: 24,
    sampleRateKhz: 96,
    fileSizeBytes: 10_000_000,
    coverUrl: 'https://example.com/cover.jpg',
    source: 'backend',
    genre: 'Electronic',
    synthPreset: 'chrome',
    addedAt: '2026-01-01T00:00:00Z',
  };
}

describe('infinite-mix engine', () => {
  it('rotates infinite remix queries across artist seeds and curated queries without stalling', () => {
    const seen = new Set<string>();
    const current = makeTrack('t1', 'Midnight Pulse', 'Daft Punk');
    for (let step = 0; step < 10; step++) {
      const next = pickNextInfiniteBatchQuery({
        step,
        mode: 'remix',
        recentArtists: ['Daft Punk', 'Fred again..', 'Disclosure'],
        currentTrack: current,
      });
      assert.ok(next.query.length > 3);
      seen.add(`${next.query}::${next.offset}`);
    }
    assert.ok(seen.size >= 8, `Expected diverse rotating queries, got ${seen.size}`);
  });

  it('triggers prefetch whenever remaining tracks in queue drop to or below threshold', () => {
    assert.equal(shouldPrefetchInfiniteQueue({ queueLength: 10, currentIndex: 2, threshold: 4 }), false);
    assert.equal(shouldPrefetchInfiniteQueue({ queueLength: 10, currentIndex: 5, threshold: 4 }), true);
    assert.equal(shouldPrefetchInfiniteQueue({ queueLength: 10, currentIndex: 9, threshold: 4 }), true);
    assert.equal(shouldPrefetchInfiniteQueue({ queueLength: 0, currentIndex: -1, threshold: 4 }), true);
  });

  it('appends only unique tracks and reports exact added count', () => {
    const existing = [
      makeTrack('a', 'One More Time', 'Daft Punk'),
      makeTrack('b', 'Starboy', 'The Weeknd'),
    ];
    const incoming = [
      makeTrack('dup-a', 'One More Time (Radio Edit)', 'Daft Punk'),
      makeTrack('c', 'Latch (Remix)', 'Disclosure'),
      makeTrack('d', 'Rumble', 'Skrillex'),
    ];
    const res = appendUniqueInfiniteTracks(existing, incoming);
    assert.equal(res.addedCount, 2);
    assert.deepEqual(
      res.queue.map((t) => t.id),
      ['a', 'b', 'c', 'd'],
    );
  });

  it('builds deduplicated Recently Played tracks newest-first from listening events', () => {
    const t1 = makeTrack('t1', 'Blinding Lights', 'The Weeknd');
    const t2 = makeTrack('t2', 'Levitating', 'Dua Lipa');
    const events: ListeningEvent[] = [
      {
        id: 'e1',
        trackId: 't1',
        title: 'Blinding Lights',
        artist: 'The Weeknd',
        genre: 'Synth-Pop',
        codec: 'FLAC',
        qualityMode: 'original',
        durationListenedSec: 180,
        playedAt: '2026-03-01T10:00:00Z',
      },
      {
        id: 'e2',
        trackId: 't2',
        title: 'Levitating',
        artist: 'Dua Lipa',
        genre: 'Pop',
        codec: 'FLAC',
        qualityMode: 'original',
        durationListenedSec: 200,
        playedAt: '2026-03-01T12:00:00Z',
      },
      {
        id: 'e3',
        trackId: 't1',
        title: 'Blinding Lights',
        artist: 'The Weeknd',
        genre: 'Synth-Pop',
        codec: 'FLAC',
        qualityMode: 'original',
        durationListenedSec: 190,
        playedAt: '2026-03-01T14:00:00Z',
      },
    ];
    const recent = buildRecentlyPlayedTracks(events, [t1, t2]);
    assert.deepEqual(
      recent.map((t) => t.id),
      ['t1', 't2'],
    );
  });

  it('creates Spotify-style Home mixes including Infinite Remixes', () => {
    const trending = [
      makeTrack('1', 'Track One', 'Artist A'),
      makeTrack('2', 'Track Two', 'Artist B'),
      makeTrack('3', 'Track Three', 'Artist C'),
    ];
    const mixes = buildHomeMixes({ trending, latest: trending, library: trending, recent: [] });
    assert.equal(mixes.length, 6);
    assert.equal(mixes[0].id, 'infinite-remix-radio');
    assert.equal(mixes[0].mode, 'remix');
    assert.ok(mixes[0].seedTracks.length > 0);
  });
});
