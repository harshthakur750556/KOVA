import test from 'node:test';
import assert from 'node:assert/strict';
import type { ArtistProfile, Track } from './types';
import { buildYearArtistRankings, formatFansCompact } from './discover-rankings';

function makeSong(id: string, title: string, artist: string): Track {
  return {
    id,
    title,
    artist,
    album: `${title} Album`,
    year: 2026,
    durationSec: 200,
    codec: 'FLAC',
    bitDepth: 24,
    sampleRateKhz: 96,
    fileSizeBytes: 24_000_000,
    coverUrl: 'https://cdn-images.dzcdn.net/images/cover/abc/500x500.jpg',
    source: 'backend',
    synthPreset: 'solstice',
    addedAt: '2026-01-01T00:00:00.000Z',
  };
}

test('buildYearArtistRankings assigns sequential ranks and caps each artist to top 5 songs', () => {
  const artists: ArtistProfile[] = [
    { id: 'a1', name: 'The Weeknd', imageUrl: 'https://example.com/w.jpg', genre: 'Pop', fansCount: 22_500_000, source: 'deezer' },
    { id: 'a1-dup', name: 'the weeknd', imageUrl: 'https://example.com/w2.jpg', genre: 'Pop', source: 'deezer' },
    { id: 'a2', name: 'Sabrina Carpenter', imageUrl: 'https://example.com/s.jpg', genre: 'Pop', fansCount: 8_200_000, source: 'deezer' },
  ];

  const songs: Record<string, Track[]> = {
    'the weeknd': Array.from({ length: 7 }, (_, i) => makeSong(`w-${i}`, `Hit ${i + 1}`, 'The Weeknd')),
    'sabrina carpenter': [makeSong('s-1', 'Espresso', 'Sabrina Carpenter')],
  };

  const ranked = buildYearArtistRankings({
    year: 2026,
    artists,
    topSongsByArtistKey: songs,
    limit: 10,
  });

  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].rank, 1);
  assert.equal(ranked[0].year, 2026);
  assert.equal(ranked[0].topSongs.length, 5);
  assert.equal(ranked[1].rank, 2);
  assert.equal(ranked[1].artist.name, 'Sabrina Carpenter');
  assert.equal(formatFansCompact(22_500_000), '22.5M fans');
});
