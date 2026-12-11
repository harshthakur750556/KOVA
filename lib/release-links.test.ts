import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RELEASE_TARGET_SPECS,
  buildCanonicalLatestDownloadUrl,
  buildDirectDownloadEndpoint,
  getReleaseTargetSpec,
  readEnvReleaseOverrides,
  resolveReleaseTargets,
} from './release-links';

const TEST_REPO = 'harshthakur750556/KOVA';

test('release target specs resolve windows, linux, and android cleanly', () => {
  assert.equal(getReleaseTargetSpec('windows_exe')?.format, 'EXE');
  assert.equal(getReleaseTargetSpec('linux_deb')?.format, 'DEB');
  assert.equal(getReleaseTargetSpec('android_apk')?.format, 'APK');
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
});

test('resolveReleaseTargets prefers direct release assets and always provides direct downloadUrl', () => {
  const resolved = resolveReleaseTargets({
    repo: TEST_REPO,
    assets: [
      {
        name: 'KOVA-Studio-Setup-2.1.0.exe',
        browser_download_url: `https://github.com/${TEST_REPO}/releases/download/v2.1.0/KOVA-Studio-Setup-2.1.0.exe`,
        size: 84_000_000,
      },
      {
        name: 'kova-studio_2.1.0_amd64.deb',
        browser_download_url: `https://github.com/${TEST_REPO}/releases/download/v2.1.0/kova-studio_2.1.0_amd64.deb`,
        size: 62_000_000,
      },
    ],
    localSizes: { android_apk: 24_000_000 },
  });

  assert.equal(resolved.length, 3);
  const win = resolved.find((r) => r.id === 'windows_exe')!;
  const lin = resolved.find((r) => r.id === 'linux_deb')!;
  const andr = resolved.find((r) => r.id === 'android_apk')!;

  assert.equal(win.source, 'github_release');
  assert.equal(win.available, true);
  assert.equal(win.downloadUrl, '/api/github-release/download?target=windows_exe');
  assert.equal(win.downloadUrl.includes('/actions/'), false);
  assert.equal(lin.source, 'github_release');
  assert.equal(lin.available, true);
  assert.equal(andr.source, 'local');
  assert.equal(andr.available, true);
  assert.equal(andr.downloadUrl, '/api/github-release/download?target=android_apk');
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
