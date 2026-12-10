import type { GitHubReleaseTarget, ReleaseTargetId } from './types';

export interface ReleaseTargetSpec {
  id: ReleaseTargetId;
  platform: string;
  format: 'EXE' | 'DEB' | 'APK';
  defaultFileName: string;
  assetPattern: RegExp;
  mimeType: string;
  notes: string;
}

export interface RawReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
  download_count?: number;
}

export interface ResolvedReleaseTarget extends GitHubReleaseTarget {
  upstreamUrl: string;
  source: 'local' | 'github_release' | 'github_latest_canonical';
}

export const RELEASE_TARGET_SPECS: readonly ReleaseTargetSpec[] = [
  {
    id: 'windows_exe',
    platform: 'Windows',
    format: 'EXE',
    defaultFileName: 'KOVA-Setup-latest.exe',
    assetPattern: /\.(exe|msi)$/i,
    mimeType: 'application/vnd.microsoft.portable-executable',
    notes: 'Standalone Windows 11 / 10 Installer (x64 · Native Tray, Media Keys & Studio Engine)',
  },
  {
    id: 'linux_deb',
    platform: 'Linux (Debian)',
    format: 'DEB',
    defaultFileName: 'KOVA-linux-amd64-latest.deb',
    assetPattern: /\.deb$/i,
    mimeType: 'application/vnd.debian.binary-package',
    notes: 'Standalone Debian / Ubuntu Package (amd64 · Desktop Entry & Native Audio Controls)',
  },
  {
    id: 'android_apk',
    platform: 'Android',
    format: 'APK',
    defaultFileName: 'KOVA-android-latest.apk',
    assetPattern: /\.apk$/i,
    mimeType: 'application/vnd.android.package-archive',
    notes: 'Signed Release Android App · Offline Cache, Media Notification & Adaptive Icon',
  },
] as const;

export function getReleaseTargetSpec(id: string | null | undefined): ReleaseTargetSpec | null {
  if (!id) return null;
  return RELEASE_TARGET_SPECS.find((spec) => spec.id === id) || null;
}

export function buildDirectDownloadEndpoint(id: ReleaseTargetId): string {
  return `/api/github-release/download?target=${encodeURIComponent(id)}`;
}

export function buildCanonicalLatestDownloadUrl(repo: string, fileName: string): string {
  const cleanRepo = repo.replace(/^\/+|\/+$/g, '');
  return `https://github.com/${cleanRepo}/releases/latest/download/${encodeURIComponent(fileName)}`;
}

export function resolveReleaseTargets(params: {
  repo: string;
  assets?: RawReleaseAsset[];
  localSizes?: Partial<Record<ReleaseTargetId, number>>;
}): ResolvedReleaseTarget[] {
  const assets = Array.isArray(params.assets) ? params.assets : [];
  const localSizes = params.localSizes || {};

  return RELEASE_TARGET_SPECS.map((spec) => {
    const matched = assets.find((a) => spec.assetPattern.test(a.name));
    const directEndpoint = buildDirectDownloadEndpoint(spec.id);

    if (matched && matched.browser_download_url) {
      return {
        id: spec.id,
        platform: spec.platform,
        format: spec.format,
        fileName: matched.name,
        downloadUrl: directEndpoint,
        upstreamUrl: matched.browser_download_url,
        sizeBytes: matched.size || null,
        downloadCount: matched.download_count || 0,
        available: true,
        source: 'github_release',
        notes: spec.notes,
      };
    }

    const localSize = localSizes[spec.id];
    if (typeof localSize === 'number' && localSize > 0) {
      return {
        id: spec.id,
        platform: spec.platform,
        format: spec.format,
        fileName: spec.defaultFileName,
        downloadUrl: directEndpoint,
        upstreamUrl: `/releases/${encodeURIComponent(spec.defaultFileName)}`,
        sizeBytes: localSize,
        downloadCount: 0,
        available: true,
        source: 'local',
        notes: spec.notes,
      };
    }

    return {
      id: spec.id,
      platform: spec.platform,
      format: spec.format,
      fileName: spec.defaultFileName,
      downloadUrl: directEndpoint,
      upstreamUrl: buildCanonicalLatestDownloadUrl(params.repo, spec.defaultFileName),
      sizeBytes: null,
      downloadCount: 0,
      available: true,
      source: 'github_latest_canonical',
      notes: spec.notes,
    };
  });
}
