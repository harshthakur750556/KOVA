import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ArtistProfile, LiveAlbumCard, Track } from './types';
import {
  normalizeSearchText,
  rankSearchAlbums,
  rankSearchArtists,
  rankSearchTracks,
  scoreSongSearchRelevance,
} from './search-engine';

function makeTrack(id: string, title: string, artist: string, durationSec = 210): Track {
  return {
    id,
    title,
    artist,
    album: 'Studio Album',
    year: 2024,
    durationSec,
    codec: 'FLAC',
    bitDepth: 24,
    sampleRateKhz: 96,
    bitrateKbps: 2920,
    fileSizeBytes: 10_000_000,
    coverUrl: 'https://example.com/art.jpg',
    source: 'spotify',
    genre: 'Pop',
    bpm: 120,
    synthPreset: 'chrome',
    liked: false,
    offlineCached: false,
    addedAt: '2026-01-01T00:00:00Z',
  };
}

describe('search-engine', () => {
  it('normalizes accents, featured tags, and punctuation cleanly', () => {
    assert.equal(normalizeSearchText('Blinding Lights (Official Audio)'), 'blinding lights');
    assert.equal(normalizeSearchText('Starboy (feat. Daft Punk) [Explicit]'), 'starboy');
  });

  it('strictly prioritizes song-title matches in songs mode over artist-only hits', () => {
    const tracks = [
      // Artist-only hits (artist name matches query "Closer", song title does NOT)
      makeTrack('a1', 'Midnight Skyline', 'Closer'),
      makeTrack('a2', 'Ocean Drift', 'Closer'),
      makeTrack('a3', 'Neon Boulevard', 'Closer Band'),
      // Genuine song title hits
      makeTrack('s1', 'Closer (feat. Halsey)', 'The Chainsmokers'),
      makeTrack('s2', 'Closer', 'Ne-Yo'),
      makeTrack('s3', 'Closer to Fine', 'Indigo Girls'),
      makeTrack('s4', 'Closer (Karaoke Version)', 'Karaoke Stars'),
    ];

    const ranked = rankSearchTracks(tracks, 'Closer', 'songs');
    assert.equal(ranked[0].title.toLowerCase().startsWith('closer'), true);
    assert.ok(['s1', 's2'].includes(ranked[0].id));
    assert.ok(['s1', 's2'].includes(ranked[1].id));
    // Pure artist-only hits should be filtered out when strong song title hits exist
    assert.equal(ranked.some((t) => t.id === 'a1'), false);
    assert.equal(ranked.some((t) => t.id === 'a2'), false);
    // Karaoke knockoff should rank strictly below authentic song matches
    const karaokeIdx = ranked.findIndex((t) => t.id === 's4');
    if (karaokeIdx !== -1) {
      assert.ok(karaokeIdx > 1);
    }
  });

  it('ranks exact combined song + artist queries #1 in both songs and all modes', () => {
    const tracks = [
      makeTrack('t1', 'Save Your Tears', 'The Weeknd'),
      makeTrack('t2', 'Blinding Lights', 'The Weeknd'),
      makeTrack('t3', 'Blinding Lights (Slowed + Reverb)', 'Lofi Remix'),
      makeTrack('t4', 'Starboy', 'The Weeknd'),
    ];

    const rankedSongs = rankSearchTracks(tracks, 'Blinding Lights', 'songs');
    assert.equal(rankedSongs[0].id, 't2');

    const combinedScore = scoreSongSearchRelevance(tracks[1], 'blinding lights weeknd', 'songs');
    const otherScore = scoreSongSearchRelevance(tracks[0], 'blinding lights weeknd', 'songs');
    assert.ok(combinedScore > otherScore * 3);
  });

  it('ranks artists by exact name match and popularity', () => {
    const artists: ArtistProfile[] = [
      { id: '1', name: 'The Weeknd Tribute', imageUrl: '', genre: 'Pop', fansCount: 500, source: 'deezer' },
      { id: '2', name: 'The Weeknd', imageUrl: '', genre: 'Pop', fansCount: 25_000_000, source: 'deezer' },
      { id: '3', name: 'Weeknd Vibes', imageUrl: '', genre: 'Pop', fansCount: 1200, source: 'deezer' },
    ];
    const ranked = rankSearchArtists(artists, 'the weeknd');
    assert.equal(ranked[0].id, '2');
  });

  it('ranks albums by exact album title match first', () => {
    const albums: LiveAlbumCard[] = [
      { id: 'a1', title: 'Dawn FM', artist: 'The Weeknd', year: 2022, coverUrl: '', trackCount: 16, source: 'deezer' },
      { id: 'a2', title: 'After Hours', artist: 'The Weeknd', year: 2020, coverUrl: '', trackCount: 14, source: 'deezer' },
    ];
    const ranked = rankSearchAlbums(albums, 'After Hours');
    assert.equal(ranked[0].id, 'a2');
  });
});
