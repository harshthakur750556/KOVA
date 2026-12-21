import test from 'node:test';
import assert from 'node:assert/strict';
import { handleClientIndependentApiFallback } from './client-music-fallback';

test('handleClientIndependentApiFallback returns home catalog and genres even when remote hosts are offline', async () => {
  const failingFetch: typeof fetch = async () => {
    throw new Error('Network offline');
  };

  const homeRes = await handleClientIndependentApiFallback('/api/catalog?category=home', undefined, failingFetch);
  assert.ok(homeRes, 'expected fallback Response for /api/catalog?category=home');
  assert.equal(homeRes.status, 200);
  const homeJson = (await homeRes.json()) as {
    ok: boolean;
    trending: unknown[];
    latestReleases: unknown[];
    source: string;
  };
  assert.equal(homeJson.ok, true);
  assert.equal(homeJson.source, 'client_independent');
  assert.ok(homeJson.trending.length >= 3);
  assert.ok(homeJson.latestReleases.length >= 3);

  const genresRes = await handleClientIndependentApiFallback(
    '/api/catalog?category=discover_genres',
    undefined,
    failingFetch,
  );
  assert.ok(genresRes);
  const genresJson = (await genresRes.json()) as { ok: boolean; genres: Array<{ id: string }> };
  assert.equal(genresJson.ok, true);
  assert.ok(genresJson.genres.some((g) => g.id === 'electronic'));
});

test('handleClientIndependentApiFallback bypasses audio-proxy and answers health cleanly', async () => {
  const proxyRes = await handleClientIndependentApiFallback(
    '/api/audio-proxy?url=https%3A%2F%2Fexample.com%2Fa.mp3',
    undefined,
    globalThis.fetch,
  );
  assert.equal(proxyRes, null);

  const healthRes = await handleClientIndependentApiFallback('/api/health', undefined, globalThis.fetch);
  assert.ok(healthRes);
  assert.equal(healthRes.status, 200);
  const healthJson = (await healthRes.json()) as { ok: boolean; mode: string };
  assert.equal(healthJson.ok, true);
  assert.equal(healthJson.mode, 'client_independent');
});
