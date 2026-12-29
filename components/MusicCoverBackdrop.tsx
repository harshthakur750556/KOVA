'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import {
  buildAdaptiveBackdropTheme,
  buildFallbackRgb,
  rgbCss,
  type AdaptiveBackdropTheme,
} from '@/lib/cover-palette';

interface MusicCoverBackdropProps {
  coverUrl?: string | null;
  alt?: string;
  variant: 'sheet' | 'dock' | 'artist';
  palette?: AdaptiveBackdropTheme;
  isPlaying?: boolean;
  testId?: string;
}

/**
 * YouTube Music-style crisp (unblurred) cover / artist hero backdrop
 * with an animated progressive optical blur strictly across the lower intersection
 * dissolving seamlessly into extracted Light or Dark theme tints.
 */
export function MusicCoverBackdrop({
  coverUrl,
  alt = 'Track artwork',
  variant,
  palette,
  isPlaying = true,
  testId,
}: MusicCoverBackdropProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = (coverUrl || '').trim();
  const hasImage = Boolean(src) && failedSrc !== src;
  const pausedClass = isPlaying ? '' : 'kova-backdrop-paused';

  const activePalette =
    palette ?? buildAdaptiveBackdropTheme(buildFallbackRgb(alt || src), 'dark');
  const { topRgb, midRgb, meltRgb, surfaceTop, isDark } = activePalette;

  if (variant === 'artist') {
    const sharpMask = isDark
      ? 'linear-gradient(180deg, #000000 0%, #000000 44%, rgba(0,0,0,0.72) 60%, rgba(0,0,0,0.2) 76%, transparent 90%)'
      : 'linear-gradient(180deg, #000000 0%, #000000 38%, rgba(0,0,0,0.68) 56%, rgba(0,0,0,0.16) 74%, transparent 88%)';
    const blurIntersectionMask =
      'linear-gradient(180deg, transparent 34%, rgba(0,0,0,0.82) 56%, rgba(0,0,0,0.96) 72%, rgba(0,0,0,0.48) 86%, transparent 99%)';

    return (
      <div
        aria-hidden="true"
        data-testid={testId || 'music-cover-backdrop-artist'}
        className="pointer-events-none absolute inset-0 overflow-hidden z-0 kova-backdrop-enter"
        key={src || alt}
      >
        {/* 1. Crisp unblurred upper artist portrait dissolving cleanly before the bottom seam */}
        <div
          className="absolute inset-0 z-0"
          style={{
            maskImage: sharpMask,
            WebkitMaskImage: sharpMask,
          }}
        >
          {hasImage && (
            <Image
              key={`${src}-sharp`}
              src={src}
              alt={alt}
              fill
              priority
              sizes="100vw"
              referrerPolicy="no-referrer"
              onError={() => setFailedSrc(src)}
              className={`object-cover object-[center_20%] kova-backdrop-drift ${pausedClass}`}
            />
          )}
        </div>

        {/* 2. Animated progressive blurred image band focused strictly across the artist-to-UI intersection */}
        {hasImage && (
          <div
            className="absolute inset-0 z-[1]"
            style={{
              maskImage: blurIntersectionMask,
              WebkitMaskImage: blurIntersectionMask,
            }}
          >
            <Image
              key={`${src}-blur`}
              src={src}
              alt=""
              fill
              sizes="100vw"
              referrerPolicy="no-referrer"
              className={`object-cover object-[center_20%] blur-[26px] saturate-130 kova-blur-seam-breathe ${pausedClass}`}
            />
          </div>
        )}

        {/* 3. Subtle optical blur veil feathering the seam between portrait and artist controls */}
        <div
          className="absolute inset-x-0 bottom-0 h-56 z-[2]"
          style={{
            backdropFilter: 'blur(18px) saturate(1.18)',
            WebkitBackdropFilter: 'blur(18px) saturate(1.18)',
            maskImage:
              'linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.8) 38%, rgba(0,0,0,0.94) 64%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.8) 38%, rgba(0,0,0,0.94) 64%, transparent 100%)',
          }}
        />

        {/* 4. Adaptive Light pastel / Dark obsidian wash dissolving smoothly into page canvas */}
        <div
          className="absolute inset-0 z-[3]"
          style={{
            background: isDark
              ? `linear-gradient(180deg, rgba(0,0,0,0.34) 0%, rgba(0,0,0,0.04) 20%, transparent 36%, ${rgbCss(topRgb, 0.5)} 56%, ${rgbCss(meltRgb, 0.86)} 78%, var(--kova-bg) 96%, var(--kova-bg) 100%)`
              : `linear-gradient(180deg, rgba(255,255,255,0.24) 0%, transparent 18%, transparent 34%, ${rgbCss(topRgb, 0.52)} 54%, ${rgbCss(midRgb, 0.86)} 76%, var(--kova-bg) 96%, var(--kova-bg) 100%)`,
          }}
        />

        {/* 5. Gentle left contrast scrim under artist heading & metadata */}
        <div
          className="absolute inset-0 z-[3]"
          style={{
            maskImage:
              'linear-gradient(180deg, transparent 0%, #000 32%, #000 84%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(180deg, transparent 0%, #000 32%, #000 84%, transparent 100%)',
            background: isDark
              ? `linear-gradient(90deg, ${rgbCss(meltRgb, 0.56)} 0%, ${rgbCss(meltRgb, 0.18)} 44%, transparent 92%)`
              : `linear-gradient(90deg, ${rgbCss(midRgb, 0.62)} 0%, ${rgbCss(midRgb, 0.22)} 46%, transparent 92%)`,
          }}
        />
      </div>
    );
  }

  if (variant === 'dock') {
    const dockSharpMask =
      'linear-gradient(180deg, #000000 0%, #000000 50%, rgba(0,0,0,0.68) 68%, rgba(0,0,0,0.16) 84%, transparent 94%)';
    const dockBlurMask =
      'linear-gradient(180deg, transparent 44%, rgba(0,0,0,0.92) 68%, rgba(0,0,0,0.95) 80%, rgba(0,0,0,0.42) 91%, transparent 100%)';

    return (
      <div
        aria-hidden="true"
        data-testid={testId || 'dock-cover-art'}
        className="pointer-events-none absolute inset-x-0 top-0 h-[376px] overflow-hidden z-0"
      >
        {/* Crisp unblurred upper track cover */}
        <div
          className="absolute inset-0 z-0"
          style={{
            maskImage: dockSharpMask,
            WebkitMaskImage: dockSharpMask,
          }}
        >
          {hasImage && (
            <Image
              key={`${src}-sharp`}
              src={src}
              alt={alt}
              fill
              priority
              sizes="360px"
              referrerPolicy="no-referrer"
              onError={() => setFailedSrc(src)}
              className="object-cover object-center"
            />
          )}
        </div>

        {/* Strong blurred lower cover intersection band melting into adaptive surface */}
        {hasImage && (
          <div
            className="absolute inset-0 z-[1]"
            style={{
              maskImage: dockBlurMask,
              WebkitMaskImage: dockBlurMask,
            }}
          >
            <Image
              key={`${src}-blur`}
              src={src}
              alt=""
              fill
              sizes="360px"
              referrerPolicy="no-referrer"
              className="object-cover object-center blur-[26px] scale-110 saturate-125"
            />
          </div>
        )}

        {/* Deep optical backdrop-blur feather strictly over the lower intersection */}
        <div
          className="absolute inset-x-0 bottom-0 h-44 z-[2] backdrop-blur-2xl"
          style={{
            maskImage:
              'linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.88) 42%, rgba(0,0,0,0.94) 68%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.88) 42%, rgba(0,0,0,0.94) 68%, transparent 100%)',
          }}
        />

        {/* Smooth YouTube Music gradient dissolving 100% into surfaceTop before the title block */}
        <div
          className="absolute inset-0 z-[3]"
          style={{
            background: `linear-gradient(180deg, ${rgbCss(topRgb, isDark ? 0.42 : 0.5)} 0%, ${rgbCss(topRgb, 0)} 22%, ${rgbCss(topRgb, 0)} 44%, ${rgbCss(topRgb, 0.36)} 62%, ${rgbCss(topRgb, 0.78)} 79%, ${surfaceTop} 92%, ${surfaceTop} 100%)`,
          }}
        />
      </div>
    );
  }

  // 'sheet': Full-screen Extended Music Control Menu (Web Left Player Stage + Mobile Sheet)
  // Covers the upper background portion (~56% height), stays crisp up top, and melts via an
  // animated progressive optical blur seam directly into the lower dark UI — YT Music Android style.
  const sheetSharpMask =
    'linear-gradient(180deg, #000000 0%, #000000 44%, rgba(0,0,0,0.72) 62%, rgba(0,0,0,0.2) 78%, transparent 92%)';
  const sheetBlurMask =
    'linear-gradient(180deg, transparent 34%, rgba(0,0,0,0.88) 58%, rgba(0,0,0,0.96) 74%, rgba(0,0,0,0.46) 88%, transparent 100%)';

  return (
    <div
      aria-hidden="true"
      data-testid={testId || 'mobile-sheet-cover-art'}
      key={src || alt}
      className="pointer-events-none absolute inset-x-0 top-0 overflow-hidden z-0 kova-backdrop-enter"
      style={{ height: 'clamp(360px, 56vh, 520px)' }}
    >
      {/* 1. Crisp unblurred upper song cover */}
      <div
        className="absolute inset-0 z-0"
        style={{
          maskImage: sheetSharpMask,
          WebkitMaskImage: sheetSharpMask,
        }}
      >
        {hasImage && (
          <Image
            key={`${src}-sharp`}
            src={src}
            alt={alt}
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 50vw"
            referrerPolicy="no-referrer"
            onError={() => setFailedSrc(src)}
            className={`object-cover object-center kova-backdrop-drift ${pausedClass}`}
          />
        )}
      </div>

      {/* 2. Animated progressive blurred cover layer focused across the lower intersection */}
      {hasImage && (
        <div
          className="absolute inset-0 z-[1]"
          style={{
            maskImage: sheetBlurMask,
            WebkitMaskImage: sheetBlurMask,
          }}
        >
          <Image
            key={`${src}-blur`}
            src={src}
            alt=""
            fill
            sizes="(max-width: 1024px) 100vw, 50vw"
            referrerPolicy="no-referrer"
            className={`object-cover object-center blur-[26px] saturate-130 kova-blur-seam-breathe ${pausedClass}`}
          />
        </div>
      )}

      {/* 3. Optical blur veil feathering the seam between upper cover and lower player UI */}
      <div
        className="absolute inset-x-0 bottom-0 h-52 z-[2]"
        style={{
          backdropFilter: 'blur(18px) saturate(1.2)',
          WebkitBackdropFilter: 'blur(18px) saturate(1.2)',
          maskImage:
            'linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.82) 38%, rgba(0,0,0,0.95) 64%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.82) 38%, rgba(0,0,0,0.95) 64%, transparent 100%)',
        }}
      />

      {/* 4. Desktop right-edge soft optical blur across the player-to-lyrics split intersection */}
      <div
        className="hidden lg:block absolute inset-y-0 right-0 w-28 z-[2]"
        style={{
          backdropFilter: 'blur(14px)',
          WebkitBackdropFilter: 'blur(14px)',
          maskImage:
            'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.85) 55%, rgba(0,0,0,0.95) 82%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.85) 55%, rgba(0,0,0,0.95) 82%, transparent 100%)',
        }}
      />

      {/* Soft horizontal edge dissolve on desktop matching active Light/Dark cover tint */}
      <div
        className="hidden lg:block absolute inset-0 z-[3]"
        style={{
          background: `linear-gradient(90deg, ${rgbCss(topRgb, 0.5)} 0%, transparent 14%, transparent 80%, ${rgbCss(topRgb, 0.78)} 94%, ${surfaceTop} 100%)`,
        }}
      />

      {/* Seamless top-and-bottom YouTube Music cover fade directly into surfaceTop */}
      <div
        className="absolute inset-0 z-[3]"
        style={{
          background: `linear-gradient(180deg, ${rgbCss(topRgb, 0.42)} 0%, ${rgbCss(topRgb, 0.08)} 16%, ${rgbCss(topRgb, 0)} 30%, ${rgbCss(topRgb, 0)} 46%, ${rgbCss(topRgb, 0.42)} 64%, ${rgbCss(topRgb, 0.84)} 82%, ${surfaceTop} 95%, ${surfaceTop} 100%)`,
        }}
      />
    </div>
  );
}
