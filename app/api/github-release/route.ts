import { NextRequest, NextResponse } from 'next/server';
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import type { GitHubReleaseInfo, ReleaseTargetId } from '@/lib/types';
import {
  RELEASE_TARGET_SPECS,
  resolveReleaseTargets,
  type RawReleaseAsset,
} from '@/lib/release-links';

const DEFAULT_REPO = process.env.GITHUB_RELEASE_REPO || 'harshthakur750556/KOVA';
const DEFAULT_CREATOR_HANDLE = process.env.GITHUB_CREATOR_HANDLE || 'harshthakur750556';

interface RawGitHubRelease {
  tag_name?: string;
  name?: string;
  published_at?: string;
  html_url?: string;
  assets?: RawReleaseAsset[];
}

function sanitizeHandle(raw: string): string {
  const cleaned = raw.trim().replace(/^@/, '');
  if (/^[a-zA-Z0-9-]{1,39}$/.test(cleaned)) return cleaned;
  return DEFAULT_CREATOR_HANDLE;
}

function collectLocalReleaseSizes(): Partial<Record<ReleaseTargetId, number>> {
  const sizes: Partial<Record<ReleaseTargetId, number>> = {};
  for (const spec of RELEASE_TARGET_SPECS) {
    try {
      const abs = path.join(process.cwd(), 'public', 'releases', spec.defaultFileName);
      if (existsSync(abs)) {
        const stat = statSync(abs);
        if (stat.isFile() && stat.size > 0) {
          sizes[spec.id] = stat.size;
        }
      }
    } catch {
      /* ignore fs errors */
    }
  }
  return sizes;
}

async function fetchGitHubReleaseObject(repo: string): Promise<RawGitHubRelease | null> {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'KOVA-App/2.2',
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
        const withBinaries = list.find((r) =>
          (r.assets || []).some((a) => /\.(exe|msi|deb|apk)$/i.test(a.name)),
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
          'User-Agent': 'KOVA-App/2.2',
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
  const releasesUrl = `${repoUrl}/releases/latest`;
  const data = await fetchGitHubReleaseObject(repo);
  const localSizes = collectLocalReleaseSizes();

  const resolvedTargets = resolveReleaseTargets({
    repo,
    assets: data?.assets || [],
    localSizes,
  });

  const info: GitHubReleaseInfo = {
    tagName: data?.tag_name || 'latest',
    releaseName: data?.name || 'KOVA Official Installers',
    publishedAt: data?.published_at || null,
    liveFromGitHub: Boolean(data),
    repoUrl,
    actionsUrl: releasesUrl,
    targets: resolvedTargets,
  };

  return NextResponse.json({ ok: true, release: info });
}
