'use client';

import React, { useEffect, useRef } from 'react';

interface SquareWaveBackdropProps {
  spectrum: number[];
  getSpectrum?: (cols: number) => number[];
  isPlaying: boolean;
  cols?: number;
  rows?: number;
  className?: string;
}

/**
 * High-performance Canvas micro-square wave backdrop driven directly at ~36fps by the audio engine.
 * Reads live FFT / beat-synced levels every frame with zero React re-renders so the controller
 * wave dances tightly in rhythm with the playing song.
 */
export const SquareWaveBackdrop = React.memo(function SquareWaveBackdrop({
  spectrum,
  getSpectrum,
  isPlaying,
  cols = 44,
  rows = 6,
  className = '',
}: SquareWaveBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const spectrumRef = useRef<number[]>(spectrum);
  const getSpectrumRef = useRef(getSpectrum);
  const isPlayingRef = useRef<boolean>(isPlaying);
  const heightsRef = useRef<number[]>([]);
  const peaksRef = useRef<number[]>([]);

  useEffect(() => {
    spectrumRef.current = spectrum;
  }, [spectrum]);

  useEffect(() => {
    getSpectrumRef.current = getSpectrum;
  }, [getSpectrum]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (heightsRef.current.length !== cols) {
      heightsRef.current = Array.from({ length: cols }, (_, i) => 1.2 + Math.sin(i * 0.45) * 0.5);
      peaksRef.current = Array.from({ length: cols }, () => 1.5);
    }

    let rafId = 0;
    let standbyTimer: ReturnType<typeof setTimeout> | null = null;
    let lastDraw = 0;
    let phase = 0;
    let cachedSignal = '#ff5a1f';
    let cachedText = '#f4f3ee';
    let lastColorRead = 0;

    const readThemeColors = (now: number) => {
      if (now - lastColorRead < 500) return;
      lastColorRead = now;
      const styles = getComputedStyle(document.documentElement);
      cachedSignal = styles.getPropertyValue('--kova-signal').trim() || '#ff5a1f';
      cachedText = styles.getPropertyValue('--kova-text').trim() || '#f4f3ee';
    };

    const drawStep = (now: number) => {
      const parent = canvas.parentElement;
      const w = parent ? parent.clientWidth : 320;
      const h = parent ? parent.clientHeight : 64;
      if (w <= 0 || h <= 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      readThemeColors(now);
      const playing = isPlayingRef.current;
      phase += playing ? 0.28 : 0.06;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const gapX = w / cols;
      const sq = Math.max(2.8, Math.min(4.6, gapX * 0.48));
      const gapY = Math.max(sq + 2.0, (h - 6) / rows);

      // Pull real-time audio spectrum directly from engine when available!
      const liveSpec =
        playing && getSpectrumRef.current
          ? getSpectrumRef.current(cols)
          : spectrumRef.current;
      const curHeights = heightsRef.current;
      const curPeaks = peaksRef.current;

      for (let c = 0; c < cols; c++) {
        const sv = liveSpec.length > 0 ? liveSpec[c % liveSpec.length] ?? 0.2 : 0.2;
        const targetRows = playing
          ? Math.max(1, Math.min(rows, sv * rows * 1.06))
          : Math.max(0.9, Math.min(rows * 0.42, (0.18 + Math.sin(phase + c * 0.32) * 0.11) * rows));

        // Fast attack, smooth musical release
        const lerp = targetRows > curHeights[c] ? (playing ? 0.56 : 0.22) : playing ? 0.24 : 0.14;
        curHeights[c] += (targetRows - curHeights[c]) * lerp;

        if (curHeights[c] >= curPeaks[c]) {
          curPeaks[c] = curHeights[c];
        } else {
          curPeaks[c] = Math.max(curHeights[c], curPeaks[c] - (playing ? 0.16 : 0.08));
        }

        const litCount = Math.max(1, Math.min(rows, Math.round(curHeights[c])));
        const peakRow = Math.max(litCount - 1, Math.min(rows - 1, Math.round(curPeaks[c]) - 1));

        const x = c * gapX + (gapX - sq) * 0.5;
        for (let r = 0; r < rows; r++) {
          const y = h - 4 - (r + 1) * gapY + (gapY - sq);
          const isPeak = r === peakRow;
          const isLit = r < litCount;

          if (isPeak) {
            ctx.globalAlpha = playing ? 0.92 : 0.36;
            ctx.fillStyle = cachedSignal;
          } else if (isLit) {
            ctx.globalAlpha = playing ? 0.28 + (r / rows) * 0.22 : 0.14;
            ctx.fillStyle = r >= rows - 2 && playing ? cachedSignal : cachedText;
          } else {
            ctx.globalAlpha = 0.05;
            ctx.fillStyle = cachedText;
          }
          ctx.beginPath();
          ctx.roundRect(x, y, sq, sq, 1.1);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };

    const isCoarseMobile =
      window.matchMedia?.('(pointer: coarse)').matches ||
      /Android|iPhone|iPad|iPod|Mobile|wv|Capacitor/i.test(navigator.userAgent || '');
    const activeFrameMs = isCoarseMobile ? 42 : 28;

    const scheduleNext = () => {
      if (document.hidden) return;
      if (isPlayingRef.current) {
        rafId = window.requestAnimationFrame(loop);
      } else {
        standbyTimer = setTimeout(() => {
          if (!document.hidden) drawStep(performance.now());
          scheduleNext();
        }, 900);
      }
    };

    const loop = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      if (now - lastDraw >= activeFrameMs) {
        lastDraw = now;
        drawStep(now);
      }
      scheduleNext();
    };

    const onVisibility = () => {
      if (!document.hidden && !rafId && !standbyTimer) {
        drawStep(performance.now());
        scheduleNext();
      } else if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (standbyTimer) {
          clearTimeout(standbyTimer);
          standbyTimer = null;
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    if (!document.hidden) {
      drawStep(performance.now());
      scheduleNext();
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (rafId) window.cancelAnimationFrame(rafId);
      if (standbyTimer) clearTimeout(standbyTimer);
    };
  }, [cols, rows, isPlaying]);

  return (
    <div
      aria-hidden="true"
      data-testid="music-controls-square-wave"
      className={`pointer-events-none select-none overflow-hidden ${className}`}
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
});
