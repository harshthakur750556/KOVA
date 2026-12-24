import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAndroidWidgetPayloadJson,
  buildWidgetStateSnapshot,
  parseWidgetDeepLinkExpand,
  sanitizeDirectHttpsUrl,
} from './widget-bridge';
import type { Playlist, Track } from './types';

const sampleTracks: Track[] = [
  {
    id: 't1',
    title: 'Midnight Echo',
    artist: 'Luna Ray',
    album: 'Nocturne',
    year: 2026,
    durationSec: 215,
    codec: 'AAC',
    bitDepth: 16,
    sampleRateKhz: 44.1,
    fileSizeBytes: 5_000_000,
    coverUrl: 'https://example.com/c1.jpg',
    source: 'backend',
    directFullAudioUrl: 'https://aac.saavncdn.com/123_320.mp4',
    synthPreset: 'solstice',
    addedAt: '2026-12-20T00:00:00.000Z',
    offlineCached: true,
  },
  {
    id: 't2',
    title: 'Dawn Pulse',
    artist: 'Kaito',
    album: 'Horizon',
    year: 2026,
    durationSec: 184,
    codec: 'MP3',
    bitDepth: 16,
    sampleRateKhz: 44.1,
    fileSizeBytes: 4_000_000,
    coverUrl: 'https://example.com/c2.jpg',
    source: 'spotify',
    synthPreset: 'chrome',
    addedAt: '2026-12-21T00:00:00.000Z',
  },
];

const samplePlaylists: Playlist[] = [
  {
    id: 'pl-1',
    name: 'XenoSong',
    description: 'Default set',
    trackIds: ['t1', 't2'],
    isDefaultSet: true,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
];

test('sanitizeDirectHttpsUrl allows only full https stream URLs and rejects preview clips', () => {
  assert.equal(sanitizeDirectHttpsUrl('https://aac.saavncdn.com/a.mp4'), 'https://aac.saavncdn.com/a.mp4');
  assert.equal(sanitizeDirectHttpsUrl('http://insecure.example/a.mp3'), undefined);
  assert.equal(sanitizeDirectHttpsUrl('javascript:alert(1)'), undefined);
  assert.equal(sanitizeDirectHttpsUrl('https://p.scdn.co/mp3-preview/abc123?cid=999'), undefined);
  assert.equal(sanitizeDirectHttpsUrl('https://cdnt-preview.dzcdn.net/api/1/1/a/b/c/0/track.mp3'), undefined);
  assert.equal(sanitizeDirectHttpsUrl('https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/track.m4a'), undefined);
  assert.equal(sanitizeDirectHttpsUrl('https://cdns-preview-9.dzcdn.net/stream/c-9.mp3'), undefined);
});

test('buildWidgetStateSnapshot builds bounded playlist & track snapshots with directUrl overrides', () => {
  const map = new Map<string, string>([['t2', 'https://aac.saavncdn.com/override.mp4']]);
  const snap = buildWidgetStateSnapshot({
    theme: 'dark',
    isPlaying: true,
    isBuffering: false,
    currentTimeSec: 42,
    durationSec: 215,
    qualityMode: 'high_320',
    activeLyric: 'Under city lights',
    currentTrack: sampleTracks[0],
    playlists: samplePlaylists,
    allTracks: sampleTracks,
    activePlaylistId: 'pl-1',
    repeatMode: 'one',
    shuffle: true,
    activeSourceLabel: 'JioSaavn HD',
    directUrlMap: map,
    spectrum: [0.2, 0.8, 1.5, -0.3],
  });

  assert.equal(snap.activePlaylistName, 'XenoSong');
  assert.equal(snap.repeatMode, 'one');
  assert.equal(snap.shuffle, true);
  assert.equal(snap.activeSourceLabel, 'JioSaavn HD');
  assert.equal(snap.tracks.length, 2);
  assert.equal(snap.tracks[0].directUrl, 'https://aac.saavncdn.com/123_320.mp4');
  assert.equal(snap.tracks[1].directUrl, 'https://aac.saavncdn.com/override.mp4');
  assert.deepEqual(snap.spectrum, [0.2, 0.8, 1, 0]);
});

test('buildAndroidWidgetPayloadJson emits compact Android-safe queue & playlists JSON', () => {
  const snap = buildWidgetStateSnapshot({
    theme: 'dark',
    isPlaying: true,
    isBuffering: false,
    currentTimeSec: 12,
    durationSec: 184,
    qualityMode: 'original',
    activeLyric: '',
    currentTrack: sampleTracks[1],
    playlists: samplePlaylists,
    allTracks: sampleTracks,
    activePlaylistId: 'pl-1',
    spectrum: [],
  });
  const parsed = JSON.parse(buildAndroidWidgetPayloadJson(snap)) as {
    currentIndex: number;
    title: string;
    playlistName: string;
    tracks: Array<{ id: string; title: string }>;
    playlists: Array<{ id: string; name: string; tracks: Array<{ id: string }> }>;
  };
  assert.equal(parsed.currentIndex, 1);
  assert.equal(parsed.title, 'Dawn Pulse');
  assert.equal(parsed.playlistName, 'XenoSong');
  assert.equal(parsed.tracks.length, 2);
  assert.equal(parsed.playlists.length, 1);
  assert.equal(parsed.playlists[0].id, 'pl-1');
  assert.equal(parsed.playlists[0].tracks.length, 2);
});

test('parseWidgetDeepLinkExpand detects Android widget deep links and web query params', () => {
  assert.equal(parseWidgetDeepLinkExpand('kova://widget?expand=playlist'), true);
  assert.equal(parseWidgetDeepLinkExpand('?widget=playlist'), true);
  assert.equal(parseWidgetDeepLinkExpand('kova://auth?code=123'), false);
});
