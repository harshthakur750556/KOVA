import { NextRequest, NextResponse } from 'next/server';
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import type { GitHubReleaseInfo, GitHubReleaseTarget } from '@/lib/types';

const DEFAULT_REPO = process.env.GITHUB_RELEASE_REPO || 'harshthakur750556/KOVA';
const DEFAULT_CREATOR_HANDLE = process.env.GITHUB_CREATOR_HANDLE || 'harshthakur750556';

interface RawGitHubAsset {
  name: string;
  browser_download_url: string;
  size: number;
  download_count: number;
}

interface RawGitHubRelease {
  tag_name?: string;
  name?: string;
  published_at?: string;
  html_url?: string;
  assets?: RawGitHubAsset[];
}

function sanitizeHandle(raw: string): string {
  const cleaned = raw.trim().replace(/^@/, '');
  if (/^[a-zA-Z0-9-]{1,39}$/.test(cleaned)) return cleaned;
  return DEFAULT_CREATOR_HANDLE;
}

function checkLocalPublicBinary(fileName: string): { exists: boolean; sizeBytes: number | null; url: string } {
  try {
    const abs = path.join(process.cwd(), 'public', 'releases', fileName);
    if (existsSync(abs)) {
      const stat = statSync(abs);
      if (stat.isFile() && stat.size > 0) {
        return { exists: true, sizeBytes: stat.size, url: `/releases/${fileName}` };
      }
    }
  } catch {
    /* ignore fs errors */
  }
  return { exists: false, sizeBytes: null, url: '' };
}

function buildBaseTargets(repo: string): GitHubReleaseTarget[] {
  const actionsUrl = `https://github.com/${repo}/actions/workflows/build-executables.yml`;
  const localExe = checkLocalPublicBinary('KOVA-Setup-latest.exe');
  const localDeb = checkLocalPublicBinary('KOVA-linux-amd64-latest.deb');
  const localApk = checkLocalPublicBinary('KOVA-android-latest.apk');
  const localIpa = checkLocalPublicBinary('KOVA-ios-latest.ipa');

  return [
    {
      id: 'windows_exe',
      platform: 'Windows',
      format: 'EXE',
      fileName: 'KOVA-Setup-latest.exe',
      downloadUrl: localExe.exists ? localExe.url : actionsUrl,
      sizeBytes: localExe.sizeBytes,
      downloadCount: 0,
      available: localExe.exists,
      notes: 'Windows 11 / 10 Desktop Installer (x64 · System Tray & Media Keys)',
    },
    {
      id: 'linux_deb',
      platform: 'Linux (Debian)',
      format: 'DEB',
      fileName: 'KOVA-linux-amd64-latest.deb',
      downloadUrl: localDeb.exists ? localDeb.url : actionsUrl,
      sizeBytes: localDeb.sizeBytes,
      downloadCount: 0,
      available: localDeb.exists,
      notes: 'Debian / Ubuntu / Pop!_OS Package (amd64 · Desktop Entry & Tray)',
    },
    {
      id: 'android_apk',
      platform: 'Android',
      format: 'APK',
      fileName: 'KOVA-android-latest.apk',
      downloadUrl: localApk.exists ? localApk.url : actionsUrl,
      sizeBytes: localApk.sizeBytes,
      downloadCount: 0,
      available: localApk.exists,
      notes: 'Direct Android Installer · Universal APK Package',
    },
    {
      id: 'ios_ipa',
      platform: 'iOS',
      format: 'IPA',
      fileName: 'KOVA-ios-latest.ipa',
      downloadUrl: localIpa.exists ? localIpa.url : actionsUrl,
      sizeBytes: localIpa.sizeBytes,
      downloadCount: 0,
      available: localIpa.exists,
      notes: 'iOS Package · Sideload / AltStore / TestFlight',
    },
  ];
}

function mapAssetsToTargets(repo: string, assets: RawGitHubAsset[]): GitHubReleaseTarget[] {
  const findAsset = (rx: RegExp) => assets.find((a) => rx.test(a.name));
  const exe = findAsset(/\.(exe|msi)$/i);
  const deb = findAsset(/\.deb$/i);
  const apk = findAsset(/\.apk$/i);
  const ipa = findAsset(/\.ipa$/i);

  const baseTargets = buildBaseTargets(repo);
  const lookup: Record<GitHubReleaseTarget['id'], RawGitHubAsset | undefined> = {
    windows_exe: exe,
    linux_deb: deb,
    android_apk: apk,
    ios_ipa: ipa,
  };

  return baseTargets.map((baseTarget) => {
    const matched = lookup[baseTarget.id];
    if (!matched) {
      return baseTarget;
    }
    return {
      ...baseTarget,
      fileName: matched.name,
      downloadUrl: matched.browser_download_url,
      sizeBytes: matched.size,
      downloadCount: matched.download_count || 0,
      available: true,
    };
  });
}

async function fetchGitHubReleaseObject(repo: string): Promise<RawGitHubRelease | null> {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'KOVA-App/2.0',
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3200);
    const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      signal: controller.signal,
      headers,
      next: { revalidate: 120 },
    });
    clearTimeout(timer);
    if (res.ok) {
      return (await res.json()) as RawGitHubRelease;
    }
  } catch {
    /* fallback to releases list */
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3200);
    const res = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=5`, {
      signal: controller.signal,
      headers,
      next: { revalidate: 120 },
    });
    clearTimeout(timer);
    if (res.ok) {
      const list = (await res.json()) as RawGitHubRelease[];
      if (Array.isArray(list) && list.length > 0) {
        // Prefer the newest release that actually has binary assets (.exe / .deb / .apk / .ipa)
        const withBinaries = list.find((r) =>
          (r.assets || []).some((a) => /\.(exe|msi|deb|apk|ipa)$/i.test(a.name)),
        );
        return withBinaries || list[0];
      }
    }
  } catch {
    /* ignore */
  }
  return null;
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
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'KOVA-App/2.0',
        },
        next: { revalidate: 1800 },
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
  const actionsUrl = `${repoUrl}/actions/workflows/build-executables.yml`;
  const data = await fetchGitHubReleaseObject(repo);

  if (data) {
    const targets = mapAssetsToTargets(repo, data.assets || []);
    const info: GitHubReleaseInfo = {
      tagName: data.tag_name || 'latest',
      releaseName: data.name || `KOVA ${data.tag_name || 'Latest Release'}`,
      publishedAt: data.published_at || null,
      liveFromGitHub: true,
      repoUrl,
      actionsUrl,
      targets,
    };
    return NextResponse.json({ ok: true, release: info });
  }

  const fallbackTargets = buildBaseTargets(repo);
  const fallbackInfo: GitHubReleaseInfo = {
    tagName: 'v1.0.0',
    releaseName: 'KOVA Official Installers',
    publishedAt: null,
    liveFromGitHub: false,
    repoUrl,
    actionsUrl,
    targets: fallbackTargets,
  };

  return NextResponse.json({ ok: true, release: fallbackInfo });
}
