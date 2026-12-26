'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import type { InterfaceSkinId, SeasonId, ThemeMode } from '@/lib/types';
import { getSeasonalBackdropStyle } from '@/lib/atmosphere';
import { getSkinBackdropStyle } from '@/lib/interface-skins';

const ThreeSeasonalScene = dynamic(
  () => import('./ThreeSeasonalScene').then((m) => m.ThreeSeasonalScene),
  { ssr: false },
);

function RealisticFrostCrystalSvg({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 96" fill="none" className={className} aria-hidden="true">
      <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <polygon
          points="48,34 60,41 60,55 48,62 36,55 36,41"
          fill="currentColor"
          fillOpacity="0.12"
          strokeWidth="1.4"
        />
        <polygon
          points="48,40 55,44 55,52 48,56 41,52 41,44"
          fill="currentColor"
          fillOpacity="0.18"
          strokeWidth="1"
        />
        {[0, 60, 120, 180, 240, 300].map((deg) => (
          <g key={deg} transform={`rotate(${deg} 48 48)`}>
            <line x1="48" y1="34" x2="48" y2="6" strokeWidth="1.4" />
            <polyline points="41,24 48,19 55,24" strokeWidth="1.2" />
            <polyline points="43,14 48,10 53,14" strokeWidth="1.1" />
            <polygon points="48,4 50.5,8.5 48,12 45.5,8.5" fill="currentColor" fillOpacity="0.32" strokeWidth="0.9" />
          </g>
        ))}
      </g>
    </svg>
  );
}

/**
 * Shared dynamic frosted-glass seasonal & interface-skin stage backdrop used by / and /admin.
 */
export function KovaAmbientBackdrop({
  season,
  theme = 'dark',
  skinId = 'xeno',
  coverUrl,
}: {
  season: SeasonId | null;
  theme?: ThemeMode;
  skinId?: InterfaceSkinId;
  coverUrl?: string | null;
}) {
  const isObsidianDefault = (!skinId || skinId === 'xeno') && theme === 'dark';
  const backdropBackground = isObsidianDefault
    ? 'radial-gradient(ellipse 72% 40% at 50% 0%, rgba(232, 111, 63, 0.045), transparent 72%), #0b0b0c'
    : skinId && skinId !== 'xeno'
      ? getSkinBackdropStyle(skinId, theme)
      : getSeasonalBackdropStyle(theme, season);

  return (
    <>
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        {coverUrl && !isObsidianDefault && (
          <div
            className="w-full h-full bg-cover bg-center opacity-[0.07] dark:opacity-[0.09] transition-opacity duration-500"
            style={{
              backgroundImage: `url(${coverUrl})`,
              transform: 'translateZ(0)',
            }}
          />
        )}
        <div
          className="absolute inset-0 transition-colors duration-300"
          style={{
            background: backdropBackground,
          }}
        />
      </div>
      {!isObsidianDefault && <SeasonalViewportOverlay season={season} theme={theme} skinId={skinId} />}
    </>
  );
}

/**
 * Subtle, non-blocking Three.js seasonal ambient layer.
 * Suppresses frost crystals in Velvet Vinyl mode so its warm espresso aesthetic stays clean.
 */
export function SeasonalViewportOverlay({
  season,
  theme = 'dark',
  skinId = 'xeno',
}: {
  season: SeasonId | null;
  theme?: ThemeMode;
  skinId?: InterfaceSkinId;
}) {
  if (!season) return null;
  const isVelvet = skinId === 'velvet_vinyl';

  return (
    <div
      data-testid={`seasonal-overlay-${season}`}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden z-[5]"
    >
      {season === 'winter' && !isVelvet && (
        <>
          <div
            className="absolute inset-0"
            style={{
              background:
                theme === 'dark'
                  ? 'radial-gradient(circle at 12% 8%, rgba(56, 189, 248, 0.11), transparent 36%), radial-gradient(circle at 88% 14%, rgba(125, 211, 252, 0.09), transparent 38%)'
                  : 'radial-gradient(circle at 12% 8%, rgba(2, 132, 199, 0.06), transparent 36%), radial-gradient(circle at 88% 14%, rgba(56, 189, 248, 0.07), transparent 38%)',
            }}
          />
          <RealisticFrostCrystalSvg className="kova-ice-crystal absolute top-16 left-5 w-14 h-14 text-sky-500/25 dark:text-sky-300/25" />
          <RealisticFrostCrystalSvg className="kova-ice-crystal absolute top-24 right-7 w-16 h-16 text-cyan-500/20 dark:text-cyan-200/20" />
        </>
      )}

      {season === 'spring' && (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 12% 8%, rgba(244, 114, 182, 0.09), transparent 38%), radial-gradient(circle at 88% 12%, rgba(52, 211, 153, 0.08), transparent 40%)',
          }}
        />
      )}

      {season === 'summer' && (
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(125deg, rgba(251, 191, 36, 0.09) 0%, transparent 42%), radial-gradient(circle at 85% 15%, rgba(245, 158, 11, 0.10), transparent 36%)',
          }}
        />
      )}

      {season === 'autumn' && (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 12% 10%, rgba(234, 88, 12, 0.10), transparent 38%), radial-gradient(circle at 88% 12%, rgba(217, 119, 6, 0.09), transparent 36%)',
          }}
        />
      )}

      <ThreeSeasonalScene season={season} theme={theme} />
    </div>
  );
}

/**
 * Intentionally returns null so music cards stay sleek and clean without excessive snow caps.
 */
export function MusicCardSeasonCap(_props: { season: SeasonId | null }) {
  return null;
}
