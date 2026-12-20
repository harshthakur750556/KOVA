import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Track } from './types';
import {
  buildEndlessMixTracks,
  buildPlaylistQueue,
  buildTasteQueue,
  getTrackDedupeKey,
  mergeUniqueTracks,
} from './queue-engine';

function makeTrack(id: string, title: string, artist: string, genre = 'Synthwave', bpm = 118): Track {
  return {
    id,
    title,
    artist,
    album: 'Studio Album',
    year: 2025,
    durationSec: 200,
    codec: 'FLAC',
    bitDepth: 24,
    sampleRateKhz: 96,
    bitrateKbps: 2920,
    fileSizeBytes: 10_000_000,
    coverUrl: 'https://example.com/art.jpg',
    source: 'spotify',
    genre,
    bpm,
    synthPreset: 'chrome',
    liked: false,
    offlineCached: false,
    addedAt: '2026-01-01T00:00:00Z',
  };
}

describe('queue-engine', () => {
  it('randomizes upcoming playlist tracks without duplicates while preserving order when unshuffled', () => {
    const list = [
      makeTrack('t1', 'Song One', 'Artist A'),
      makeTrack('t2', 'Song Two', 'Artist B'),
      makeTrack('t3', 'Song Three', 'Artist C'),
      makeTrack('t4', 'Song Four', 'Artist D'),
      makeTrack('t5', 'Song Five', 'Artist E'),
    ];

    const sequential = buildPlaylistQueue({
      currentTrack: list[1],
      playlistTracks: list,
      shuffle: false,
    });
    assert.deepEqual(
      sequential.map((t) => t.id),
      ['t1', 't2', 't3', 't4', 't5'],
    );

    // Deterministic mock RNG descending index swap guarantees permutation differs from input
    let step = 0;
    const vals = [0.1, 0.7, 0.2, 0.4];
    const randomized = buildPlaylistQueue({
      currentTrack: list[1],
      playlistTracks: list,
      shuffle: true,
      rng: () => vals[step++ % vals.length],
    });
    assert.equal(randomized[0].id, 't2');
    assert.equal(randomized.length, 5);
    assert.equal(new Set(randomized.map((t) => t.id)).size, 5);
  });

  it('builds taste-matched queue starting with seedTrack when playing outside a playlist', () => {
    const seed = makeTrack('home-1', 'After Hours', 'The Weeknd', 'Synth-Pop', 108);
    const pool = [
      makeTrack('c1', 'Save Your Tears', 'The Weeknd', 'Synth-Pop', 118),
      makeTrack('c2', 'Midnight Train', 'Kavinsky', 'Synth-Pop', 112),
      makeTrack('c3', 'Baroque Study', 'Classical Ensemble', 'Classical', 72),
    ];

    const result = buildTasteQueue({
      seedTrack: seed,
      candidatePool: pool,
      listeningHistory: [],
      likedTracks: [],
      playlistTracks: [],
      shuffle: false,
    });

    assert.equal(result.queue[0].id, 'home-1');
    assert.equal(result.queue[1].id, 'c1');
    assert.ok(result.reasons['c1']);
  });

  it('normalizes canonical track dedupe keys across featured artists, tags, and punctuation', () => {
    const a = getTrackDedupeKey({ title: 'Starboy (feat. Daft Punk)', artist: 'The Weeknd, Daft Punk' });
    const b = getTrackDedupeKey({ title: 'Starboy [Explicit]', artist: 'The Weeknd' });
    assert.equal(a, b);
    assert.equal(a, 'the weeknd::starboy');
  });

  it('merges tracks without ID or title+artist duplicates while preserving order', () => {
    const base = [
      makeTrack('sp-1', 'Blinding Lights', 'The Weeknd'),
      makeTrack('sp-2', 'As It Was', 'Harry Styles'),
    ];
    const incoming = [
      makeTrack('dz-999', 'Blinding Lights (Remastered)', 'The Weeknd'),
      makeTrack('sp-2', 'As It Was', 'Harry Styles'),
      makeTrack('it-3', 'Levitating', 'Dua Lipa'),
    ];
    const merged = mergeUniqueTracks(base, incoming);
    assert.deepEqual(
      merged.map((t) => t.id),
      ['sp-1', 'sp-2', 'it-3'],
    );
  });

  it('places top trending tracks strictly first in Endless Mix with zero duplicates', () => {
    const trending = [
      makeTrack('tr-1', 'Die With A Smile', 'Lady Gaga, Bruno Mars'),
      makeTrack('tr-2', 'APT.', 'ROSE, Bruno Mars'),
    ];
    const extraLoaded = [
      makeTrack('ex-dup', 'Die With A Smile (Official Audio)', 'Lady Gaga'),
      makeTrack('ex-3', 'Birds of a Feather', 'Billie Eilish'),
    ];
    const fallback = [
      makeTrack('fb-dup', 'APT.', 'ROSE'),
      makeTrack('fb-4', 'Espresso', 'Sabrina Carpenter'),
    ];

    const mix = buildEndlessMixTracks(trending, extraLoaded, fallback);
    assert.deepEqual(
      mix.map((t) => t.id),
      ['tr-1', 'tr-2', 'ex-3', 'fb-4'],
    );
  });

  it('supports Spotify-style priority queue actions: Play Next, Add to Queue, Reorder, Remove, and Context Filtering', async () => {
    const mod = await import('./queue-engine');
    const a = makeTrack('a', 'Alpha', 'Artist 1');
    const b = makeTrack('b', 'Beta', 'Artist 2');
    const c = makeTrack('c', 'Gamma', 'Artist 3');
    const d = makeTrack('d', 'Delta', 'Artist 4');

    let userQueue: Track[] = [];
    userQueue = mod.enqueueTrackLater(userQueue, b);
    userQueue = mod.enqueueTrackLater(userQueue, c);
    assert.deepEqual(userQueue.map((t) => t.id), ['b', 'c']);

    // Play Next puts 'd' strictly at the top of priority queue
    userQueue = mod.enqueueTrackNext(userQueue, d);
    assert.deepEqual(userQueue.map((t) => t.id), ['d', 'b', 'c']);

    // Reorder index 2 ('c') to index 0
    userQueue = mod.reorderQueueItem(userQueue, 2, 0);
    assert.deepEqual(userQueue.map((t) => t.id), ['c', 'd', 'b']);

    // Remove 'd'
    userQueue = mod.removeTrackFromQueue(userQueue, 'd');
    assert.deepEqual(userQueue.map((t) => t.id), ['c', 'b']);

    // Upcoming from context excludes current track 'a' AND priority items 'b'/'c'
    const upcoming = mod.getUpcomingFromContext([a, b, c, d], 'a', userQueue);
    assert.deepEqual(upcoming.map((t) => t.id), ['d']);
  });

  it('preserves full 120-song playlist queue and exact remaining order when jumping directly to a song from the queue', async () => {
    const mod = await import('./queue-engine');
    const fullPlaylist = Array.from({ length: 120 }, (_, i) =>
      makeTrack(`pl-${i + 1}`, `Track ${i + 1}`, `Artist ${i + 1}`),
    );
    const active = buildPlaylistQueue({
      currentTrack: fullPlaylist[0],
      playlistTracks: fullPlaylist,
      shuffle: false,
    });
    assert.equal(active.length, 120);

    // Selecting song #45 in the queue keeps the exact queue order without shuffling
    const jumped = mod.selectTrackInExistingQueue(active, fullPlaylist[44]);
    assert.deepEqual(
      jumped.map((t) => t.id),
      active.map((t) => t.id),
    );

    // Upcoming after song #45 strictly contains tracks #46..#120 (75 songs, zero 28-track cap!)
    const upcoming = mod.getUpcomingFromContext(jumped, fullPlaylist[44].id, []);
    assert.equal(upcoming.length, 75);
    assert.equal(upcoming[0].id, 'pl-46');
    assert.equal(upcoming[upcoming.length - 1].id, 'pl-120');

    // Earlier tracks strictly contains #1..#44 so every single song in the 120-song playlist is visible in Queue
    const earlier = mod.getEarlierFromContext(jumped, fullPlaylist[44].id, []);
    assert.equal(earlier.length, 44);
    assert.equal(earlier[0].id, 'pl-1');
    assert.equal(earlier[earlier.length - 1].id, 'pl-44');
    assert.equal(upcoming.length + earlier.length + 1, 120);
  });
});

