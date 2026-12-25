import { DEFAULT_AVAILABLE_HOST_ORIGIN, getCachedAvailableAuthOrigin } from './hosting';

const RAW_ORIGIN = (process.env.NEXT_PUBLIC_KOVA_API_ORIGIN || '').trim();
const DEFAULT_PACKAGED_APP_ORIGIN = DEFAULT_AVAILABLE_HOST_ORIGIN;

export function normalizeApiOrigin(raw: string | undefined | null): string {
  const cleaned = (raw || '').trim().replace(/\/+$/, '');
  if (!cleaned) return '';
  if (/^https?:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(cleaned)) {
    return cleaned;
  }
  return '';
}

export function isEmbeddedLocalServerRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const proto = window.location?.protocol || '';
  const host = (window.location?.hostname || '').toLowerCase();
  const isLocalHttp = (proto === 'http:' || proto === 'https:') && (host === 'localhost' || host === '127.0.0.1');
  if (!isLocalHttp) return false;
  const w = window as typeof window & { kovaDesktop?: unknown };
  return Boolean(w.kovaDesktop) || /\b(Electron|KOVA)\b/i.test(typeof navigator !== 'undefined' ? navigator.userAgent || '' : '');
}

export function isPackagedAppRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  if (isEmbeddedLocalServerRuntime()) return false;
  const proto = window.location?.protocol || '';
  if (proto === 'capacitor:' || proto === 'ionic:' || proto === 'file:' || proto === 'app:') {
    return true;
  }
  const w = window as typeof window & {
    Capacitor?: { isNativePlatform?: () => boolean };
    KovaAndroidAuth?: unknown;
    KovaAndroidBackground?: unknown;
    KovaAndroidUpdater?: unknown;
  };
  if (w.Capacitor?.isNativePlatform?.()) return true;
  if (w.KovaAndroidAuth || w.KovaAndroidBackground || w.KovaAndroidUpdater) return true;
  return false;
}

export function getApiOrigin(): string {
  // Embedded desktop Next.js standalone server already runs locally on 127.0.0.1/localhost — stay 100% web-independent!
  if (isEmbeddedLocalServerRuntime()) {
    return '';
  }
  const configured = normalizeApiOrigin(RAW_ORIGIN);
  if (configured) return configured;
  if (isPackagedAppRuntime()) {
    return getCachedAvailableAuthOrigin() || DEFAULT_PACKAGED_APP_ORIGIN;
  }
  return '';
}

export function resolveApiUrl(inputPath: string, overrideOrigin?: string): string {
  if (!inputPath) return inputPath;
  if (/^https?:\/\//i.test(inputPath) || inputPath.startsWith('blob:') || inputPath.startsWith('data:')) {
    return inputPath;
  }
  const origin = overrideOrigin !== undefined ? normalizeApiOrigin(overrideOrigin) : getApiOrigin();
  if (!origin) return inputPath;
  if (inputPath.startsWith('/api/') || inputPath === '/api') {
    return `${origin}${inputPath}`;
  }
  return inputPath;
}
