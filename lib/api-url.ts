const RAW_ORIGIN = (process.env.NEXT_PUBLIC_KOVA_API_ORIGIN || '').trim();
const DEFAULT_PACKAGED_APP_ORIGIN = 'https://xeno-kova.vercel.app';

export function normalizeApiOrigin(raw: string | undefined | null): string {
  const cleaned = (raw || '').trim().replace(/\/+$/, '');
  if (!cleaned) return '';
  if (/^https?:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(cleaned)) {
    return cleaned;
  }
  return '';
}

function isPackagedAppRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const proto = window.location?.protocol || '';
  if (proto === 'capacitor:' || proto === 'ionic:' || proto === 'file:' || proto === 'app:') {
    return true;
  }
  const w = window as typeof window & {
    Capacitor?: { isNativePlatform?: () => boolean };
    KovaAndroidAuth?: unknown;
    KovaAndroidMedia?: unknown;
    KovaAndroidUpdates?: unknown;
  };
  if (w.Capacitor?.isNativePlatform?.()) return true;
  if (w.KovaAndroidAuth || w.KovaAndroidMedia || w.KovaAndroidUpdates) return true;
  return false;
}

export function getApiOrigin(): string {
  const configured = normalizeApiOrigin(RAW_ORIGIN);
  if (configured) return configured;
  if (isPackagedAppRuntime()) {
    return DEFAULT_PACKAGED_APP_ORIGIN;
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
