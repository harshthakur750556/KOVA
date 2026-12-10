'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { startFrameLoop } from '@/lib/perf-profile';
import { usePerfFlags } from './PerfProvider';
import { Play, Pause, Disc3 } from 'lucide-react';
import type { SeasonId, ThemeMode, Track } from '@/lib/types';
import {
  buildPixelTextGrid,
  CAT_ANIMATION_MODES,
  computePixelGridViewBox,
  getNextCatAnimationMode,
  getTimeGreeting,
  selectCatPoseGrid,
  type CatAnimationMode,
} from '@/lib/pixel-hero';

import type { AudioWaveFrame } from '@/lib/audio-wave';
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
      className="kova-hero-art pointer-events-none select-none absolute inset-0 overflow-hidden z-[1]"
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
      className="kova-hero-art pointer-events-none select-none absolute inset-0 overflow-hidden z-[1]"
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
  const { visualizers, capFps } = usePerfFlags();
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

    const heights = Array.from({ length: WAVE_COLS }, (_, i) => 2 + Math.sin(i * 0.45) * 1.2);
    let tick = 0;
    let lastDraw = 0;
    let lastIdleDraw = 0;
    let lastSignalCheck = 0;
    let cachedSignal = '#ff6229';

    const drawStep = (staticFrame = false) => {
      // getComputedStyle forces a style recalculation; reading it on every frame
      // was pure waste because the accent colour only changes on theme switch.
      const now = performance.now();
      if (now - lastSignalCheck > 800) {
        lastSignalCheck = now;
        const val = getComputedStyle(document.documentElement).getPropertyValue('--kova-signal').trim();
        if (val) cachedSignal = val;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = 120;
      const cssH = 56;
      if (canvas.width !== cssW * dpr || canvas.height !== cssH * dpr) {
        canvas.width = cssW * dpr;
        canvas.height = cssH * dpr;
      }

      tick += 1;
      const playing = isPlayingRef.current;
      const frame = getWaveFrameRef.current?.(WAVE_COLS);
      const spec = frame
        ? frame.bands
        : playing && getSpectrumRef.current
          ? getSpectrumRef.current(WAVE_COLS)
          : spectrumRef.current;
      const ampScale = frame && playing ? 0.72 + frame.amplitude * 0.52 : 1.0;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      const sq = 4;
      const stepX = 6;
      const stepY = 5.4;

      for (let col = 0; col < WAVE_COLS; col++) {
        let target: number;
        if (staticFrame) {
          // Frozen meters get a symmetric idle envelope rather than whatever
          // random phase the animation happened to be at when it was stopped.
          const env = 0.3 + 0.7 * Math.sin(((col + 0.5) / WAVE_COLS) * Math.PI);
          target = Math.max(1.4, Math.min(WAVE_ROWS - 1, env * WAVE_ROWS * 0.9));
        } else if (playing && spec.length > 0) {
          const s = spec[col % spec.length] ?? 0.3;
          target = Math.max(1.2, Math.min(WAVE_ROWS, s * ampScale * WAVE_ROWS * 1.05));
        } else {
          const phase = frame ? frame.phase : tick * 0.18;
          const wave = (Math.sin(phase + col * 0.45) + 1) * 0.5;
          const env = 0.35 + 0.65 * Math.sin(((col + 0.5) / WAVE_COLS) * Math.PI);
          target = Math.max(1.2, Math.min(WAVE_ROWS - 2, wave * env * WAVE_ROWS));
        }
        heights[col] += (target - heights[col]) * 0.38;
        const level = Math.max(1, Math.min(WAVE_ROWS, Math.round(heights[col])));
        const x = col * stepX;

        for (let rowIdx = 0; rowIdx < WAVE_ROWS; rowIdx++) {
          const y = cssH - (rowIdx + 1) * stepY;
          if (rowIdx === level - 1) {
            ctx.fillStyle = cachedSignal;
            ctx.globalAlpha = 1;
          } else if (rowIdx < level) {
            ctx.fillStyle = '#e6e8f0';
            ctx.globalAlpha = 0.82;
          } else {
            ctx.fillStyle = '#ffffff';
            ctx.globalAlpha = 0.08;
          }
          ctx.beginPath();
          ctx.roundRect(x, y, sq, sq, 1);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };

    const loop = (now: number) => {
      if (!isPlayingRef.current) {
        // Idle: a slow shimmer every half second is the same picture, ~12x cheaper.
        if (now - lastIdleDraw < 500) return;
        lastIdleDraw = now;
      } else if (now - lastDraw < 36) {
        return;
      }
      lastDraw = now;
      drawStep();
    };

    // Static mode: paint one settled frame and stop — no rAF, same silhouette.
    if (!visualizers) {
      drawStep(true);
      return;
    }
    drawStep();
    const handle = startFrameLoop({ fps: capFps ? 30 : 60, element: canvas, onFrame: loop });
    return () => handle.stop();
  }, [isPlaying, visualizers, capFps]);

  return (
    <div data-testid="square-wave-visualizer" className="w-[120px] h-[56px]" aria-hidden="true">
      <canvas ref={canvasRef} data-live={visualizers ? 'on' : 'static'} className="w-full h-full block" />
    </div>
  );
});

const HeroStudioCat = React.memo(function HeroStudioCat({ isPlaying }: { isPlaying: boolean }) {
  const [catFrame, setCatFrame] = useState(0);
  const [catBlink, setCatBlink] = useState(false);
  const [catMode, setCatMode] = useState<CatAnimationMode>('dancing');
  const [catHopPulse, setCatHopPulse] = useState(0);

  useEffect(() => {
    const iv = window.setInterval(
      () => {
        setCatFrame((f) => f + 1);
        setCatBlink((prev) => !prev && Math.random() < 0.2);
      },
      isPlaying ? 380 : 540,
    );
    return () => window.clearInterval(iv);
  }, [isPlaying]);

  useEffect(() => {
    const iv = window.setInterval(() => {
      setCatMode((prev) => getNextCatAnimationMode(prev));
      setCatHopPulse((p) => p + 1);
    }, 6000);
    return () => window.clearInterval(iv);
  }, []);

  const catGrid = useMemo(() => selectCatPoseGrid(catMode, catFrame), [catMode, catFrame]);
  const catModeLabel = CAT_ANIMATION_MODES.find((m) => m.id === catMode)?.label || 'Dancing';

  const ballStep = catFrame % 4;
  const ballX = catMode === 'ball_play' ? [108, 122, 115, 102][ballStep] : 114;
  const ballY = catMode === 'ball_play' ? [82, 46, 98, 60][ballStep] : 96;

  return (
    <button
      type="button"
      data-testid="cat-mode-button"
      data-cat-mode={catMode}
      onClick={() => {
        setCatMode((prev) => getNextCatAnimationMode(prev));
        setCatHopPulse((p) => p + 1);
      }}
      aria-label={`Studio Cat animation: ${catModeLabel}`}
      title={`Tap to switch cat animation (${catModeLabel})`}
      className="flex flex-col items-center gap-1 shrink-0 cursor-pointer group focus:outline-none"
    >
      <motion.svg
        key={catHopPulse}
        viewBox="0 -14 146 134"
        className="w-[74px] h-[64px] sm:w-[82px] sm:h-[70px] overflow-visible"
        role="img"
        aria-label={`Studio white cat (${catModeLabel})`}
        data-testid="square-white-cat"
        animate={{ y: catFrame % 2 === 0 ? -4 : 0 }}
        whileHover={{ y: -5, scale: 1.05 }}
        transition={{ type: 'spring', stiffness: 320, damping: 18 }}
      >
        {catGrid.map((rowStr, rIdx) =>
          rowStr.split('').map((cell, cIdx) => {
            if (cell === '.') return null;
            let fill = '#ffffff';
            if (cell === 'E') fill = catBlink ? '#ffffff' : '#111116';
            else if (cell === 'H' || cell === 'N') fill = 'var(--kova-signal)';
            else if (cell === 'S') fill = '#d9d8d2';
            return (
              <rect
                key={`${rIdx}-${cIdx}`}
                x={cIdx * 10 + 2.1}
                y={rIdx * 10 + 2.1}
                width={5.8}
                height={5.8}
                rx={1.0}
                fill={fill}
              />
            );
          }),
        )}
        {catMode === 'ball_play' && (
          <g>
            <rect x={ballX} y={ballY} width={6} height={6} rx={1} fill="var(--kova-signal)" />
            <rect x={ballX + 7} y={ballY + 7} width={6} height={6} rx={1} fill="var(--kova-signal)" />
          </g>
        )}
      </motion.svg>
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
      <div aria-hidden="true" className="kova-hero-art absolute inset-0 pointer-events-none">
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
            <span className="kova-skin-heading">{greetingInfo.title}</span>
            <motion.svg
              key={`${greetingInfo.title}-${greetingRipple}`}
              viewBox={greetingViewBox.viewBox}
              preserveAspectRatio="xMinYMid meet"
              className="kova-hero-pixel w-full max-w-[490px] h-auto max-h-[38px] sm:max-h-[46px] text-[var(--kova-text)] overflow-visible"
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
          className={`kova-hero-art w-full lg:w-auto shrink-0 rounded-2xl border p-4 flex items-end justify-between gap-5 ${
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
          <HeroStudioCat isPlaying={isPlaying} />
        </div>
      </div>
    </motion.section>
  );
});
