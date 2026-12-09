import { NextRequest, NextResponse } from 'next/server';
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
  assets?: RawGitHubAsset[];
}

function sanitizeHandle(raw: string): string {
  const cleaned = raw.trim().replace(/^@/, '');
  if (/^[a-zA-Z0-9-]{1,39}$/.test(cleaned)) return cleaned;
  return DEFAULT_CREATOR_HANDLE;
}

function buildFallbackTargets(repo: string): GitHubReleaseTarget[] {
  const base = `https://github.com/${repo}/releases/latest/download`;
  return [
    {
      id: 'android_apk',
      platform: 'Android',
      format: 'APK',
      fileName: 'KOVA-android-latest.apk',
      downloadUrl: `${base}/KOVA-android-latest.apk`,
      sizeBytes: null,
      downloadCount: 0,
      available: true,
      notes: 'Direct Android installer · Arm64 & Universal',
    },
    {
      id: 'ios_ipa',
      platform: 'iOS',
      format: 'IPA',
      fileName: 'KOVA-ios-latest.ipa',
      downloadUrl: `${base}/KOVA-ios-latest.ipa`,
      sizeBytes: null,
      downloadCount: 0,
      available: true,
      notes: 'iOS Sideload / AltStore / TestFlight package',
    },
    {
      id: 'windows_exe',
      platform: 'Windows',
      format: 'EXE',
      fileName: 'KOVA-Setup-latest.exe',
      downloadUrl: `${base}/KOVA-Setup-latest.exe`,
      sizeBytes: null,
      downloadCount: 0,
      available: true,
      notes: 'Windows 11 / 10 Desktop Installer (x64)',
    },
  ];
}

function mapAssetsToTargets(repo: string, assets: RawGitHubAsset[]): GitHubReleaseTarget[] {
  const findAsset = (rx: RegExp) => assets.find((a) => rx.test(a.name));
  const apk = findAsset(/\.apk$/i);
  const ipa = findAsset(/\.ipa$/i);
  const exe = findAsset(/\.exe$/i);

  const fallback = buildFallbackTargets(repo);
  const lookup: Record<GitHubReleaseTarget['id'], RawGitHubAsset | undefined> = {
    android_apk: apk,
    ios_ipa: ipa,
    windows_exe: exe,
  };

  return fallback.map((baseTarget) => {
    const matched = lookup[baseTarget.id];
    if (!matched) {
      return {
        ...baseTarget,
        available: false,
      };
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
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      signal: controller.signal,
      headers,
      next: { revalidate: 180 },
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
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=1`, {
      signal: controller.signal,
      headers,
      next: { revalidate: 180 },
    });
    clearTimeout(timer);
    if (res.ok) {
      const list = (await res.json()) as RawGitHubRelease[];
      if (Array.isArray(list) && list.length > 0) return list[0];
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
      const timer = setTimeout(() => controller.abort(), 4500);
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
      // fall through to proxied avatar URL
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
  const data = await fetchGitHubReleaseObject(repo);
  if (data) {
    const info: GitHubReleaseInfo = {
      tagName: data.tag_name || 'latest',
      releaseName: data.name || `KOVA ${data.tag_name || 'Latest Release'}`,
      publishedAt: data.published_at || null,
      liveFromGitHub: true,
      targets: mapAssetsToTargets(repo, data.assets || []),
    };
    return NextResponse.json({ ok: true, release: info });
  }

  const fallbackInfo: GitHubReleaseInfo = {
    tagName: 'latest',
    releaseName: 'KOVA Official Builds',
    publishedAt: null,
    liveFromGitHub: false,
    targets: buildFallbackTargets(repo),
  };

  return NextResponse.json({ ok: true, release: fallbackInfo });
}
