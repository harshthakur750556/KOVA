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
  bootSequence?: boolean;
  onPhaseChange?: (phase: LogoMorphPhase, stepIndex: number, totalSteps: number) => void;
  onBootComplete?: () => void;
}

const PHASE_DURATIONS_MS: Record<LogoMorphPhase, number> = {
  infinity: 2400,
  trident: 1950,
  bird_up: 390,
  bird_down: 390,
  infinity_loop: 2800,
};

const BOOT_MORPH_SEQUENCE: LogoMorphPhase[] = [
  'trident',
  'bird_up',
  'bird_down',
  'bird_up',
  'bird_down',
  'infinity_loop',
];

const BOOT_PHASE_DURATIONS_MS: Record<LogoMorphPhase, number> = {
  trident: 900,
  bird_up: 320,
  bird_down: 320,
  infinity_loop: 1500,
  infinity: 900,
};

/**
 * Restored original kinetic KOVA emblem morphing smoothly between
 * Infinity, Poseidon Trident, Bird wing-flap, and pulsing Infinity Loop.
 * Pauses timers automatically when tab is hidden or reduced-motion is preferred.
 * With `bootSequence`, starts directly from Poseidon Trident -> Bird -> Infinity Loop
 * and calls `onBootComplete` once the full sequence finishes.
 */
export function KovaLogo({
  className = '',
  size = 24,
  animated = true,
  bootSequence = false,
  onPhaseChange,
  onBootComplete,
}: KovaLogoProps) {
  const width = Math.round(size * 2);
  const sequence = bootSequence ? BOOT_MORPH_SEQUENCE : KOVA_MORPH_SEQUENCE;
  const durations = bootSequence ? BOOT_PHASE_DURATIONS_MS : PHASE_DURATIONS_MS;
  const [seqIndex, setSeqIndex] = useState(0);
  const [pulseTick, setPulseTick] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [scatterTick, setScatterTick] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [pageHidden, setPageHidden] = useState(false);
  const bootCompletedRef = React.useRef(false);
  const onPhaseChangeRef = React.useRef(onPhaseChange);
  const onBootCompleteRef = React.useRef(onBootComplete);
  onPhaseChangeRef.current = onPhaseChange;
  onBootCompleteRef.current = onBootComplete;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(mq.matches);
    const onVis = () => setPageHidden(document.hidden);
    update();
    onVis();
    mq.addEventListener?.('change', update);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      mq.removeEventListener?.('change', update);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  const isAnimated = animated && !reducedMotion && !pageHidden;
  const activePhase: LogoMorphPhase =
    animated && !reducedMotion
      ? sequence[seqIndex % sequence.length]
      : 'infinity';

  useEffect(() => {
    if (!bootSequence) return;
    onPhaseChangeRef.current?.(activePhase, seqIndex, sequence.length);
  }, [activePhase, bootSequence, seqIndex, sequence.length]);

  useEffect(() => {
    if (bootSequence && reducedMotion && !bootCompletedRef.current) {
      const quick = window.setTimeout(() => {
        if (!bootCompletedRef.current) {
          bootCompletedRef.current = true;
          onBootCompleteRef.current?.();
        }
      }, 380);
      return () => window.clearTimeout(quick);
    }
    const shouldLoop = bootSequence || hovered;
    if (!isAnimated || !shouldLoop) return;
    const dur = durations[activePhase];
    const timer = window.setTimeout(() => {
      if (bootSequence && seqIndex >= sequence.length - 1) {
        if (!bootCompletedRef.current) {
          bootCompletedRef.current = true;
          onBootCompleteRef.current?.();
        }
        return;
      }
      setSeqIndex((prev) => (prev + 1) % sequence.length);
    }, dur);
    return () => window.clearTimeout(timer);
  }, [activePhase, bootSequence, durations, hovered, isAnimated, reducedMotion, seqIndex, sequence.length]);

  useEffect(() => {
    if (!isAnimated || !(bootSequence || hovered)) return;
    const intervalMs = activePhase === 'infinity_loop' ? 140 : 240;
    const iv = window.setInterval(() => {
      setPulseTick((p) => (p + 1) % 16);
    }, intervalMs);
    return () => window.clearInterval(iv);
  }, [activePhase, bootSequence, hovered, isAnimated]);

  const blocks = KOVA_LOGO_FRAMES[activePhase];
  const conduits = useMemo(() => getLogoConduitSegments(activePhase), [activePhase]);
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
      {/* Subtle Clean Vector Conduits Connecting Voxel Nodes */}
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
              strokeOpacity: activePhase === 'infinity_loop' ? 0.42 : hovered ? 0.46 : 0.2,
            }}
            transition={{ type: 'spring', stiffness: 260, damping: 22 }}
          />
        ))}
      </g>

      {/* 16 Kinetic Voxel Nodes (Poseidon Trident, Bird Flap, Infinity Loop) */}
      <g>
        {blocks.map((block, idx) => {
          const { cx, cy } = mapLogoBlockCenter(block);
          const pulseDist = (idx - pulseTick + 16) % 16;
          const isLoopTrail = activePhase === 'infinity_loop' && pulseDist < 5;
          const isIdleWave =
            !bootSequence && isAnimated && activePhase !== 'infinity_loop' && pulseDist < 3;
          const isSignal = activePhase === 'infinity_loop' ? isLoopTrail : Boolean(block.accent);

          const angle = ((idx + scatterTick) / 16) * Math.PI * 2;
          const scatterX = !bootSequence && hovered ? Math.cos(angle) * 2.0 : 0;
          const scatterY = !bootSequence && hovered ? Math.sin(angle) * 1.8 : 0;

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
              ? 1.24
              : isLoopTrail
                ? 1.1
                : isIdleWave && pulseDist === 0
                  ? 1.15
                  : hovered
                    ? 1.06
                    : 1;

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
              <rect
                x={-halfNode}
                y={-halfNode}
                width={KOVA_LOGO_VIEWBOX.nodeSize}
                height={KOVA_LOGO_VIEWBOX.nodeSize}
                rx={1.25}
                fill={isSignal ? 'var(--kova-signal)' : 'currentColor'}
                className="transition-colors duration-150"
              />
              <rect
                x={-1.05}
                y={-1.05}
                width={2.1}
                height={2.1}
                rx={0.5}
                fill={isSignal ? 'var(--kova-on-signal)' : 'var(--kova-signal)'}
                fillOpacity={isIdleWave || isLoopTrail ? 0.92 : 0.48}
              />
            </motion.g>
          );
        })}
      </g>
    </svg>
  );
}
