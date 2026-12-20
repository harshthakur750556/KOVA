'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Heart,
  Infinity as InfinityIcon,
  ListEnd,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Search,
  Shuffle,
  X,
} from 'lucide-react';
import type { HomeMixCard } from '@/lib/infinite-mix';
import type { Track } from '@/lib/types';
import { formatTime, formatTotalDuration } from '@/lib/audio-utils';
import { AlbumArt } from './AlbumArt';
import { ArtistLinks } from './ArtistLinks';
import { ScrollReveal } from './ScrollReveal';

interface MixDetailViewProps {
  mix: HomeMixCard;
  tracks: Track[];
  loading: boolean;
  currentTrackId: string | null;
  isPlaying: boolean;
  onBack: () => void;
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onPlayMix: (mix: HomeMixCard, tracks: Track[], shuffle?: boolean) => void;
  onRefreshMix: (mix: HomeMixCard) => void;
  onToggleLike: (trackId: string) => void;
  onAddToQueue: (track: Track) => void;
  onOpenArtist?: (artistName: string) => void;
}

export function MixDetailView({
  mix,
  tracks,
  loading,
  currentTrackId,
  isPlaying,
  onBack,
  onPlayTrack,
  onPlayMix,
  onRefreshMix,
  onToggleLike,
  onAddToQueue,
  onOpenArtist,
}: MixDetailViewProps) {
  const [query, setQuery] = useState('');

  const filteredTracks = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tracks;
    return tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        (t.album || '').toLowerCase().includes(q) ||
        (t.genre || '').toLowerCase().includes(q),
    );
  }, [tracks, query]);

  const totalSec = useMemo(
    () => tracks.reduce((sum, t) => sum + (Number.isFinite(t.durationSec) ? t.durationSec : 0), 0),
    [tracks],
  );
  const collageCovers = useMemo(() => {
    const unique: string[] = [];
    for (const t of tracks) {
      if (t.coverUrl && !unique.includes(t.coverUrl)) unique.push(t.coverUrl);
      if (unique.length >= 4) break;
    }
    return unique;
  }, [tracks]);

  const isMixPlaying = isPlaying && tracks.some((t) => t.id === currentTrackId);

  return (
    <div className="space-y-5 sm:space-y-6 max-w-6xl" data-testid="mix-detail-view">
      {/* Back Navigation */}
      <ScrollReveal immediate y={8}>
        <button
          type="button"
          data-testid="back-to-home-from-mix-btn"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-medium text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition cursor-pointer py-1"
        >
          <ArrowLeft className="w-4 h-4 text-[var(--kova-signal)]" />
          <span>Back to Home</span>
        </button>
      </ScrollReveal>

      {/* Tinted Hero Banner */}
      <ScrollReveal
        as="section"
        immediate
        delay={0.04}
        y={14}
        className="relative rounded-3xl overflow-hidden border border-[var(--kova-line)] bg-[var(--kova-surface)]"
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `linear-gradient(135deg, ${mix.accentHex}38 0%, ${mix.accentHex}14 48%, transparent 100%)`,
          }}
        />
        <div className="relative z-10 p-5 sm:p-7 flex flex-col sm:flex-row sm:items-end gap-5 sm:gap-7">
          {/* 2×2 Album Collage Artwork */}
          <div className="relative w-36 h-36 sm:w-44 sm:h-44 rounded-2xl overflow-hidden shrink-0 shadow-2xl border border-white/15 bg-[var(--kova-surface-alt)]">
            {collageCovers.length >= 4 ? (
              <div className="grid grid-cols-2 grid-rows-2 w-full h-full">
                {collageCovers.map((url, idx) => (
                  <div key={`${url}-${idx}`} className="relative w-full h-full overflow-hidden">
                    <AlbumArt src={url} alt={mix.title} sizes="90px" />
                  </div>
                ))}
              </div>
            ) : (
              <AlbumArt
                src={collageCovers[0] || mix.coverUrl}
                alt={mix.title}
                sizes="176px"
              />
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--kova-muted)]">
              <span className="inline-flex items-center gap-1.5" style={{ color: mix.accentHex }}>
                <InfinityIcon className="w-3.5 h-3.5" />
                {mix.mode === 'remix' ? 'Infinite Remix Radio' : 'Curated Mix'}
              </span>
              {mix.tags.length > 0 && (
                <>
                  <span>·</span>
                  <span>{mix.tags.join(' · ')}</span>
                </>
              )}
            </div>

            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--kova-text)] leading-tight">
              {mix.title}
            </h1>

            <p className="text-sm text-[var(--kova-muted)] max-w-2xl leading-relaxed">
              {mix.description || mix.subtitle}
            </p>

            <div className="text-xs font-medium text-[var(--kova-muted)] tabular-nums pt-0.5">
              {tracks.length} {tracks.length === 1 ? 'song' : 'songs'}
              {totalSec > 0 ? ` · ${formatTotalDuration(totalSec)}` : ''}
              {loading ? ' · Refreshing personalized batch...' : ''}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <button
                type="button"
                data-testid="mix-detail-play-btn"
                disabled={tracks.length === 0}
                onClick={() => onPlayMix(mix, tracks, false)}
                className="h-11 px-6 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] font-semibold text-sm inline-flex items-center gap-2 shadow-md hover:brightness-105 active:scale-[0.98] transition cursor-pointer disabled:opacity-50"
              >
                {isMixPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                )}
                <span>{isMixPlaying ? 'Playing' : 'Play Mix'}</span>
              </button>

              <button
                type="button"
                data-testid="mix-detail-shuffle-btn"
                disabled={tracks.length < 2}
                onClick={() => onPlayMix(mix, tracks, true)}
                className="h-11 px-5 rounded-full border border-[var(--kova-line)] bg-[var(--kova-surface-alt)]/80 hover:border-[var(--kova-signal)] text-[var(--kova-text)] font-semibold text-sm inline-flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
              >
                <Shuffle className="w-4 h-4" />
                <span>Shuffle</span>
              </button>

              <button
                type="button"
                data-testid="mix-detail-refresh-btn"
                disabled={loading}
                onClick={() => onRefreshMix(mix)}
                className="h-11 px-4 rounded-full border border-[var(--kova-line)] bg-[var(--kova-surface)]/80 hover:border-[var(--kova-signal)] text-[var(--kova-text)] font-medium text-sm inline-flex items-center gap-2 transition cursor-pointer disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--kova-signal)]" />
                ) : (
                  <RefreshCw className="w-4 h-4 text-[var(--kova-signal)]" />
                )}
                <span>Refresh Mix</span>
              </button>
            </div>
          </div>
        </div>
      </ScrollReveal>

      {/* Search / Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[var(--kova-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            data-testid="mix-detail-search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search in ${mix.title}...`}
            aria-label={`Search songs in ${mix.title}`}
            className="w-full h-10 pl-10 pr-8 rounded-full bg-[var(--kova-surface)] border border-[var(--kova-line)] focus:border-[var(--kova-signal)] outline-none text-xs text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] transition"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear mix search"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--kova-muted)] hover:text-[var(--kova-text)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="text-xs text-[var(--kova-muted)] tabular-nums">
          {query.trim()
            ? `Showing ${filteredTracks.length} of ${tracks.length} songs`
            : `${tracks.length} curated tracks`}
        </div>
      </div>

      {/* Tracklist Table */}
      <section className="rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)]/80 overflow-hidden">
        <div className="hidden sm:grid grid-cols-[44px_minmax(0,1.6fr)_minmax(0,1fr)_96px_64px] items-center gap-3 px-4 py-2.5 border-b border-[var(--kova-line)] text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--kova-muted)]">
          <span className="text-center">#</span>
          <span>Title</span>
          <span>Album</span>
          <span className="text-right">Actions</span>
          <span className="flex justify-end">
            <Clock className="w-3.5 h-3.5" />
          </span>
        </div>

        {loading && tracks.length === 0 ? (
          <div className="p-4 space-y-2.5" data-testid="mix-detail-loading">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 p-2 animate-pulse">
                <div className="w-5 h-4 rounded bg-[var(--kova-surface-alt)]" />
                <div className="w-10 h-10 rounded-lg bg-[var(--kova-surface-alt)]" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3.5 w-1/3 rounded bg-[var(--kova-surface-alt)]" />
                  <div className="h-3 w-1/4 rounded bg-[var(--kova-surface-alt)]" />
                </div>
                <div className="w-10 h-3 rounded bg-[var(--kova-surface-alt)]" />
              </div>
            ))}
          </div>
        ) : filteredTracks.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <p className="text-sm font-medium text-[var(--kova-text)]">
              {query.trim() ? 'No songs match your search.' : 'No songs in this mix yet.'}
            </p>
            <p className="text-xs text-[var(--kova-muted)]">
              {query.trim()
                ? 'Try clearing the search box to see the full mix.'
                : 'Click Refresh Mix to fetch a tailored batch from the catalog.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--kova-line)]/50">
            {filteredTracks.map((track, idx) => {
              const isCurrent = track.id === currentTrackId;
              return (
                <div
                  key={`${mix.id}-${track.id}-${idx}`}
                  data-testid="mix-detail-track-row"
                  className={`group grid grid-cols-[36px_minmax(0,1fr)_auto] sm:grid-cols-[44px_minmax(0,1.6fr)_minmax(0,1fr)_96px_64px] items-center gap-3 px-3 sm:px-4 py-2.5 transition-colors ${
                    isCurrent
                      ? 'bg-[var(--kova-signal)]/10'
                      : 'hover:bg-[var(--kova-surface-alt)]/65'
                  }`}
                >
                  {/* Row Number / Play Trigger */}
                  <button
                    type="button"
                    onClick={() => onPlayTrack(track, tracks)}
                    aria-label={`Play ${track.title}`}
                    className="w-7 h-7 mx-auto flex items-center justify-center rounded-full cursor-pointer"
                  >
                    <span
                      className={`text-xs font-mono tabular-nums group-hover:hidden ${
                        isCurrent ? 'text-[var(--kova-signal)] font-bold' : 'text-[var(--kova-muted)]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span className="hidden group-hover:flex items-center justify-center text-[var(--kova-signal)]">
                      {isCurrent && isPlaying ? (
                        <Pause className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      )}
                    </span>
                  </button>

                  {/* Artwork + Title + Artist */}
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => onPlayTrack(track, tracks)}
                      className="relative w-10 h-10 rounded-lg overflow-hidden shrink-0 cursor-pointer"
                    >
                      <AlbumArt src={track.coverUrl} alt={track.title} sizes="40px" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onPlayTrack(track, tracks)}
                        className={`block max-w-full text-left text-sm font-semibold truncate cursor-pointer ${
                          isCurrent
                            ? 'text-[var(--kova-signal)]'
                            : 'text-[var(--kova-text)] hover:text-[var(--kova-signal)]'
                        }`}
                      >
                        {track.title}
                      </button>
                      <div className="text-xs text-[var(--kova-muted)] truncate">
                        <ArtistLinks artist={track.artist} onOpenArtist={onOpenArtist} />
                      </div>
                    </div>
                  </div>

                  {/* Album (Desktop) */}
                  <div className="hidden sm:block text-xs text-[var(--kova-muted)] truncate">
                    {track.album || track.genre || 'Single'}
                  </div>

                  {/* Like & Add to Queue */}
                  <div className="flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => onToggleLike(track.id)}
                      aria-label={track.liked ? `Unlike ${track.title}` : `Like ${track.title}`}
                      className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                        track.liked
                          ? 'text-rose-500 hover:bg-rose-500/10'
                          : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)]'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${track.liked ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddToQueue(track)}
                      aria-label={`Add ${track.title} to queue`}
                      title="Add to Queue"
                      className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-signal)] hover:bg-[var(--kova-surface-alt)] transition cursor-pointer"
                    >
                      <ListEnd className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Duration (Desktop) */}
                  <div className="hidden sm:block text-right text-xs font-mono tabular-nums text-[var(--kova-muted)]">
                    {formatTime(track.durationSec)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
