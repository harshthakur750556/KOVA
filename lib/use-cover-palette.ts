'use client';

import { useEffect, useMemo, useState } from 'react';
import type { ThemeMode } from './types';
import {
  buildAdaptiveBackdropTheme,
  buildFallbackRgb,
  getSamplableImageUrl,
  pickVibrantDominantRgb,
  type AdaptiveBackdropTheme,
  type RgbColor,
} from './cover-palette';

const paletteCache = new Map<string, RgbColor>();
const inflightExtractions = new Map<string, Promise<RgbColor | null>>();

function sampleImagePalette(src: string): Promise<RgbColor | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  const cached = paletteCache.get(src);
  if (cached) return Promise.resolve(cached);

  const existing = inflightExtractions.get(src);
  if (existing) return existing;

  const sampleUrl = getSamplableImageUrl(src);
  if (!sampleUrl) return Promise.resolve(null);

  const task = new Promise<RgbColor | null>((resolve) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';

    img.onload = () => {
      try {
        const size = 32;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);
        const rgb = pickVibrantDominantRgb(data);
        paletteCache.set(src, rgb);
        resolve(rgb);
      } catch {
        resolve(null);
      }
    };

    img.onerror = () => resolve(null);
    img.src = sampleUrl;
  }).finally(() => {
    inflightExtractions.delete(src);
  });

  inflightExtractions.set(src, task);
  return task;
}

/**
 * Extracts dominant artwork RGB asynchronously from a cover/artist URL
 * and returns a theme-adaptive Light or Dark backdrop palette.
 */
export function useCoverPalette(
  imageUrl: string | null | undefined,
  theme: ThemeMode,
  fallbackSeed = '',
): AdaptiveBackdropTheme {
  const src = (imageUrl || '').trim();
  const [resolved, setResolved] = useState<{ src: string; rgb: RgbColor } | null>(null);

  useEffect(() => {
    if (!src || paletteCache.has(src)) return;
    let active = true;
    void sampleImagePalette(src).then((rgb) => {
      if (active && rgb) {
        setResolved({ src, rgb });
      }
    });
    return () => {
      active = false;
    };
  }, [src]);

  const activeRgb = useMemo(() => {
    if (src) {
      const cached = paletteCache.get(src);
      if (cached) return cached;
      if (resolved && resolved.src === src) return resolved.rgb;
    }
    return buildFallbackRgb(fallbackSeed || src);
  }, [src, resolved, fallbackSeed]);

  return useMemo(() => buildAdaptiveBackdropTheme(activeRgb, theme), [activeRgb, theme]);
}
