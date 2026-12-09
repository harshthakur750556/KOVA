'use client';

import React from 'react';
import type { SeasonId, ThemeMode } from '@/lib/types';
import { ThreeSeasonalScene } from './ThreeSeasonalScene';
import { SnowPilePhysicsCanvas } from './SnowPilePhysicsCanvas';

function RealisticFrostCrystalSvg({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 96" fill="none" className={className} aria-hidden="true">
      <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        {/* Hexagonal crystalline lattice core */}
        <polygon
          points="48,34 60,41 60,55 48,62 36,55 36,41"
          fill="currentColor"
          fillOpacity="0.16"
          strokeWidth="1.5"
        />
        <polygon
          points="48,40 55,44 55,52 48,56 41,52 41,44"
          fill="currentColor"
          fillOpacity="0.22"
          strokeWidth="1"
        />
        {/* 6 Primary dendritic branches with double chevron crystal barbs */}
        {[0, 60, 120, 180, 240, 300].map((deg) => (
          <g key={deg} transform={`rotate(${deg} 48 48)`}>
            <line x1="48" y1="34" x2="48" y2="6" strokeWidth="1.6" />
            <polyline points="41,24 48,19 55,24" strokeWidth="1.35" />
            <polyline points="43,14 48,10 53,14" strokeWidth="1.2" />
            <polygon points="48,4 50.5,8.5 48,12 45.5,8.5" fill="currentColor" fillOpacity="0.4" strokeWidth="0.9" />
          </g>
        ))}
      </g>
    </svg>
  );
}

/**
 * Full-viewport non-blocking Three.js + active snow piling physics seasonal layer.
 * Pointer-events disabled strictly so no interactive UI element is ever obscured or blocked.
 */
export function SeasonalViewportOverlay({
  season,
  theme = 'dark',
}: {
  season: SeasonId | null;
  theme?: ThemeMode;
}) {
  if (!season) return null;

  return (
    <>
      <div
        data-testid={`seasonal-overlay-${season}`}
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none overflow-hidden z-[5]"
      >
        {season === 'winter' && (
          <>
            <div
              className="absolute inset-0"
              style={{
                background:
                  theme === 'dark'
                    ? 'radial-gradient(circle at 10% 10%, rgba(56, 189, 248, 0.16), transparent 36%), radial-gradient(circle at 90% 14%, rgba(125, 211, 252, 0.14), transparent 38%), radial-gradient(circle at 50% 100%, rgba(186, 230, 253, 0.08), transparent 45%)'
                    : 'radial-gradient(circle at 10% 10%, rgba(2, 132, 199, 0.09), transparent 36%), radial-gradient(circle at 90% 14%, rgba(56, 189, 248, 0.10), transparent 38%)',
                boxShadow:
                  theme === 'dark'
                    ? 'inset 0 0 72px rgba(56, 189, 248, 0.15)'
                    : 'inset 0 0 54px rgba(14, 165, 233, 0.10)',
              }}
            />
            <RealisticFrostCrystalSvg className="kova-ice-crystal absolute top-16 left-5 w-16 h-16 text-sky-500/45 dark:text-sky-300/45" />
            <RealisticFrostCrystalSvg className="kova-ice-crystal absolute top-24 right-7 w-20 h-20 text-cyan-500/40 dark:text-cyan-200/40" />
            <RealisticFrostCrystalSvg className="kova-ice-crystal hidden md:block absolute bottom-24 left-10 w-14 h-14 text-sky-400/40 dark:text-sky-200/35" />
          </>
        )}

        {season === 'spring' && (
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 12% 8%, rgba(244, 114, 182, 0.11), transparent 38%), radial-gradient(circle at 88% 12%, rgba(52, 211, 153, 0.10), transparent 40%)',
            }}
          />
        )}

        {season === 'summer' && (
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(125deg, rgba(251, 191, 36, 0.12) 0%, transparent 42%), radial-gradient(circle at 85% 15%, rgba(245, 158, 11, 0.14), transparent 36%)',
            }}
          />
        )}

        {season === 'autumn' && (
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 12% 10%, rgba(234, 88, 12, 0.13), transparent 38%), radial-gradient(circle at 88% 12%, rgba(217, 119, 6, 0.12), transparent 36%)',
            }}
          />
        )}

        {/* Real 3D Three.js InstancedMesh particle stage */}
        <ThreeSeasonalScene season={season} theme={theme} />
      </div>

      {/* Active Snow Piling Physics above UI buttons & music cards during Winter */}
      {season === 'winter' && <SnowPilePhysicsCanvas theme={theme} />}
    </>
  );
}

/**
 * Flush non-overlapping seasonal cap rendered on music cards.
 */
export function MusicCardSeasonCap({ season }: { season: SeasonId | null }) {
  if (!season) return null;

  if (season === 'winter') {
    return (
      <div
        data-testid="card-snow-cap"
        aria-hidden="true"
        className="pointer-events-none select-none w-full h-3.5 overflow-hidden relative mb-1.5"
      >
        <svg
          viewBox="0 0 200 18"
          preserveAspectRatio="none"
          className="w-full h-full block drop-shadow-[0_2px_4px_rgba(56,189,248,0.28)]"
        >
          <defs>
            <linearGradient id="kova-snow-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="70%" stopColor="#e0f2fe" />
              <stop offset="100%" stopColor="#bae6fd" />
            </linearGradient>
          </defs>
          <path
            d="M0 0 L200 0 L200 9 C185 15 168 6 150 11 C134 16 116 7 98 12 C80 17 62 6 44 11 C28 15 14 7 0 11 Z"
            fill="url(#kova-snow-grad)"
          />
          <circle cx="28" cy="4" r="1.2" fill="#38bdf8" opacity="0.55" />
          <circle cx="104" cy="5" r="1.2" fill="#38bdf8" opacity="0.5" />
          <circle cx="170" cy="4" r="1.2" fill="#38bdf8" opacity="0.55" />
        </svg>
      </div>
    );
  }

  if (season === 'spring') {
    return (
      <div
        data-testid="card-spring-cap"
        aria-hidden="true"
        className="pointer-events-none w-full h-2.5 overflow-hidden flex items-center justify-between px-1 mb-1.5"
      >
        <span className="h-[3px] flex-1 rounded-full bg-gradient-to-r from-pink-400/70 via-emerald-400/55 to-pink-300/70" />
        <span className="w-2 h-2 rounded-full bg-pink-400/80 mx-1 shrink-0" />
      </div>
    );
  }

  if (season === 'summer') {
    return (
      <div
        data-testid="card-summer-cap"
        aria-hidden="true"
        className="pointer-events-none w-full h-2 overflow-hidden mb-1.5"
      >
        <span className="block h-[3px] w-full rounded-full bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-400 opacity-85" />
      </div>
    );
  }

  return (
    <div
      data-testid="card-autumn-cap"
      aria-hidden="true"
      className="pointer-events-none w-full h-2.5 overflow-hidden flex items-center justify-between px-1 mb-1.5"
    >
      <span className="h-[3px] flex-1 rounded-full bg-gradient-to-r from-orange-600/80 via-amber-500/75 to-red-600/80" />
      <span className="w-2 h-2 rotate-45 bg-orange-500/90 mx-1 shrink-0" />
    </div>
  );
}
