'use client';

import React, { useMemo } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowUpRight,
  Globe2,
  ListPlus,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Trophy,
} from 'lucide-react';
import type { RankedArtistEntry, Track } from '@/lib/types';
import { formatTime } from '@/lib/audio-utils';
import { formatFansCompact } from '@/lib/discover-rankings';
import { AlbumArt } from './AlbumArt';
import { RevealItem, ScrollReveal } from './ScrollReveal';

interface DiscoverRankingSectionProps {
  rankings: RankedArtistEntry[];
  loading: boolean;
  selectedRank: number;
  onSelectRank: (rank: number) => void;
  currentTrackId: string | null;
  isPlaying: boolean;
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onOpenArtist: (artistName: string, hintCover?: string) => void;
  onAddToPlaylist: (track: Track) => void;
  onRefreshRankings?: () => void;
}

export function DiscoverRankingSection({
  rankings,
  loading,
  selectedRank,
  onSelectRank,
  currentTrackId,
  isPlaying,
  onPlayTrack,
  onOpenArtist,
  onAddToPlaylist,
  onRefreshRankings,
}: DiscoverRankingSectionProps) {
  const reduceMotion = useReducedMotion();
  const clientYear = React.useSyncExternalStore(
    () => () => {},
    () => new Date().getFullYear(),
    () => 2026,
  );
  const year = rankings[0]?.year || clientYear;

  const activeEntry = useMemo(
    () => rankings.find((r) => r.rank === selectedRank) || rankings[0] || null,
    [rankings, selectedRank],
  );

  const maxFans = useMemo(
    () => Math.max(1, ...rankings.map((r) => r.artist.fansCount || 0)),
    [rankings],
  );

  return (
    <ScrollReveal
      as="section"
      y={16}
      data-testid="discover-year-rankings"
      className="space-y-4"
    >
      {/* Clean Editorial Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--kova-muted)]">
            <Trophy className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
            <span>Global Top Artists · {year}</span>
            <span aria-hidden="true">·</span>
            <span>{rankings[0]?.sourceLabel || 'Live Spotify Global · Web Charts'}</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--kova-text)]">
            Spotlight Artists &amp; Live Top 5
          </h2>
        </div>

        {onRefreshRankings && (
          <button
            type="button"
            onClick={onRefreshRankings}
            disabled={loading}
            className="h-9 px-3.5 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)] text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[var(--kova-signal)] ${loading ? 'animate-spin' : ''}`} />
            Refresh Live Charts
          </button>
        )}
      </div>

      {loading && rankings.length === 0 ? (
        <div className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] py-16 flex items-center justify-center gap-2.5 text-sm text-[var(--kova-muted)]">
          <Loader2 className="w-4 h-4 animate-spin text-[var(--kova-signal)]" />
          <span>Pulling live {year} Spotify &amp; Global Web top artists…</span>
        </div>
      ) : rankings.length === 0 || !activeEntry ? (
        <div className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] py-10 text-center text-xs text-[var(--kova-muted)]">
          Live rankings are temporarily unavailable. Try refreshing above.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] gap-4 items-stretch">
          {/* LEFT RAIL: Ranked Top Artists Selector */}
          <div className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-2.5 space-y-1 flex flex-col">
            <div className="px-2.5 py-2 flex items-center justify-between text-[11px] font-medium text-[var(--kova-muted)] border-b border-[var(--kova-line)] mb-1">
              <span>Ranked #1–#{rankings.length}</span>
              <span className="inline-flex items-center gap-1">
                <Globe2 className="w-3 h-3 text-[var(--kova-signal)]" />
                Live
              </span>
            </div>

            <div className="space-y-1 overflow-y-auto max-h-[540px] pr-0.5">
              {rankings.map((entry, idx) => {
                const selected = entry.rank === activeEntry.rank;
                const reachPct =
                  entry.artist.fansCount && entry.artist.fansCount > 0
                    ? Math.max(18, Math.round((Math.log10(entry.artist.fansCount + 10) / Math.log10(maxFans + 10)) * 100))
                    : Math.max(25, 100 - (entry.rank - 1) * 7);

                return (
                  <RevealItem key={`${entry.rank}-${entry.artist.id}`} index={idx % 8} immediate={idx < 8} y={6} scale={0.994}>
                  <button
                    type="button"
                    data-testid={`ranked-artist-card-${entry.rank}`}
                    onClick={() => onSelectRank(entry.rank)}
                    className={`relative w-full p-2.5 rounded-2xl flex items-center gap-3 text-left transition cursor-pointer ${
                      selected
                        ? 'text-[var(--kova-text)]'
                        : 'text-[var(--kova-muted)] hover:bg-[var(--kova-surface-alt)]/70 hover:text-[var(--kova-text)]'
                    }`}
                  >
                    {selected && (
                      <motion.span
                        layoutId="discover-active-artist-rail"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-2xl bg-[var(--kova-signal)]/12 border border-[var(--kova-signal)]/40"
                      />
                    )}

                    <span
                      className={`relative z-10 w-6 text-center font-mono text-xs font-bold tabular-nums shrink-0 ${
                        selected || entry.rank <= 3
                          ? 'text-[var(--kova-signal)]'
                          : 'text-[var(--kova-muted)]'
                      }`}
                    >
                      {String(entry.rank).padStart(2, '0')}
                    </span>

                    <div className="relative z-10 w-10 h-10 rounded-full overflow-hidden border border-[var(--kova-glass-border)] shrink-0 bg-[var(--kova-surface-alt)]">
                      <AlbumArt src={entry.artist.imageUrl} alt={entry.artist.name} sizes="40px" />
                    </div>

                    <div className="relative z-10 min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-[13px] font-semibold truncate text-[var(--kova-text)]">
                          {entry.artist.name}
                        </span>
                        <span className="font-mono text-[10px] tabular-nums text-[var(--kova-muted)] shrink-0">
                          {formatFansCompact(entry.artist.fansCount).replace(' fans', '')}
                        </span>
                      </div>
                      <div className="h-1 rounded-full bg-[var(--kova-surface-alt)] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            selected ? 'bg-[var(--kova-signal)]' : 'bg-[var(--kova-muted)]/40'
                          }`}
                          style={{ width: `${reachPct}%` }}
                        />
                      </div>
                    </div>
                  </button>
                  </RevealItem>
                );
              })}
            </div>
          </div>

          {/* RIGHT MAIN STAGE: Selected Artist Editorial Hero + Live Top 5 Songs */}
          <div className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] overflow-hidden flex flex-col">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeEntry.artist.id}
                initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="flex flex-col h-full"
              >
                {/* Artist Widescreen Spotlight Banner */}
                <div className="relative p-5 sm:p-7 overflow-hidden border-b border-[var(--kova-line)]">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-20 dark:opacity-30 bg-cover bg-center scale-110 blur-2xl"
                    style={{ backgroundImage: `url(${activeEntry.artist.imageUrl})` }}
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[var(--kova-surface)] via-[var(--kova-surface)]/85 to-[var(--kova-surface)]/65"
                  />

                  <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border border-[var(--kova-glass-border)] shadow-lg shrink-0 bg-[var(--kova-surface-alt)]">
                        <AlbumArt
                          src={activeEntry.artist.imageUrl}
                          alt={activeEntry.artist.name}
                          sizes="96px"
                          priority
                        />
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 text-xs font-medium text-[var(--kova-signal-text)] tabular-nums">
                          <span>Global Rank #{activeEntry.rank}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatFansCompact(activeEntry.artist.fansCount)}</span>
                        </div>
                        <h3 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--kova-text)] truncate">
                          {activeEntry.artist.name}
                        </h3>
                        <p className="text-xs text-[var(--kova-muted)] truncate">
                          {activeEntry.artist.genre || 'Global Chart'} · Live Top {activeEntry.topSongs.length} Songs
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {activeEntry.topSongs[0] && (
                        <button
                          type="button"
                          onClick={() => onPlayTrack(activeEntry.topSongs[0], activeEntry.topSongs)}
                          aria-label={`Play top 5 songs by ${activeEntry.artist.name}`}
                          className="h-10 px-4 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-2 shadow-sm hover:brightness-105 active:scale-95 transition cursor-pointer whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          Play Top 5
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenArtist(activeEntry.artist.name, activeEntry.artist.imageUrl)}
                        className="h-10 px-3.5 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)]/80 hover:border-[var(--kova-signal)] text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                      >
                        Full Profile
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Live Top 5 World Songs Stage */}
                <div className="p-4 sm:p-5 space-y-1.5 flex-1">
                  <div className="px-2.5 pb-1.5 flex items-center justify-between text-[11px] font-medium text-[var(--kova-muted)]">
                    <span>Top Songs Right Now</span>
                    <span>Duration</span>
                  </div>

                  {activeEntry.topSongs.slice(0, 5).map((song, sIdx) => {
                    const active = song.id === currentTrackId;
                    return (
                      <RevealItem
                        key={song.id}
                        index={sIdx}
                        immediate
                        y={8}
                        scale={0.994}
                        data-testid={`ranked-artist-${activeEntry.rank}-song-${sIdx + 1}`}
                        className={`group flex items-center gap-3 px-2.5 py-2.5 rounded-2xl transition ${
                          active
                            ? 'bg-[var(--kova-signal)]/12 text-[var(--kova-text)]'
                            : 'hover:bg-[var(--kova-surface-alt)]/75'
                        }`}
                      >
                        <div className="w-6 flex items-center justify-center shrink-0">
                          {active && isPlaying ? (
                            <span className="flex items-end gap-[2px] h-3.5" aria-hidden="true">
                              <span className="w-[3px] h-2 bg-[var(--kova-signal)] rounded-full animate-pulse" />
                              <span className="w-[3px] h-3.5 bg-[var(--kova-signal)] rounded-full animate-pulse [animation-delay:120ms]" />
                              <span className="w-[3px] h-2.5 bg-[var(--kova-signal)] rounded-full animate-pulse [animation-delay:240ms]" />
                            </span>
                          ) : (
                            <span className="font-mono text-xs tabular-nums text-[var(--kova-muted)]">
                              {sIdx + 1}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => onPlayTrack(song, activeEntry.topSongs)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="relative w-11 h-11 rounded-xl overflow-hidden border border-[var(--kova-glass-border)] shrink-0 bg-[var(--kova-surface-alt)]">
                            <AlbumArt src={song.coverUrl} alt={song.album} sizes="44px" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div
                              className={`text-sm font-semibold truncate ${
                                active ? 'text-[var(--kova-signal)]' : 'text-[var(--kova-text)]'
                              }`}
                            >
                              {song.title}
                            </div>
                            <div className="text-xs text-[var(--kova-muted)] truncate">
                              {song.album}
                            </div>
                          </div>
                        </button>

                        <span className="font-mono text-xs text-[var(--kova-muted)] tabular-nums shrink-0 pr-1">
                          {formatTime(song.durationSec)}
                        </span>

                        <button
                          type="button"
                          onClick={() => onPlayTrack(song, activeEntry.topSongs)}
                          aria-label={active && isPlaying ? `Pause ${song.title}` : `Play ${song.title}`}
                          className="w-8 h-8 rounded-xl border border-transparent group-hover:border-[var(--kova-glass-border)] bg-transparent group-hover:bg-[var(--kova-surface)] flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-signal)] transition cursor-pointer shrink-0"
                        >
                          {active && isPlaying ? (
                            <Pause className="w-3.5 h-3.5 fill-current text-[var(--kova-signal)]" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => onAddToPlaylist(song)}
                          aria-label={`Add ${song.title} to playlist`}
                          title="Add to playlist"
                          className="w-8 h-8 rounded-xl flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-signal)] transition cursor-pointer shrink-0"
                        >
                          <ListPlus className="w-4 h-4" />
                        </button>
                      </RevealItem>
                    );
                  })}
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      )}
    </ScrollReveal>
  );
}
