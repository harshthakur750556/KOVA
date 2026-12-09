import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Track, ListeningEvent } from './types';
import {
  buildUserTasteProfile,
  rankSmartAutoplayQueue,
  extractPrimaryArtistName,
} from './recommendation-engine';

function makeTrack(overrides: Partial<Track> & { id: string; title: string; artist: string }): Track {
  return {
    album: 'Test Album',
    year: 2025,
    durationSec: 210,
    codec: 'FLAC',
    bitDepth: 24,
    sampleRateKhz: 96,
    fileSizeBytes: 24_000_000,
    coverUrl: 'https://cdn-images.dzcdn.net/images/cover/abc/500x500.jpg',
    source: 'backend',
    synthPreset: 'solstice',
    addedAt: '2026-01-01T00:00:00.000Z',
    genre: 'Synth-Pop',
    bpm: 118,
    ...overrides,
  };
}

describe('Spotify-style Smart Autoplay Recommendation Engine', () => {
  it('extracts artist affinity, genre weights, and BPM centroid from playlist and history', () => {
    const playlist = [
      makeTrack({ id: 'p1', title: 'Blinding Lights', artist: 'The Weeknd', genre: 'Synth-Pop', bpm: 171, year: 2020 }),
      makeTrack({ id: 'p2', title: 'After Hours', artist: 'The Weeknd', genre: 'Synth-Pop', bpm: 109, year: 2020 }),
    ];
    const history: ListeningEvent[] = [
      {
        id: 'ev1',
        trackId: 'h1',
        title: 'Starboy',
        artist: 'The Weeknd',
        genre: 'R&B',
        codec: 'FLAC',
        qualityMode: 'original',
        durationListenedSec: 180,
        playedAt: new Date().toISOString(),
      },
    ];
    const profile = buildUserTasteProfile({ playlistTracks: playlist, listeningHistory: history });
    assert.equal(profile.topArtists[0], 'the weeknd');
    assert.ok(profile.genreWeights['synth pop'] > 0);
    assert.ok(profile.targetBpm >= 110 && profile.targetBpm <= 165);
  });

  it('strictly excludes every track already inside the played playlist by ID or normalized artist+title', () => {
    const playlist = [
      makeTrack({ id: 'sp-1', title: 'Blinding Lights', artist: 'The Weeknd' }),
      makeTrack({ id: 'sp-2', title: 'Levitating (feat. DaBaby)', artist: 'Dua Lipa' }),
    ];
    const candidates = [
      makeTrack({ id: 'sp-1', title: 'Blinding Lights', artist: 'The Weeknd' }), // same ID
      makeTrack({ id: 'dz-999', title: 'Levitating', artist: 'Dua Lipa' }), // same normalized signature
      makeTrack({ id: 'dz-100', title: 'Save Your Tears', artist: 'The Weeknd' }), // allowed!
      makeTrack({ id: 'dz-101', title: 'Physical', artist: 'Dua Lipa' }), // allowed!
    ];
    const profile = buildUserTasteProfile({ playlistTracks: playlist });
    const ranked = rankSmartAutoplayQueue({ candidates, profile, limit: 10 });
    const ids = ranked.map((r) => r.track.id);
    assert.ok(!ids.includes('sp-1'));
    assert.ok(!ids.includes('dz-999'));
    assert.deepEqual(ids.sort(), ['dz-100', 'dz-101']);
  });

  it('ranks taste-matched tracks higher than off-genre off-tempo tracks', () => {
    const playlist = [
      makeTrack({ id: 'p1', title: 'Midnight City', artist: 'M83', genre: 'Synth-Pop', bpm: 105, year: 2024 }),
    ];
    const profile = buildUserTasteProfile({ playlistTracks: playlist });
    const candidates = [
      makeTrack({ id: 'off', title: 'Heavy Slam', artist: 'Metal Band', genre: 'Death Metal', bpm: 195, year: 1985 }),
      makeTrack({ id: 'match', title: 'Nightcall', artist: 'Kavinsky', genre: 'Synth-Pop', bpm: 102, year: 2024 }),
    ];
    const ranked = rankSmartAutoplayQueue({
      candidates,
      profile,
      relatedArtistNames: ['Kavinsky'],
      limit: 5,
    });
    assert.equal(ranked[0].track.id, 'match');
    assert.ok(ranked[0].score > ranked[1].score);
  });

  it('applies Spotify-style artist diversity spreading so consecutive songs are not the same artist', () => {
    const playlist = [
      makeTrack({ id: 'p1', title: 'Seed Song', artist: 'The Weeknd', genre: 'R&B', bpm: 112 }),
    ];
    const profile = buildUserTasteProfile({ playlistTracks: playlist });
    const candidates = [
      makeTrack({ id: 'w1', title: 'Track A', artist: 'The Weeknd', genre: 'R&B', bpm: 112 }),
      makeTrack({ id: 'w2', title: 'Track B', artist: 'The Weeknd', genre: 'R&B', bpm: 113 }),
      makeTrack({ id: 'w3', title: 'Track C', artist: 'The Weeknd', genre: 'R&B', bpm: 111 }),
      makeTrack({ id: 'r1', title: 'Track D', artist: 'Bruno Mars', genre: 'R&B', bpm: 112 }),
      makeTrack({ id: 'r2', title: 'Track E', artist: 'SZA', genre: 'R&B', bpm: 114 }),
    ];
    const ranked = rankSmartAutoplayQueue({
      candidates,
      profile,
      relatedArtistNames: ['Bruno Mars', 'SZA'],
      limit: 5,
    });
    // First 3 should not all be the same artist back-to-back
    assert.notEqual(
      extractPrimaryArtistName(ranked[0].track.artist),
      extractPrimaryArtistName(ranked[1].track.artist),
    );
  });
});
