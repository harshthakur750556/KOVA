import { NextRequest, NextResponse } from 'next/server';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import {
  buildCanonicalLatestDownloadUrl,
  getReleaseTargetSpec,
  type RawReleaseAsset,
} from '@/lib/release-links';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DEFAULT_REPO = process.env.GITHUB_RELEASE_REPO || 'harshthakur750556/KOVA';

interface RawGitHubRelease {
  assets?: RawReleaseAsset[];
}

async function resolveGitHubAssetUrl(
  repo: string,
  pattern: RegExp,
): Promise<{ url: string; fileName: string } | null> {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'KOVA-App/2.2',
  };

  for (const endpoint of [
    `https://api.github.com/repos/${repo}/releases/latest`,
    `https://api.github.com/repos/${repo}/releases?per_page=5`,
  ]) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3200);
      const res = await fetch(endpoint, { signal: controller.signal, headers, cache: 'no-store' });
      clearTimeout(timer);
      if (!res.ok) continue;
      const body = (await res.json()) as RawGitHubRelease | RawGitHubRelease[];
      const list = Array.isArray(body) ? body : [body];
      for (const rel of list) {
        const matched = (rel.assets || []).find((a) => pattern.test(a.name) && a.browser_download_url);
        if (matched) {
          return { url: matched.browser_download_url, fileName: matched.name };
        }
      }
    } catch {
      /* try next endpoint */
    }
  }
  return null;
}

export async function GET(req: NextRequest) {
  const targetId = req.nextUrl.searchParams.get('target');
  const spec = getReleaseTargetSpec(targetId);
  if (!spec) {
    return NextResponse.json({ error: 'Unknown download target.' }, { status: 400 });
  }

  // 1. Serve directly from public/releases if a local release package is bundled
  try {
    const localPath = path.join(process.cwd(), 'public', 'releases', spec.defaultFileName);
    if (existsSync(localPath)) {
      const stat = statSync(localPath);
      if (stat.isFile() && stat.size > 0) {
        const buffer = readFileSync(localPath);
        return new NextResponse(buffer, {
          status: 200,
          headers: {
            'Content-Type': spec.mimeType,
            'Content-Disposition': `attachment; filename="${spec.defaultFileName}"`,
            'Content-Length': String(stat.size),
            'Cache-Control': 'public, max-age=300',
          },
        });
      }
    }
  } catch {
    /* fallback to GitHub Release binary */
  }

  // 2. Resolve live GitHub Release binary asset and immediately 302 redirect to start download
  const liveAsset = await resolveGitHubAssetUrl(DEFAULT_REPO, spec.assetPattern);
  const downloadUrl =
    liveAsset?.url || buildCanonicalLatestDownloadUrl(DEFAULT_REPO, spec.defaultFileName);

  return NextResponse.redirect(downloadUrl, {
    status: 302,
    headers: {
      'Cache-Control': 'no-store',
    },
  });
}
