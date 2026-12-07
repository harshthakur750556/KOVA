'use client';

import React from 'react';
import { motion } from 'motion/react';
import { Play, Pause, Film, Plus, CheckCircle2 } from 'lucide-react';
import type { Track } from '@/lib/types';
import { AlbumArt } from './AlbumArt';

interface TrackCardProps {
  track: Track;
  index?: number;
  active?: boolean;
  isPlaying?: boolean;
  variant?: 'grid' | 'carousel';
  onPlay: (track: Track) => void;
  onWatchVideo?: (track: Track) => void;
  onInstall?: (track: Track) => void;
}

export function TrackCard({
  track,
  index = 0,
  active = false,
  isPlaying = false,
  variant = 'grid',
  onPlay,
  onWatchVideo,
  onInstall,
}: TrackCardProps) {
  const delay = Math.min(index * 0.03, 0.24);

  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay, ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -4, transition: { type: 'spring', stiffness: 420, damping: 28 } }}
      whileTap={{ scale: 0.975 }}
      className={`group relative rounded-2xl border bg-[var(--kova-surface)] p-2.5 sm:p-3 flex flex-col gap-2.5 transition-colors ${
        active
          ? 'border-[#ff5a1f]/70 bg-[var(--kova-surface-alt)] shadow-lg shadow-[#ff5a1f]/10'
          : 'border-[var(--kova-line)] hover:border-[var(--kova-muted)]/35 hover:bg-[var(--kova-surface-alt)]'
      } ${variant === 'carousel' ? 'w-[156px] sm:w-auto shrink-0 snap-start' : 'w-full'}`}
    >
      {/* Square Cover Artwork with smooth zoom + scrim + floating controls */}
      <div className="relative w-full aspect-square rounded-xl overflow-hidden bg-[var(--kova-surface-alt)]">
        <button
          type="button"
          onClick={() => onPlay(track)}
          aria-label={`Play ${track.title} by ${track.artist}`}
          className="block w-full h-full cursor-pointer"
        >
          <div className="w-full h-full transition-transform duration-300 ease-out group-hover:scale-[1.06]">
            <AlbumArt src={track.coverUrl} alt={`${track.album} artwork`} sizes="(max-width: 640px) 160px, 200px" />
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent opacity-40 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity duration-200" />
        </button>

        {/* Active Playing Equalizer Bars */}
        {active && isPlaying && (
          <div
            aria-hidden="true"
            className="absolute top-2 left-2 px-1.5 py-1 rounded-md bg-black/75 backdrop-blur-sm flex items-end gap-[2px] h-5"
          >
            <span className="w-[2.5px] bg-[#ff5a1f] rounded-full animate-[bounce_0.75s_infinite]" style={{ height: '65%' }} />
            <span className="w-[2.5px] bg-[#ff5a1f] rounded-full animate-[bounce_0.55s_infinite_0.15s]" style={{ height: '100%' }} />
            <span className="w-[2.5px] bg-[#ff5a1f] rounded-full animate-[bounce_0.68s_infinite_0.3s]" style={{ height: '48%' }} />
          </div>
        )}

        {/* Floating Action Controls (Always reachable on touch, spring slide-up on desktop hover) */}
        <div
          className={`absolute bottom-2 right-2 flex items-center gap-1.5 transition-all duration-200 ${
            active
              ? 'opacity-100 translate-y-0'
              : 'opacity-100 sm:opacity-0 sm:translate-y-2 sm:group-hover:opacity-100 sm:group-hover:translate-y-0'
          }`}
        >
          {onWatchVideo && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onWatchVideo(track);
              }}
              aria-label={`Watch music video for ${track.title}`}
              title="Watch Official Music Video"
              className="w-8 h-8 rounded-full bg-black/80 backdrop-blur-md text-white border border-white/15 flex items-center justify-center hover:border-[#ff5a1f] hover:scale-105 active:scale-95 transition cursor-pointer"
            >
              <Film className="w-3.5 h-3.5 text-[#ff5a1f]" />
            </button>
          )}
          {onInstall && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onInstall(track);
              }}
              aria-label={`Install ${track.title} into XenoSong`}
              title="Install into XenoSong"
              className="w-8 h-8 rounded-full bg-black/80 backdrop-blur-md text-white border border-white/15 flex items-center justify-center hover:border-[#ff5a1f] hover:scale-105 active:scale-95 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#ff5a1f]" />
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPlay(track);
            }}
            aria-label={active && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
            className="w-9 h-9 rounded-full bg-[#ff5a1f] text-[#050505] shadow-lg shadow-black/40 flex items-center justify-center hover:scale-105 active:scale-95 transition cursor-pointer"
          >
            {active && isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>
        </div>
      </div>

      {/* Metadata */}
      <div className="min-w-0 px-0.5 space-y-0.5">
        <button
          type="button"
          onClick={() => onPlay(track)}
          className={`text-[13px] sm:text-sm font-medium truncate block text-left w-full transition-colors cursor-pointer ${
            active ? 'text-[var(--kova-signal-text)]' : 'text-[var(--kova-text)] group-hover:text-[#ff5a1f]'
          }`}
        >
          {track.title}
        </button>
        <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-[var(--kova-muted)]">
          <span className="truncate">{track.artist}</span>
          {track.offlineCached && (
            <CheckCircle2 className="w-3 h-3 text-[#ff5a1f] shrink-0" aria-label="Saved offline" />
          )}
        </div>
      </div>
    </motion.article>
  );
}
