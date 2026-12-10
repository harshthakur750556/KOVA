import test from 'node:test';
import assert from 'node:assert/strict';
import { computeStorageStats, detectCodecFromFilename, detectHarvestProvider, filterTracks, formatBytes, formatCodecBadge, formatTime, groupTracksIntoAlbums, isHiResTrack, parseArtistAndTitle } from './audio-utils.ts';
import type { Track } from './types.ts';

const sampleTracks: Track[] = [
  { id: 't1', title: 'Solstice Drift', artist: 'Klara Vey', album: 'Solstice Drift', year: 2024, durationSec: 264, codec: 'FLAC', bitDepth: 24, sampleRateKhz: 96, fileSizeBytes: 84_000_000, coverUrl: '/covers/solstice-drift.webp', source: 'vault', synthPreset: 'solstice', offlineCached: true, addedAt: '2025-01-01T00:00:00.000Z' },
  { id: 't2', title: 'Zero Index', artist: 'Nora Vane', album: 'Chrome Nocturne', year: 2023, durationSec: 198, codec: 'MP3', bitDepth: 16, sampleRateKhz: 44.1, bitrateKbps: 320, fileSizeBytes: 8_200_000, coverUrl: '/covers/chrome-nocturne.webp', source: 'spotify', synthPreset: 'chrome', offlineCached: false, addedAt: '2025-01-02T00:00:00.000Z' },
  { id: 't3', title: 'Tape Study IV', artist: 'Klara Vey', album: 'Solstice Drift', year: 2024, durationSec: 210, codec: 'DSD64', bitDepth: 1, sampleRateKhz: 2822.4, fileSizeBytes: 142_000_000, coverUrl: '/covers/solstice-drift.webp', source: 'youtube', synthPreset: 'tape', offlineCached: true, addedAt: '2025-01-03T00:00:00.000Z' },
];

test('formatTime and formatBytes', () => { assert.equal(formatTime(65), '1:05'); assert.equal(formatBytes(1024 * 1024 * 84), '84.0 MB'); });
test('isHiResTrack and formatCodecBadge', () => { assert.equal(isHiResTrack(sampleTracks[0]), true); assert.equal(isHiResTrack(sampleTracks[1]), false); assert.equal(formatCodecBadge(sampleTracks[0], 'original'), 'FLAC 24/96'); assert.equal(formatCodecBadge(sampleTracks[0], 'data_saver'), 'OPUS 160K · SAVER'); });
test('detectCodecFromFilename', () => { assert.equal(detectCodecFromFilename('01.flac').codec, 'FLAC'); assert.equal(detectCodecFromFilename('s.dsf').codec, 'DSD64'); });
test('parseArtistAndTitle', () => { assert.deepEqual(parseArtistAndTitle('04 - Boards of Canada - Roygbiv.flac'), { artist: 'Boards of Canada', title: 'Roygbiv' }); });
test('detectHarvestProvider', () => { assert.equal(detectHarvestProvider('https://open.spotify.com/track/1'), 'spotify'); assert.equal(detectHarvestProvider('https://music.youtube.com/watch?v=1'), 'youtube'); assert.equal(detectHarvestProvider('Aphex Twin - Xtal'), 'search'); });
test('groupTracksIntoAlbums', () => { assert.equal(groupTracksIntoAlbums(sampleTracks).length, 2); });
test('filterTracks and computeStorageStats', () => { assert.equal(filterTracks(sampleTracks, '', 'hires').length, 2); assert.equal(computeStorageStats(sampleTracks, 1024 * 1024 * 1024).percent, 22); });
