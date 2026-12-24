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

export function buildGitHubReleasesPageUrl(repo: string): string {
  const cleanRepo = repo.replace(/^\/+|\/+$/g, '');
  return `https://github.com/${cleanRepo}/releases`;
}

export function buildGitHubWorkflowUrl(repo: string): string {
  const cleanRepo = repo.replace(/^\/+|\/+$/g, '');
  return `https://github.com/${cleanRepo}/actions/workflows/kova-pipeline.yml`;
}

export function parseAndroidVersionFromAssetName(fileName: string | null | undefined): {
  versionName: string;
  versionCode: number | null;
  buildDate: string | null;
} | null {
  const clean = (fileName || '').trim();
  if (!clean || !/\.apk$/i.test(clean)) return null;
  // Matches KOVA-android-v0.1.42-2026.12.22.apk
  const merged = /v?(\d+\.\d+\.\d+)-(\d{4}\.\d{2}\.\d{2})\.apk$/i.exec(clean);
  if (merged) {
    const versionName = `${merged[1]}-${merged[2]}`;
    const patch = Number(merged[1].split('.')[2]);
    const versionCode = Number.isFinite(patch) && patch >= 0 ? 1000 + patch : null;
    return { versionName, versionCode, buildDate: merged[2] };
  }
  // Matches KOVA-android-1.0.5.apk or KOVA-android-v1.0.5.apk
  const simple = /v?(\d+\.\d+\.\d+)\.apk$/i.exec(clean);
  if (simple) {
    return { versionName: simple[1], versionCode: null, buildDate: null };
  }
  return null;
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
  if (spec.id === 'windows_exe') {
    if (lower.includes('setup') || lower.includes('installer')) {
      variantBonus = 200;
    } else if (lower.endsWith('.msi')) {
      variantBonus = 150;
    } else if (!lower.includes('portable')) {
      variantBonus = 100;
    }
  } else if (spec.id === 'android_apk' || spec.id === 'android_beta_apk') {
    if (/v?\d+\.\d+\.\d+/i.test(lower)) {
      variantBonus = 150;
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
      const parsedAndroid =
        spec.id === 'android_apk' || spec.id === 'android_beta_apk'
          ? parseAndroidVersionFromAssetName(matched.name)
          : null;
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
        versionLabel: parsedAndroid ? `v${parsedAndroid.versionName}` : null,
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

let cachedClientRelease: { atMs: number; release: GitHubReleaseInfo } | null = null;
let inFlightClientRelease: Promise<GitHubReleaseInfo | null> | null = null;

async function fetchDirectGitHubReleaseFallback(repo = 'harshthakur750556/KOVA'): Promise<GitHubReleaseInfo | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=10`, {
      signal: controller.signal,
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
    }).catch(() => null);
    clearTimeout(timer);
    if (!res?.ok) return null;
    const rawList = (await res.json().catch(() => null)) as RawGitHubRelease[] | null;
    if (!Array.isArray(rawList) || rawList.length === 0) return null;

    const { primaryRelease, freshestAssets, assetReleaseUrls } = selectFreshestReleaseAndAssets(rawList);
    if (!primaryRelease) return null;

    const resolvedTargets = resolveReleaseTargets({
      repo,
      assets: freshestAssets,
      assetReleaseUrls,
    });

    const resolveAndroidManifest = async (
      target: ResolvedReleaseTarget | undefined,
      manifestFileName: string,
    ): Promise<AndroidReleaseVersionInfo | null> => {
      if (!target?.available) return null;
      let resolved: AndroidReleaseVersionInfo | null = null;
      const manifestAsset = rawList
        .flatMap((rel) => rel.assets || [])
        .find((a) => a.name.toLowerCase() === manifestFileName.toLowerCase() && a.browser_download_url);
      if (manifestAsset?.browser_download_url) {
        try {
          const mCtrl = new AbortController();
          const mTimer = setTimeout(() => mCtrl.abort(), 3000);
          const mRes = await fetch(manifestAsset.browser_download_url, {
            signal: mCtrl.signal,
            cache: 'no-store',
          }).catch(() => null);
          clearTimeout(mTimer);
          if (mRes?.ok) {
            const mJson = (await mRes.json().catch(() => null)) as {
              versionName?: string;
              versionCode?: number;
              buildDate?: string;
              fileName?: string;
              persistentKeystore?: boolean;
              packageName?: string;
              isBetaClone?: boolean;
            } | null;
            if (mJson?.versionName) {
              resolved = {
                versionName: String(mJson.versionName),
                versionCode:
                  typeof mJson.versionCode === 'number' && Number.isFinite(mJson.versionCode)
                    ? mJson.versionCode
                    : null,
                buildDate: typeof mJson.buildDate === 'string' ? mJson.buildDate : null,
                fileName:
                  typeof mJson.fileName === 'string' && mJson.fileName
                    ? mJson.fileName
                    : target.fileName,
                downloadUrl: target.upstreamUrl || target.downloadUrl,
                persistentKeystore: Boolean(mJson.persistentKeystore),
                packageName: typeof mJson.packageName === 'string' ? mJson.packageName : null,
                isBetaClone: Boolean(mJson.isBetaClone),
              };
            }
          }
        } catch {
          /* ignore manifest parse error */
        }
      }
      if (!resolved) {
        const parsed = parseAndroidVersionFromAssetName(target.fileName);
        if (parsed) {
          resolved = {
            versionName: parsed.versionName,
            versionCode: parsed.versionCode,
            buildDate: parsed.buildDate,
            fileName: target.fileName,
            downloadUrl: target.upstreamUrl || target.downloadUrl,
            isBetaClone: target.id === 'android_beta_apk',
            packageName:
              target.id === 'android_beta_apk' ? 'com.xeno.kova.beta' : 'com.xeno.kova',
          };
        }
      }
      if (resolved && !target.versionLabel) {
        target.versionLabel = `v${resolved.versionName}`;
      }
      return resolved;
    };

    const [androidVersion, androidBetaVersion] = await Promise.all([
      resolveAndroidManifest(
        resolvedTargets.find((t) => t.id === 'android_apk'),
        'android-version.json',
      ),
      resolveAndroidManifest(
        resolvedTargets.find((t) => t.id === 'android_beta_apk'),
        'android-beta-version.json',
      ),
    ]);

    return {
      tagName: primaryRelease.tag_name || 'latest',
      releaseName: primaryRelease.name || 'KOVA Official Installers',
      publishedAt: primaryRelease.published_at || primaryRelease.created_at || null,
      liveFromGitHub: true,
      repoUrl: `https://github.com/${repo}`,
      actionsUrl: primaryRelease.html_url || buildGitHubReleasesPageUrl(repo),
      androidVersion,
      androidBetaVersion,
      targets: resolvedTargets,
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
