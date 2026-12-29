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

test('evaluateFeatureRegistry reports degraded by default for source_jamendo and source_invidious_piped', () => {
  const prevJamendo = process.env.JAMENDO_CLIENT_ID;
  delete process.env.JAMENDO_CLIENT_ID;
  try {
    const evalResult = evaluateFeatureRegistry({ isBetaBuild: true });
    const jamendo = evalResult.entries.find((e) => e.id === 'source_jamendo');
    const invidious = evalResult.entries.find((e) => e.id === 'source_invidious_piped');

    assert.ok(jamendo);
    assert.ok(invidious);
    assert.notEqual(jamendo.status, 'active');
    assert.equal(jamendo.status, 'degraded');
    assert.ok(jamendo.detail.includes('JAMENDO_CLIENT_ID'));

    assert.notEqual(invidious.status, 'active');
    assert.equal(invidious.status, 'degraded');
    assert.ok(invidious.detail.toLowerCase().includes('mirror'));

    process.env.JAMENDO_CLIENT_ID = 'test-client-id-123';
    const configured = evaluateFeatureRegistry({ isBetaBuild: true });
    const jamendoConfigured = configured.entries.find((e) => e.id === 'source_jamendo');
    assert.equal(jamendoConfigured?.status, 'active');
    assert.equal(jamendoConfigured?.detail, 'Ready');
    const invidiousStillDegraded = configured.entries.find((e) => e.id === 'source_invidious_piped');
    assert.equal(invidiousStillDegraded?.status, 'degraded');
  } finally {
    if (prevJamendo === undefined) {
      delete process.env.JAMENDO_CLIENT_ID;
    } else {
      process.env.JAMENDO_CLIENT_ID = prevJamendo;
    }
  }
});

test('evaluateFeatureRegistry honors sourceHealth overrides and offline state for jamendo/invidious_piped', () => {
  const prevJamendo = process.env.JAMENDO_CLIENT_ID;
  delete process.env.JAMENDO_CLIENT_ID;
  try {
    const overridden = evaluateFeatureRegistry({
      isBetaBuild: true,
      sourceHealth: {
        jamendo: { status: 'active', detail: 'Verified via /api/health' },
        invidious_piped: { status: 'unavailable', detail: 'All mirrors returning 429' },
      },
    });
    const jamendo = overridden.entries.find((e) => e.id === 'source_jamendo');
    const invidious = overridden.entries.find((e) => e.id === 'source_invidious_piped');
    assert.equal(jamendo?.status, 'active');
    assert.equal(jamendo?.detail, 'Verified via /api/health');
    assert.equal(invidious?.status, 'unavailable');
    assert.equal(invidious?.detail, 'All mirrors returning 429');

    const formatted = formatFeatureRegistryReport(overridden);
    assert.ok(formatted.includes('[UNAVAILABLE]'));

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
      const offline = evaluateFeatureRegistry({
        isBetaBuild: true,
        sourceHealth: {
          jamendo: { status: 'active', detail: 'Should be overridden when offline' },
          invidious_piped: { status: 'active', detail: 'Should be overridden when offline' },
        },
      });
      const offlineJamendo = offline.entries.find((e) => e.id === 'source_jamendo');
      const offlineInvidious = offline.entries.find((e) => e.id === 'source_invidious_piped');
      assert.equal(offlineJamendo?.status, 'inactive');
      assert.equal(offlineJamendo?.detail, 'Offline');
      assert.equal(offlineInvidious?.status, 'inactive');
      assert.equal(offlineInvidious?.detail, 'Offline');
    } finally {
      if (hadOwnNavigator && prevNavigatorDesc) {
        Object.defineProperty(globalThis, 'navigator', prevNavigatorDesc);
      } else {
        delete (globalThis as { navigator?: unknown }).navigator;
      }
    }
  } finally {
    if (prevJamendo === undefined) {
      delete process.env.JAMENDO_CLIENT_ID;
    } else {
      process.env.JAMENDO_CLIENT_ID = prevJamendo;
    }
  }
});

test('feature registry registers source_archive_org and source_soundcloud and honors all sourceHealth overrides', () => {
  const ids = new Set(getFeatureRegistry().map((e) => e.id));
  assert.ok(ids.has('source_archive_org'));
  assert.ok(ids.has('source_soundcloud'));

  const defaults = evaluateFeatureRegistry({ isBetaBuild: true });
  const archiveDefault = defaults.entries.find((e) => e.id === 'source_archive_org');
  const soundcloudDefault = defaults.entries.find((e) => e.id === 'source_soundcloud');
  assert.equal(archiveDefault?.status, 'active');
  assert.equal(soundcloudDefault?.status, 'degraded');
  assert.ok(soundcloudDefault?.detail.includes('HLS'));

  const overridden = evaluateFeatureRegistry({
    isBetaBuild: true,
    sourceHealth: {
      saavn_mirror: { status: 'degraded', detail: '2 mirrors cooling down' },
      audius: { status: 'unavailable', detail: 'Audius gateway unreachable' },
      archive_org: { status: 'degraded', detail: 'Archive.org timeout' },
      soundcloud: { status: 'active', detail: 'Unencrypted HLS ready' },
      invidious: { status: 'unavailable', detail: 'Invidious 403' },
      piped: { status: 'unavailable', detail: 'Piped 502' },
      youtube_music: { status: 'active', detail: 'yt-dlp ready' },
    },
  });

  assert.equal(overridden.entries.find((e) => e.id === 'source_jiosaavn')?.status, 'degraded');
  assert.equal(overridden.entries.find((e) => e.id === 'source_audius')?.status, 'unavailable');
  assert.equal(overridden.entries.find((e) => e.id === 'source_archive_org')?.status, 'degraded');
  assert.equal(overridden.entries.find((e) => e.id === 'source_soundcloud')?.status, 'active');
  assert.equal(overridden.entries.find((e) => e.id === 'source_invidious_piped')?.status, 'unavailable');
  assert.equal(overridden.entries.find((e) => e.id === 'source_youtube_ytdlp')?.detail, 'yt-dlp ready');
});

test('client-music-fallback decodes HTML entities, caches /api/health source summary, and applies strict Audius/Archive filters', async () => {
  const {
    decodeHtmlEntitiesBasic,
    fetchSourceHealthSummary,
    resetSourceHealthSummaryCache,
    resolveArchiveOrgDirectClient,
    resolveAudiusDirectClient,
    resolveSaavnMirrorDirectClient,
    toFeatureRegistrySourceHealth,
  } = await import('./client-music-fallback');

  assert.equal(decodeHtmlEntitiesBasic('Rock &amp; Roll &quot;Live&quot; &#039;99'), 'Rock & Roll "Live" \'99');
  assert.equal(decodeHtmlEntitiesBasic('A&#x27;B &lt;C&gt;'), "A'B <C>");

  resetSourceHealthSummaryCache();
  let healthCalls = 0;
  const mockHealthFetch = (async () => {
    healthCalls += 1;
    return new Response(
      JSON.stringify({
        ok: true,
        sources: {
          jamendoConfigured: false,
          saavnMirrors: 2,
          audiusReady: true,
          archiveOrgReady: true,
          soundcloudReady: false,
          invidiousMirrors: 0,
          pipedMirrors: 0,
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as unknown as typeof fetch;

  const h1 = await fetchSourceHealthSummary({ fetchImpl: mockHealthFetch });
  const h2 = await fetchSourceHealthSummary({ fetchImpl: mockHealthFetch });
  assert.equal(healthCalls, 1);
  assert.equal(h1?.saavnMirrors, 2);
  assert.equal(h2?.audiusReady, true);
  const mapped = toFeatureRegistrySourceHealth(h1);
  assert.equal(mapped?.jamendo?.status, 'degraded');
  assert.equal(mapped?.saavn_mirror?.status, 'active');
  assert.equal(mapped?.invidious_piped?.status, 'degraded');
  assert.equal(mapped?.soundcloud?.status, 'degraded');
  resetSourceHealthSummaryCache();

  // Saavn mirror decodes HTML entities and picks 320kbps
  const saavnHits = await resolveSaavnMirrorDirectClient({
    title: 'Rock & Roll',
    artist: 'Test Artist',
    durationSec: 200,
    fetchImpl: (async () =>
      new Response(
        JSON.stringify({
          data: {
            results: [
              {
                name: 'Rock &amp; Roll',
                duration: 200,
                artists: { primary: [{ name: 'Test Artist' }] },
                downloadUrl: [
                  { quality: '96kbps', url: 'https://aac.saavncdn.com/test_96.mp4' },
                  { quality: '320kbps', url: 'https://aac.saavncdn.com/test_320.mp4' },
                ],
              },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as unknown as typeof fetch,
  });
  assert.equal(saavnHits.length, 1);
  assert.equal(saavnHits[0].url, 'https://aac.saavncdn.com/test_320.mp4');
  assert.ok(saavnHits[0].sourceLabel.includes('320K'));

  // Audius 2-tier: rejects remix/short clips, allows [11-char] only in Tier 2 with title+artist+duration match
  const audiusHits = await resolveAudiusDirectClient({
    title: 'Cruel Summer',
    artist: 'Taylor Swift',
    durationSec: 178,
    fetchImpl: (async () =>
      new Response(
        JSON.stringify({
          data: [
            {
              id: 'bad_remix',
              title: 'Taylor Swift - Cruel Summer (Remix)',
              duration: 178,
              user: { name: 'Taylor Swift', is_verified: true },
            },
            {
              id: 'bad_clip',
              title: 'Taylor Swift - Cruel Summer',
              duration: 32,
              user: { name: 'Taylor Swift', is_verified: true },
            },
            {
              id: 'tier2_ok',
              title: 'Taylor Swift - Cruel Summer (Official Audio) [ic8j13piAhQ]',
              orig_filename: 'Taylor Swift - Cruel Summer (Official Audio) [ic8j13piAhQ].mp3',
              duration: 179,
              play_count: 661,
              user: { name: 'Community Uploader', is_verified: false },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as unknown as typeof fetch,
  });
  assert.equal(audiusHits.length, 1);
  assert.ok(audiusHits[0].url.includes('/v1/tracks/tier2_ok/stream'));
  assert.equal(audiusHits[0].sourceLabel, 'Audius Open MP3');

  // Archive.org rejects VOA/radio/1-hour/small files and accepts exact full-length MP3
  const archiveHits = await resolveArchiveOrgDirectClient({
    title: 'Tokyo Drift',
    artist: 'Teriyaki Boyz',
    durationSec: 255,
    fetchImpl: (async (url: RequestInfo | URL) => {
      const s = String(url);
      if (s.includes('advancedsearch.php')) {
        return new Response(
          JSON.stringify({
            response: {
              docs: [
                { identifier: 'voa-radio-tokyo-drift', title: 'VOA Radio Tokyo Drift', creator: 'Teriyaki Boyz' },
                { identifier: 'tokyo-drift-1-hour', title: 'Tokyo Drift 1 Hour Loop', creator: 'Teriyaki Boyz' },
                {
                  identifier: '01-teriyaki-boyz-tokyo-drift',
                  title: 'Tokyo Drift',
                  creator: 'Teriyaki Boyz',
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          files: [
            { name: 'short.mp3', size: '300000', length: '30', title: 'Tokyo Drift', artist: 'Teriyaki Boyz' },
            {
              name: '01 Teriyaki Boyz - Tokyo Drift.mp3',
              size: '10292125',
              length: '255.22',
              title: 'Tokyo Drift',
              artist: 'Teriyaki Boyz',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as unknown as typeof fetch,
  });
  assert.equal(archiveHits.length, 1);
  assert.equal(archiveHits[0].sourceId, 'archive_org');
  assert.equal(archiveHits[0].sourceLabel, 'Archive.org MP3');
  assert.ok(archiveHits[0].url.includes('01-teriyaki-boyz-tokyo-drift'));
});
