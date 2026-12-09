'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { KOVA_LOGO_FRAMES, KOVA_MORPH_SEQUENCE, type LogoMorphPhase } from '@/lib/pixel-hero';

interface KovaLogoProps {
  className?: string;
  size?: number;
  animated?: boolean;
}

const PHASE_DURATIONS_MS: Record<LogoMorphPhase, number> = {
  infinity: 2100,
  trident: 1850,
  bird_up: 380,
  bird_down: 380,
  infinity_loop: 2600,
};

export function KovaLogo({ className = '', size = 28, animated = true }: KovaLogoProps) {
  const width = Math.round(size * 2);
  const [seqIndex, setSeqIndex] = useState(0);
  const [loopPulse, setLoopPulse] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [scatterTick, setScatterTick] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  const activePhase: LogoMorphPhase = animated && !reducedMotion ? KOVA_MORPH_SEQUENCE[seqIndex] : 'infinity';

  useEffect(() => {
    if (!animated || reducedMotion) return;
    const dur = PHASE_DURATIONS_MS[activePhase];
    const timer = window.setTimeout(() => {
      setSeqIndex((prev) => (prev + 1) % KOVA_MORPH_SEQUENCE.length);
    }, dur);
    return () => window.clearTimeout(timer);
  }, [activePhase, animated, reducedMotion]);

  useEffect(() => {
    if (!animated || reducedMotion || activePhase !== 'infinity_loop') return;
    const iv = window.setInterval(() => {
      setLoopPulse((p) => (p + 1) % 16);
    }, 115);
    return () => window.clearInterval(iv);
  }, [activePhase, animated, reducedMotion]);

  const blocks = KOVA_LOGO_FRAMES[activePhase];

  return (
    <svg
      viewBox="0 0 80 40"
      width={width}
      height={size}
      fill="none"
      aria-hidden="true"
      data-testid="kova-animated-logo"
      data-morph-phase={activePhase}
      onMouseEnter={() => {
        setHovered(true);
        setScatterTick((t) => t + 1);
      }}
      onMouseLeave={() => setHovered(false)}
      className={className}
    >
      {blocks.map((block, idx) => {
        const pulseDist = (idx - loopPulse + 16) % 16;
        const isLoopTrail = activePhase === 'infinity_loop' && pulseDist < 5;
        const isOrange = activePhase === 'infinity_loop' ? isLoopTrail : Boolean(block.accent);

        // Micro-square size drastically reduced from 8.4 -> 4.6 with centered offset
        const centerX = block.x + 1.9;
        const centerY = block.y + 1.9;

        // Subtle interactive radial scatter impulse when hovered
        const angle = ((idx + scatterTick) / 16) * Math.PI * 2;
        const scatterX = hovered ? Math.cos(angle) * 1.8 : 0;
        const scatterY = hovered ? Math.sin(angle) * 1.6 : 0;

        // Wing flap tilt during bird phase
        const wingRotate =
          activePhase === 'bird_up'
            ? (idx < 8 ? -16 : 16)
            : activePhase === 'bird_down'
              ? (idx < 8 ? 14 : -14)
              : hovered
                ? (idx % 2 === 0 ? 12 : -12)
                : 0;

        const targetScale =
          isLoopTrail && pulseDist === 0
            ? 1.32
            : isLoopTrail
              ? 1.12
              : hovered
                ? 1.08
                : 1;

        return (
          <motion.rect
            key={idx}
            x={centerX}
            y={centerY}
            width={4.6}
            height={4.6}
            rx={1.1}
            fill={isOrange ? 'var(--kova-signal)' : 'currentColor'}
            className="transition-colors duration-150"
            style={{ transformOrigin: `${centerX + 2.3}px ${centerY + 2.3}px` }}
            initial={false}
            animate={{
              x: centerX + scatterX,
              y: centerY + scatterY,
              scale: targetScale,
              rotate: wingRotate,
            }}
            transition={{
              type: 'spring',
              stiffness: activePhase.startsWith('bird') ? 420 : 340,
              damping: activePhase.startsWith('bird') ? 13 : 15,
              mass: 0.45 + (idx % 4) * 0.08,
              delay: activePhase === 'infinity_loop' ? 0 : idx * 0.012,
            }}
          />
        );
      })}
    </svg>
  );
}
