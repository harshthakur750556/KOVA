export type HostingServiceId = 'ai_studio' | 'vercel' | 'cloudflare';

export type HostingHealthState = 'checking' | 'functional' | 'under_progress';

export interface HostingServiceSpec {
  id: HostingServiceId;
  name: string;
  shortLabel: string;
  url: string;
  hostname: string;
  roleLabel: string;
  providerBadge: string;
  defaultNotice: string;
}

export interface HostingServiceStatus extends HostingServiceSpec {
  state: HostingHealthState;
  isCurrentHost: boolean;
  latencyMs: number | null;
  statusNote: string;
  httpStatus?: number;
  checkedAt?: string;
}

export interface HostingSummary {
  currentHostId: HostingServiceId | 'local' | null;
  functionalServices: HostingServiceStatus[];
  underProgressServices: HostingServiceStatus[];
  checkingServices: HostingServiceStatus[];
  primaryFunctional: HostingServiceStatus;
  allFunctional: boolean;
  headline: string;
  noticeText: string;
}

function normalizeOrigin(raw: string | undefined | null, fallback: string): string {
  const cleaned = (raw || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(cleaned)) {
    return cleaned;
  }
  return fallback;
}

function extractHostname(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return url.replace(/^https?:\/\//i, '').split('/')[0]?.toLowerCase() || '';
  }
}

export function getHostingServicesCatalog(env: Record<string, string | undefined> = {}): HostingServiceSpec[] {
  const aiStudioUrl = normalizeOrigin(
    env.NEXT_PUBLIC_KOVA_AISTUDIO_URL ?? process.env.NEXT_PUBLIC_KOVA_AISTUDIO_URL,
    'https://xeno-kova.ai.studio',
  );
  const vercelUrl = normalizeOrigin(
    env.NEXT_PUBLIC_KOVA_VERCEL_URL ?? process.env.NEXT_PUBLIC_KOVA_VERCEL_URL,
    'https://xeno-kova.vercel.app',
  );
  const cloudflareUrl = normalizeOrigin(
    env.NEXT_PUBLIC_KOVA_CLOUDFLARE_URL ?? process.env.NEXT_PUBLIC_KOVA_CLOUDFLARE_URL,
    'https://xeno-kova.harshthakur750556.workers.dev',
  );

  return [
    {
      id: 'ai_studio',
      name: 'Google AI Studio',
      shortLabel: 'AI Studio',
      url: aiStudioUrl,
      hostname: extractHostname(aiStudioUrl),
      roleLabel: 'Primary Studio Host',
      providerBadge: 'Google Cloud Run',
      defaultNotice: 'Under progress — AI Studio domain routing is syncing.',
    },
    {
      id: 'vercel',
      name: 'Vercel Edge',
      shortLabel: 'Vercel',
      url: vercelUrl,
      hostname: extractHostname(vercelUrl),
      roleLabel: 'Global Edge Mirror',
      providerBadge: 'Vercel Serverless',
      defaultNotice: 'Under progress — Vercel edge mirror is currently syncing.',
    },
    {
      id: 'cloudflare',
      name: 'Cloudflare Workers',
      shortLabel: 'Cloudflare',
      url: cloudflareUrl,
      hostname: extractHostname(cloudflareUrl),
      roleLabel: 'Workers Edge Runtime',
      providerBadge: 'OpenNext Worker',
      defaultNotice: 'Under progress — Cloudflare Workers SSR & edge bundle rollout in progress.',
    },
  ];
}

export function detectHostingPlatformFromHost(
  rawHost: string | undefined | null,
): HostingServiceId | 'local' | null {
  const host = (rawHost || '').trim().toLowerCase().split(':')[0];
  if (!host) return null;
  if (host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0') {
    return 'local';
  }
  if (host.endsWith('.ai.studio') || host === 'ai.studio' || host.endsWith('.run.app')) {
    return 'ai_studio';
  }
  if (host.endsWith('.vercel.app') || host === 'vercel.app') {
    return 'vercel';
  }
  if (host.endsWith('.workers.dev') || host.endsWith('.pages.dev')) {
    return 'cloudflare';
  }
  return null;
}

export function detectServerHostingTarget(
  env: Record<string, string | undefined>,
  rawHost?: string | null,
  headers?: { get(name: string): string | null },
): HostingServiceId | 'local' {
  const explicit = (env.KOVA_HOSTING_TARGET || env.NEXT_PUBLIC_KOVA_HOSTING_TARGET || '')
    .trim()
    .toLowerCase();
  if (explicit === 'ai_studio' || explicit === 'vercel' || explicit === 'cloudflare') {
    return explicit;
  }

  if (headers?.get('cf-ray') || env.CF_PAGES === '1' || env.CLOUDFLARE === '1' || env.WORKERS_RS_VERSION) {
    return 'cloudflare';
  }

  if (headers?.get('x-vercel-id') || env.VERCEL === '1' || Boolean(env.VERCEL_URL)) {
    return 'vercel';
  }

  const fromHost = detectHostingPlatformFromHost(rawHost);
  if (fromHost) {
    return fromHost;
  }

  if (env.K_SERVICE || env.GOOGLE_CLOUD_PROJECT || env.CLOUD_RUN_JOB) {
    return 'ai_studio';
  }

  return 'ai_studio';
}

export function resolveCurrentPublicWebOrigin(windowOrigin?: string | null): string {
  const clean = (windowOrigin || '').trim().replace(/\/+$/, '');
  if (
    clean &&
    /^https?:\/\//i.test(clean) &&
    !clean.startsWith('capacitor://') &&
    !clean.startsWith('file://') &&
    !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(clean)
  ) {
    return clean;
  }
  const catalog = getHostingServicesCatalog();
  return catalog[0]?.url || 'https://xeno-kova.ai.studio';
}

export function buildInitialHostingStatuses(currentHostId: HostingServiceId | 'local' | null): HostingServiceStatus[] {
  return getHostingServicesCatalog().map((spec) => {
    const isCurrentHost = currentHostId === spec.id;
    return {
      ...spec,
      state: isCurrentHost ? 'functional' : 'checking',
      isCurrentHost,
      latencyMs: isCurrentHost ? 0 : null,
      statusNote: isCurrentHost ? 'Active host serving this session now' : 'Checking live endpoint...',
    };
  });
}

export function summarizeHostingState(
  statuses: HostingServiceStatus[],
  currentHostId: HostingServiceId | 'local' | null,
): HostingSummary {
  const functionalServices = statuses.filter((s) => s.state === 'functional');
  const underProgressServices = statuses.filter((s) => s.state === 'under_progress');
  const checkingServices = statuses.filter((s) => s.state === 'checking');

  const currentMatch =
    statuses.find((s) => s.isCurrentHost && s.state === 'functional') ||
    statuses.find((s) => s.id === currentHostId) ||
    null;

  const primaryFunctional =
    currentMatch ||
    functionalServices[0] ||
    statuses.find((s) => s.id === 'ai_studio') ||
    statuses[0];

  const allFunctional = functionalServices.length === statuses.length && statuses.length > 0;

  let headline = 'Checking hosting services...';
  if (allFunctional) {
    headline = 'All 3 hosting services are functional now';
  } else if (functionalServices.length > 0) {
    const names = functionalServices.map((s) => s.shortLabel);
    headline =
      names.length === 1
        ? `${names[0]} is functional now`
        : `${names.join(' & ')} are functional now`;
  } else if (checkingServices.length > 0) {
    headline = 'Verifying live hosting mirrors...';
  } else {
    headline = 'Local session active · Cloud mirrors under progress';
  }

  let noticeText = '';
  if (allFunctional) {
    noticeText = 'Google AI Studio, Vercel, and Cloudflare Workers are all online and ready.';
  } else if (underProgressServices.length > 0) {
    const progressNames = underProgressServices.map((s) => s.shortLabel).join(' & ');
    if (functionalServices.length > 0) {
      noticeText = `${progressNames} ${underProgressServices.length === 1 ? 'is' : 'are'} currently under progress. Use ${primaryFunctional.name} for full live playback right now.`;
    } else if (currentHostId === 'local') {
      noticeText = `Running in local studio preview. ${progressNames} ${underProgressServices.length === 1 ? 'is' : 'are'} currently under progress.`;
    } else {
      noticeText = `${progressNames} ${underProgressServices.length === 1 ? 'is' : 'are'} currently under progress while rollout finishes.`;
    }
  } else if (checkingServices.length > 0) {
    noticeText = `${primaryFunctional.name} is active. Checking status of the other hosting services...`;
  } else {
    noticeText = `${primaryFunctional.name} is functional now.`;
  }

  return {
    currentHostId,
    functionalServices,
    underProgressServices,
    checkingServices,
    primaryFunctional,
    allFunctional,
    headline,
    noticeText,
  };
}

export async function probeHostingService(
  spec: HostingServiceSpec,
  options: { isCurrentHost: boolean; currentOrigin?: string },
): Promise<HostingServiceStatus> {
  const endpoint = options.isCurrentHost && options.currentOrigin
    ? `${options.currentOrigin.replace(/\/+$/, '')}/api/health`
    : `${spec.url}/api/health`;

  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 4500) : null;
    const res = await fetch(endpoint, {
      method: 'GET',
      mode: options.isCurrentHost ? 'same-origin' : 'cors',
      cache: 'no-store',
      signal: controller?.signal,
    });
    if (timer) clearTimeout(timer);
    const elapsed = Math.max(
      1,
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt),
    );

    if (res.ok) {
      const json = (await res.json().catch(() => null)) as { ok?: boolean; runtime?: string } | null;
      if (json?.ok !== false) {
        return {
          ...spec,
          state: 'functional',
          isCurrentHost: options.isCurrentHost,
          latencyMs: elapsed,
          httpStatus: res.status,
          checkedAt: new Date().toISOString(),
          statusNote: options.isCurrentHost
            ? `Functional now · Active session (${elapsed}ms)`
            : `Functional now · Live mirror (${elapsed}ms)`,
        };
      }
    }

    return {
      ...spec,
      state: 'under_progress',
      isCurrentHost: options.isCurrentHost,
      latencyMs: elapsed,
      httpStatus: res.status,
      checkedAt: new Date().toISOString(),
      statusNote: `Under progress · Returned HTTP ${res.status}`,
    };
  } catch {
    return {
      ...spec,
      state: options.isCurrentHost ? 'functional' : 'under_progress',
      isCurrentHost: options.isCurrentHost,
      latencyMs: null,
      checkedAt: new Date().toISOString(),
      statusNote: options.isCurrentHost
        ? 'Active session running · Waiting on health check'
        : spec.defaultNotice,
    };
  }
}
