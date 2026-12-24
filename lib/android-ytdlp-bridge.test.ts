import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeAndroidYtDlpQuery } from './android-ytdlp-bridge';

test('encodeAndroidYtDlpQuery emits both canonical Java keys and compact aliases', () => {
  const encoded = encodeAndroidYtDlpQuery({
    query: 'Alan Walker On & On',
    title: 'On & On',
    artist: 'Alan Walker',
    durationSec: 208.4,
  });
  assert.ok(encoded.startsWith('kova_q::'));
  const parsed = JSON.parse(encoded.slice('kova_q::'.length)) as Record<string, unknown>;
  assert.equal(parsed.title, 'On & On');
  assert.equal(parsed.artist, 'Alan Walker');
  assert.equal(parsed.durationSec, 208);
  assert.equal(parsed.t, 'On & On');
  assert.equal(parsed.a, 'Alan Walker');
  assert.equal(parsed.d, 208);
  assert.equal(parsed.q, 'Alan Walker On & On');
});

test('encodeAndroidYtDlpQuery falls back to raw query when title and artist are blank', () => {
  assert.equal(
    encodeAndroidYtDlpQuery({ query: '  raw search term  ' }),
    'raw search term',
  );
});
