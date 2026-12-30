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
    const sharpMask =
      'linear-gradient(180deg, #000000 0%, #000000 42%, rgba(0,0,0,0.45) 58%, transparent 74%)';
    const midBlurMask =
      'linear-gradient(180deg, transparent 32%, rgba(0,0,0,0.92) 48%, rgba(0,0,0,0.92) 66%, transparent 82%)';
    const deepBlurMask =
      'linear-gradient(180deg, transparent 48%, rgba(0,0,0,0.96) 66%, rgba(0,0,0,0.86) 82%, transparent 100%)';

    return (
      <div
        aria-hidden="true"
        data-testid={testId || 'music-cover-backdrop-artist'}
        className="pointer-events-none absolute inset-0 overflow-hidden z-0 kova-backdrop-enter"
        key={src || alt}
      >
        {/* 1. Crisp unblurred upper artist portrait (top 42% completely sharp) */}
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

        {/* 2. Mid progressive blur transition band (visible soft blur between sharp photo and lower UI) */}
        {hasImage && (
          <div
            className="absolute inset-0 z-[1]"
            style={{
              maskImage: midBlurMask,
              WebkitMaskImage: midBlurMask,
            }}
          >
            <Image
              key={`${src}-blur-mid`}
              src={src}
              alt=""
              fill
              sizes="100vw"
              referrerPolicy="no-referrer"
              style={{ filter: 'blur(12px) saturate(1.22)', transform: 'scale(1.06)' }}
              className={`object-cover object-[center_20%] kova-blur-seam-breathe ${pausedClass}`}
            />
          </div>
        )}

        {/* 3. Deep progressive blur melt band right across the bottom intersection into page UI */}
        {hasImage && (
          <div
            className="absolute inset-0 z-[2]"
            style={{
              maskImage: deepBlurMask,
              WebkitMaskImage: deepBlurMask,
            }}
          >
            <Image
              key={`${src}-blur-deep`}
              src={src}
              alt=""
              fill
              sizes="100vw"
              referrerPolicy="no-referrer"
              style={{ filter: 'blur(26px) saturate(1.28)', transform: 'scale(1.12)' }}
              className={`object-cover object-[center_20%] kova-blur-seam-breathe ${pausedClass}`}
            />
          </div>
        )}

        {/* 4. Gentle bottom-only color melt so the visible blur seam dissolves smoothly into theme canvas */}
        <div
          className="absolute inset-0 z-[3]"
          style={{
            background: isDark
              ? `linear-gradient(180deg, rgba(0,0,0,0.3) 0%, transparent 18%, transparent 56%, ${rgbCss(meltRgb, 0.34)} 74%, ${rgbCss(meltRgb, 0.78)} 89%, var(--kova-bg) 100%)`
              : `linear-gradient(180deg, rgba(255,255,255,0.22) 0%, transparent 16%, transparent 54%, ${rgbCss(midRgb, 0.34)} 72%, ${rgbCss(midRgb, 0.78)} 88%, var(--kova-bg) 100%)`,
          }}
        />

        {/* 5. Gentle left contrast scrim strictly under artist heading & metadata */}
        <div
          className="absolute inset-0 z-[3]"
          style={{
            maskImage:
              'linear-gradient(180deg, transparent 0%, transparent 38%, #000 62%, #000 88%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(180deg, transparent 0%, transparent 38%, #000 62%, #000 88%, transparent 100%)',
            background: isDark
              ? `linear-gradient(90deg, ${rgbCss(meltRgb, 0.52)} 0%, ${rgbCss(meltRgb, 0.16)} 46%, transparent 90%)`
              : `linear-gradient(90deg, ${rgbCss(midRgb, 0.56)} 0%, ${rgbCss(midRgb, 0.18)} 46%, transparent 90%)`,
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
  // Top 44% stays razor sharp; visible 2-stage progressive blur melts strictly between the upper
  // artwork and the lower dark player UI — YT Music Android style.
  const sheetSharpMask =
    'linear-gradient(180deg, #000000 0%, #000000 44%, rgba(0,0,0,0.45) 60%, transparent 76%)';
  const sheetMidBlurMask =
    'linear-gradient(180deg, transparent 34%, rgba(0,0,0,0.92) 50%, rgba(0,0,0,0.92) 68%, transparent 84%)';
  const sheetDeepBlurMask =
    'linear-gradient(180deg, transparent 50%, rgba(0,0,0,0.96) 68%, rgba(0,0,0,0.88) 84%, transparent 100%)';

  return (
    <div
      aria-hidden="true"
      data-testid={testId || 'mobile-sheet-cover-art'}
      key={src || alt}
      className="pointer-events-none absolute inset-x-0 top-0 overflow-hidden z-0 kova-backdrop-enter"
      style={{ height: 'clamp(400px, 60vh, 560px)' }}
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

      {/* 2. Mid progressive blur transition band (clearly visible soft blur between cover and controls) */}
      {hasImage && (
        <div
          className="absolute inset-0 z-[1]"
          style={{
            maskImage: sheetMidBlurMask,
            WebkitMaskImage: sheetMidBlurMask,
          }}
        >
          <Image
            key={`${src}-blur-mid`}
            src={src}
            alt=""
            fill
            sizes="(max-width: 1024px) 100vw, 50vw"
            referrerPolicy="no-referrer"
            style={{ filter: 'blur(12px) saturate(1.22)', transform: 'scale(1.06)' }}
            className={`object-cover object-center kova-blur-seam-breathe ${pausedClass}`}
          />
        </div>
      )}

      {/* 3. Deep progressive blur melt band dissolving into the dark lower control plate */}
      {hasImage && (
        <div
          className="absolute inset-0 z-[2]"
          style={{
            maskImage: sheetDeepBlurMask,
            WebkitMaskImage: sheetDeepBlurMask,
          }}
        >
          <Image
            key={`${src}-blur-deep`}
            src={src}
            alt=""
            fill
            sizes="(max-width: 1024px) 100vw, 50vw"
            referrerPolicy="no-referrer"
            style={{ filter: 'blur(26px) saturate(1.3)', transform: 'scale(1.12)' }}
            className={`object-cover object-center kova-blur-seam-breathe ${pausedClass}`}
          />
        </div>
      )}

      {/* 4. Desktop right-edge soft dissolve into the lyrics/queue split pane */}
      <div
        className="hidden lg:block absolute inset-0 z-[3]"
        style={{
          background: `linear-gradient(90deg, ${rgbCss(topRgb, 0.35)} 0%, transparent 14%, transparent 78%, ${rgbCss(topRgb, 0.72)} 93%, #0b0b0c 100%)`,
        }}
      />

      {/* 5. Gentle top-edge vignette + bottom-only melt so the blur seam stays vividly visible */}
      <div
        className="absolute inset-0 z-[3]"
        style={{
          background: `linear-gradient(180deg, rgba(0,0,0,0.34) 0%, transparent 16%, transparent 56%, ${rgbCss(meltRgb, 0.34)} 74%, ${rgbCss(meltRgb, 0.8)} 90%, #0b0b0c 100%)`,
        }}
      />
    </div>
  );
}
