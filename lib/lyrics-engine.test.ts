import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanTrackTitleForSearch,
  detectExternalPlaylistProvider,
  extractPrimaryArtist,
  getActiveLyricIndex,
  getLiveLyricStageSnapshot,
  parseExternalTracklistText,
  parseLrc,
  parsePlainLyrics,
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

test('getActiveLyricIndex returns accurate synced index for real LRC timestamps', () => {
  const lrc = `[00:00.07] You say you love me
[00:03.77] You say you care
[00:07.71] And when you're with me`;
  const lines = parseLrc(lrc);
  assert.equal(getActiveLyricIndex(lines, 0), 0);
  assert.equal(getActiveLyricIndex(lines, 4.0), 1);
  assert.equal(getActiveLyricIndex(lines, 8.2), 2);
  assert.equal(getActiveLyricIndex([], 10), -1);
});

test('getLiveLyricStageSnapshot reports intro, active line transitions, next preview, and empty state', () => {
  const emptySnap = getLiveLyricStageSnapshot([], 12);
  assert.equal(emptySnap.phase, 'empty');
  assert.equal(emptySnap.hasLyrics, false);

  const lines = parseLrc('[00:05.00] First breath\n[00:10.00] Midnight glow\n[00:16.00] Fade away');
  const introSnap = getLiveLyricStageSnapshot(lines, 1.5);
  assert.equal(introSnap.phase, 'intro');
  assert.equal(introSnap.currentLine, null);
  assert.equal(introSnap.nextLine?.text, 'First breath');

  const midSnap = getLiveLyricStageSnapshot(lines, 11.2);
  assert.equal(midSnap.phase, 'active');
  assert.equal(midSnap.activeIndex, 1);
  assert.equal(midSnap.currentLine?.text, 'Midnight glow');
  assert.equal(midSnap.nextLine?.text, 'Fade away');

  const lastSnap = getLiveLyricStageSnapshot(lines, 20);
  assert.equal(lastSnap.phase, 'active');
  assert.equal(lastSnap.activeIndex, 2);
  assert.equal(lastSnap.nextLine, null);
});

test('cleanTrackTitleForSearch and extractPrimaryArtist normalize noisy Spotify metadata', () => {
  assert.equal(cleanTrackTitleForSearch('Kesariya (From "Brahmastra")'), 'Kesariya');
  assert.equal(cleanTrackTitleForSearch('Blinding Lights - Radio Edit'), 'Blinding Lights');
  assert.equal(extractPrimaryArtist('Pritam, Arijit Singh, Amitabh Bhattacharya'), 'Pritam');
});

test('parsePlainLyrics evenly distributes plain lyrics across track duration', () => {
  const lines = parsePlainLyrics('Line one\n\nLine two\nLine three', 192);
  assert.equal(lines.length, 3);
  assert.equal(lines[0].timeSec, 0);
  assert.equal(lines[1].timeSec, 60);
  assert.equal(lines[2].timeSec, 120);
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
