'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { KovaLogo } from './KovaLogo';
import type { LogoMorphPhase } from '@/lib/pixel-hero';

interface KovaStartupSplashProps {
  /** Optional callback triggered once the full Poseidon -> Bird -> Infinity animation finishes */
  onFinished?: () => void;
}

/**
 * Fullscreen startup intro that plays only the kinetic Poseidon Trident ->
 * Wing-flapping Bird -> Pulsing Infinity Loop logo animation with no HUD,
 * then gracefully fades out to reveal the web or native app underneath.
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
    }, 520);
  }, [onFinished]);

  // Safety guard so a backgrounded/throttled tab can never stay trapped on the splash screen
  useEffect(() => {
    const fallback = window.setTimeout(() => {
      beginExit();
    }, 5400);
    return () => window.clearTimeout(fallback);
  }, [beginExit]);

  if (removed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Starting KOVA"
      data-testid="kova-startup-splash"
      data-boot-phase={phase}
      className={`fixed inset-0 z-[220] flex items-center justify-center select-none bg-[var(--kova-bg)] text-[var(--kova-text)] transition-opacity duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div
        className={`flex items-center justify-center transition-all duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          fading ? 'opacity-0 scale-95' : 'opacity-100 scale-100'
        }`}
      >
        <KovaLogo
          size={104}
          animated
          bootSequence
          onPhaseChange={(nextPhase) => setPhase(nextPhase)}
          onBootComplete={beginExit}
          className="text-[var(--kova-text)]"
        />
      </div>
    </div>
  );
}
export default KovaStartupSplash;
