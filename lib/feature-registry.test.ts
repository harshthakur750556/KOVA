import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateFeatureRegistry,
  formatFeatureRegistryReport,
  getFeatureRegistry,
} from './feature-registry';

test('feature registry catalogs every core KOVA feature and developer beta tools without duplicate IDs', () => {
  const registry = getFeatureRegistry();
  assert.ok(registry.length >= 25);

  const ids = new Set<string>();
  for (const entry of registry) {
    assert.equal(ids.has(entry.id), false, `Duplicate feature ID: ${entry.id}`);
    ids.add(entry.id);
    assert.ok(entry.name.length > 0);
    assert.ok(entry.description.length > 0);
    assert.ok(entry.platforms.length > 0);
  }

  assert.ok(ids.has('audio_engine_dual_deck'));
  assert.ok(ids.has('offline_vault_idb'));
  assert.ok(ids.has('android_native_ytdlp'));
  assert.ok(ids.has('android_home_widgets'));
  assert.ok(ids.has('android_inplace_updater'));
  assert.ok(ids.has('dev_beta_logger'));
  assert.ok(ids.has('dev_log_exporter'));
  assert.ok(ids.has('dev_feature_registry'));
  assert.ok(ids.has('dev_native_log_file'));
});

test('evaluateFeatureRegistry separates beta_dev tools from stable channel cleanly', () => {
  const stableEval = evaluateFeatureRegistry({
    isBetaBuild: false,
    packageName: 'com.xeno.kova',
    offlineCount: 5,
    totalTracks: 20,
  });
  assert.equal(stableEval.buildChannel, 'stable');
  assert.equal(stableEval.packageName, 'com.xeno.kova');
  assert.equal(
    stableEval.entries.find((e) => e.id === 'dev_beta_logger')?.status,
    'beta_only',
  );
  assert.equal(
    stableEval.entries.find((e) => e.id === 'dev_feature_registry')?.status,
    'beta_only',
  );
  assert.equal(
    stableEval.entries.find((e) => e.id === 'dev_native_log_file')?.status,
    'beta_only',
  );

  const betaEval = evaluateFeatureRegistry({
    isBetaBuild: true,
    packageName: 'com.xeno.kova.beta',
    offlineCount: 5,
    totalTracks: 20,
  });
  assert.equal(betaEval.buildChannel, 'beta_dev');
  assert.equal(
    betaEval.entries.find((e) => e.id === 'dev_beta_logger')?.status,
    'active',
  );
  assert.equal(
    betaEval.entries.find((e) => e.id === 'dev_feature_registry')?.status,
    'active',
  );

  const formatted = formatFeatureRegistryReport(betaEval);
  assert.ok(formatted.includes('Channel=beta_dev'));
  assert.ok(formatted.includes('dev_feature_registry'));
  assert.ok(formatted.includes('android_native_ytdlp'));
});

test('evaluateFeatureRegistry reflects firestoreReachable accurately for firestore_cloud_sync', () => {
  const unreachable = evaluateFeatureRegistry({
    isBetaBuild: true,
    cloudUserUid: 'uid-abc123456',
    firestoreReachable: false,
  });
  const unreachableEntry = unreachable.entries.find((e) => e.id === 'firestore_cloud_sync');
  assert.ok(unreachableEntry);
  assert.notEqual(unreachableEntry.status, 'active');
  assert.equal(unreachableEntry.status, 'inactive');
  assert.ok(unreachableEntry.detail.toLowerCase().includes('unreachable'));

  const reachable = evaluateFeatureRegistry({
    isBetaBuild: true,
    cloudUserUid: 'uid-abc123456',
    firestoreReachable: true,
  });
  const reachableEntry = reachable.entries.find((e) => e.id === 'firestore_cloud_sync');
  assert.equal(reachableEntry?.status, 'active');
  assert.ok(reachableEntry?.detail.toLowerCase().includes('reachable'));

  const nullState = evaluateFeatureRegistry({
    isBetaBuild: true,
    firestoreReachable: null,
  });
  assert.equal(
    nullState.entries.find((e) => e.id === 'firestore_cloud_sync')?.status,
    'active',
  );

  const omitted = evaluateFeatureRegistry({
    isBetaBuild: true,
  });
  assert.equal(
    omitted.entries.find((e) => e.id === 'firestore_cloud_sync')?.status,
    'active',
  );
});

test('evaluateFeatureRegistry avoids contradictory Offline detail when navigator.onLine is false and firestoreReachable is true', () => {
  const hadOwnNavigator = Object.prototype.hasOwnProperty.call(globalThis, 'navigator');
  const prevNavigatorDesc = hadOwnNavigator
    ? Object.getOwnPropertyDescriptor(globalThis, 'navigator')
    : undefined;
  Object.defineProperty(globalThis, 'navigator', {
    value: { onLine: false },
    configurable: true,
    writable: true,
  });
  try {
    const reachableOffline = evaluateFeatureRegistry({
      isBetaBuild: true,
      cloudUserUid: null,
      firestoreReachable: true,
    });
    const entry = reachableOffline.entries.find((e) => e.id === 'firestore_cloud_sync');
    assert.equal(entry?.status, 'active');
    assert.ok(entry?.detail.includes('Ready (signed out)'));
    assert.ok(entry?.detail.includes('reachable'));
    assert.ok(!entry?.detail.toLowerCase().includes('offline'));

    const unknownOffline = evaluateFeatureRegistry({
      isBetaBuild: true,
      cloudUserUid: null,
      firestoreReachable: null,
    });
    const unknownEntry = unknownOffline.entries.find((e) => e.id === 'firestore_cloud_sync');
    assert.equal(unknownEntry?.status, 'inactive');
    assert.equal(unknownEntry?.detail, 'Offline — queued locally');
  } finally {
    if (hadOwnNavigator && prevNavigatorDesc) {
      Object.defineProperty(globalThis, 'navigator', prevNavigatorDesc);
    } else {
      delete (globalThis as { navigator?: unknown }).navigator;
    }
  }
});
