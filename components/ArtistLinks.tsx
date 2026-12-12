'use client';

import React, { useMemo } from 'react';
import { parseArtistSegments } from '@/lib/artist-parser';

interface ArtistLinksProps {
  artist: string;
  onOpenArtist?: (artistName: string) => void;
  className?: string;
  buttonClassName?: string;
  separatorClassName?: string;
}

/**
 * Renders multi-artist song credits so each individual artist is a separate clickable link
 * opening that specific artist's page instead of searching the combined credit string.
 */
export function ArtistLinks({
  artist,
  onOpenArtist,
  className = '',
  buttonClassName = 'hover:text-[var(--kova-text)] hover:underline cursor-pointer transition-colors',
  separatorClassName = 'opacity-70',
}: ArtistLinksProps) {
  const segments = useMemo(() => parseArtistSegments(artist), [artist]);
  const hasMultipleArtists = useMemo(
    () => segments.filter((seg) => seg.type === 'artist').length > 1,
    [segments],
  );

  if (!onOpenArtist || segments.length === 0) {
    return <span className={className}>{artist}</span>;
  }

  const multiHintClass = hasMultipleArtists
    ? 'underline decoration-current/30 underline-offset-2 hover:decoration-[var(--kova-signal)]'
    : '';

  return (
    <span className={`relative z-10 ${className}`}>
      {segments.map((seg, idx) =>
        seg.type === 'artist' ? (
          <button
            key={`${seg.text}-${idx}`}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenArtist(seg.text);
            }}
            aria-label={`Open artist ${seg.text}`}
            title={`Open ${seg.text}`}
            className={`inline text-left ${multiHintClass} ${buttonClassName}`}
          >
            {seg.text}
          </button>
        ) : (
          <span key={`sep-${idx}`} className={separatorClassName}>
            {seg.text}
          </span>
        ),
      )}
    </span>
  );
}
