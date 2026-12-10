'use client';

import React, { useEffect, useRef } from 'react';
import { buildClockSyncedWaveFrame, type AudioWaveFrame } from '@/lib/audio-wave';
import { startFrameLoop } from '@/lib/perf-profile';
import { usePerfFlags } from './PerfProvider';

interface SyncedStudioWaveProps {
  isPlaying: boolean;
  getWaveFrame?: (barCount?: number) => AudioWaveFrame;
  height?: number;
  className?: string;
}

const BAR_COUNT = 44;

function parseCssRgb(color: string): [number, number, number] {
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
  const m = trimmed.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  return [229, 83, 26];
}

export function SyncedStudioWave({
  isPlaying,
  getWaveFrame,
  height = 72,
  className = '',
}: SyncedStudioWaveProps) {
  const { visualizers, capFps } = usePerfFlags();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isPlayingRef = useRef(isPlaying);
  const getWaveFrameRef = useRef(getWaveFrame);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    getWaveFrameRef.current = getWaveFrame;
  }, [getWaveFrame]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const smoothedBands = new Float32Array(BAR_COUNT).fill(0.08);
    let smoothAmp = 0.08;
    let width = 320;
    let canvasH = height;
    let cachedRgb: [number, number, number] = [229, 83, 26];
    let isDark = false;
    let lastThemeCheck = 0;
    let lastIdleDraw = 0;

    const refreshTheme = () => {
      const style = window.getComputedStyle(document.documentElement);
      cachedRgb = parseCssRgb(style.getPropertyValue('--kova-signal') || '#e5531a');
      isDark = document.documentElement.classList.contains('dark');
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(120, rect.width);
      canvasH = Math.max(44, rect.height || height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(canvasH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    refreshTheme();
    resize();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);

    const draw = (now: number) => {
      // Paused waveform only breathes: ~10fps looks the same and costs a tenth.
      if (!isPlayingRef.current && now - lastIdleDraw < 96) return;
      lastIdleDraw = now;

      if (now - lastThemeCheck > 600) {
        lastThemeCheck = now;
        refreshTheme();
      }

      const playing = isPlayingRef.current;
      const frame =
        getWaveFrameRef.current?.(BAR_COUNT) ??
        buildClockSyncedWaveFrame({
          isPlaying: playing,
          songTimeSec: now / 1000,
          barCount: BAR_COUNT,
          idleClockSec: now / 1000,
        });

      const targetAmp = playing ? frame.amplitude : 0.06;
      smoothAmp += (targetAmp - smoothAmp) * (targetAmp > smoothAmp ? 0.36 : 0.16);

      for (let i = 0; i < BAR_COUNT; i++) {
        // Mirror spectrum around center for studio-balanced symmetry
        const centerDist = Math.abs(i - (BAR_COUNT - 1) / 2) / ((BAR_COUNT - 1) / 2);
        const srcIdx = Math.min(frame.bands.length - 1, Math.floor(centerDist * (frame.bands.length - 1)));
        const raw = frame.bands[srcIdx] ?? 0.08;
        const target = playing ? Math.max(0.08, Math.min(1, raw * (0.72 + smoothAmp * 0.45))) : 0.06 + 0.02 * Math.sin(frame.phase + i * 0.35);
        smoothedBands[i] += (target - smoothedBands[i]) * (target > smoothedBands[i] ? 0.38 : 0.16);
      }

      const [r, g, b] = cachedRgb;
      const midY = canvasH * 0.5;
      ctx.clearRect(0, 0, width, canvasH);

      // Subtle center baseline
      ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(6, midY);
      ctx.lineTo(width - 6, midY);
      ctx.stroke();

      // Symmetric amplitude bars synced to live audio bands
      const padX = 8;
      const usableW = Math.max(40, width - padX * 2);
      const step = usableW / BAR_COUNT;
      const barW = Math.max(2, Math.min(4.5, step * 0.56));
      const maxHalfH = canvasH * 0.42;

      for (let i = 0; i < BAR_COUNT; i++) {
        const t = i / (BAR_COUNT - 1);
        const edgeEnv = 0.32 + 0.68 * Math.sin(t * Math.PI);
        const halfH = Math.max(2.5, smoothedBands[i] * maxHalfH * edgeEnv);
        const x = padX + i * step + (step - barW) * 0.5;
        const alpha = playing ? 0.24 + smoothedBands[i] * 0.58 : 0.16;

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.roundRect(x, midY - halfH, barW, halfH * 2, barW * 0.5);
        ctx.fill();
      }

      // Live time-domain oscilloscope crest overlay locked to PCM waveform & amplitude
      const wf = frame.waveform;
      if (wf.length >= 4) {
        const wfAmp = canvasH * (playing ? 0.34 * (0.4 + smoothAmp * 0.8) : 0.08);
        ctx.beginPath();
        for (let i = 0; i < wf.length; i++) {
          const t = i / (wf.length - 1);
          const x = padX + t * usableW;
          const env = Math.sin(t * Math.PI);
          const y = midY + wf[i] * wfAmp * env;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${(playing ? 0.88 : 0.35).toFixed(2)})`;
        ctx.lineWidth = playing ? 1.8 : 1.2;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke();
      }

    };

    // Goes through the governor like every other canvas: cap at 30fps when the
    // device or the user asks for it, and stop while the tab is hidden.
    if (!visualizers) {
      draw(performance.now());
      return () => {
        ro?.disconnect();
      };
    }

    const loop = startFrameLoop({ fps: capFps ? 30 : 60, element: canvas, onFrame: draw });
    return () => {
      loop.stop();
      ro?.disconnect();
    };
  }, [height, visualizers, capFps]);

  return (
    <div
      data-testid="extended-player-music-wave"
      className={`relative w-full rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)]/85 backdrop-blur-xl px-2 py-1.5 overflow-hidden ${className}`}
      style={{ height }}
    >
      <canvas ref={canvasRef} className="w-full h-full block" aria-hidden="true" />
    </div>
  );
}
