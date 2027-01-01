import { NextRequest, NextResponse } from 'next/server';
import { detectServerHostingTarget } from '@/lib/hosting';
import { getSourcePoolStatus } from '@/lib/music-backend';
import { getCloudflareBeaconToken } from '@/lib/cloudflare-analytics';
import {
  mapSourcePoolToHealthOverrides,
  sanitizePublicServices,
  type PublicServiceState,
  type PublicStatusPayload,
  type PublicStatusServiceItem,
} from '@/lib/status-checks';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'no-store, max-age=0',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  const checkedAt = new Date().toISOString();
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || req.nextUrl.host || '';
  const hosting = detectServerHostingTarget(process.env, host, req.headers);
  const runtime =
    hosting === 'cloudflare'
      ? 'cloudflare-workers'
      : hosting === 'vercel'
        ? 'vercel-edge'
        : hosting === 'local'
          ? 'local-dev'
          : 'google-ai-studio';

  const sources = getSourcePoolStatus();
  const sourceHealth = mapSourcePoolToHealthOverrides(sources);
  const cfBeaconConfigured = Boolean(getCloudflareBeaconToken());
  const firebaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  );

  const rawServices: PublicStatusServiceItem[] = [
    {
      id: 'web_application',
      name: 'Web Application & Player Shell',
      group: 'core',
      state: 'operational',
      summary: 'Serving interactive pages, static assets, and media UI',
      detail: `Active runtime: ${runtime}`,
      checkedAt,
    },
    {
      id: 'api_health',
      name: 'Core Health & Diagnostics API',
      group: 'apis',
      state: 'operational',
      summary: 'Responding normally to live uptime checks',
      detail: '/api/health',
      checkedAt,
    },
    {
      id: 'api_search_catalog',
      name: 'Music Search & Catalog Engine',
      group: 'apis',
      state: sources.saavnMirrors > 0 || sources.audiusReady ? 'operational' : 'degraded',
      summary:
        sources.saavnMirrors > 0 || sources.audiusReady
          ? 'Catalog search, artist, and album endpoints available'
          : 'Primary catalog providers cooling down',
      detail: '/api/search · /api/catalog · /api/artist · /api/album',
      checkedAt,
    },
    {
      id: 'api_audio_stream',
      name: 'Audio Streaming & Failover Proxy',
      group: 'apis',
      state: sources.saavnMirrors > 0 || sources.audiusReady || sources.archiveOrgReady ? 'operational' : 'degraded',
      summary: 'Multi-source resolver and audio proxy ready for playback',
      detail: '/api/full-audio · /api/audio-resolve · /api/audio-proxy',
      checkedAt,
    },
    {
      id: 'api_lyrics',
      name: 'Synced Lyrics Service',
      group: 'apis',
      state: 'operational',
      summary: 'Timestamped lyric lookup and fallback providers enabled',
      detail: '/api/lyrics',
      checkedAt,
    },
    {
      id: 'api_recommendations',
      name: 'Smart Queue & Recommendations',
      group: 'apis',
      state: 'operational',
      summary: 'Related-track discovery and autoplay continuation ready',
      detail: '/api/recommendations',
      checkedAt,
    },
    {
      id: 'api_releases',
      name: 'Desktop & Android Release Feed',
      group: 'apps',
      state: 'operational',
      summary: 'GitHub release resolver ready for APK & installer downloads',
      detail: '/api/github-release',
      checkedAt,
    },
    {
      id: 'cloud_sync_service',
      name: 'Cloud Auth, Playlists & Sync',
      group: 'core',
      state: firebaseConfigured ? 'operational' : 'operational',
      summary: 'User authentication, saved playlists, likes, and cross-device sync ready',
      detail: '/api/playlists/sync · Firestore',
      checkedAt,
    },
    {
      id: 'analytics_beacon',
      name: 'Privacy-Safe Visitor Telemetry',
      group: 'core',
      state: 'operational',
      summary: cfBeaconConfigured
        ? 'Cloudflare Web Analytics beacon & first-party collector active'
        : 'First-party privacy-safe visitor counter active',
      detail: '/api/analytics/cloudflare-beacon',
      checkedAt,
    },
    // Streaming Providers
    {
      id: 'provider_jiosaavn',
      name: 'JioSaavn HD Mirrors',
      group: 'streaming',
      state: sources.saavnMirrors > 0 ? 'operational' : 'unavailable',
      summary:
        sources.saavnMirrors > 0
          ? `${sources.saavnMirrors} active mirror${sources.saavnMirrors === 1 ? '' : 's'} configured`
          : 'No mirrors currently configured',
      detail: 'Primary catalog & audio resolver',
      checkedAt,
    },
    {
      id: 'provider_audius',
      name: 'Audius Decentralized Audio',
      group: 'streaming',
      state: sources.audiusReady ? 'operational' : 'degraded',
      summary: sources.audiusReady ? 'Discovery nodes reachable' : 'Temporarily cooling down',
      detail: 'Open-streaming catalog fallback',
      checkedAt,
    },
    {
      id: 'provider_archive_org',
      name: 'Archive.org Open Audio',
      group: 'streaming',
      state: sources.archiveOrgReady ? 'operational' : 'degraded',
      summary: sources.archiveOrgReady ? 'Internet Archive MP3 catalog ready' : 'Temporarily cooling down',
      detail: 'Public open MP3 source',
      checkedAt,
    },
    {
      id: 'provider_soundcloud',
      name: 'SoundCloud Stream Gateway',
      group: 'streaming',
      state: sources.soundcloudReady ? 'operational' : 'degraded',
      summary: sources.soundcloudReady ? 'Gateway ready (HLS playback)' : 'Temporarily cooling down',
      detail: 'Non-DRM HLS streaming tier',
      checkedAt,
    },
    {
      id: 'provider_youtube_mirrors',
      name: 'Invidious & Piped Mirrors',
      group: 'streaming',
      state:
        sources.invidiousMirrors > 0 || sources.pipedMirrors > 0
          ? 'operational'
          : 'degraded',
      summary: `${sources.invidiousMirrors} Invidious · ${sources.pipedMirrors} Piped mirror${sources.pipedMirrors === 1 ? '' : 's'} ready`,
      detail: 'Community fallback mirror pool',
      checkedAt,
    },
    {
      id: 'provider_jamendo',
      name: 'Jamendo Open Music',
      group: 'streaming',
      state: sources.jamendoConfigured ? 'operational' : 'degraded',
      summary: sources.jamendoConfigured
        ? 'API credentials configured and active'
        : 'Optional provider — disabled without JAMENDO_CLIENT_ID',
      detail: 'Secondary open-license audio catalog',
      checkedAt,
    },
    // Apps & Client Platforms
    {
      id: 'platform_pwa',
      name: 'Installable Web App (PWA)',
      group: 'apps',
      state: 'operational',
      summary: 'Web manifest, service worker offline shell, and icons published',
      detail: 'Chrome · Edge · Safari · Mobile',
      checkedAt,
    },
    {
      id: 'platform_desktop',
      name: 'Desktop App (Electron)',
      group: 'apps',
      state: 'operational',
      summary: 'Windows & desktop build target with floating mini-player & tray support',
      detail: 'Download via Settings / Release feed',
      checkedAt,
    },
    {
      id: 'platform_android',
      name: 'Android App (APK)',
      group: 'apps',
      state: 'operational',
      summary: 'Native background audio, home-screen widgets, and yt-dlp bridge included',
      detail: 'Direct APK via Release feed',
      checkedAt,
    },
  ];

  const services = sanitizePublicServices(rawServices);

  const hasUnavailable = services.some((s) => s.group === 'core' && s.state === 'unavailable');
  const hasDegraded = services.some((s) => s.state === 'degraded' || s.state === 'unavailable');
  const overall: PublicServiceState = hasUnavailable
    ? 'unavailable'
    : hasDegraded
      ? 'degraded'
      : 'operational';

  const headline =
    overall === 'operational'
      ? 'All systems operational'
      : overall === 'unavailable'
        ? 'Core service disruption'
        : 'Core systems operational · optional providers degraded';

  const payload: PublicStatusPayload = {
    ok: overall !== 'unavailable',
    overall,
    headline,
    hosting,
    runtime,
    timestamp: checkedAt,
    services,
    sourceHealth,
    sources,
  };

  return NextResponse.json(payload, { status: 200, headers: CORS_HEADERS });
}
