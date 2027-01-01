import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RELEASE_TARGET_SPECS,
  buildCanonicalLatestDownloadUrl,
  buildCanonicalManifestUrl,
  buildDirectDownloadEndpoint,
  buildDirectTagLatestDownloadUrl,
  buildGitHubWorkflowUrl,
  fetchDirectGitHubReleaseFallback,
  getReleaseTargetSpec,
  isNewerAndroidRelease,
  parseAndroidVersionFromAssetName,
  parseVersionFromAssetName,
  parseAndroidVersionManifest,
  readEnvReleaseOverrides,
  resolveReleaseTargets,
  selectFreshestReleaseAndAssets,
  selectPreferredAssetForTarget,
} from './release-links';

const TEST_REPO = 'harshthakur750556/KOVA';

test('release target specs resolve windows, linux, android stable, and android beta cleanly', () => {
  assert.equal(getReleaseTargetSpec('windows_exe')?.format, 'EXE');
  assert.equal(getReleaseTargetSpec('linux_deb')?.format, 'DEB');
  assert.equal(getReleaseTargetSpec('android_apk')?.format, 'APK');
  assert.equal(getReleaseTargetSpec('android_beta_apk')?.format, 'APK');
  assert.equal(getReleaseTargetSpec('unknown'), null);
});

test('direct download endpoints never link to GitHub Actions workflow pages', () => {
  for (const spec of RELEASE_TARGET_SPECS) {
    const endpoint = buildDirectDownloadEndpoint(spec.id);
    const canonical = buildCanonicalLatestDownloadUrl(TEST_REPO, spec.defaultFileName);
    assert.ok(endpoint.startsWith('/api/github-release/download?target='));
    assert.equal(endpoint.includes('/actions/'), false);
    assert.ok(canonical.includes('/releases/latest/download/'));
    assert.equal(canonical.includes('/actions/'), false);
  }
  assert.equal(
    buildDirectDownloadEndpoint('windows_exe', 'v2.4.0'),
    '/api/github-release/download?target=windows_exe&v=v2.4.0',
  );
});

test('resolveReleaseTargets prefers direct release assets and Setup installer over Portable exe', () => {
  const resolved = resolveReleaseTargets({
    repo: TEST_REPO,
    assets: [
      {
        name: 'KOVA-Portable-latest.exe',
        browser_download_url: `https://github.com/${TEST_REPO}/releases/download/latest/KOVA-Portable-latest.exe`,
        size: 80_000_000,
      },
      {
        name: 'KOVA-Setup-latest.exe',
        browser_download_url: `https://github.com/${TEST_REPO}/releases/download/latest/KOVA-Setup-latest.exe`,
        size: 84_000_000,
      },
      {
        name: 'kova-studio_2.1.0_amd64.deb',
        browser_download_url: `https://github.com/${TEST_REPO}/releases/download/latest/kova-studio_2.1.0_amd64.deb`,
        size: 62_000_000,
      },
    ],
    localSizes: { android_apk: 24_000_000 },
  });

  assert.equal(resolved.length, 4);
  const win = resolved.find((r) => r.id === 'windows_exe')!;
  const lin = resolved.find((r) => r.id === 'linux_deb')!;
  const andr = resolved.find((r) => r.id === 'android_apk')!;

  assert.equal(win.source, 'github_release');
  assert.equal(win.available, true);
  assert.equal(win.fileName, 'KOVA-Setup-latest.exe');
  assert.equal(win.downloadUrl, '/api/github-release/download?target=windows_exe');
  assert.equal(lin.source, 'github_release');
  assert.equal(lin.available, true);
  assert.equal(andr.source, 'local');
  assert.equal(andr.available, true);
  assert.equal(andr.downloadUrl, '/api/github-release/download?target=android_apk');
});

test('selectFreshestReleaseAndAssets picks newer artifacts over stale releases and ignores drafts', () => {
  const oldRelease = {
    id: 1,
    tag_name: 'v1.0.0',
    published_at: '2026-10-01T10:00:00Z',
    html_url: `https://github.com/${TEST_REPO}/releases/tag/v1.0.0`,
    assets: [
      {
        name: 'KOVA-Setup-1.0.0.exe',
        browser_download_url: `https://github.com/${TEST_REPO}/releases/download/v1.0.0/KOVA-Setup-1.0.0.exe`,
        size: 70_000_000,
        updated_at: '2026-10-01T10:05:00Z',
      },
      {
        name: 'KOVA-android-1.0.0.apk',
        browser_download_url: `https://github.com/${TEST_REPO}/releases/download/v1.0.0/KOVA-android-1.0.0.apk`,
        size: 20_000_000,
        updated_at: '2026-10-01T10:05:00Z',
      },
    ],
  };

  const latestRollingRelease = {
    id: 2,
    tag_name: 'latest',
    published_at: '2026-10-01T08:00:00Z',
    html_url: `https://github.com/${TEST_REPO}/releases/tag/latest`,
    assets: [
      {
        name: 'KOVA-Setup-latest.exe',
        browser_download_url: `https://github.com/${TEST_REPO}/releases/download/latest/KOVA-Setup-latest.exe`,
        size: 85_000_000,
        updated_at: '2026-12-11T09:30:00Z',
      },
      {
        name: 'KOVA-android-latest.apk',
        browser_download_url: `https://github.com/${TEST_REPO}/releases/download/latest/KOVA-android-latest.apk`,
        size: 25_000_000,
        updated_at: '2026-12-11T09:31:00Z',
      },
    ],
  };

  const draftRelease = {
    id: 3,
    tag_name: 'v9.9.9-draft',
    draft: true,
    published_at: '2026-12-12T00:00:00Z',
    assets: [
      {
        name: 'KOVA-Setup-draft.exe',
        browser_download_url: `https://github.com/${TEST_REPO}/releases/download/v9.9.9-draft/KOVA-Setup-draft.exe`,
        size: 90_000_000,
        updated_at: '2026-12-12T00:00:00Z',
      },
    ],
  };

  const picked = selectFreshestReleaseAndAssets([oldRelease, latestRollingRelease, draftRelease]);
  assert.equal(picked.primaryRelease?.tag_name, 'latest');

  const winSpec = getReleaseTargetSpec('windows_exe')!;
  const chosenWin = selectPreferredAssetForTarget([oldRelease, latestRollingRelease, draftRelease], winSpec);
  assert.equal(chosenWin?.asset.name, 'KOVA-Setup-latest.exe');
  assert.equal(chosenWin?.release.tag_name, 'latest');

  const resolved = resolveReleaseTargets({
    repo: TEST_REPO,
    assets: picked.freshestAssets,
    assetReleaseUrls: picked.assetReleaseUrls,
  });
  assert.equal(resolved.find((t) => t.id === 'windows_exe')?.fileName, 'KOVA-Setup-latest.exe');
  assert.equal(resolved.find((t) => t.id === 'android_apk')?.fileName, 'KOVA-android-latest.apk');
});

test('resolveReleaseTargets supports env overrides and marks unverified targets pending_release', () => {
  const overrides = readEnvReleaseOverrides({
    KOVA_WINDOWS_DOWNLOAD_URL: 'https://cdn.example.com/KOVA-Setup.exe',
    KOVA_ANDROID_DOWNLOAD_URL: 'not-a-valid-url',
  });
  assert.equal(overrides.windows_exe, 'https://cdn.example.com/KOVA-Setup.exe');
  assert.equal(overrides.android_apk, undefined);

  const resolved = resolveReleaseTargets({
    repo: TEST_REPO,
    directOverrides: overrides,
    canonicalReachable: { linux_deb: true },
  });

  const win = resolved.find((r) => r.id === 'windows_exe')!;
  const lin = resolved.find((r) => r.id === 'linux_deb')!;
  const andr = resolved.find((r) => r.id === 'android_apk')!;

  assert.equal(win.source, 'env_override');
  assert.equal(win.available, true);
  assert.equal(win.upstreamUrl, 'https://cdn.example.com/KOVA-Setup.exe');
  assert.equal(lin.source, 'github_latest_canonical');
  assert.equal(lin.available, true);
  assert.equal(andr.source, 'pending_release');
  assert.equal(andr.available, false);
  assert.equal(andr.releasesUrl, `https://github.com/${TEST_REPO}/releases`);
});

test('parses merged APK version names, compares updates, and points workflow link to kova-pipeline.yml', () => {
  assert.equal(
    buildGitHubWorkflowUrl(TEST_REPO),
    `https://github.com/${TEST_REPO}/actions/workflows/kova-pipeline.yml`,
  );

  const parsed = parseAndroidVersionFromAssetName('KOVA-android-v0.1.42-2026.12.22.apk');
  assert.deepEqual(parsed, {
    versionName: '0.1.42-2026.12.22',
    versionCode: 1042,
    buildDate: '2026.12.22',
  });

  const parsedV2Stable = parseAndroidVersionFromAssetName('KOVA-android-v2.0.0-2026.12.31.apk');
  assert.deepEqual(parsedV2Stable, {
    versionName: '2.0.0-2026.12.31',
    versionCode: 2000,
    buildDate: '2026.12.31',
  });

  const parsedV2Beta = parseAndroidVersionFromAssetName('KOVA-beta-android-v2.0.42-2026.12.31.apk');
  assert.deepEqual(parsedV2Beta, {
    versionName: '2.0.42-2026.12.31',
    versionCode: 2042,
    buildDate: '2026.12.31',
  });

  assert.equal(
    isNewerAndroidRelease(
      { versionName: '0.1.42-2026.12.22', versionCode: 1042, packageName: 'com.xeno.kova' },
      { versionName: '2.0.0-2026.12.31', versionCode: 2000, packageName: 'com.xeno.kova' },
    ),
    true,
  );

  assert.equal(parseAndroidVersionFromAssetName('KOVA-android-latest.apk'), null);
  assert.equal(
    isNewerAndroidRelease(
      { versionName: '0.1.41-2026.12.21', versionCode: 1041 },
      { versionName: '0.1.42-2026.12.22', versionCode: 1042 },
    ),
    true,
  );
  assert.equal(
    isNewerAndroidRelease(
      { versionName: '0.1.42-2026.12.22', versionCode: 1042 },
      { versionName: '0.1.42-2026.12.22', versionCode: 1042 },
    ),
    false,
  );
  assert.equal(
    isNewerAndroidRelease(
      { versionName: '0.1.41-2026.12.21', versionCode: 1041, packageName: 'com.xeno.kova' },
      { versionName: '0.1.42-2026.12.22', versionCode: 1042, packageName: 'com.xeno.kova.beta' },
    ),
    false,
  );
  assert.equal(
    isNewerAndroidRelease(
      { versionName: '0.1.41-2026.12.21', versionCode: 1041, packageName: 'com.xeno.kova.beta' },
      { versionName: '0.1.42-2026.12.22', versionCode: 1042, packageName: 'com.xeno.kova.beta' },
    ),
    true,
  );

  const picked = selectPreferredAssetForTarget(
    [
      {
        id: 9,
        tag_name: 'latest',
        published_at: '2026-12-22T12:00:00Z',
        assets: [
          {
            name: 'KOVA-android-latest.apk',
            browser_download_url: `https://github.com/${TEST_REPO}/releases/download/latest/KOVA-android-latest.apk`,
            size: 26_000_000,
            updated_at: '2026-12-22T12:00:00Z',
          },
          {
            name: 'KOVA-android-v0.1.42-2026.12.22.apk',
            browser_download_url: `https://github.com/${TEST_REPO}/releases/download/latest/KOVA-android-v0.1.42-2026.12.22.apk`,
            size: 26_000_000,
            updated_at: '2026-12-22T12:00:00Z',
          },
        ],
      },
    ],
    getReleaseTargetSpec('android_apk')!,
  );
  assert.equal(picked?.asset.name, 'KOVA-android-v0.1.42-2026.12.22.apk');
});

test('dual APK selection strictly isolates stable android_apk and developer android_beta_apk', () => {
  const dualRelease = {
    id: 42,
    tag_name: 'latest',
    published_at: '2026-12-24T12:00:00Z',
    assets: [
      {
        name: 'KOVA-android-v0.1.99-2026.12.24.apk',
        browser_download_url: `https://github.com/${TEST_REPO}/releases/download/latest/KOVA-android-v0.1.99-2026.12.24.apk`,
        size: 26_000_000,
        updated_at: '2026-12-24T12:00:00Z',
      },
      {
        name: 'KOVA-android-latest.apk',
        browser_download_url: `https://github.com/${TEST_REPO}/releases/download/latest/KOVA-android-latest.apk`,
        size: 26_000_000,
        updated_at: '2026-12-24T12:00:01Z',
      },
      {
        name: 'KOVA-beta-android-v0.1.99-2026.12.24.apk',
        browser_download_url: `https://github.com/${TEST_REPO}/releases/download/latest/KOVA-beta-android-v0.1.99-2026.12.24.apk`,
        size: 27_000_000,
        updated_at: '2026-12-24T12:05:00Z',
      },
      {
        name: 'KOVA-beta-android-latest.apk',
        browser_download_url: `https://github.com/${TEST_REPO}/releases/download/latest/KOVA-beta-android-latest.apk`,
        size: 27_000_000,
        updated_at: '2026-12-24T12:05:01Z',
      },
    ],
  };

  const pickedStable = selectPreferredAssetForTarget(
    [dualRelease],
    getReleaseTargetSpec('android_apk')!,
  );
  const pickedBeta = selectPreferredAssetForTarget(
    [dualRelease],
    getReleaseTargetSpec('android_beta_apk')!,
  );
  assert.equal(pickedStable?.asset.name, 'KOVA-android-v0.1.99-2026.12.24.apk');
  assert.equal(pickedBeta?.asset.name, 'KOVA-beta-android-v0.1.99-2026.12.24.apk');

  const freshest = selectFreshestReleaseAndAssets([dualRelease]);
  const resolved = resolveReleaseTargets({
    repo: TEST_REPO,
    assets: freshest.freshestAssets,
    assetReleaseUrls: freshest.assetReleaseUrls,
  });
  assert.equal(
    resolved.find((t) => t.id === 'android_apk')?.fileName,
    'KOVA-android-v0.1.99-2026.12.24.apk',
  );
  assert.equal(
    resolved.find((t) => t.id === 'android_beta_apk')?.fileName,
    'KOVA-beta-android-v0.1.99-2026.12.24.apk',
  );
  assert.equal(
    resolved.find((t) => t.id === 'android_beta_apk')?.versionLabel,
    'v0.1.99-2026.12.24',
  );

  const overrides = readEnvReleaseOverrides({
    KOVA_ANDROID_DOWNLOAD_URL: 'https://cdn.example.com/stable.apk',
    KOVA_ANDROID_BETA_DOWNLOAD_URL: 'https://cdn.example.com/beta.apk',
  });
  assert.equal(overrides.android_apk, 'https://cdn.example.com/stable.apk');
  assert.equal(overrides.android_beta_apk, 'https://cdn.example.com/beta.apk');
});

test('parseAndroidVersionManifest parses extended metadata, derives downloadUrl, and enforces channel isolation', () => {
  const validSha = 'A'.repeat(64);
  const longNote = `  Fix\nupdater\t ${'x'.repeat(200)}`;
  const parsed = parseAndroidVersionManifest(
    {
      versionName: '0.1.38-2026.12.28',
      versionCode: 1038,
      buildDate: '2026.12.28',
      fileName: 'KOVA-beta-android-v0.1.38-2026.12.28.apk',
      packageName: 'com.xeno.kova.beta',
      isBetaClone: true,
      persistentKeystore: true,
      sizeBytes: 124409960,
      sha256: validSha,
      minSdkVersion: 24,
      releaseNotes: longNote,
    },
    {
      repo: TEST_REPO,
      fallbackFileName: 'KOVA-beta-android-latest.apk',
      defaultBeta: true,
    },
  );

  assert.ok(parsed);
  assert.equal(parsed.versionName, '0.1.38-2026.12.28');
  assert.equal(parsed.versionCode, 1038);
  assert.equal(parsed.packageName, 'com.xeno.kova.beta');
  assert.equal(parsed.isBetaClone, true);
  assert.equal(parsed.persistentKeystore, true);
  assert.equal(
    parsed.downloadUrl,
    buildDirectTagLatestDownloadUrl(TEST_REPO, 'KOVA-beta-android-v0.1.38-2026.12.28.apk'),
  );
  assert.equal(parsed.sizeBytes, 124409960);
  assert.equal(parsed.sha256, 'a'.repeat(64));
  assert.equal(parsed.minSdkVersion, 24);
  assert.ok(parsed.releaseNotes && parsed.releaseNotes.length <= 160);
  assert.equal(parsed.releaseNotes.includes('\n'), false);

  // Rejects invalid sha256 and path-traversal fileName
  const sanitized = parseAndroidVersionManifest(
    {
      versionName: '0.1.38-2026.12.28',
      fileName: '../../evil.apk',
      downloadUrl: 'http://evil.example.com/app.apk',
      sha256: 'not-a-sha',
      sizeBytes: -5,
      minSdkVersion: 0,
      packageName: 'com.xeno.kova',
      isBetaClone: false,
    },
    {
      repo: TEST_REPO,
      fallbackFileName: 'KOVA-android-latest.apk',
      defaultBeta: false,
    },
  );
  assert.ok(sanitized);
  assert.equal(sanitized.fileName, 'KOVA-android-latest.apk');
  assert.equal(
    sanitized.downloadUrl,
    buildDirectTagLatestDownloadUrl(TEST_REPO, 'KOVA-android-latest.apk'),
  );
  assert.equal(sanitized.sha256, null);
  assert.equal(sanitized.sizeBytes, null);
  assert.equal(sanitized.minSdkVersion, null);
  assert.equal(sanitized.persistentKeystore, undefined);

  // Strict dual-channel isolation rejects mismatched packageName or isBetaClone
  assert.equal(
    parseAndroidVersionManifest(
      { versionName: '0.1.38', packageName: 'com.xeno.kova', isBetaClone: false },
      { repo: TEST_REPO, fallbackFileName: 'KOVA-beta-android-latest.apk', defaultBeta: true },
    ),
    null,
  );
  assert.equal(
    parseAndroidVersionManifest(
      { versionName: '0.1.38', packageName: 'com.xeno.kova.beta', isBetaClone: true },
      { repo: TEST_REPO, fallbackFileName: 'KOVA-android-latest.apk', defaultBeta: false },
    ),
    null,
  );
});

test('fetchDirectGitHubReleaseFallback uses canonical manifests when api.github.com is rate-limited', async () => {
  const stableSha = 'b'.repeat(64);
  const betaSha = 'c'.repeat(64);
  const requestedUrls: string[] = [];

  const mockFetch: typeof fetch = async (input) => {
    const url = typeof input === 'string' ? input : input.toString();
    requestedUrls.push(url);
    if (url.startsWith('https://api.github.com/')) {
      return new Response(JSON.stringify({ message: 'API rate limit exceeded' }), { status: 403 });
    }
    if (url === buildCanonicalManifestUrl(TEST_REPO, false)) {
      return new Response(
        JSON.stringify({
          versionName: '0.1.38-2026.12.28',
          versionCode: 1038,
          buildDate: '2026.12.28',
          fileName: 'KOVA-android-v0.1.38-2026.12.28.apk',
          packageName: 'com.xeno.kova',
          isBetaClone: false,
          persistentKeystore: false,
          sizeBytes: 124397672,
          sha256: stableSha,
          minSdkVersion: 24,
          releaseNotes: 'Hardened in-place updater',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (url === buildCanonicalManifestUrl(TEST_REPO, true)) {
      return new Response(
        JSON.stringify({
          versionName: '0.1.39-2026.12.29',
          versionCode: 1039,
          buildDate: '2026.12.29',
          fileName: 'KOVA-beta-android-v0.1.39-2026.12.29.apk',
          packageName: 'com.xeno.kova.beta',
          isBetaClone: true,
          persistentKeystore: true,
          sizeBytes: 124409960,
          sha256: betaSha,
          minSdkVersion: 24,
          releaseNotes: 'Beta updater UI refresh',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return new Response('not found', { status: 404 });
  };

  const result = await fetchDirectGitHubReleaseFallback(TEST_REPO, mockFetch);
  assert.ok(result);
  assert.equal(result.liveFromGitHub, false);
  assert.ok(requestedUrls.includes(buildCanonicalManifestUrl(TEST_REPO, false)));
  assert.ok(requestedUrls.includes(buildCanonicalManifestUrl(TEST_REPO, true)));

  const stable = result.androidVersion as typeof result.androidVersion & {
    sizeBytes?: number | null;
    sha256?: string | null;
    minSdkVersion?: number | null;
    releaseNotes?: string | null;
  };
  const beta = result.androidBetaVersion as typeof result.androidBetaVersion & {
    sizeBytes?: number | null;
    sha256?: string | null;
    minSdkVersion?: number | null;
    releaseNotes?: string | null;
  };

  assert.equal(stable?.versionName, '0.1.38-2026.12.28');
  assert.equal(stable?.packageName, 'com.xeno.kova');
  assert.equal(stable?.persistentKeystore, false);
  assert.equal(stable?.sizeBytes, 124397672);
  assert.equal(stable?.sha256, stableSha);
  assert.equal(stable?.minSdkVersion, 24);
  assert.equal(stable?.releaseNotes, 'Hardened in-place updater');
  assert.equal(
    stable?.downloadUrl,
    `https://github.com/${TEST_REPO}/releases/download/latest/KOVA-android-v0.1.38-2026.12.28.apk`,
  );

  assert.equal(beta?.versionName, '0.1.39-2026.12.29');
  assert.equal(beta?.packageName, 'com.xeno.kova.beta');
  assert.equal(beta?.persistentKeystore, true);
  assert.equal(beta?.sizeBytes, 124409960);
  assert.equal(beta?.sha256, betaSha);
  assert.equal(
    beta?.downloadUrl,
    `https://github.com/${TEST_REPO}/releases/download/latest/KOVA-beta-android-v0.1.39-2026.12.29.apk`,
  );

  const stableTarget = result.targets.find((t) => t.id === 'android_apk');
  const betaTarget = result.targets.find((t) => t.id === 'android_beta_apk');
  assert.equal(stableTarget?.available, true);
  assert.equal(stableTarget?.source, 'github_latest_canonical');
  assert.equal(stableTarget?.sizeBytes, 124397672);
  assert.equal(stableTarget?.versionLabel, 'v0.1.38-2026.12.28');
  assert.equal(betaTarget?.available, true);
  assert.equal(betaTarget?.sizeBytes, 124409960);
  assert.equal(betaTarget?.versionLabel, 'v0.1.39-2026.12.29');
});

test('fetchDirectGitHubReleaseFallback returns null when both API and canonical manifests fail', async () => {
  const failingFetch: typeof fetch = async () => new Response('down', { status: 503 });
  const result = await fetchDirectGitHubReleaseFallback(TEST_REPO, failingFetch);
  assert.equal(result, null);
});

test('fetchDirectGitHubReleaseFallback isolates channels when a canonical manifest has the wrong package', async () => {
  const mockFetch: typeof fetch = async (input) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (url.startsWith('https://api.github.com/')) {
      return new Response('', { status: 429 });
    }
    if (url === buildCanonicalManifestUrl(TEST_REPO, false)) {
      return new Response(
        JSON.stringify({
          versionName: '0.1.40-2026.12.29',
          versionCode: 1040,
          packageName: 'com.xeno.kova',
          isBetaClone: false,
        }),
        { status: 200 },
      );
    }
    if (url === buildCanonicalManifestUrl(TEST_REPO, true)) {
      // Mismatched package in beta manifest must be rejected
      return new Response(
        JSON.stringify({
          versionName: '0.1.40-2026.12.29',
          versionCode: 1040,
          packageName: 'com.xeno.kova',
          isBetaClone: false,
        }),
        { status: 200 },
      );
    }
    return new Response('', { status: 404 });
  };

  const result = await fetchDirectGitHubReleaseFallback(TEST_REPO, mockFetch);
  assert.ok(result);
  assert.equal(result.androidVersion?.versionName, '0.1.40-2026.12.29');
  assert.equal(result.androidBetaVersion, null);
});

test('parseVersionFromAssetName supports apk, exe, and deb and prefers versioned+dated files over -latest aliases', () => {
  assert.deepEqual(parseVersionFromAssetName('KOVA-Setup-v0.1.42-2026.12.29.exe'), {
    versionName: '0.1.42-2026.12.29',
    versionCode: 1042,
    buildDate: '2026.12.29',
  });
  assert.deepEqual(parseVersionFromAssetName('KOVA-Portable-v0.1.42-2026.12.29.exe'), {
    versionName: '0.1.42-2026.12.29',
    versionCode: 1042,
    buildDate: '2026.12.29',
  });
  assert.deepEqual(parseVersionFromAssetName('KOVA-linux-amd64-v0.1.42-2026.12.29.deb'), {
    versionName: '0.1.42-2026.12.29',
    versionCode: 1042,
    buildDate: '2026.12.29',
  });
  assert.deepEqual(parseVersionFromAssetName('KOVA-beta-android-v0.1.42-2026.12.29.apk'), {
    versionName: '0.1.42-2026.12.29',
    versionCode: 1042,
    buildDate: '2026.12.29',
  });
  assert.equal(parseVersionFromAssetName('KOVA-Setup-latest.exe'), null);
  assert.equal(parseVersionFromAssetName('KOVA-linux-amd64-latest.deb'), null);

  const mixedRelease = {
    id: 77,
    tag_name: 'latest',
    published_at: '2026-12-29T16:00:00Z',
    assets: [
      {
        name: 'KOVA-Setup-latest.exe',
        browser_download_url: `https://github.com/${TEST_REPO}/releases/download/latest/KOVA-Setup-latest.exe`,
        size: 84_000_000,
        updated_at: '2026-12-29T16:00:05Z',
      },
      {
        name: 'KOVA-Setup-v0.1.42-2026.12.29.exe',
        browser_download_url: `https://github.com/${TEST_REPO}/releases/download/latest/KOVA-Setup-v0.1.42-2026.12.29.exe`,
        size: 84_000_000,
        updated_at: '2026-12-29T16:00:00Z',
      },
      {
        name: 'KOVA-linux-amd64-latest.deb',
        browser_download_url: `https://github.com/${TEST_REPO}/releases/download/latest/KOVA-linux-amd64-latest.deb`,
        size: 62_000_000,
        updated_at: '2026-12-29T16:00:05Z',
      },
      {
        name: 'KOVA-linux-amd64-v0.1.42-2026.12.29.deb',
        browser_download_url: `https://github.com/${TEST_REPO}/releases/download/latest/KOVA-linux-amd64-v0.1.42-2026.12.29.deb`,
        size: 62_000_000,
        updated_at: '2026-12-29T16:00:00Z',
      },
      {
        name: 'KOVA-android-latest.apk',
        browser_download_url: `https://github.com/${TEST_REPO}/releases/download/latest/KOVA-android-latest.apk`,
        size: 26_000_000,
        updated_at: '2026-12-29T16:00:05Z',
      },
      {
        name: 'KOVA-android-v0.1.42-2026.12.29.apk',
        browser_download_url: `https://github.com/${TEST_REPO}/releases/download/latest/KOVA-android-v0.1.42-2026.12.29.apk`,
        size: 26_000_000,
        updated_at: '2026-12-29T16:00:00Z',
      },
      {
        name: 'KOVA-beta-android-latest.apk',
        browser_download_url: `https://github.com/${TEST_REPO}/releases/download/latest/KOVA-beta-android-latest.apk`,
        size: 27_000_000,
        updated_at: '2026-12-29T16:00:05Z',
      },
      {
        name: 'KOVA-beta-android-v0.1.42-2026.12.29.apk',
        browser_download_url: `https://github.com/${TEST_REPO}/releases/download/latest/KOVA-beta-android-v0.1.42-2026.12.29.apk`,
        size: 27_000_000,
        updated_at: '2026-12-29T16:00:00Z',
      },
    ],
  };

  assert.equal(
    selectPreferredAssetForTarget([mixedRelease], getReleaseTargetSpec('windows_exe')!)?.asset.name,
    'KOVA-Setup-v0.1.42-2026.12.29.exe',
  );
  assert.equal(
    selectPreferredAssetForTarget([mixedRelease], getReleaseTargetSpec('linux_deb')!)?.asset.name,
    'KOVA-linux-amd64-v0.1.42-2026.12.29.deb',
  );
  assert.equal(
    selectPreferredAssetForTarget([mixedRelease], getReleaseTargetSpec('android_apk')!)?.asset.name,
    'KOVA-android-v0.1.42-2026.12.29.apk',
  );
  assert.equal(
    selectPreferredAssetForTarget([mixedRelease], getReleaseTargetSpec('android_beta_apk')!)?.asset.name,
    'KOVA-beta-android-v0.1.42-2026.12.29.apk',
  );

  const freshest = selectFreshestReleaseAndAssets([mixedRelease]);
  const resolved = resolveReleaseTargets({
    repo: TEST_REPO,
    assets: freshest.freshestAssets,
    assetReleaseUrls: freshest.assetReleaseUrls,
  });
  assert.equal(resolved.find((t) => t.id === 'windows_exe')?.versionLabel, 'v0.1.42-2026.12.29');
  assert.equal(resolved.find((t) => t.id === 'linux_deb')?.versionLabel, 'v0.1.42-2026.12.29');
  assert.equal(resolved.find((t) => t.id === 'android_apk')?.versionLabel, 'v0.1.42-2026.12.29');
  assert.equal(resolved.find((t) => t.id === 'android_beta_apk')?.versionLabel, 'v0.1.42-2026.12.29');
});

