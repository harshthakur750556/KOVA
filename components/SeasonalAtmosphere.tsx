'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import type { InterfaceSkinId, SeasonId, ThemeMode } from '@/lib/types';
import { getSeasonalBackdropStyle } from '@/lib/atmosphere';
import { getSkinBackdropStyle } from '@/lib/interface-skins';
import { KovaGlassSpheres } from './KovaGlassSpheres';

const ThreeSeasonalScene = dynamic(
  () => import('./ThreeSeasonalScene').then((m) => m.ThreeSeasonalScene),
  { ssr: false },
);

/**
 * Shared dynamic frosted-glass seasonal & interface-skin stage backdrop used by / and /admin.
 * Includes the drifting cyan & peach B-spline blurred spheres from KovaIntro for depth.
 */
export function KovaAmbientBackdrop({
  season,
  theme = 'dark',
  skinId = 'xeno',
  coverUrl,
  paused = false,
}: {
  season: SeasonId | null;
  theme?: ThemeMode;
  skinId?: InterfaceSkinId;
  coverUrl?: string | null;
  paused?: boolean;
}) {
  const isObsidianDefault = (!skinId || skinId === 'xeno') && theme === 'dark';
  const backdropBackground = isObsidianDefault
    ? '#050608'
    : skinId && skinId !== 'xeno'
      ? getSkinBackdropStyle(skinId, theme)
      : getSeasonalBackdropStyle(theme, season);

  return (
    <>
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div
          className="absolute inset-0 transition-colors duration-300"
          style={{
            background: backdropBackground,
          }}
        />
        {coverUrl && !isObsidianDefault && (
          <div
            className="w-full h-full bg-cover bg-center opacity-[0.07] dark:opacity-[0.09] transition-opacity duration-500"
            style={{
              backgroundImage: `url(${coverUrl})`,
              transform: 'translateZ(0)',
            }}
          />
        )}
        <KovaGlassSpheres
          variant="home"
          theme={theme}
          visible
          active={!paused}
          seed={42}
        />
      </div>
      {!isObsidianDefault && <SeasonalViewportOverlay season={season} theme={theme} skinId={skinId} paused={paused} />}
    </>
  );
}

/**
 * Subtle, non-blocking Three.js seasonal ambient layer.
 * Frost crystals are removed across all themes for a clean matte editorial look.
 */
export function SeasonalViewportOverlay({
  season,
  theme = 'dark',
  paused = false,
}: {
  season: SeasonId | null;
  theme?: ThemeMode;
  skinId?: InterfaceSkinId;
  paused?: boolean;
}) {
  if (!season) return null;

  return (
    <div
      data-testid={`seasonal-overlay-${season}`}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden z-[5]"
    >
      {season === 'winter' && (
        <div
          className="absolute inset-0"
          style={{
            background:
              theme === 'dark'
                ? 'radial-gradient(circle at 14% 8%, rgba(244, 244, 245, 0.045), transparent 36%), radial-gradient(circle at 86% 12%, rgba(226, 232, 240, 0.035), transparent 38%)'
                : 'radial-gradient(circle at 14% 8%, rgba(148, 163, 184, 0.06), transparent 36%), radial-gradient(circle at 86% 12%, rgba(203, 213, 225, 0.05), transparent 38%)',
          }}
        />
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

      <ThreeSeasonalScene season={season} theme={theme} paused={paused} />
    </div>
  );
}

/**
 * Intentionally returns null so music cards stay sleek and clean without excessive snow caps.
 */
export function MusicCardSeasonCap(_props: { season: SeasonId | null }) {
  return null;
}
