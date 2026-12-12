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
 * that dissolves seamlessly into extracted Light or Dark theme tints with zero hard seam.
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
    const photoMask = isDark
      ? 'linear-gradient(180deg, #000000 0%, #000000 50%, rgba(0,0,0,0.74) 68%, rgba(0,0,0,0.32) 84%, transparent 98%)'
      : 'linear-gradient(180deg, #000000 0%, #000000 38%, rgba(0,0,0,0.68) 58%, rgba(0,0,0,0.24) 78%, transparent 96%)';

    return (
      <div
        aria-hidden="true"
        data-testid={testId || 'music-cover-backdrop-artist'}
        className="pointer-events-none absolute inset-0 overflow-hidden z-0"
      >
        {/* Crisp unblurred artist portrait feathered to 100% transparent at the bottom intersection */}
        <div
          className="absolute inset-0 z-0"
          style={{
            maskImage: photoMask,
            WebkitMaskImage: photoMask,
          }}
        >
          {hasImage && (
            <Image
              key={src}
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

        {/* Soft blurred intersection feather solely across the bottom transition band */}
        <div
          className="absolute inset-x-0 bottom-0 h-32 z-[1] backdrop-blur-md"
          style={{
            maskImage:
              'linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.75) 45%, rgba(0,0,0,0.9) 65%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.75) 45%, rgba(0,0,0,0.9) 65%, transparent 100%)',
          }}
        />

        {/* Adaptive Light pastel / Dark obsidian readability wash that dissolves cleanly to transparent at 100% */}
        <div
          className="absolute inset-0 z-[2]"
          style={{
            background: isDark
              ? `linear-gradient(180deg, rgba(0,0,0,0.38) 0%, rgba(0,0,0,0.06) 22%, transparent 40%, ${rgbCss(topRgb, 0.56)} 62%, ${rgbCss(meltRgb, 0.82)} 80%, ${rgbCss(meltRgb, 0.35)} 92%, transparent 100%)`
              : `linear-gradient(180deg, rgba(255,255,255,0.28) 0%, transparent 22%, transparent 34%, ${rgbCss(topRgb, 0.62)} 54%, ${rgbCss(midRgb, 0.86)} 74%, ${rgbCss(midRgb, 0.42)} 90%, transparent 100%)`,
          }}
        />

        {/* Gentle left contrast scrim under artist heading & metadata fading to transparent */}
        <div
          className="absolute inset-0 z-[2]"
          style={{
            maskImage:
              'linear-gradient(180deg, transparent 0%, #000 32%, #000 84%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(180deg, transparent 0%, #000 32%, #000 84%, transparent 100%)',
            background: isDark
              ? `linear-gradient(90deg, ${rgbCss(meltRgb, 0.58)} 0%, ${rgbCss(meltRgb, 0.22)} 44%, transparent 92%)`
              : `linear-gradient(90deg, ${rgbCss(midRgb, 0.68)} 0%, ${rgbCss(midRgb, 0.28)} 46%, transparent 92%)`,
          }}
        />
      </div>
    );
  }

  if (variant === 'dock') {
    return (
      <div
        aria-hidden="true"
        data-testid={testId || 'dock-cover-art'}
        className="pointer-events-none absolute inset-x-0 top-0 h-[348px] overflow-hidden z-0"
      >
        {hasImage && (
          <Image
            key={src}
            src={src}
            alt={alt}
            fill
            priority
            sizes="360px"
            referrerPolicy="no-referrer"
            onError={() => setFailedSrc(src)}
            className="object-cover object-center z-0"
          />
        )}
        {/* Smooth YouTube Music gradient dissolving 100% into surfaceTop before the title block */}
        <div
          className="absolute inset-0 z-[1]"
          style={{
            background: `linear-gradient(180deg, ${rgbCss(topRgb, isDark ? 0.42 : 0.52)} 0%, ${rgbCss(topRgb, 0)} 24%, ${rgbCss(topRgb, 0)} 46%, ${rgbCss(topRgb, 0.38)} 64%, ${rgbCss(topRgb, 0.82)} 80%, ${surfaceTop} 92%, ${surfaceTop} 100%)`,
          }}
        />
      </div>
    );
  }

  // 'sheet': Full-screen Extended Music Control Menu (Web Left Player Stage + Mobile Sheet)
  return (
    <div
      aria-hidden="true"
      data-testid={testId || 'mobile-sheet-cover-art'}
      className="pointer-events-none absolute inset-x-0 top-0 overflow-hidden z-0"
      style={{ height: 'clamp(340px, 50vh, 450px)' }}
    >
      {hasImage && (
        <Image
          key={src}
          src={src}
          alt={alt}
          fill
          priority
          sizes="(max-width: 1024px) 100vw, 50vw"
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(src)}
          className="object-cover object-center z-0"
        />
      )}
      {/* Soft horizontal edge dissolve on desktop matching active Light/Dark cover tint */}
      <div
        className="hidden lg:block absolute inset-0 z-[1]"
        style={{
          background: `linear-gradient(90deg, ${rgbCss(topRgb, 0.55)} 0%, transparent 14%, transparent 84%, ${rgbCss(topRgb, 0.72)} 96%, ${surfaceTop} 100%)`,
        }}
      />
      {/* Seamless top-and-bottom YouTube Music cover fade directly into surfaceTop */}
      <div
        className="absolute inset-0 z-[1]"
        style={{
          background: `linear-gradient(180deg, ${surfaceTop} 0%, ${rgbCss(topRgb, 0.14)} 14%, ${rgbCss(topRgb, 0)} 26%, ${rgbCss(topRgb, 0)} 50%, ${rgbCss(topRgb, 0.42)} 68%, ${rgbCss(topRgb, 0.86)} 82%, ${surfaceTop} 93%, ${surfaceTop} 100%)`,
        }}
      />
    </div>
  );
}
