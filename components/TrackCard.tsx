'use client';

import React from 'react';
import { motion } from 'motion/react';
import type { Track } from '@/lib/types';
import { AlbumArt } from './AlbumArt';

interface TrackCardProps {
  track: Track;
  index?: number;
  active?: boolean;
  isPlaying?: boolean;
  variant?: 'grid' | 'carousel';
  onPlay: (track: Track) => void;
}

export function TrackCard({
  track,
  index = 0,
  active = false,
  isPlaying = false,
  variant = 'grid',
  onPlay,
}: TrackCardProps) {
  const delay = Math.min(index * 0.025, 0.2);

  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, delay, ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -3, transition: { type: 'spring', stiffness: 420, damping: 28 } }}
      whileTap={{ scale: 0.98 }}
      className={`group relative rounded-2xl border transition-colors ${
        active
          ? 'border-[#ff5a1f]/75 bg-[var(--kova-surface-alt)] shadow-md shadow-[#ff5a1f]/10'
          : 'border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[var(--kova-muted)]/35 hover:bg-[var(--kova-surface-alt)]'
      } ${variant === 'carousel' ? 'w-[152px] sm:w-auto shrink-0 snap-start' : 'w-full'}`}
    >
      <button
        type="button"
        onClick={() => onPlay(track)}
        aria-label={active && isPlaying ? `Pause ${track.title} by ${track.artist}` : `Play ${track.title} by ${track.artist}`}
        className="w-full p-2.5 sm:p-3 flex flex-col gap-2.5 text-left cursor-pointer"
      >
        {/* Clean Edge-to-Edge Square Cover Artwork (no messy overlay buttons) */}
        <div className="relative w-full aspect-square rounded-xl overflow-hidden bg-[var(--kova-surface-alt)]">
          <div className="w-full h-full transition-transform duration-300 ease-out group-hover:scale-[1.05]">
            <AlbumArt src={track.coverUrl} alt={`${track.album} artwork`} sizes="(max-width: 640px) 156px, 200px" />
          </div>

          {/* Subtle Active Playing Equalizer Bars */}
          {active && isPlaying && (
            <div
              aria-hidden="true"
              className="absolute bottom-2 right-2 px-1.5 py-1 rounded-md bg-black/80 backdrop-blur-sm flex items-end gap-[2px] h-5"
            >
              <span className="w-[2.5px] bg-[#ff5a1f] rounded-full animate-[bounce_0.75s_infinite]" style={{ height: '65%' }} />
              <span className="w-[2.5px] bg-[#ff5a1f] rounded-full animate-[bounce_0.55s_infinite_0.15s]" style={{ height: '100%' }} />
              <span className="w-[2.5px] bg-[#ff5a1f] rounded-full animate-[bounce_0.68s_infinite_0.3s]" style={{ height: '48%' }} />
            </div>
          )}
        </div>

        {/* Crisp Two-Line Typography */}
        <div className="min-w-0 px-0.5 space-y-0.5">
          <div
            className={`text-[13px] sm:text-sm font-medium truncate transition-colors ${
              active ? 'text-[var(--kova-signal-text)]' : 'text-[var(--kova-text)] group-hover:text-[#ff5a1f]'
            }`}
          >
            {track.title}
          </div>
          <div className="text-[11px] sm:text-xs text-[var(--kova-muted)] truncate">
            {track.artist}
          </div>
        </div>
      </button>
    </motion.article>
  );
}
