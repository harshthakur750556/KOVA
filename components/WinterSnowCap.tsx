'use client';

import React from 'react';
import type { SeasonId } from '@/lib/types';

/**
 * Ultra-lightweight pure-SVG delicate snow drift cap for winter mode.
 * Zero canvas, zero animation timers, zero pointer interception.
 */
export function WinterSnowCap({
  season,
  variant = 'pill',
  className = '',
}: {
  season?: SeasonId | null;
  variant?: 'pill' | 'bar' | 'card' | 'button';
  className?: string;
}) {
  if (season !== 'winter') return null;

  if (variant === 'button') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 120 10"
        preserveAspectRatio="none"
        className={`pointer-events-none select-none absolute -top-[3px] left-2 right-2 h-[7px] w-[calc(100%-16px)] z-10 ${className}`}
      >
        <path
          d="M0 7 C8 1, 20 1, 30 5 C42 0, 58 0, 72 4.5 C86 1, 102 1.5, 114 5 C117 6, 119 6.5, 120 7 L120 8.5 C106 9.5, 92 7.5, 76 8.5 C58 9.5, 42 7.5, 24 8.5 C12 9.2, 4 8.2, 0 8.5 Z"
          fill="rgba(248, 250, 252, 0.92)"
        />
        <path
          d="M12 4.5 C24 1.5, 40 2, 54 4.2 C66 2.2, 82 2, 98 4.4"
          fill="none"
          stroke="rgba(255, 255, 255, 0.95)"
          strokeWidth="0.9"
          strokeLinecap="round"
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
        className={`pointer-events-none select-none absolute -top-[4px] left-3 right-3 h-[8px] w-[calc(100%-24px)] z-10 ${className}`}
      >
        <path
          d="M0 8 C12 2, 28 2, 44 6 C60 0.8, 86 1, 106 5.5 C124 2, 148 1.2, 168 5.2 C186 2, 204 2.5, 220 8 L220 9.5 C198 10.2, 174 8.2, 146 9.2 C116 10.2, 84 8.4, 54 9.3 C30 10, 12 8.8, 0 9.5 Z"
          fill="rgba(245, 248, 252, 0.86)"
        />
      </svg>
    );
  }

  if (variant === 'bar') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 360 12"
        preserveAspectRatio="none"
        className={`pointer-events-none select-none absolute -top-[4px] left-4 right-4 h-[8px] w-[calc(100%-32px)] z-10 ${className}`}
      >
        <path
          d="M0 9 C18 2.5, 42 3, 62 6.5 C86 1.2, 118 1.4, 142 6 C168 2, 198 1.5, 224 6.2 C252 1.8, 282 2, 306 6 C326 2.5, 344 3.5, 360 9 L360 10.5 C328 11.2, 290 9, 250 10.2 C210 11.2, 168 9.2, 126 10.3 C84 11.2, 40 9.4, 0 10.5 Z"
          fill="rgba(244, 248, 252, 0.78)"
        />
      </svg>
    );
  }

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 320 12"
      preserveAspectRatio="none"
      className={`pointer-events-none select-none absolute -top-[3px] left-5 right-5 h-[7px] w-[calc(100%-40px)] z-10 ${className}`}
    >
      <path
        d="M0 9 C24 2, 54 2.8, 82 6.5 C112 1, 146 1.8, 174 6 C206 1.5, 242 2, 272 6.2 C292 2.8, 308 4, 320 9 L320 10.5 C278 10.8, 224 8.8, 164 10 C108 11, 52 9.2, 0 10.5 Z"
        fill="rgba(244, 248, 252, 0.68)"
      />
    </svg>
  );
}
