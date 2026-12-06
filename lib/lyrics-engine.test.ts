import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectExternalPlaylistProvider,
  getActiveLyricIndex,
  getFallbackLrcForTrack,
  parseExternalTracklistText,
  parseLrc,
} from './lyrics-engine.ts';

test('parseLrc parses multi-timestamp and standard LRC lines sorted chronologically', () => {
  const sample = `[00:15.50] Second line
[00:02.00] First line
[00:30.00][01:00.25] Chorus hook`;
  const lines = parseLrc(sample);
  assert.equal(lines.length, 4);
  assert.equal(lines[0].text, 'First line');
  assert.equal(lines[0].timeSec, 2);
  assert.equal(lines[1].text, 'Second line');
  assert.equal(lines[1].timeSec, 15.5);
  assert.equal(lines[3].timeSec, 60.25);
});

test('getActiveLyricIndex returns accurate synced index', () => {
  const lines = parseLrc(getFallbackLrcForTrack('Solstice Drift', 'Klara Vey', 248));
  assert.equal(getActiveLyricIndex(lines, 0), 0);
  assert.equal(getActiveLyricIndex(lines, 6.2), 1);
  assert.equal(getActiveLyricIndex(lines, 15), 2);
  assert.equal(getActiveLyricIndex([], 10), -1);
});

test('detectExternalPlaylistProvider detects Spotify, YouTube, Apple Music, Tidal, SoundCloud, and M3U', () => {
  assert.equal(detectExternalPlaylistProvider('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M'), 'spotify');
  assert.equal(detectExternalPlaylistProvider('https://music.youtube.com/playlist?list=PL12345'), 'youtube');
  assert.equal(detectExternalPlaylistProvider('https://music.apple.com/us/playlist/ambient/pl.u-123'), 'apple_music');
  assert.equal(detectExternalPlaylistProvider('https://tidal.com/browse/playlist/abc-123'), 'tidal');
  assert.equal(detectExternalPlaylistProvider('https://soundcloud.com/xeno/sets/late-night'), 'soundcloud');
  assert.equal(detectExternalPlaylistProvider('#EXTM3U\n#EXTINF:200,Aphex Twin - Xtal'), 'm3u');
});

test('parseExternalTracklistText parses M3U8 EXTINF and plain Artist - Track lines', () => {
  const m3u = `#EXTM3U
#EXTINF:245,Boards of Canada - Roygbiv
/music/roygbiv.flac
02. Nils Frahm - Says
Burial - Archangel`;
  const parsed = parseExternalTracklistText(m3u);
  assert.equal(parsed.length, 3);
  assert.deepEqual(parsed[0], { artist: 'Boards of Canada', title: 'Roygbiv' });
  assert.deepEqual(parsed[1], { artist: 'Nils Frahm', title: 'Says' });
  assert.deepEqual(parsed[2], { artist: 'Burial', title: 'Archangel' });
});
