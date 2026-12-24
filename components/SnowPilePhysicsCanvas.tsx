'use client';

import React, { useEffect, useRef } from 'react';
import type { ThemeMode } from '@/lib/types';
import {
  createSnowSimulation,
  disturbSnowAtPoint,
  stepSnowSimulation,
  syncSnowLedges,
  type SnowLedge,
} from '@/lib/snow-physics';

interface SnowPilePhysicsCanvasProps {
  theme?: ThemeMode;
  paused?: boolean;
}

/**
 * Active Winter Snow Piling Physics Layer.
 * Samples visible buttons, music cards, and hero banner ledges and simulates real falling
 * snowflakes that collide, accumulate into smooth drifts above UI elements, and scatter softly on touch/hover.
 */
export function SnowPilePhysicsCanvas({
  theme = 'dark',
  paused = false,
}: SnowPilePhysicsCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef<ThemeMode>(theme);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return;
    if (paused) {
      const clearCtx = canvas.getContext('2d');
      clearCtx?.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const isCoarseMobile =
      (window.matchMedia?.('(pointer: coarse)').matches ?? false) ||
      /Android|iPhone|iPad|iPod|Mobile|wv|Capacitor/i.test(navigator.userAgent || '');
    const staticMode = reducedMotion || isCoarseMobile;
    const sim = createSnowSimulation(window.innerWidth, window.innerHeight, isCoarseMobile ? 24 : 64);

    const scanLedges = () => {
      if (document.hidden) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      sim.width = Math.max(1, vw);
      sim.height = Math.max(1, vh);

      const selectors = [
        '[data-snow-ledge]',
        '[data-testid="home-hero-card"]',
        '[data-testid="music-track-card"]',
        'header button[data-testid="topbar-cloud-btn"]',
        '[data-testid="home-load-more-btn"]',
        '[data-testid="open-xenosong-page-btn"]',
        '[data-testid="creator-github-link"]',
      ].join(',');

      const nodes = document.querySelectorAll<HTMLElement>(selectors);
      const ledges: SnowLedge[] = [];
      let idx = 0;

      nodes.forEach((el) => {
        if (ledges.length >= 24) return;
        // Avoid piling snow inside dense tracklists or settings source rows
        if (el.closest('[data-testid="audio-sources-panel"]')) return;
        const rect = el.getBoundingClientRect();
        if (
          rect.width < 58 ||
          rect.height < 24 ||
          rect.bottom < 0 ||
          rect.top < 14 ||
          rect.top > vh - 102 ||
          rect.right < 0 ||
          rect.left > vw
        ) {
          return;
        }
        if (el.offsetParent === null) return;

        const isHero = el.getAttribute('data-testid') === 'home-hero-card';
        const isCard = el.getAttribute('data-testid') === 'music-track-card';
        const inset = isHero ? 16 : isCard ? 12 : 8;
        const left = Math.max(0, rect.left + inset);
        const right = Math.min(vw, rect.right - inset);
        if (right - left < 36) return;

        const prefix =
          el.getAttribute('data-testid') ||
          el.getAttribute('data-snow-ledge') ||
          'ledge';
        const stableKey = `${prefix}-${idx++}-${Math.round(rect.left / 24)}`;

        ledges.push({
          id: stableKey,
          left,
          right,
          top: rect.top + 1,
          maxHeight: isHero ? 10 : isCard ? 8 : 6,
        });
      });

      syncSnowLedges(sim, ledges, true);
    };

    scanLedges();
    const scanTimer = window.setInterval(scanLedges, staticMode ? 4000 : 2000);

    const onScrollOrResize = () => {
      scanLedges();
    };
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    window.addEventListener('scroll', onScrollOrResize, { capture: true, passive: true });

    let lastDisturb = 0;
    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastDisturb < 90) return;
      lastDisturb = now;
      disturbSnowAtPoint(sim, e.clientX, e.clientY, 42);
    };
    const onPointerDown = (e: PointerEvent) => {
      disturbSnowAtPoint(sim, e.clientX, e.clientY, 64);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });

    let rafId = 0;
    let lastFrame = performance.now();
    let lastDraw = 0;

    const renderFrame = (now: number) => {
      const dt = Math.min(0.06, Math.max(0.008, (now - lastFrame) / 1000));
      lastFrame = now;
      const elapsed = now / 1000;

      if (!staticMode && !document.hidden) {
        stepSnowSimulation(sim, dt, elapsed);
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const targetW = Math.round(sim.width * dpr);
      const targetH = Math.round(sim.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, sim.width, sim.height);

      const isLight = themeRef.current === 'light';

      // 1. Draw accumulated snow drifts actively piled above buttons & cards
      for (const pile of sim.piles.values()) {
        const { ledge, bins, binWidth } = pile;
        if (bins.length < 3) continue;
        let hasSnow = false;
        for (let i = 0; i < bins.length; i++) {
          if (bins[i] > 0.35) {
            hasSnow = true;
            break;
          }
        }
        if (!hasSnow) continue;

        ctx.beginPath();
        ctx.moveTo(ledge.left, ledge.top + 1.5);
        for (let i = 0; i < bins.length; i++) {
          const x = ledge.left + (i + 0.5) * binWidth;
          const y = ledge.top - bins[i];
          if (i === 0) {
            ctx.quadraticCurveTo(ledge.left + binWidth * 0.25, y, x, y);
          } else {
            const prevX = ledge.left + (i - 0.5) * binWidth;
            const prevY = ledge.top - bins[i - 1];
            const midX = (prevX + x) * 0.5;
            const midY = (prevY + y) * 0.5;
            ctx.quadraticCurveTo(prevX, prevY, midX, midY);
          }
        }
        ctx.lineTo(ledge.right, ledge.top + 1.5);
        ctx.closePath();

        const grad = ctx.createLinearGradient(0, ledge.top - ledge.maxHeight, 0, ledge.top + 2);
        if (isLight) {
          grad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
          grad.addColorStop(0.65, 'rgba(224, 242, 254, 0.92)');
          grad.addColorStop(1, 'rgba(125, 211, 252, 0.72)');
        } else {
          grad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
          grad.addColorStop(0.7, 'rgba(224, 242, 254, 0.88)');
          grad.addColorStop(1, 'rgba(56, 189, 248, 0.45)');
        }
        ctx.fillStyle = grad;
        ctx.fill();

        // Crisp glacial rim highlight on snow crest
        ctx.strokeStyle = isLight ? 'rgba(56, 189, 248, 0.48)' : 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = 0.85;
        ctx.stroke();
      }

      // 2. Draw crisp falling snow particles feeding the ledges
      for (let i = 0; i < sim.particles.length; i++) {
        const p = sim.particles[i];
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = isLight
          ? `rgba(14, 165, 233, ${Math.min(0.65, p.opacity * 0.6)})`
          : `rgba(240, 249, 255, ${p.opacity})`;
        ctx.fill();
      }
    };

    const loop = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      if (now - lastDraw >= 36) {
        lastDraw = now;
        renderFrame(now);
      }
      if (!staticMode) {
        rafId = window.requestAnimationFrame(loop);
      }
    };

    const onVisibility = () => {
      if (!document.hidden && !staticMode && !rafId) {
        lastFrame = performance.now();
        rafId = window.requestAnimationFrame(loop);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    renderFrame(performance.now());
    if (!staticMode) {
      rafId = window.requestAnimationFrame(loop);
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(scanTimer);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, { capture: true });
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [paused]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="snow-pile-physics-canvas"
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-[12]"
    />
  );
}
