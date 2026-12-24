import type { QualityMode } from './types';

export interface NetworkSignals {
  online?: boolean;
  saveData?: boolean;
  effectiveType?: string; // 'slow-2g' | '2g' | '3g' | '4g'
  connectionType?: string; // 'wifi' | 'ethernet' | 'cellular' | 'bluetooth' | 'none' | 'unknown'
  downlinkMbps?: number;
}

export type PreferredBitrateTier = '96' | '160' | '320';

interface NavigatorWithConnection {
  onLine?: boolean;
  connection?: {
    saveData?: boolean;
    effectiveType?: string;
    type?: string;
    downlink?: number;
  };
  mozConnection?: {
    saveData?: boolean;
    effectiveType?: string;
    type?: string;
    downlink?: number;
  };
  webkitConnection?: {
    saveData?: boolean;
    effectiveType?: string;
    type?: string;
    downlink?: number;
  };
}

/**
 * Reads safe browser Network Information API hints without throwing in SSR or older WebViews.
 */
export function readNetworkSignals(): NetworkSignals {
  if (typeof navigator === 'undefined') {
    return { online: true, saveData: false };
  }
  const nav = navigator as unknown as NavigatorWithConnection;
  const conn = nav.connection || nav.mozConnection || nav.webkitConnection;
  return {
    online: nav.onLine !== false,
    saveData: Boolean(conn?.saveData),
    effectiveType: typeof conn?.effectiveType === 'string' ? conn.effectiveType.toLowerCase() : undefined,
    connectionType: typeof conn?.type === 'string' ? conn.type.toLowerCase() : undefined,
    downlinkMbps: typeof conn?.downlink === 'number' && Number.isFinite(conn.downlink) ? conn.downlink : undefined,
  };
}

/**
 * True when the link is explicitly cellular/metered or Save-Data is active.
 */
export function isMeteredOrCellular(signals: NetworkSignals): boolean {
  if (signals.saveData) return true;
  if (signals.connectionType === 'cellular') return true;
  return false;
}

/**
 * True when the user is on a metered / Data Saver / slow cellular link where aggressive
 * prefetching or parallel full-song downloads would cause buffering and waste bandwidth.
 */
export function isConstrainedNetwork(signals: NetworkSignals): boolean {
  if (signals.saveData) return true;
  if (signals.effectiveType === 'slow-2g' || signals.effectiveType === '2g' || signals.effectiveType === '3g') {
    return true;
  }
  if (typeof signals.downlinkMbps === 'number' && signals.downlinkMbps > 0 && signals.downlinkMbps < 1.8) {
    return true;
  }
  return false;
}

/**
 * Exponential retry backoff with jitter: min(30, 2^attempt) + U(0, 1) seconds (returned in ms).
 * Used for 503/429 overload responses from `/api/full-audio` during batch downloads.
 */
export function computeRetryBackoffMs(attempt: number, randomUnit = Math.random()): number {
  const safeAttempt = Math.max(0, Math.floor(attempt));
  const clampedRand = Math.max(0, Math.min(1, Number.isFinite(randomUnit) ? randomUnit : 0));
  const seconds = Math.min(30, Math.pow(2, safeAttempt)) + clampedRand;
  return Math.round(seconds * 1000);
}

/**
 * Chooses the optimal target streaming bitrate based on user quality preference, Battery/Data Saver,
 * and live network health.
 */
export function resolveTargetBitrateTier(
  qualityMode: QualityMode,
  signals: NetworkSignals = {},
  options?: { batteryDataSaver?: boolean },
): PreferredBitrateTier {
  if (qualityMode === 'data_saver' || signals.saveData) return '96';
  if (options?.batteryDataSaver) {
    if (isMeteredOrCellular(signals) || isConstrainedNetwork(signals)) return '96';
    return '160';
  }
  if (signals.effectiveType === 'slow-2g' || signals.effectiveType === '2g') return '96';
  if (signals.effectiveType === '3g') return '160';
  if (typeof signals.downlinkMbps === 'number' && signals.downlinkMbps > 0 && signals.downlinkMbps < 1.5) {
    return '96';
  }
  if (typeof signals.downlinkMbps === 'number' && signals.downlinkMbps > 0 && signals.downlinkMbps < 3.5) {
    return '160';
  }
  if (qualityMode === 'high_320') return '160';
  return '320';
}

/**
 * Determines whether the app should automatically download the currently playing song into
 * the IndexedDB offline vault in the background.
 * - Never auto-download while offline or on Data Saver / slow 2G/3G connections.
 * - When `wifiOnlyAutoCache` or `batteryDataSaver` is enabled, skip cellular/metered links.
 * - Never auto-download before the active stream has buffered comfortably.
 */
export function shouldAutoCachePlayingTrack(params: {
  playlistCacheEnabled: boolean;
  qualityMode: QualityMode;
  signals: NetworkSignals;
  hasBufferedEnough: boolean;
  alreadyCached: boolean;
  batteryDataSaver?: boolean;
  wifiOnlyAutoCache?: boolean;
}): boolean {
  if (!params.playlistCacheEnabled || params.alreadyCached) return false;
  if (params.signals.online === false) return false;
  if (!params.hasBufferedEnough) return false;
  if (params.qualityMode === 'data_saver') return false;
  if (isConstrainedNetwork(params.signals)) return false;
  if ((params.batteryDataSaver || params.wifiOnlyAutoCache) && isMeteredOrCellular(params.signals)) {
    return false;
  }
  return true;
}

/**
 * Determines whether KOVA should speculatively prefetch the upcoming queue track's metadata.
 * Skips prefetching on Data Saver, Battery & Data Saver, or slow cellular connections.
 */
export function shouldPrefetchUpcomingTrack(params: {
  qualityMode: QualityMode;
  signals: NetworkSignals;
  batteryDataSaver?: boolean;
}): boolean {
  if (params.signals.online === false) return false;
  if (params.batteryDataSaver) return false;
  if (params.qualityMode === 'data_saver') return false;
  if (isConstrainedNetwork(params.signals)) return false;
  return true;
}

/**
 * Maps a raw QualityMode + live network hints into an effective quality token sent to `/api/full-audio`.
 */
export function resolveEffectiveApiQuality(
  qualityMode: QualityMode,
  signals: NetworkSignals = {},
  options?: { batteryDataSaver?: boolean },
): QualityMode {
  const tier = resolveTargetBitrateTier(qualityMode, signals, options);
  if (tier === '96') return 'data_saver';
  if (tier === '160') return 'high_320';
  return qualityMode;
}
