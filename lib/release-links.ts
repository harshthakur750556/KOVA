import type {
  AndroidReleaseVersionInfo,
  GitHubReleaseInfo,
  GitHubReleaseTarget,
  ReleaseTargetId,
} from './types';
import { resolveApiUrl } from './api-url';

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
  updated_at?: string;
  created_at?: string;
}

export interface RawGitHubRelease {
  id?: number;
  tag_name?: string;
  name?: string;
  draft?: boolean;
  prerelease?: boolean;
  published_at?: string;
  created_at?: string;
  html_url?: string;
  assets?: RawReleaseAsset[];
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
    assetPattern: /^(?!.*beta).*\.apk$/i,
    mimeType: 'application/vnd.android.package-archive',
    notes: 'Stable Signed Release Android App (com.xeno.kova) · Offline Cache, Media Notification & Widgets',
  },
  {
    id: 'android_beta_apk',
    platform: 'Android Beta (Dev)',
    format: 'APK',
    defaultFileName: 'KOVA-beta-android-latest.apk',
    assetPattern: /beta.*\.apk$/i,
    mimeType: 'application/vnd.android.package-archive',
    notes: 'Side-by-Side Developer Beta APK (com.xeno.kova.beta) · Log Creation & Feature Registry',
  },
] as const;

export function getReleaseTargetSpec(id: string | null | undefined): ReleaseTargetSpec | null {
  if (!id) return null;
  return RELEASE_TARGET_SPECS.find((spec) => spec.id === id) || null;
}

export function buildDirectDownloadEndpoint(id: ReleaseTargetId, cacheTag?: string | null): string {
  const base = `/api/github-release/download?target=${encodeURIComponent(id)}`;
  const cleanTag = (cacheTag || '').trim();
  return cleanTag ? `${base}&v=${encodeURIComponent(cleanTag)}` : base;
}

export function buildCanonicalLatestDownloadUrl(repo: string, fileName: string): string {
  const cleanRepo = repo.replace(/^\/+|\/+$/g, '');
  return `https://github.com/${cleanRepo}/releases/latest/download/${encodeURIComponent(fileName)}`;
}

export function buildDirectTagLatestDownloadUrl(repo: string, fileName: string): string {
  const cleanRepo = repo.replace(/^\/+|\/+$/g, '');
  return `https://github.com/${cleanRepo}/releases/download/latest/${encodeURIComponent(fileName)}`;
}

export function buildCanonicalManifestUrl(repo: string, isBeta: boolean): string {
  const manifestName = isBeta ? 'android-beta-version.json' : 'android-version.json';
  return buildCanonicalLatestDownloadUrl(repo, manifestName);
}

export function buildGitHubReleasesPageUrl(repo: string): string {
  const cleanRepo = repo.replace(/^\/+|\/+$/g, '');
  return `https://github.com/${cleanRepo}/releases`;
}

export function buildGitHubWorkflowUrl(repo: string): string {
  const cleanRepo = repo.replace(/^\/+|\/+$/g, '');
  return `https://github.com/${cleanRepo}/actions/workflows/kova-pipeline.yml`;
}

export function parseVersionFromAssetName(fileName: string | null | undefined): {
  versionName: string;
  versionCode: number | null;
  buildDate: string | null;
} | null {
  const clean = (fileName || '').trim();
  if (!clean || !/\.(apk|exe|msi|deb)$/i.test(clean)) return null;
  // Matches KOVA-android-v2.0.42-2026.12.31.apk, KOVA-beta-android-v2.0.42-2026.12.31.apk, KOVA-Setup-v2.0.42-2026.12.31.exe
  const merged = /v?(\d+\.\d+\.\d+)-(\d{4}\.\d{2}\.\d{2})\.(apk|exe|msi|deb)$/i.exec(clean);
  if (merged) {
    const versionName = `${merged[1]}-${merged[2]}`;
    const [majorRaw, , patchRaw] = merged[1].split('.');
    const major = Number(majorRaw);
    const patch = Number(patchRaw);
    const baseCode = Number.isFinite(major) && major >= 2 ? major * 1000 : 1000;
    const versionCode = Number.isFinite(patch) && patch >= 0 ? baseCode + patch : null;
    return { versionName, versionCode, buildDate: merged[2] };
  }
  // Matches KOVA-android-1.0.5.apk, KOVA-Setup-1.0.5.exe, kova-studio_2.1.0_amd64.deb
  const simple = /v?(\d+\.\d+\.\d+)(?:[_-][a-z0-9]+)*\.(apk|exe|msi|deb)$/i.exec(clean);
  if (simple) {
    return { versionName: simple[1], versionCode: null, buildDate: null };
  }
  return null;
}

export function parseAndroidVersionFromAssetName(fileName: string | null | undefined): {
  versionName: string;
  versionCode: number | null;
  buildDate: string | null;
} | null {
  const clean = (fileName || '').trim();
  if (!clean || !/\.apk$/i.test(clean)) return null;
  return parseVersionFromAssetName(clean);
}

export function isNewerAndroidRelease(
  installed: { versionName?: string | null; versionCode?: number | null; packageName?: string | null },
  latest: { versionName?: string | null; versionCode?: number | null; packageName?: string | null },
): boolean {
  if (
    installed.packageName &&
    latest.packageName &&
    installed.packageName.trim() !== latest.packageName.trim()
  ) {
    return false;
  }
  const instCode = typeof installed.versionCode === 'number' && Number.isFinite(installed.versionCode)
    ? installed.versionCode
    : null;
  const latestCode = typeof latest.versionCode === 'number' && Number.isFinite(latest.versionCode)
    ? latest.versionCode
    : null;
  if (instCode !== null && latestCode !== null) {
    return latestCode > instCode;
  }

  const instVer = (installed.versionName || '').trim().replace(/^v/i, '');
  const latestVer = (latest.versionName || '').trim().replace(/^v/i, '');
  if (!latestVer || latestVer === 'latest') return false;
  if (!instVer) return true;
  if (instVer === latestVer) return false;

  const parseNums = (raw: string) =>
    raw
      .split(/[-.]/)
      .map((part) => Number(part))
      .filter((n) => Number.isFinite(n));
  const a = parseNums(instVer);
  const b = parseNums(latestVer);
  const maxLen = Math.max(a.length, b.length);
  for (let i = 0; i < maxLen; i++) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (bv !== av) return bv > av;
  }
  return false;
}

export function readEnvReleaseOverrides(
  env: Record<string, string | undefined> = process.env,
): Partial<Record<ReleaseTargetId, string>> {
  const out: Partial<Record<ReleaseTargetId, string>> = {};
  const win = env.KOVA_WINDOWS_DOWNLOAD_URL?.trim();
  const lin = env.KOVA_LINUX_DOWNLOAD_URL?.trim();
  const andr = env.KOVA_ANDROID_DOWNLOAD_URL?.trim();
  const andrBeta = env.KOVA_ANDROID_BETA_DOWNLOAD_URL?.trim();
  if (win && /^https?:\/\//i.test(win)) out.windows_exe = win;
  if (lin && /^https?:\/\//i.test(lin)) out.linux_deb = lin;
  if (andr && /^https?:\/\//i.test(andr)) out.android_apk = andr;
  if (andrBeta && /^https?:\/\//i.test(andrBeta)) out.android_beta_apk = andrBeta;
  return out;
}

function toEpochMs(iso?: string | null): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

function hasBinaryAsset(release: RawGitHubRelease): boolean {
  return (release.assets || []).some((asset) =>
    RELEASE_TARGET_SPECS.some((spec) => spec.assetPattern.test(asset.name)),
  );
}

function getReleaseFreshnessMs(release: RawGitHubRelease): number {
  let maxMs = Math.max(toEpochMs(release.published_at), toEpochMs(release.created_at));
  for (const asset of release.assets || []) {
    maxMs = Math.max(maxMs, toEpochMs(asset.updated_at), toEpochMs(asset.created_at));
  }
  return maxMs;
}

function scoreAssetForSpec(
  asset: RawReleaseAsset,
  spec: ReleaseTargetSpec,
  release: RawGitHubRelease,
): number {
  const lower = asset.name.toLowerCase();
  const timestamp = Math.max(
    toEpochMs(asset.updated_at),
    toEpochMs(asset.created_at),
    toEpochMs(release.published_at),
    toEpochMs(release.created_at),
  );

  let variantBonus = 0;
  const hasVersionAndDate = /v?\d+\.\d+\.\d+-\d{4}\.\d{2}\.\d{2}/i.test(lower);
  const hasVersion = /v?\d+\.\d+\.\d+/i.test(lower);
  const isLatestAlias = /-latest\.(apk|exe|msi|deb)$/i.test(lower);
  if (spec.id === 'windows_exe') {
    if (lower.includes('setup') || lower.includes('installer')) {
      variantBonus = 200;
    } else if (lower.endsWith('.msi')) {
      variantBonus = 150;
    } else if (!lower.includes('portable')) {
      variantBonus = 100;
    }
    if (hasVersionAndDate) variantBonus += 250;
    else if (hasVersion) variantBonus += 100;
    if (isLatestAlias) variantBonus = Math.max(0, variantBonus - 50);
  } else if (spec.id === 'linux_deb') {
    if (hasVersionAndDate) variantBonus = 350;
    else if (hasVersion) variantBonus = 180;
    else if (!isLatestAlias) variantBonus = 60;
  } else if (spec.id === 'android_apk' || spec.id === 'android_beta_apk') {
    if (hasVersionAndDate) {
      variantBonus = 350;
    } else if (hasVersion) {
      variantBonus = 180;
    } else if (!isLatestAlias) {
      variantBonus = 60;
    }
  }
  return Math.floor(timestamp / 1000) * 1000 + variantBonus;
}

export function selectPreferredAssetForTarget(
  releases: RawGitHubRelease[],
  spec: ReleaseTargetSpec,
): { release: RawGitHubRelease; asset: RawReleaseAsset } | null {
  const candidates: Array<{
    release: RawGitHubRelease;
    asset: RawReleaseAsset;
    releaseKey: string;
    timestamp: number;
    score: number;
  }> = [];

  for (const release of releases) {
    if (release.draft) continue;
    const releaseKey = String(release.id ?? release.tag_name ?? release.name ?? '');
    for (const asset of release.assets || []) {
      if (!spec.assetPattern.test(asset.name)) continue;
      if (!asset.browser_download_url && !asset.url) continue;
      const timestamp = Math.max(
        toEpochMs(asset.updated_at),
        toEpochMs(asset.created_at),
        toEpochMs(release.published_at),
        toEpochMs(release.created_at),
      );
      candidates.push({
        release,
        asset,
        releaseKey,
        timestamp,
        score: scoreAssetForSpec(asset, spec, release),
      });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    // Within the same release, let the variant bonus (e.g. versioned APK over -latest alias,
    // Setup installer over Portable EXE) win over 1-5s asset upload skew.
    if (a.releaseKey && a.releaseKey === b.releaseKey) {
      const bonusA = a.score % 1000;
      const bonusB = b.score % 1000;
      if (bonusA !== bonusB) return bonusB - bonusA;
    }
    return b.score - a.score;
  });
  return {
    release: candidates[0].release,
    asset: candidates[0].asset,
  };
}

export function selectFreshestReleaseAndAssets(releases: RawGitHubRelease[]): {
  primaryRelease: RawGitHubRelease | null;
  freshestAssets: RawReleaseAsset[];
  assetReleaseUrls: Partial<Record<ReleaseTargetId, string>>;
} {
  const valid = releases.filter((r) => Boolean(r) && !r.draft);
  if (valid.length === 0) {
    return { primaryRelease: null, freshestAssets: [], assetReleaseUrls: {} };
  }

  const dedupedMap = new Map<string, RawGitHubRelease>();
  for (const rel of valid) {
    const key = rel.id != null ? `id:${rel.id}` : `tag:${rel.tag_name || rel.name || Math.random()}`;
    const prev = dedupedMap.get(key);
    if (!prev || getReleaseFreshnessMs(rel) >= getReleaseFreshnessMs(prev)) {
      dedupedMap.set(key, rel);
    }
  }

  const sorted = Array.from(dedupedMap.values()).sort((a, b) => {
    const aHasBin = hasBinaryAsset(a) ? 1 : 0;
    const bHasBin = hasBinaryAsset(b) ? 1 : 0;
    if (aHasBin !== bHasBin) return bHasBin - aHasBin;
    return getReleaseFreshnessMs(b) - getReleaseFreshnessMs(a);
  });

  const primaryRelease = sorted[0] || null;
  const freshestAssets: RawReleaseAsset[] = [];
  const assetReleaseUrls: Partial<Record<ReleaseTargetId, string>> = {};

  for (const spec of RELEASE_TARGET_SPECS) {
    const chosen = selectPreferredAssetForTarget(sorted, spec);
    if (chosen) {
      freshestAssets.push(chosen.asset);
      if (chosen.release.html_url) {
        assetReleaseUrls[spec.id] = chosen.release.html_url;
      }
    }
  }

  return {
    primaryRelease,
    freshestAssets,
    assetReleaseUrls,
  };
}

export function resolveReleaseTargets(params: {
  repo: string;
  assets?: RawReleaseAsset[];
  assetReleaseUrls?: Partial<Record<ReleaseTargetId, string>>;
  localSizes?: Partial<Record<ReleaseTargetId, number>>;
  directOverrides?: Partial<Record<ReleaseTargetId, string>>;
  canonicalReachable?: Partial<Record<ReleaseTargetId, boolean>>;
}): ResolvedReleaseTarget[] {
  const assets = Array.isArray(params.assets) ? params.assets : [];
  const assetReleaseUrls = params.assetReleaseUrls || {};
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

    const matchingAssets = assets.filter(
      (a) => spec.assetPattern.test(a.name) && (a.browser_download_url || a.url),
    );
    if (matchingAssets.length > 0) {
      matchingAssets.sort(
        (a, b) => scoreAssetForSpec(b, spec, {}) - scoreAssetForSpec(a, spec, {}),
      );
      const matched = matchingAssets[0];
      const parsedVer = parseVersionFromAssetName(matched.name);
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
        releasesUrl: assetReleaseUrls[spec.id] || releasesUrl,
        workflowUrl,
        versionLabel: parsedVer ? `v${parsedVer.versionName}` : null,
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
      downloadUrl: canonicalUrl,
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

export interface ExtendedAndroidManifestInfo extends AndroidReleaseVersionInfo {
  sizeBytes?: number | null;
  sha256?: string | null;
  minSdkVersion?: number | null;
  releaseNotes?: string | null;
}

export function isTrustedGitHubHttpsUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname === 'github.com' ||
      parsed.hostname.endsWith('.githubusercontent.com')
    );
  } catch {
    return false;
  }
}

function sanitizeManifestFileName(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('..')) {
    return null;
  }
  return trimmed;
}

function sanitizeReleaseNotes(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return null;
  return cleaned.length > 160 ? `${cleaned.slice(0, 157).trimEnd()}...` : cleaned;
}

export function parseAndroidVersionManifest(
  raw: unknown,
  options: {
    repo: string;
    fallbackFileName: string;
    fallbackDownloadUrl?: string | null;
    defaultBeta: boolean;
  },
): ExtendedAndroidManifestInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rawVersionName = typeof obj.versionName === 'string' ? obj.versionName.trim() : '';
  if (!rawVersionName) return null;

  const expectedPkg = options.defaultBeta ? 'com.xeno.kova.beta' : 'com.xeno.kova';
  const rawPkg = typeof obj.packageName === 'string' ? obj.packageName.trim() : '';
  const rawIsBeta = typeof obj.isBetaClone === 'boolean' ? obj.isBetaClone : null;

  // Enforce strict dual-channel isolation between stable and beta manifests
  if (options.defaultBeta) {
    if (rawPkg === 'com.xeno.kova' || rawIsBeta === false) return null;
  } else {
    if (rawPkg === 'com.xeno.kova.beta' || rawIsBeta === true) return null;
  }

  const fileName =
    sanitizeManifestFileName(obj.fileName as string | undefined) || options.fallbackFileName;

  const rawDownloadUrl = typeof obj.downloadUrl === 'string' ? obj.downloadUrl.trim() : '';
  const downloadUrl = isTrustedGitHubHttpsUrl(rawDownloadUrl)
    ? rawDownloadUrl
    : isTrustedGitHubHttpsUrl(options.fallbackDownloadUrl)
      ? String(options.fallbackDownloadUrl)
      : buildDirectTagLatestDownloadUrl(options.repo, fileName);

  const versionCode =
    typeof obj.versionCode === 'number' && Number.isFinite(obj.versionCode)
      ? Math.trunc(obj.versionCode)
      : null;

  const buildDate =
    typeof obj.buildDate === 'string' && obj.buildDate.trim() ? obj.buildDate.trim() : null;

  const sizeBytes =
    typeof obj.sizeBytes === 'number' && Number.isFinite(obj.sizeBytes) && obj.sizeBytes > 0
      ? Math.trunc(obj.sizeBytes)
      : null;

  const rawSha = typeof obj.sha256 === 'string' ? obj.sha256.trim().toLowerCase() : '';
  const sha256 = /^[a-f0-9]{64}$/.test(rawSha) ? rawSha : null;

  const rawSigningCertSha =
    typeof obj.signingCertSha256 === 'string' ? obj.signingCertSha256.trim().toLowerCase() : '';
  const signingCertSha256 = /^[a-f0-9]{64}$/.test(rawSigningCertSha) ? rawSigningCertSha : null;

  const minSdkVersion =
    typeof obj.minSdkVersion === 'number' &&
    Number.isFinite(obj.minSdkVersion) &&
    obj.minSdkVersion > 0
      ? Math.trunc(obj.minSdkVersion)
      : null;

  const releaseNotes = sanitizeReleaseNotes(obj.releaseNotes);

  const result: ExtendedAndroidManifestInfo = {
    versionName: rawVersionName,
    versionCode,
    buildDate,
    fileName,
    downloadUrl,
    packageName: rawPkg || expectedPkg,
    isBetaClone: rawIsBeta ?? options.defaultBeta,
    sizeBytes,
    sha256,
    signingCertSha256,
    minSdkVersion,
    releaseNotes,
  };

  if (typeof obj.persistentKeystore === 'boolean') {
    result.persistentKeystore = obj.persistentKeystore;
  }

  return result;
}

export async function fetchCanonicalAndroidManifest(params: {
  repo: string;
  isBeta: boolean;
  fallbackFileName: string;
  fallbackDownloadUrl?: string | null;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<ExtendedAndroidManifestInfo | null> {
  const fetchFn = params.fetchImpl || fetch;
  const manifestUrl = buildCanonicalManifestUrl(params.repo, params.isBeta);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), params.timeoutMs ?? 3500);
  try {
    const res = await fetchFn(manifestUrl, {
      signal: ctrl.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'KOVA-App/2.2' },
      cache: 'no-store',
      redirect: 'follow',
    }).catch(() => null);
    if (!res?.ok) return null;
    const json = await res.json().catch(() => null);
    return parseAndroidVersionManifest(json, {
      repo: params.repo,
      fallbackFileName: params.fallbackFileName,
      fallbackDownloadUrl: params.fallbackDownloadUrl,
      defaultBeta: params.isBeta,
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function applyManifestToTarget(
  targets: ResolvedReleaseTarget[],
  targetId: 'android_apk' | 'android_beta_apk',
  manifest: ExtendedAndroidManifestInfo | null,
  repo: string,
): void {
  if (!manifest) return;
  const idx = targets.findIndex((t) => t.id === targetId);
  if (idx < 0) return;
  const current = targets[idx];
  const updated: ResolvedReleaseTarget = {
    ...current,
    available: true,
    fileName: current.source === 'github_release' ? current.fileName : manifest.fileName,
    source:
      current.source === 'pending_release' ? 'github_latest_canonical' : current.source,
    upstreamUrl:
      current.source === 'github_release' && isTrustedGitHubHttpsUrl(current.upstreamUrl)
        ? current.upstreamUrl
        : manifest.downloadUrl,
    downloadUrl: buildDirectDownloadEndpoint(targetId),
    sizeBytes: current.sizeBytes ?? manifest.sizeBytes ?? null,
    versionLabel: current.versionLabel || `v${manifest.versionName}`,
    releasesUrl: current.releasesUrl || buildGitHubReleasesPageUrl(repo),
    workflowUrl: current.workflowUrl || buildGitHubWorkflowUrl(repo),
  };
  targets[idx] = updated;
}

let cachedClientRelease: { atMs: number; release: GitHubReleaseInfo } | null = null;
let inFlightClientRelease: Promise<GitHubReleaseInfo | null> | null = null;

export async function fetchDirectGitHubReleaseFallback(
  repo = 'harshthakur750556/KOVA',
  fetchImpl: typeof fetch = fetch,
): Promise<GitHubReleaseInfo | null> {
  const cleanRepo = repo.replace(/^\/+|\/+$/g, '');
  const releasesUrl = buildGitHubReleasesPageUrl(cleanRepo);

  try {
    let rawList: RawGitHubRelease[] | null = null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetchImpl(`https://api.github.com/repos/${cleanRepo}/releases?per_page=10`, {
        signal: controller.signal,
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store',
      }).catch(() => null);
      if (res?.ok) {
        const parsed = await res.json().catch(() => null);
        if (Array.isArray(parsed) && parsed.length > 0) {
          rawList = parsed as RawGitHubRelease[];
        }
      }
    } finally {
      clearTimeout(timer);
    }

    if (rawList) {
      const { primaryRelease, freshestAssets, assetReleaseUrls } =
        selectFreshestReleaseAndAssets(rawList);
      if (primaryRelease) {
        const resolvedTargets = resolveReleaseTargets({
          repo: cleanRepo,
          assets: freshestAssets,
          assetReleaseUrls,
        });

        const resolveAndroidManifest = async (
          target: ResolvedReleaseTarget | undefined,
          manifestFileName: string,
          defaultBeta: boolean,
        ): Promise<ExtendedAndroidManifestInfo | null> => {
          const fallbackFileName =
            target?.fileName ||
            (defaultBeta ? 'KOVA-beta-android-latest.apk' : 'KOVA-android-latest.apk');
          const fallbackDownloadUrl =
            target?.available && isTrustedGitHubHttpsUrl(target.upstreamUrl)
              ? target.upstreamUrl
              : null;

          let resolved: ExtendedAndroidManifestInfo | null = null;
          const manifestAsset = rawList!
            .flatMap((rel) => rel.assets || [])
            .find(
              (a) =>
                a.name.toLowerCase() === manifestFileName.toLowerCase() &&
                isTrustedGitHubHttpsUrl(a.browser_download_url),
            );
          if (manifestAsset?.browser_download_url) {
            const mCtrl = new AbortController();
            const mTimer = setTimeout(() => mCtrl.abort(), 3000);
            try {
              const mRes = await fetchImpl(manifestAsset.browser_download_url, {
                signal: mCtrl.signal,
                cache: 'no-store',
              }).catch(() => null);
              if (mRes?.ok) {
                const mJson = await mRes.json().catch(() => null);
                resolved = parseAndroidVersionManifest(mJson, {
                  repo: cleanRepo,
                  fallbackFileName,
                  fallbackDownloadUrl,
                  defaultBeta,
                });
              }
            } catch {
              /* ignore manifest parse error */
            } finally {
              clearTimeout(mTimer);
            }
          }

          if (!resolved) {
            resolved = await fetchCanonicalAndroidManifest({
              repo: cleanRepo,
              isBeta: defaultBeta,
              fallbackFileName,
              fallbackDownloadUrl,
              fetchImpl,
            });
          }

          if (!resolved && target?.available) {
            const parsed = parseAndroidVersionFromAssetName(target.fileName);
            if (parsed) {
              resolved = {
                versionName: parsed.versionName,
                versionCode: parsed.versionCode,
                buildDate: parsed.buildDate,
                fileName: target.fileName,
                downloadUrl:
                  fallbackDownloadUrl || buildDirectTagLatestDownloadUrl(cleanRepo, target.fileName),
                sizeBytes: target.sizeBytes ?? null,
                isBetaClone: defaultBeta,
                packageName: defaultBeta ? 'com.xeno.kova.beta' : 'com.xeno.kova',
              };
            }
          }

          if (resolved && target) {
            if (resolved.sizeBytes == null && target.sizeBytes != null) {
              resolved.sizeBytes = target.sizeBytes;
            }
            applyManifestToTarget(
              resolvedTargets,
              defaultBeta ? 'android_beta_apk' : 'android_apk',
              resolved,
              cleanRepo,
            );
          }
          return resolved;
        };

        const [androidVersion, androidBetaVersion] = await Promise.all([
          resolveAndroidManifest(
            resolvedTargets.find((t) => t.id === 'android_apk'),
            'android-version.json',
            false,
          ),
          resolveAndroidManifest(
            resolvedTargets.find((t) => t.id === 'android_beta_apk'),
            'android-beta-version.json',
            true,
          ),
        ]);

        return {
          tagName: primaryRelease.tag_name || 'latest',
          releaseName: primaryRelease.name || 'KOVA Official Installers',
          publishedAt: primaryRelease.published_at || primaryRelease.created_at || null,
          liveFromGitHub: true,
          repoUrl: `https://github.com/${cleanRepo}`,
          actionsUrl: primaryRelease.html_url || releasesUrl,
          androidVersion,
          androidBetaVersion,
          targets: resolvedTargets,
        };
      }
    }

    // Direct canonical manifest fallback (bypasses api.github.com 60 req/hr rate limit)
    const [androidVersion, androidBetaVersion] = await Promise.all([
      fetchCanonicalAndroidManifest({
        repo: cleanRepo,
        isBeta: false,
        fallbackFileName: 'KOVA-android-latest.apk',
        fetchImpl,
      }),
      fetchCanonicalAndroidManifest({
        repo: cleanRepo,
        isBeta: true,
        fallbackFileName: 'KOVA-beta-android-latest.apk',
        fetchImpl,
      }),
    ]);

    if (!androidVersion && !androidBetaVersion) {
      return null;
    }

    const targets = resolveReleaseTargets({
      repo: cleanRepo,
      canonicalReachable: {
        android_apk: Boolean(androidVersion),
        android_beta_apk: Boolean(androidBetaVersion),
      },
    });
    applyManifestToTarget(targets, 'android_apk', androidVersion, cleanRepo);
    applyManifestToTarget(targets, 'android_beta_apk', androidBetaVersion, cleanRepo);

    const latestVersion = androidVersion?.versionName || androidBetaVersion?.versionName;
    return {
      tagName: 'latest',
      releaseName: latestVersion ? `KOVA v${latestVersion}` : 'KOVA Official Installers',
      publishedAt: null,
      liveFromGitHub: false,
      repoUrl: `https://github.com/${cleanRepo}`,
      actionsUrl: releasesUrl,
      androidVersion,
      androidBetaVersion,
      targets,
    };
  } catch {
    return null;
  }
}

export async function fetchClientLatestReleaseInfo(options?: {
  bypassCache?: boolean;
}): Promise<GitHubReleaseInfo | null> {
  const bypass = Boolean(options?.bypassCache);
  const now = Date.now();
  if (!bypass && cachedClientRelease && now - cachedClientRelease.atMs < 90_000) {
    return cachedClientRelease.release;
  }
  if (!bypass && inFlightClientRelease) return inFlightClientRelease;

  const task = (async (): Promise<GitHubReleaseInfo | null> => {
    try {
      const apiUrl = resolveApiUrl(`/api/github-release${bypass ? `?t=${now}` : ''}`);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5500);
      const res = await fetch(apiUrl, {
        signal: controller.signal,
        cache: 'no-store',
      }).catch(() => null);
      clearTimeout(timer);
      if (res?.ok) {
        const json = (await res.json().catch(() => null)) as {
          ok?: boolean;
          release?: GitHubReleaseInfo;
        } | null;
        if (
          json?.ok &&
          json.release &&
          (json.release.liveFromGitHub || json.release.androidVersion || json.release.androidBetaVersion)
        ) {
          cachedClientRelease = { atMs: Date.now(), release: json.release };
          return json.release;
        }
      }
    } catch {
      /* fall through to direct GitHub fallback */
    }

    const fallback = await fetchDirectGitHubReleaseFallback();
    if (fallback) {
      cachedClientRelease = { atMs: Date.now(), release: fallback };
      return fallback;
    }
    return bypass ? null : cachedClientRelease?.release || null;
  })();

  if (!bypass) {
    inFlightClientRelease = task;
  }
  try {
    return await task;
  } finally {
    if (inFlightClientRelease === task) {
      inFlightClientRelease = null;
    }
  }
}
