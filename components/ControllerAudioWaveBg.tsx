'use client';

import React, { useEffect, useRef } from 'react';
import { buildClockSyncedWaveFrame, type AudioWaveFrame } from '@/lib/audio-wave';
import {
  computeSmoothFactor,
  createFrameStepDownGuard,
  getCachedSignalTheme,
  getInitialMotionTier,
  subscribeThemeChange,
} from '@/lib/motion-tier';

interface ControllerAudioWaveBgProps {
  isPlaying: boolean;
  getAudioBands?: (bars: number) => number[];
  getWaveFrame?: (bars?: number) => AudioWaveFrame;
  /** Compact variant for the mobile mini-player bar */
  compact?: boolean;
  /** Surface identifier so Hero Banner, Transport Deck, and Extended Player Sheet stay distinguishable */
  variant?: 'deck' | 'hero' | 'sheet';
}

const BAND_COUNT = 32;

const LAYER_CONFIGS = [
  { offset: 0, freq: 0.85, amp: 1.05, fillAlpha: 0.11, strokeAlpha: 0.16, lineWidth: 1.1 },
  { offset: 1, freq: 1.2, amp: 0.92, fillAlpha: 0.14, strokeAlpha: 0.26, lineWidth: 1.35 },
  { offset: 2, freq: 1.65, amp: 0.72, fillAlpha: 0.08, strokeAlpha: 0.34, lineWidth: 1.5 },
] as const;

export function ControllerAudioWaveBg({
  isPlaying,
  getAudioBands,
  getWaveFrame,
  compact = false,
  variant = 'deck',
}: ControllerAudioWaveBgProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isPlayingRef = useRef(isPlaying);
  const getAudioBandsRef = useRef(getAudioBands);
  const getWaveFrameRef = useRef(getWaveFrame);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    getAudioBandsRef.current = getAudioBands;
  }, [getAudioBands]);

  useEffect(() => {
    getWaveFrameRef.current = getWaveFrame;
  }, [getWaveFrame]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const smoothed = new Float32Array(BAND_COUNT).fill(0.06);
    const ptsX = new Float32Array(BAND_COUNT);
    const ptsY = new Float32Array(BAND_COUNT);
    const cachedGrads: Array<CanvasGradient | null> = [null, null, null];
    const stepGuard = createFrameStepDownGuard({
      slowThresholdMs: 28,
      consecutiveLimit: 16,
      initialLite: getInitialMotionTier() === 'lite',
    });

    let smoothEnergy = 0.06;
    let rafId = 0;
    let width = 0;
    let height = 0;
    let lastNow = performance.now();
    let lastDrawMs = 0;

    let { rgb: cachedRgb, isDark: isDarkTheme } = getCachedSignalTheme();

    const getBaseYRatio = (layerOffset: number): number => {
      if (layerOffset === 0) return variant === 'hero' ? 0.82 : variant === 'sheet' ? 0.86 : 0.74;
      if (layerOffset === 1) return variant === 'hero' ? 0.87 : variant === 'sheet' ? 0.9 : 0.79;
      return variant === 'hero' ? 0.91 : variant === 'sheet' ? 0.93 : 0.83;
    };

    const heightFactor = variant === 'hero' ? 0.34 : variant === 'sheet' ? 0.24 : compact ? 0.38 : 0.42;

    const rebuildGradients = () => {
      if (height <= 1) return;
      const [r, g, b] = cachedRgb;
      for (let i = 0; i < LAYER_CONFIGS.length; i++) {
        const cfg = LAYER_CONFIGS[i];
        const baseY = height * getBaseYRatio(cfg.offset);
        const maxAmp = height * heightFactor * cfg.amp;
        const grad = ctx.createLinearGradient(0, Math.max(0, baseY - maxAmp), 0, height);
        grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 1)`);
        grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
        cachedGrads[i] = grad;
      }
    };

    const isCoarseMobileDevice =
      window.matchMedia?.('(pointer: coarse)').matches ||
      /Android|iPhone|iPad|iPod|Mobile|wv|Capacitor/i.test(navigator.userAgent || '');

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = isCoarseMobileDevice || stepGuard.isLite() ? 1.0 : Math.min(window.devicePixelRatio || 1, 1.35);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      const targetW = Math.round(width * dpr);
      const targetH = Math.round(height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (let i = 0; i < BAND_COUNT; i++) {
        ptsX[i] = (i / (BAND_COUNT - 1)) * width;
      }
      rebuildGradients();
    };

    const unsubscribeTheme = subscribeThemeChange(() => {
      const next = getCachedSignalTheme();
      cachedRgb = next.rgb;
      isDarkTheme = next.isDark;
      rebuildGradients();
    });

    resize();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);

    const drawRibbonWave = (
      layerIdx: number,
      syncedPhase: number,
      waveform: readonly number[],
      alphaMult: number,
    ) => {
      const cfg = LAYER_CONFIGS[layerIdx];
      const grad = cachedGrads[layerIdx];
      if (!grad) return;

      const [r, g, b] = cachedRgb;
      const baseY = height * getBaseYRatio(cfg.offset);
      const maxAmp = height * heightFactor * cfg.amp;
      const wfLen = waveform.length;
      const phaseTerm = syncedPhase * (0.55 + cfg.offset * 0.18) + cfg.offset * 1.9;
      const freqTerm = Math.PI * (3.0 * cfg.freq);

      for (let i = 0; i < BAND_COUNT; i++) {
        const t = i / (BAND_COUNT - 1);
        const edgeFade = Math.sin(t * Math.PI);
        const bandVal = smoothed[i];
        const wfSample = wfLen > 0 ? waveform[Math.min(wfLen - 1, Math.floor(t * wfLen))] : 0;
        const carrier = Math.sin(t * freqTerm + phaseTerm) * 0.52 + wfSample * 0.48;
        const displacement =
          (bandVal * 0.72 + smoothEnergy * 0.42) * carrier * maxAmp * (0.35 + 0.65 * edgeFade);
        const lift = bandVal * maxAmp * 0.28 * edgeFade;
        ptsY[i] = Math.max(4, Math.min(height - 3, baseY - lift + displacement));
      }

      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(ptsX[0], ptsY[0]);
      for (let i = 0; i < BAND_COUNT - 1; i++) {
        ctx.quadraticCurveTo(
          ptsX[i],
          ptsY[i],
          (ptsX[i] + ptsX[i + 1]) * 0.5,
          (ptsY[i] + ptsY[i + 1]) * 0.5,
        );
      }
      ctx.lineTo(ptsX[BAND_COUNT - 1], ptsY[BAND_COUNT - 1]);
      ctx.lineTo(width, height);
      ctx.closePath();

      ctx.globalAlpha = Math.min(1, cfg.fillAlpha * alphaMult);
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(ptsX[0], ptsY[0]);
      for (let i = 0; i < BAND_COUNT - 1; i++) {
        ctx.quadraticCurveTo(
          ptsX[i],
          ptsY[i],
          (ptsX[i] + ptsX[i + 1]) * 0.5,
          (ptsY[i] + ptsY[i + 1]) * 0.5,
        );
      }
      ctx.lineTo(ptsX[BAND_COUNT - 1], ptsY[BAND_COUNT - 1]);
      ctx.globalAlpha = Math.min(1, cfg.strokeAlpha * alphaMult);
      ctx.strokeStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.lineWidth = cfg.lineWidth;
      ctx.stroke();
    };

    const drawFrame = (now: number, dtSec: number): boolean => {
      const playing = isPlayingRef.current;
      const syncedFrame =
        getWaveFrameRef.current?.(BAND_COUNT) ??
        (() => {
          const fallback = buildClockSyncedWaveFrame({
            isPlaying: playing,
            songTimeSec: now / 1000,
            barCount: BAND_COUNT,
            idleClockSec: now / 1000,
          });
          const legacyBands = playing ? getAudioBandsRef.current?.(BAND_COUNT) : null;
          if (legacyBands && legacyBands.length === BAND_COUNT) {
            let sum = 0;
            for (let i = 0; i < BAND_COUNT; i++) sum += legacyBands[i];
            return {
              ...fallback,
              bands: legacyBands,
              amplitude: Math.max(0.08, Math.min(1, (sum / BAND_COUNT) * 1.4)),
            };
          }
          return fallback;
        })();

      const syncedPhase = reducedMotion ? 0 : syncedFrame.phase;
      const upRate = computeSmoothFactor(0.38, dtSec);
      const downRate = computeSmoothFactor(0.2, dtSec);
      const energyUp = computeSmoothFactor(0.34, dtSec);
      const energyDown = computeSmoothFactor(0.2, dtSec);
      const halfSpan = (BAND_COUNT - 1) / 2;
      const bandsLen = syncedFrame.bands.length;
      let stillMoving = false;

      for (let i = 0; i < BAND_COUNT; i++) {
        const distFromCenter = Math.abs(i - halfSpan) / halfSpan;
        const mappedIdx = Math.min(bandsLen - 1, Math.floor(distFromCenter * (bandsLen - 1)));
        const bandSample = Math.max(0, Math.min(1, syncedFrame.bands[mappedIdx] ?? 0));
        const target =
          playing && syncedFrame.amplitude > 0.01
            ? Math.pow(bandSample, 0.85) * (0.68 + syncedFrame.amplitude * 0.42)
            : 0;
        const rate = target > smoothed[i] ? upRate : downRate;
        smoothed[i] += (target - smoothed[i]) * rate;
        if (smoothed[i] < 0.004) smoothed[i] = 0;
        else stillMoving = true;
      }

      const targetEnergy = playing && syncedFrame.amplitude > 0.01 ? syncedFrame.amplitude : 0;
      smoothEnergy += (targetEnergy - smoothEnergy) * (targetEnergy > smoothEnergy ? energyUp : energyDown);
      if (smoothEnergy < 0.004) smoothEnergy = 0;
      else stillMoving = true;

      ctx.clearRect(0, 0, width, height);

      const themeBoost = isDarkTheme ? 1.2 : 1.0;
      const surfaceScale = variant === 'hero' ? 0.78 : variant === 'sheet' ? 0.85 : 1.0;
      const activeBoost = (playing ? Math.min(1, 0.35 + smoothEnergy * 0.85) : 0.25) * surfaceScale;
      const alphaMult = themeBoost * activeBoost;

      drawRibbonWave(0, syncedPhase, syncedFrame.waveform, alphaMult);
      drawRibbonWave(1, syncedPhase, syncedFrame.waveform, alphaMult);
      if (!compact) {
        drawRibbonWave(2, syncedPhase, syncedFrame.waveform, alphaMult);
      }
      ctx.globalAlpha = 1;

      return playing || stillMoving;
    };

    const isCoarseMobile =
      window.matchMedia?.('(pointer: coarse)').matches ||
      /Android|iPhone|iPad|iPod|Mobile|wv|Capacitor/i.test(navigator.userAgent || '');

    const render = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }

      const isLite = isCoarseMobile || stepGuard.isLite();
      // Smooth ~40fps desktop / ~24fps mobile to drastically reduce continuous GPU & battery draw
      const budgetMs = isLite ? 42 : 24;
      if (now - lastDrawMs >= budgetMs) {
        const dtSec = Math.min(0.08, Math.max(0.001, (now - lastNow) / 1000));
        lastNow = now;
        lastDrawMs = now;
        const frameStart = performance.now();
        const keepRunning = drawFrame(now, dtSec);
        stepGuard.recordFrameDuration(performance.now() - frameStart);
        if (!keepRunning) {
          rafId = 0;
          return;
        }
      }
      rafId = window.requestAnimationFrame(render);
    };

    const startLoopIfNeeded = () => {
      if (rafId || document.hidden) return;
      lastNow = performance.now();
      rafId = window.requestAnimationFrame(render);
    };

    const onVisibilityChange = () => {
      if (!document.hidden && isPlayingRef.current) {
        startLoopIfNeeded();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const active = drawFrame(performance.now(), 1 / 60);
    if (active && !reducedMotion) {
      startLoopIfNeeded();
    }

    return () => {
      unsubscribeTheme();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, [compact, variant, isPlaying]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] z-0"
    >
      <canvas
        ref={canvasRef}
        data-testid={variant === 'deck' ? 'controller-audio-wave' : `controller-audio-wave-${variant}`}
        className="block w-full h-full opacity-95"
      />
    </div>
  );
}
