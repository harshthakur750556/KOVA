'use client';

import React from 'react';
import { motion } from 'motion/react';
import { ListPlus } from 'lucide-react';
import type { SeasonId, Track } from '@/lib/types';
import { AlbumArt } from './AlbumArt';
import { MusicCardSeasonCap } from './SeasonalAtmosphere';

interface TrackCardProps {
  track: Track;
  active: boolean;
  isPlaying: boolean;
  onPlay: (track: Track) => void;
  index?: number;
  variant?: 'grid' | 'carousel';
  inPlaylist?: boolean;
  onAddToPlaylist?: (track: Track) => void;
  season?: SeasonId | null;
}

function TrackCardInner({
  track,
  active,
  isPlaying,
  onPlay,
  index = 0,
  variant = 'grid',
  inPlaylist = true,
  onAddToPlaylist,
  season = null,
}: TrackCardProps) {
  const isWintry = season === 'winter';

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, delay: Math.min(index * 0.025, 0.2), ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -3 }}
      data-testid="music-track-card"
      data-snow-ledge="card"
      className={`group relative rounded-2xl border overflow-hidden transition-colors ${
        variant === 'carousel' ? 'w-[152px] sm:w-auto shrink-0 snap-start' : 'w-full'
      } ${
        active
          ? 'border-[var(--kova-signal)] bg-[var(--kova-surface-alt)]'
          : isWintry
            ? 'border-sky-300/45 dark:border-sky-400/25 bg-[var(--kova-surface)] hover:bg-[var(--kova-surface-alt)]/80 shadow-[0_6px_22px_rgba(56,189,248,0.08)]'
            : 'border-[var(--kova-line)]/80 bg-[var(--kova-surface)] hover:bg-[var(--kova-surface-alt)]/80'
      }`}
    >
      {/* Non-overlapping top snow pile / seasonal trim sitting above card inner padding */}
      <MusicCardSeasonCap season={season} />

      <div className={season ? 'px-2.5 pb-2.5 sm:px-3 sm:pb-3' : 'p-2.5 sm:p-3'}>
        <button
          type="button"
          onClick={() => onPlay(track)}
          aria-label={`Play ${track.title} by ${track.artist}`}
          className="w-full text-left cursor-pointer block"
        >
          <div className="relative aspect-square w-full rounded-xl overflow-hidden bg-[var(--kova-surface-alt)] mb-2.5 border border-[var(--kova-line)]/60">
            <AlbumArt
              src={track.coverUrl}
              alt={`${track.album} cover`}
              sizes="(max-width: 640px) 152px, 220px"
              priority={index < 2}
              className="transition-transform duration-500 ease-out group-hover:scale-[1.04]"
            />

            {active && isPlaying && (
              <div className="absolute bottom-2 right-2 w-7 h-7 rounded-lg bg-[#050505]/90 flex items-end justify-center gap-[2px] p-1.5">
                <span className="w-[3px] h-2.5 bg-[var(--kova-signal)] rounded-full animate-pulse" />
                <span className="w-[3px] h-3.5 bg-[var(--kova-signal)] rounded-full animate-pulse" />
                <span className="w-[3px] h-2 bg-[var(--kova-signal)] rounded-full animate-pulse" />
              </div>
            )}
          </div>

          <div className="space-y-0.5 min-w-0 px-0.5">
            <div
              className={`text-[13px] sm:text-sm font-medium truncate leading-snug ${
                active ? 'text-[var(--kova-signal)]' : 'text-[var(--kova-text)]'
              }`}
            >
              {track.title}
            </div>
            <div className="text-[11px] sm:text-xs text-[var(--kova-muted)] truncate leading-snug">
              {track.artist}
            </div>
          </div>
        </button>

        {/* Clean Add-to-Playlist trigger shown ONLY for new/external songs not yet in a playlist */}
        {!inPlaylist && onAddToPlaylist && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAddToPlaylist(track);
            }}
            aria-label={`Add ${track.title} to playlist`}
            title="Add to playlist"
            className="mt-2 w-full h-8 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-bg)]/80 hover:border-[var(--kova-signal)] hover:text-[var(--kova-signal)] text-[11px] font-medium text-[var(--kova-muted)] inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <ListPlus className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
            <span>Add to Playlist</span>
          </button>
        )}
      </div>
    </motion.div>
  );
}

export const TrackCard = React.memo(TrackCardInner, (prev, next) => {
  return (
    prev.track.id === next.track.id &&
    prev.track.title === next.track.title &&
    prev.track.artist === next.track.artist &&
    prev.track.coverUrl === next.track.coverUrl &&
    prev.track.liked === next.track.liked &&
    prev.active === next.active &&
    (prev.active ? prev.isPlaying === next.isPlaying : true) &&
    prev.inPlaylist === next.inPlaylist &&
    prev.season === next.season &&
    prev.variant === next.variant
  );
});
