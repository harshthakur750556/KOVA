import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RELEASE_TARGET_SPECS,
  buildCanonicalLatestDownloadUrl,
  buildDirectDownloadEndpoint,
  getReleaseTargetSpec,
  resolveReleaseTargets,
} from './release-links';

test('release target specs resolve windows, linux, and android cleanly', () => {
  assert.equal(getReleaseTargetSpec('windows_exe')?.format, 'EXE');
  assert.equal(getReleaseTargetSpec('linux_deb')?.format, 'DEB');
  assert.equal(getReleaseTargetSpec('android_apk')?.format, 'APK');
  assert.equal(getReleaseTargetSpec('windows_exe')?.defaultFileName, 'KOVA-Setup-latest.exe');
  assert.equal(getReleaseTargetSpec('unknown'), null);
});

test('direct download endpoints never link to GitHub Actions workflow pages', () => {
  for (const spec of RELEASE_TARGET_SPECS) {
    const endpoint = buildDirectDownloadEndpoint(spec.id);
    const canonical = buildCanonicalLatestDownloadUrl('harshthakur750556/KOVA', spec.defaultFileName);
    assert.ok(endpoint.startsWith('/api/github-release/download?target='));
    assert.equal(endpoint.includes('/actions/'), false);
    assert.ok(canonical.includes('/releases/latest/download/'));
    assert.equal(canonical.includes('/actions/'), false);
  }
});

test('resolveReleaseTargets prefers direct release assets and always provides direct downloadUrl', () => {
  const resolved = resolveReleaseTargets({
    repo: 'harshthakur750556/KOVA',
    assets: [
      {
        name: 'KOVA-Studio-Setup-2.1.0.exe',
        browser_download_url: 'https://github.com/harshthakur750556-create/kova-studio/releases/download/v2.1.0/KOVA-Studio-Setup-2.1.0.exe',
        size: 84_000_000,
      },
      {
        name: 'kova-studio_2.1.0_amd64.deb',
        browser_download_url: 'https://github.com/harshthakur750556-create/kova-studio/releases/download/v2.1.0/kova-studio_2.1.0_amd64.deb',
        size: 62_000_000,
      },
    ],
  });

  assert.equal(resolved.length, 3);
  const win = resolved.find((r) => r.id === 'windows_exe')!;
  const lin = resolved.find((r) => r.id === 'linux_deb')!;
  const andr = resolved.find((r) => r.id === 'android_apk')!;

  assert.equal(win.source, 'github_release');
  assert.equal(win.downloadUrl, '/api/github-release/download?target=windows_exe');
  assert.equal(win.downloadUrl.includes('/actions/'), false);
  assert.equal(lin.source, 'github_release');
  // No .apk in the release and no local build: the canonical latest-download URL is the
  // honest answer, and the endpoint still resolves to the direct download route.
  assert.equal(andr.source, 'github_latest_canonical');
  assert.equal(andr.downloadUrl, '/api/github-release/download?target=android_apk');
  assert.equal(
    andr.upstreamUrl,
    'https://github.com/harshthakur750556/KOVA/releases/latest/download/KOVA-android-latest.apk',
  );

  // Local build wins over the canonical fallback when a bundled file is actually present.
  const withLocal = resolveReleaseTargets({ repo: 'harshthakur750556/KOVA', localSizes: { android_apk: 24_000_000 } });
  assert.equal(withLocal.find((r) => r.id === 'android_apk')!.source, 'local');
});
