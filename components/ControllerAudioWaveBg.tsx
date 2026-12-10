'use client';

import React, { useEffect, useRef } from 'react';
import { startFrameLoop } from '@/lib/perf-profile';
import { usePerfFlags } from './PerfProvider';

interface ControllerAudioWaveBgProps {
  isPlaying: boolean;
  getAudioBands?: (bars: number) => number[];
  /** Compact variant for the mobile mini-player bar */
  compact?: boolean;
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
  compact = false,
}: ControllerAudioWaveBgProps) {
  const { visualizers, capFps } = usePerfFlags();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isPlayingRef = useRef(isPlaying);
  const getAudioBandsRef = useRef(getAudioBands);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    getAudioBandsRef.current = getAudioBands;
  }, [getAudioBands]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const smoothed = new Float32Array(BAND_COUNT);
    let smoothEnergy = 0;
    let phase = 0;
    let lastTime = performance.now();
    let lastIdleDraw = 0;

    let width = 0;
    let height = 0;
    let cachedRgb: [number, number, number] = [229, 83, 26];
    let isDarkTheme = false;
    let lastThemeCheck = 0;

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
    ) => {
      const [r, g, b] = cachedRgb;
      const baseY = height * baseYRatio;
      const maxAmp = height * (compact ? 0.38 : 0.42) * ampScale;
      const pts: Array<{ x: number; y: number }> = [];

      for (let i = 0; i < BAND_COUNT; i++) {
        const t = i / (BAND_COUNT - 1);
        const x = t * width;
        // Edge envelope tapers waves cleanly toward left/right rounded corners
        const edgeFade = Math.sin(t * Math.PI);
        const bandVal = smoothed[i];
        const carrier =
          Math.sin(t * Math.PI * (3.2 * freqScale) + phase * (1 + layerOffset * 0.35) + layerOffset * 1.9) *
          0.55 +
          Math.cos(t * Math.PI * (6.1 * freqScale) - phase * 1.35 + layerOffset * 2.4) * 0.45;

        const displacement =
          (bandVal * 0.85 + smoothEnergy * 0.25) * carrier * maxAmp * (0.35 + 0.65 * edgeFade);
        const lift = bandVal * maxAmp * 0.26 * edgeFade;
        pts.push({
          x,
          y: Math.max(4, Math.min(height - 3, baseY - lift + displacement)),
        });
      }

      if (pts.length < 2) return;

      // Smooth quadratic curve fill down to bottom edge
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

      // Luminous top crest line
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
      // Paused wave only breathes slowly: ~10fps is visually identical and far cheaper.
      if (!isPlayingRef.current && now - lastIdleDraw < 96) return;
      lastIdleDraw = now;

      const dt = Math.min(0.05, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;

      if (now - lastThemeCheck > 600) {
        lastThemeCheck = now;
        refreshThemeColors();
      }

      const playing = isPlayingRef.current;
      const rawBands = playing ? getAudioBandsRef.current?.(BAND_COUNT) : null;

      let rawMax = 0;
      let rawSum = 0;
      if (rawBands && rawBands.length === BAND_COUNT) {
        for (let i = 0; i < BAND_COUNT; i++) {
          const v = Number.isFinite(rawBands[i]) ? Math.max(0, Math.min(1, rawBands[i])) : 0;
          if (v > rawMax) rawMax = v;
          rawSum += v;
        }
      }

      // If Web Audio analyser reports real live FFT sound energy, sync directly to it;
      // if an external CORS stream returns flat 0s while playing, blend a subtle harmonic pulse.
      const hasLiveFft = playing && rawMax > 0.035;
      const speed = playing ? 1.8 + smoothEnergy * 3.4 : 0.42;
      if (!reducedMotion) {
        phase += dt * speed;
      }

      let energyAccum = 0;
      for (let i = 0; i < BAND_COUNT; i++) {
        let target = 0.04;
        if (hasLiveFft && rawBands) {
          // Mirror low-to-high spectrum symmetrically around center for balanced aesthetic motion
          const distFromCenter = Math.abs(i - (BAND_COUNT - 1) / 2) / ((BAND_COUNT - 1) / 2);
          const mappedIdx = Math.min(BAND_COUNT - 1, Math.floor(distFromCenter * (BAND_COUNT - 1)));
          const fftVal = Math.max(0, Math.min(1, rawBands[mappedIdx] ?? 0));
          target = Math.pow(fftVal, 0.85) * 0.96 + 0.06;
        } else if (playing) {
          const t = i / (BAND_COUNT - 1);
          const pulse =
            0.34 +
            0.26 * Math.sin(t * Math.PI * 3.4 + phase * 1.4) +
            0.18 * Math.cos(t * Math.PI * 7.2 - phase * 2.1);
          target = Math.max(0.1, Math.min(0.82, pulse));
        } else {
          // Gentle calm breathing wave when paused
          const t = i / (BAND_COUNT - 1);
          target = 0.055 + 0.025 * Math.sin(t * Math.PI * 2 + phase * 0.7);
        }

        const rate = target > smoothed[i] ? 0.34 : 0.13;
        smoothed[i] += (target - smoothed[i]) * rate;
        energyAccum += smoothed[i];
      }

      const avgEnergy = energyAccum / BAND_COUNT;
      const targetEnergy = hasLiveFft ? Math.min(1, (rawSum / BAND_COUNT) * 1.5) : avgEnergy;
      smoothEnergy += (targetEnergy - smoothEnergy) * 0.18;

      ctx.clearRect(0, 0, width, height);

      const themeBoost = isDarkTheme ? 1.2 : 1.0;
      const activeBoost = playing ? 1.0 : 0.42;

      // Back wide bass ribbon
      drawRibbonWave(
        0,
        0.85,
        1.05,
        0.11 * themeBoost * activeBoost,
        0.16 * themeBoost * activeBoost,
        1.1,
        0.74,
      );
      // Mid harmonic spectrum ribbon
      drawRibbonWave(
        1,
        1.2,
        0.92,
        0.14 * themeBoost * activeBoost,
        0.26 * themeBoost * activeBoost,
        1.35,
        0.79,
      );
      // Front crisp beat-reactive wave crest
      if (!compact) {
        drawRibbonWave(
          2,
          1.65,
          0.72,
          0.08 * themeBoost * activeBoost,
          0.34 * themeBoost * activeBoost,
          1.5,
          0.83,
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
  }, [compact, visualizers, capFps]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] z-0"
    >
      <canvas
        ref={canvasRef}
        data-testid="controller-audio-wave"
        data-live={visualizers ? 'on' : 'static'}
        className="block w-full h-full opacity-95"
      />
    </div>
  );
}
