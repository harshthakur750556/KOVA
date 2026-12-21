import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInitialHostingStatuses,
  detectHostingPlatformFromHost,
  detectServerHostingTarget,
  getHostingServicesCatalog,
  summarizeHostingState,
} from './hosting';

test('getHostingServicesCatalog returns all three official hosting services', () => {
  const catalog = getHostingServicesCatalog({});
  assert.deepEqual(
    catalog.map((s) => s.id),
    ['ai_studio', 'vercel', 'cloudflare'],
  );
  assert.equal(catalog[0].url, 'https://xeno-kova.ai.studio');
  assert.equal(catalog[1].url, 'https://xeno-kova.vercel.app');
  assert.equal(catalog[2].url, 'https://xeno-kova.harshthakur750556.workers.dev');
});

test('detectHostingPlatformFromHost resolves AI Studio, Vercel, Cloudflare, and localhost', () => {
  assert.equal(detectHostingPlatformFromHost('xeno-kova.ai.studio'), 'ai_studio');
  assert.equal(detectHostingPlatformFromHost('ais-abc123.us-west1.run.app'), 'ai_studio');
  assert.equal(detectHostingPlatformFromHost('xeno-kova.vercel.app'), 'vercel');
  assert.equal(detectHostingPlatformFromHost('xeno-kova.harshthakur750556.workers.dev'), 'cloudflare');
  assert.equal(detectHostingPlatformFromHost('localhost:3000'), 'local');
});

test('detectServerHostingTarget prefers explicit env or platform headers', () => {
  assert.equal(detectServerHostingTarget({ KOVA_HOSTING_TARGET: 'cloudflare' }, 'localhost'), 'cloudflare');
  assert.equal(detectServerHostingTarget({ VERCEL: '1' }, 'xeno-kova.vercel.app'), 'vercel');
  assert.equal(detectServerHostingTarget({ K_SERVICE: 'xeno-kova' }, 'xeno-kova.ai.studio'), 'ai_studio');
});

test('summarizeHostingState reports active functional service and under-progress notice', () => {
  const initial = buildInitialHostingStatuses('ai_studio');
  const mixed = initial.map((s) => {
    if (s.id === 'ai_studio') return { ...s, state: 'functional' as const };
    if (s.id === 'vercel') return { ...s, state: 'functional' as const };
    return { ...s, state: 'under_progress' as const };
  });

  const summary = summarizeHostingState(mixed, 'ai_studio');
  assert.equal(summary.allFunctional, false);
  assert.equal(summary.primaryFunctional.id, 'ai_studio');
  assert.equal(summary.functionalServices.length, 2);
  assert.equal(summary.underProgressServices.length, 1);
  assert.match(summary.headline, /AI Studio & Vercel are functional now/);
  assert.match(summary.noticeText, /Cloudflare is currently under progress/i);
});
