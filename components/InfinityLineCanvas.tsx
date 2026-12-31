'use client';

import { useEffect, useRef, useState } from 'react';

interface InfinityLineCanvasProps {
  /** Increment whenever infinite repeat is selected to play the threaded Möbius-to-∞ animation inside the box. */
  triggerKey: number;
}

const PI = Math.PI;
const TAU = 2 * PI;
const THREAD_OFFSETS = [-0.4, -0.32, -0.24, -0.16, -0.08, 0, 0.08, 0.16, 0.24, 0.32, 0.4] as const;
const CYCLE_SECONDS = 7;

// Smootherstep easing
function ease(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * c * (c * (c * 6 - 15) + 10);
}

/**
 * Threaded Möbius strip twisting into an infinity (∞) shape with hidden-line
 * occlusion, metallic glint sweep, and an ∞ symbol train leading the pen.
 * Rendered strictly inside/on the Repeat Controls box with a transparent canvas
 * over a separate backdrop veil so destination-out cleanly hides back threads.
 * Plays one full 7-second cycle then fades out and unmounts (zero idle CPU).
 */
export function InfinityLineCanvas({ triggerKey }: InfinityLineCanvasProps) {
  const [playId, setPlayId] = useState(0);
  const lastKeyRef = useRef(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (triggerKey === 0 || triggerKey === lastKeyRef.current) return;
    lastKeyRef.current = triggerKey;
    setPlayId((n) => n + 1);
  }, [triggerKey]);

  useEffect(() => {
    if (playId === 0) return;
    const canvas = canvasRef.current;
    const overlay = overlayRef.current;
    if (!canvas) return;
    const g = canvas.getContext('2d');
    if (!g) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    const isCoarseMobile =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches ||
        /Android|iPhone|iPad|iPod|Mobile|wv|Capacitor/i.test(navigator.userAgent || ''));

    // Cache ink color once (zero getComputedStyle calls inside rAF loop)
    const isLight = document.documentElement.classList.contains('light');
    const inkColor = isLight ? '#111111' : '#f2f2f2';
    const N = isCoarseMobile ? 140 : 180;
    const maxDpr = isCoarseMobile ? 1.5 : 2;
    const du = TAU / N;

    let rafId = 0;
    let last = 0;
    let p = prefersReduced ? 0.66 : 0;
    let T = 0;
    let holdTimer: number | null = null;
    let disposed = false;

    const drawFrame = () => {
      const W = canvas.clientWidth;
      const H = canvas.clientHeight;
      if (W <= 0 || H <= 0) return;

      const r = Math.min(window.devicePixelRatio || 1, maxDpr);
      const targetW = Math.round(W * r);
      const targetH = Math.round(H * r);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      g.setTransform(r, 0, 0, r, 0, 0);
      g.clearRect(0, 0, W, H);
      g.strokeStyle = inkColor;
      g.fillStyle = inkColor;
      g.lineCap = 'round';
      g.lineJoin = 'round';

      const e = ease((p - 0.4) / 0.22); // twist amount 0..1
      const tilt = 0.95 * (1 - e) + 0.14 * e;
      const yaw = 0.3 * Math.sin(TAU * p) * (1 - 0.5 * e);
      const S = Math.min(W / 3.9, H / 2.5);
      const hi = 2 * TAU * ease(p / 0.38); // draw front
      const lo = 2 * TAU * ease((p - 0.76) / 0.22); // erase front

      const pt = (u: number, v: number): [number, number, number] => {
        // Möbius strip
        const rad = 1 + v * Math.cos(u / 2);
        let x = rad * Math.cos(u);
        const y = rad * Math.sin(u);
        const z = v * Math.sin(u / 2);
        // Twist about the x axis into an infinity figure-8
        const th = (e * PI * (1 - x)) / 2;
        const y1 = y * Math.cos(th) - z * Math.sin(th);
        const z1 = y * Math.sin(th) + z * Math.cos(th);
        x *= 1 + 0.5 * e;
        // Camera tilt and sway
        const y2 = y1 * Math.cos(tilt) - z1 * Math.sin(tilt);
        const z2 = y1 * Math.sin(tilt) + z1 * Math.cos(tilt);
        const x3 = x * Math.cos(yaw) + z2 * Math.sin(yaw);
        const z3 = z2 * Math.cos(yaw) - x * Math.sin(yaw);
        const k = 1 + z3 * 0.07; // mild perspective
        return [W / 2 + x3 * S * k, H / 2 + y2 * S * k, z3];
      };

      const seen = (s: number) => s >= lo && s < hi;
      const q: Array<[number, number]> = [];
      for (let i = 0; i < N; i += 1) {
        const u = i * du;
        q.push([u, pt(u + du / 2, 0)[2]]);
      }
      q.sort((a, b) => a[1] - b[1]); // paint far to near

      for (let qi = 0; qi < q.length; qi += 1) {
        const u = q[qi][0];
        const z = q[qi][1];
        const first = seen(u);
        const second = seen(u + TAU); // pen lap 1 and lap 2

        const cut = (a: number, b: number) => {
          const P = [pt(u, a), pt(u + du, a), pt(u + du, b), pt(u, b)];
          g.globalCompositeOperation = 'destination-out';
          g.globalAlpha = 0.92;
          g.beginPath();
          g.moveTo(P[0][0], P[0][1]);
          g.lineTo(P[1][0], P[1][1]);
          g.lineTo(P[2][0], P[2][1]);
          g.lineTo(P[3][0], P[3][1]);
          g.fill();
          g.globalCompositeOperation = 'source-over';
        };
        if (first) cut(0, 0.4);
        if (second) cut(-0.4, 0);

        const glint = Math.pow(0.5 + 0.5 * Math.cos(u - T * 2.4), 8);
        const depth = Math.max(0, Math.min(1, (z + 1.2) / 2.4));
        for (let vi = 0; vi < THREAD_OFFSETS.length; vi += 1) {
          const v = THREAD_OFFSETS[vi];
          if (!(v < 0 ? second : first)) continue;
          const edge = Math.abs(v) > 0.39;
          const a = pt(u - du * 0.3, v);
          const b = pt(u + du * 1.3, v);
          g.globalAlpha = Math.min(1, (edge ? 0.65 : 0.25) + 0.3 * depth + 0.5 * glint * e);
          g.lineWidth = edge ? 2 : 1;
          g.beginPath();
          g.moveTo(a[0], a[1]);
          g.lineTo(b[0], b[1]);
          g.stroke();
        }
      }

      // Infinity symbol train leading the pen during drawing and erasing
      const drawing = p < 0.38;
      const erasing = p > 0.76;
      if (drawing || erasing) {
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        const lead = drawing ? hi : lo;
        for (let i = 6; i >= 0; i -= 1) {
          const s = (((lead - i * 0.17) % (2 * TAU)) + 2 * TAU) % (2 * TAU);
          const t = pt(s % TAU, s < TAU ? 0.2 : -0.2);
          g.globalAlpha = 1 - i * 0.13;
          g.font = `${24 - i * 2.2}px Georgia, serif`;
          g.fillText('∞', t[0], t[1]);
        }
      }
      g.globalAlpha = 1;

      // Smooth fade-in at start and fade-out at end of the cycle
      if (overlay) {
        const fadeIn = Math.min(1, p / 0.045);
        const fadeOut = p > 0.93 ? Math.max(0, 1 - (p - 0.93) / 0.07) : 1;
        overlay.style.opacity = prefersReduced ? '1' : (fadeIn * fadeOut).toFixed(3);
      }
    };

    if (prefersReduced) {
      drawFrame();
      holdTimer = window.setTimeout(() => {
        if (!disposed) setPlayId(0);
      }, 1800);
      return () => {
        disposed = true;
        if (holdTimer !== null) window.clearTimeout(holdTimer);
      };
    }

    const tick = (now: number) => {
      if (disposed) return;
      if (document.hidden) {
        setPlayId(0);
        return;
      }
      const dt = last ? Math.min(now - last, 50) / 1000 : 0;
      last = now;
      p += dt / CYCLE_SECONDS;
      T += dt;

      if (p >= 1) {
        setPlayId(0);
        return;
      }

      drawFrame();
      rafId = window.requestAnimationFrame(tick);
    };

    drawFrame();
    rafId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (holdTimer !== null) window.clearTimeout(holdTimer);
    };
  }, [playId]);

  if (playId === 0) return null;

  return (
    <div
      key={playId}
      ref={overlayRef}
      aria-hidden="true"
      data-testid="infinity-loop-overlay"
      className="kp-inf-overlay"
      style={{ opacity: 0 }}
    >
      <div className="kp-inf-veil" />
      <canvas
        ref={canvasRef}
        aria-label="Threaded Möbius strip twisting into an infinity shape"
        className="kp-inf-canvas"
      />
    </div>
  );
}

export default InfinityLineCanvas;
