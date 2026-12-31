'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { KovaLogo } from './KovaLogo';
import type { LogoMorphPhase } from '@/lib/pixel-hero';

interface KovaStartupSplashProps {
  /** Optional callback triggered once the logo replica + Poseidon -> Bird -> Infinity sequence finishes */
  onFinished?: () => void;
}

const SUNRISE_SPLASH_GRADIENT =
  'linear-gradient(180deg, #fdd8be 0%, #fae2d1 28%, #e6eaec 52%, #d0e7f6 76%, #bfe1f8 100%)';

const LOGO_REPLICA_HOLD_MS = 1100;
const LOGO_TO_MORPH_CROSSFADE_MS = 280;

/**
 * Exact full-screen vector replica of the new KOVA 4×8 vertical infinity tile mark.
 * Pairs seamlessly with the shared sunrise-to-sky pastel gradient background.
 */
function KovaLogoReplicaMark() {
  return (
    <svg
      viewBox="0 0 280 512"
      fill="none"
      role="img"
      aria-label="KOVA logo"
      className="h-[min(36vh,236px)] w-auto max-w-[52vw] select-none overflow-visible"
    >
      <defs>
        <linearGradient id="splashWhiteTile" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#f8f4f0" />
        </linearGradient>
        <linearGradient id="splashCoralTile" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fba06e" />
          <stop offset="100%" stopColor="#f58a54" />
        </linearGradient>
        <filter id="splashTileShadow" x="-30%" y="-25%" width="160%" height="170%">
          <feDropShadow
            dx="0"
            dy="3.5"
            stdDeviation="3.8"
            floodColor="#5c4b40"
            floodOpacity="0.18"
          />
        </filter>
      </defs>

      <g filter="url(#splashTileShadow)">
        {/* Row 0: White, White */}
        <rect x="84.5" y="18.5" width="49" height="49" rx="11.5" fill="url(#splashWhiteTile)" stroke="#ebe4dd" strokeWidth="2" />
        <rect x="146.5" y="18.5" width="49" height="49" rx="11.5" fill="url(#splashWhiteTile)" stroke="#ebe4dd" strokeWidth="2" />
        {/* Row 1: White, White */}
        <rect x="20.5" y="79.5" width="49" height="49" rx="11.5" fill="url(#splashWhiteTile)" stroke="#ebe4dd" strokeWidth="2" />
        <rect x="210.5" y="79.5" width="49" height="49" rx="11.5" fill="url(#splashWhiteTile)" stroke="#ebe4dd" strokeWidth="2" />
        {/* Row 2: White, White */}
        <rect x="20.5" y="139.5" width="49" height="49" rx="11.5" fill="url(#splashWhiteTile)" stroke="#ebe4dd" strokeWidth="2" />
        <rect x="210.5" y="139.5" width="49" height="49" rx="11.5" fill="url(#splashWhiteTile)" stroke="#ebe4dd" strokeWidth="2" />
        {/* Row 3: White, Coral */}
        <rect x="84.5" y="200.5" width="49" height="49" rx="11.5" fill="url(#splashWhiteTile)" stroke="#ebe4dd" strokeWidth="2" />
        <rect x="146.5" y="200.5" width="49" height="49" rx="11.5" fill="url(#splashCoralTile)" stroke="#e97d48" strokeWidth="2" />
        {/* Row 4: Coral, White */}
        <rect x="84.5" y="261.5" width="49" height="49" rx="11.5" fill="url(#splashCoralTile)" stroke="#e97d48" strokeWidth="2" />
        <rect x="146.5" y="261.5" width="49" height="49" rx="11.5" fill="url(#splashWhiteTile)" stroke="#ebe4dd" strokeWidth="2" />
        {/* Row 5: Coral, Coral */}
        <rect x="20.5" y="322.5" width="49" height="49" rx="11.5" fill="url(#splashCoralTile)" stroke="#e97d48" strokeWidth="2" />
        <rect x="210.5" y="322.5" width="49" height="49" rx="11.5" fill="url(#splashCoralTile)" stroke="#e97d48" strokeWidth="2" />
        {/* Row 6: Coral, Coral */}
        <rect x="20.5" y="383.5" width="49" height="49" rx="11.5" fill="url(#splashCoralTile)" stroke="#e97d48" strokeWidth="2" />
        <rect x="210.5" y="383.5" width="49" height="49" rx="11.5" fill="url(#splashCoralTile)" stroke="#e97d48" strokeWidth="2" />
        {/* Row 7: Coral, Coral */}
        <rect x="84.5" y="444.5" width="49" height="49" rx="11.5" fill="url(#splashCoralTile)" stroke="#e97d48" strokeWidth="2" />
        <rect x="146.5" y="444.5" width="49" height="49" rx="11.5" fill="url(#splashCoralTile)" stroke="#e97d48" strokeWidth="2" />
      </g>
    </svg>
  );
}

/**
 * Fullscreen startup intro with the sunrise-to-sky pastel gradient background:
 * 1. Displays an exact full-screen replica of the new KOVA vertical figure-8 tile logo.
 * 2. Smoothly transitions on the exact same background gradient into the kinetic
 *    Poseidon Trident -> Wing-flapping Bird -> Pulsing Infinity Loop animation.
 * 3. Fades out cleanly to reveal KOVA underneath.
 */
export function KovaStartupSplash({ onFinished }: KovaStartupSplashProps) {
  const [stage, setStage] = useState<'logo_replica' | 'morph'>('logo_replica');
  const [replicaFading, setReplicaFading] = useState(false);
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

  // Step 1 -> Step 2 transition on the exact same sunrise background gradient
  useEffect(() => {
    const fadeTimer = window.setTimeout(() => {
      setReplicaFading(true);
    }, LOGO_REPLICA_HOLD_MS);

    const morphTimer = window.setTimeout(() => {
      setStage('morph');
    }, LOGO_REPLICA_HOLD_MS + LOGO_TO_MORPH_CROSSFADE_MS);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(morphTimer);
    };
  }, []);

  // Safety guard so a backgrounded/throttled tab can never stay trapped on the splash screen
  useEffect(() => {
    const fallback = window.setTimeout(() => {
      beginExit();
    }, 7600);
    return () => window.clearTimeout(fallback);
  }, [beginExit]);

  if (removed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Starting KOVA"
      data-testid="kova-startup-splash"
      data-boot-phase={stage === 'logo_replica' ? 'logo_replica' : phase}
      style={
        {
          background: SUNRISE_SPLASH_GRADIENT,
          '--kova-signal': '#f68c56',
          '--kova-on-signal': '#ffffff',
        } as React.CSSProperties
      }
      className={`fixed inset-0 z-[220] flex items-center justify-center select-none overflow-hidden transition-opacity duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {stage === 'logo_replica' ? (
        <div
          className={`flex items-center justify-center transition-all duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
            replicaFading ? 'opacity-0 scale-95' : 'opacity-100 scale-100'
          }`}
        >
          <KovaLogoReplicaMark />
        </div>
      ) : (
        <div
          className={`flex items-center justify-center transition-all duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
            fading ? 'opacity-0 scale-95' : 'opacity-100 scale-100'
          }`}
        >
          <KovaLogo
            size={190}
            animated
            bootSequence
            onPhaseChange={(nextPhase) => setPhase(nextPhase)}
            onBootComplete={beginExit}
            className="w-[min(78vw,380px)] h-auto text-white [filter:drop-shadow(0_4px_12px_rgba(92,75,64,0.22))]"
          />
        </div>
      )}
    </div>
  );
}
export default KovaStartupSplash;
