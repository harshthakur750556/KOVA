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
