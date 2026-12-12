'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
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

    const heights = Array.from({ length: WAVE_COLS }, () => 0);
    let rafId = 0;
    let lastDraw = 0;
    let cachedSignal = '#ff6229';

    const drawStep = (): boolean => {
      const val = getComputedStyle(document.documentElement).getPropertyValue('--kova-signal').trim();
      if (val) cachedSignal = val;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = 120;
      const cssH = 56;
      if (canvas.width !== cssW * dpr || canvas.height !== cssH * dpr) {
        canvas.width = cssW * dpr;
        canvas.height = cssH * dpr;
      }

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

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      const sq = 4;
      const stepX = 6;
      const stepY = 5.4;
      let stillMoving = false;

      for (let col = 0; col < WAVE_COLS; col++) {
        let target = 0;
        if (playing && liveAmp > 0.01 && spec.length > 0) {
          const bandVal = Math.max(0, Math.min(1, spec[col % spec.length] ?? 0));
          // Strictly driven by real playing audio amplitude & band energy (zero self-oscillation)
          const shaped = Math.pow(bandVal, 0.85) * (0.45 + liveAmp * 0.95);
          target = Math.max(0, Math.min(WAVE_ROWS, shaped * WAVE_ROWS));
        }

        const rate = target > heights[col] ? 0.55 : 0.24;
        heights[col] += (target - heights[col]) * rate;
        if (heights[col] < 0.04) heights[col] = 0;
        if (heights[col] > 0.04) stillMoving = true;

        const level = Math.max(0, Math.min(WAVE_ROWS, Math.round(heights[col])));
        const x = col * stepX;

        for (let rowIdx = 0; rowIdx < WAVE_ROWS; rowIdx++) {
          const y = cssH - (rowIdx + 1) * stepY;
          if (level > 0 && rowIdx === level - 1) {
            ctx.fillStyle = cachedSignal;
            ctx.globalAlpha = 1;
          } else if (rowIdx < level) {
            ctx.fillStyle = '#e6e8f0';
            ctx.globalAlpha = 0.84;
          } else if (rowIdx === 0 && level === 0) {
            // Subtle resting baseline dots when music is paused or silent
            ctx.fillStyle = '#ffffff';
            ctx.globalAlpha = 0.2;
          } else {
            ctx.fillStyle = '#ffffff';
            ctx.globalAlpha = 0.07;
          }
          ctx.beginPath();
          ctx.roundRect(x, y, sq, sq, 1);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      return stillMoving;
    };

    const loop = (now: number) => {
      if (now - lastDraw >= 32) {
        lastDraw = now;
        const moving = drawStep();
        if (!isPlayingRef.current && !moving) {
          rafId = 0;
          return;
        }
      }
      rafId = window.requestAnimationFrame(loop);
    };

    const initiallyMoving = drawStep();
    if (isPlayingRef.current || initiallyMoving) {
      rafId = window.requestAnimationFrame(loop);
    }

    return () => {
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

const HeroStudioCat = React.memo(function HeroStudioCat({
  isPlaying,
  getWaveFrame,
}: {
  isPlaying: boolean;
  getWaveFrame?: (bars?: number) => AudioWaveFrame;
}) {
  const [catFrame, setCatFrame] = useState(0);
  const [catMode, setCatMode] = useState<CatAnimationMode>('dancing');
  const [audioMotion, setAudioMotion] = useState<{
    amp: number;
    bass: number;
    mid: number;
    treble: number;
  }>({ amp: 0, bass: 0, mid: 0, treble: 0 });

  const isPlayingRef = useRef(isPlaying);
  const getWaveFrameRef = useRef(getWaveFrame);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    getWaveFrameRef.current = getWaveFrame;
  }, [getWaveFrame]);

  // Cats react STRICTLY to live playing music amplitude & bass/treble transients (never move on their own!)
  useEffect(() => {
    if (!isPlaying) {
      const resetId = window.requestAnimationFrame(() => {
        setAudioMotion({ amp: 0, bass: 0, mid: 0, treble: 0 });
        setCatFrame(0);
      });
      return () => window.cancelAnimationFrame(resetId);
    }

    let rafId = 0;
    let smoothAmp = 0;
    let smoothBass = 0;
    let smoothMid = 0;
    let smoothTreble = 0;
    let avgEnergy = 0.12;
    let lastBeatStepAt = 0;
    let lastUiCommit = 0;

    const tick = (now: number) => {
      if (!isPlayingRef.current) return;
      const frame = getWaveFrameRef.current?.(16);
      const rawAmp = frame && frame.isPlaying ? frame.amplitude : 0;
      const rawBass = frame && frame.isPlaying ? frame.bass : 0;
      const rawMid = frame && frame.isPlaying ? frame.mid : 0;
      const rawTreble = frame && frame.isPlaying ? frame.treble : 0;

      smoothAmp += (rawAmp - smoothAmp) * (rawAmp > smoothAmp ? 0.52 : 0.22);
      smoothBass += (rawBass - smoothBass) * (rawBass > smoothBass ? 0.56 : 0.22);
      smoothMid += (rawMid - smoothMid) * (rawMid > smoothMid ? 0.48 : 0.22);
      smoothTreble += (rawTreble - smoothTreble) * (rawTreble > smoothTreble ? 0.5 : 0.22);
      avgEnergy = avgEnergy * 0.94 + rawBass * 0.06;

      // Advance pose step ONLY when real music energy / beat hits above threshold
      const isBeatTransient =
        rawAmp > 0.06 &&
        (rawBass > avgEnergy * 1.18 + 0.05 || rawAmp > 0.36) &&
        now - lastBeatStepAt >= 200;
      if (isBeatTransient) {
        lastBeatStepAt = now;
        setCatFrame((f) => f + 1);
      }

      if (now - lastUiCommit >= 40) {
        lastUiCommit = now;
        setAudioMotion({
          amp: smoothAmp < 0.01 ? 0 : smoothAmp,
          bass: smoothBass < 0.01 ? 0 : smoothBass,
          mid: smoothMid < 0.01 ? 0 : smoothMid,
          treble: smoothTreble < 0.01 ? 0 : smoothTreble,
        });
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying]);

  const active = isPlaying && audioMotion.amp > 0.015;
  const mainGrid = useMemo(
    () => (active ? selectCatPoseGrid(catMode, catFrame) : selectCatPoseGrid('tail_groove', 0)),
    [active, catMode, catFrame],
  );
  const companionGrid = useMemo(
    () => (active ? selectCatPoseGrid(catMode, catFrame + 1) : selectCatPoseGrid('tail_groove', 0)),
    [active, catMode, catFrame],
  );
  const catModeLabel = CAT_ANIMATION_MODES.find((m) => m.id === catMode)?.label || 'Dancing';

  const mainLiftY = active ? -Math.min(13, audioMotion.amp * 14 + audioMotion.bass * 4) : 0;
  const mainScale = active ? 1 + Math.min(0.1, audioMotion.bass * 0.11) : 1;
  const mainRotate = active ? (catFrame % 2 === 0 ? 1 : -1) * Math.min(5.5, audioMotion.bass * 6) : 0;

  const companionLiftY = active ? -Math.min(11, audioMotion.mid * 11 + audioMotion.treble * 4) : 0;
  const companionScale = active ? 1 + Math.min(0.09, audioMotion.treble * 0.1) : 1;
  const companionRotate = active ? (catFrame % 2 === 0 ? -1 : 1) * Math.min(5, audioMotion.treble * 5.5) : 0;

  const ballStep = catFrame % 4;
  const ballX = catMode === 'ball_play' && active ? [108, 122, 115, 102][ballStep] : 114;
  const ballY =
    catMode === 'ball_play' && active
      ? Math.max(24, 96 - Math.round(audioMotion.amp * 64))
      : 96;

  return (
    <button
      type="button"
      data-testid="cat-mode-button"
      data-cat-mode={catMode}
      data-audio-reactive="true"
      data-audio-active={active ? 'true' : 'false'}
      onClick={() => setCatMode((prev) => getNextCatAnimationMode(prev))}
      aria-label={`Studio Cats animation: ${catModeLabel}`}
      title={`Tap to switch cat reaction style (${catModeLabel})`}
      className="flex items-end gap-1.5 shrink-0 cursor-pointer group focus:outline-none"
    >
      {/* Main Studio White Cat (reacts to Bass + Amplitude) */}
      <svg
        viewBox="0 -14 146 134"
        className="w-[68px] h-[58px] sm:w-[76px] sm:h-[66px] overflow-visible"
        style={{
          transform: `translate3d(0, ${mainLiftY.toFixed(1)}px, 0) scale(${mainScale.toFixed(3)}) rotate(${mainRotate.toFixed(1)}deg)`,
          transformOrigin: 'center bottom',
          transition: active ? 'transform 55ms linear' : 'transform 220ms ease-out',
        }}
        role="img"
        aria-label={`Studio white cat (${catModeLabel})`}
        data-testid="square-white-cat"
      >
        {mainGrid.map((rowStr, rIdx) =>
          rowStr.split('').map((cell, cIdx) => {
            if (cell === '.') return null;
            let fill = '#ffffff';
            if (cell === 'E') fill = '#111116';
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
      </svg>

      {/* Companion Studio Kitten (reacts to Mid + Treble) */}
      <svg
        viewBox="0 -14 146 134"
        className="w-[46px] h-[40px] sm:w-[52px] sm:h-[46px] overflow-visible -ml-2"
        style={{
          transform: `translate3d(0, ${companionLiftY.toFixed(1)}px, 0) scale(${companionScale.toFixed(3)}) rotate(${companionRotate.toFixed(1)}deg) scaleX(-1)`,
          transformOrigin: 'center bottom',
          transition: active ? 'transform 55ms linear' : 'transform 220ms ease-out',
        }}
        role="img"
        aria-label={`Companion studio kitten (${catModeLabel})`}
        data-testid="square-companion-cat"
      >
        {companionGrid.map((rowStr, rIdx) =>
          rowStr.split('').map((cell, cIdx) => {
            if (cell === '.') return null;
            let fill = '#fde68a';
            if (cell === 'E') fill = '#111116';
            else if (cell === 'H' || cell === 'N') fill = 'var(--kova-signal)';
            else if (cell === 'S') fill = '#f59e0b';
            return (
              <rect
                key={`c-${rIdx}-${cIdx}`}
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
      </svg>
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
