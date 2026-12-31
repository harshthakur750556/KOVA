'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const INFINITY_EVENT = 'kova:infinity-activate';

export function triggerInfinityActivation(): void {
  if (typeof window === 'undefined') return;
  try {
    navigator.vibrate?.([18, 32, 46]);
  } catch {
    // ignore unsupported vibration
  }
  window.dispatchEvent(new CustomEvent(INFINITY_EVENT));
}

// Smooth Bernoulli-like lemniscate path generator centered at (0, 0)
function sampleLemniscate(t: number, rx: number, ry: number): [number, number] {
  const sinT = Math.sin(t);
  const cosT = Math.cos(t);
  const denom = 1 + sinT * sinT;
  const x = (rx * cosT) / denom;
  const y = (ry * sinT * cosT) / denom;
  return [x, y];
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
  color: string;
  twinkle: number;
  diamond: boolean;
}

export function InfinityActivationOverlay() {
  const [burstKey, setBurstKey] = useState(0);
  const [active, setActive] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onTrigger = () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
      setBurstKey((k) => k + 1);
      setActive(true);
      hideTimerRef.current = window.setTimeout(() => {
        setActive(false);
        hideTimerRef.current = null;
      }, 1520);
    };
    window.addEventListener(INFINITY_EVENT, onTrigger);
    return () => {
      window.removeEventListener(INFINITY_EVENT, onTrigger);
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const styles = getComputedStyle(document.documentElement);
    const signal = styles.getPropertyValue('--kova-signal').trim() || '#e86f42';
    const isLight = document.documentElement.classList.contains('light');
    const palette = [signal, '#ffb37a', '#ffd27a', '#ff5d8a', isLight ? '#18181b' : '#ffffff'];

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let W = window.innerWidth;
    let H = window.innerHeight;
    const resize = () => {
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
    };
    resize();

    const cx = W * 0.5;
    const cy = H * 0.48;
    const rx = Math.min(138, Math.max(88, W * 0.24));
    const ry = rx * 0.86;

    // Seed delicate constellation glints along the lemniscate lobes & center crossover
    const sparks: Spark[] = [];
    const sparkCount = prefersReduced ? 0 : 34;
    for (let i = 0; i < sparkCount; i += 1) {
      const u = (i / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
      const [lx, ly] = sampleLemniscate(u, rx, ry);
      const speed = 0.55 + Math.random() * 1.45;
      const angle = Math.atan2(ly, lx) + (Math.random() - 0.5) * 0.85;
      sparks.push({
        x: cx + lx,
        y: cy + ly,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.15,
        r: 1.2 + Math.random() * 2.2,
        life: 0,
        maxLife: 0.72 + Math.random() * 0.65,
        color: palette[i % palette.length],
        twinkle: Math.random() * Math.PI * 2,
        diamond: i % 4 === 0,
      });
    }

    const totalMs = 1480;
    const startAt = performance.now();
    let rafId = 0;
    let lastNow = startAt;

    const frame = (now: number) => {
      const elapsed = now - startAt;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      const p = Math.min(1, elapsed / totalMs);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      // Envelope: swift bloom in, graceful dissolve out
      const fadeIn = Math.min(1, p / 0.14);
      const fadeOut = p > 0.7 ? Math.max(0, 1 - (p - 0.7) / 0.3) : 1;
      const alpha = fadeIn * fadeIn * fadeOut;

      // 1. Subtle radial aura anchored behind the emblem (keeps underlying UI clean & readable)
      const auraR = rx * (1.25 + 0.55 * Math.sin(Math.min(1, p * 1.35) * Math.PI * 0.5));
      const aura = ctx.createRadialGradient(cx, cy, 4, cx, cy, auraR);
      aura.addColorStop(0, isLight ? 'rgba(232,111,66,0.20)' : 'rgba(232,111,66,0.26)');
      aura.addColorStop(0.45, isLight ? 'rgba(255,179,122,0.08)' : 'rgba(255,93,138,0.10)');
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(cx, cy, auraR, 0, Math.PI * 2);
      ctx.fill();

      // 2. Two ultra-fine concentric sonic ripple rings
      for (let rIdx = 0; rIdx < 2; rIdx += 1) {
        const delay = rIdx * 0.13;
        const rp = (p - delay) / 0.62;
        if (rp <= 0 || rp >= 1) continue;
        const eased = 1 - Math.pow(1 - rp, 3);
        const rad = rx * (0.28 + eased * 1.45);
        ctx.save();
        ctx.globalAlpha = (1 - eased) * (rIdx === 0 ? 0.52 : 0.32) * fadeOut;
        ctx.strokeStyle = rIdx === 0 ? '#ffb37a' : signal;
        ctx.lineWidth = rIdx === 0 ? 1.8 : 1.1;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 3. Draw precision multi-pass lemniscate figure-8 curve
      const drawProgress = prefersReduced ? 1 : Math.min(1, p / 0.48);
      const drawEase = 1 - Math.pow(1 - drawProgress, 3);
      const steps = 160;
      const drawSteps = Math.max(2, Math.floor(steps * drawEase));
      const scalePop = prefersReduced ? 1 : 0.84 + 0.16 * (1 - Math.pow(1 - Math.min(1, p / 0.32), 3));
      const srx = rx * scalePop;
      const sry = ry * scalePop;

      // Soft outer glow pass
      const grad = ctx.createLinearGradient(cx - srx, cy, cx + srx, cy);
      grad.addColorStop(0, signal);
      grad.addColorStop(0.32, '#ffd27a');
      grad.addColorStop(0.55, '#ff5d8a');
      grad.addColorStop(0.82, '#ffb37a');
      grad.addColorStop(1, signal);

      const tracePath = (endStep: number, startStep = 0) => {
        ctx.beginPath();
        for (let i = startStep; i <= endStep; i += 1) {
          const t = Math.PI * 0.5 + (i / steps) * Math.PI * 2;
          const [lx, ly] = sampleLemniscate(t, srx, sry);
          if (i === startStep) ctx.moveTo(cx + lx, cy + ly);
          else ctx.lineTo(cx + lx, cy + ly);
        }
      };

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Wide ambient ribbon
      ctx.globalAlpha = alpha * 0.28;
      ctx.strokeStyle = grad;
      ctx.lineWidth = 18;
      tracePath(drawSteps);
      ctx.stroke();

      // Core vivid ribbon
      ctx.globalAlpha = alpha * 0.94;
      ctx.strokeStyle = grad;
      ctx.lineWidth = 5.5;
      tracePath(drawSteps);
      ctx.stroke();

      // Fine inner specular highlight
      ctx.globalAlpha = alpha * 0.72;
      ctx.strokeStyle = isLight ? '#fff5ec' : '#ffffff';
      ctx.lineWidth = 1.6;
      tracePath(drawSteps);
      ctx.stroke();
      ctx.restore();

      // 4. Traveling comet orb + luminous silk tail racing along the ∞ path
      if (!prefersReduced) {
        const headParam = Math.PI * 0.5 + p * Math.PI * 4;
        const tailLen = 0.65;
        ctx.save();
        ctx.lineCap = 'round';
        for (let seg = 0; seg < 24; seg += 1) {
          const f0 = seg / 24;
          const f1 = (seg + 1) / 24;
          const t0 = headParam - (1 - f0) * tailLen;
          const t1 = headParam - (1 - f1) * tailLen;
          const [x0, y0] = sampleLemniscate(t0, srx, sry);
          const [x1, y1] = sampleLemniscate(t1, srx, sry);
          ctx.globalAlpha = alpha * f1 * f1 * 0.85;
          ctx.strokeStyle = f1 > 0.6 ? '#fff6eb' : '#ffb37a';
          ctx.lineWidth = 1.2 + f1 * 5.2;
          ctx.beginPath();
          ctx.moveTo(cx + x0, cy + y0);
          ctx.lineTo(cx + x1, cy + y1);
          ctx.stroke();
        }

        const [hx, hy] = sampleLemniscate(headParam, srx, sry);
        const orbGrad = ctx.createRadialGradient(cx + hx, cy + hy, 0, cx + hx, cy + hy, 18);
        orbGrad.addColorStop(0, 'rgba(255,255,255,0.98)');
        orbGrad.addColorStop(0.35, 'rgba(255,210,122,0.82)');
        orbGrad.addColorStop(1, 'rgba(232,111,66,0)');
        ctx.globalAlpha = alpha;
        ctx.fillStyle = orbGrad;
        ctx.beginPath();
        ctx.arc(cx + hx, cy + hy, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 5. Delicate drifting glints & tiny diamond motes
      for (const s of sparks) {
        s.life += dt;
        if (s.life >= s.maxLife) continue;
        const sp = s.life / s.maxLife;
        s.x += s.vx * (1 - sp * 0.45);
        s.y += s.vy * (1 - sp * 0.45);
        s.vx *= 0.965;
        s.vy *= 0.965;
        const twinkle = 0.65 + 0.35 * Math.sin(now * 0.018 + s.twinkle);
        const sAlpha = Math.sin(Math.min(1, sp * 1.4) * Math.PI * 0.5) * (1 - sp) * twinkle * fadeOut;
        ctx.save();
        ctx.globalAlpha = sAlpha;
        ctx.fillStyle = s.color;
        if (s.diamond) {
          ctx.translate(s.x, s.y);
          ctx.rotate(Math.PI * 0.25 + sp * 0.8);
          const sz = s.r * (1.15 - sp * 0.35);
          ctx.fillRect(-sz, -sz, sz * 2, sz * 2);
        } else {
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r * (1.1 - sp * 0.45), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (p < 1) {
        rafId = window.requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, W, H);
      }
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [active, burstKey]);

  if (!active || typeof document === 'undefined') return null;

  return createPortal(
    <div
      key={burstKey}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[180] flex items-center justify-center"
    >
      <div className="kp-inf-scrim absolute inset-0" />
      <canvas ref={canvasRef} className="absolute inset-0 block" />
      <div className="kp-inf-caption relative flex flex-col items-center translate-y-[104px] sm:translate-y-[118px]">
        <span className="font-mono text-[10px] font-bold tracking-[0.28em] uppercase px-3.5 py-1 rounded-full bg-[var(--kova-surface)] text-[var(--kova-signal)] border border-[var(--kova-glass-border)] shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
          ∞ · Single Track Loop
        </span>
      </div>
    </div>,
    document.body,
  );
}

export default InfinityActivationOverlay;
