'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildInkStrokes,
  getSplashBootPhase,
  getSplashTimelineMetrics,
  renderKovaSplashFrame,
  SPLASH_COLORS,
  SPLASH_HOLD_MS,
  type SplashBootPhase,
} from '@/lib/kova-splash';

interface KovaStartupSplashProps {
  /** Called once the splash animation completes (or is skipped by tapping). */
  onFinished?: () => void;
}

const EXIT_FADE_MS = 280;
const SPLASH_FALLBACK_GRADIENT = `linear-gradient(180deg, ${SPLASH_COLORS.gradientTop} 0%, ${SPLASH_COLORS.gradientBottom} 100%)`;

/**
 * Fullscreen startup animation matching KovaSplash.kt:
 * Beat, waves, handwritten Inline "KOVA" lettering, and integrated soundline.
 * Uses pure Canvas 2D — zero images and zero font files required.
 * Tap anywhere or press Escape to skip.
 */
export function KovaStartupSplash({ onFinished }: KovaStartupSplashProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenCtxRef = useRef<CanvasRenderingContext2D | null>(null);
  const onFinishedRef = useRef(onFinished);
  useEffect(() => {
    onFinishedRef.current = onFinished;
  }, [onFinished]);

  const strokes = useMemo(() => buildInkStrokes(), []);
  const metrics = useMemo(() => getSplashTimelineMetrics(strokes), [strokes]);

  const [phase, setPhase] = useState<SplashBootPhase>('beat');
  const [fading, setFading] = useState(false);
  const [removed, setRemoved] = useState(false);

  const exitedRef = useRef(false);
  const phaseRef = useRef<SplashBootPhase>('beat');
  const currentTimeRef = useRef(0);
  const fadeTimerRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const finishImmediately = useCallback(() => {
    if (exitedRef.current) return;
    exitedRef.current = true;
    clearTimers();
    setRemoved(true);
    onFinishedRef.current?.();
  }, [clearTimers]);

  const beginSmoothExit = useCallback(() => {
    if (exitedRef.current) return;
    exitedRef.current = true;
    clearTimers();
    setFading(true);
    fadeTimerRef.current = window.setTimeout(() => {
      fadeTimerRef.current = null;
      setRemoved(true);
      onFinishedRef.current?.();
    }, EXIT_FADE_MS);
  }, [clearTimers]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      finishImmediately();
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      finishImmediately();
      return;
    }

    if (!offscreenRef.current) {
      offscreenRef.current = document.createElement('canvas');
      offscreenCtxRef.current = offscreenRef.current.getContext('2d');
    }

    let cssWidth = Math.max(1, window.innerWidth);
    let cssHeight = Math.max(1, window.innerHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, 3);

    const drawCurrent = (t: number) => {
      currentTimeRef.current = t;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderKovaSplashFrame(
        ctx,
        cssWidth,
        cssHeight,
        t,
        strokes,
        metrics.writeEnd,
        offscreenRef.current,
        offscreenCtxRef.current,
        dpr,
      );
      const nextPhase = getSplashBootPhase(t, metrics);
      if (nextPhase !== phaseRef.current) {
        phaseRef.current = nextPhase;
        setPhase(nextPhase);
      }
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      cssWidth = Math.max(1, Math.round(rect.width || window.innerWidth));
      cssHeight = Math.max(1, Math.round(rect.height || window.innerHeight));
      dpr = Math.min(window.devicePixelRatio || 1, 3);
      const backingW = Math.max(1, Math.round(cssWidth * dpr));
      const backingH = Math.max(1, Math.round(cssHeight * dpr));
      if (canvas.width !== backingW || canvas.height !== backingH) {
        canvas.width = backingW;
        canvas.height = backingH;
      }
      drawCurrent(currentTimeRef.current);
    };

    resize();
    window.addEventListener('resize', resize);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        finishImmediately();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const reduceMotion = Boolean(
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    );

    let rafId = 0;
    const safetyTimer = window.setTimeout(() => {
      beginSmoothExit();
    }, metrics.end + SPLASH_HOLD_MS + 1800);

    if (reduceMotion) {
      drawCurrent(metrics.end);
      holdTimerRef.current = window.setTimeout(() => {
        holdTimerRef.current = null;
        beginSmoothExit();
      }, SPLASH_HOLD_MS);
    } else {
      let startMs: number | null = null;
      const tick = (now: number) => {
        if (exitedRef.current) return;
        if (startMs === null) {
          startMs = now;
        }
        const elapsed = Math.min(metrics.end, Math.max(0, now - startMs));
        drawCurrent(elapsed);
        if (elapsed < metrics.end) {
          rafId = window.requestAnimationFrame(tick);
        } else {
          holdTimerRef.current = window.setTimeout(() => {
            holdTimerRef.current = null;
            beginSmoothExit();
          }, SPLASH_HOLD_MS);
        }
      };
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.clearTimeout(safetyTimer);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKeyDown);
      clearTimers();
    };
  }, [beginSmoothExit, clearTimers, finishImmediately, metrics, strokes]);

  if (removed) return null;

  return (
    <button
      type="button"
      onClick={finishImmediately}
      aria-label="Skip KOVA startup animation"
      data-testid="kova-startup-splash"
      data-boot-phase={phase}
      data-splash-end={Math.round(metrics.end)}
      style={{
        backgroundColor: SPLASH_COLORS.gradientTop,
        backgroundImage: SPLASH_FALLBACK_GRADIENT,
      }}
      className={`fixed inset-0 z-[220] block w-full h-full p-0 m-0 border-0 appearance-none cursor-pointer select-none overflow-hidden focus:outline-none transition-opacity duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        data-testid="kova-splash-canvas"
        className="block w-full h-full pointer-events-none"
      />
    </button>
  );
}

export default KovaStartupSplash;
