'use client';

import React from 'react';
import { Play, Pause, Globe2, Trophy, ListPlus, ArrowUpRight, Loader2 } from 'lucide-react';
import type { RankedArtistEntry, Track } from '@/lib/types';
import { formatTime } from '@/lib/audio-utils';
import { formatFansCompact } from '@/lib/discover-rankings';
import { AlbumArt } from './AlbumArt';
import { ScrollReveal } from './ScrollReveal';

interface DiscoverRankingSectionProps {
  rankings: RankedArtistEntry[];
  loading: boolean;
  currentTrackId: string | null;
  isPlaying: boolean;
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onOpenArtist: (artistName: string, hintCover?: string) => void;
  onAddToPlaylist: (track: Track) => void;
}

export function DiscoverRankingSection({
  rankings,
  loading,
  currentTrackId,
  isPlaying,
  onPlayTrack,
  onOpenArtist,
  onAddToPlaylist,
}: DiscoverRankingSectionProps) {
  const clientYear = React.useSyncExternalStore(
    () => () => {},
    () => new Date().getFullYear(),
    () => 2026,
  );
  const year = rankings[0]?.year || clientYear;

  return (
    <ScrollReveal
      as="section"
      y={18}
      data-testid="discover-year-rankings"
      className="space-y-4 rounded-3xl border border-black/[0.08] dark:border-white/[0.12] bg-white/92 dark:bg-[#101017]/92 p-4 sm:p-6 shadow-[0_16px_44px_rgba(0,0,0,0.06),inset_0_1px_0_rgba(255,255,255,0.6)] dark:shadow-[0_20px_54px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.08)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] dark:border-white/[0.09] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--kova-signal-text)]">
            <Trophy className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
            <span>Global Year Chart · {year}</span>
          </div>
          <h2 className="font-shoulders text-2xl sm:text-3xl uppercase tracking-tight text-[var(--kova-text)]">
            {year} Top Artists & World Top 5
          </h2>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-black/[0.08] dark:border-white/[0.12] bg-white/60 dark:bg-white/[0.05] font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--kova-muted)]">
          <Globe2 className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
          <span>{rankings[0]?.sourceLabel || 'Live World Charts'}</span>
        </div>
      </div>

      {loading && rankings.length === 0 ? (
        <div className="py-12 flex items-center justify-center gap-2.5 text-sm text-[var(--kova-muted)]">
          <Loader2 className="w-4 h-4 animate-spin text-[var(--kova-signal)]" />
          <span>Fetching live {year} global artist rankings and Top 5 songs...</span>
        </div>
      ) : rankings.length === 0 ? (
        <div className="py-8 text-center text-xs text-[var(--kova-muted)]">
          Unable to load live rankings right now.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {rankings.map((entry) => (
            <article
              key={`${entry.rank}-${entry.artist.id}`}
              data-testid={`ranked-artist-card-${entry.rank}`}
              className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#111118]/95 p-4 space-y-3 hover:border-[var(--kova-signal)]/50 transition"
            >
              {/* Artist Rank Header */}
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onOpenArtist(entry.artist.name, entry.artist.imageUrl)}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left group cursor-pointer"
                >
                  <div
                    className={`w-9 h-9 rounded-xl font-mono text-sm font-bold flex items-center justify-center shrink-0 tabular-nums ${
                      entry.rank <= 3
                        ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-[0_4px_14px_rgba(255,90,31,0.35)]'
                        : 'bg-black/[0.06] dark:bg-white/[0.08] text-[var(--kova-text)]'
                    }`}
                  >
                    #{String(entry.rank).padStart(2, '0')}
                  </div>

                  <div className="relative w-12 h-12 rounded-xl overflow-hidden border border-black/[0.08] dark:border-white/[0.12] shrink-0 bg-[var(--kova-surface-alt)]">
                    <AlbumArt src={entry.artist.imageUrl} alt={entry.artist.name} sizes="48px" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1 text-sm font-semibold text-[var(--kova-text)] group-hover:text-[var(--kova-signal)] transition truncate">
                      <span className="truncate">{entry.artist.name}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    </div>
                    <div className="font-mono text-[10px] text-[var(--kova-muted)] truncate mt-0.5 tabular-nums">
                      {formatFansCompact(entry.artist.fansCount)} · Top {entry.topSongs.length} World Songs
                    </div>
                  </div>
                </button>

                {entry.topSongs[0] && (
                  <button
                    type="button"
                    onClick={() => onPlayTrack(entry.topSongs[0], entry.topSongs)}
                    aria-label={`Play top 5 songs by ${entry.artist.name}`}
                    className="h-9 px-3 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] font-mono text-[10px] font-semibold uppercase tracking-[0.08em] inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition cursor-pointer shrink-0"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Play Top 5
                  </button>
                )}
              </div>

              {/* Top 5 World Songs List */}
              <div className="space-y-1 pt-1 border-t border-black/[0.06] dark:border-white/[0.08]">
                {entry.topSongs.slice(0, 5).map((song, sIdx) => {
                  const active = song.id === currentTrackId;
                  return (
                    <div
                      key={song.id}
                      data-testid={`ranked-artist-${entry.rank}-song-${sIdx + 1}`}
                      className={`group flex items-center gap-2.5 px-2 py-1.5 rounded-xl transition ${
                        active
                          ? 'bg-[var(--kova-signal)]/12 text-[var(--kova-text)]'
                          : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      <span
                        className={`w-4 text-center font-mono text-[10px] tabular-nums shrink-0 ${
                          active ? 'text-[var(--kova-signal)] font-bold' : 'text-[var(--kova-muted)]'
                        }`}
                      >
                        {sIdx + 1}
                      </span>

                      <button
                        type="button"
                        onClick={() => onPlayTrack(song, entry.topSongs)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div className="relative w-8 h-8 rounded-lg overflow-hidden border border-black/[0.08] dark:border-white/[0.1] shrink-0">
                          <AlbumArt src={song.coverUrl} alt={song.album} sizes="32px" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div
                            className={`text-xs font-medium truncate ${
                              active ? 'text-[var(--kova-signal)]' : 'text-[var(--kova-text)]'
                            }`}
                          >
                            {song.title}
                          </div>
                          <div className="text-[10px] text-[var(--kova-muted)] truncate">{song.album}</div>
                        </div>
                      </button>

                      <span className="font-mono text-[10px] text-[var(--kova-muted)] tabular-nums shrink-0">
                        {formatTime(song.durationSec)}
                      </span>

                      <button
                        type="button"
                        onClick={() => onPlayTrack(song, entry.topSongs)}
                        aria-label={active && isPlaying ? `Pause ${song.title}` : `Play ${song.title}`}
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-signal)] cursor-pointer shrink-0"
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
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-signal)] cursor-pointer shrink-0"
                      >
                        <ListPlus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </article>
          ))}
        </div>
      )}
    </ScrollReveal>
  );
}
