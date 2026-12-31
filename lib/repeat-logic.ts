export type RepeatMode = 'off' | 'all' | 'one';
export type RepeatCount = 1 | 3 | 5 | 10 | 15 | 'infinite';

export const REPEAT_COUNT_STEPS: readonly RepeatCount[] = [1, 3, 5, 10, 15, 'infinite'] as const;
export const REPEAT_STORAGE_KEY = 'kova_repeat_state_v1';

export interface RepeatPreference {
  mode: RepeatMode;
  count: RepeatCount;
}

export function repeatModeToOrdinal(mode: RepeatMode): number {
  if (mode === 'all') return 1;
  if (mode === 'one') return 2;
  return 0;
}

export function ordinalToRepeatMode(ord: number): RepeatMode {
  if (ord === 1) return 'all';
  if (ord === 2) return 'one';
  return 'off';
}

export function repeatCountToNative(count: RepeatCount): number {
  return count === 'infinite' ? -1 : count;
}

export function nativeToRepeatCount(raw: number | string | null | undefined): RepeatCount {
  if (raw === 'infinite' || raw === -1 || raw === '-1') return 'infinite';
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (n === 1 || n === 3 || n === 5 || n === 10 || n === 15) return n;
  return 'infinite';
}

export function repeatCountToSliderIndex(count: RepeatCount): number {
  const idx = REPEAT_COUNT_STEPS.indexOf(count);
  return idx >= 0 ? idx : REPEAT_COUNT_STEPS.length - 1;
}

export function sliderIndexToRepeatCount(index: number): RepeatCount {
  const clamped = Math.max(0, Math.min(REPEAT_COUNT_STEPS.length - 1, Math.round(index)));
  return REPEAT_COUNT_STEPS[clamped];
}

export function formatRepeatCountLabel(count: RepeatCount): string {
  return count === 'infinite' ? '∞' : `${count}x`;
}

export function formatRepeatBadge(mode: RepeatMode, count: RepeatCount): string | null {
  if (mode === 'off') return count !== 'infinite' && count > 1 ? `${count}×` : null;
  if (mode === 'one') return count === 'infinite' ? '∞' : `${count}×`;
  return count === 'infinite' ? '1×' : `${count}×`;
}

/**
 * Ensures infinite repeat only applies to single-track ('one') mode.
 * Finite counts (1x, 3x, 5x, 10x, 15x) remain valid for all modes.
 */
export function coerceRepeatForMode(
  mode: RepeatMode,
  count: RepeatCount,
  fallbackFinite: Exclude<RepeatCount, 'infinite'> = 1,
): { mode: RepeatMode; count: RepeatCount } {
  if (count === 'infinite' && mode !== 'one') {
    return { mode, count: fallbackFinite };
  }
  return { mode, count };
}

/**
 * Exact completion transition formula:
 * - n == 0 -> null
 * - ONE    -> i
 * - ALL    -> (i + 1) % n
 * - OFF    -> i + 1 if i + 1 < n else null
 */
export function nextOnComplete(index: number, n: number, mode: RepeatMode): number | null {
  if (n <= 0) return null;
  if (mode === 'one') return index;
  if (mode === 'all') return (index + 1) % n;
  return index + 1 < n ? index + 1 : null;
}

export interface RepeatCompletionDecision {
  action: 'replay_current' | 'advance' | 'stop';
  nextIndex: number | null;
  nextRepeatsDone: number;
}

/**
 * Resolves what should happen when the current song finishes playback.
 * - ONE + infinite: always replays the current song forever.
 * - ONE + finite (1x/3x/5x/10x/15x): plays current song `count` times total, then advances (or stops at end).
 * - ALL + finite (1x/3x/5x/10x/15x): plays EACH song in the queue `count` times, then advances wrapping around.
 * - OFF + finite (1x/3x/5x/10x/15x): plays EACH song in the queue `count` times, then stops at the end.
 */
export function resolveCompletionWithRepeatCount(params: {
  index: number;
  queueLength: number;
  mode: RepeatMode;
  count: RepeatCount;
  repeatsDone: number;
}): RepeatCompletionDecision {
  const { index, queueLength, mode, count, repeatsDone } = params;
  if (queueLength <= 0) {
    return { action: 'stop', nextIndex: null, nextRepeatsDone: 0 };
  }

  if (mode === 'one') {
    if (count === 'infinite') {
      return {
        action: 'replay_current',
        nextIndex: index,
        nextRepeatsDone: repeatsDone,
      };
    }
    if (repeatsDone + 1 < count) {
      return {
        action: 'replay_current',
        nextIndex: index,
        nextRepeatsDone: repeatsDone + 1,
      };
    }
    const after = index + 1 < queueLength ? index + 1 : null;
    return {
      action: after !== null ? 'advance' : 'stop',
      nextIndex: after,
      nextRepeatsDone: 0,
    };
  }

  const effectiveFiniteCount = count === 'infinite' ? 1 : count;
  if (repeatsDone + 1 < effectiveFiniteCount) {
    return {
      action: 'replay_current',
      nextIndex: index,
      nextRepeatsDone: repeatsDone + 1,
    };
  }

  if (mode === 'all') {
    return {
      action: 'advance',
      nextIndex: (index + 1) % queueLength,
      nextRepeatsDone: 0,
    };
  }

  const next = nextOnComplete(index, queueLength, 'off');
  return {
    action: next !== null ? 'advance' : 'stop',
    nextIndex: next,
    nextRepeatsDone: 0,
  };
}

export function loadRepeatPreference(): RepeatPreference {
  if (typeof window === 'undefined') return { mode: 'all', count: 'infinite' };
  try {
    const raw = window.localStorage.getItem(REPEAT_STORAGE_KEY);
    if (!raw) return { mode: 'all', count: 'infinite' };
    const parsed = JSON.parse(raw) as Partial<RepeatPreference>;
    const mode: RepeatMode =
      parsed.mode === 'off' || parsed.mode === 'all' || parsed.mode === 'one'
        ? parsed.mode
        : 'all';
    const count = nativeToRepeatCount(parsed.count);
    return { mode, count };
  } catch {
    return { mode: 'all', count: 'infinite' };
  }
}

export function saveRepeatPreference(pref: RepeatPreference): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(REPEAT_STORAGE_KEY, JSON.stringify(pref));
  } catch {
    /* ignore storage quota */
  }
}
