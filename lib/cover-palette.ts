import type { CSSProperties } from 'react';
import type { ThemeMode } from './types';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface AdaptiveBackdropTheme {
  theme: ThemeMode;
  rgb: RgbColor;
  isDark: boolean;
  /** Upper/fade match color right where the lower half of the cover dissolves */
  surfaceTop: string;
  /** Mid-panel color seamlessly continuing below the cover */
  surfaceMid: string;
  /** Bottom/canvas color blending into theme base */
  surfaceBottom: string;
  /** Top fade RGB for smooth alpha stops */
  topRgb: RgbColor;
  /** Mid-panel RGB for subtle tint transitions */
  midRgb: RgbColor;
  /** Artist melt RGB matching KOVA viewport canvas */
  meltRgb: RgbColor;
  /** Artist hero bottom melt target matching KOVA main viewport canvas */
  artistMeltEnd: string;
  /** Subtle top scrim behind transparent floating header controls */
  headerScrim: string;
  /** Full-panel gradient background CSS string */
  panelBackground: string;
  /** Theme-aligned CSS variables for text, glass cards, and borders */
  surfaceCssVars: CSSProperties;
}

const DEFAULT_RGB: RgbColor = { r: 72, g: 82, b: 108 };

export function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  return (
    '#' +
    [clampByte(r), clampByte(g), clampByte(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
  );
}

export function rgbCss({ r, g, b }: RgbColor, alpha = 1): string {
  const cr = clampByte(r);
  const cg = clampByte(g);
  const cb = clampByte(b);
  if (alpha >= 0.999) {
    return `rgb(${cr}, ${cg}, ${cb})`;
  }
  return `rgba(${cr}, ${cg}, ${cb}, ${Number(alpha.toFixed(3))})`;
}

export function rgbToHsl({ r, g, b }: RgbColor): { h: number; s: number; l: number } {
  const nr = clampByte(r) / 255;
  const ng = clampByte(g) / 255;
  const nb = clampByte(b) / 255;
  const max = Math.max(nr, ng, nb);
  const min = Math.min(nr, ng, nb);
  const l = (max + min) / 2;
  if (max === min) {
    return { h: 0, s: 0, l };
  }
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === nr) {
    h = (ng - nb) / d + (ng < nb ? 6 : 0);
  } else if (max === ng) {
    h = (nb - nr) / d + 2;
  } else {
    h = (nr - ng) / d + 4;
  }
  h /= 6;
  return { h, s, l };
}

export function hslToRgb(h: number, s: number, l: number): RgbColor {
  const nh = ((h % 1) + 1) % 1;
  const ns = Math.max(0, Math.min(1, s));
  const nl = Math.max(0, Math.min(1, l));

  if (ns === 0) {
    const val = Math.round(nl * 255);
    return { r: val, g: val, b: val };
  }

  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };

  const q = nl < 0.5 ? nl * (1 + ns) : nl + ns - nl * ns;
  const p = 2 * nl - q;

  return {
    r: clampByte(hue2rgb(p, q, nh + 1 / 3) * 255),
    g: clampByte(hue2rgb(p, q, nh) * 255),
    b: clampByte(hue2rgb(p, q, nh - 1 / 3) * 255),
  };
}

/**
 * Deterministic pleasant moody RGB seed before image decode finishes or when offline.
 */
export function buildFallbackRgb(seedText: string): RgbColor {
  const s = (seedText || '').trim();
  if (!s) return DEFAULT_RGB;
  let hash = 2166136261;
  for (let i = 0; i < s.length; i++) {
    hash ^= s.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const h = (Math.abs(hash) % 360) / 360;
  return hslToRgb(h, 0.36, 0.42);
}

/**
 * Extracts a rich vibrant dominant color from RGBA pixel buffer (e.g. 32x32 canvas sample),
 * filtering out washed-out whites and pure blacks so mood tints match YouTube Music palettes.
 */
export function pickVibrantDominantRgb(pixels: Uint8ClampedArray | number[]): RgbColor {
  const BUCKETS = 24;
  const scores = new Float64Array(BUCKETS);
  const sumR = new Float64Array(BUCKETS);
  const sumG = new Float64Array(BUCKETS);
  const sumB = new Float64Array(BUCKETS);
  const counts = new Float64Array(BUCKETS);

  let fallbackR = 0;
  let fallbackG = 0;
  let fallbackB = 0;
  let fallbackCount = 0;

  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const a = pixels[i + 3];
    if (a < 120) continue;

    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];

    fallbackR += r;
    fallbackG += g;
    fallbackB += b;
    fallbackCount += 1;

    const { h, s, l } = rgbToHsl({ r, g, b });
    if (l < 0.08 || l > 0.93) continue;

    // Prefer rich saturated tones in mid-luminance (similar to YT Music album palette selection)
    const chromaWeight = 0.25 + s * 2.4;
    const lumWeight = 1 - Math.abs(l - 0.46) * 0.85;
    const weight = Math.max(0.05, chromaWeight * lumWeight);

    const bucket = Math.min(BUCKETS - 1, Math.floor(h * BUCKETS));
    scores[bucket] += weight;
    sumR[bucket] += r * weight;
    sumG[bucket] += g * weight;
    sumB[bucket] += b * weight;
    counts[bucket] += weight;
  }

  let bestBucket = -1;
  let bestScore = -1;
  for (let i = 0; i < BUCKETS; i++) {
    if (scores[i] > bestScore && counts[i] > 0) {
      bestScore = scores[i];
      bestBucket = i;
    }
  }

  if (bestBucket >= 0 && counts[bestBucket] > 0) {
    return {
      r: clampByte(sumR[bestBucket] / counts[bestBucket]),
      g: clampByte(sumG[bestBucket] / counts[bestBucket]),
      b: clampByte(sumB[bestBucket] / counts[bestBucket]),
    };
  }

  if (fallbackCount > 0) {
    return {
      r: clampByte(fallbackR / fallbackCount),
      g: clampByte(fallbackG / fallbackCount),
      b: clampByte(fallbackB / fallbackCount),
    };
  }

  return DEFAULT_RGB;
}

/**
 * Resolves any artwork URL to a same-origin URL safe for Canvas getImageData pixel sampling.
 */
export function getSamplableImageUrl(src: string): string {
  const trimmed = (src || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return trimmed;
  if (trimmed.startsWith('/')) return trimmed;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return `/_next/image?url=${encodeURIComponent(trimmed)}&w=96&q=75`;
  }
  return trimmed;
}

/**
 * Generates seamless Light or Dark theme gradient stops & CSS surface tokens
 * derived directly from the extracted cover/artist color.
 */
export function buildAdaptiveBackdropTheme(
  rgb: RgbColor,
  theme: ThemeMode,
): AdaptiveBackdropTheme {
  const { h, s } = rgbToHsl(rgb);
  const isNeutral = s < 0.08;

  if (theme === 'light') {
    const satTop = isNeutral ? 0.06 : Math.max(0.24, Math.min(0.46, s * 0.72));
    const satMid = isNeutral ? 0.04 : Math.max(0.16, Math.min(0.32, s * 0.55));
    const satBottom = isNeutral ? 0.02 : 0.14;

    const topRgb = hslToRgb(h, satTop, 0.88);
    const midRgb = hslToRgb(h, satMid, 0.94);
    const bottomRgb = hslToRgb(h, satBottom, 0.975);

    const surfaceTop = rgbCss(topRgb);
    const surfaceMid = rgbCss(midRgb);
    const surfaceBottom = rgbCss(bottomRgb);
    const meltRgb: RgbColor = { r: 246, g: 247, b: 251 };
    const artistMeltEnd = '#f6f7fb';

    const surfaceCssVars = {
      '--kova-surface': '#ffffff',
      '--kova-surface-alt': '#eeede9',
      '--kova-glass': '#f3f2ee',
      '--kova-glass-strong': '#ffffff',
      '--kova-glass-panel': '#faf9f6',
      '--kova-glass-deck': surfaceBottom,
      '--kova-glass-border': 'rgba(15, 23, 42, 0.13)',
      '--kova-glass-border-hover': 'rgba(15, 23, 42, 0.24)',
      '--kova-line': 'rgba(15, 23, 42, 0.11)',
      '--kova-text': '#111827',
      '--kova-muted': '#475569',
      '--kova-adaptive-top': surfaceTop,
      '--kova-adaptive-mid': surfaceMid,
      '--kova-adaptive-bottom': surfaceBottom,
    } as CSSProperties;

    return {
      theme,
      rgb,
      isDark: false,
      surfaceTop,
      surfaceMid,
      surfaceBottom,
      topRgb,
      midRgb,
      meltRgb,
      artistMeltEnd,
      headerScrim: 'linear-gradient(180deg, rgba(255,255,255,0.52) 0%, rgba(255,255,255,0) 100%)',
      panelBackground: `linear-gradient(180deg, ${surfaceTop} 0%, ${surfaceMid} 48%, ${surfaceBottom} 100%)`,
      surfaceCssVars,
    };
  }

  // Dark theme: Rich deep YouTube Music-style darkened cover tint -> obsidian tint
  const satTop = isNeutral ? 0.08 : Math.max(0.32, Math.min(0.68, s * 0.92));
  const satMid = isNeutral ? 0.06 : Math.max(0.24, Math.min(0.55, s * 0.76));
  const satBottom = isNeutral ? 0.04 : 0.28;

  const topRgb = hslToRgb(h, satTop, 0.155);
  const midRgb = hslToRgb(h, satMid, 0.085);
  const bottomRgb = hslToRgb(h, satBottom, 0.035);

  const surfaceTop = rgbCss(topRgb);
  const surfaceMid = rgbCss(midRgb);
  const surfaceBottom = rgbCss(bottomRgb);
  const meltRgb: RgbColor = { r: 9, g: 11, b: 18 };
  const artistMeltEnd = '#090b12';

  const cardRgb = hslToRgb(h, Math.min(0.24, satBottom), 0.10);
  const altRgb = hslToRgb(h, Math.min(0.26, satBottom), 0.15);
  const panelRgb = hslToRgb(h, Math.min(0.22, satBottom), 0.075);

  const surfaceCssVars = {
    '--kova-surface': rgbCss(cardRgb),
    '--kova-surface-alt': rgbCss(altRgb),
    '--kova-glass': rgbCss(cardRgb),
    '--kova-glass-strong': rgbCss(altRgb),
    '--kova-glass-panel': rgbCss(panelRgb),
    '--kova-glass-deck': surfaceBottom,
    '--kova-glass-border': 'rgba(255, 255, 255, 0.15)',
    '--kova-glass-border-hover': 'rgba(255, 255, 255, 0.28)',
    '--kova-line': 'rgba(255, 255, 255, 0.13)',
    '--kova-text': '#ffffff',
    '--kova-muted': '#c9cbd4',
    '--kova-signal-text': '#f5f5f7',
    '--kova-adaptive-top': surfaceTop,
    '--kova-adaptive-mid': surfaceMid,
    '--kova-adaptive-bottom': surfaceBottom,
  } as CSSProperties;

  return {
    theme,
    rgb,
    isDark: true,
    surfaceTop,
    surfaceMid,
    surfaceBottom,
    topRgb,
    midRgb,
    meltRgb,
    artistMeltEnd,
    headerScrim: 'linear-gradient(180deg, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0) 100%)',
    panelBackground: `linear-gradient(180deg, ${surfaceTop} 0%, ${surfaceMid} 48%, ${surfaceBottom} 100%)`,
    surfaceCssVars,
  };
}
