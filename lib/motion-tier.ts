export type MotionTier = 'smooth' | 'lite';

let cachedLowPower: boolean | null = null;
let cachedSignalColor = '#9b7bff';
let cachedIsDark = true;
let cachedRgb: [number, number, number] = [155, 123, 255];
let themeObserverInstalled = false;
let motionMqInstalled = false;
let cachedReducedMotion = false;
const themeListeners = new Set<() => void>();

export function parseCssColorToRgb(color: string): [number, number, number] {
  const trimmed = (color || '').trim();
  if (trimmed.startsWith('#')) {
    const hex = trimmed.slice(1);
    if (hex.length === 3) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) return [r, g, b];
    }
    if (hex.length >= 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) return [r, g, b];
    }
  }
  const rgbMatch = trimmed.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (rgbMatch) {
    return [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])];
  }
  return [155, 123, 255];
}

/**
 * Delta-time normalized exponential smoothing factor.
 * Keeps animation attack/decay speed identical across 30Hz, 60Hz, and 120Hz displays.
 */
export function computeSmoothFactor(ratePer60Hz: number, dtSec: number): number {
  const clampedRate = Math.max(0, Math.min(0.999, ratePer60Hz));
  const clampedDt = Math.max(0.001, Math.min(0.12, dtSec));
  return 1 - Math.pow(1 - clampedRate, clampedDt * 60);
}

/**
 * Detects devices that benefit from lighter cadence (~30fps) while keeping normal hardware at 60fps.
 */
export function isLowPowerDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  if (!motionMqInstalled && window.matchMedia) {
    motionMqInstalled = true;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    cachedReducedMotion = mq.matches;
    mq.addEventListener?.('change', (ev) => {
      cachedReducedMotion = ev.matches;
    });
  }
  if (cachedLowPower === null) {
    const cores = typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : 8;
    const mem =
      typeof (navigator as Navigator & { deviceMemory?: number }).deviceMemory === 'number'
        ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory!
        : 8;
    cachedLowPower = cores <= 4 || mem <= 4;
  }
  return cachedReducedMotion || cachedLowPower;
}

export function getInitialMotionTier(): MotionTier {
  return isLowPowerDevice() ? 'lite' : 'smooth';
}

/**
 * Lightweight frame-time watchdog: runs natively at 60fps by default and only steps down
 * if sustained frames stay slower than `slowThresholdMs` (prevents stutter on older PCs).
 */
export function createFrameStepDownGuard(options?: {
  slowThresholdMs?: number;
  consecutiveLimit?: number;
  initialLite?: boolean;
}) {
  const slowThresholdMs = options?.slowThresholdMs ?? 30;
  const consecutiveLimit = options?.consecutiveLimit ?? 14;
  let slowCount = 0;
  let fastCount = 0;
  let lite = Boolean(options?.initialLite);

  return {
    isLite(): boolean {
      return lite;
    },
    recordFrameDuration(durationMs: number): boolean {
      if (!Number.isFinite(durationMs) || durationMs <= 0 || durationMs > 250) {
        return lite;
      }
      if (durationMs > slowThresholdMs) {
        slowCount += 1;
        fastCount = 0;
        if (slowCount >= consecutiveLimit) {
          lite = true;
        }
      } else if (durationMs < slowThresholdMs * 0.65) {
        fastCount += 1;
        slowCount = Math.max(0, slowCount - 1);
        if (!options?.initialLite && lite && fastCount >= 60) {
          lite = false;
        }
      }
      return lite;
    },
  };
}

function readThemeFromDom(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const root = document.documentElement;
  const nextDark = root.classList.contains('dark');
  const nextSig =
    window.getComputedStyle(root).getPropertyValue('--kova-signal').trim() ||
    (nextDark ? '#ff6b35' : '#e5531a');
  const changed = nextDark !== cachedIsDark || nextSig !== cachedSignalColor;
  cachedIsDark = nextDark;
  cachedSignalColor = nextSig;
  cachedRgb = parseCssColorToRgb(nextSig);
  if (changed) {
    for (const listener of themeListeners) {
      try {
        listener();
      } catch {
        /* ignore subscriber error */
      }
    }
  }
}

function ensureThemeObserver(): void {
  if (themeObserverInstalled || typeof document === 'undefined' || typeof MutationObserver === 'undefined') {
    return;
  }
  themeObserverInstalled = true;
  readThemeFromDom();
  const observer = new MutationObserver(() => {
    readThemeFromDom();
  });
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'data-skin', 'data-mood', 'data-season', 'style'],
  });
}

export function getCachedSignalTheme(): {
  signal: string;
  rgb: [number, number, number];
  isDark: boolean;
} {
  ensureThemeObserver();
  return {
    signal: cachedSignalColor,
    rgb: cachedRgb,
    isDark: cachedIsDark,
  };
}

export function subscribeThemeChange(listener: () => void): () => void {
  ensureThemeObserver();
  themeListeners.add(listener);
  return () => {
    themeListeners.delete(listener);
  };
}
