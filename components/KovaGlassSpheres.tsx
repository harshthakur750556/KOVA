'use client';

import React, { useEffect, useRef } from 'react';
import { computeSphereStates, INTRO_COLORS, INTRO_SPHERES, INTRO_TIMINGS } from '@/lib/kova-intro';

interface KovaGlassSpheresProps {
  /** Controls whether the spheres visibly fade in (used in intro Gate transition). */
  visible?: boolean;
  /** Runs the continuous B-spline drift loop when true. */
  active?: boolean;
  /** Deterministic seed for sphere spline waypoints. */
  seed?: number;
  /** 'intro' uses exact KovaIntro.kt timing & scale; 'home' renders softer ambient backdrop behind home content. */
  variant?: 'intro' | 'home';
  /** Light or dark theme hint for the 'home' ambient tint balance. */
  theme?: 'dark' | 'light';
  /** Optional frosted glass white wash opacity over the spheres (e.g., 0.07 in intro Gate). */
  tintAlpha?: number;
  /** Custom delay override for tint transition (ms). */
  tintDelayMs?: number;
  /** Disables drift loop when true. */
  reducedMotion?: boolean;
  className?: string;
}

/**
 * Shared drifting cyan & peach B-spline blurred glassmorphism spheres layer.
 * Used both on the KOVA Intro slider Gate screen and behind the KOVA home page
 * hero banner, songs, and libraries.
 */
export function KovaGlassSpheres({
  visible = true,
  active = true,
  seed = 1,
  variant = 'intro',
  theme = 'dark',
  tintAlpha,
  tintDelayMs,
  reducedMotion = false,
  className = '',
}: KovaGlassSpheresProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sphereRefs = useRef<Array<HTMLDivElement | null>>([null, null]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const applyPositions = (timeMs: number) => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(1, rect.width || window.innerWidth);
      const height = Math.max(1, rect.height || window.innerHeight);
      const states = computeSphereStates(timeMs, 1, seed, width, height, variant);

      for (let i = 0; i < states.length; i += 1) {
        const el = sphereRefs.current[i];
        if (!el) continue;
        const st = states[i];
        const half = st.diameter * 0.5;
        el.style.width = `${st.diameter}px`;
        el.style.height = `${st.diameter}px`;
        el.style.transform = `translate3d(${st.cx - half}px, ${st.cy - half}px, 0)`;
      }
    };

    // Place spheres cleanly at t=0 immediately (or fixed gentle rest frame on home)
    const restTime = variant === 'home' ? 1450 : 0;
    applyPositions(restTime);

    const onResize = () => applyPositions(restTime);
    window.addEventListener('resize', onResize);

    if (!active || reducedMotion) {
      return () => {
        window.removeEventListener('resize', onResize);
      };
    }

    let rafId = 0;
    let startMs: number | null = null;
    let lastFrameMs = 0;
    let disposed = false;

    const minFrameGap = variant === 'home' ? 33 : 16;

    const loop = (now: number) => {
      if (disposed || document.hidden) {
        rafId = 0;
        return;
      }
      if (startMs === null) {
        startMs = now;
      }
      if (now - lastFrameMs >= minFrameGap) {
        lastFrameMs = now;
        const elapsed = Math.max(0, now - startMs);
        // Slow down ambient drift slightly on home so reading tracks & libraries stays effortless
        const timeScale = variant === 'home' ? 0.36 : 1.0;
        applyPositions(restTime + elapsed * timeScale);
      }
      rafId = window.requestAnimationFrame(loop);
    };

    const onVisibility = () => {
      if (!document.hidden && !disposed && !rafId) {
        lastFrameMs = 0;
        rafId = window.requestAnimationFrame(loop);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    rafId = window.requestAnimationFrame(loop);

    return () => {
      disposed = true;
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [active, reducedMotion, seed, variant]);

  const effectiveOpacity = visible
    ? variant === 'home'
      ? theme === 'light'
        ? 0.42
        : 0.56
      : 1
    : 0;

  const sphereDelayMs =
    variant === 'intro' ? (visible ? INTRO_TIMINGS.spheresShowDelayOnMs : 0) : 0;
  const resolvedTintAlpha =
    typeof tintAlpha === 'number'
      ? tintAlpha
      : variant === 'home'
        ? theme === 'light'
          ? 0.18
          : 0.045
        : visible
          ? INTRO_COLORS.glassTintMax
          : 0;
  const resolvedTintDelayMs =
    typeof tintDelayMs === 'number'
      ? tintDelayMs
      : variant === 'intro'
        ? visible
          ? 0
          : INTRO_TIMINGS.glassTintDelayOffMs
        : 0;

  const blurPx = variant === 'home' ? 72 : 44;

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      data-testid={variant === 'home' ? 'home-glass-spheres' : 'intro-glass-spheres'}
      className={`pointer-events-none select-none absolute inset-0 overflow-hidden ${className}`}
    >
      <div
        className="absolute inset-0 will-change-[opacity]"
        style={{
          opacity: effectiveOpacity,
          transitionProperty: 'opacity',
          transitionDuration: `${INTRO_TIMINGS.spheresShowMs}ms`,
          transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
          transitionDelay: `${sphereDelayMs}ms`,
        }}
      >
        {INTRO_SPHERES.map((spec, idx) => {
          const [highlight, mid, deep] = spec.colors;
          return (
            <div
              key={spec.id}
              ref={(node) => {
                sphereRefs.current[idx] = node;
              }}
              className="absolute top-0 left-0 rounded-full will-change-transform"
              style={{
                filter: `blur(${blurPx}px)`,
                background: `radial-gradient(circle at 36% 32%, ${highlight} 0%, ${mid} 48%, ${deep} 82%, transparent 100%)`,
                opacity: variant === 'home' ? (theme === 'light' ? 0.65 : 0.78) : 0.96,
              }}
            />
          );
        })}
      </div>

      {/* Subtle frosted white glass wash matching KovaIntro.kt tint */}
      <div
        className="absolute inset-0 will-change-[background-color]"
        style={{
          backgroundColor: `rgba(255, 255, 255, ${resolvedTintAlpha})`,
          transitionProperty: 'background-color',
          transitionDuration: `${INTRO_TIMINGS.glassTintMs}ms`,
          transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
          transitionDelay: `${resolvedTintDelayMs}ms`,
        }}
      />
    </div>
  );
}
