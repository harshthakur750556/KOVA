'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import {
  clamp01,
  computeTileLogoStates,
  fastOutSlowIn,
  INTRO_COLORS,
  INTRO_DESIGN,
  INTRO_TIMINGS,
  shouldToggleSlideControl,
} from '@/lib/kova-intro';
import { KovaGlassSpheres } from './KovaGlassSpheres';

interface KovaStartupSplashProps {
  /** Called once the intro completes (2s after sliding ON, or via ?autostart=1). */
  onFinished?: () => void;
  /**
   * 'intro': full Loading (2.2s) -> Gate Slider -> 2s -> Home flow (used on /).
   * 'loading': pure black "KoVA" + progress bar fallback (used on /admin, /signin).
   */
  mode?: 'intro' | 'loading';
}

/**
 * Pure Canvas/SVG 16-tile infinity logo matching KovaIntro.kt TileLogo.
 * Animates an equalizer bounce for 1.3s and settles back cleanly by 1.95s when playing.
 */
function KovaIntroTileLogo({
  width,
  height,
  playing = false,
  reducedMotion = false,
  className = '',
  style,
}: {
  width: number;
  height: number;
  playing?: boolean;
  reducedMotion?: boolean;
  className?: string;
  style?: React.CSSProperties;
}) {
  const rectRefs = useRef<Array<SVGRectElement | null>>([]);
  const initialTiles = computeTileLogoStates(0, false, width, height);

  useEffect(() => {
    const applyTiles = (timeMs: number, active: boolean) => {
      const states = computeTileLogoStates(timeMs, active, width, height);
      for (let i = 0; i < states.length; i += 1) {
        const el = rectRefs.current[i];
        if (!el) continue;
        el.setAttribute('y', states[i].y.toFixed(2));
      }
    };

    if (!playing || reducedMotion) {
      applyTiles(0, false);
      return;
    }

    let rafId = 0;
    let startMs: number | null = null;
    let disposed = false;

    const tick = (now: number) => {
      if (disposed) return;
      if (startMs === null) {
        startMs = now;
      }
      const elapsed = Math.max(0, now - startMs);
      applyTiles(elapsed, true);
      if (elapsed < INTRO_TIMINGS.tileSettleEndMs) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        applyTiles(0, false);
        rafId = 0;
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [height, playing, reducedMotion, width]);

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      aria-hidden="true"
      className={className}
      style={style}
    >
      {initialTiles.map((tile, index) => (
        <rect
          key={tile.index}
          ref={(node) => {
            rectRefs.current[index] = node;
          }}
          x={tile.x.toFixed(2)}
          y={tile.y.toFixed(2)}
          width={tile.size.toFixed(2)}
          height={tile.size.toFixed(2)}
          rx={tile.cornerRadius.toFixed(2)}
          ry={tile.cornerRadius.toFixed(2)}
          fill={tile.color}
        />
      ))}
    </svg>
  );
}

/**
 * Pure black #000000 "KoVA" wordmark + 130x3 progress bar matching KovaIntro.kt Loading.
 */
function KovaLoadingStage({
  loop = false,
  reducedMotion = false,
  onDone,
}: {
  loop?: boolean;
  reducedMotion?: boolean;
  onDone?: () => void;
}) {
  const barFillRef = useRef<HTMLDivElement | null>(null);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    const fillEl = barFillRef.current;
    if (!fillEl) return;

    if (reducedMotion && !loop) {
      fillEl.style.width = '100%';
      const t = window.setTimeout(() => {
        onDoneRef.current?.();
      }, 260);
      return () => window.clearTimeout(t);
    }

    let rafId = 0;
    let startMs: number | null = null;
    let disposed = false;

    const tick = (now: number) => {
      if (disposed) return;
      if (startMs === null) {
        startMs = now;
      }
      const elapsed = Math.max(0, now - startMs);
      if (loop) {
        const cycle = (elapsed % INTRO_TIMINGS.loadingMs) / INTRO_TIMINGS.loadingMs;
        fillEl.style.width = `${(fastOutSlowIn(cycle) * 100).toFixed(2)}%`;
        rafId = window.requestAnimationFrame(tick);
      } else {
        const raw = clamp01(elapsed / INTRO_TIMINGS.loadingMs);
        fillEl.style.width = `${(fastOutSlowIn(raw) * 100).toFixed(2)}%`;
        if (raw < 1) {
          rafId = window.requestAnimationFrame(tick);
        } else {
          onDoneRef.current?.();
        }
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [loop, reducedMotion]);

  return (
    <div
      data-testid="kova-intro-loading"
      className="fixed inset-0 flex flex-col items-center justify-center select-none"
      style={{ backgroundColor: INTRO_COLORS.bg }}
    >
      <span
        className="text-[34px] leading-none font-medium tracking-[-0.02em]"
        style={{
          color: INTRO_COLORS.ink,
          fontFamily: "var(--font-sans, 'DM Sans', system-ui, sans-serif)",
        }}
      >
        KoVA
      </span>
      <div
        className="mt-[18px] w-[130px] h-[3px] overflow-hidden"
        style={{ backgroundColor: INTRO_COLORS.loadingTrack }}
        role="progressbar"
        aria-label="Loading KoVA"
      >
        <div
          ref={barFillRef}
          className="h-full"
          style={{ width: '0%', backgroundColor: INTRO_COLORS.ink }}
        />
      </div>
    </div>
  );
}

/**
 * Accessible draggable & clickable 48px pill SlideControl matching KovaIntro.kt.
 * Turning ON requires dragging >= 0.95; turning OFF requires dragging <= 0.30.
 * Click/tap and keyboard Enter/Space/Arrows also toggle cleanly for accessibility.
 */
function KovaSlideControl({
  on,
  onChange,
}: {
  on: boolean;
  onChange: (nextOn: boolean) => void;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const pointerIdRef = useRef<number | null>(null);
  const movedRef = useRef(false);
  const startXRef = useRef(0);
  const [dragRatio, setDragRatio] = useState<number | null>(null);
  const [maxTravel, setMaxTravel] = useState(250);

  useEffect(() => {
    const updateTravel = () => {
      const w = trackRef.current?.getBoundingClientRect().width ?? 298;
      setMaxTravel(Math.max(1, w - 48));
    };
    updateTravel();
    window.addEventListener('resize', updateTravel);
    return () => window.removeEventListener('resize', updateTravel);
  }, []);

  const computeRatioFromClientX = useCallback((clientX: number): number => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return on ? 1 : 0;
    const travel = Math.max(1, rect.width - 48);
    return clamp01((clientX - rect.left - 24) / travel);
  }, [on]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    draggingRef.current = true;
    pointerIdRef.current = e.pointerId;
    movedRef.current = false;
    startXRef.current = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragRatio(computeRatioFromClientX(e.clientX));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || pointerIdRef.current !== e.pointerId) return;
    if (Math.abs(e.clientX - startXRef.current) > 6) {
      movedRef.current = true;
    }
    setDragRatio(computeRatioFromClientX(e.clientX));
  };

  const finishPointer = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    if (!draggingRef.current || pointerIdRef.current !== e.pointerId) return;
    draggingRef.current = false;
    pointerIdRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore if capture was already released */
    }
    const finalRatio = dragRatio ?? (on ? 1 : 0);
    setDragRatio(null);

    if (cancelled) return;
    if (!movedRef.current) {
      // Single click / tap toggles for accessibility & desktop convenience
      onChange(!on);
      return;
    }
    if (shouldToggleSlideControl(on, finalRatio)) {
      onChange(!on);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onChange(!on);
    } else if (e.key === 'ArrowRight' && !on) {
      e.preventDefault();
      onChange(true);
    } else if (e.key === 'ArrowLeft' && on) {
      e.preventDefault();
      onChange(false);
    }
  };

  const visualRatio = dragRatio !== null ? dragRatio : on ? 1 : 0;
  const knobX = visualRatio * maxTravel;
  const knobDeg = visualRatio * 180;
  const isDragging = dragRatio !== null;

  return (
    <div
      ref={trackRef}
      role="switch"
      tabIndex={0}
      aria-checked={on}
      aria-label={on ? 'Slide to turn off soundtrack' : 'Slide to turn on soundtrack'}
      data-testid="kova-slide-control"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishPointer(e, false)}
      onPointerCancel={(e) => finishPointer(e, true)}
      onKeyDown={handleKeyDown}
      className="relative w-full h-12 rounded-full select-none touch-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
      style={{
        backgroundColor: on ? INTRO_COLORS.trackOn : INTRO_COLORS.trackOff,
        border: on ? '1px solid rgba(255,255,255,0.12)' : '1px solid rgba(255,255,255,0.06)',
        transitionProperty: 'background-color, border-color',
        transitionDuration: '320ms',
        backdropFilter: on ? 'blur(16px)' : 'none',
      }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center text-[15px] font-medium tracking-[-0.01em] transition-opacity duration-200"
        style={{
          color: INTRO_COLORS.ink,
          opacity: isDragging ? 0.55 : 0.92,
          fontFamily: "var(--font-sans, 'DM Sans', system-ui, sans-serif)",
        }}
      >
        {on ? 'Slide to turn off' : 'Slide to turn on'}
      </span>

      <div
        aria-hidden="true"
        className="absolute top-0 left-0 w-12 h-12 rounded-full flex items-center justify-center shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
        style={{
          backgroundColor: INTRO_COLORS.ink,
          transform: `translate3d(${knobX.toFixed(1)}px, 0, 0)`,
          transitionProperty: isDragging ? 'none' : 'transform',
          transitionDuration: '360ms',
          transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <ArrowRight
          className="w-5 h-5"
          strokeWidth={2.2}
          style={{
            color: INTRO_COLORS.knobArrow,
            transform: `rotate(${knobDeg.toFixed(1)}deg)`,
            transitionProperty: isDragging ? 'none' : 'transform',
            transitionDuration: '360ms',
            transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />
      </div>
    </div>
  );
}

/**
 * Fullscreen KOVA Intro flow replacing the legacy peach wave/lettering splash:
 *   1. Loading stage (#000000, "KoVA", 130x3 progress bar over 2200ms)
 *   2. 600ms crossfade into Gate slider screen with blurred cyan/peach B-spline spheres,
 *      white glass tint, animated 16-tile infinity logo, headline, and SlideControl
 *   3. 2000ms after sliding ON (canceled if slid back OFF), crossfade out to Home.
 */
export function KovaStartupSplash({
  onFinished,
  mode = 'intro',
}: KovaStartupSplashProps) {
  const onFinishedRef = useRef(onFinished);
  useEffect(() => {
    onFinishedRef.current = onFinished;
  }, [onFinished]);

  const [loaded, setLoaded] = useState(false);
  const [gateMounted, setGateMounted] = useState(false);
  const [isOn, setIsOn] = useState(false);
  const [seed, setSeed] = useState(1);
  const [fadingOut, setFadingOut] = useState(false);
  const [removed, setRemoved] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const exitedRef = useRef(false);

  const finishImmediately = useCallback(() => {
    if (exitedRef.current) return;
    exitedRef.current = true;
    setRemoved(true);
    onFinishedRef.current?.();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const syncMq = () => setReducedMotion(Boolean(mq?.matches));
    const initTimer = window.setTimeout(syncMq, 0);

    if (mode === 'intro') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        const autoTimer = window.setTimeout(finishImmediately, 0);
        return () => {
          window.clearTimeout(initTimer);
          window.clearTimeout(autoTimer);
        };
      }
    }

    mq?.addEventListener?.('change', syncMq);
    return () => {
      window.clearTimeout(initTimer);
      mq?.removeEventListener?.('change', syncMq);
    };
  }, [finishImmediately, mode]);

  const handleLoadingDone = useCallback(() => {
    if (mode !== 'intro') return;
    setGateMounted(true);
    setLoaded(true);
  }, [mode]);

  const handleToggleOn = useCallback((next: boolean) => {
    setIsOn(next);
    if (next) {
      setSeed(Math.floor(Math.random() * 2_000_000) + 1);
    }
  }, []);

  // Sliding back OFF within 2s cancels the transition to Home
  useEffect(() => {
    if (mode !== 'intro' || !isOn) return;
    let exitTimer: number | null = null;
    const jumpTimer = window.setTimeout(() => {
      if (exitedRef.current) return;
      exitedRef.current = true;
      setFadingOut(true);
      exitTimer = window.setTimeout(() => {
        setRemoved(true);
        onFinishedRef.current?.();
      }, INTRO_TIMINGS.exitFadeMs);
    }, INTRO_TIMINGS.autoEnterHomeMs);

    return () => {
      window.clearTimeout(jumpTimer);
      if (exitTimer !== null) window.clearTimeout(exitTimer);
    };
  }, [isOn, mode]);

  if (removed) return null;

  if (mode === 'loading') {
    return (
      <div
        data-testid="kova-startup-splash"
        data-boot-phase="loading"
        className="fixed inset-0 z-[220] w-full h-full overflow-hidden select-none"
        style={{ backgroundColor: INTRO_COLORS.bg }}
      >
        <KovaLoadingStage loop reducedMotion={reducedMotion} />
      </div>
    );
  }

  return (
    <div
      data-testid="kova-startup-splash"
      data-boot-phase={isOn ? 'entering' : loaded ? 'gate' : 'loading'}
      className={`fixed inset-0 z-[220] w-full h-full overflow-hidden select-none transition-opacity ease-[cubic-bezier(0.22,1,0.36,1)] ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        backgroundColor: INTRO_COLORS.bg,
        transitionDuration: `${INTRO_TIMINGS.exitFadeMs}ms`,
      }}
    >
      {/* Stage 2: Gate slider screen (crossfades in after Loading finishes) */}
      {gateMounted && (
        <div
          data-testid="kova-intro-gate"
          className="absolute inset-0 flex flex-col justify-between overflow-hidden"
          style={{
            backgroundColor: INTRO_COLORS.bg,
            opacity: loaded ? 1 : 0,
            transitionProperty: 'opacity',
            transitionDuration: `${INTRO_TIMINGS.crossfadeMs}ms`,
            transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* Blurred Cyan + Peach B-Spline Spheres + White Glass Tint */}
          <KovaGlassSpheres
            variant="intro"
            visible={isOn}
            active={isOn}
            seed={seed}
            tintAlpha={isOn ? INTRO_COLORS.glassTintMax : 0}
            tintDelayMs={isOn ? 0 : INTRO_TIMINGS.glassTintDelayOffMs}
            reducedMotion={reducedMotion}
          />

          {/* Top-left mini TileLogo + "KoVA" brand mark */}
          <div className="relative z-10 flex items-center px-4 pt-[max(9px,env(safe-area-inset-top))] pb-2">
            <KovaIntroTileLogo
              width={INTRO_DESIGN.miniLogoWidth}
              height={INTRO_DESIGN.miniLogoHeight}
              playing={false}
            />
            <span
              className="ml-2 text-[21px] leading-none font-medium tracking-[-0.02em]"
              style={{
                color: INTRO_COLORS.ink,
                fontFamily: "var(--font-sans, 'DM Sans', system-ui, sans-serif)",
              }}
            >
              KoVA
            </span>
          </div>

          {/* Centered hero TileLogo positioned at 237/710 of viewport height minus half height */}
          <div
            className="pointer-events-none absolute left-1/2 z-10"
            style={{
              top: `calc(${(INTRO_DESIGN.heroLogoTopRatio * 100).toFixed(3)}% - ${
                INTRO_DESIGN.heroLogoHeight / 2
              }px)`,
              transform: 'translateX(-50%)',
            }}
          >
            <KovaIntroTileLogo
              width={INTRO_DESIGN.heroLogoWidth}
              height={INTRO_DESIGN.heroLogoHeight}
              playing={isOn}
              reducedMotion={reducedMotion}
            />
          </div>

          {/* Bottom headline & interactive SlideControl */}
          <div className="relative z-10 w-full max-w-[420px] mx-auto px-6 pb-[max(34px,calc(env(safe-area-inset-bottom)+24px))] space-y-6">
            <div className="relative min-h-[88px]">
              <h1
                className="text-[40px] leading-[44px] font-medium tracking-[-0.03em] whitespace-pre-line transition-opacity duration-500"
                style={{
                  color: INTRO_COLORS.ink,
                  fontFamily: "var(--font-sans, 'DM Sans', system-ui, sans-serif)",
                }}
              >
                {isOn ? 'Your beat\nis on' : 'Start your\nsoundtrack'}
              </h1>
            </div>

            <KovaSlideControl on={isOn} onChange={handleToggleOn} />
          </div>
        </div>
      )}

      {/* Stage 1: Pure black Loading screen fading out after progress completes */}
      <div
        className="absolute inset-0 transition-opacity ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{
          opacity: loaded ? 0 : 1,
          pointerEvents: loaded ? 'none' : 'auto',
          transitionDuration: `${INTRO_TIMINGS.crossfadeMs}ms`,
        }}
      >
        <KovaLoadingStage reducedMotion={reducedMotion} onDone={handleLoadingDone} />
      </div>
    </div>
  );
}

export default KovaStartupSplash;
