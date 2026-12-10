'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  getLogoConduitSegments,
  KOVA_LOGO_FRAMES,
  KOVA_LOGO_VIEWBOX,
  KOVA_MORPH_SEQUENCE,
  mapLogoBlockCenter,
  type LogoMorphPhase,
} from '@/lib/pixel-hero';

interface KovaLogoProps {
  className?: string;
  size?: number;
  animated?: boolean;
}

const PHASE_DURATIONS_MS: Record<LogoMorphPhase, number> = {
  infinity: 2400,
  trident: 1950,
  bird_up: 390,
  bird_down: 390,
  infinity_loop: 2800,
};

const EQUALIZER_BARS = [
  { x: 5.5, baseH: 8, phaseOffset: 0 },
  { x: 9.2, baseH: 14, phaseOffset: 2 },
  { x: 102.8, baseH: 14, phaseOffset: 5 },
  { x: 106.5, baseH: 8, phaseOffset: 7 },
];

export function KovaLogo({ className = '', size = 24, animated = true }: KovaLogoProps) {
  const width = Math.round(size * 2);
  const [seqIndex, setSeqIndex] = useState(0);
  const [pulseTick, setPulseTick] = useState(0);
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

  const isAnimated = animated && !reducedMotion;
  const activePhase: LogoMorphPhase = isAnimated ? KOVA_MORPH_SEQUENCE[seqIndex] : 'infinity';

  useEffect(() => {
    if (!isAnimated) return;
    const dur = PHASE_DURATIONS_MS[activePhase];
    const timer = window.setTimeout(() => {
      setSeqIndex((prev) => (prev + 1) % KOVA_MORPH_SEQUENCE.length);
    }, dur);
    return () => window.clearTimeout(timer);
  }, [activePhase, isAnimated]);

  useEffect(() => {
    if (!isAnimated) return;
    const intervalMs = activePhase === 'infinity_loop' ? 115 : 220;
    const iv = window.setInterval(() => {
      setPulseTick((p) => (p + 1) % 16);
    }, intervalMs);
    return () => window.clearInterval(iv);
  }, [activePhase, isAnimated]);

  const blocks = KOVA_LOGO_FRAMES[activePhase];
  const conduits = useMemo(() => getLogoConduitSegments(activePhase), [activePhase]);
  const centerX = KOVA_LOGO_VIEWBOX.width / 2;
  const centerY = KOVA_LOGO_VIEWBOX.height / 2;
  const halfNode = KOVA_LOGO_VIEWBOX.nodeSize / 2;

  return (
    <svg
      viewBox={`0 0 ${KOVA_LOGO_VIEWBOX.width} ${KOVA_LOGO_VIEWBOX.height}`}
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
      className={`shrink-0 overflow-visible block ${className}`}
    >
      {/* Layer 1: Precision Corner Reticles (Static Technical Anchor Inside ViewBox) */}
      <g stroke="currentColor" strokeOpacity={hovered ? 0.48 : 0.24} strokeWidth={1.05} strokeLinecap="round">
        <path d="M3 10 V3 H11" />
        <path d="M101 3 H109 V10" />
        <path d="M3 46 V53 H11" />
        <path d="M101 53 H109 V46" />
      </g>

      {/* Layer 2: Counter-Rotating Harmonic Orbital Rings & Figure-8 Wave */}
      <g transform={`translate(${centerX}, ${centerY})`}>
        <motion.ellipse
          cx={0}
          cy={0}
          rx={44}
          ry={21.5}
          stroke="currentColor"
          strokeOpacity={hovered ? 0.34 : 0.16}
          strokeWidth={0.9}
          strokeDasharray="4 4 12 4"
          initial={false}
          animate={
            isAnimated
              ? {
                  rotate: hovered ? 360 : [0, 360],
                  scale: hovered ? 1.04 : 1,
                }
              : { rotate: 0, scale: 1 }
          }
          transition={
            isAnimated
              ? {
                  rotate: { duration: hovered ? 6 : 18, repeat: Infinity, ease: 'linear' },
                  scale: { duration: 0.25 },
                }
              : { duration: 0 }
          }
        />
        <motion.ellipse
          cx={0}
          cy={0}
          rx={30}
          ry={15}
          stroke="var(--kova-signal)"
          strokeOpacity={hovered ? 0.55 : 0.28}
          strokeWidth={0.95}
          strokeDasharray="2 5 8 5"
          initial={false}
          animate={
            isAnimated
              ? {
                  rotate: [360, 0],
                  scale: activePhase === 'infinity_loop' ? 1.05 : 1,
                }
              : { rotate: 0, scale: 1 }
          }
          transition={
            isAnimated
              ? {
                  rotate: { duration: 14, repeat: Infinity, ease: 'linear' },
                  scale: { duration: 0.35 },
                }
              : { duration: 0 }
          }
        />
      </g>

      {/* Layer 3: Micro Flanking Equalizer Bars */}
      <g>
        {EQUALIZER_BARS.map((bar, idx) => {
          const step = (pulseTick + bar.phaseOffset) % 8;
          const level = !isAnimated ? 0.72 : 0.48 + Math.sin((step / 8) * Math.PI * 2) * 0.45;
          return (
            <motion.rect
              key={`eq-${idx}`}
              x={bar.x - 0.9}
              y={centerY - bar.baseH / 2}
              width={1.8}
              height={bar.baseH}
              rx={0.9}
              fill={idx === 1 || idx === 2 ? 'var(--kova-signal)' : 'currentColor'}
              fillOpacity={idx === 1 || idx === 2 ? 0.88 : 0.42}
              style={{ transformOrigin: `${bar.x}px ${centerY}px` }}
              initial={false}
              animate={{ scaleY: hovered ? Math.min(1.22, level + 0.22) : level }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
            />
          );
        })}
      </g>

      {/* Layer 4: Harmonic Vector Conduits Linking Active Constellation Nodes */}
      <g>
        {conduits.map((seg, idx) => (
          <motion.line
            key={`c-${idx}`}
            x1={seg.x1}
            y1={seg.y1}
            x2={seg.x2}
            y2={seg.y2}
            stroke={seg.accent ? 'var(--kova-signal)' : 'currentColor'}
            strokeWidth={1.05}
            strokeLinecap="round"
            initial={false}
            animate={{
              x1: seg.x1,
              y1: seg.y1,
              x2: seg.x2,
              y2: seg.y2,
              strokeOpacity: activePhase === 'infinity_loop' ? 0.42 : hovered ? 0.45 : 0.22,
            }}
            transition={{ type: 'spring', stiffness: 260, damping: 22 }}
          />
        ))}
      </g>

      {/* Layer 5: 16 Dual-Core Kinetic Voxel Nodes (Positioned cleanly via <motion.g> transforms to prevent SVG x/y doubling) */}
      <g>
        {blocks.map((block, idx) => {
          const { cx, cy } = mapLogoBlockCenter(block);
          const pulseDist = (idx - pulseTick + 16) % 16;
          const isLoopTrail = activePhase === 'infinity_loop' && pulseDist < 5;
          const isIdleWave =
            isAnimated && activePhase !== 'infinity_loop' && pulseDist < 3;
          const isSignal = activePhase === 'infinity_loop' ? isLoopTrail : Boolean(block.accent);

          // Subtle crystalline radial impulse on hover (bounded strictly inside safe margin)
          const angle = ((idx + scatterTick) / 16) * Math.PI * 2;
          const scatterX = hovered ? Math.cos(angle) * 2.1 : 0;
          const scatterY = hovered ? Math.sin(angle) * 1.9 : 0;

          // Aerodynamic wing tilt / crystalline twist per phase
          const nodeRotate =
            activePhase === 'bird_up'
              ? idx < 8
                ? -18
                : 18
              : activePhase === 'bird_down'
                ? idx < 8
                  ? 16
                  : -16
                : activePhase === 'trident'
                  ? idx % 2 === 0
                    ? 45
                    : 0
                  : hovered
                    ? idx % 2 === 0
                      ? 45
                      : -45
                    : 0;

          const targetScale =
            isLoopTrail && pulseDist === 0
              ? 1.28
              : isLoopTrail
                ? 1.12
                : isIdleWave && pulseDist === 0
                  ? 1.18
                  : hovered
                    ? 1.08
                    : 1;

          const isAnchorCorner = idx % 4 === 0;

          return (
            <motion.g
              key={idx}
              initial={false}
              animate={{
                x: cx + scatterX,
                y: cy + scatterY,
                scale: targetScale,
                rotate: nodeRotate,
              }}
              transition={{
                type: 'spring',
                stiffness: activePhase.startsWith('bird') ? 400 : 320,
                damping: activePhase.startsWith('bird') ? 14 : 16,
                mass: 0.45 + (idx % 4) * 0.08,
                delay: activePhase === 'infinity_loop' ? 0 : idx * 0.011,
              }}
            >
              {/* Outer chassis */}
              <rect
                x={-halfNode}
                y={-halfNode}
                width={KOVA_LOGO_VIEWBOX.nodeSize}
                height={KOVA_LOGO_VIEWBOX.nodeSize}
                rx={1.2}
                fill={isSignal ? 'var(--kova-signal)' : 'currentColor'}
                className="transition-colors duration-150"
              />
              {/* Inner contrasting core micro-pip */}
              <rect
                x={-1.05}
                y={-1.05}
                width={2.1}
                height={2.1}
                rx={0.5}
                fill={isSignal ? 'var(--kova-on-signal)' : 'var(--kova-signal)'}
                fillOpacity={isIdleWave || isLoopTrail || isAnchorCorner ? 0.92 : 0.55}
              />
              {/* Precision micro-tick accent on key structural nodes */}
              {isAnchorCorner && (
                <circle
                  cx={0}
                  cy={0}
                  r={3.8}
                  stroke={isSignal ? 'var(--kova-signal)' : 'currentColor'}
                  strokeOpacity={hovered || isLoopTrail ? 0.55 : 0.2}
                  strokeWidth={0.6}
                />
              )}
            </motion.g>
          );
        })}
      </g>
    </svg>
  );
}
