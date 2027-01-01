/**
 * Pure math, geometry, stroke timing, and Canvas 2D renderer for the KOVA startup splash.
 * Exact port of KovaSplash.kt (Beat, waves, handwritten Inline "KOVA", and soundline).
 * Requires no images or font files.
 */

export const SPLASH_DESIGN_WIDTH = 300;
export const SPLASH_DESIGN_HEIGHT = 420;

export const SPLASH_COLORS = {
  plum: '#3B2440',
  orange: '#F26B2C',
  tileOrange: '#FF9A66',
  tileOrangeStroke: '#FFB995',
  tileWhite: '#FFFBF8',
  tileWhiteStroke: '#FFFFFF',
  tileShadow: 'rgba(107, 74, 58, 0.15)',
  gradientTop: '#FFD3B4',
  gradientBottom: '#9CCBEF',
  waveWhite: 'rgba(255, 255, 255, 0.22)',
  white: '#FFFFFF',
} as const;

export const SPLASH_STROKE_SPEED = 0.23; // design units per ms
export const SPLASH_STROKE_START_MS = 2000;
export const SPLASH_STROKE_GAP_MS = 90;
export const SPLASH_CALM_DURATION_MS = 700;
export const SPLASH_HOLD_MS = 400;

/** (column, row), in order along the infinity path */
export const SPLASH_SLOTS: ReadonlyArray<readonly [number, number]> = [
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
];

export interface SplashPoint {
  x: number;
  y: number;
}

export interface InkStrokeData {
  id: string;
  points: ReadonlyArray<SplashPoint>;
  cumulativeLengths: ReadonlyArray<number>;
  length: number;
  start: number;
  duration: number;
}

export interface SplashFitTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}

export interface SplashTileState {
  index: number;
  col: number;
  row: number;
  x: number;
  y: number;
  scale: number;
  orange: boolean;
}

export interface SplashLetteringState {
  pen: SplashPoint | null;
  visibleSegments: ReadonlyArray<ReadonlyArray<SplashPoint>>;
}

export interface SplashSoundlineStrand {
  color: string;
  width: number;
  points: ReadonlyArray<SplashPoint>;
}

export interface SplashSoundlineState {
  grow: number;
  calm: number;
  phase: number;
  strands: ReadonlyArray<SplashSoundlineStrand>;
}

export type SplashBootPhase = 'beat' | 'settle' | 'lettering' | 'calm' | 'hold';

export interface SplashTimelineMetrics {
  writeEnd: number;
  end: number;
  holdEnd: number;
}

export function unit(v: number): number {
  if (v <= 0) return 0;
  if (v >= 1) return 1;
  return v;
}

export function easeBack(p: number): number {
  const pm1 = p - 1;
  return 1 + 2.4 * pm1 * pm1 * pm1 + 1.4 * pm1 * pm1;
}

function buildCumulativeLengths(points: ReadonlyArray<SplashPoint>): number[] {
  const cum: number[] = [0];
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    total += Math.hypot(dx, dy);
    cum.push(total);
  }
  return cum;
}

function createPolyline(coords: ReadonlyArray<number>): SplashPoint[] {
  const pts: SplashPoint[] = [];
  for (let i = 0; i < coords.length; i += 2) {
    pts.push({ x: coords[i], y: coords[i + 1] });
  }
  return pts;
}

/**
 * Matches Compose Path.arcTo(Rect(103f, 318f, 141f, 362f), -90f, -359.9f, true)
 */
function createEllipticalArc(
  left: number,
  top: number,
  right: number,
  bottom: number,
  startDeg: number,
  sweepDeg: number,
  segments = 240,
): SplashPoint[] {
  const cx = (left + right) / 2;
  const cy = (top + bottom) / 2;
  const rx = (right - left) / 2;
  const ry = (bottom - top) / 2;
  const pts: SplashPoint[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const deg = startDeg + (sweepDeg * i) / segments;
    const rad = (deg * Math.PI) / 180;
    pts.push({
      x: cx + rx * Math.cos(rad),
      y: cy + ry * Math.sin(rad),
    });
  }
  return pts;
}

/** Builds the 6 sequential ink strokes for inline handwritten "KOVA". */
export function buildInkStrokes(): InkStrokeData[] {
  const definitions: Array<{ id: string; points: SplashPoint[] }> = [
    { id: 'k-stem', points: createPolyline([59, 318, 59, 362]) },
    { id: 'k-arms', points: createPolyline([87, 318, 61, 341, 87, 362]) },
    { id: 'o', points: createEllipticalArc(103, 318, 141, 362, -90, -359.9, 240) },
    { id: 'v', points: createPolyline([157, 318, 174, 362, 191, 318]) },
    { id: 'a', points: createPolyline([207, 362, 224, 318, 241, 362]) },
    { id: 'a-bar', points: createPolyline([214, 347, 234, 347]) },
  ];

  let at = SPLASH_STROKE_START_MS;
  return definitions.map(({ id, points }) => {
    const cumulativeLengths = buildCumulativeLengths(points);
    const length = cumulativeLengths[cumulativeLengths.length - 1] ?? 0;
    const duration = length / SPLASH_STROKE_SPEED;
    const stroke: InkStrokeData = {
      id,
      points,
      cumulativeLengths,
      length,
      start: at,
      duration,
    };
    at += duration + SPLASH_STROKE_GAP_MS;
    return stroke;
  });
}

export function getSplashTimelineMetrics(strokes: ReadonlyArray<InkStrokeData>): SplashTimelineMetrics {
  const last = strokes[strokes.length - 1];
  const writeEnd = last ? last.start + last.duration + SPLASH_STROKE_GAP_MS : SPLASH_STROKE_START_MS;
  const end = writeEnd + SPLASH_CALM_DURATION_MS;
  return {
    writeEnd,
    end,
    holdEnd: end + SPLASH_HOLD_MS,
  };
}

export function getSplashBootPhase(t: number, metrics: SplashTimelineMetrics): SplashBootPhase {
  if (t < 1100) return 'beat';
  if (t < SPLASH_STROKE_START_MS) return 'settle';
  if (t < metrics.writeEnd) return 'lettering';
  if (t < metrics.end) return 'calm';
  return 'hold';
}

export function sampleStrokeSegment(
  stroke: InkStrokeData,
  distance: number,
): { segment: SplashPoint[]; tip: SplashPoint } {
  const clamped = Math.max(0, Math.min(stroke.length, distance));
  const pts = stroke.points;
  const cum = stroke.cumulativeLengths;

  if (pts.length === 0) {
    return { segment: [], tip: { x: 0, y: 0 } };
  }
  if (clamped <= 0) {
    return { segment: [pts[0]], tip: pts[0] };
  }
  if (clamped >= stroke.length) {
    return { segment: pts.slice(), tip: pts[pts.length - 1] };
  }

  const segment: SplashPoint[] = [pts[0]];
  let tip: SplashPoint = pts[0];

  for (let i = 1; i < pts.length; i += 1) {
    const prevLen = cum[i - 1];
    const currLen = cum[i];
    if (currLen < clamped) {
      segment.push(pts[i]);
    } else {
      const segLen = currLen - prevLen;
      const frac = segLen > 0 ? (clamped - prevLen) / segLen : 0;
      tip = {
        x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * frac,
        y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * frac,
      };
      segment.push(tip);
      break;
    }
  }

  return { segment, tip };
}

export function computeFitTransform(width: number, height: number): SplashFitTransform {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const scale = Math.min(safeW / SPLASH_DESIGN_WIDTH, safeH / SPLASH_DESIGN_HEIGHT);
  return {
    scale,
    offsetX: (safeW - SPLASH_DESIGN_WIDTH * scale) / 2,
    offsetY: (safeH - SPLASH_DESIGN_HEIGHT * scale) / 2,
  };
}

export function computeWaveAmplitude(t: number): number {
  return 8 + 26 * Math.exp(-Math.max(0, t) / 1400);
}

export function computeTileStates(t: number): SplashTileState[] {
  const result: SplashTileState[] = [];
  for (let i = 0; i < SPLASH_SLOTS.length; i += 1) {
    const [c, r] = SPLASH_SLOTS[i];
    let j = 0;
    for (let k = 0; k < SPLASH_SLOTS.length; k += 1) {
      if (SPLASH_SLOTS[k][0] === c && SPLASH_SLOTS[k][1] > r) {
        j += 1;
      }
    }
    const bounce = 0.3 + 0.7 * Math.abs(Math.sin(t / 170 + c * 1.9));
    const startY = 282 - j * 30 * bounce;
    const targetY = 44 + r * 34;
    const p = unit((t - 1100 - c * 90 - j * 40) / 700);
    const y = startY + (targetY - startY) * easeBack(p);
    const x = 150 + (c - 1.5) * 34;
    const scale = Math.max(0, easeBack(unit((t - j * 60) / 300)));
    const orange = i >= 4 && i <= 11;
    result.push({ index: i, col: c, row: r, x, y, scale, orange });
  }
  return result;
}

export function computeLetteringState(
  t: number,
  strokes: ReadonlyArray<InkStrokeData>,
): SplashLetteringState {
  let pen: SplashPoint | null = null;
  const visibleSegments: SplashPoint[][] = [];

  for (let i = 0; i < strokes.length; i += 1) {
    const s = strokes[i];
    const q = unit((t - s.start) / s.duration);
    if (q <= 0) continue;
    const d = s.length * (0.5 - 0.5 * Math.cos(Math.PI * q));
    const sampled = sampleStrokeSegment(s, d);
    visibleSegments.push(sampled.segment);
    if (q < 1) {
      pen = sampled.tip;
    }
  }

  return { pen, visibleSegments };
}

/**
 * Computes integrated soundline phase:
 * phi(t) = integral omega*(1 - c) dt', so the wave slows smoothly to a stop without reversing.
 */
export function computeSoundlinePhase(t: number, writeEnd: number): number {
  const calm = unit((t - writeEnd) / SPLASH_CALM_DURATION_MS);
  return (Math.min(t, writeEnd) + SPLASH_CALM_DURATION_MS * (calm - (calm * calm) / 2)) / 170;
}

export function computeSoundlineState(
  t: number,
  writeEnd: number,
  pen: SplashPoint | null,
): SplashSoundlineState {
  const grow = unit((t - 1500) / 900);
  const calm = unit((t - writeEnd) / SPLASH_CALM_DURATION_MS);
  const phase = computeSoundlinePhase(t, writeEnd);

  if (grow <= 0) {
    return { grow, calm, phase, strands: [] };
  }

  const strandDefs: ReadonlyArray<{ color: string; width: number; a: number; shift: number }> = [
    { color: SPLASH_COLORS.orange, width: 3, a: 1, shift: 0 },
    { color: SPLASH_COLORS.white, width: 3, a: -1, shift: 0 },
    { color: SPLASH_COLORS.plum, width: 1.2, a: 0.55, shift: Math.PI / 2 },
  ];

  const strands: SplashSoundlineStrand[] = strandDefs.map(({ color, width, a, shift }) => {
    const points: SplashPoint[] = [];
    for (let i = 0; i <= 120; i += 1) {
      const u = i / 120;
      const x = 150 + (u - 0.5) * 240 * grow;
      const env = Math.pow(Math.max(0, Math.sin(Math.PI * u)), 1.5);
      const hit = pen ? Math.exp(-((x - pen.x) * (x - pen.x)) / 900) : 0;
      const amp = (6 + 3 * (1 - calm) + 11 * hit) * env * a;
      const y = 392 + amp * Math.sin(x / 11 - phase + shift);
      points.push({ x, y });
    }
    return { color, width, points };
  });

  return { grow, calm, phase, strands };
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function strokePolyline(
  ctx: CanvasRenderingContext2D,
  points: ReadonlyArray<SplashPoint>,
): void {
  if (points.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) {
    ctx.lineTo(points[i].x, points[i].y);
  }
  ctx.stroke();
}

/**
 * Renders a single frame of the KOVA startup splash onto a Canvas 2D context.
 * `offscreen` is used to composite the 3-pass Inline cutout lettering cleanly over the waves.
 */
export function renderKovaSplashFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number,
  strokes: ReadonlyArray<InkStrokeData>,
  writeEnd: number,
  offscreen: HTMLCanvasElement | null,
  offscreenCtx: CanvasRenderingContext2D | null,
  dpr = 1,
): void {
  const { scale, offsetX, offsetY } = computeFitTransform(width, height);

  ctx.save();
  // Vertical gradient from oy to oy + 420 * s (Canvas clamps color stops outside [0,1] like Skia)
  const bg = ctx.createLinearGradient(0, offsetY, 0, offsetY + SPLASH_DESIGN_HEIGHT * scale);
  bg.addColorStop(0, SPLASH_COLORS.gradientTop);
  bg.addColorStop(1, SPLASH_COLORS.gradientBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Transform into 300 x 420 design space
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);

  // 1. Waves
  const left = -offsetX / scale;
  const right = (width - offsetX) / scale;
  const bottom = (height - offsetY) / scale;
  const amp = computeWaveAmplitude(t);
  ctx.fillStyle = SPLASH_COLORS.waveWhite;
  for (let i = 0; i <= 3; i += 1) {
    ctx.beginPath();
    ctx.moveTo(left, bottom);
    let x = left;
    while (x < right + 10) {
      ctx.lineTo(x, 250 + i * 36 + amp * Math.sin(x / 42 + i * 1.7 + t / 420));
      x += 10;
    }
    ctx.lineTo(x, bottom);
    ctx.closePath();
    ctx.fill();
  }

  // 2. Tiles
  const tiles = computeTileStates(t);
  for (let i = 0; i < tiles.length; i += 1) {
    const tile = tiles[i];
    if (tile.scale <= 0.001) continue;
    ctx.save();
    ctx.translate(tile.x, tile.y);
    ctx.scale(tile.scale, tile.scale);

    // Shadow
    drawRoundedRectPath(ctx, -14, -10.5, 28, 28, 8);
    ctx.fillStyle = SPLASH_COLORS.tileShadow;
    ctx.fill();

    // Fill
    drawRoundedRectPath(ctx, -14, -14, 28, 28, 8);
    ctx.fillStyle = tile.orange ? SPLASH_COLORS.tileOrange : SPLASH_COLORS.tileWhite;
    ctx.fill();

    // Border stroke
    ctx.strokeStyle = tile.orange ? SPLASH_COLORS.tileOrangeStroke : SPLASH_COLORS.tileWhiteStroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  // 3. Inline handwritten "KOVA" lettering using offscreen layer cutout
  const lettering = computeLetteringState(t, strokes);
  if (lettering.visibleSegments.length > 0 && offscreen && offscreenCtx) {
    const targetW = Math.max(1, Math.round(SPLASH_DESIGN_WIDTH * Math.max(1, dpr * scale)));
    const targetH = Math.max(1, Math.round(SPLASH_DESIGN_HEIGHT * Math.max(1, dpr * scale)));
    // Cap offscreen backing size for crisp rendering without wasting GPU/CPU memory on huge monitors
    const capScale = Math.min(4, Math.max(1, dpr * scale));
    const clampedW = Math.round(SPLASH_DESIGN_WIDTH * capScale);
    const clampedH = Math.round(SPLASH_DESIGN_HEIGHT * capScale);
    const finalW = Math.min(targetW, clampedW);
    const finalH = Math.min(targetH, clampedH);

    if (offscreen.width !== finalW || offscreen.height !== finalH) {
      offscreen.width = finalW;
      offscreen.height = finalH;
    }

    offscreenCtx.save();
    offscreenCtx.setTransform(1, 0, 0, 1, 0, 0);
    offscreenCtx.clearRect(0, 0, finalW, finalH);
    offscreenCtx.scale(finalW / SPLASH_DESIGN_WIDTH, finalH / SPLASH_DESIGN_HEIGHT);
    offscreenCtx.lineCap = 'round';
    offscreenCtx.lineJoin = 'round';
    offscreenCtx.strokeStyle = SPLASH_COLORS.plum;

    const pass = (lineWidth: number, mode: GlobalCompositeOperation) => {
      offscreenCtx.globalCompositeOperation = mode;
      offscreenCtx.lineWidth = lineWidth;
      for (let i = 0; i < lettering.visibleSegments.length; i += 1) {
        strokePolyline(offscreenCtx, lettering.visibleSegments[i]);
      }
    };

    pass(10, 'source-over');
    pass(6, 'destination-out');
    pass(2, 'source-over');
    offscreenCtx.restore();

    ctx.drawImage(offscreen, 0, 0, SPLASH_DESIGN_WIDTH, SPLASH_DESIGN_HEIGHT);
  }

  // 4. Soundline
  const soundline = computeSoundlineState(t, writeEnd, lettering.pen);
  if (soundline.grow > 0) {
    ctx.save();
    ctx.globalAlpha = soundline.grow;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < soundline.strands.length; i += 1) {
      const strand = soundline.strands[i];
      ctx.strokeStyle = strand.color;
      ctx.lineWidth = strand.width;
      strokePolyline(ctx, strand.points);
    }
    ctx.restore();
  }

  // 5. Pen tip dot
  if (lettering.pen) {
    ctx.beginPath();
    ctx.arc(lettering.pen.x, lettering.pen.y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = SPLASH_COLORS.orange;
    ctx.fill();
    ctx.strokeStyle = SPLASH_COLORS.white;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.restore();
}
