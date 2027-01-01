/**
 * Pure animation math, layout constants, and state helpers for the KOVA Intro flow
 * (Loading -> Glassmorphism Spheres Gate Slider -> 2s Home transition).
 * Mirrors KovaIntro.kt with zero image or external font requirements.
 */

export const INTRO_COLORS = {
  bg: '#000000',
  ink: '#E6E6E6',
  loadingTrack: '#262626',
  trackOff: '#1F1F1F',
  trackOn: 'rgba(0, 0, 0, 0.35)',
  knobArrow: '#111111',
  tileOrange: '#FF9A66',
  tileWhite: '#FFFBF8',
  glassTintMax: 0.07,
} as const;

export const INTRO_TIMINGS = {
  loadingMs: 2200,
  crossfadeMs: 600,
  spheresShowMs: 600,
  spheresShowDelayOnMs: 300,
  glassTintMs: 600,
  glassTintDelayOffMs: 400,
  tileMixRampMs: 350,
  tileBounceEndMs: 1300,
  tileSettleEndMs: 1950,
  autoEnterHomeMs: 2000,
  exitFadeMs: 500,
} as const;

export const INTRO_DESIGN = {
  width: 340,
  height: 710,
  heroLogoTopRatio: 237 / 710,
  heroLogoWidth: 69,
  heroLogoHeight: 141,
  miniLogoWidth: 14,
  miniLogoHeight: 28,
} as const;

export interface IntroSphereSpec {
  id: 'cyan' | 'peach';
  diameter: number;
  channel: number;
  stepSec: number;
  colors: readonly [string, string, string];
}

export const INTRO_SPHERES: readonly IntroSphereSpec[] = [
  {
    id: 'cyan',
    diameter: 230,
    channel: 0,
    stepSec: 1.3,
    colors: ['#A5E3F0', '#3FA9C9', '#1B6E92'],
  },
  {
    id: 'peach',
    diameter: 185,
    channel: 2,
    stepSec: 1.05,
    colors: ['#FFE6D2', '#FFBC8C', '#E0895A'],
  },
] as const;

/**
 * 16 rounded tile slots (column, row) tracing KOVA's infinity loop mark.
 * Indices 4..11 use TileOrange (#FF9A66); remaining indices use TileWhite (#FFFBF8).
 */
export const TILE_SLOTS: readonly (readonly [number, number])[] = [
  [1, 0],
  [2, 0],
  [3, 1],
  [3, 2],
  [2, 3],
  [1, 4],
  [0, 5],
  [0, 6],
  [1, 7],
  [2, 7],
  [3, 6],
  [3, 5],
  [2, 4],
  [1, 3],
  [0, 2],
  [0, 1],
] as const;

export const SLIDE_THRESHOLDS = {
  turnOnRatio: 0.95,
  turnOffRatio: 0.3,
} as const;

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

/**
 * Overshoot back easing matching the KOVA tile settle curve.
 */
export function easeBack(progress: number): number {
  const p = clamp01(progress);
  const q = p - 1;
  return 1 + 2.4 * q * q * q + 1.4 * q * q;
}

/**
 * Material FastOutSlowIn cubic-bezier(0.4, 0, 0.2, 1) evaluated accurately via Newton-Raphson.
 */
export function fastOutSlowIn(x: number): number {
  const clamped = clamp01(x);
  if (clamped === 0 || clamped === 1) return clamped;

  const p1x = 0.4;
  const p1y = 0.0;
  const p2x = 0.2;
  const p2y = 1.0;

  let t = clamped;
  for (let i = 0; i < 6; i += 1) {
    const inv = 1 - t;
    const bx = 3 * inv * inv * t * p1x + 3 * inv * t * t * p2x + t * t * t;
    const dbx =
      3 * inv * inv * p1x +
      6 * inv * t * (p2x - p1x) +
      3 * t * t * (1 - p2x);
    if (Math.abs(dbx) < 1e-6) break;
    t = clamp01(t - (bx - clamped) / dbx);
  }
  const inv = 1 - t;
  return 3 * inv * inv * t * p1y + 3 * inv * t * t * p2y + t * t * t;
}

/**
 * Deterministic unsigned integer hash returning a value in [0, 1).
 * Matches Kotlin: ((h xor (h ushr 16)) ushr 8) / 16777216f
 */
export function rnd(n: number, seed: number): number {
  let h = (Math.imul(n | 0, 374761393) + Math.imul(seed | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 8) / 16777216;
}

/**
 * Uniform cubic B-spline interpolation over seeded waypoints in [0, 1).
 */
export function spline(u: number, channel: number, seed: number): number {
  const i = Math.floor(u);
  const t = u - i;
  const t2 = t * t;
  const t3 = t2 * t;

  const w0 = ((1 - t) * (1 - t) * (1 - t)) / 6;
  const w1 = (3 * t3 - 6 * t2 + 4) / 6;
  const w2 = (-3 * t3 + 3 * t2 + 3 * t + 1) / 6;
  const w3 = t3 / 6;

  const p0 = rnd((i - 1) * 7 + channel, seed);
  const p1 = rnd(i * 7 + channel, seed);
  const p2 = rnd((i + 1) * 7 + channel, seed);
  const p3 = rnd((i + 2) * 7 + channel, seed);

  return w0 * p0 + w1 * p1 + w2 * p2 + w3 * p3;
}

export interface SphereRenderState {
  id: 'cyan' | 'peach';
  cx: number;
  cy: number;
  diameter: number;
  colors: readonly [string, string, string];
  opacity: number;
}

/**
 * Computes responsive center positions and diameters for the drifting cyan and peach
 * glassmorphism spheres inside a viewport of (width, height).
 */
export function computeSphereStates(
  timeMs: number,
  show: number,
  seed: number,
  width: number,
  height: number,
  variant: 'intro' | 'home' = 'intro',
): SphereRenderState[] {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const baseScale =
    variant === 'home'
      ? Math.max(safeW / 620, safeH / 640) * 0.72
      : Math.min(safeW / INTRO_DESIGN.width, safeH / INTRO_DESIGN.height);
  const timeSec = Math.max(0, timeMs) / 1000;
  const clampedShow = clamp01(show);

  return INTRO_SPHERES.map((spec) => {
    const u = timeSec / spec.stepSec;
    const nx = spline(u, spec.channel, seed);
    const ny = spline(u, spec.channel + 1, seed);
    const diameter =
      variant === 'home'
        ? Math.max(280, Math.min(680, spec.diameter * baseScale))
        : spec.diameter * baseScale;

    // Gentle drift range keeping generous color presence inside the frame
    const padX = variant === 'home' ? safeW * 0.06 : safeW * 0.14;
    const padY = variant === 'home' ? safeH * 0.06 : safeH * 0.14;
    const spanX = Math.max(0, safeW - padX * 2);
    const spanY = Math.max(0, safeH - padY * 2);

    const cx = padX + nx * spanX;
    const cy = padY + ny * spanY;

    return {
      id: spec.id,
      cx,
      cy,
      diameter,
      colors: spec.colors,
      opacity: clampedShow,
    };
  });
}

export interface TileRenderState {
  index: number;
  col: number;
  row: number;
  stackIndex: number;
  x: number;
  y: number;
  size: number;
  cornerRadius: number;
  color: string;
}

/**
 * Precomputed stack depth (0 = bottom tile in its column, increasing upward).
 */
const TILE_STACK_INDICES: readonly number[] = TILE_SLOTS.map(([col, row]) => {
  let j = 0;
  for (let k = 0; k < TILE_SLOTS.length; k += 1) {
    if (TILE_SLOTS[k][0] === col && TILE_SLOTS[k][1] > row) {
      j += 1;
    }
  }
  return j;
});

/**
 * Computes geometry and vertical equalizer bounce / settle position for each of the 16 tiles.
 * - playing = false (or timeMs >= 1950): resting infinity logo grid
 * - 0 <= timeMs <= 1300: equalizer bounce ramping in over 350ms
 * - 1300 < timeMs < 1950: easeBack settle back to the infinity grid
 */
export function computeTileLogoStates(
  timeMs: number,
  playing: boolean,
  width: number,
  height: number,
): TileRenderState[] {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const pitch = safeH / 7.833;
  const tileSize = pitch * 0.833;
  const cornerRadius = tileSize * 0.28;
  const gridWidth = 3 * pitch + tileSize;
  const startX = (safeW - gridWidth) / 2;
  const startY = (safeH - (7 * pitch + tileSize)) / 2;

  const t = Math.max(0, timeMs);
  const activeEqualizer = playing && t < INTRO_TIMINGS.tileSettleEndMs;

  return TILE_SLOTS.map(([col, row], index) => {
    const stackIndex = TILE_STACK_INDICES[index];
    const homeX = startX + col * pitch;
    const homeY = startY + row * pitch;
    let y = homeY;

    if (activeEqualizer) {
      const mix = clamp01(t / INTRO_TIMINGS.tileMixRampMs);
      const bounceFactor = 0.28 + 0.72 * Math.abs(Math.sin(t / 170 + col * 1.9));
      const eqBaseY = startY + 7 * pitch;
      const eqY = eqBaseY - stackIndex * pitch * bounceFactor;
      const eqBlendY = homeY + (eqY - homeY) * mix;

      if (t <= INTRO_TIMINGS.tileBounceEndMs) {
        y = eqBlendY;
      } else {
        const settleProgress =
          (t - INTRO_TIMINGS.tileBounceEndMs) /
          (INTRO_TIMINGS.tileSettleEndMs - INTRO_TIMINGS.tileBounceEndMs);
        const eased = easeBack(settleProgress);
        y = eqBlendY + (homeY - eqBlendY) * eased;
      }
    }

    const isOrange = index >= 4 && index <= 11;
    return {
      index,
      col,
      row,
      stackIndex,
      x: homeX,
      y,
      size: tileSize,
      cornerRadius,
      color: isOrange ? INTRO_COLORS.tileOrange : INTRO_COLORS.tileWhite,
    };
  });
}

/**
 * Evaluates whether a SlideControl release crosses the toggle threshold.
 * - Turning ON requires drag ratio >= 0.95
 * - Turning OFF requires drag ratio <= 0.30
 */
export function shouldToggleSlideControl(currentOn: boolean, ratio: number): boolean {
  const clamped = clamp01(ratio);
  return currentOn
    ? clamped <= SLIDE_THRESHOLDS.turnOffRatio
    : clamped >= SLIDE_THRESHOLDS.turnOnRatio;
}
