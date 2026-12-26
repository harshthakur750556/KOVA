'use client';

import React, { useRef } from 'react';
import { ListEnd, ListPlus, Pause, Play } from 'lucide-react';
import type { SeasonId, Track } from '@/lib/types';
import { AlbumArt } from './AlbumArt';
import { ArtistLinks } from './ArtistLinks';
import { useRevealVisible } from './ScrollReveal';
import { WinterSnowCap } from './WinterSnowCap';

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
  onOpenArtist?: (artistName: string) => void;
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
  onOpenArtist,
  season = null,
}: TrackCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const visible = useRevealVisible(cardRef, index < 5);

  return (
    <div
      ref={cardRef}
      data-testid="music-track-card"
      className={`group relative overflow-visible transition-transform duration-200 hover:-translate-y-0.5 ${
        variant === 'carousel' ? 'w-[128px] sm:w-[162px] md:w-[176px] shrink-0 snap-start' : 'w-full'
      } ${visible ? 'opacity-100 translate-y-0' : 'opacity-90 translate-y-1'}`}
    >
      {/* Clean editorial frameless rounded artwork */}
      <div
        className={`relative aspect-square w-full rounded-[18px] overflow-hidden bg-[var(--kova-surface-alt)] transition-all duration-200 ${
          active
            ? 'ring-[1.5px] ring-[#e86f3f]/75 shadow-[0_14px_30px_-14px_rgba(0,0,0,0.85)]'
            : 'ring-1 ring-white/[0.06] group-hover:ring-white/[0.16] shadow-[0_10px_22px_-12px_rgba(0,0,0,0.65)]'
        }`}
      >
        {active && <WinterSnowCap season={season} variant="card" />}

        <button
          type="button"
          onClick={() => onPlay(track)}
          aria-label={`Play ${track.title} by ${track.artist}`}
          className="w-full h-full block cursor-pointer text-left"
        >
          <AlbumArt
            src={track.coverUrl}
            alt={`${track.album} cover`}
            sizes="(max-width: 640px) 144px, 200px"
            priority={index < 2}
            className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.045]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/62 via-black/18 to-transparent"
          />
        </button>

        {/* Subtle playing indicator dots */}
        {active && isPlaying && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-2 left-2 px-1.5 py-1 rounded-full bg-black/72 border border-white/15 inline-flex items-end gap-[2px] h-5"
          >
            <span className="w-[2.5px] h-2.5 rounded-full bg-[#e86f3f] animate-pulse" />
            <span className="w-[2.5px] h-3 rounded-full bg-[#f5f4f0] animate-pulse" style={{ animationDelay: '120ms' }} />
            <span className="w-[2.5px] h-2 rounded-full bg-[#e86f3f] animate-pulse" style={{ animationDelay: '240ms' }} />
          </div>
        )}

        {/* Crisp corner Play/Pause badge — warm orange only when active, zero purple */}
        <button
          type="button"
          onClick={() => onPlay(track)}
          aria-label={active && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
          className={`absolute bottom-2 right-2 w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-all duration-150 active:scale-90 cursor-pointer border ${
            active
              ? 'bg-[#e86f3f] text-[#111113] border-white/25 shadow-lg'
              : 'bg-[#111113]/82 text-[#f5f4f0] border-white/18 group-hover:bg-white group-hover:text-[#111113]'
          }`}
        >
          {active && isPlaying ? (
            <Pause className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
          )}
        </button>

        {/* Desktop hover quick actions */}
        {(onAddToQueue || (!inPlaylist && onAddToPlaylist)) && (
          <div className="hidden sm:flex absolute top-2 right-2 items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150">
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
                className="w-7 h-7 rounded-full bg-black/78 hover:bg-black text-white border border-white/15 flex items-center justify-center transition cursor-pointer"
              >
                <ListEnd className="w-3 h-3" />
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
                className="w-7 h-7 rounded-full bg-black/78 hover:bg-black text-white border border-white/15 flex items-center justify-center transition cursor-pointer"
              >
                <ListPlus className="w-3 h-3" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Clean typographic metadata below artwork */}
      <div className="pt-2 px-0.5 space-y-0.5 min-w-0">
        <button
          type="button"
          onClick={() => onPlay(track)}
          className={`w-full text-left text-[12.5px] sm:text-[13.5px] font-semibold tracking-[-0.01em] truncate leading-snug cursor-pointer block ${
            active ? 'text-[#f08b5f]' : 'text-[var(--kova-text)]'
          }`}
        >
          {track.title}
        </button>
        <div className="text-[11px] sm:text-[11.5px] text-[var(--kova-muted)] truncate leading-tight">
          <ArtistLinks artist={track.artist} onOpenArtist={onOpenArtist} />
        </div>
      </div>
    </div>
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
    prev.index === next.index &&
    prev.season === next.season &&
    Boolean(prev.onAddToPlaylist) === Boolean(next.onAddToPlaylist) &&
    Boolean(prev.onAddToQueue) === Boolean(next.onAddToQueue) &&
    Boolean(prev.onOpenArtist) === Boolean(next.onOpenArtist)
  );
});
