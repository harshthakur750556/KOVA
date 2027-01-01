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
  batterySaver?: boolean;
  onQuickPlay: () => void;
  onOpenPlaylists: () => void;
}

import { WinterSnowCap } from './WinterSnowCap';

const WAVE_SAMPLES = 44;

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

/**
 * Fluid organic multi-ribbon waveform visualizer synced directly to live audio energy & bands.
 * Matte white + restrained warm orange crests (zero square boxes, zero neon glow).
 */
const HeroFluidWaveCanvas = React.memo(function HeroFluidWaveCanvas({
  isPlaying,
  isLight,
  batterySaver = false,
  spectrum,
  getSpectrum,
  getWaveFrame,
}: {
  isPlaying: boolean;
  isLight: boolean;
  batterySaver?: boolean;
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

    const smoothBands = new Float32Array(WAVE_SAMPLES);
    let smoothAmp = 0;
    let smoothBass = 0;
    let smoothMid = 0;
    let smoothTreble = 0;

    const stepGuard = createFrameStepDownGuard({
      slowThresholdMs: 28,
      consecutiveLimit: 16,
      initialLite: getInitialMotionTier() === 'lite',
    });

    const cssW = 196;
    const cssH = 72;
    const dpr = Math.min(window.devicePixelRatio || 1, stepGuard.isLite() ? 1.0 : 2.0);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;
    let lastDraw = 0;
    let lastNow = performance.now();
    let phase = 0;
    let cachedSignal = getCachedSignalTheme().signal;
    const unsubTheme = subscribeThemeChange(() => {
      cachedSignal = getCachedSignalTheme().signal;
    });

    const drawRibbon = (
      points: Array<{ x: number; y: number }>,
      centerY: number,
      strokeStyle: string | CanvasGradient,
      fillStyle: string | CanvasGradient | null,
      lineWidth: number,
      alpha: number,
    ) => {
      if (points.length < 2) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length - 1; i++) {
        const mx = (points[i].x + points[i + 1].x) * 0.5;
        const my = (points[i].y + points[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(points[i].x, points[i].y, mx, my);
      }
      const last = points[points.length - 1];
      ctx.lineTo(last.x, last.y);

      if (fillStyle) {
        ctx.lineTo(cssW, centerY);
        ctx.lineTo(0, centerY);
        ctx.closePath();
        ctx.fillStyle = fillStyle;
        ctx.fill();

        // Crisp stroke strictly along the wave curve itself
        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);
        for (let i = 1; i < points.length - 1; i++) {
          const mx = (points[i].x + points[i + 1].x) * 0.5;
          const my = (points[i].y + points[i + 1].y) * 0.5;
          ctx.quadraticCurveTo(points[i].x, points[i].y, mx, my);
        }
        ctx.lineTo(last.x, last.y);
      }

      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
    };

    const drawStep = (dtSec: number): boolean => {
      const playing = isPlayingRef.current;
      const frame = playing ? getWaveFrameRef.current?.(WAVE_SAMPLES) : undefined;
      const spec =
        playing && frame
          ? frame.bands
          : playing && getSpectrumRef.current
            ? getSpectrumRef.current(WAVE_SAMPLES)
            : playing
              ? spectrumRef.current
              : [];

      const targetAmp = playing ? Math.max(0.18, Math.min(1, frame ? frame.amplitude * 1.25 : 0.42)) : 0;
      const targetBass = playing ? Math.min(1, (frame ? frame.bass : targetAmp * 0.9) * 1.35) : 0;
      const targetMid = playing ? Math.min(1, (frame ? frame.mid : targetAmp * 0.72) * 1.25) : 0;
      const targetTreble = playing ? Math.min(1, (frame ? frame.treble : targetAmp * 0.55) * 1.3) : 0;

      // Crisp elastic attack / silky decay so kicks and vocals pop right in sync!
      const upRate = computeSmoothFactor(0.46, dtSec);
      const downRate = computeSmoothFactor(0.14, dtSec);

      smoothAmp += (targetAmp - smoothAmp) * (targetAmp > smoothAmp ? upRate : downRate);
      smoothBass += (targetBass - smoothBass) * (targetBass > smoothBass ? upRate : downRate);
      smoothMid += (targetMid - smoothMid) * (targetMid > smoothMid ? upRate : downRate);
      smoothTreble += (targetTreble - smoothTreble) * (targetTreble > smoothTreble ? upRate : downRate);

      // Phase follows live song clock/BPM when playing, gentle ambient breathing when paused
      phase += dtSec * (playing ? 3.8 + smoothAmp * 6.4 + smoothBass * 3.2 : 0.72);
      const liveWave = playing && frame?.waveform ? frame.waveform : [];

      for (let i = 0; i < WAVE_SAMPLES; i++) {
        const srcIdx = spec.length > 0 ? Math.min(spec.length - 1, Math.floor((i / WAVE_SAMPLES) * spec.length)) : 0;
        const raw = playing && spec.length > 0 ? Math.max(0, Math.min(1, spec[srcIdx] ?? 0)) : 0;
        const shaped = Math.pow(raw, 0.76) * (0.65 + smoothAmp * 0.85);
        const rate = shaped > smoothBands[i] ? upRate : downRate;
        smoothBands[i] += (shaped - smoothBands[i]) * rate;
      }

      ctx.clearRect(0, 0, cssW, cssH);

      const centerY = cssH * 0.52;
      const maxH = cssH * 0.46;
      const light = isLightRef.current;
      const accentColor = cachedSignal || '#e86f3f';

      // Gradient stroke that melts softly at left & right edges like studio sculpture
      const orangeStroke = ctx.createLinearGradient(0, 0, cssW, 0);
      orangeStroke.addColorStop(0, 'rgba(232, 111, 63, 0.0)');
      orangeStroke.addColorStop(0.16, accentColor);
      orangeStroke.addColorStop(0.5, light ? '#c2552d' : '#ff986b');
      orangeStroke.addColorStop(0.84, accentColor);
      orangeStroke.addColorStop(1, 'rgba(232, 111, 63, 0.0)');

      const whiteStroke = ctx.createLinearGradient(0, 0, cssW, 0);
      whiteStroke.addColorStop(0, 'rgba(255,255,255,0)');
      whiteStroke.addColorStop(0.18, light ? 'rgba(20,20,19,0.52)' : 'rgba(245,244,240,0.68)');
      whiteStroke.addColorStop(0.5, light ? 'rgba(20,20,19,0.88)' : 'rgba(255,255,255,0.94)');
      whiteStroke.addColorStop(0.82, light ? 'rgba(20,20,19,0.52)' : 'rgba(245,244,240,0.68)');
      whiteStroke.addColorStop(1, 'rgba(255,255,255,0)');

      const fillWarmTop = ctx.createLinearGradient(0, centerY - maxH, 0, centerY);
      fillWarmTop.addColorStop(0, playing ? 'rgba(232, 111, 63, 0.42)' : 'rgba(232, 111, 63, 0.14)');
      fillWarmTop.addColorStop(1, 'rgba(232, 111, 63, 0.0)');

      const fillWarmBottom = ctx.createLinearGradient(0, centerY, 0, centerY + maxH * 0.92);
      fillWarmBottom.addColorStop(0, light ? 'rgba(20, 20, 19, 0.12)' : 'rgba(245, 244, 240, 0.18)');
      fillWarmBottom.addColorStop(1, 'rgba(245, 244, 240, 0.0)');

      const silkA: Array<{ x: number; y: number }> = [];
      const silkB: Array<{ x: number; y: number }> = [];
      const silkC: Array<{ x: number; y: number }> = [];
      const silkD: Array<{ x: number; y: number }> = [];

      // Distinct dynamic contrast: calm delicate idle curve vs energetic song-synced crests
      const idleScale = 0.18;
      const liveScale = Math.max(0.28, smoothAmp * 0.95 + 0.18);
      const energyScale = playing ? liveScale : idleScale;

      for (let i = 0; i < WAVE_SAMPLES; i++) {
        const t = i / (WAVE_SAMPLES - 1);
        const x = t * cssW;
        // Smooth Gaussian envelope so both edges taper organically to zero
        const d = (t - 0.5) * 2;
        const env = Math.pow(Math.max(0, 1 - d * d), 1.25);
        // Mirror frequency energy symmetrically from center outward for sculptural balance
        const symIdx = Math.min(
          WAVE_SAMPLES - 1,
          Math.floor(Math.abs(t - 0.5) * 2 * (WAVE_SAMPLES - 1)),
        );
        const band = smoothBands[symIdx];
        const wfIdx = liveWave.length > 0 ? Math.min(liveWave.length - 1, Math.floor(t * liveWave.length)) : 0;
        const wfSample = liveWave.length > 0 ? liveWave[wfIdx] || 0 : 0;

        const carrierA =
          Math.sin(t * Math.PI * 2.8 - phase * 1.15) * (0.48 + smoothBass * 0.85) +
          Math.sin(t * Math.PI * 5.6 + phase * 0.85) * (0.18 + smoothMid * 0.45);
        const primary = playing
          ? carrierA * 0.58 + band * 1.45 + wfSample * 0.65
          : Math.sin(t * Math.PI * 2.2 - phase) * 0.72;

        const carrierB =
          Math.sin(t * Math.PI * 3.4 - phase * 0.9 + 1.4) * (0.42 + smoothMid * 0.72) +
          Math.cos(t * Math.PI * 6.4 - phase * 1.35) * (0.15 + smoothTreble * 0.48);
        const secondary = playing
          ? carrierB * 0.62 + band * 1.12 - wfSample * 0.45
          : Math.cos(t * Math.PI * 2.6 + phase * 0.7) * 0.55;

        const tertiary =
          Math.cos(t * Math.PI * 2.4 + phase * 0.72 - 0.5) * (0.35 + smoothTreble * 0.82);

        const hA = Math.max(-maxH * 0.98, Math.min(maxH * 0.98, primary * maxH * 0.78 * energyScale * env));
        const hB = Math.max(-maxH * 0.92, Math.min(maxH * 0.92, secondary * maxH * 0.66 * energyScale * env));
        const hC = Math.max(-maxH * 0.85, Math.min(maxH * 0.85, tertiary * maxH * 0.54 * energyScale * env));

        silkA.push({ x, y: centerY - hA });
        silkB.push({ x, y: centerY + hB });
        silkC.push({ x, y: centerY - hB * 0.7 - hC * 0.32 });
        silkD.push({ x, y: centerY + hC * 0.85 });
      }

      // Layer 1: translucent warm mirror echo
      drawRibbon(silkD, centerY, whiteStroke, null, 0.95, playing ? 0.42 : 0.22);
      // Layer 2: back cream harmonic ribbon
      drawRibbon(silkC, centerY, whiteStroke, null, 1.35, playing ? 0.66 : 0.34);
      // Layer 3: lower organic translucent veil
      drawRibbon(silkB, centerY, whiteStroke, fillWarmBottom, 1.5, playing ? 0.82 : 0.42);
      // Layer 4: primary designer warm terracotta-orange acoustic ribbon
      drawRibbon(silkA, centerY, orangeStroke, fillWarmTop, playing ? 2.4 : 1.9, playing ? 1 : 0.76);

      return true;
    };

    let inView = true;
    const isCoarseMobile =
      window.matchMedia?.('(pointer: coarse)').matches ||
      /Android|iPhone|iPad|iPod|Mobile|wv|Capacitor/i.test(navigator.userAgent || '');

    const loop = (now: number) => {
      if (document.hidden || !inView || !isPlayingRef.current) {
        rafId = 0;
        return;
      }
      const minGap = isCoarseMobile || stepGuard.isLite() ? 33 : 16;
      if (now - lastDraw >= minGap) {
        const dtSec = Math.min(0.06, Math.max(0.001, (now - lastNow) / 1000));
        lastNow = now;
        lastDraw = now;
        const start = performance.now();
        drawStep(dtSec);
        stepGuard.recordFrameDuration(performance.now() - start);
      }
      rafId = window.requestAnimationFrame(loop);
    };

    const startLoop = () => {
      if (!rafId && !document.hidden && inView && isPlayingRef.current && !batterySaver) {
        lastNow = performance.now();
        rafId = window.requestAnimationFrame(loop);
      }
    };

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              inView = Boolean(entries[0]?.isIntersecting);
              if (inView) startLoop();
            },
            { threshold: 0.01 },
          )
        : null;
    io?.observe(canvas);

    const onVisibility = () => {
      if (!document.hidden && inView && isPlayingRef.current && !batterySaver) startLoop();
    };
    document.addEventListener('visibilitychange', onVisibility);

    drawStep(1 / 60);
    if (!batterySaver && isPlaying) {
      startLoop();
    }

    return () => {
      unsubTheme();
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying, isLight, batterySaver]);

  return (
    <div
      data-testid="fluid-wave-visualizer"
      data-audio-reactive="true"
      data-audio-active={isPlaying ? 'true' : 'false'}
      className="w-[196px] h-[72px]"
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
  batterySaver = false,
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
  const isAutumn = season === 'autumn';
  const catState: NekoCatState = isBuffering ? 'buffering' : isPlaying ? 'playing' : 'idle';

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
      data-testid="home-hero-card"
      className={`kova-preserve-theme relative rounded-3xl overflow-visible border backdrop-blur-2xl transition-colors ${
        isAutumn
          ? isLight
            ? 'border-orange-200/80 bg-white/62 shadow-[0_12px_36px_rgba(234,88,12,0.08)]'
            : 'border-orange-400/25 bg-[#19120c]/55 shadow-[0_20px_50px_rgba(234,88,12,0.16)]'
          : isLight
            ? 'border-white/75 bg-white/58 shadow-[0_14px_40px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,0.8)]'
            : 'border-white/[0.14] bg-white/[0.07] shadow-[0_20px_54px_rgba(0,0,0,0.34),inset_0_1px_0_rgba(255,255,255,0.14)]'
      }`}
    >
      {/* Clipped inner backdrop layer so outer banner can stay overflow-visible for the cat's dangling tail */}
      <div aria-hidden="true" className="absolute inset-0 rounded-3xl overflow-hidden pointer-events-none">
        {isAutumn && <HeroAutumnFoliageStructure isLight={isLight} />}

        <div
          className="absolute inset-0 opacity-75"
          style={{
            background:
              'radial-gradient(circle at 86% 12%, var(--kova-glow-a), transparent 48%), radial-gradient(circle at 12% 88%, var(--kova-glow-b), transparent 50%)',
          }}
        />

        {/* Live Amplitude-Synced Hero Music Wave */}
        <ControllerAudioWaveBg
          isPlaying={isPlaying && !batterySaver}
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
              <Disc3 className={`w-3.5 h-3.5 text-[var(--kova-signal)] shrink-0 ${isPlaying && !batterySaver ? 'animate-spin' : ''}`} />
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
              className="relative h-10 px-5 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-2 shadow-[0_6px_18px_var(--kova-glow-a)] hover:brightness-105 active:scale-95 transition cursor-pointer whitespace-nowrap"
            >
              <WinterSnowCap season={season} variant="button" />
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
              className="relative h-10 px-5 rounded-full border border-black/10 dark:border-white/[0.16] bg-white/65 dark:bg-white/[0.08] hover:bg-white/85 dark:hover:bg-white/[0.14] backdrop-blur-xl hover:border-[var(--kova-signal)]/50 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-2 active:scale-95 transition cursor-pointer whitespace-nowrap"
            >
              <WinterSnowCap season={season} variant="button" />
              Browse Playlists
            </button>
          </div>
        </div>

        {/* Seamless Fluid Audio Wave & Animated Neko Pixel Cat (no licking animation, paws flush on edge) */}
        <div className="w-full lg:w-[224px] shrink-0 flex flex-row lg:flex-col items-end justify-between gap-2 lg:gap-1">
          <div className="pb-5 lg:pb-0 lg:self-end lg:pr-1">
            <HeroFluidWaveCanvas
              isPlaying={isPlaying}
              isLight={isLight}
              batterySaver={batterySaver}
              spectrum={spectrum}
              getSpectrum={getSpectrum}
              getWaveFrame={getWaveFrame}
            />
          </div>
          <NekoHeroCat theme={theme} catState={batterySaver ? 'idle' : catState} getWaveFrame={getWaveFrame} />
        </div>
      </div>
    </motion.section>
  );
});
