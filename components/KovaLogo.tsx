'use client';

import React from 'react';

interface KovaLogoProps {
  className?: string;
  size?: number;
  animated?: boolean;
}

/**
 * Lightweight KOVA spark mark matching the matte obsidian UI design.
 * Uses pure SVG/CSS with zero timers or Framer Motion loops for minimal CPU overhead.
 */
export function KovaLogo({ className = '', size = 24, animated = true }: KovaLogoProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      data-testid="kova-animated-logo"
      className={`shrink-0 block ${animated ? 'kova-spark-mark' : ''} ${className}`}
    >
      <rect x="2" y="2" width="28" height="28" rx="9" fill="currentColor" fillOpacity="0.08" stroke="currentColor" strokeOpacity="0.14" strokeWidth="1.2" />
      <path
        d="M15.6 6.5c.35 4.2 1.7 5.55 5.9 5.9-4.2.35-5.55 1.7-5.9 5.9-.35-4.2-1.7-5.55-5.9-5.9 4.2-.35 5.55-1.7 5.9-5.9Z"
        fill="currentColor"
      />
      <path
        d="M22.5 18.2c.2 2 .85 2.65 2.85 2.85-2 .2-2.65.85-2.85 2.85-.2-2-.85-2.65-2.85-2.85 2-.2 2.65-.85 2.85-2.85Z"
        fill="var(--kova-signal)"
        fillOpacity="0.92"
      />
    </svg>
  );
}
