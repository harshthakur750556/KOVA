import test from 'node:test';
import assert from 'node:assert/strict';
import type { Playlist, Track } from './types';
import { buildPlaylistShareUrl, decodeSharedPlaylist, encodeSharedPlaylist } from './playlist-share';

const SAMPLE_TRACKS: Track[] = [
  {
    id: 'tr-1',
    title: 'Midnight Drift',
    artist: 'Klara Vey',
    album: 'Solstice',
    year: 2025,
    durationSec: 218,
    codec: 'FLAC',
    bitDepth: 24,
    sampleRateKhz: 96,
    fileSizeBytes: 50000000,
    coverUrl: '/covers/solstice-drift.webp',
    source: 'spotify',
    youtubeVideoId: 'dQw4w9WgXcQ',
    synthPreset: 'solstice',
    addedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'tr-2',
    title: 'Neon Echoes',
    artist: 'Søren Holt',
    album: 'Glass Meridian',
    year: 2025,
    durationSec: 194,
    codec: 'FLAC',
    bitDepth: 24,
    sampleRateKhz: 96,
    fileSizeBytes: 42000000,
    coverUrl: '/covers/glass-meridian.webp',
    source: 'youtube',
    synthPreset: 'meridian',
    addedAt: '2026-01-02T00:00:00.000Z',
  },
];

const SAMPLE_PLAYLIST: Playlist = {
  id: 'pl-xeno',
  name: 'Late Night Drive',
  description: 'Curated by xeno',
  coverUrl: '/covers/solstice-drift.webp',
  trackIds: ['tr-1', 'tr-2'],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
};

test('encodeSharedPlaylist and decodeSharedPlaylist round-trip playlist metadata and tracks', () => {
  const token = encodeSharedPlaylist(SAMPLE_PLAYLIST, SAMPLE_TRACKS);
  assert.ok(token.length > 20);
  const decoded = decodeSharedPlaylist(token);
  assert.ok(decoded);
  assert.equal(decoded.playlist.name, 'Late Night Drive');
  assert.equal(decoded.tracks.length, 2);
  assert.equal(decoded.tracks[0].title, 'Midnight Drift');
  assert.equal(decoded.tracks[0].youtubeVideoId, 'dQw4w9WgXcQ');
  assert.equal(decoded.tracks[1].artist, 'Søren Holt');
});

test('buildPlaylistShareUrl produces parseable sharedPlaylist query parameter', () => {
  const url = buildPlaylistShareUrl('https://kova.example.com/', SAMPLE_PLAYLIST, SAMPLE_TRACKS);
  const parsed = new URL(url);
  const token = parsed.searchParams.get('sharedPlaylist');
  assert.ok(token);
  const decoded = decodeSharedPlaylist(token);
  assert.equal(decoded?.playlist.name, 'Late Night Drive');
});

test('decodeSharedPlaylist safely rejects corrupted or empty payloads', () => {
  assert.equal(decodeSharedPlaylist(''), null);
  assert.equal(decodeSharedPlaylist('not-valid-base64!!!'), null);
  assert.equal(decodeSharedPlaylist('e30'), null);
});
