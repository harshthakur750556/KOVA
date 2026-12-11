export interface PlatformEnvSignals {
  viewportWidth?: number;
  userAgent?: string;
  isStandalonePwa?: boolean;
  isCapacitorNative?: boolean;
  isElectronApp?: boolean;
}

const MOBILE_UA_RX = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i;
const ELECTRON_UA_RX = /Electron/i;

/**
 * Pure detector determining whether KOVA is running on a mobile screen/device
 * or inside a native / installed app shell on any platform (Android APK, iOS,
 * Windows EXE / Linux DEB via Electron, or installed PWA).
 */
export function isInstalledAppEnvironment(signals: PlatformEnvSignals): boolean {
  const ua = signals.userAgent || '';
  return Boolean(
    signals.isStandalonePwa ||
      signals.isCapacitorNative ||
      signals.isElectronApp ||
      ELECTRON_UA_RX.test(ua),
  );
}

export function isMobileEnvironment(signals: PlatformEnvSignals): boolean {
  const ua = signals.userAgent || '';
  const narrow = typeof signals.viewportWidth === 'number' && signals.viewportWidth > 0 && signals.viewportWidth < 1024;
  return narrow || MOBILE_UA_RX.test(ua);
}

/**
 * Only hide the "Apps & Downloads" section when already running inside an
 * installed native or standalone app shell (Electron, Capacitor, or PWA).
 * All web browsers (desktop and mobile web) always keep Apps & Downloads visible.
 */
export function shouldHideAppsSectionInSettings(signals: PlatformEnvSignals): boolean {
  return isInstalledAppEnvironment(signals);
}

export function readBrowserPlatformSignals(): PlatformEnvSignals {
  if (typeof window === 'undefined') {
    return {};
  }
  const win = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
    electronAPI?: unknown;
    kovaDesktop?: unknown;
    process?: { versions?: { electron?: string } };
  };
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const isStandalonePwa =
    Boolean(window.matchMedia?.('(display-mode: standalone)')?.matches) ||
    Boolean(window.matchMedia?.('(display-mode: window-controls-overlay)')?.matches) ||
    Boolean(nav.standalone);
  const isCapacitorNative =
    typeof win.Capacitor?.isNativePlatform === 'function'
      ? Boolean(win.Capacitor.isNativePlatform())
      : Boolean(win.Capacitor);
  const isElectronApp = Boolean(
    win.electronAPI || win.kovaDesktop || win.process?.versions?.electron,
  );

  return {
    viewportWidth: window.innerWidth,
    userAgent: nav.userAgent || '',
    isStandalonePwa,
    isCapacitorNative,
    isElectronApp,
  };
}
