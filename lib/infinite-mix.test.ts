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

  it('personalizes Daily Mix, Chill Mix, and Liked Radio around user listening history and likes', () => {
    const likedArtist = { ...makeTrack('fav1', 'Midnight Echo', 'Tame Impala'), liked: true, genre: 'Indie Psych' };
    const chillTrack = { ...makeTrack('ch1', 'Rainy Tape', 'Nujabes'), genre: 'Lo-Fi Chill' };
    const energyTrack = { ...makeTrack('en1', 'Festival Drop', 'Fred again..'), genre: 'EDM Dance' };
    const randomTrack = { ...makeTrack('rd1', 'Chart Filler', 'Random Pop'), genre: 'Pop' };
    const events: ListeningEvent[] = Array.from({ length: 4 }, (_, i) => ({
      id: `ev-${i}`,
      trackId: 'fav1',
      title: 'Midnight Echo',
      artist: 'Tame Impala',
      genre: 'Indie Psych',
      codec: 'FLAC',
      qualityMode: 'original',
      durationListenedSec: 210,
      playedAt: '2026-12-19T12:00:00Z',
    }));

    const mixes = buildHomeMixes({
      trending: [randomTrack, energyTrack],
      latest: [randomTrack, likedArtist],
      library: [randomTrack, chillTrack, energyTrack, likedArtist],
      recent: [likedArtist],
      events,
      likedTracks: [likedArtist],
    });

    const daily = mixes.find((m) => m.id === 'daily-mix-1')!;
    const chill = mixes.find((m) => m.id === 'chill-focus-mix')!;
    const likedRadio = mixes.find((m) => m.id === 'xeno-essential-mix')!;
    assert.ok(daily.subtitle.includes('Tame Impala'), 'Daily Mix anchors to top taste artist');
    assert.equal(daily.seedTracks[0].id, 'fav1');
    assert.equal(chill.seedTracks[0].id, 'ch1', 'Chill Mix prioritizes lo-fi/chill genres');
    assert.equal(likedRadio.title, 'Liked & Favorites Radio');
    assert.equal(likedRadio.seedTracks[0].id, 'fav1');
  });

  it('assigns genuinely distinct non-overlapping tracks across themed mixes when pool is rich', () => {
    const genres = ['Lo-Fi Chill', 'EDM Dance', 'Indie Psych', 'Pop', 'House', 'Acoustic'];
    const catalog: Track[] = Array.from({ length: 120 }, (_, i) => ({
      ...makeTrack(`cat-${i + 1}`, `Distinct Song ${i + 1}`, `Artist ${(i % 35) + 1}`),
      genre: i % 10 === 0 ? 'XenoSong' : genres[i % genres.length],
      year: i < 20 ? 2026 : 2024,
    }));

    const mixes = buildHomeMixes({
      trending: catalog.slice(20, 60),
      latest: catalog.slice(0, 20),
      library: catalog,
      recent: catalog.slice(10, 14),
      perMixOverrides: {
        'daily-mix-1': [
          { ...makeTrack('ov-1', 'Custom Daily Track', 'Special Artist'), genre: 'Indie Psych' },
        ],
      },
    });

    assert.equal(mixes.length, 6);
    const themedIds = [
      'infinite-remix-radio',
      'daily-mix-1',
      'new-wave-mix',
      'energy-remix-session',
      'chill-focus-mix',
    ];
    const seenAcrossMixes = new Set<string>();
    for (const id of themedIds) {
      const mix = mixes.find((m) => m.id === id)!;
      assert.ok(mix.seedTracks.length >= 12, `Expected ${id} to be well populated`);
      assert.ok(mix.description.length > 10, `Expected ${id} to have a description`);
      assert.ok(mix.tags.length >= 2, `Expected ${id} to have tags`);
      for (const t of mix.seedTracks) {
        assert.ok(
          !seenAcrossMixes.has(t.id),
          `Track ${t.id} should not overlap between distinct themed mixes`,
        );
        seenAcrossMixes.add(t.id);
      }
    }

    const daily = mixes.find((m) => m.id === 'daily-mix-1')!;
    assert.equal(daily.seedTracks[0].id, 'ov-1', 'perMixOverrides seeds lead track cleanly');
    assert.ok(
      !mixes.some((m) => m.tags.some((tag) => tag.toLowerCase() === 'xenosong')),
      'xenosong placeholder genre is filtered out of mix taste tags',
    );
  });
});
