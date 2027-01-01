import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateFeatureRegistry } from './feature-registry';
import {
  computeOverallStatus,
  getPublicStatusFeatures,
  isPublicFeature,
  mapSourcePoolToHealthOverrides,
  sanitizePublicServices,
  type PublicStatusServiceItem,
} from './status-checks';

test('isPublicFeature strictly excludes admin console and developer tools', () => {
  assert.equal(
    isPublicFeature({
      id: 'creator_admin_console',
      name: 'Creator Admin Console',
      category: 'developer',
      bridgeOrApi: '/admin',
    }),
    false,
  );
  assert.equal(
    isPublicFeature({
      id: 'custom_admin_health',
      name: 'Status',
      category: 'community',
    }),
    false,
  );
  assert.equal(
    isPublicFeature({
      id: 'secret_panel',
      name: 'Creator Console Status',
      category: 'sync_auth',
    }),
    false,
  );
  assert.equal(
    isPublicFeature({
      id: 'audio_engine_dual_deck',
      name: 'Dual-Deck Audio Engine',
      category: 'playback',
      bridgeOrApi: 'HTMLAudioElement / MediaSession',
    }),
    true,
  );
});

test('getPublicStatusFeatures strips every developer and admin entry from registry evaluation', () => {
  const evaluation = evaluateFeatureRegistry({ offlineCount: 2, totalTracks: 10, firestoreReachable: true });
  const publicItems = getPublicStatusFeatures(evaluation);

  assert.ok(publicItems.length > 10);
  for (const item of publicItems) {
    assert.notEqual(item.category, 'developer');
    assert.notEqual(item.id, 'creator_admin_console');
    assert.ok(!/admin/i.test(item.id), `Unexpected admin id: ${item.id}`);
    assert.ok(!/admin/i.test(item.name), `Unexpected admin name: ${item.name}`);
  }
});

test('mapSourcePoolToHealthOverrides translates backend source pool flags accurately', () => {
  const overrides = mapSourcePoolToHealthOverrides({
    jamendoConfigured: false,
    saavnMirrors: 3,
    audiusReady: true,
    archiveOrgReady: false,
    soundcloudReady: true,
    invidiousMirrors: 0,
    pipedMirrors: 2,
  });

  assert.equal(overrides.jiosaavn?.status, 'active');
  assert.equal(overrides.audius?.status, 'active');
  assert.equal(overrides.archive_org?.status, 'degraded');
  assert.equal(overrides.jamendo?.status, 'degraded');
  assert.equal(overrides.invidious?.status, 'degraded');
  assert.equal(overrides.piped?.status, 'active');
});

test('computeOverallStatus handles operational, degraded, core outage, and offline states', () => {
  const services: PublicStatusServiceItem[] = [
    { id: 'web_app', name: 'Web App', group: 'core', state: 'operational', summary: 'Serving requests' },
    { id: 'api_search', name: 'Search API', group: 'apis', state: 'operational', summary: 'Healthy' },
  ];

  const offlineRes = computeOverallStatus({ services, features: [], isOnline: false });
  assert.equal(offlineRes.overall, 'offline');

  const okRes = computeOverallStatus({ services, features: [], isOnline: true });
  assert.equal(okRes.overall, 'operational');
  assert.equal(okRes.counts.operational, 2);

  const degradedRes = computeOverallStatus({
    services: [...services, { id: 'src_jamendo', name: 'Jamendo', group: 'streaming', state: 'degraded', summary: 'Optional key missing' }],
    features: [],
    isOnline: true,
  });
  assert.equal(degradedRes.overall, 'degraded');
  assert.equal(degradedRes.counts.degraded, 1);

  const outageRes = computeOverallStatus({
    services: [{ id: 'api_core', name: 'Core API', group: 'core', state: 'unavailable', summary: 'Down' }],
    features: [],
    isOnline: true,
  });
  assert.equal(outageRes.overall, 'unavailable');
});

test('sanitizePublicServices removes any leaked admin service entries', () => {
  const cleaned = sanitizePublicServices([
    { id: 'web_core', name: 'Web Application', group: 'core', state: 'operational', summary: 'Up' },
    { id: 'admin_console', name: 'Admin Console', group: 'core', state: 'operational', summary: 'Up' },
  ]);
  assert.equal(cleaned.length, 1);
  assert.equal(cleaned[0]?.id, 'web_core');
});
