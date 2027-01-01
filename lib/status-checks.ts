import type {
  EvaluatedFeatureEntry,
  FeatureCategory,
  FeatureRegistryEvaluation,
  FeatureRuntimeStatus,
  FeatureSourceHealthOverride,
} from './feature-registry';

export type PublicServiceState = 'operational' | 'degraded' | 'unavailable' | 'offline';

export interface BackendSourcePoolStatus {
  jamendoConfigured: boolean;
  saavnMirrors: number;
  audiusReady: boolean;
  archiveOrgReady: boolean;
  soundcloudReady: boolean;
  invidiousMirrors: number;
  pipedMirrors: number;
}

export interface PublicStatusServiceItem {
  id: string;
  name: string;
  group: 'core' | 'hosting' | 'streaming' | 'apis' | 'apps';
  state: PublicServiceState;
  summary: string;
  detail?: string;
  latencyMs?: number | null;
  checkedAt?: string;
}

export interface PublicStatusPayload {
  ok: boolean;
  overall: PublicServiceState;
  headline: string;
  hosting: string;
  runtime: string;
  timestamp: string;
  services: PublicStatusServiceItem[];
  sourceHealth: Record<string, FeatureSourceHealthOverride>;
  sources: BackendSourcePoolStatus;
}

export interface PublicStatusCounts {
  total: number;
  operational: number;
  degraded: number;
  unavailable: number;
  offline: number;
}

export interface PublicStatusSummary {
  overall: PublicServiceState;
  headline: string;
  subline: string;
  counts: PublicStatusCounts;
}

export const PUBLIC_EXCLUDED_CATEGORIES = new Set<FeatureCategory>(['developer']);
export const PUBLIC_EXCLUDED_FEATURE_IDS = new Set<string>(['creator_admin_console']);

const ADMIN_LEAK_RX = /(^|[^a-z])(admin|creator_admin|creator console)([^a-z]|$)|\/admin/i;

/**
 * Strictly ensures no admin console, developer-internal, or restricted route
 * ever appears on the public Status page or public Features Gallery.
 */
export function isPublicFeature(entry: {
  id: string;
  name: string;
  category: FeatureCategory;
  description?: string;
  bridgeOrApi?: string;
}): boolean {
  if (PUBLIC_EXCLUDED_CATEGORIES.has(entry.category)) return false;
  if (PUBLIC_EXCLUDED_FEATURE_IDS.has(entry.id)) return false;
  if (ADMIN_LEAK_RX.test(entry.id)) return false;
  if (ADMIN_LEAK_RX.test(entry.name)) return false;
  if (entry.bridgeOrApi && ADMIN_LEAK_RX.test(entry.bridgeOrApi)) return false;
  return true;
}

export function getPublicStatusFeatures(
  evaluation: FeatureRegistryEvaluation,
): EvaluatedFeatureEntry[] {
  return evaluation.entries.filter((entry) => isPublicFeature(entry));
}

export const PUBLIC_STATUS_CATEGORIES: readonly FeatureCategory[] = [
  'playback',
  'sources',
  'offline',
  'android_native',
  'sync_auth',
  'ui_themes',
  'community',
];

export function mapSourcePoolToHealthOverrides(
  sources: BackendSourcePoolStatus,
): Record<string, FeatureSourceHealthOverride> {
  return {
    jiosaavn: {
      status: sources.saavnMirrors > 0 ? 'active' : 'unavailable',
      detail:
        sources.saavnMirrors > 0
          ? `${sources.saavnMirrors} Saavn mirror${sources.saavnMirrors === 1 ? '' : 's'} configured`
          : 'No Saavn mirrors available',
    },
    audius: {
      status: sources.audiusReady ? 'active' : 'degraded',
      detail: sources.audiusReady
        ? 'Discovery nodes reachable'
        : 'Upstream cooling down — automatic failover active',
    },
    archive_org: {
      status: sources.archiveOrgReady ? 'active' : 'degraded',
      detail: sources.archiveOrgReady
        ? 'Open MP3 catalog reachable'
        : 'Temporarily cooling down',
    },
    soundcloud: {
      status: sources.soundcloudReady ? 'active' : 'degraded',
      detail: sources.soundcloudReady
        ? 'Stream gateway reachable (HLS playback)'
        : 'Gateway cooling down',
    },
    jamendo: {
      status: sources.jamendoConfigured ? 'active' : 'degraded',
      detail: sources.jamendoConfigured
        ? 'Custom API credentials configured'
        : 'Optional — requires JAMENDO_CLIENT_ID',
    },
    invidious: {
      status: sources.invidiousMirrors > 0 ? 'active' : 'degraded',
      detail:
        sources.invidiousMirrors > 0
          ? `${sources.invidiousMirrors} mirror${sources.invidiousMirrors === 1 ? '' : 's'} ready`
          : 'All community mirrors cooling down',
    },
    piped: {
      status: sources.pipedMirrors > 0 ? 'active' : 'degraded',
      detail:
        sources.pipedMirrors > 0
          ? `${sources.pipedMirrors} mirror${sources.pipedMirrors === 1 ? '' : 's'} ready`
          : 'All community mirrors cooling down',
    },
  };
}

export function featureStatusToServiceState(
  status: FeatureRuntimeStatus,
  isOnline: boolean,
): PublicServiceState {
  if (!isOnline && (status === 'inactive' || status === 'unavailable')) {
    return 'offline';
  }
  switch (status) {
    case 'active':
    case 'web_only':
    case 'beta_only':
      return 'operational';
    case 'degraded':
      return 'degraded';
    case 'inactive':
      return isOnline ? 'degraded' : 'offline';
    case 'unavailable':
      return 'unavailable';
  }
}

export function sanitizePublicServices(
  services: PublicStatusServiceItem[],
): PublicStatusServiceItem[] {
  return services.filter(
    (s) =>
      !ADMIN_LEAK_RX.test(s.id) &&
      !ADMIN_LEAK_RX.test(s.name) &&
      !ADMIN_LEAK_RX.test(s.summary) &&
      !(s.detail && ADMIN_LEAK_RX.test(s.detail)),
  );
}

export function computeOverallStatus(params: {
  services: PublicStatusServiceItem[];
  features: EvaluatedFeatureEntry[];
  isOnline: boolean;
}): PublicStatusSummary {
  const { services, features, isOnline } = params;
  const counts: PublicStatusCounts = {
    total: 0,
    operational: 0,
    degraded: 0,
    unavailable: 0,
    offline: 0,
  };

  for (const svc of services) {
    counts.total += 1;
    counts[svc.state] += 1;
  }
  for (const feat of features) {
    // Platform-specific unavailable items (e.g. Android native widgets when viewed in Web browser)
    // should not trigger a global outage headline on Web.
    if (feat.status === 'unavailable' && isOnline) {
      continue;
    }
    const mapped = featureStatusToServiceState(feat.status, isOnline);
    counts.total += 1;
    counts[mapped] += 1;
  }

  if (!isOnline) {
    return {
      overall: 'offline',
      headline: 'You are currently offline',
      subline: 'Cached tracks, playlists, and offline vault playback remain available locally.',
      counts,
    };
  }

  const coreOutage = services.some(
    (s) => (s.group === 'core' || s.group === 'apis') && s.state === 'unavailable',
  );
  if (coreOutage) {
    return {
      overall: 'unavailable',
      headline: 'Major service disruption detected',
      subline: 'One or more core web or API endpoints are currently unreachable.',
      counts,
    };
  }

  if (counts.degraded > 0 || counts.unavailable > 0) {
    return {
      overall: 'degraded',
      headline: 'All core systems operational · minor degradations',
      subline: `${counts.operational} checks operational, ${counts.degraded} degraded (automatic failover active).`,
      counts,
    };
  }

  return {
    overall: 'operational',
    headline: 'All systems operational',
    subline: `Website, streaming APIs, and ${features.length} public capabilities are healthy.`,
    counts,
  };
}

export function formatRuntimeLabel(runtime: string): string {
  switch (runtime) {
    case 'cloudflare-workers':
      return 'Cloudflare Workers';
    case 'vercel-edge':
      return 'Vercel Edge';
    case 'local-dev':
      return 'Local Development';
    case 'google-ai-studio':
      return 'Google AI Studio';
    case 'mobile_app':
      return 'Android App';
    case 'desktop_app':
      return 'Desktop App';
    case 'pwa':
      return 'Installed Web App (PWA)';
    default:
      return 'Web Browser';
  }
}

export function getPublicStateLabel(state: PublicServiceState): string {
  switch (state) {
    case 'operational':
      return 'Operational';
    case 'degraded':
      return 'Degraded';
    case 'unavailable':
      return 'Unavailable';
    case 'offline':
      return 'Offline';
  }
}
