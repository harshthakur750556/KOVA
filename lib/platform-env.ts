export type AppRuntimeKind = 'web' | 'desktop_app' | 'mobile_app' | 'pwa';

export interface PlatformEnvSignals {
  viewportWidth?: number;
  userAgent?: string;
  isStandalonePwa?: boolean;
  isCapacitorNative?: boolean;
  isElectronApp?: boolean;
  appTarget?: 'android' | 'desktop' | 'web';
}

const MOBILE_UA_RX = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i;
const ELECTRON_UA_RX = /Electron/i;
const DEFAULT_PUBLIC_WEB_ORIGIN = 'https://kova.harshthakur750556.workers.dev';

export function isInstalledAppEnvironment(signals: PlatformEnvSignals): boolean {
  const ua = signals.userAgent || '';
  return Boolean(
    signals.isStandalonePwa ||
      signals.isCapacitorNative ||
      signals.isElectronApp ||
      signals.appTarget === 'android' ||
      signals.appTarget === 'desktop' ||
      ELECTRON_UA_RX.test(ua),
  );
}

export function getAppRuntimeKind(signals: PlatformEnvSignals): AppRuntimeKind {
  const ua = signals.userAgent || '';
  if (signals.isElectronApp || signals.appTarget === 'desktop' || ELECTRON_UA_RX.test(ua)) {
    return 'desktop_app';
  }
  if (signals.isCapacitorNative || signals.appTarget === 'android') {
    return 'mobile_app';
  }
  if (signals.isStandalonePwa) {
    return 'pwa';
  }
  return 'web';
}

export function isMobileEnvironment(signals: PlatformEnvSignals): boolean {
  if (signals.isCapacitorNative || signals.appTarget === 'android') return true;
  const ua = signals.userAgent || '';
  const narrow = typeof signals.viewportWidth === 'number' && signals.viewportWidth > 0 && signals.viewportWidth < 1024;
  return narrow || MOBILE_UA_RX.test(ua);
}

export function shouldHideAppsSectionInSettings(signals: PlatformEnvSignals): boolean {
  return isInstalledAppEnvironment(signals);
}

export function shouldShowCloudSessionCard(signals: PlatformEnvSignals): boolean {
  return !isInstalledAppEnvironment(signals);
}

export function resolvePublicShareOrigin(
  signals: PlatformEnvSignals,
  windowOrigin?: string,
  configuredApiOrigin?: string,
): string {
  const fallback = (configuredApiOrigin || '').trim().replace(/\/+$/, '') || DEFAULT_PUBLIC_WEB_ORIGIN;
  if (isInstalledAppEnvironment(signals)) {
    return fallback;
  }
  const cleanOrigin = (windowOrigin || '').trim().replace(/\/+$/, '');
  if (!cleanOrigin || cleanOrigin.startsWith('capacitor://') || cleanOrigin.startsWith('file://')) {
    return fallback;
  }
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleanOrigin) && signals.appTarget && signals.appTarget !== 'web') {
    return fallback;
  }
  return cleanOrigin;
}

export function readBrowserPlatformSignals(): PlatformEnvSignals {
  const buildTargetRaw = (process.env.NEXT_PUBLIC_KOVA_APP_TARGET || '').trim().toLowerCase();
  const appTarget =
    buildTargetRaw === 'android' || buildTargetRaw === 'desktop'
      ? (buildTargetRaw as 'android' | 'desktop')
      : undefined;

  if (typeof window === 'undefined') {
    return appTarget ? { appTarget } : {};
  }

  const win = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
    KovaAndroidAuth?: unknown;
    electronAPI?: unknown;
    kovaDesktop?: { runtime?: string };
    process?: { versions?: { electron?: string } };
  };
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const isStandalonePwa =
    Boolean(window.matchMedia?.('(display-mode: standalone)')?.matches) ||
    Boolean(window.matchMedia?.('(display-mode: window-controls-overlay)')?.matches) ||
    Boolean(nav.standalone);
  const isCapacitorNative =
    Boolean(win.KovaAndroidAuth) ||
    (typeof win.Capacitor?.isNativePlatform === 'function'
      ? Boolean(win.Capacitor.isNativePlatform())
      : false);
  const isElectronApp = Boolean(
    win.electronAPI ||
      win.kovaDesktop?.runtime === 'electron' ||
      win.kovaDesktop ||
      win.process?.versions?.electron,
  );

  return {
    viewportWidth: window.innerWidth,
    userAgent: nav.userAgent || '',
    isStandalonePwa,
    isCapacitorNative,
    isElectronApp,
    appTarget: isElectronApp ? 'desktop' : isCapacitorNative ? 'android' : appTarget,
  };
}
