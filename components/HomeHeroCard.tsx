'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Play, Pause, Disc3 } from 'lucide-react';
import type { SeasonId, ThemeMode, Track } from '@/lib/types';
import {
  buildPixelTextGrid,
  CAT_ANIMATION_MODES,
  CAT_HQ_COLS,
  CAT_HQ_ROWS,
  computePixelGridViewBox,
  getNextCatAnimationMode,
  getTimeGreeting,
  MUSIC_NOTE_GRID,
  selectHqCatPoseGrid,
  type CatAnimationMode,
} from '@/lib/pixel-hero';

import type { AudioWaveFrame } from '@/lib/audio-wave';
import {
  computeSmoothFactor,
  createFrameStepDownGuard,
  getCachedSignalTheme,
  getInitialMotionTier,
  subscribeThemeChange,
} from '@/lib/motion-tier';
import { ControllerAudioWaveBg } from './ControllerAudioWaveBg';

interface HomeHeroCardProps {
  theme: ThemeMode;
  season?: SeasonId | null;
  isPlaying: boolean;
  spectrum: number[];
  getSpectrum?: (cols: number) => number[];
  getWaveFrame?: (bars?: number) => AudioWaveFrame;
  currentTrack: Track | null;
  onQuickPlay: () => void;
  onOpenPlaylists: () => void;
}

const WAVE_COLS = 20;
const WAVE_ROWS = 10;

function HeroWinterFrostStructure({ isLight }: { isLight: boolean }) {
  const strokeMain = isLight ? '#0284c7' : '#bae6fd';
  const fillFacet = isLight ? 'rgba(186,230,253,0.34)' : 'rgba(186,230,253,0.12)';

  return (
    <div
      data-testid="hero-winter-frost-structure"
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 overflow-hidden z-[1]"
    >
      <svg
        viewBox="0 0 240 120"
        fill="none"
        className="absolute -top-1 -left-1 w-[160px] sm:w-[200px] h-auto opacity-65"
      >
        <polygon points="0,0 70,0 42,30 14,22" fill={fillFacet} stroke={strokeMain} strokeWidth="0.9" />
        <polygon points="0,0 14,22 28,58 0,78" fill={fillFacet} stroke={strokeMain} strokeWidth="0.9" />
        <g transform="translate(82 24)" stroke={strokeMain} strokeWidth="1">
          <polygon points="0,-10 8.5,-5 8.5,5 0,10 -8.5,5 -8.5,-5" fill={fillFacet} />
          <line x1="0" y1="-14" x2="0" y2="14" />
          <line x1="-12" y1="-7" x2="12" y2="7" />
          <line x1="12" y1="-7" x2="-12" y2="7" />
        </g>
      </svg>
      <svg
        viewBox="0 0 240 120"
        fill="none"
        className="absolute -top-1 -right-1 w-[160px] sm:w-[200px] h-auto opacity-65 scale-x-[-1]"
      >
        <polygon points="0,0 74,0 44,32 14,20" fill={fillFacet} stroke={strokeMain} strokeWidth="0.9" />
        <polygon points="0,0 14,20 26,56 0,80" fill={fillFacet} stroke={strokeMain} strokeWidth="0.9" />
      </svg>
    </div>
  );
}

function HeroAutumnFoliageStructure({ isLight }: { isLight: boolean }) {
  const leafFill = isLight ? 'rgba(234,88,12,0.18)' : 'rgba(234,88,12,0.22)';
  const strokeWarm = isLight ? '#c2410c' : '#fb923c';

  return (
    <div
      data-testid="hero-autumn-foliage-structure"
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 overflow-hidden z-[1]"
    >
      <svg
        viewBox="0 0 220 110"
        fill="none"
        className="absolute -top-1 -left-1 w-[155px] sm:w-[195px] h-auto opacity-75"
      >
        <g transform="translate(42 26) rotate(-18)">
          <path
            d="M0,-16 L5,-6 L15,-10 L9,0 L18,6 L7,8 L10,16 L0,11 L-10,16 L-7,8 L-18,6 L-9,0 L-15,-10 L-5,-6 Z"
            fill={leafFill}
            stroke={strokeWarm}
            strokeWidth="0.9"
          />
        </g>
      </svg>
      <svg
        viewBox="0 0 220 110"
        fill="none"
        className="absolute -top-1 -right-1 w-[155px] sm:w-[195px] h-auto opacity-75 scale-x-[-1]"
      >
        <g transform="translate(46 24) rotate(-12)">
          <path
            d="M0,-16 L5,-6 L15,-10 L9,0 L18,6 L7,8 L10,16 L0,11 L-10,16 L-7,8 L-18,6 L-9,0 L-15,-10 L-5,-6 Z"
            fill={leafFill}
            stroke={strokeWarm}
            strokeWidth="0.9"
          />
        </g>
      </svg>
    </div>
  );
}

const HeroSquareWaveCanvas = React.memo(function HeroSquareWaveCanvas({
  isPlaying,
  spectrum,
  getSpectrum,
  getWaveFrame,
}: {
  isPlaying: boolean;
  spectrum: number[];
  getSpectrum?: (cols: number) => number[];
  getWaveFrame?: (bars?: number) => AudioWaveFrame;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isPlayingRef = useRef(isPlaying);
  const spectrumRef = useRef(spectrum);
  const getSpectrumRef = useRef(getSpectrum);
  const getWaveFrameRef = useRef(getWaveFrame);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    spectrumRef.current = spectrum;
  }, [spectrum]);
  useEffect(() => {
    getSpectrumRef.current = getSpectrum;
  }, [getSpectrum]);
  useEffect(() => {
    getWaveFrameRef.current = getWaveFrame;
  }, [getWaveFrame]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const heights = new Float32Array(WAVE_COLS);
    const stepGuard = createFrameStepDownGuard({
      slowThresholdMs: 28,
      consecutiveLimit: 16,
      initialLite: getInitialMotionTier() === 'lite',
    });
    const cssW = 120;
    const cssH = 56;
    const dpr = Math.min(window.devicePixelRatio || 1, stepGuard.isLite() ? 1.0 : 1.5);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;
    let lastDraw = 0;
    let lastNow = performance.now();
    let cachedSignal = getCachedSignalTheme().signal;
    const unsubTheme = subscribeThemeChange(() => {
      cachedSignal = getCachedSignalTheme().signal;
    });

    const sq = 4;
    const stepX = 6;
    const stepY = 5.4;

    const drawStep = (dtSec: number): boolean => {
      const playing = isPlayingRef.current;
      const frame = playing ? getWaveFrameRef.current?.(WAVE_COLS) : undefined;
      const spec =
        playing && frame
          ? frame.bands
          : playing && getSpectrumRef.current
            ? getSpectrumRef.current(WAVE_COLS)
            : playing
              ? spectrumRef.current
              : [];
      const liveAmp = playing ? (frame ? frame.amplitude : 0) : 0;

      ctx.clearRect(0, 0, cssW, cssH);

      const upRate = computeSmoothFactor(0.55, dtSec);
      const downRate = computeSmoothFactor(0.24, dtSec);
      let stillMoving = false;

      // Batch dim background dot grid once
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.07;
      for (let col = 0; col < WAVE_COLS; col++) {
        const x = col * stepX;
        for (let rowIdx = 1; rowIdx < WAVE_ROWS; rowIdx++) {
          ctx.fillRect(x, cssH - (rowIdx + 1) * stepY, sq, sq);
        }
      }

      // Draw baseline resting row
      ctx.globalAlpha = 0.2;
      const baseY = cssH - stepY;
      for (let col = 0; col < WAVE_COLS; col++) {
        ctx.fillRect(col * stepX, baseY, sq, sq);
      }

      // Draw active body squares in one pass, then signal peaks in one pass
      const levels = new Int8Array(WAVE_COLS);
      ctx.fillStyle = '#e6e8f0';
      ctx.globalAlpha = 0.86;
      for (let col = 0; col < WAVE_COLS; col++) {
        let target = 0;
        if (playing && liveAmp > 0.01 && spec.length > 0) {
          const bandVal = Math.max(0, Math.min(1, spec[col % spec.length] ?? 0));
          const shaped = Math.pow(bandVal, 0.85) * (0.45 + liveAmp * 0.95);
          target = Math.max(0, Math.min(WAVE_ROWS, shaped * WAVE_ROWS));
        }

        const rate = target > heights[col] ? upRate : downRate;
        heights[col] += (target - heights[col]) * rate;
        if (heights[col] < 0.04) heights[col] = 0;
        if (heights[col] > 0.04) stillMoving = true;

        const level = Math.max(0, Math.min(WAVE_ROWS, Math.round(heights[col])));
        levels[col] = level;
        const x = col * stepX;
        for (let rowIdx = 0; rowIdx < level - 1; rowIdx++) {
          ctx.fillRect(x, cssH - (rowIdx + 1) * stepY, sq, sq);
        }
      }

      ctx.fillStyle = cachedSignal;
      ctx.globalAlpha = 1;
      for (let col = 0; col < WAVE_COLS; col++) {
        const level = levels[col];
        if (level > 0) {
          ctx.fillRect(col * stepX, cssH - level * stepY, sq, sq);
        }
      }

      return stillMoving;
    };

    const loop = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      if (!stepGuard.isLite() || now - lastDraw >= 32) {
        const dtSec = Math.min(0.08, Math.max(0.001, (now - lastNow) / 1000));
        lastNow = now;
        lastDraw = now;
        const start = performance.now();
        const moving = drawStep(dtSec);
        stepGuard.recordFrameDuration(performance.now() - start);
        if (!isPlayingRef.current && !moving) {
          rafId = 0;
          return;
        }
      }
      rafId = window.requestAnimationFrame(loop);
    };

    const startLoop = () => {
      if (!rafId && !document.hidden) {
        lastNow = performance.now();
        rafId = window.requestAnimationFrame(loop);
      }
    };

    const onVisibility = () => {
      if (!document.hidden && isPlayingRef.current) startLoop();
    };
    document.addEventListener('visibilitychange', onVisibility);

    const initiallyMoving = drawStep(1 / 60);
    if (isPlayingRef.current || initiallyMoving) {
      startLoop();
    }

    return () => {
      unsubTheme();
      document.removeEventListener('visibilitychange', onVisibility);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying]);

  return (
    <div
      data-testid="square-wave-visualizer"
      data-audio-reactive="true"
      data-audio-active={isPlaying ? 'true' : 'false'}
      className="w-[120px] h-[56px]"
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
});

interface CatPalette {
  fur: string;
  shade: string;
  innerEar: string;
  eye: string;
  collar: string;
  whisker: string;
}

const PEARL_CAT_PALETTE: CatPalette = {
  fur: '#ffffff',
  shade: '#cbd5e1',
  innerEar: '#fda4af',
  eye: '#111827',
  collar: '#38bdf8',
  whisker: 'rgba(226, 232, 240, 0.72)',
};

const CREAM_KITTEN_PALETTE: CatPalette = {
  fur: '#fef08a',
  shade: '#eab308',
  innerEar: '#fb7185',
  eye: '#1c1917',
  collar: '#a78bfa',
  whisker: 'rgba(254, 240, 138, 0.7)',
};

function drawDotMatrixCat(
  ctx: CanvasRenderingContext2D,
  grid: string[],
  palette: CatPalette,
  signalColor: string,
  originX: number,
  originY: number,
  cellSize: number,
  options: {
    flipX?: boolean;
    scaleX?: number;
    scaleY?: number;
    rotateRad?: number;
    glowStrength?: number;
    headphones?: boolean;
  },
) {
  const w = CAT_HQ_COLS * cellSize;
  const h = CAT_HQ_ROWS * cellSize;
  const cx = originX + w / 2;
  const bottomY = originY + h;
  const dotRadius = cellSize * 0.42;

  ctx.save();
  ctx.translate(cx, bottomY);
  ctx.rotate(options.rotateRad || 0);
  ctx.scale((options.flipX ? -1 : 1) * (options.scaleX || 1), options.scaleY || 1);
  ctx.translate(-w / 2, -h);

  // Draw dots grouped without expensive per-dot DOM nodes
  for (let r = 0; r < grid.length; r++) {
    const row = grid[r];
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === '.') continue;
      const px = (c + 0.5) * cellSize;
      const py = (r + 0.5) * cellSize;

      let fill = palette.fur;
      let radius = dotRadius;
      let alpha = 1;
      let isSignalGlow = false;

      switch (ch) {
        case 'S':
          fill = palette.shade;
          radius = dotRadius * 0.94;
          break;
        case 'I':
          fill = palette.innerEar;
          radius = dotRadius * 0.9;
          break;
        case 'E':
          fill = palette.eye;
          radius = dotRadius * 1.05;
          break;
        case 'B':
          fill = palette.eye;
          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.roundRect(px - dotRadius * 1.05, py - dotRadius * 0.28, dotRadius * 2.1, dotRadius * 0.56, dotRadius * 0.28);
          ctx.fill();
          continue;
        case 'H':
          fill = signalColor;
          radius = dotRadius * 0.98;
          isSignalGlow = true;
          break;
        case 'N':
          fill = signalColor;
          radius = dotRadius * 1.06;
          isSignalGlow = true;
          break;
        case 'C':
          fill = palette.collar;
          radius = dotRadius * 0.88;
          break;
        case 'K':
          fill = palette.whisker;
          radius = dotRadius * 0.62;
          alpha = 0.78;
          break;
        case 'T':
          fill = palette.fur;
          radius = dotRadius * 0.95;
          break;
        case 'P':
          fill = palette.fur;
          radius = dotRadius * 0.98;
          break;
        default:
          break;
      }

      if (isSignalGlow && (options.glowStrength || 0) > 0.05) {
        ctx.fillStyle = signalColor;
        ctx.globalAlpha = 0.28 * (options.glowStrength || 0.4);
        ctx.beginPath();
        ctx.arc(px, py, radius * 1.75, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = alpha;
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fill();

      // Tiny crisp specular glint inside open eyes for lively personality
      if (ch === 'E') {
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.beginPath();
        ctx.arc(px - radius * 0.28, py - radius * 0.28, radius * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Optional sleek dot-matrix DJ Studio Headphones on the lead cat
  if (options.headphones) {
    const glow = Math.min(1, 0.4 + (options.glowStrength || 0.25) * 0.7);
    ctx.globalAlpha = 1;
    // Curved headband arc spanning over the crown between the ears
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = Math.max(2.2, cellSize * 0.62);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(w * 0.46, h * 0.34, w * 0.34, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();

    // Inner white sheen along headband
    ctx.strokeStyle = 'rgba(255,255,255,0.62)';
    ctx.lineWidth = Math.max(0.8, cellSize * 0.18);
    ctx.beginPath();
    ctx.arc(w * 0.46, h * 0.33, w * 0.34, Math.PI * 1.24, Math.PI * 1.76);
    ctx.stroke();

    // Left & right pulsing signal earcups
    const cupW = cellSize * 1.55;
    const cupH = cellSize * 2.75;
    const leftX = w * 0.09;
    const rightX = w * 0.77;
    const cupY = h * 0.28;

    ctx.fillStyle = signalColor;
    ctx.globalAlpha = 0.24 * glow;
    ctx.beginPath();
    ctx.arc(leftX + cupW / 2, cupY + cupH / 2, cupH * 0.72, 0, Math.PI * 2);
    ctx.arc(rightX + cupW / 2, cupY + cupH / 2, cupH * 0.72, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(leftX, cupY, cupW, cupH, cupW * 0.45);
    ctx.roundRect(rightX, cupY, cupW, cupH, cupW * 0.45);
    ctx.fill();

    ctx.fillStyle = signalColor;
    ctx.beginPath();
    ctx.roundRect(leftX + cupW * 0.24, cupY + cupH * 0.22, cupW * 0.52, cupH * 0.56, cupW * 0.24);
    ctx.roundRect(rightX + cupW * 0.24, cupY + cupH * 0.22, cupW * 0.52, cupH * 0.56, cupW * 0.24);
    ctx.fill();
  }

  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawDotMusicNote(
  ctx: CanvasRenderingContext2D,
  color: string,
  originX: number,
  originY: number,
  dotSize: number,
  alpha: number,
) {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  for (let r = 0; r < MUSIC_NOTE_GRID.length; r++) {
    const row = MUSIC_NOTE_GRID[r];
    for (let c = 0; c < row.length; c++) {
      if (row[c] !== 'M') continue;
      ctx.beginPath();
      ctx.arc(originX + c * dotSize, originY + r * dotSize, dotSize * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

const HeroStudioCat = React.memo(function HeroStudioCat({
  isPlaying,
  getWaveFrame,
}: {
  isPlaying: boolean;
  getWaveFrame?: (bars?: number) => AudioWaveFrame;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [catMode, setCatMode] = useState<CatAnimationMode>('dancing');
  const isPlayingRef = useRef(isPlaying);
  const catModeRef = useRef<CatAnimationMode>(catMode);
  const getWaveFrameRef = useRef(getWaveFrame);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    catModeRef.current = catMode;
  }, [catMode]);
  useEffect(() => {
    getWaveFrameRef.current = getWaveFrame;
  }, [getWaveFrame]);

  // Single lightweight high-DPI canvas loop — zero 25Hz React setState re-renders!
  // Stops RAF completely when paused or when the browser tab is hidden.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cssW = 176;
    const cssH = 96;
    const stepGuard = createFrameStepDownGuard({
      slowThresholdMs: 28,
      consecutiveLimit: 16,
      initialLite: getInitialMotionTier() === 'lite',
    });
    const dpr = Math.min(window.devicePixelRatio || 1, stepGuard.isLite() ? 1.0 : 1.5);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;
    let lastDraw = 0;
    let lastNow = performance.now();
    let cachedSignal = getCachedSignalTheme().signal;
    const unsubTheme = subscribeThemeChange(() => {
      cachedSignal = getCachedSignalTheme().signal;
    });
    let smoothAmp = 0;
    let smoothBass = 0;
    let smoothMid = 0;
    let smoothTreble = 0;
    let avgEnergy = 0.12;
    let beatStep = 0;
    let lastBeatAt = 0;
    let noteRise = 0;
    let noteAlpha = 0;
    let blinkUntil = 0;
    let nextBlinkAt = performance.now() + 2600;

    const renderScene = (now: number, dtSec: number) => {
      const playing = isPlayingRef.current;
      const frame = playing ? getWaveFrameRef.current?.(16) : undefined;
      const rawAmp = playing && frame && frame.isPlaying ? frame.amplitude : 0;
      const rawBass = playing && frame && frame.isPlaying ? frame.bass : 0;
      const rawMid = playing && frame && frame.isPlaying ? frame.mid : 0;
      const rawTreble = playing && frame && frame.isPlaying ? frame.treble : 0;

      const ampUp = computeSmoothFactor(0.52, dtSec);
      const ampDown = computeSmoothFactor(0.22, dtSec);
      const bassUp = computeSmoothFactor(0.56, dtSec);
      const bassDown = computeSmoothFactor(0.24, dtSec);

      smoothAmp += (rawAmp - smoothAmp) * (rawAmp > smoothAmp ? ampUp : ampDown);
      smoothBass += (rawBass - smoothBass) * (rawBass > smoothBass ? bassUp : bassDown);
      smoothMid += (rawMid - smoothMid) * (rawMid > smoothMid ? ampUp : ampDown);
      smoothTreble += (rawTreble - smoothTreble) * (rawTreble > smoothTreble ? ampUp : ampDown);
      avgEnergy = avgEnergy * (1 - computeSmoothFactor(0.06, dtSec)) + rawBass * computeSmoothFactor(0.06, dtSec);

      if (smoothAmp < 0.008) smoothAmp = 0;
      if (smoothBass < 0.008) smoothBass = 0;
      if (smoothMid < 0.008) smoothMid = 0;
      if (smoothTreble < 0.008) smoothTreble = 0;

      const active = playing && smoothAmp > 0.015;
      if (active && (rawBass > avgEnergy * 1.18 + 0.05 || rawAmp > 0.34) && now - lastBeatAt >= 230) {
        lastBeatAt = now;
        beatStep += 1;
        noteRise = 0;
        noteAlpha = 0.92;
      }
      if (noteAlpha > 0.01) {
        const dtScale = dtSec * 60;
        noteRise += (active ? 0.55 : 0.24) * dtScale;
        noteAlpha *= Math.pow(active ? 0.972 : 0.935, dtScale);
      }

      if (active && now >= nextBlinkAt) {
        blinkUntil = now + 135;
        nextBlinkAt = now + 2600 + (beatStep % 3) * 850;
      }
      const isBlinking = active && now < blinkUntil;
      const happyPeak = active && smoothBass > 0.42;

      ctx.clearRect(0, 0, cssW, cssH);

      // Grounded glowing equalizer floor pads under both cats
      const mainLift = active ? Math.min(13, smoothAmp * 12 + smoothBass * 5.2) : 0;
      const compLift = active ? Math.min(10.5, smoothMid * 9.5 + smoothTreble * 4) : 0;

      ctx.fillStyle = cachedSignal;
      ctx.globalAlpha = active ? Math.min(0.46, 0.16 + smoothBass * 0.34) : 0.14;
      ctx.beginPath();
      ctx.ellipse(50, cssH - 5, 29 - mainLift * 0.38, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.globalAlpha = active ? Math.min(0.38, 0.12 + smoothTreble * 0.3) : 0.1;
      ctx.beginPath();
      ctx.ellipse(128, cssH - 5, 21 - compLift * 0.32, 3.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Tiny rhythmic equalizer LED bars along the stage rim
      const barCount = 12;
      const stageStartX = 14;
      const barStep = 12.8;
      for (let i = 0; i < barCount; i++) {
        const wave = frame?.bands?.[i % frame.bands.length] ?? 0;
        const h = active ? Math.max(2, Math.min(7, 2 + wave * 6.5)) : 2;
        ctx.fillStyle = i < 6 ? cachedSignal : '#fef08a';
        ctx.globalAlpha = active ? Math.min(0.88, 0.38 + wave * 0.55) : 0.25;
        ctx.beginPath();
        ctx.roundRect(stageStartX + i * barStep, cssH - h - 1, 5.5, h, 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      const mode = catModeRef.current;
      const mainGrid = active
        ? selectHqCatPoseGrid(mode, beatStep, { blinking: isBlinking, happyPeak })
        : selectHqCatPoseGrid('tail_groove', 0);
      const compGrid = active
        ? selectHqCatPoseGrid(mode, beatStep + 1, { blinking: false, happyPeak: smoothTreble > 0.4 })
        : selectHqCatPoseGrid('tail_groove', 1);

      const mainCell = 4.45;
      const compCell = 3.35;

      const mainBounceX = active ? 1 - Math.min(0.055, smoothBass * 0.055) : 1;
      const mainBounceY = active ? 1 + Math.min(0.1, smoothBass * 0.105) : 1;
      const mainTilt = active ? (beatStep % 2 === 0 ? 1 : -1) * Math.min(0.09, smoothBass * 0.1) : 0;

      // Left Main DJ Cat: Pearl White wearing glowing studio headphones (bass + amplitude driven)
      drawDotMatrixCat(
        ctx,
        mainGrid,
        PEARL_CAT_PALETTE,
        cachedSignal,
        9,
        cssH - CAT_HQ_ROWS * mainCell - 7 - mainLift,
        mainCell,
        {
          scaleX: mainBounceX,
          scaleY: mainBounceY,
          rotateRad: mainTilt,
          glowStrength: active ? Math.min(1, 0.5 + smoothBass * 0.85) : 0.28,
          headphones: true,
        },
      );

      // Right Companion Kitten: Golden Cream (mid + treble driven, phase-offset)
      const compScaleX = active ? 1 - Math.min(0.04, smoothTreble * 0.045) : 1;
      const compScaleY = active ? 1 + Math.min(0.085, smoothTreble * 0.095) : 1;
      const compTilt = active ? (beatStep % 2 === 0 ? -1 : 1) * Math.min(0.085, smoothTreble * 0.09) : 0;

      drawDotMatrixCat(
        ctx,
        compGrid,
        CREAM_KITTEN_PALETTE,
        cachedSignal,
        98,
        cssH - CAT_HQ_ROWS * compCell - 7 - compLift,
        compCell,
        {
          flipX: true,
          scaleX: compScaleX,
          scaleY: compScaleY,
          rotateRad: compTilt,
          glowStrength: active ? Math.min(1, 0.42 + smoothTreble * 0.85) : 0.22,
        },
      );

      // Bouncing glowing vinyl/yarn ball in ball_play mode
      if (mode === 'ball_play') {
        const bx = active ? [82, 92, 87, 77][beatStep % 4] : 85;
        const by = active ? Math.max(26, cssH - 15 - Math.round(smoothAmp * 38)) : cssH - 14;
        ctx.fillStyle = cachedSignal;
        ctx.globalAlpha = 0.28;
        ctx.beginPath();
        ctx.arc(bx, by, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(bx, by, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.76)';
        ctx.beginPath();
        ctx.arc(bx - 1.6, by - 1.6, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Floating dot-matrix music notes pulsing on kick beats
      if (noteAlpha > 0.02) {
        drawDotMusicNote(
          ctx,
          cachedSignal,
          80 + Math.sin(now * 0.008) * 3.5,
          16 - noteRise * 0.72,
          2.6,
          noteAlpha,
        );
        drawDotMusicNote(
          ctx,
          '#fef08a',
          144 + Math.cos(now * 0.009) * 3,
          24 - noteRise * 0.6,
          2.0,
          noteAlpha * 0.78,
        );
      }

      return active || noteAlpha > 0.03;
    };

    const tick = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      if (!stepGuard.isLite() || now - lastDraw >= 32) {
        const dtSec = Math.min(0.08, Math.max(0.001, (now - lastNow) / 1000));
        lastNow = now;
        lastDraw = now;
        const start = performance.now();
        const keepGoing = renderScene(now, dtSec);
        stepGuard.recordFrameDuration(performance.now() - start);
        if (!isPlayingRef.current && !keepGoing) {
          rafId = 0;
          return;
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (!rafId && !document.hidden) {
        lastNow = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onVisibility = () => {
      if (!document.hidden && isPlayingRef.current) startLoop();
    };
    document.addEventListener('visibilitychange', onVisibility);

    const needsMore = renderScene(performance.now(), 1 / 60);
    if (isPlayingRef.current || needsMore) {
      startLoop();
    }

    return () => {
      unsubTheme();
      document.removeEventListener('visibilitychange', onVisibility);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying, catMode]);

  const catModeLabel = CAT_ANIMATION_MODES.find((m) => m.id === catMode)?.label || 'Dancing';

  return (
    <button
      type="button"
      data-testid="cat-mode-button"
      data-cat-mode={catMode}
      data-audio-reactive="true"
      data-audio-active={isPlaying ? 'true' : 'false'}
      onClick={() => setCatMode((prev) => getNextCatAnimationMode(prev))}
      aria-label={`Studio Cats animation: ${catModeLabel}`}
      title={`Tap to switch cat reaction style (${catModeLabel})`}
      className="relative flex flex-col items-end shrink-0 cursor-pointer group focus:outline-none"
    >
      <canvas
        ref={canvasRef}
        data-testid="square-white-cat"
        className="w-[176px] h-[96px] block transition-transform duration-150 group-hover:scale-[1.03] group-active:scale-[0.97]"
        aria-label={`Pearl White DJ Cat and Golden Cream kitten (${catModeLabel})`}
      />
      <span className="text-[9px] font-mono tracking-wide uppercase text-white/60 group-hover:text-[var(--kova-signal)] transition-colors -mt-0.5 pr-1">
        {catModeLabel} · Tap
      </span>
    </button>
  );
});

export const HomeHeroCard = React.memo(function HomeHeroCard({
  theme,
  season = null,
  isPlaying,
  spectrum,
  getSpectrum,
  getWaveFrame,
  currentTrack,
  onQuickPlay,
  onOpenPlaylists,
}: HomeHeroCardProps) {
  const [hour, setHour] = useState<number>(12);
  const [greetingRipple, setGreetingRipple] = useState(0);

  useEffect(() => {
    const syncHour = () => setHour(new Date().getHours());
    syncHour();
    const iv = window.setInterval(syncHour, 60_000);
    return () => window.clearInterval(iv);
  }, []);

  const greetingInfo = useMemo(() => getTimeGreeting(hour), [hour]);
  const pixelGreeting = useMemo(() => buildPixelTextGrid(greetingInfo.title), [greetingInfo.title]);
  const greetingViewBox = useMemo(
    () => computePixelGridViewBox(pixelGreeting.width, pixelGreeting.height, 8),
    [pixelGreeting.width, pixelGreeting.height],
  );

  const isLight = theme === 'light';
  const isWinter = season === 'winter';
  const isAutumn = season === 'autumn';

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
      data-testid="home-hero-card"
      className={`relative rounded-3xl overflow-hidden border transition-colors ${
        isWinter
          ? isLight
            ? 'border-sky-200/80 bg-white/90 shadow-[0_12px_36px_rgba(2,132,199,0.07)]'
            : 'border-sky-400/25 bg-[#0e1626]/85 shadow-[0_20px_50px_rgba(2,132,199,0.16)]'
          : isAutumn
            ? isLight
              ? 'border-orange-200/80 bg-white/90 shadow-[0_12px_36px_rgba(234,88,12,0.07)]'
              : 'border-orange-400/25 bg-[#19120c]/85 shadow-[0_20px_50px_rgba(234,88,12,0.14)]'
            : isLight
              ? 'border-[var(--kova-glass-border)] bg-[var(--kova-surface)] shadow-[0_10px_34px_rgba(15,23,42,0.06)]'
              : 'border-[var(--kova-glass-border)] bg-[var(--kova-glass)] shadow-[0_18px_48px_rgba(0,0,0,0.22)]'
      }`}
    >
      {isWinter && <HeroWinterFrostStructure isLight={isLight} />}
      {isAutumn && <HeroAutumnFoliageStructure isLight={isLight} />}

      {/* Luminous Soft Ambient Wash */}
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
        <div
          className="absolute inset-0 opacity-75"
          style={{
            background: isWinter
              ? 'radial-gradient(circle at 86% 12%, rgba(56, 189, 248, 0.14), transparent 48%), radial-gradient(circle at 12% 88%, rgba(125, 211, 252, 0.08), transparent 50%)'
              : 'radial-gradient(circle at 86% 12%, var(--kova-glow-a), transparent 48%), radial-gradient(circle at 12% 88%, var(--kova-glow-b), transparent 50%)',
          }}
        />
      </div>

      {/* Live Amplitude-Synced Hero Music Wave (locked with Extended Player & Transport Deck) */}
      <ControllerAudioWaveBg
        isPlaying={isPlaying}
        getAudioBands={getSpectrum}
        getWaveFrame={getWaveFrame}
        variant="hero"
      />

      {/* Main Content */}
      <div className="relative z-10 p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-3.5 min-w-0 flex-1">
          {currentTrack && (
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[var(--kova-muted)] max-w-sm">
              <Disc3 className={`w-3.5 h-3.5 text-[var(--kova-signal)] shrink-0 ${isPlaying ? 'animate-spin' : ''}`} />
              <span className="truncate">
                {isPlaying ? 'Playing' : 'Ready to resume'}:{' '}
                <strong className="text-[var(--kova-text)] font-semibold">{currentTrack.title}</strong>
              </span>
            </div>
          )}

          <div
            className="w-full py-1 cursor-pointer"
            onClick={() => setGreetingRipple((r) => r + 1)}
          >
            <h1 className="sr-only">{greetingInfo.title}</h1>
            <motion.svg
              key={`${greetingInfo.title}-${greetingRipple}`}
              viewBox={greetingViewBox.viewBox}
              preserveAspectRatio="xMinYMid meet"
              className="w-full max-w-[490px] h-auto max-h-[38px] sm:max-h-[46px] text-[var(--kova-text)] overflow-visible"
              role="img"
              aria-label={greetingInfo.title}
              data-testid="pixel-greeting-svg"
              initial={{ opacity: 0.92 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.18 }}
            >
              {pixelGreeting.cells.map((cell, i) => (
                <rect
                  key={i}
                  x={cell.x * 10 + 1}
                  y={cell.y * 10 + 1}
                  width={8.0}
                  height={8.0}
                  rx={1.5}
                  fill="currentColor"
                />
              ))}
            </motion.svg>
          </div>

          <p className="text-xs sm:text-sm text-[var(--kova-muted)] max-w-lg leading-relaxed">
            {greetingInfo.subtitle}
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onQuickPlay}
              className="h-10 px-5 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-2 shadow-[0_8px_20px_var(--kova-glow-a)] hover:brightness-105 active:scale-95 transition cursor-pointer whitespace-nowrap"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-4 h-4 fill-current" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  {currentTrack ? 'Resume Listening' : 'Play XenoSong'}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenPlaylists}
              className="h-10 px-5 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)]/75 hover:bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)]/50 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-2 active:scale-95 transition cursor-pointer whitespace-nowrap"
            >
              Browse Playlists
            </button>
          </div>
        </div>

        {/* Compact Studio Visualizer & Cat Pod */}
        <div
          className={`w-full lg:w-auto shrink-0 rounded-2xl border p-4 flex items-end justify-between gap-5 ${
            isLight
              ? 'border-slate-900/10 bg-slate-900/92 text-[#f4f5fa] shadow-[0_12px_28px_rgba(15,23,42,0.12)]'
              : 'border-white/10 bg-black/45 text-[#f4f5fa] shadow-[0_14px_32px_rgba(0,0,0,0.36)]'
          }`}
        >
          <HeroSquareWaveCanvas
            isPlaying={isPlaying}
            spectrum={spectrum}
            getSpectrum={getSpectrum}
            getWaveFrame={getWaveFrame}
          />
          <HeroStudioCat isPlaying={isPlaying} getWaveFrame={getWaveFrame} />
        </div>
      </div>
    </motion.section>
  );
});
