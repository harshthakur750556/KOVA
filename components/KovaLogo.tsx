import React from 'react';

interface KovaLogoProps {
  className?: string;
  size?: number;
}

export function KovaLogo({ className = '', size = 28 }: KovaLogoProps) {
  const width = Math.round(size * 2);
  return (
    <svg
      viewBox="0 0 80 40"
      width={width}
      height={size}
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Left interlocking dot-matrix reel (currentColor) */}
      <rect x="10.8" y="0.8" width="8.4" height="8.4" rx="2.6" fill="currentColor" />
      <rect x="20.8" y="0.8" width="8.4" height="8.4" rx="2.6" fill="currentColor" />
      <rect x="0.8" y="10.8" width="8.4" height="8.4" rx="2.6" fill="currentColor" />
      <rect x="30.8" y="10.8" width="8.4" height="8.4" rx="2.6" fill="currentColor" />
      <rect x="0.8" y="20.8" width="8.4" height="8.4" rx="2.6" fill="currentColor" />
      <rect x="40.8" y="20.8" width="8.4" height="8.4" rx="2.6" fill="currentColor" />
      <rect x="10.8" y="30.8" width="8.4" height="8.4" rx="2.6" fill="currentColor" />
      <rect x="20.8" y="30.8" width="8.4" height="8.4" rx="2.6" fill="currentColor" />
      {/* Right interlocking dot-matrix reel (Signal Orange #ff5a1f) */}
      <rect x="50.8" y="0.8" width="8.4" height="8.4" rx="2.6" fill="#ff5a1f" />
      <rect x="60.8" y="0.8" width="8.4" height="8.4" rx="2.6" fill="#ff5a1f" />
      <rect x="40.8" y="10.8" width="8.4" height="8.4" rx="2.6" fill="#ff5a1f" />
      <rect x="70.8" y="10.8" width="8.4" height="8.4" rx="2.6" fill="#ff5a1f" />
      <rect x="30.8" y="20.8" width="8.4" height="8.4" rx="2.6" fill="#ff5a1f" />
      <rect x="70.8" y="20.8" width="8.4" height="8.4" rx="2.6" fill="#ff5a1f" />
      <rect x="50.8" y="30.8" width="8.4" height="8.4" rx="2.6" fill="#ff5a1f" />
      <rect x="60.8" y="30.8" width="8.4" height="8.4" rx="2.6" fill="#ff5a1f" />
    </svg>
  );
}
