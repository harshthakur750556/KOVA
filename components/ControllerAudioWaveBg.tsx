'use client';

import React, { useEffect, useRef } from 'react';
import { buildClockSyncedWaveFrame, type AudioWaveFrame } from '@/lib/audio-wave';
import { startFrameLoop } from '@/lib/perf-profile';
import { usePerfFlags } from './PerfProvider';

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

function parseHexToRgb(color: string): [number, number, number] {
  const trimmed = color.trim();
  if (trimmed.startsWith('#')) {
    const hex = trimmed.slice(1);
    if (hex.length === 3) {
      return [
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
      ];
    }
    if (hex.length >= 6) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
      ];
    }
  }
  const rgbMatch = trimmed.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (rgbMatch) {
    return [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])];
  }
  return [229, 83, 26];
}

export function ControllerAudioWaveBg({
  isPlaying,
  getAudioBands,
  getWaveFrame,
  compact = false,
  variant = 'deck',
}: ControllerAudioWaveBgProps) {
  const { visualizers, capFps } = usePerfFlags();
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
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const smoothed = new Float32Array(BAND_COUNT).fill(0.06);
    let smoothEnergy = 0.06;

    let width = 0;
    let height = 0;
    let cachedRgb: [number, number, number] = [229, 83, 26];
    let isDarkTheme = false;
    let lastThemeCheck = 0;
    let lastIdleDraw = 0;

    const refreshThemeColors = () => {
      const rootStyle = window.getComputedStyle(document.documentElement);
      const sig = rootStyle.getPropertyValue('--kova-signal') || '#e5531a';
      cachedRgb = parseHexToRgb(sig);
      isDarkTheme = document.documentElement.classList.contains('dark');
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    refreshThemeColors();
    resize();

    // A static (non-animated) meter is only painted on resize and on state change,
    // so the observer has to repaint it as well as measure it.
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            resize();
            if (!visualizers) render(performance.now());
          })
        : null;
    ro?.observe(canvas);

    const drawRibbonWave = (
      layerOffset: number,
      freqScale: number,
      ampScale: number,
      fillAlpha: number,
      strokeAlpha: number,
      lineWidth: number,
      baseYRatio: number,
      syncedPhase: number,
      waveform: readonly number[],
    ) => {
      const [r, g, b] = cachedRgb;
      const baseY = height * baseYRatio;
      const heightFactor = variant === 'hero' ? 0.34 : variant === 'sheet' ? 0.24 : compact ? 0.38 : 0.42;
      const maxAmp = height * heightFactor * ampScale;
      const pts: Array<{ x: number; y: number }> = [];

      for (let i = 0; i < BAND_COUNT; i++) {
        const t = i / (BAND_COUNT - 1);
        const x = t * width;
        const edgeFade = Math.sin(t * Math.PI);
        const bandVal = smoothed[i];
        const wfIdx = Math.min(waveform.length - 1, Math.floor(t * waveform.length));
        const wfSample = waveform.length > 0 ? waveform[wfIdx] : 0;

        const carrier =
          Math.sin(t * Math.PI * (3.0 * freqScale) + syncedPhase * (0.55 + layerOffset * 0.18) + layerOffset * 1.9) *
            0.52 +
          wfSample * 0.48;

        const displacement =
          (bandVal * 0.72 + smoothEnergy * 0.42) * carrier * maxAmp * (0.35 + 0.65 * edgeFade);
        const lift = bandVal * maxAmp * 0.28 * edgeFade;
        pts.push({
          x,
          y: Math.max(4, Math.min(height - 3, baseY - lift + displacement)),
        });
      }

      if (pts.length < 2) return;

      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(pts[0].x, pts[0].y);
      for (let i = 0; i < pts.length - 1; i++) {
        const midX = (pts[i].x + pts[i + 1].x) * 0.5;
        const midY = (pts[i].y + pts[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.lineTo(width, height);
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, baseY - maxAmp, 0, height);
      grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${fillAlpha.toFixed(3)})`);
      grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 0; i < pts.length - 1; i++) {
        const midX = (pts[i].x + pts[i + 1].x) * 0.5;
        const midY = (pts[i].y + pts[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
      }
      ctx.lineTo(last.x, last.y);
      ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${strokeAlpha.toFixed(3)})`;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    };

    const render = (now: number) => {
      // Paused wave only breathes slowly: ~10fps is visually identical and far cheaper
      // than repainting a full spectrum ribbon every frame.
      if (!isPlayingRef.current && now - lastIdleDraw < 96) return;
      lastIdleDraw = now;

      if (now - lastThemeCheck > 600) {
        lastThemeCheck = now;
        refreshThemeColors();
      }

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
            const avg = legacyBands.reduce((a, b) => a + b, 0) / BAND_COUNT;
            return { ...fallback, bands: legacyBands, amplitude: Math.max(0.08, Math.min(1, avg * 1.4)) };
          }
          return fallback;
        })();

      const syncedPhase = reducedMotion ? 0 : syncedFrame.phase;

      for (let i = 0; i < BAND_COUNT; i++) {
        const distFromCenter = Math.abs(i - (BAND_COUNT - 1) / 2) / ((BAND_COUNT - 1) / 2);
        const mappedIdx = Math.min(syncedFrame.bands.length - 1, Math.floor(distFromCenter * (syncedFrame.bands.length - 1)));
        const bandSample = Math.max(0, Math.min(1, syncedFrame.bands[mappedIdx] ?? 0.06));
        const target = playing
          ? Math.pow(bandSample, 0.85) * (0.68 + syncedFrame.amplitude * 0.42) + 0.06
          : 0.055 + 0.025 * Math.sin((i / (BAND_COUNT - 1)) * Math.PI * 2 + syncedPhase * 0.7);
        const rate = target > smoothed[i] ? 0.36 : 0.14;
        smoothed[i] += (target - smoothed[i]) * rate;
      }

      const targetEnergy = playing ? Math.max(0.1, syncedFrame.amplitude) : 0.06;
      smoothEnergy += (targetEnergy - smoothEnergy) * (targetEnergy > smoothEnergy ? 0.32 : 0.15);

      ctx.clearRect(0, 0, width, height);

      const themeBoost = isDarkTheme ? 1.2 : 1.0;
      const surfaceScale = variant === 'hero' ? 0.78 : variant === 'sheet' ? 0.85 : 1.0;
      const activeBoost = (playing ? 1.0 : 0.42) * surfaceScale;

      drawRibbonWave(
        0,
        0.85,
        1.05,
        0.11 * themeBoost * activeBoost,
        0.16 * themeBoost * activeBoost,
        1.1,
        variant === 'hero' ? 0.82 : variant === 'sheet' ? 0.86 : 0.74,
        syncedPhase,
        syncedFrame.waveform,
      );
      drawRibbonWave(
        1,
        1.2,
        0.92,
        0.14 * themeBoost * activeBoost,
        0.26 * themeBoost * activeBoost,
        1.35,
        variant === 'hero' ? 0.87 : variant === 'sheet' ? 0.90 : 0.79,
        syncedPhase,
        syncedFrame.waveform,
      );
      if (!compact) {
        drawRibbonWave(
          2,
          1.65,
          0.72,
          0.08 * themeBoost * activeBoost,
          0.34 * themeBoost * activeBoost,
          1.5,
          variant === 'hero' ? 0.91 : variant === 'sheet' ? 0.93 : 0.83,
          syncedPhase,
          syncedFrame.waveform,
        );
      }

    };

    // 30fps is plenty for a slowly moving spectrum ribbon; the governor also stops
    // the loop entirely while the tab is hidden or the player scrolls off screen.
    // Visualizers switched off: paint one frame so the meter still reads as the
    // same object, then stop. No rAF, no per-frame allocation.
    if (!visualizers) {
      render(performance.now());
      const onResize = () => render(performance.now());
      window.addEventListener('resize', onResize);
      return () => {
        window.removeEventListener('resize', onResize);
        ro?.disconnect();
      };
    }

    const loop = startFrameLoop({ fps: capFps ? 30 : 60, element: canvas, onFrame: render });
    return () => {
      loop.stop();
      ro?.disconnect();
    };
  }, [compact, variant, visualizers, capFps]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] z-0"
    >
      <canvas
        ref={canvasRef}
        data-testid={variant === 'deck' ? 'controller-audio-wave' : `controller-audio-wave-${variant}`}
        data-live={visualizers ? 'on' : 'static'}
        className="block w-full h-full opacity-95"
      />
    </div>
  );
}
