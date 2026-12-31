'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { KovaLogo } from './KovaLogo';
import type { LogoMorphPhase } from '@/lib/pixel-hero';

interface KovaStartupSplashProps {
  /** Optional callback triggered once the full Poseidon -> Bird -> Infinity animation finishes */
  onFinished?: () => void;
}

const PHASE_COPY: Record<LogoMorphPhase, { label: string; pct: number }> = {
  trident: { label: 'Poseidon · Awakening', pct: 32 },
  bird_up: { label: 'Flight · Rising', pct: 58 },
  bird_down: { label: 'Flight · Gliding', pct: 72 },
  infinity_loop: { label: 'KOVA · Infinite Sound', pct: 100 },
  infinity: { label: 'KOVA · Ready', pct: 100 },
};

/**
 * Fullscreen startup intro that plays the complete Poseidon Trident ->
 * Wing-flapping Bird -> Pulsing Infinity Loop morph before gracefully revealing
 * the hydrated web or native app underneath.
 */
export function KovaStartupSplash({ onFinished }: KovaStartupSplashProps) {
  const [phase, setPhase] = useState<LogoMorphPhase>('trident');
  const [fading, setFading] = useState(false);
  const [removed, setRemoved] = useState(false);
  const finishTriggeredRef = React.useRef(false);

  const beginExit = useCallback(() => {
    if (finishTriggeredRef.current) return;
    finishTriggeredRef.current = true;
    setPhase('infinity_loop');
    setFading(true);
    window.setTimeout(() => {
      setRemoved(true);
      onFinished?.();
    }, 480);
  }, [onFinished]);

  // Safety guard so a backgrounded/throttled tab can never stay trapped on the splash screen
  useEffect(() => {
    const fallback = window.setTimeout(() => {
      beginExit();
    }, 5400);
    return () => window.clearTimeout(fallback);
  }, [beginExit]);

  if (removed) return null;

  const meta = PHASE_COPY[phase] ?? PHASE_COPY.trident;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Starting KOVA"
      data-testid="kova-startup-splash"
      data-boot-phase={phase}
      className={`fixed inset-0 z-[220] flex flex-col items-center justify-center gap-7 px-6 select-none bg-[var(--kova-bg)] text-[var(--kova-text)] transition-all duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        fading ? 'opacity-0 scale-[1.03] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Atmospheric Radial Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-[360px] h-[360px] rounded-full opacity-22 blur-[100px] transition-all duration-700"
        style={{
          backgroundColor: 'var(--kova-signal)',
          transform: phase === 'infinity_loop' ? 'scale(1.18)' : phase.startsWith('bird') ? 'scale(1.06)' : 'scale(0.9)',
        }}
      />

      {/* Full Poseidon -> Bird -> Infinity Kinetic Emblem */}
      <div className="relative z-10 flex items-center justify-center py-2">
        <KovaLogo
          size={92}
          animated
          bootSequence
          onPhaseChange={(nextPhase) => setPhase(nextPhase)}
          onBootComplete={beginExit}
          className="text-[var(--kova-text)]"
        />
      </div>

      {/* Editorial Wordmark + Phase Indicator */}
      <div className="relative z-10 flex flex-col items-center gap-3">
        <div className="inline-flex items-baseline gap-0.5 leading-none">
          <span className="font-editorial italic text-[32px] tracking-[-0.03em] text-[var(--kova-text)] font-medium">
            Ko
          </span>
          <span className="font-editorial text-[29px] tracking-[0.06em] uppercase text-[var(--kova-text)] font-normal">
            va
          </span>
          <span
            aria-hidden="true"
            className="w-2 h-2 rounded-full bg-[var(--kova-signal)] ml-1 -translate-y-3 shrink-0"
          />
        </div>

        {/* Sleek Stage Progress Rail */}
        <div className="w-[180px] h-[3px] rounded-full bg-[var(--kova-text)]/12 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              width: `${meta.pct}%`,
              backgroundColor: 'var(--kova-signal)',
            }}
          />
        </div>

        <span className="text-[10.5px] font-mono uppercase tracking-[0.18em] text-[var(--kova-muted)] transition-opacity duration-300">
          {meta.label}
        </span>
      </div>
    </div>
  );
}
export default KovaStartupSplash;
