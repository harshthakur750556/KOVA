'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Play, Pause, Disc3 } from 'lucide-react';
import type { SeasonId, ThemeMode, Track } from '@/lib/types';
import {
  buildPixelTextGrid,
  computePixelGridViewBox,
  getTimeGreeting,
} from '@/lib/pixel-hero';
import type { NekoCatState } from '@/lib/neko-cat';

import type { AudioWaveFrame } from '@/lib/audio-wave';
import {
  computeSmoothFactor,
  createFrameStepDownGuard,
  getCachedSignalTheme,
  getInitialMotionTier,
  subscribeThemeChange,
} from '@/lib/motion-tier';
import { ControllerAudioWaveBg } from './ControllerAudioWaveBg';
import { NekoHeroCat } from './NekoHeroCat';

interface HomeHeroCardProps {
  theme: ThemeMode;
  season?: SeasonId | null;
  isPlaying: boolean;
  isBuffering?: boolean;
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
  isLight,
  spectrum,
  getSpectrum,
  getWaveFrame,
}: {
  isPlaying: boolean;
  isLight: boolean;
  spectrum: number[];
  getSpectrum?: (cols: number) => number[];
  getWaveFrame?: (bars?: number) => AudioWaveFrame;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isPlayingRef = useRef(isPlaying);
  const isLightRef = useRef(isLight);
  const spectrumRef = useRef(spectrum);
  const getSpectrumRef = useRef(getSpectrum);
  const getWaveFrameRef = useRef(getWaveFrame);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    isLightRef.current = isLight;
  }, [isLight]);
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

      const ink = isLightRef.current ? '#0f172a' : '#ffffff';
      const activeBar = isLightRef.current ? '#1e293b' : '#e6e8f0';

      // Batch dim background dot grid once
      ctx.fillStyle = ink;
      ctx.globalAlpha = isLightRef.current ? 0.08 : 0.07;
      for (let col = 0; col < WAVE_COLS; col++) {
        const x = col * stepX;
        for (let rowIdx = 1; rowIdx < WAVE_ROWS; rowIdx++) {
          ctx.fillRect(x, cssH - (rowIdx + 1) * stepY, sq, sq);
        }
      }

      // Draw baseline resting row
      ctx.globalAlpha = isLightRef.current ? 0.22 : 0.2;
      const baseY = cssH - stepY;
      for (let col = 0; col < WAVE_COLS; col++) {
        ctx.fillRect(col * stepX, baseY, sq, sq);
      }

      // Draw active body squares in one pass, then signal peaks in one pass
      const levels = new Int8Array(WAVE_COLS);
      ctx.fillStyle = activeBar;
      ctx.globalAlpha = isLightRef.current ? 0.78 : 0.86;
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
  }, [isPlaying, isLight]);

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

export const HomeHeroCard = React.memo(function HomeHeroCard({
  theme,
  season = null,
  isPlaying,
  isBuffering = false,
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
  const catState: NekoCatState = isBuffering ? 'buffering' : isPlaying ? 'playing' : 'idle';

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
      data-testid="home-hero-card"
      className={`relative rounded-3xl overflow-visible border transition-colors ${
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
      {/* Clipped inner backdrop layer so outer banner can stay overflow-visible for the cat's dangling tail */}
      <div aria-hidden="true" className="absolute inset-0 rounded-3xl overflow-hidden pointer-events-none">
        {isWinter && <HeroWinterFrostStructure isLight={isLight} />}
        {isAutumn && <HeroAutumnFoliageStructure isLight={isLight} />}

        <div
          className="absolute inset-0 opacity-75"
          style={{
            background: isWinter
              ? 'radial-gradient(circle at 86% 12%, rgba(56, 189, 248, 0.14), transparent 48%), radial-gradient(circle at 12% 88%, rgba(125, 211, 252, 0.08), transparent 50%)'
              : 'radial-gradient(circle at 86% 12%, var(--kova-glow-a), transparent 48%), radial-gradient(circle at 12% 88%, var(--kova-glow-b), transparent 50%)',
          }}
        />

        {/* Live Amplitude-Synced Hero Music Wave */}
        <ControllerAudioWaveBg
          isPlaying={isPlaying}
          getAudioBands={getSpectrum}
          getWaveFrame={getWaveFrame}
          variant="hero"
        />
      </div>

      {/* Main Content */}
      <div className="relative z-10 px-5 pt-5 pb-0 sm:px-7 sm:pt-7 flex flex-col lg:flex-row lg:items-stretch justify-between gap-4 lg:gap-6">
        <div className="space-y-3.5 min-w-0 flex-1 pb-2 lg:pb-7 flex flex-col justify-center">
          {currentTrack && (
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[var(--kova-muted)] max-w-sm">
              <Disc3 className={`w-3.5 h-3.5 text-[var(--kova-signal)] shrink-0 ${isPlaying ? 'animate-spin' : ''}`} />
              <span className="truncate">
                {isBuffering ? 'Buffering' : isPlaying ? 'Playing' : 'Ready to resume'}:{' '}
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

        {/* Seamless Visualizer & Animated Neko Pixel Cat (paws flush on banner edge, tail overhangs below) */}
        <div className="w-full lg:w-[224px] shrink-0 flex flex-row lg:flex-col items-end justify-between gap-2 lg:gap-1">
          <div className="pb-5 lg:pb-0 lg:self-end lg:pr-2">
            <HeroSquareWaveCanvas
              isPlaying={isPlaying}
              isLight={isLight}
              spectrum={spectrum}
              getSpectrum={getSpectrum}
              getWaveFrame={getWaveFrame}
            />
          </div>
          <NekoHeroCat theme={theme} catState={catState} getWaveFrame={getWaveFrame} />
        </div>
      </div>
    </motion.section>
  );
});
