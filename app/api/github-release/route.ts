import { NextRequest, NextResponse } from 'next/server';
import type { AndroidReleaseVersionInfo, GitHubReleaseInfo, ReleaseTargetId } from '@/lib/types';
import {
  RELEASE_TARGET_SPECS,
  buildCanonicalLatestDownloadUrl,
  buildGitHubReleasesPageUrl,
  parseAndroidVersionFromAssetName,
  readEnvReleaseOverrides,
  resolveReleaseTargets,
  selectFreshestReleaseAndAssets,
  type RawGitHubRelease,
  type RawReleaseAsset,
} from '@/lib/release-links';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const DEFAULT_REPO = process.env.GITHUB_RELEASE_REPO || 'harshthakur750556/KOVA';
const DEFAULT_CREATOR_HANDLE = process.env.GITHUB_CREATOR_HANDLE || 'harshthakur750556';

function sanitizeHandle(raw: string): string {
  const cleaned = raw.trim().replace(/^@/, '');
  if (/^[a-zA-Z0-9-]{1,39}$/.test(cleaned)) return cleaned;
  return DEFAULT_CREATOR_HANDLE;
}

function getGitHubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'KOVA-App/2.2',
  };
  const token = (process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function collectLocalReleaseSizes(): Promise<Partial<Record<ReleaseTargetId, number>>> {
  const sizes: Partial<Record<ReleaseTargetId, number>> = {};
  if (typeof process.cwd !== 'function') return sizes;
  try {
    const [{ existsSync, statSync }, pathMod] = await Promise.all([import('node:fs'), import('node:path')]);
    for (const spec of RELEASE_TARGET_SPECS) {
      try {
        const abs = pathMod.join(process.cwd(), 'public', 'releases', spec.defaultFileName);
        if (existsSync(abs)) {
          const stat = statSync(abs);
          if (stat.isFile() && stat.size > 0) {
            sizes[spec.id] = stat.size;
          }
        }
      } catch {
        /* ignore fs errors on serverless/edge runtimes without local release assets */
      }
    }
  } catch {
    /* node:fs unavailable in pure edge/worker runtimes */
  }
  return sizes;
}

async function fetchGitHubReleasesList(repo: string): Promise<RawGitHubRelease[]> {
  const headers = getGitHubHeaders();
  const collected: RawGitHubRelease[] = [];

  await Promise.all([
    (async () => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
          signal: controller.signal,
          headers,
          cache: 'no-store',
        });
        clearTimeout(timer);
        if (res.ok) {
          const item = (await res.json()) as RawGitHubRelease;
          if (item) collected.push(item);
        }
      } catch {
        /* ignore */
      }
    })(),
    (async () => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        const res = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=20`, {
          signal: controller.signal,
          headers,
          cache: 'no-store',
        });
        clearTimeout(timer);
        if (res.ok) {
          const list = (await res.json()) as RawGitHubRelease[];
          if (Array.isArray(list)) {
            collected.push(...list);
          }
        }
      } catch {
        /* ignore */
      }
    })(),
  ]);

  return collected;
}

async function probeCanonicalTargets(
  repo: string,
  skipIds: Set<ReleaseTargetId>,
): Promise<Partial<Record<ReleaseTargetId, boolean>>> {
  const results: Partial<Record<ReleaseTargetId, boolean>> = {};
  await Promise.all(
    RELEASE_TARGET_SPECS.map(async (spec) => {
      if (skipIds.has(spec.id)) return;
      const url = buildCanonicalLatestDownloadUrl(repo, spec.defaultFileName);
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2200);
        const res = await fetch(url, {
          method: 'HEAD',
          redirect: 'follow',
          signal: controller.signal,
          headers: { 'User-Agent': 'KOVA-App/2.2' },
          cache: 'no-store',
        });
        clearTimeout(timer);
        results[spec.id] = res.ok;
      } catch {
        results[spec.id] = false;
      }
    }),
  );
  return results;
}

export async function GET(req: NextRequest) {
  const profileMode = req.nextUrl.searchParams.get('profile') === '1';

  if (profileMode) {
    const handle = sanitizeHandle(req.nextUrl.searchParams.get('user') || DEFAULT_CREATOR_HANDLE);
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(`https://api.github.com/users/${encodeURIComponent(handle)}`, {
        signal: controller.signal,
        headers: getGitHubHeaders(),
        next: { revalidate: 300 },
      });
      clearTimeout(timer);
      if (res.ok) {
        const user = (await res.json()) as {
          login?: string;
          name?: string;
          html_url?: string;
          avatar_url?: string;
          bio?: string;
          followers?: number;
          public_repos?: number;
        };
        const resolvedHandle = user.login || handle;
        return NextResponse.json({
          ok: true,
          handle: resolvedHandle,
          displayName: user.name || 'xeno',
          profileUrl: user.html_url || `https://github.com/${resolvedHandle}`,
          avatarUrl: user.avatar_url || '/api/creator-avatar',
          bio:
            user.bio ||
            'Independent creator, systems builder, and interface designer crafting KOVA.',
          followers: typeof user.followers === 'number' ? user.followers : null,
          publicRepos: typeof user.public_repos === 'number' ? user.public_repos : null,
        });
      }
    } catch {
      // fall through
    }
    return NextResponse.json({
      ok: true,
      handle,
      displayName: 'xeno',
      profileUrl: `https://github.com/${handle}`,
      avatarUrl: '/api/creator-avatar',
      bio: 'Independent creator, systems builder, and interface designer crafting KOVA.',
      followers: null,
      publicRepos: null,
    });
  }

  const repo = DEFAULT_REPO;
  const repoUrl = `https://github.com/${repo}`;
  const releasesUrl = buildGitHubReleasesPageUrl(repo);
  const allReleases = await fetchGitHubReleasesList(repo);
  const { primaryRelease, freshestAssets, assetReleaseUrls } =
    selectFreshestReleaseAndAssets(allReleases);
  const localSizes = await collectLocalReleaseSizes();
  const directOverrides = readEnvReleaseOverrides();

  const skipProbe = new Set<ReleaseTargetId>();
  for (const spec of RELEASE_TARGET_SPECS) {
    if (
      directOverrides[spec.id] ||
      (localSizes[spec.id] || 0) > 0 ||
      freshestAssets.some((a: RawReleaseAsset) => spec.assetPattern.test(a.name))
    ) {
      skipProbe.add(spec.id);
    }
  }
  const canonicalReachable =
    skipProbe.size === RELEASE_TARGET_SPECS.length
      ? {}
      : await probeCanonicalTargets(repo, skipProbe);

  const resolvedTargets = resolveReleaseTargets({
    repo,
    assets: freshestAssets,
    assetReleaseUrls,
    localSizes,
    directOverrides,
    canonicalReachable,
  });

  const resolveAndroidVersion = async (
    target: (typeof resolvedTargets)[number] | undefined,
    manifestFileName: string,
    defaultBeta: boolean,
  ): Promise<AndroidReleaseVersionInfo | null> => {
    if (!target?.available) return null;
    let resolved: AndroidReleaseVersionInfo | null = null;
    const manifestAsset =
      (primaryRelease?.assets || []).find(
        (a) => a.name.toLowerCase() === manifestFileName.toLowerCase() && a.browser_download_url,
      ) ||
      allReleases
        .flatMap((rel) => rel.assets || [])
        .find(
          (a) => a.name.toLowerCase() === manifestFileName.toLowerCase() && a.browser_download_url,
        );
    if (manifestAsset?.browser_download_url) {
      try {
        const parsedManifestUrl = new URL(manifestAsset.browser_download_url);
        if (
          parsedManifestUrl.protocol === 'https:' &&
          (parsedManifestUrl.hostname === 'github.com' ||
            parsedManifestUrl.hostname.endsWith('.githubusercontent.com'))
        ) {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 2200);
          const mRes = await fetch(parsedManifestUrl.toString(), {
            signal: ctrl.signal,
            headers: { 'User-Agent': 'KOVA-App/2.2' },
            cache: 'no-store',
          }).catch(() => null);
          clearTimeout(timer);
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
                packageName:
                  typeof mJson.packageName === 'string'
                    ? mJson.packageName
                    : defaultBeta
                      ? 'com.xeno.kova.beta'
                      : 'com.xeno.kova',
                isBetaClone:
                  typeof mJson.isBetaClone === 'boolean' ? mJson.isBetaClone : defaultBeta,
              };
            }
          }
        }
      } catch {
        /* fallback to filename parsing */
      }
    }
    if (!resolved) {
      const parsedFromName = parseAndroidVersionFromAssetName(target.fileName);
      if (parsedFromName) {
        resolved = {
          versionName: parsedFromName.versionName,
          versionCode: parsedFromName.versionCode,
          buildDate: parsedFromName.buildDate,
          fileName: target.fileName,
          downloadUrl: target.upstreamUrl || target.downloadUrl,
          packageName: defaultBeta ? 'com.xeno.kova.beta' : 'com.xeno.kova',
          isBetaClone: defaultBeta,
        };
      }
    }
    if (resolved && !target.versionLabel) {
      target.versionLabel = `v${resolved.versionName}`;
    }
    return resolved;
  };

  const [androidVersion, androidBetaVersion] = await Promise.all([
    resolveAndroidVersion(
      resolvedTargets.find((t) => t.id === 'android_apk'),
      'android-version.json',
      false,
    ),
    resolveAndroidVersion(
      resolvedTargets.find((t) => t.id === 'android_beta_apk'),
      'android-beta-version.json',
      true,
    ),
  ]);

  const info: GitHubReleaseInfo = {
    tagName: primaryRelease?.tag_name || 'latest',
    releaseName: primaryRelease?.name || 'KOVA Official Installers',
    publishedAt: primaryRelease?.published_at || primaryRelease?.created_at || null,
    liveFromGitHub: Boolean(primaryRelease),
    repoUrl,
    actionsUrl: primaryRelease?.html_url || releasesUrl,
    androidVersion,
    androidBetaVersion,
    targets: resolvedTargets,
  };

  return NextResponse.json(
    { ok: true, release: info },
    {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    },
  );
}
