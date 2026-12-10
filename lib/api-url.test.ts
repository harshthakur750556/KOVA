import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeApiOrigin, resolveApiUrl } from './api-url';

test('normalizeApiOrigin strips trailing slashes and rejects malformed values', () => {
  assert.equal(normalizeApiOrigin('https://xeno-kova.vercel.app/'), 'https://xeno-kova.vercel.app');
  assert.equal(normalizeApiOrigin('http://127.0.0.1:3000///'), 'http://127.0.0.1:3000');
  assert.equal(normalizeApiOrigin(''), '');
  assert.equal(normalizeApiOrigin('javascript:alert(1)'), '');
});

test('resolveApiUrl prefixes relative /api routes only when an origin is configured', () => {
  assert.equal(
    resolveApiUrl('/api/catalog?category=home', 'https://xeno-kova.vercel.app'),
    'https://xeno-kova.vercel.app/api/catalog?category=home',
  );
  assert.equal(resolveApiUrl('/api/catalog?category=home', ''), '/api/catalog?category=home');
  assert.equal(resolveApiUrl('/covers/solstice-drift.webp', 'https://xeno-kova.vercel.app'), '/covers/solstice-drift.webp');
  assert.equal(
    resolveApiUrl('https://api.github.com/users/xeno', 'https://xeno-kova.vercel.app'),
    'https://api.github.com/users/xeno',
  );
});
