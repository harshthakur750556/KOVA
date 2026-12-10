'use client';

import React from 'react';
import { motion } from 'motion/react';
import { ListEnd, ListPlus, Pause, Play } from 'lucide-react';
import type { SeasonId, Track } from '@/lib/types';
import { AlbumArt } from './AlbumArt';
import { usePerf } from './PerfProvider';

interface TrackCardProps {
  track: Track;
  active: boolean;
  isPlaying: boolean;
  onPlay: (track: Track) => void;
  index?: number;
  variant?: 'grid' | 'carousel';
  inPlaylist?: boolean;
  onAddToPlaylist?: (track: Track) => void;
  onAddToQueue?: (track: Track) => void;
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
  onAddToQueue,
}: TrackCardProps) {
  // Each animated card costs an IntersectionObserver plus a Motion component.
  // On a weak device that is pure overhead, so cards render as plain elements
  // with the same classes and CSS hover transition.
  const { staticOnly } = usePerf();

  const rootClassName = `kova-cv-card group relative rounded-2xl border overflow-hidden transition-all duration-200 ${
        variant === 'carousel' ? 'w-[164px] sm:w-[178px] shrink-0 snap-start' : 'w-full'
      } ${
        active
          ? 'border-[var(--kova-signal)]/65 bg-[var(--kova-surface)] shadow-[0_10px_28px_rgba(15,23,42,0.10)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.34)]'
          : 'border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-surface)] hover:border-[var(--kova-glass-border-hover)] shadow-[0_2px_10px_rgba(15,23,42,0.04)] hover:shadow-[0_10px_24px_rgba(15,23,42,0.08)] dark:shadow-[0_6px_20px_rgba(0,0,0,0.18)]'
      }`;

  const body = (
      <div className="p-2.5 sm:p-3">
        <div className="relative aspect-square w-full rounded-xl overflow-hidden bg-[var(--kova-surface-alt)] mb-2.5">
          <button
            type="button"
            onClick={() => onPlay(track)}
            aria-label={`Play ${track.title} by ${track.artist}`}
            className="w-full h-full block cursor-pointer text-left"
          >
            <AlbumArt
              src={track.coverUrl}
              alt={`${track.album} cover`}
              sizes="(max-width: 640px) 164px, 210px"
              priority={index < 2}
              className="transition-transform duration-300 ease-out group-hover:scale-[1.04]"
            />
          </button>

          {/* Consumer-grade floating Play/Pause orb */}
          <button
            type="button"
            onClick={() => onPlay(track)}
            aria-label={active && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
            className={`absolute bottom-2 right-2 w-10 h-10 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-[0_8px_20px_rgba(15,23,42,0.28)] flex items-center justify-center transition-all duration-200 cursor-pointer ${
              active
                ? 'opacity-100 translate-y-0'
                : 'opacity-0 translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0 focus-visible:opacity-100'
            }`}
          >
            {active && isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          {/* Subtle quick queue/playlist action pills on hover */}
          {(onAddToQueue || (!inPlaylist && onAddToPlaylist)) && (
            <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150">
              {onAddToQueue && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAddToQueue(track);
                  }}
                  aria-label={`Add ${track.title} to queue`}
                  title="Add to Queue"
                  data-testid="card-add-queue-btn"
                  className="w-7 h-7 rounded-full bg-black/65 hover:bg-black/85 text-white backdrop-blur-md border border-white/15 flex items-center justify-center transition cursor-pointer"
                >
                  <ListEnd className="w-3.5 h-3.5" />
                </button>
              )}
              {!inPlaylist && onAddToPlaylist && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAddToPlaylist(track);
                  }}
                  aria-label={`Add ${track.title} to playlist`}
                  title="Add to Playlist"
                  className="w-7 h-7 rounded-full bg-black/65 hover:bg-black/85 text-white backdrop-blur-md border border-white/15 flex items-center justify-center transition cursor-pointer"
                >
                  <ListPlus className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => onPlay(track)}
          className="w-full text-left space-y-0.5 min-w-0 px-0.5 cursor-pointer block"
        >
          <div
            className={`text-[13px] sm:text-sm font-semibold truncate leading-snug ${
              active ? 'text-[var(--kova-signal)]' : 'text-[var(--kova-text)]'
            }`}
          >
            {track.title}
          </div>
          <div className="text-[11px] sm:text-xs text-[var(--kova-muted)] truncate leading-snug">
            {track.artist}
          </div>
        </button>
      </div>
  );

  if (staticOnly) {
    return (
      <div data-testid="music-track-card" className={rootClassName}>
        {body}
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 14, scale: 0.975 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.04 }}
      transition={{ duration: 0.34, delay: Math.min((index % 5) * 0.03, 0.12), ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -2 }}
      data-testid="music-track-card"
      className={rootClassName}
    >
      {body}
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
    prev.variant === next.variant &&
    Boolean(prev.onAddToQueue) === Boolean(next.onAddToQueue)
  );
});
