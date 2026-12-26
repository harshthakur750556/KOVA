/**
 * Pure playback synchronization, stall-detection, and reconnect URL helpers
 * shared by KovaAudioEngine and transport UI controls.
 */

export interface PlayButtonSyncInput {
  isPlaying: boolean;
  isBuffering: boolean;
  currentTimeSec: number;
  lastAdvancingTimeSec: number;
}

export interface PlayButtonVisualState {
  showSpinner: boolean;
  showPauseIcon: boolean;
  ariaLabel: string;
}

/**
 * Guarantees that the center play/pause button NEVER displays a loading spinner
 * while audio is actively playing and advancing, keeping transport icons 100% synced.
 */
export function resolvePlayButtonVisualState(input: PlayButtonSyncInput): PlayButtonVisualState {
  const isActivelyAdvancing =
    input.isPlaying &&
    Number.isFinite(input.currentTimeSec) &&
    Number.isFinite(input.lastAdvancingTimeSec) &&
    input.currentTimeSec > input.lastAdvancingTimeSec + 0.04;

  const showSpinner = Boolean(input.isBuffering && !isActivelyAdvancing);
  const showPauseIcon = Boolean(input.isPlaying && !showSpinner);

  return {
    showSpinner,
    showPauseIcon,
    ariaLabel: showSpinner
      ? 'Loading audio — click to stop'
      : showPauseIcon
        ? 'Pause'
        : 'Play',
  };
}

export interface MidStreamStallInput {
  isPlaying: boolean;
  isResolving: boolean;
  paused: boolean;
  currentTimeSec: number;
  lastProgressSec: number;
  lastProgressAtMs: number;
  nowMs: number;
  stallThresholdMs?: number;
  documentHidden?: boolean;
  hasMediaError?: boolean;
}

/**
 * Detects silent mid-song stalls where HTMLAudio or YouTube stopped advancing
 * even if the browser failed to fire another `stalled`/`waiting` DOM event.
 * Never triggers destructive reconnects while backgrounded (`documentHidden`)
 * unless the underlying media element explicitly errored, because WebView/browser
 * timer throttling causes false elapsed-time jumps without actual playback failure.
 */
export function shouldTriggerMidStreamRecovery(input: MidStreamStallInput): boolean {
  const threshold = input.documentHidden && !input.hasMediaError
    ? Math.max(input.stallThresholdMs ?? 0, 25_000)
    : (input.stallThresholdMs ?? 4800);
  if (!input.isPlaying || input.isResolving || input.paused) return false;
  if (!Number.isFinite(input.currentTimeSec) || !Number.isFinite(input.lastProgressSec)) return false;
  // Require at least 0.5s of playback or an active stalled clock
  if (input.currentTimeSec > input.lastProgressSec + 0.08) return false;
  return input.nowMs - input.lastProgressAtMs >= threshold;
}

/**
 * Appends or updates a reconnect nonce parameter on a proxy audio URL so
 * mid-stream range-seek recovery opens a fresh upstream HTTP connection
 * instead of reusing a dead browser socket/cache entry.
 */
export function buildInPlaceResumeUrl(rawUrl: string, retryCount: number): string {
  if (!rawUrl || rawUrl.startsWith('blob:')) return rawUrl;
  try {
    const isAbsolute = /^https?:\/\//i.test(rawUrl);
    const base = isAbsolute ? undefined : 'http://kova.local';
    const parsed = new URL(rawUrl, base);
    parsed.searchParams.set('_retry', String(Math.max(1, retryCount)));
    return isAbsolute ? parsed.toString() : `${parsed.pathname}${parsed.search}`;
  } catch {
    const sep = rawUrl.includes('?') ? '&' : '?';
    return `${rawUrl}${sep}_retry=${Math.max(1, retryCount)}`;
  }
}
