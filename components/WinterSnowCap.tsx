'use client';

import React from 'react';
import type { SeasonId } from '@/lib/types';

/**
 * Lightweight pure-SVG delicate snow drift caps for winter mode.
 * Zero canvas, zero animation timers, zero pointer interception.
 * Features a dedicated `circle` variant that hugs the exact convex arc of circular buttons.
 */
export function WinterSnowCap({
  season,
  variant = 'pill',
  className = '',
}: {
  season?: SeasonId | null;
  variant?: 'pill' | 'bar' | 'card' | 'button' | 'circle';
  className?: string;
}) {
  if (season !== 'winter') return null;

  // Curved arc-hugging snow drift specifically shaped for circular buttons (w-9/w-10/w-14/w-[62px])
  if (variant === 'circle') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 100 36"
        preserveAspectRatio="xMidYMin meet"
        className={`pointer-events-none select-none absolute -top-[3px] left-1/2 -translate-x-1/2 w-[92%] h-auto z-10 overflow-visible ${className}`}
      >
        <path
          d="M11 24 C17 11, 32 3, 50 3 C68 3, 83 11, 89 24 C84 20, 77 17, 68 18 C61 18.8, 56 15.5, 49 16 C41 16.5, 35 19.5, 27 18.5 C20 17.8, 15 20.5, 11 24 Z"
          fill="rgba(248, 250, 252, 0.94)"
        />
        <path
          d="M21 15 C30 8, 40 5.5, 50 5.5 C61 5.5, 71 8.5, 79 15"
          fill="none"
          stroke="rgba(255, 255, 255, 0.96)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // Tapered pill-button snow drift with zero boxy side overhangs
  if (variant === 'button') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 140 12"
        preserveAspectRatio="none"
        className={`pointer-events-none select-none absolute -top-[3px] left-[10%] w-[80%] h-[7px] z-10 ${className}`}
      >
        <path
          d="M0 10 C8 4.5, 20 2, 34 5 C48 1.2, 68 1.4, 84 4.8 C100 1.4, 118 2, 130 6 C135 7.6, 138 8.8, 140 10 C126 10.6, 108 8.6, 88 9.6 C68 10.6, 46 8.8, 26 9.6 C14 10.2, 5 9.8, 0 10 Z"
          fill="rgba(248, 250, 252, 0.92)"
        />
      </svg>
    );
  }

  if (variant === 'pill') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 220 11"
        preserveAspectRatio="none"
        className={`pointer-events-none select-none absolute -top-[3px] left-[8%] w-[84%] h-[7px] z-10 ${className}`}
      >
        <path
          d="M0 9.5 C14 3.5, 32 2.2, 48 5.8 C66 1.2, 92 1.2, 112 5.4 C132 1.8, 158 1.2, 178 5.2 C194 2.4, 208 4.5, 220 9.5 C198 10.1, 172 8.2, 144 9.2 C114 10.2, 82 8.4, 52 9.2 C28 9.9, 12 9.1, 0 9.5 Z"
          fill="rgba(246, 249, 252, 0.88)"
        />
      </svg>
    );
  }

  if (variant === 'bar') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 360 11"
        preserveAspectRatio="none"
        className={`pointer-events-none select-none absolute -top-[3px] left-[5%] w-[90%] h-[7px] z-10 ${className}`}
      >
        <path
          d="M0 9.5 C18 3.2, 42 3, 64 6.2 C88 1.6, 122 1.8, 148 5.8 C174 2.2, 204 1.6, 230 6 C258 2, 286 2.2, 310 6 C330 3, 346 4.5, 360 9.5 C328 10.2, 290 8.5, 250 9.6 C210 10.5, 168 8.6, 126 9.6 C84 10.4, 40 9, 0 9.5 Z"
          fill="rgba(245, 248, 252, 0.78)"
        />
      </svg>
    );
  }

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 320 11"
      preserveAspectRatio="none"
      className={`pointer-events-none select-none absolute -top-[3px] left-[7%] w-[86%] h-[6px] z-10 ${className}`}
    >
      <path
        d="M0 9.5 C24 2.6, 54 3, 82 6.2 C112 1.4, 146 1.8, 174 5.8 C206 1.8, 242 2, 272 6 C292 3, 308 5, 320 9.5 C278 10, 224 8.2, 164 9.4 C108 10.2, 52 8.8, 0 9.5 Z"
        fill="rgba(245, 248, 252, 0.72)"
      />
    </svg>
  );
}
