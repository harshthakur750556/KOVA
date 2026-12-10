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
  assert.equal(getReleaseTargetSpec('windows_exe')?.format, 'exe');
  assert.equal(getReleaseTargetSpec('linux_deb')?.format, 'deb');
  assert.equal(getReleaseTargetSpec('android_apk')?.format, 'apk');
  assert.equal(getReleaseTargetSpec('unknown'), null);
});

test('direct download endpoints never link to GitHub Actions workflow pages', () => {
  for (const spec of RELEASE_TARGET_SPECS) {
    const endpoint = buildDirectDownloadEndpoint(spec.id);
    const canonical = buildCanonicalLatestDownloadUrl(spec.fileName);
    assert.ok(endpoint.startsWith('/api/github-release/download?target='));
    assert.equal(endpoint.includes('/actions/'), false);
    assert.ok(canonical.includes('/releases/latest/download/'));
    assert.equal(canonical.includes('/actions/'), false);
  }
});

test('resolveReleaseTargets prefers direct release assets and always provides direct downloadUrl', () => {
  const resolved = resolveReleaseTargets({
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
    bundledFiles: new Set(['KOVA-Studio-Android.apk']),
  });

  assert.equal(resolved.length, 3);
  const win = resolved.find((r) => r.id === 'windows_exe')!;
  const lin = resolved.find((r) => r.id === 'linux_deb')!;
  const andr = resolved.find((r) => r.id === 'android_apk')!;

  assert.equal(win.source, 'github_release');
  assert.equal(win.downloadUrl, '/api/github-release/download?target=windows_exe');
  assert.equal(win.downloadUrl.includes('/actions/'), false);
  assert.equal(lin.source, 'github_release');
  assert.equal(andr.source, 'bundled');
});
