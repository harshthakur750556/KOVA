'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Play, Pause, Sparkles, Disc3 } from 'lucide-react';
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

interface HomeHeroCardProps {
  theme: ThemeMode;
  season?: SeasonId | null;
  isPlaying: boolean;
  spectrum: number[];
  getSpectrum?: (cols: number) => number[];
  currentTrack: Track | null;
  sources: string[];
  totalTracks: number;
  onQuickPlay: () => void;
  onOpenPlaylists: () => void;
}

const WAVE_COLS = 22;
const WAVE_ROWS = 11;

/**
 * Winter Architectural Frost Crystal Structure framing the Hero Banner edges cleanly without obscuring copy.
 */
function HeroWinterFrostStructure({ isLight }: { isLight: boolean }) {
  const strokeMain = isLight ? '#0284c7' : '#bae6fd';
  const strokeSub = isLight ? '#38bdf8' : '#7dd3fc';
  const fillFacetA = isLight ? 'rgba(186,230,253,0.45)' : 'rgba(186,230,253,0.18)';
  const fillFacetB = isLight ? 'rgba(125,211,252,0.34)' : 'rgba(56,189,248,0.14)';

  return (
    <div
      data-testid="hero-winter-frost-structure"
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 overflow-hidden z-[2]"
    >
      {/* Top-Left Faceted Ice Spire Cluster & Hexagonal Frost Lattice */}
      <svg
        viewBox="0 0 260 150"
        fill="none"
        className="absolute -top-2 -left-2 w-[180px] sm:w-[230px] h-auto opacity-85"
      >
        {/* Crystalline spire prisms */}
        <polygon points="0,0 74,0 44,34 14,24" fill={fillFacetA} stroke={strokeMain} strokeWidth="1" />
        <polygon points="74,0 138,0 102,22 44,34" fill={fillFacetB} stroke={strokeSub} strokeWidth="0.85" />
        <polygon points="0,0 14,24 34,62 0,88" fill={fillFacetB} stroke={strokeMain} strokeWidth="1" />
        <polygon points="14,24 44,34 52,58 26,56" fill={fillFacetA} stroke={strokeSub} strokeWidth="0.8" />
        {/* Delicate branched frost veins radiating along top & left rim */}
        <g stroke={strokeMain} strokeWidth="1.1" strokeLinecap="round" opacity="0.72">
          <line x1="44" y1="34" x2="92" y2="52" />
          <polyline points="68,36 74,45 64,50" />
          <line x1="102" y1="22" x2="156" y2="14" />
          <polyline points="128,12 135,17 128,23" />
          <line x1="26" y1="56" x2="18" y2="108" />
          <polyline points="12,82 21,88 28,81" />
        </g>
        {/* Specular hexagonal frost crystal */}
        <g transform="translate(88 28)" stroke={strokeMain} strokeWidth="1.1">
          <polygon points="0,-12 10,-6 10,6 0,12 -10,6 -10,-6" fill={fillFacetA} />
          <line x1="0" y1="-16" x2="0" y2="16" />
          <line x1="-14" y1="-8" x2="14" y2="8" />
          <line x1="14" y1="-8" x2="-14" y2="8" />
        </g>
      </svg>

      {/* Top-Right Faceted Glacial Crystal Arch */}
      <svg
        viewBox="0 0 260 150"
        fill="none"
        className="absolute -top-2 -right-2 w-[180px] sm:w-[230px] h-auto opacity-85 scale-x-[-1]"
      >
        <polygon points="0,0 82,0 50,36 16,22" fill={fillFacetA} stroke={strokeMain} strokeWidth="1" />
        <polygon points="82,0 152,0 108,24 50,36" fill={fillFacetB} stroke={strokeSub} strokeWidth="0.85" />
        <polygon points="0,0 16,22 30,66 0,94" fill={fillFacetB} stroke={strokeMain} strokeWidth="1" />
        <g stroke={strokeMain} strokeWidth="1.05" strokeLinecap="round" opacity="0.7">
          <line x1="50" y1="36" x2="98" y2="56" />
          <polyline points="72,38 78,48 68,53" />
          <line x1="108" y1="24" x2="170" y2="12" />
        </g>
      </svg>

      {/* Crisp crystalline ice shimmer hairline along top crest */}
      <div
        className="absolute top-0 inset-x-12 h-[2px]"
        style={{
          background: isLight
            ? 'linear-gradient(90deg, transparent, rgba(2,132,199,0.55), rgba(255,255,255,0.95), rgba(2,132,199,0.55), transparent)'
            : 'linear-gradient(90deg, transparent, rgba(56,189,248,0.65), rgba(224,242,254,0.92), rgba(56,189,248,0.65), transparent)',
        }}
      />
    </div>
  );
}

/**
 * Autumn Architectural Canopy & Veined Maple Leaf Framing inside Hero Banner.
 */
function HeroAutumnFoliageStructure({ isLight }: { isLight: boolean }) {
  const leafA = isLight ? 'rgba(234,88,12,0.22)' : 'rgba(234,88,12,0.26)';
  const leafB = isLight ? 'rgba(217,119,6,0.20)' : 'rgba(245,158,11,0.22)';
  const strokeWarm = isLight ? '#c2410c' : '#fb923c';

  return (
    <div
      data-testid="hero-autumn-foliage-structure"
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 overflow-hidden z-[2]"
    >
      <svg
        viewBox="0 0 240 130"
        fill="none"
        className="absolute -top-1 -left-1 w-[170px] sm:w-[215px] h-auto opacity-85"
      >
        <path d="M0 0 C55 8 92 24 148 16" stroke={strokeWarm} strokeWidth="1.2" opacity="0.65" />
        <path d="M0 16 C32 34 52 54 68 88" stroke={strokeWarm} strokeWidth="1.0" opacity="0.55" />
        {/* Stylized veined maple leaf cluster */}
        <g transform="translate(46 26) rotate(-18)">
          <path
            d="M0,-18 L5,-7 L16,-11 L10,0 L20,6 L8,9 L11,18 L0,12 L-11,18 L-8,9 L-20,6 L-10,0 L-16,-11 L-5,-7 Z"
            fill={leafA}
            stroke={strokeWarm}
            strokeWidth="1"
          />
          <line x1="0" y1="-14" x2="0" y2="12" stroke={strokeWarm} strokeWidth="0.8" />
        </g>
        <g transform="translate(106 18) rotate(24) scale(0.75)">
          <path
            d="M0,-18 L5,-7 L16,-11 L10,0 L20,6 L8,9 L11,18 L0,12 L-11,18 L-8,9 L-20,6 L-10,0 L-16,-11 L-5,-7 Z"
            fill={leafB}
            stroke={strokeWarm}
            strokeWidth="1"
          />
        </g>
      </svg>

      <svg
        viewBox="0 0 240 130"
        fill="none"
        className="absolute -top-1 -right-1 w-[170px] sm:w-[215px] h-auto opacity-85 scale-x-[-1]"
      >
        <path d="M0 0 C55 8 92 24 148 16" stroke={strokeWarm} strokeWidth="1.2" opacity="0.65" />
        <g transform="translate(52 24) rotate(-12)">
          <path
            d="M0,-18 L5,-7 L16,-11 L10,0 L20,6 L8,9 L11,18 L0,12 L-11,18 L-8,9 L-20,6 L-10,0 L-16,-11 L-5,-7 Z"
            fill={leafB}
            stroke={strokeWarm}
            strokeWidth="1"
          />
        </g>
      </svg>

      <div
        className="absolute top-0 inset-x-12 h-[2px]"
        style={{
          background: 'linear-gradient(90deg, transparent, rgba(234,88,12,0.55), rgba(251,191,36,0.75), rgba(234,88,12,0.55), transparent)',
        }}
      />
    </div>
  );
}

/**
 * Isolated zero-re-render Canvas equalizer wave with live audio engine reader & spring-damper peak physics.
 */
const HeroSquareWaveCanvas = React.memo(function HeroSquareWaveCanvas({
  isPlaying,
  spectrum,
  getSpectrum,
}: {
  isPlaying: boolean;
  spectrum: number[];
  getSpectrum?: (cols: number) => number[];
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isPlayingRef = useRef(isPlaying);
  const spectrumRef = useRef(spectrum);
  const getSpectrumRef = useRef(getSpectrum);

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
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const heights = Array.from({ length: WAVE_COLS }, (_, i) => 2 + Math.sin(i * 0.4) * 1.4);
    const velocities = Array.from({ length: WAVE_COLS }, () => 0);
    const peaks = Array.from({ length: WAVE_COLS }, (_, i) => 3 + Math.sin(i * 0.4) * 1.4);
    const peakVelocities = Array.from({ length: WAVE_COLS }, () => 0);
    let tick = 0;
    let rafId = 0;
    let standbyTimer: ReturnType<typeof setTimeout> | null = null;
    let lastDraw = 0;
    let cachedSignal = '#ff5a1f';
    let lastColorRead = 0;

    const drawStep = (now: number) => {
      if (now - lastColorRead > 500) {
        lastColorRead = now;
        const val = getComputedStyle(document.documentElement).getPropertyValue('--kova-signal').trim();
        if (val) cachedSignal = val;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = 132;
      const cssH = 64;
      if (canvas.width !== cssW * dpr || canvas.height !== cssH * dpr) {
        canvas.width = cssW * dpr;
        canvas.height = cssH * dpr;
      }

      tick += 1;
      const playing = isPlayingRef.current;
      const spec =
        playing && getSpectrumRef.current
          ? getSpectrumRef.current(WAVE_COLS)
          : spectrumRef.current;
      const dt = 0.08;
      const stiffness = playing ? 175 : 90;
      const damping = playing ? 9.5 : 8.2;
      const gravity = playing ? 26 : 16;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      const sq = 4;
      const stepX = 6;
      const stepY = 5.6;

      for (let col = 0; col < WAVE_COLS; col++) {
        let target: number;
        if (playing && spec.length > 0) {
          const s = spec[col % spec.length] ?? 0.3;
          target = Math.max(1.4, Math.min(WAVE_ROWS - 0.3, s * WAVE_ROWS * 1.05));
        } else {
          const waveA = (Math.sin(tick * 0.2 + col * 0.46) + 1) * 0.5;
          const waveB = (Math.cos(tick * 0.13 - col * 0.31) + 1) * 0.5;
          const env = 0.35 + 0.65 * Math.sin(((col + 0.5) / WAVE_COLS) * Math.PI);
          target = Math.max(1.2, Math.min(WAVE_ROWS - 1.5, (waveA * 0.58 + waveB * 0.28 + 0.14) * env * WAVE_ROWS));
        }

        const h = heights[col];
        const v = velocities[col];
        const accel = (target - h) * stiffness - v * damping;
        const nv = v + accel * dt;
        const nh = Math.max(1, Math.min(WAVE_ROWS, h + nv * dt));
        heights[col] = nh;
        velocities[col] = nv;

        let p = peaks[col];
        let pv = peakVelocities[col];
        if (nh >= p) {
          p = nh;
          pv = Math.max(2.2, nv * 0.55);
        } else {
          pv -= gravity * dt;
          p += pv * dt;
          if (p <= nh) {
            p = nh;
            pv = Math.abs(pv) > 1.8 ? Math.abs(pv) * 0.35 : 0;
          }
        }
        peaks[col] = Math.max(1, Math.min(WAVE_ROWS, p));
        peakVelocities[col] = pv;

        const level = Math.max(1, Math.min(WAVE_ROWS, Math.round(nh)));
        const peakRow = Math.max(level - 1, Math.min(WAVE_ROWS - 1, Math.round(peaks[col]) - 1));
        const x = col * stepX;

        for (let rowIdx = 0; rowIdx < WAVE_ROWS; rowIdx++) {
          const y = cssH - (rowIdx + 1) * stepY;
          if (rowIdx === peakRow) {
            ctx.fillStyle = cachedSignal;
            ctx.globalAlpha = 1;
          } else if (rowIdx < level) {
            ctx.fillStyle = '#e6e5de';
            ctx.globalAlpha = 0.85;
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

    const scheduleNext = () => {
      if (isPlayingRef.current) {
        rafId = window.requestAnimationFrame(loop);
      } else {
        standbyTimer = setTimeout(() => {
          const now = performance.now();
          if (!document.hidden) drawStep(now);
          scheduleNext();
        }, 380);
      }
    };

    const loop = (now: number) => {
      if (now - lastDraw >= 32) {
        lastDraw = now;
        drawStep(now);
      }
      scheduleNext();
    };

    drawStep(performance.now());
    scheduleNext();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (standbyTimer) clearTimeout(standbyTimer);
    };
  }, [isPlaying]);

  return (
    <div data-testid="square-wave-visualizer" className="w-[132px] h-[64px]" aria-hidden="true">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
});

/**
 * Isolated Studio Cat component so its animation timer only updates this small SVG leaf.
 */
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
    }, 5600);
    return () => window.clearInterval(iv);
  }, []);

  const catGrid = useMemo(() => selectCatPoseGrid(catMode, catFrame), [catMode, catFrame]);
  const catModeLabel = CAT_ANIMATION_MODES.find((m) => m.id === catMode)?.label || 'Dancing';

  const ballStep = catFrame % 4;
  const ballX = catMode === 'ball_play' ? [108, 122, 115, 102][ballStep] : 114;
  const ballY = catMode === 'ball_play' ? [82, 46, 98, 60][ballStep] : 96;

  const catMotion = useMemo(() => {
    if (catMode === 'dancing') {
      return {
        y: catFrame % 2 === 0 ? -5 : 1,
        rotate: catFrame % 2 === 0 ? -4 : 4,
        scaleY: catFrame % 2 === 0 ? 1.05 : 0.94,
        scaleX: catFrame % 2 === 0 ? 0.96 : 1.04,
      };
    }
    if (catMode === 'pouncing') {
      return {
        y: catFrame % 2 === 0 ? -11 : 1,
        rotate: catFrame % 2 === 0 ? -2 : 0,
        scaleY: catFrame % 2 === 0 ? 1.08 : 0.9,
        scaleX: catFrame % 2 === 0 ? 0.93 : 1.07,
      };
    }
    if (catMode === 'ball_play') {
      return {
        y: catFrame % 2 === 0 ? -4 : 0,
        rotate: catFrame % 2 === 0 ? 3 : -1,
        scaleY: 1,
        scaleX: 1,
      };
    }
    return {
      y: catFrame % 2 === 0 ? -2 : 0,
      rotate: catFrame % 2 === 0 ? -1.5 : 1.5,
      scaleY: 1,
      scaleX: 1,
    };
  }, [catMode, catFrame]);

  return (
    <button
      type="button"
      data-testid="cat-mode-button"
      data-cat-mode={catMode}
      onClick={() => {
        setCatMode((prev) => getNextCatAnimationMode(prev));
        setCatHopPulse((p) => p + 1);
      }}
      aria-label={`Studio Cat animation mode: ${catModeLabel}. Tap to switch animation.`}
      title={`Tap to switch cat animation (${catModeLabel})`}
      className="flex flex-col items-center gap-1.5 shrink-0 cursor-pointer group focus:outline-none"
    >
      <motion.svg
        key={catHopPulse}
        viewBox="0 -14 146 134"
        className="w-[82px] h-[72px] sm:w-[90px] sm:h-[78px] overflow-visible"
        role="img"
        aria-label={`Square-block white cat (${catModeLabel})`}
        data-testid="square-white-cat"
        animate={catMotion}
        whileHover={{ y: -5, scale: 1.06 }}
        transition={{ type: 'spring', stiffness: 320, damping: 16 }}
      >
        {catMode === 'dancing' && (
          <g data-testid="cat-dancing-notes">
            <rect x={112} y={catFrame % 2 === 0 ? -4 : 4} width={5.2} height={5.2} rx={1} fill="var(--kova-signal)" />
            <rect x={122} y={catFrame % 2 === 0 ? 12 : 2} width={5.2} height={5.2} rx={1} fill="var(--kova-signal-text)" />
            <rect x={6} y={catFrame % 2 === 0 ? 6 : -2} width={4.8} height={4.8} rx={1} fill="var(--kova-signal)" />
          </g>
        )}

        {catMode === 'pouncing' && (
          <g data-testid="cat-pounce-sparks">
            <rect x={4} y={108} width={5} height={5} rx={1} fill="var(--kova-signal)" opacity={0.85} />
            <rect x={120} y={108} width={5} height={5} rx={1} fill="var(--kova-signal)" opacity={0.85} />
          </g>
        )}

        {catGrid.map((rowStr, rIdx) =>
          rowStr.split('').map((cell, cIdx) => {
            if (cell === '.') return null;
            let fill = '#ffffff';
            if (cell === 'E') fill = catBlink ? '#ffffff' : '#111116';
            else if (cell === 'H') fill = 'var(--kova-signal)';
            else if (cell === 'N') fill = 'var(--kova-signal)';
            else if (cell === 'S') fill = '#d9d8d2';
            else if (cell === 'T') fill = '#f4f4f0';
            else if (cell === 'P') fill = '#f9f9f6';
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
          <g data-testid="cat-orange-ball">
            <rect x={ballX} y={ballY} width={6.2} height={6.2} rx={1.1} fill="var(--kova-signal)" />
            <rect x={ballX + 7} y={ballY} width={6.2} height={6.2} rx={1.1} fill="#ff7a49" />
            <rect x={ballX} y={ballY + 7} width={6.2} height={6.2} rx={1.1} fill="#e04610" />
            <rect x={ballX + 7} y={ballY + 7} width={6.2} height={6.2} rx={1.1} fill="var(--kova-signal)" />
          </g>
        )}
      </motion.svg>
      <span
        data-testid="cat-mode-label"
        className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#c9c7bf] group-hover:text-[var(--kova-signal)] transition-colors"
      >
        Cat · {catModeLabel}
      </span>
    </button>
  );
});

/**
 * Isolated bottom live clock leaf so per-second clock ticks never re-render the hero SVG/cat/wave.
 */
const HeroLiveTimingBar = React.memo(function HeroLiveTimingBar({
  sources,
  totalTracks,
  season,
}: {
  sources: string[];
  totalTracks: number;
  season: SeasonId | null;
}) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const update = () => setNow(new Date());
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const timeString = now
    ? now.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      })
    : '--:--:--';

  const dateString = now
    ? now.toLocaleDateString([], {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Studio Session';

  const seasonLabel =
    season === 'winter'
      ? 'Winter Frost'
      : season === 'autumn'
        ? 'Autumn Canopy'
        : season === 'spring'
          ? 'Spring Blossom'
          : season === 'summer'
            ? 'Summer Solstice'
            : 'Studio';

  return (
    <div
      data-testid="home-hero-timing"
      className="relative z-10 px-5 sm:px-7 lg:px-8 py-3 border-t border-[var(--kova-line)]/80 bg-[var(--kova-surface-alt)]/75 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[var(--kova-muted)] tabular-nums"
    >
      <div className="flex items-center gap-2.5">
        <span className="text-[var(--kova-text)] font-semibold">{timeString}</span>
        <span aria-hidden="true">·</span>
        <span>{dateString}</span>
        <span aria-hidden="true" className="hidden sm:inline">·</span>
        <span className="hidden sm:inline text-[var(--kova-signal-text)]">{seasonLabel}</span>
      </div>

      <div className="flex items-center gap-2.5 text-[10px] uppercase tracking-[0.1em]">
        <span>{sources.length > 0 ? sources.join(' · ') : 'JioSaavn · Audius · YouTube Music'}</span>
        <span aria-hidden="true">·</span>
        <span className="text-[var(--kova-signal-text)] font-medium">{totalTracks} Library Songs</span>
      </div>
    </div>
  );
});

export const HomeHeroCard = React.memo(function HomeHeroCard({
  theme,
  season = null,
  isPlaying,
  spectrum,
  getSpectrum,
  currentTrack,
  sources,
  totalTracks,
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
    <section
      data-testid="home-hero-card"
      data-snow-ledge="home-hero-card"
      className={`relative rounded-3xl overflow-hidden border transition-colors ${
        isWinter
          ? isLight
            ? 'border-sky-400/50 bg-gradient-to-br from-[#ffffff] via-[#f4faff] to-[#e6f4fe] shadow-[0_18px_48px_rgba(2,132,199,0.12),inset_0_1px_0_rgba(255,255,255,0.95)]'
            : 'border-sky-400/35 bg-gradient-to-br from-[#0e1726] via-[#0c1320] to-[#08101c] shadow-[0_24px_56px_rgba(2,132,199,0.22),inset_0_1px_0_rgba(186,230,253,0.24)]'
          : isAutumn
            ? isLight
              ? 'border-orange-300/60 bg-gradient-to-br from-[#ffffff] via-[#fffaf3] to-[#fdf1e2] shadow-[0_18px_46px_rgba(234,88,12,0.10),inset_0_1px_0_rgba(255,255,255,0.95)]'
              : 'border-orange-400/30 bg-gradient-to-br from-[#19110a] via-[#130d08] to-[#0d0906] shadow-[0_22px_54px_rgba(234,88,12,0.18),inset_0_1px_0_rgba(251,146,60,0.22)]'
            : 'border-[var(--kova-line)] bg-[var(--kova-surface)] shadow-[0_18px_48px_rgba(0,0,0,0.08)] dark:shadow-[0_22px_54px_rgba(0,0,0,0.45)]'
      }`}
    >
      {/* Seasonal Structural Architecture inside Hero Banner */}
      {isWinter && <HeroWinterFrostStructure isLight={isLight} />}
      {isAutumn && <HeroAutumnFoliageStructure isLight={isLight} />}

      {/* Ambient Radial Studio Glow */}
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden">
        <div
          className="absolute inset-0 opacity-80"
          style={{
            background: isWinter
              ? isLight
                ? 'radial-gradient(circle at 86% 12%, rgba(56, 189, 248, 0.14), transparent 46%), radial-gradient(circle at 14% 88%, rgba(14, 165, 233, 0.08), transparent 48%)'
                : 'radial-gradient(circle at 86% 12%, rgba(56, 189, 248, 0.20), transparent 46%), radial-gradient(circle at 14% 88%, rgba(186, 230, 253, 0.12), transparent 48%)'
              : 'radial-gradient(circle at 86% 12%, var(--kova-glow-a), transparent 46%), radial-gradient(circle at 14% 88%, var(--kova-glow-b), transparent 48%)',
          }}
        />
      </div>

      {/* Main Content Area */}
      <div className="relative z-10 p-5 sm:p-7 lg:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        {/* Left: Unclipped Micro-Square Greeting + Now Playing Pill + Actions */}
        <div className="space-y-4 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--kova-signal-text)] font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
              <span>KOVA STUDIO · {greetingInfo.period}</span>
            </div>

            {currentTrack && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg border border-[var(--kova-line)] bg-[var(--kova-surface-alt)]/85 font-mono text-[10px] text-[var(--kova-text)] max-w-[240px]">
                <Disc3 className={`w-3 h-3 text-[var(--kova-signal)] shrink-0 ${isPlaying ? 'animate-spin' : ''}`} />
                <span className="truncate">{currentTrack.title}</span>
              </div>
            )}
          </div>

          <div
            className="w-full py-1.5 cursor-pointer"
            onMouseEnter={() => setGreetingRipple((r) => r + 1)}
            onClick={() => setGreetingRipple((r) => r + 1)}
          >
            <h1 className="sr-only">{greetingInfo.title}</h1>
            <motion.svg
              key={`${greetingInfo.title}-${greetingRipple}`}
              viewBox={greetingViewBox.viewBox}
              preserveAspectRatio="xMinYMid meet"
              className="w-full max-w-[560px] h-auto max-h-[44px] sm:max-h-[54px] text-[var(--kova-text)] overflow-visible"
              role="img"
              aria-label={greetingInfo.title}
              data-testid="pixel-greeting-svg"
              initial={{ opacity: 0.92 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.22 }}
            >
              {pixelGreeting.cells.map((cell, i) => {
                const bandDelay = Math.min(0.28, cell.x * 0.005);
                return (
                  <motion.rect
                    key={i}
                    x={cell.x * 10 + 1}
                    y={cell.y * 10 + 1}
                    width={8.0}
                    height={8.0}
                    rx={1.5}
                    fill="currentColor"
                    initial={{ opacity: 0.25, scale: 0.5, y: 3 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={{
                      type: 'spring',
                      stiffness: 420,
                      damping: 18,
                      delay: bandDelay,
                    }}
                  />
                );
              })}
            </motion.svg>
          </div>

          <p className="text-xs sm:text-sm text-[var(--kova-muted)] max-w-xl leading-relaxed">
            {greetingInfo.subtitle}
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              data-snow-ledge="hero-quick-play"
              onClick={onQuickPlay}
              className="h-11 sm:h-10 px-5 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] font-mono text-xs font-semibold uppercase tracking-[0.08em] inline-flex items-center gap-2 shadow-[0_8px_22px_var(--kova-glow-a)] hover:brightness-110 active:scale-95 transition cursor-pointer whitespace-nowrap"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-4 h-4 fill-current" />
                  Pause Session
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
              data-snow-ledge="hero-browse-playlists"
              onClick={onOpenPlaylists}
              className="h-11 sm:h-10 px-4 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)] font-mono text-xs uppercase tracking-[0.08em] text-[var(--kova-text)] inline-flex items-center gap-2 active:scale-95 transition cursor-pointer whitespace-nowrap shadow-xs"
            >
              Browse Playlists
            </button>
          </div>
        </div>

        {/* Right: Crisp Micro-Square Wave Canvas + Multi-Animation White Cat */}
        <div
          data-snow-ledge="hero-console-pod"
          className={`w-full lg:w-auto shrink-0 rounded-2xl border p-4 sm:p-5 flex items-end justify-between gap-5 sm:gap-6 transition-colors ${
            isLight
              ? 'border-slate-900/15 bg-[#121620] text-[#f4f3ee] shadow-[0_14px_34px_rgba(15,23,42,0.18),inset_0_1px_0_rgba(255,255,255,0.14)]'
              : 'border-white/[0.15] bg-[#090c14]/94 text-[#f4f3ee] shadow-[0_14px_34px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.12)]'
          }`}
        >
          <div className="space-y-2">
            <div className="font-mono text-[9px] uppercase tracking-[0.16em] text-[#a6b0bf]">
              {isPlaying ? 'Signal Active' : 'Wave Standby'}
            </div>
            <HeroSquareWaveCanvas isPlaying={isPlaying} spectrum={spectrum} getSpectrum={getSpectrum} />
          </div>

          <HeroStudioCat isPlaying={isPlaying} />
        </div>
      </div>

      <HeroLiveTimingBar sources={sources} totalTracks={totalTracks} season={season} />
    </section>
  );
});
