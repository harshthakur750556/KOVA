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
  id?: number;
  name: string;
  url?: string;
  browser_download_url: string;
  size: number;
  download_count?: number;
}

export type ReleaseTargetSource =
  | 'local'
  | 'env_override'
  | 'github_release'
  | 'github_latest_canonical'
  | 'pending_release';

export interface ResolvedReleaseTarget extends GitHubReleaseTarget {
  upstreamUrl: string;
  source: ReleaseTargetSource;
  releasesUrl: string;
  workflowUrl: string;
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

export function buildGitHubReleasesPageUrl(repo: string): string {
  const cleanRepo = repo.replace(/^\/+|\/+$/g, '');
  return `https://github.com/${cleanRepo}/releases`;
}

export function buildGitHubWorkflowUrl(repo: string): string {
  const cleanRepo = repo.replace(/^\/+|\/+$/g, '');
  return `https://github.com/${cleanRepo}/actions/workflows/build-executables.yml`;
}

export function readEnvReleaseOverrides(
  env: Record<string, string | undefined> = process.env,
): Partial<Record<ReleaseTargetId, string>> {
  const out: Partial<Record<ReleaseTargetId, string>> = {};
  const win = env.KOVA_WINDOWS_DOWNLOAD_URL?.trim();
  const lin = env.KOVA_LINUX_DOWNLOAD_URL?.trim();
  const andr = env.KOVA_ANDROID_DOWNLOAD_URL?.trim();
  if (win && /^https?:\/\//i.test(win)) out.windows_exe = win;
  if (lin && /^https?:\/\//i.test(lin)) out.linux_deb = lin;
  if (andr && /^https?:\/\//i.test(andr)) out.android_apk = andr;
  return out;
}

export function resolveReleaseTargets(params: {
  repo: string;
  assets?: RawReleaseAsset[];
  localSizes?: Partial<Record<ReleaseTargetId, number>>;
  directOverrides?: Partial<Record<ReleaseTargetId, string>>;
  canonicalReachable?: Partial<Record<ReleaseTargetId, boolean>>;
}): ResolvedReleaseTarget[] {
  const assets = Array.isArray(params.assets) ? params.assets : [];
  const localSizes = params.localSizes || {};
  const directOverrides = params.directOverrides || {};
  const canonicalReachable = params.canonicalReachable || {};
  const releasesUrl = buildGitHubReleasesPageUrl(params.repo);
  const workflowUrl = buildGitHubWorkflowUrl(params.repo);

  return RELEASE_TARGET_SPECS.map((spec) => {
    const directEndpoint = buildDirectDownloadEndpoint(spec.id);

    const overrideUrl = directOverrides[spec.id];
    if (overrideUrl) {
      return {
        id: spec.id,
        platform: spec.platform,
        format: spec.format,
        fileName: spec.defaultFileName,
        downloadUrl: directEndpoint,
        upstreamUrl: overrideUrl,
        sizeBytes: null,
        downloadCount: 0,
        available: true,
        source: 'env_override',
        releasesUrl,
        workflowUrl,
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
        releasesUrl,
        workflowUrl,
        notes: spec.notes,
      };
    }

    const matched = assets.find((a) => spec.assetPattern.test(a.name));
    if (matched && (matched.browser_download_url || matched.url)) {
      return {
        id: spec.id,
        platform: spec.platform,
        format: spec.format,
        fileName: matched.name,
        downloadUrl: directEndpoint,
        upstreamUrl: matched.browser_download_url || matched.url || '',
        sizeBytes: matched.size || null,
        downloadCount: matched.download_count || 0,
        available: true,
        source: 'github_release',
        releasesUrl,
        workflowUrl,
        notes: spec.notes,
      };
    }

    const canonicalUrl = buildCanonicalLatestDownloadUrl(params.repo, spec.defaultFileName);
    if (canonicalReachable[spec.id]) {
      return {
        id: spec.id,
        platform: spec.platform,
        format: spec.format,
        fileName: spec.defaultFileName,
        downloadUrl: directEndpoint,
        upstreamUrl: canonicalUrl,
        sizeBytes: null,
        downloadCount: 0,
        available: true,
        source: 'github_latest_canonical',
        releasesUrl,
        workflowUrl,
        notes: spec.notes,
      };
    }

    return {
      id: spec.id,
      platform: spec.platform,
      format: spec.format,
      fileName: spec.defaultFileName,
      downloadUrl: directEndpoint,
      upstreamUrl: canonicalUrl,
      sizeBytes: null,
      downloadCount: 0,
      available: false,
      source: 'pending_release',
      releasesUrl,
      workflowUrl,
      notes: spec.notes,
    };
  });
}
