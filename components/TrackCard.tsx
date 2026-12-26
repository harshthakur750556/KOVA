'use client';

import React, { useRef } from 'react';
import { ListEnd, ListPlus, Pause, Play } from 'lucide-react';
import type { SeasonId, Track } from '@/lib/types';
import { AlbumArt } from './AlbumArt';
import { ArtistLinks } from './ArtistLinks';
import { useRevealVisible } from './ScrollReveal';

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
}: TrackCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const visible = useRevealVisible(cardRef, index < 5);

  return (
    <div
      ref={cardRef}
      data-testid="music-track-card"
      className={`group relative rounded-[16px] border overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 ${
        variant === 'carousel' ? 'w-[116px] sm:w-[152px] md:w-[164px] shrink-0 snap-start' : 'w-full'
      } ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-90 translate-y-1'
      } ${
        active
          ? 'bg-[var(--kova-surface)] kova-active-card-glow'
          : 'border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:border-[var(--kova-glass-border-hover)]'
      }`}
    >
      <div className="p-1.5 sm:p-2">
        <div className="relative aspect-square w-full rounded-[12px] overflow-hidden bg-[var(--kova-surface-alt)] mb-1.5 sm:mb-2">
          <button
            type="button"
            onClick={() => onPlay(track)}
            aria-label={`Play ${track.title} by ${track.artist}`}
            className="w-full h-full block cursor-pointer text-left"
          >
            <AlbumArt
              src={track.coverUrl}
              alt={`${track.album} cover`}
              sizes="(max-width: 640px) 128px, 180px"
              priority={index < 2}
              className="transition-transform duration-300 ease-out group-hover:scale-[1.03]"
            />
          </button>

          {/* Translucent dark circular corner Play/Pause badge matching matte obsidian reference */}
          <button
            type="button"
            onClick={() => onPlay(track)}
            aria-label={active && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
            className={`absolute bottom-1.5 right-1.5 w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-transform duration-150 active:scale-90 cursor-pointer border ${
              active
                ? 'bg-[#9b7bff]/90 text-white border-white/25'
                : 'bg-[#141418]/75 text-white/95 border-white/15 group-hover:bg-[#141418]/90'
            }`}
          >
            {active && isPlaying ? (
              <Pause className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-current" />
            ) : (
              <Play className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-current ml-0.5" />
            )}
          </button>

          {/* Quick queue/playlist action pills on desktop hover */}
          {(onAddToQueue || (!inPlaylist && onAddToPlaylist)) && (
            <div className="hidden sm:flex absolute top-1.5 right-1.5 items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150">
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
                  className="w-6 h-6 rounded-full bg-black/75 hover:bg-black/90 text-white border border-white/15 flex items-center justify-center transition cursor-pointer"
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
                  className="w-6 h-6 rounded-full bg-black/75 hover:bg-black/90 text-white border border-white/15 flex items-center justify-center transition cursor-pointer"
                >
                  <ListPlus className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
        </div>

        <div className="space-y-0.5 min-w-0 px-0.5 pb-0.5">
          <button
            type="button"
            onClick={() => onPlay(track)}
            className="w-full text-left text-[12px] sm:text-[13px] font-semibold truncate leading-tight cursor-pointer block text-[var(--kova-text)]"
          >
            {track.title}
          </button>
          <div className="text-[10.5px] sm:text-[11.5px] text-[var(--kova-muted)] truncate leading-tight">
            <ArtistLinks artist={track.artist} onOpenArtist={onOpenArtist} />
          </div>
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
