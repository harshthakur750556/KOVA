import { getAppRuntimeKind, readBrowserPlatformSignals, type AppRuntimeKind } from './platform-env';

export type FeatureCategory =
  | 'playback'
  | 'sources'
  | 'offline'
  | 'android_native'
  | 'sync_auth'
  | 'ui_themes'
  | 'community'
  | 'developer';

export type FeatureChannel = 'stable_and_beta' | 'beta_dev';

export type FeaturePlatform = 'web' | 'desktop' | 'android';

export type FeatureRuntimeStatus = 'active' | 'inactive' | 'degraded' | 'unavailable' | 'web_only' | 'beta_only';

export interface FeatureRegistryEntry {
  id: string;
  name: string;
  category: FeatureCategory;
  channel: FeatureChannel;
  platforms: FeaturePlatform[];
  description: string;
  bridgeOrApi?: string;
}

export interface EvaluatedFeatureEntry extends FeatureRegistryEntry {
  status: FeatureRuntimeStatus;
  detail: string;
}

export interface FeatureRegistryEvaluation {
  generatedAt: string;
  buildChannel: 'beta_dev' | 'stable';
  runtimeKind: AppRuntimeKind | 'server';
  packageName: string;
  totalFeatures: number;
  activeCount: number;
  betaOnlyCount: number;
  entries: EvaluatedFeatureEntry[];
}

export const FEATURE_CATEGORY_LABELS: Record<FeatureCategory, string> = {
  playback: 'Playback',
  sources: 'Audio Sources',
  offline: 'Offline & Cache',
  android_native: 'Android Native',
  sync_auth: 'Auth & Sync',
  ui_themes: 'UI & Themes',
  community: 'Community',
  developer: 'Developer Tools',
};

export const FEATURE_REGISTRY: readonly FeatureRegistryEntry[] = [
  // Playback
  {
    id: 'audio_engine_dual_deck',
    name: 'Dual-Deck Audio Engine',
    category: 'playback',
    channel: 'stable_and_beta',
    platforms: ['web', 'desktop', 'android'],
    description: 'Continuous streaming playback with cross-source failover, MediaSession integration, and corrupt-blob recovery.',
    bridgeOrApi: 'HTMLAudioElement / MediaSession',
  },
  {
    id: 'smart_queue_autoplay',
    name: 'Smart Queue & Autoplay',
    category: 'playback',
    channel: 'stable_and_beta',
    platforms: ['web', 'desktop', 'android'],
    description: 'Dynamic queue management, repeat/shuffle modes, and related-track autoplay continuation.',
  },
  {
    id: 'lyrics_engine',
    name: 'Synced Lyrics Engine',
    category: 'playback',
    channel: 'stable_and_beta',
    platforms: ['web', 'desktop', 'android'],
    description: 'Live lyric lookup with synchronized timestamp scrolling and fallback providers.',
    bridgeOrApi: '/api/lyrics',
  },
  {
    id: 'floating_widget_pip',
    name: 'Floating Mini Player Widget',
    category: 'playback',
    channel: 'stable_and_beta',
    platforms: ['web', 'desktop'],
    description: 'Compact floating controls and desktop tray background mode.',
    bridgeOrApi: 'Picture-in-Picture / Electron',
  },
  // Sources
  {
    id: 'source_jiosaavn',
    name: 'JioSaavn HD Provider',
    category: 'sources',
    channel: 'stable_and_beta',
    platforms: ['web', 'desktop', 'android'],
    description: 'Primary high-bitrate Indian & international catalog search and stream resolver (direct DES on phone IP).',
    bridgeOrApi: '/api/full-audio',
  },
  {
    id: 'source_audius',
    name: 'Audius Decentralized Audio',
    category: 'sources',
    channel: 'stable_and_beta',
    platforms: ['web', 'desktop', 'android'],
    description: 'Direct open-streaming catalog fallback with zero API key requirement.',
  },
  {
    id: 'source_archive_org',
    name: 'Archive.org Open Audio',
    category: 'sources',
    channel: 'stable_and_beta',
    platforms: ['web', 'desktop', 'android'],
    description: 'Open Internet Archive MP3 catalog with strict duration and noise-word filtering.',
    bridgeOrApi: 'https://archive.org/advancedsearch.php',
  },
  {
    id: 'source_soundcloud',
    name: 'SoundCloud Non-DRM HLS',
    category: 'sources',
    channel: 'stable_and_beta',
    platforms: ['android', 'web', 'desktop'],
    description: 'Unencrypted HLS full-track resolver via Android native MediaPlayer or Safari (skips DRM and 30s previews).',
    bridgeOrApi: '/api/full-audio',
  },
  {
    id: 'source_youtube_ytdlp',
    name: 'YouTube / Server yt-dlp Streamer',
    category: 'sources',
    channel: 'stable_and_beta',
    platforms: ['web', 'desktop', 'android'],
    description: 'Server-assisted audio extraction and streaming proxy with duration matching.',
    bridgeOrApi: '/api/ytdlp-audio',
  },
  {
    id: 'source_invidious_piped',
    name: 'Invidious & Piped Mirrors',
    category: 'sources',
    channel: 'stable_and_beta',
    platforms: ['web', 'desktop', 'android'],
    description: 'Community YouTube audio mirror pool with automatic health failover.',
  },
  {
    id: 'source_jamendo',
    name: 'Jamendo Open Music',
    category: 'sources',
    channel: 'stable_and_beta',
    platforms: ['web', 'desktop', 'android'],
    description: 'Royalty-free independent catalog source integrated into priority routing.',
  },
  {
    id: 'playlist_importer',
    name: 'Playlist Importer (Spotify / YT / M3U)',
    category: 'sources',
    channel: 'stable_and_beta',
    platforms: ['web', 'desktop', 'android'],
    description: 'Imports external playlists and resolves playable tracks into your KOVA library.',
  },
  // Offline
  {
    id: 'offline_vault_idb',
    name: 'Offline Audio Vault (IndexedDB)',
    category: 'offline',
    channel: 'stable_and_beta',
    platforms: ['web', 'desktop', 'android'],
    description: 'Persistent encrypted/local audio cache with strict HTTP 206, MIME, and Content-Length truncation guards (256 KB+ floor).',
    bridgeOrApi: 'IndexedDB',
  },
  {
    id: 'batch_offline_download',
    name: 'Batch Track & Playlist Downloader',
    category: 'offline',
    channel: 'stable_and_beta',
    platforms: ['web', 'desktop', 'android'],
    description: 'Downloads full playlists with progress tracking and verified completeness checks.',
  },
  {
    id: 'track_local_export',
    name: 'Local File Track Download',
    category: 'offline',
    channel: 'stable_and_beta',
    platforms: ['web', 'desktop', 'android'],
    description: 'Saves validated audio files directly to device storage with MIME and size validation.',
  },
  // Android Native
  {
    id: 'android_native_ytdlp',
    name: 'On-Device Android yt-dlp Engine',
    category: 'android_native',
    channel: 'stable_and_beta',
    platforms: ['android'],
    description: 'Embedded youtubedl-android resolver with progressive m4a selection and native retry downloads.',
    bridgeOrApi: 'window.KovaAndroidYtDlp',
  },
  {
    id: 'android_background_service',
    name: 'Headless Background Playback Service',
    category: 'android_native',
    channel: 'stable_and_beta',
    platforms: ['android'],
    description: 'Foreground Android MediaService with wake locks, audio focus guards, and request sequencing.',
    bridgeOrApi: 'window.KovaAndroidBackground',
  },
  {
    id: 'android_home_widgets',
    name: 'Android Home Screen Widgets (4x1 / 4x2 / 4x3+)',
    category: 'android_native',
    channel: 'stable_and_beta',
    platforms: ['android'],
    description: 'Adaptive media widgets synced with live track artwork, queue handoff, and play/pause/skip actions.',
    bridgeOrApi: 'KovaWidgetStore / DeepLink',
  },
  {
    id: 'android_native_google_auth',
    name: 'Native Google Sign-In Bridge',
    category: 'android_native',
    channel: 'stable_and_beta',
    platforms: ['android'],
    description: 'Direct Credential Manager / Play Services OAuth bridge with WebView receiver safety.',
    bridgeOrApi: 'window.KovaAndroidAuth',
  },
  {
    id: 'android_inplace_updater',
    name: 'In-Place APK Updater',
    category: 'android_native',
    channel: 'stable_and_beta',
    platforms: ['android'],
    description: 'Channel-isolated OTA checker (`android-version.json` for Stable, `android-beta-version.json` for Beta).',
    bridgeOrApi: 'window.KovaAndroidUpdater',
  },
  // Auth & Sync
  {
    id: 'firebase_auth',
    name: 'Firebase Authentication',
    category: 'sync_auth',
    channel: 'stable_and_beta',
    platforms: ['web', 'desktop', 'android'],
    description: 'Cross-device user sign-in with automatic Android/WebView native credential handoff.',
    bridgeOrApi: 'Firebase Auth',
  },
  {
    id: 'firestore_cloud_sync',
    name: 'Firestore Real-Time Sync',
    category: 'sync_auth',
    channel: 'stable_and_beta',
    platforms: ['web', 'desktop', 'android'],
    description: 'Cloud playlists, likes, listening history, and queues with forced long-polling on Android WebView.',
    bridgeOrApi: 'Cloud Firestore',
  },
  {
    id: 'rbac_roles',
    name: 'Role-Based Access Control (Member / VIP / Admin)',
    category: 'sync_auth',
    channel: 'stable_and_beta',
    platforms: ['web', 'desktop', 'android'],
    description: 'Enforces Creator Admin Console and Chosen Circle permissions cleanly across UI and Firestore rules.',
  },
  // UI & Themes
  {
    id: 'interface_skins_themes',
    name: 'Interface Skins & Light/Dark Themes',
    category: 'ui_themes',
    channel: 'stable_and_beta',
    platforms: ['web', 'desktop', 'android'],
    description: 'Dynamic visual themes, glass tokens, and responsive desktop/mobile layouts.',
  },
  {
    id: 'pwa_offline_shell',
    name: 'Installable PWA Web Shell',
    category: 'ui_themes',
    channel: 'stable_and_beta',
    platforms: ['web'],
    description: 'Progressive Web App manifest and install prompt for browser-based desktop/mobile use.',
    bridgeOrApi: 'ServiceWorker / beforeinstallprompt',
  },
  {
    id: 'desktop_electron_shell',
    name: 'Electron Desktop Shell (Windows & Linux)',
    category: 'ui_themes',
    channel: 'stable_and_beta',
    platforms: ['desktop'],
    description: 'Standalone `.exe` and `.deb` packaging with bundled server, system tray, and media keys.',
    bridgeOrApi: 'window.kovaDesktop',
  },
  // Community
  {
    id: 'chosen_ones_space',
    name: 'Chosen Circle & Online Presence',
    category: 'community',
    channel: 'stable_and_beta',
    platforms: ['web', 'desktop', 'android'],
    description: 'Shared music presence, track recommendations, and real-time member finder.',
  },
  {
    id: 'creator_admin_console',
    name: 'Creator Admin Console & Analytics',
    category: 'community',
    channel: 'stable_and_beta',
    platforms: ['web', 'desktop', 'android'],
    description: 'Admin operational dashboard at `/admin` for member management and feedback review.',
  },
  {
    id: 'dual_release_distribution',
    name: 'Dual-Channel APK Release Pipeline',
    category: 'community',
    channel: 'stable_and_beta',
    platforms: ['web', 'desktop', 'android'],
    description: 'Publishes both Stable (`com.xeno.kova`) and Developer Beta (`com.xeno.kova.beta`) APKs side-by-side.',
    bridgeOrApi: '/api/github-release',
  },
  // Developer Beta-Only Tools
  {
    id: 'dev_beta_logger',
    name: 'Persistent Log Creation & Rotation',
    category: 'developer',
    channel: 'beta_dev',
    platforms: ['web', 'desktop', 'android'],
    description: 'Captures app timeline, console errors, network transitions, and native Android service/yt-dlp events with secret redaction.',
    bridgeOrApi: 'window.KovaBetaLogger',
  },
  {
    id: 'dev_log_exporter',
    name: 'Diagnostic Report Exporter (.txt & Clipboard)',
    category: 'developer',
    channel: 'beta_dev',
    platforms: ['web', 'desktop', 'android'],
    description: 'Generates downloadable chronological bug reports with highlighted errors, native logs, and live Feature Registry snapshot.',
    bridgeOrApi: 'KovaBetaLogger.saveLogToDownloads',
  },
  {
    id: 'dev_feature_registry',
    name: 'Live Feature Registry Inspector',
    category: 'developer',
    channel: 'beta_dev',
    platforms: ['web', 'desktop', 'android'],
    description: 'Enumerates every KOVA capability, release channel, required bridge/API, and live runtime availability.',
    bridgeOrApi: 'lib/feature-registry.ts',
  },
  {
    id: 'dev_native_log_file',
    name: 'Native Android Crash & Service Log Vault',
    category: 'developer',
    channel: 'beta_dev',
    platforms: ['android'],
    description: 'Writes `kova-beta-native.log` on-device (disabled in Stable `com.xeno.kova` builds) to preserve logs across WebView restarts.',
    bridgeOrApi: 'KovaBetaLogger.java',
  },
] as const;

export function getFeatureRegistry(): readonly FeatureRegistryEntry[] {
  return FEATURE_REGISTRY;
}

export interface FeatureSourceHealthOverride {
  status: 'active' | 'degraded' | 'unavailable';
  detail?: string;
}

export interface FeatureRegistryEvalContext {
  isBetaBuild?: boolean;
  packageName?: string;
  offlineCount?: number;
  totalTracks?: number;
  cloudUserUid?: string | null;
  firestoreReachable?: boolean | null;
  sourceHealth?: Partial<
    Record<
      | 'jiosaavn'
      | 'saavn_mirror'
      | 'audius'
      | 'archive_org'
      | 'soundcloud'
      | 'invidious'
      | 'piped'
      | 'invidious_piped'
      | 'jamendo'
      | 'youtube_music',
      FeatureSourceHealthOverride
    >
  >;
}

function readWindowProp<T = unknown>(name: string): T | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    return (window as unknown as Record<string, T>)[name];
  } catch {
    return undefined;
  }
}

export function evaluateFeatureRegistry(
  context?: FeatureRegistryEvalContext,
): FeatureRegistryEvaluation {
  const isBrowser = typeof window !== 'undefined';
  const runtimeKind: AppRuntimeKind | 'server' = isBrowser
    ? getAppRuntimeKind(readBrowserPlatformSignals())
    : 'server';

  const hasAndroidYtDlp = Boolean(readWindowProp('KovaAndroidYtDlp'));
  const hasAndroidBg = Boolean(readWindowProp('KovaAndroidBackground'));
  const hasAndroidAuth = Boolean(readWindowProp('KovaAndroidAuth'));
  const hasAndroidUpdater = Boolean(readWindowProp('KovaAndroidUpdater'));
  const nativeLogger = readWindowProp<{ getNativeLogStats?: () => string }>('KovaBetaLogger');
  const hasDesktopBridge = Boolean(readWindowProp('kovaDesktop') || readWindowProp('electronAPI'));
  const hasIndexedDb = isBrowser && 'indexedDB' in window;
  const hasServiceWorker = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  const hasMediaSession = typeof navigator !== 'undefined' && 'mediaSession' in navigator;
  const isOnline =
    typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
      ? navigator.onLine
      : true;

  let nativeIsBeta = false;
  let nativePkg = '';
  if (nativeLogger?.getNativeLogStats) {
    try {
      const parsed = JSON.parse(nativeLogger.getNativeLogStats() || '{}') as {
        isBetaClone?: boolean;
        packageName?: string;
      };
      nativeIsBeta = Boolean(parsed.isBetaClone);
      nativePkg = String(parsed.packageName || '');
    } catch {
      /* ignore */
    }
  }

  const envBetaFlag =
    typeof process !== 'undefined' ? process.env?.NEXT_PUBLIC_KOVA_BETA_BUILD : undefined;
  const isBetaBuild =
    typeof context?.isBetaBuild === 'boolean'
      ? context.isBetaBuild
      : envBetaFlag === '1' || nativeIsBeta || (envBetaFlag !== '0' && runtimeKind !== 'mobile_app');

  const packageName =
    context?.packageName || nativePkg || (runtimeKind === 'mobile_app' ? 'com.xeno.kova' : 'web/desktop');

  const entries: EvaluatedFeatureEntry[] = FEATURE_REGISTRY.map((entry) => {
    let status: FeatureRuntimeStatus = 'active';
    let detail = 'Available in this runtime';

    if (entry.channel === 'beta_dev' && !isBetaBuild) {
      return {
        ...entry,
        status: 'beta_only',
        detail: 'Disabled in Stable consumer build (enabled in KOVA Beta)',
      };
    }

    switch (entry.id) {
      case 'audio_engine_dual_deck':
        status = isBrowser ? 'active' : 'inactive';
        detail = hasMediaSession ? 'Audio + MediaSession active' : isBrowser ? 'Audio element active' : 'Server context';
        break;
      case 'floating_widget_pip':
        status = runtimeKind === 'mobile_app' ? 'unavailable' : 'active';
        detail =
          runtimeKind === 'mobile_app'
            ? 'Use Android Home Screen Widgets on mobile'
            : hasDesktopBridge
              ? 'Desktop tray & floating widget ready'
              : 'Web PiP / floating mini player ready';
        break;
      case 'offline_vault_idb':
        status = hasIndexedDb ? 'active' : 'unavailable';
        detail =
          hasIndexedDb
            ? typeof context?.offlineCount === 'number'
              ? `${context.offlineCount}/${context.totalTracks ?? '?'} tracks cached`
              : 'IndexedDB ready (256 KB+ integrity floor)'
            : 'IndexedDB unavailable';
        break;
      case 'android_native_ytdlp':
        status = hasAndroidYtDlp ? 'active' : runtimeKind === 'mobile_app' ? 'unavailable' : 'web_only';
        detail = hasAndroidYtDlp ? 'Native KovaAndroidYtDlp bridge attached' : 'Android APK bridge not present';
        break;
      case 'android_background_service':
        status = hasAndroidBg ? 'active' : runtimeKind === 'mobile_app' ? 'unavailable' : 'web_only';
        detail = hasAndroidBg ? 'Native KovaAndroidBackground bridge attached' : 'Android APK bridge not present';
        break;
      case 'android_home_widgets':
        status = hasAndroidBg ? 'active' : runtimeKind === 'mobile_app' ? 'unavailable' : 'web_only';
        detail = hasAndroidBg ? 'Widget sync bridge active' : 'Android APK only';
        break;
      case 'android_native_google_auth':
        status = hasAndroidAuth ? 'active' : runtimeKind === 'mobile_app' ? 'unavailable' : 'web_only';
        detail = hasAndroidAuth ? 'Native KovaAndroidAuth bridge attached' : 'Uses web OAuth popup/redirect';
        break;
      case 'android_inplace_updater':
        status = hasAndroidUpdater ? 'active' : runtimeKind === 'mobile_app' ? 'unavailable' : 'web_only';
        detail = hasAndroidUpdater
          ? `Channel: ${isBetaBuild ? 'android-beta-version.json' : 'android-version.json'}`
          : 'Android APK only';
        break;
      case 'desktop_electron_shell':
        status = hasDesktopBridge ? 'active' : 'web_only';
        detail = hasDesktopBridge ? 'Electron desktop bridge detected' : 'Running outside Electron';
        break;
      case 'source_jiosaavn': {
        if (!isOnline) {
          status = 'inactive';
          detail = 'Offline';
          break;
        }
        const override = context?.sourceHealth?.jiosaavn || context?.sourceHealth?.saavn_mirror;
        if (override) {
          status = override.status;
          detail = override.detail || (override.status === 'active' ? 'Ready' : 'Degraded');
          break;
        }
        status = 'active';
        detail = 'Ready (direct DES on Android / Saavn multi-mirror on Web)';
        break;
      }
      case 'source_audius': {
        if (!isOnline) {
          status = 'inactive';
          detail = 'Offline';
          break;
        }
        const override = context?.sourceHealth?.audius;
        if (override) {
          status = override.status;
          detail = override.detail || (override.status === 'active' ? 'Ready' : 'Unavailable');
          break;
        }
        status = 'active';
        detail = 'Ready (verified + safe community MP3 tiers)';
        break;
      }
      case 'source_archive_org': {
        if (!isOnline) {
          status = 'inactive';
          detail = 'Offline';
          break;
        }
        const override = context?.sourceHealth?.archive_org;
        if (override) {
          status = override.status;
          detail = override.detail || (override.status === 'active' ? 'Ready' : 'Unavailable');
          break;
        }
        status = 'active';
        detail = 'Open MP3 catalog · BG play';
        break;
      }
      case 'source_soundcloud': {
        if (!isOnline) {
          status = 'inactive';
          detail = 'Offline';
          break;
        }
        const override = context?.sourceHealth?.soundcloud;
        if (override) {
          status = override.status;
          detail =
            override.detail ||
            (override.status === 'active'
              ? 'Unencrypted HLS ready (Android / Safari)'
              : 'SoundCloud HLS unavailable');
          break;
        }
        status = hasAndroidBg || hasAndroidYtDlp ? 'active' : 'degraded';
        detail =
          hasAndroidBg || hasAndroidYtDlp
            ? 'Unencrypted HLS · Android native MediaPlayer'
            : 'Unencrypted HLS · Android native or Safari required';
        break;
      }
      case 'source_youtube_ytdlp': {
        if (!isOnline) {
          status = 'inactive';
          detail = 'Offline';
          break;
        }
        const override = context?.sourceHealth?.youtube_music;
        if (override) {
          status = override.status;
          detail = override.detail || (override.status === 'active' ? 'Ready' : 'Degraded');
          break;
        }
        status = 'active';
        detail = hasAndroidYtDlp ? 'Android native yt-dlp + YouTube fallback ready' : 'Ready';
        break;
      }
      case 'source_jamendo': {
        if (!isOnline) {
          status = 'inactive';
          detail = 'Offline';
          break;
        }
        const override = context?.sourceHealth?.jamendo;
        if (override) {
          status = override.status;
          detail =
            override.detail ||
            (override.status === 'active'
              ? 'Ready'
              : override.status === 'unavailable'
                ? 'Unavailable'
                : 'Default API key suspended / requires JAMENDO_CLIENT_ID');
          break;
        }
        const jamendoConfigured =
          typeof process !== 'undefined' && Boolean(process.env?.JAMENDO_CLIENT_ID?.trim());
        status = jamendoConfigured ? 'active' : 'degraded';
        detail = jamendoConfigured
          ? 'Ready'
          : 'Default API key suspended / requires JAMENDO_CLIENT_ID';
        break;
      }
      case 'source_invidious_piped': {
        if (!isOnline) {
          status = 'inactive';
          detail = 'Offline';
          break;
        }
        const override = context?.sourceHealth?.invidious_piped;
        if (override) {
          status = override.status;
          detail =
            override.detail ||
            (override.status === 'active'
              ? 'Ready'
              : override.status === 'unavailable'
                ? 'Unavailable'
                : 'Community mirrors rate-limited');
          break;
        }
        const inv = context?.sourceHealth?.invidious;
        const pip = context?.sourceHealth?.piped;
        if (inv || pip) {
          const anyActive = inv?.status === 'active' || pip?.status === 'active';
          const bothUnavailable = inv?.status === 'unavailable' && pip?.status === 'unavailable';
          status = anyActive ? 'active' : bothUnavailable ? 'unavailable' : 'degraded';
          detail = [inv?.detail, pip?.detail].filter(Boolean).join(' · ') || 'Community mirrors rate-limited';
          break;
        }
        status = 'degraded';
        detail = 'Community mirror pools — frequently blocked or rate-limited';
        break;
      }
      case 'pwa_offline_shell':
        status = hasServiceWorker ? 'active' : 'unavailable';
        detail = hasServiceWorker ? 'ServiceWorker API supported' : 'ServiceWorker unavailable';
        break;
      case 'firestore_cloud_sync': {
        const reachability = context?.firestoreReachable;
        if (reachability === false) {
          status = 'inactive';
          detail = context?.cloudUserUid
            ? `Signed in (${context.cloudUserUid.slice(0, 8)}...) · backend unreachable (using local cache)`
            : 'Backend unreachable (Firestore connectivity check failed) — operating from local cache';
        } else {
          status = isOnline || reachability === true ? 'active' : 'inactive';
          const transportNote = runtimeKind === 'mobile_app' ? ' · WebView long-polling' : '';
          const verifiedNote = reachability === true ? ' · reachable' : '';
          detail = context?.cloudUserUid
            ? `Signed in (${context.cloudUserUid.slice(0, 8)}...)${transportNote}${verifiedNote}`
            : isOnline || reachability === true
              ? `Ready (signed out)${verifiedNote}`
              : 'Offline — queued locally';
        }
        break;
      }
      case 'dev_native_log_file':
        status = nativeLogger && nativeIsBeta ? 'active' : isBetaBuild ? 'web_only' : 'beta_only';
        detail =
          nativeLogger && nativeIsBeta
            ? 'kova-beta-native.log active on device'
            : isBetaBuild
              ? 'Native Android file logger requires KOVA Beta APK'
              : 'Disabled in Stable build';
        break;
      case 'dev_beta_logger':
      case 'dev_log_exporter':
      case 'dev_feature_registry':
        status = isBetaBuild ? 'active' : 'beta_only';
        detail = isBetaBuild ? 'Enabled in Developer Beta / Dev runtime' : 'Beta Dev only';
        break;
      default:
        status = isOnline ? 'active' : entry.category === 'sources' ? 'inactive' : 'active';
        detail = isOnline ? 'Ready' : entry.category === 'sources' ? 'Offline' : 'Ready locally';
        break;
    }

    return {
      ...entry,
      status,
      detail,
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    buildChannel: isBetaBuild ? 'beta_dev' : 'stable',
    runtimeKind,
    packageName,
    totalFeatures: entries.length,
    activeCount: entries.filter((e) => e.status === 'active').length,
    betaOnlyCount: entries.filter((e) => e.channel === 'beta_dev').length,
    entries,
  };
}

export function formatFeatureRegistryReport(evaluation: FeatureRegistryEvaluation): string {
  const lines: string[] = [
    `Channel=${evaluation.buildChannel} Runtime=${evaluation.runtimeKind} Package=${evaluation.packageName} Total=${evaluation.totalFeatures} Active=${evaluation.activeCount} BetaDevOnly=${evaluation.betaOnlyCount}`,
  ];
  for (const item of evaluation.entries) {
    const status = item.status.toUpperCase().padEnd(11, ' ');
    const cat = item.category.padEnd(14, ' ');
    const ch = item.channel === 'beta_dev' ? 'BETA-DEV' : 'ALL     ';
    lines.push(`[${status}] [${cat}] [${ch}] ${item.id} — ${item.name} | ${item.detail}`);
  }
  return lines.join('\n');
}
