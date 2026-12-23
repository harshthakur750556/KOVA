import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildYtDlpArgs,
  inferAudioMimeFromPath,
  sanitizeMediaQuery,
  sanitizeYouTubeVideoId,
  selectVerifiedYtDlpCandidate,
} from './ytdlp-engine';

test('validates YouTube video IDs strictly', () => {
  assert.equal(sanitizeYouTubeVideoId('kPyHa52OwSY'), 'kPyHa52OwSY');
  assert.equal(sanitizeYouTubeVideoId('kPyHa52OwSY; rm -rf /'), null);
  assert.equal(sanitizeYouTubeVideoId('short'), null);
});

test('sanitizes control characters in media queries', () => {
  assert.equal(
    sanitizeMediaQuery('We Were\nOnly\tYoung\0  Kodaline'),
    'We Were Only Young Kodaline',
  );
});

test('uses aria2c multi-connection downloader args when aria2c is available', () => {
  const args = buildYtDlpArgs({
    target: 'https://www.youtube.com/watch?v=kPyHa52OwSY',
    outputTemplate: '/tmp/kova/abc.%(ext)s',
    aria2cPath: '/usr/bin/aria2c',
    cookiesPath: '/etc/kova/cookies.txt',
    quality: 'original',
  });
  assert.ok(args.includes('--downloader'));
  assert.ok(args.includes('/usr/bin/aria2c'));
  assert.ok(args.includes('--cookies'));
  assert.ok(args.includes('/etc/kova/cookies.txt'));
  assert.ok(args.includes('--match-filter'));
  assert.equal(args[args.length - 1], 'https://www.youtube.com/watch?v=kPyHa52OwSY');
});

test('falls back to concurrent fragments when aria2c is not installed', () => {
  const args = buildYtDlpArgs({
    target: 'scsearch5:Kodaline We Were Only Young',
    outputTemplate: '/tmp/kova/abc.%(ext)s',
    isSearch: true,
    quality: 'data_saver',
  });
  assert.ok(!args.includes('--downloader'));
  assert.ok(args.includes('--concurrent-fragments'));
  assert.ok(args.includes('--playlist-items'));
  assert.ok(args.join(' ').includes('abr<=128'));
});

test('infers audio MIME types accurately', () => {
  assert.equal(inferAudioMimeFromPath('/tmp/song.m4a'), 'audio/mp4');
  assert.equal(inferAudioMimeFromPath('/tmp/song.webm'), 'audio/webm');
  assert.equal(inferAudioMimeFromPath('/tmp/song.mp3'), 'audio/mpeg');
});

test('selectVerifiedYtDlpCandidate rejects wrong artist, nightcore, and picks studio match', () => {
  const picked = selectVerifiedYtDlpCandidate(
    [
      {
        id: 'wrongArtist1',
        title: 'Starboy',
        uploader: 'Random Cover Channel',
        duration: 230,
      },
      {
        id: 'nightcore11',
        title: 'The Weeknd - Starboy (Nightcore)',
        uploader: 'Nightcore Mixes',
        duration: 185,
      },
      {
        id: 'wrongDur123',
        title: 'The Weeknd - Starboy (Official Audio)',
        uploader: 'The Weeknd - Topic',
        duration: 420,
      },
      {
        id: 'exactStd001',
        title: 'Starboy (Official Audio)',
        uploader: 'The Weeknd - Topic',
        duration: 230,
      },
    ],
    {
      title: 'Starboy',
      artist: 'The Weeknd',
      expectedDurationSec: 230,
    },
  );
  assert.equal(picked?.id, 'exactStd001');

  const noArtistMatch = selectVerifiedYtDlpCandidate(
    [
      {
        id: 'random12345',
        title: 'Starboy',
        uploader: 'Unrelated Band',
        duration: 230,
      },
    ],
    {
      title: 'Starboy',
      artist: 'The Weeknd',
      expectedDurationSec: 230,
    },
  );
  assert.equal(noArtistMatch, null);
});
