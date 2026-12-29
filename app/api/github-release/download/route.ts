import { NextRequest, NextResponse } from 'next/server';
import {
  buildCanonicalLatestDownloadUrl,
  buildGitHubReleasesPageUrl,
  buildGitHubWorkflowUrl,
  getReleaseTargetSpec,
  readEnvReleaseOverrides,
  selectPreferredAssetForTarget,
  type RawGitHubRelease,
  type ReleaseTargetSpec,
} from '@/lib/release-links';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const DEFAULT_REPO = process.env.GITHUB_RELEASE_REPO || 'harshthakur750556/KOVA';

function getGitHubToken(): string {
  return (process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim();
}

async function resolveGitHubAsset(
  repo: string,
  spec: ReleaseTargetSpec,
  token: string,
): Promise<{ browserUrl: string; apiUrl?: string; fileName: string } | null> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'KOVA-App/2.2',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const collected: RawGitHubRelease[] = [];
  await Promise.all(
    [
      `https://api.github.com/repos/${repo}/releases/latest`,
      `https://api.github.com/repos/${repo}/releases?per_page=20`,
    ].map(async (endpoint) => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        const res = await fetch(endpoint, {
          signal: controller.signal,
          headers,
          cache: 'no-store',
        });
        clearTimeout(timer);
        if (!res.ok) return;
        const body = (await res.json()) as RawGitHubRelease | RawGitHubRelease[];
        if (Array.isArray(body)) {
          collected.push(...body);
        } else if (body) {
          collected.push(body);
        }
      } catch {
        /* ignore failed endpoint */
      }
    }),
  );

  const preferred = selectPreferredAssetForTarget(collected, spec);
  if (!preferred) return null;
  return {
    browserUrl: preferred.asset.browser_download_url,
    apiUrl: preferred.asset.url,
    fileName: preferred.asset.name,
  };
}

async function isUrlReachable(url: string): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'User-Agent': 'KOVA-App/2.2' },
      cache: 'no-store',
    });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

export async function GET(req: NextRequest) {
  const targetId = req.nextUrl.searchParams.get('target');
  const spec = getReleaseTargetSpec(targetId);
  if (!spec) {
    return NextResponse.json({ error: 'Unknown download target.' }, { status: 400 });
  }

  // 1. Serve directly from public/releases if a local release package is bundled
  if (typeof process.cwd === 'function') {
    try {
      const [{ existsSync, readFileSync, statSync }, pathMod] = await Promise.all([
        import('node:fs'),
        import('node:path'),
      ]);
      const localPath = pathMod.join(process.cwd(), 'public', 'releases', spec.defaultFileName);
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
              'Cache-Control': 'no-store, no-cache, must-revalidate',
            },
          });
        }
      }
    } catch {
      /* fallback to configured or GitHub Release binary */
    }
  }

  // 2. Redirect to explicit direct installer override URL if configured
  const overrides = readEnvReleaseOverrides();
  const overrideUrl = overrides[spec.id];
  if (overrideUrl) {
    return NextResponse.redirect(overrideUrl, {
      status: 302,
      headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
    });
  }

  // 3. Resolve live freshest GitHub Release binary asset across all non-draft releases
  const token = getGitHubToken();
  const liveAsset = await resolveGitHubAsset(DEFAULT_REPO, spec, token);

  if (liveAsset) {
    if (token && liveAsset.apiUrl) {
      try {
        const assetRes = await fetch(liveAsset.apiUrl, {
          headers: {
            Accept: 'application/octet-stream',
            Authorization: `Bearer ${token}`,
            'User-Agent': 'KOVA-App/2.2',
          },
          redirect: 'follow',
          cache: 'no-store',
        });
        if (assetRes.ok && assetRes.body) {
          const headers = new Headers({
            'Content-Type': spec.mimeType,
            'Content-Disposition': `attachment; filename="${liveAsset.fileName}"`,
            'Cache-Control': 'no-store, no-cache, must-revalidate',
          });
          const len = assetRes.headers.get('content-length');
          if (len) headers.set('Content-Length', len);
          return new NextResponse(assetRes.body, { status: 200, headers });
        }
      } catch {
        /* fallback to browserUrl redirect if public */
      }
    }

    if (liveAsset.browserUrl) {
      return NextResponse.redirect(liveAsset.browserUrl, {
        status: 302,
        headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
      });
    }
  }

  // 4. For Android targets, resolve exact versioned+dated APK URL from canonical manifest before generic filename fallback
  if (spec.id === 'android_apk' || spec.id === 'android_beta_apk') {
    const { fetchCanonicalAndroidManifest } = await import('@/lib/release-links');
    const manifest = await fetchCanonicalAndroidManifest({
      repo: DEFAULT_REPO,
      isBeta: spec.id === 'android_beta_apk',
      fallbackFileName: spec.defaultFileName,
      fallbackDownloadUrl: null,
      timeoutMs: 3000,
    });
    if (manifest?.downloadUrl) {
      return NextResponse.redirect(manifest.downloadUrl, {
        status: 302,
        headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
      });
    }
  }

  // 5. Probe canonical GitHub latest download URL before redirecting (avoid blind 404s)
  const canonicalUrl = buildCanonicalLatestDownloadUrl(DEFAULT_REPO, spec.defaultFileName);
  if (await isUrlReachable(canonicalUrl)) {
    return NextResponse.redirect(canonicalUrl, {
      status: 302,
      headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
    });
  }

  // 5. No binary published/reachable yet — return structured status rather than broken GitHub 404
  const releasesUrl = buildGitHubReleasesPageUrl(DEFAULT_REPO);
  const workflowUrl = buildGitHubWorkflowUrl(DEFAULT_REPO);
  const wantsJson =
    req.nextUrl.searchParams.get('check') === '1' ||
    (req.headers.get('accept') || '').includes('application/json');

  if (wantsJson) {
    return NextResponse.json(
      {
        ok: false,
        available: false,
        target: spec.id,
        fileName: spec.defaultFileName,
        releasesUrl,
        workflowUrl,
        error: `No published ${spec.format} installer found for ${DEFAULT_REPO}.`,
      },
      { status: 404, headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } },
    );
  }

  const safeTitle = `${spec.platform} (.${spec.format.toLowerCase()}) Installer Pending`;
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>KOVA · ${safeTitle}</title>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;background:#070b14;color:#f1f5f9;margin:0;min-height:100vh;display:grid;place-items:center;padding:24px}
    .card{max-width:520px;width:100%;border:1px solid rgba(148,163,184,.25);border-radius:20px;padding:28px;background:rgba(15,23,42,.85)}
    h1{margin:0 0 10px;font-size:20px}
    p{margin:0 0 18px;color:#94a3b8;font-size:14px;line-height:1.55}
    .actions{display:flex;flex-wrap:wrap;gap:10px}
    a{display:inline-flex;align-items:center;padding:10px 16px;border-radius:999px;font-size:13px;font-weight:600;text-decoration:none}
    .primary{background:#38bdf8;color:#082f49}
    .secondary{border:1px solid rgba(148,163,184,.3);color:#e2e8f0}
  </style>
</head>
<body>
  <main class="card">
    <h1>${safeTitle}</h1>
    <p>A published <strong>${spec.defaultFileName}</strong> release binary was not reachable yet (or requires <code>GITHUB_TOKEN</code> for a private repository). You can open GitHub Releases, trigger the build workflow, or return to KOVA and install the Web App immediately.</p>
    <div class="actions">
      <a class="primary" href="/">Return to KOVA</a>
      <a class="secondary" href="${releasesUrl}" target="_blank" rel="noopener noreferrer">GitHub Releases</a>
      <a class="secondary" href="${workflowUrl}" target="_blank" rel="noopener noreferrer">Build Workflow</a>
    </div>
  </main>
</body>
</html>`;

  return new NextResponse(html, {
    status: 404,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
  });
}
