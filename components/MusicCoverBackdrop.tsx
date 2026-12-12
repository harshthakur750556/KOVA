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
  testId?: string;
}

/**
 * YouTube Music-style crisp (unblurred) cover / artist hero backdrop
 * with a strong progressive optical blur strictly across the bottom/side intersection
 * dissolving seamlessly into extracted Light or Dark theme tints.
 */
export function MusicCoverBackdrop({
  coverUrl,
  alt = 'Track artwork',
  variant,
  palette,
  testId,
}: MusicCoverBackdropProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = (coverUrl || '').trim();
  const hasImage = Boolean(src) && failedSrc !== src;

  const activePalette =
    palette ?? buildAdaptiveBackdropTheme(buildFallbackRgb(alt || src), 'dark');
  const { topRgb, midRgb, meltRgb, surfaceTop, isDark } = activePalette;

  if (variant === 'artist') {
    const sharpMask = isDark
      ? 'linear-gradient(180deg, #000000 0%, #000000 50%, rgba(0,0,0,0.72) 66%, rgba(0,0,0,0.22) 82%, transparent 94%)'
      : 'linear-gradient(180deg, #000000 0%, #000000 44%, rgba(0,0,0,0.68) 62%, rgba(0,0,0,0.18) 78%, transparent 92%)';
    const blurIntersectionMask =
      'linear-gradient(180deg, transparent 42%, rgba(0,0,0,0.88) 66%, rgba(0,0,0,0.96) 78%, rgba(0,0,0,0.45) 90%, transparent 100%)';

    return (
      <div
        aria-hidden="true"
        data-testid={testId || 'music-cover-backdrop-artist'}
        className="pointer-events-none absolute inset-0 overflow-hidden z-0"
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
              className="object-cover object-[center_20%]"
            />
          )}
        </div>

        {/* 2. Strong progressive blurred image band focused across the artist-to-page intersection */}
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
              className="object-cover object-[center_20%] blur-[28px] scale-110 saturate-125"
            />
          </div>
        )}

        {/* 3. Deep optical backdrop-blur feather strictly over the bottom seam */}
        <div
          className="absolute inset-x-0 bottom-0 h-52 z-[2] backdrop-blur-2xl"
          style={{
            maskImage:
              'linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.85) 38%, rgba(0,0,0,0.95) 62%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.85) 38%, rgba(0,0,0,0.95) 62%, transparent 100%)',
          }}
        />

        {/* 4. Adaptive Light pastel / Dark obsidian wash dissolving to 100% transparent at bottom edge */}
        <div
          className="absolute inset-0 z-[3]"
          style={{
            background: isDark
              ? `linear-gradient(180deg, rgba(0,0,0,0.36) 0%, rgba(0,0,0,0.05) 20%, transparent 38%, ${rgbCss(topRgb, 0.54)} 60%, ${rgbCss(meltRgb, 0.84)} 78%, ${rgbCss(meltRgb, 0.4)} 91%, transparent 100%)`
              : `linear-gradient(180deg, rgba(255,255,255,0.28) 0%, transparent 20%, transparent 36%, ${rgbCss(topRgb, 0.58)} 56%, ${rgbCss(midRgb, 0.86)} 74%, ${rgbCss(midRgb, 0.42)} 90%, transparent 100%)`,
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
              ? `linear-gradient(90deg, ${rgbCss(meltRgb, 0.56)} 0%, ${rgbCss(meltRgb, 0.2)} 44%, transparent 92%)`
              : `linear-gradient(90deg, ${rgbCss(midRgb, 0.66)} 0%, ${rgbCss(midRgb, 0.24)} 46%, transparent 92%)`,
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
  const sheetSharpMask =
    'linear-gradient(180deg, #000000 0%, #000000 52%, rgba(0,0,0,0.68) 70%, rgba(0,0,0,0.18) 85%, transparent 95%)';
  const sheetBlurMask =
    'linear-gradient(180deg, transparent 44%, rgba(0,0,0,0.92) 68%, rgba(0,0,0,0.96) 80%, rgba(0,0,0,0.44) 92%, transparent 100%)';

  return (
    <div
      aria-hidden="true"
      data-testid={testId || 'mobile-sheet-cover-art'}
      className="pointer-events-none absolute inset-x-0 top-0 overflow-hidden z-0"
      style={{ height: 'clamp(380px, 54vh, 500px)' }}
    >
      {/* 1. Crisp unblurred song cover */}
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
            className="object-cover object-center"
          />
        )}
      </div>

      {/* 2. Strong progressive blurred cover layer focused across the lower intersection */}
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
            className="object-cover object-center blur-[28px] scale-110 saturate-125"
          />
        </div>
      )}

      {/* 3. Deep optical backdrop-blur feather strictly over the lower intersection seam */}
      <div
        className="absolute inset-x-0 bottom-0 h-48 z-[2] backdrop-blur-2xl"
        style={{
          maskImage:
            'linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.88) 40%, rgba(0,0,0,0.95) 66%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.88) 40%, rgba(0,0,0,0.95) 66%, transparent 100%)',
        }}
      />

      {/* 4. Desktop right-edge soft optical blur across the player-to-lyrics split intersection */}
      <div
        className="hidden lg:block absolute inset-y-0 right-0 w-28 z-[2] backdrop-blur-xl"
        style={{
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
          background: `linear-gradient(90deg, ${rgbCss(topRgb, 0.55)} 0%, transparent 14%, transparent 82%, ${rgbCss(topRgb, 0.76)} 95%, ${surfaceTop} 100%)`,
        }}
      />

      {/* Seamless top-and-bottom YouTube Music cover fade directly into surfaceTop */}
      <div
        className="absolute inset-0 z-[3]"
        style={{
          background: `linear-gradient(180deg, ${surfaceTop} 0%, ${rgbCss(topRgb, 0.14)} 14%, ${rgbCss(topRgb, 0)} 26%, ${rgbCss(topRgb, 0)} 48%, ${rgbCss(topRgb, 0.4)} 66%, ${rgbCss(topRgb, 0.84)} 82%, ${surfaceTop} 93%, ${surfaceTop} 100%)`,
        }}
      />
    </div>
  );
}
