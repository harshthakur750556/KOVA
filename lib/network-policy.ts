import type { QualityMode } from './types';

export interface NetworkSignals {
  online?: boolean;
  saveData?: boolean;
  effectiveType?: string; // 'slow-2g' | '2g' | '3g' | '4g'
  downlinkMbps?: number;
}

export type PreferredBitrateTier = '96' | '160' | '320';

interface NavigatorWithConnection {
  onLine?: boolean;
  connection?: {
    saveData?: boolean;
    effectiveType?: string;
    downlink?: number;
  };
  mozConnection?: {
    saveData?: boolean;
    effectiveType?: string;
    downlink?: number;
  };
  webkitConnection?: {
    saveData?: boolean;
    effectiveType?: string;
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
    downlinkMbps: typeof conn?.downlink === 'number' && Number.isFinite(conn.downlink) ? conn.downlink : undefined,
  };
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
 * Chooses the optimal target streaming bitrate based on user quality preference and live network health.
 * Prevents unrestricted 320kbps streaming when Data Saver is enabled or on slow cellular connections.
 */
export function resolveTargetBitrateTier(
  qualityMode: QualityMode,
  signals: NetworkSignals = {},
): PreferredBitrateTier {
  if (qualityMode === 'data_saver' || signals.saveData) return '96';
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
 * - Never auto-download before the active stream has buffered comfortably.
 */
export function shouldAutoCachePlayingTrack(params: {
  playlistCacheEnabled: boolean;
  qualityMode: QualityMode;
  signals: NetworkSignals;
  hasBufferedEnough: boolean;
  alreadyCached: boolean;
}): boolean {
  if (!params.playlistCacheEnabled || params.alreadyCached) return false;
  if (params.signals.online === false) return false;
  if (!params.hasBufferedEnough) return false;
  if (params.qualityMode === 'data_saver') return false;
  if (isConstrainedNetwork(params.signals)) return false;
  return true;
}

/**
 * Determines whether KOVA should speculatively prefetch the upcoming queue track's metadata.
 * Skips prefetching on Data Saver or slow cellular connections to keep bandwidth usage bounded.
 */
export function shouldPrefetchUpcomingTrack(params: {
  qualityMode: QualityMode;
  signals: NetworkSignals;
}): boolean {
  if (params.signals.online === false) return false;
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
): QualityMode {
  const tier = resolveTargetBitrateTier(qualityMode, signals);
  if (tier === '96') return 'data_saver';
  if (tier === '160') return 'high_320';
  return qualityMode;
}
