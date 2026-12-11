'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  Play,
  Pause,
  Shuffle,
  RefreshCw,
  Disc3,
  Flame,
  Sparkles,
  UserRound,
  ListPlus,
  Check,
  Loader2,
  ExternalLink,
} from 'lucide-react';
import type { ArtistPageData, ArtistProfile, LiveAlbumCard, QualityMode, Track } from '@/lib/types';
import { formatCodecBadge, formatTime } from '@/lib/audio-utils';
import { AlbumArt } from './AlbumArt';
import { RevealItem, ScrollReveal } from './ScrollReveal';

interface ArtistDetailViewProps {
  artistName: string;
  data: ArtistPageData | null;
  loading: boolean;
  currentTrackId: string | null;
  isPlaying: boolean;
  qualityMode: QualityMode;
  playlistTrackIdSet: Set<string>;
  onBack: () => void;
  onRefreshSync: () => void;
  onPlayTrack: (track: Track, queue: Track[], label?: string) => void;
  onPlayAll: (tracks: Track[], shuffle: boolean) => void;
  onPlayAlbum: (album: LiveAlbumCard) => void;
  onOpenArtist: (artist: ArtistProfile) => void;
  onAddToPlaylist: (track: Track) => void;
}

export function ArtistDetailView({
  artistName,
  data,
  loading,
  currentTrackId,
  isPlaying,
  qualityMode,
  playlistTrackIdSet,
  onBack,
  onRefreshSync,
  onPlayTrack,
  onPlayAll,
  onPlayAlbum,
  onOpenArtist,
  onAddToPlaylist,
}: ArtistDetailViewProps) {
  const [showAllTop, setShowAllTop] = useState(false);

  const artist = data?.artist;
  const latestReleases = data?.latestReleases || [];
  const topTracks = data?.topTracks || [];
  const albums = data?.albums || [];
  const relatedArtists = data?.relatedArtists || [];
  const visibleTopTracks = showAllTop ? topTracks : topTracks.slice(0, 8);

  const isPlayingArtist =
    isPlaying &&
    Boolean(currentTrackId) &&
    (topTracks.some((t) => t.id === currentTrackId) ||
      latestReleases.some((t) => t.id === currentTrackId));

  return (
    <div className="space-y-8 max-w-6xl" data-testid="artist-detail-view">
      {/* Top Action Bar */}
      <ScrollReveal immediate y={8} className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          data-testid="artist-back-btn"
          className="h-9 px-3.5 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)] font-mono text-xs uppercase text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
          Back
        </button>

        <div className="flex items-center gap-2">
          {data?.sources && data.sources.length > 0 && (
            <span className="hidden sm:inline font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--kova-muted)]">
              Synced · {data.sources.join(' · ')}
            </span>
          )}
          <button
            type="button"
            onClick={onRefreshSync}
            disabled={loading}
            className="h-9 px-3.5 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)] font-mono text-[11px] uppercase text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[var(--kova-signal)] ${loading ? 'animate-spin' : ''}`} />
            Sync Artist
          </button>
        </div>
      </ScrollReveal>

      {/* Hero Header */}
      <ScrollReveal as="section" immediate delay={0.04} y={14} className="rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center gap-6">
        <div className="relative w-28 h-28 sm:w-36 sm:h-36 rounded-2xl overflow-hidden border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] shrink-0 shadow-xl">
          {artist?.imageUrl ? (
            <AlbumArt src={artist.imageUrl} alt={artist.name} sizes="144px" priority />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              {loading ? (
                <Loader2 className="w-6 h-6 text-[var(--kova-signal)] animate-spin" />
              ) : (
                <UserRound className="w-8 h-8 text-[var(--kova-muted)]" />
              )}
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-3">
          <div className="space-y-1">
            <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--kova-signal-text)]">
              Verified Live Artist Catalog · {artist?.genre || 'Global Artist'}
            </div>
            <h1 className="font-shoulders text-4xl sm:text-5xl uppercase tracking-tight text-[var(--kova-text)] leading-none truncate">
              {artist?.name || artistName}
            </h1>
            <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-[var(--kova-muted)] tabular-nums pt-0.5">
              {artist?.fansCount ? (
                <span>{(artist.fansCount / 1_000_000).toFixed(2)}M followers</span>
              ) : null}
              {artist?.albumCount ? <span>{artist.albumCount} releases</span> : null}
              <span>{topTracks.length} top tracks</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onPlayAll(topTracks.length > 0 ? topTracks : latestReleases, false)}
              disabled={topTracks.length === 0 && latestReleases.length === 0}
              className="h-10 px-5 rounded-xl bg-[var(--kova-signal)] text-[#050505] font-mono text-xs font-semibold uppercase tracking-[0.08em] inline-flex items-center gap-2 hover:brightness-110 active:scale-95 transition cursor-pointer disabled:opacity-40"
            >
              {isPlayingArtist ? (
                <>
                  <Pause className="w-4 h-4 fill-current" />
                  Playing
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  Play Top Songs
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onPlayAll(topTracks.length > 0 ? topTracks : latestReleases, true)}
              disabled={topTracks.length === 0 && latestReleases.length === 0}
              className="h-10 px-4 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-bg)] hover:border-[var(--kova-signal)] font-mono text-xs uppercase text-[var(--kova-text)] inline-flex items-center gap-2 transition cursor-pointer disabled:opacity-40"
            >
              <Shuffle className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
              Shuffle
            </button>

            {artist?.externalUrl && (
              <a
                href={artist.externalUrl}
                target="_blank"
                rel="noreferrer"
                className="h-10 px-3.5 rounded-xl border border-[var(--kova-line)] hover:border-[var(--kova-signal)] font-mono text-[11px] uppercase text-[var(--kova-muted)] hover:text-[var(--kova-text)] inline-flex items-center gap-1.5 transition"
              >
                Artist Source
                <ExternalLink className="w-3 h-3 text-[var(--kova-signal)]" />
              </a>
            )}
          </div>
        </div>
      </ScrollReveal>

      {loading && !data ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 font-mono text-xs text-[var(--kova-muted)]">
          <Loader2 className="w-6 h-6 text-[var(--kova-signal)] animate-spin" />
          <span>Syncing {artistName} releases, trending tracks, and discography...</span>
        </div>
      ) : (
        <>
          {/* Section 1: Latest Releases (Newest-First Real Singles & Albums) */}
          {latestReleases.length > 0 && (
            <ScrollReveal as="section" y={16} className="space-y-3.5" data-testid="artist-latest-releases">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[var(--kova-signal)]" />
                  <h2 className="text-lg font-semibold text-[var(--kova-text)]">Latest Releases</h2>
                </div>
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--kova-muted)]">
                  Synced Newest First
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3.5">
                {latestReleases.slice(0, 10).map((track, idx) => {
                  const active = track.id === currentTrackId;
                  const saved = playlistTrackIdSet.has(track.id);
                  return (
                    <RevealItem key={track.id} index={idx} immediate={idx < 5}>
                    <div
                      className={`group h-full rounded-2xl border p-3 transition flex flex-col justify-between gap-2.5 ${
                        active
                          ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)]/[0.07]'
                          : 'border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)]/70'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onPlayTrack(track, latestReleases, `${artist?.name || artistName} · Latest`)}
                        className="text-left space-y-2.5 cursor-pointer"
                      >
                        <div className="relative aspect-square w-full rounded-xl overflow-hidden border border-[var(--kova-line)]/70 bg-[var(--kova-bg)]">
                          <AlbumArt
                            src={track.coverUrl}
                            alt={track.album}
                            sizes="180px"
                            className="group-hover:scale-105 transition-transform duration-300"
                          />
                          <div className="absolute bottom-2 right-2 w-8 h-8 rounded-lg bg-[var(--kova-signal)] text-[#050505] flex items-center justify-center shadow-lg opacity-0 group-hover:opacity-100 transition">
                            {active && isPlaying ? (
                              <Pause className="w-3.5 h-3.5 fill-current" />
                            ) : (
                              <Play className="w-3.5 h-3.5 fill-current translate-x-[1px]" />
                            )}
                          </div>
                        </div>
                        <div className="min-w-0">
                          <div className={`text-[13px] font-semibold truncate ${active ? 'text-[var(--kova-signal)]' : 'text-[var(--kova-text)]'}`}>
                            {track.title}
                          </div>
                          <div className="text-xs text-[var(--kova-muted)] truncate mt-0.5">{track.album}</div>
                          <div className="font-mono text-[10px] text-[var(--kova-muted)] mt-0.5 tabular-nums">
                            {track.year}
                          </div>
                        </div>
                      </button>

                      {!saved && (
                        <button
                          type="button"
                          onClick={() => onAddToPlaylist(track)}
                          className="w-full h-7 rounded-lg border border-[var(--kova-line)] bg-[var(--kova-bg)] hover:border-[var(--kova-signal)] font-mono text-[10px] uppercase text-[var(--kova-muted)] hover:text-[var(--kova-text)] inline-flex items-center justify-center gap-1 transition cursor-pointer"
                        >
                          <ListPlus className="w-3 h-3 text-[var(--kova-signal)]" />
                          Playlist
                        </button>
                      )}
                    </div>
                    </RevealItem>
                  );
                })}
              </div>
            </ScrollReveal>
          )}

          {/* Section 2: Top Trending Songs */}
          {topTracks.length > 0 && (
            <ScrollReveal as="section" y={16} className="space-y-3" data-testid="artist-top-trending">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Flame className="w-4 h-4 text-[var(--kova-signal)]" />
                  <h2 className="text-lg font-semibold text-[var(--kova-text)]">Top Trending</h2>
                </div>
                {topTracks.length > 8 && (
                  <button
                    type="button"
                    onClick={() => setShowAllTop((s) => !s)}
                    className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--kova-signal-text)] hover:underline cursor-pointer"
                  >
                    {showAllTop ? 'Show Top 8' : `View All (${topTracks.length})`}
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                {visibleTopTracks.map((track, idx) => {
                  const active = track.id === currentTrackId;
                  const saved = playlistTrackIdSet.has(track.id);
                  return (
                    <RevealItem key={track.id} index={idx % 8} y={8} scale={0.994}>
                    <div
                      className={`rounded-2xl border transition flex items-center justify-between gap-3 px-3.5 py-2.5 ${
                        active
                          ? 'border-[var(--kova-signal)]/50 bg-[var(--kova-signal)]/[0.07]'
                          : 'border-[var(--kova-line)]/70 bg-[var(--kova-surface)] hover:bg-[var(--kova-surface-alt)]/75'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onPlayTrack(track, topTracks, `${artist?.name || artistName} · Top`)}
                        className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <span
                          className={`font-mono text-xs tabular-nums w-6 text-center shrink-0 ${
                            active ? 'text-[var(--kova-signal)] font-semibold' : 'text-[var(--kova-muted)]'
                          }`}
                        >
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="relative w-11 h-11 rounded-xl overflow-hidden border border-[var(--kova-line)]/80 shrink-0 bg-[var(--kova-bg)]">
                          <AlbumArt src={track.coverUrl} alt={track.album} sizes="44px" />
                        </div>
                        <div className="min-w-0">
                          <div className={`text-sm font-medium truncate ${active ? 'text-[var(--kova-signal)]' : 'text-[var(--kova-text)]'}`}>
                            {track.title}
                          </div>
                          <div className="text-xs text-[var(--kova-muted)] truncate mt-0.5">
                            {track.album} · {formatCodecBadge(track, qualityMode)}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="hidden sm:inline font-mono text-xs text-[var(--kova-muted)] tabular-nums">
                          {formatTime(track.durationSec)}
                        </span>
                        {saved ? (
                          <span className="h-8 px-2.5 rounded-xl border border-[var(--kova-line)] font-mono text-[10px] uppercase text-[var(--kova-muted)] inline-flex items-center gap-1">
                            <Check className="w-3 h-3 text-[var(--kova-signal)]" />
                            Saved
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onAddToPlaylist(track)}
                            aria-label={`Add ${track.title} to playlist`}
                            className="h-8 px-3 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-bg)] hover:border-[var(--kova-signal)] font-mono text-[10px] uppercase text-[var(--kova-text)] inline-flex items-center gap-1 transition cursor-pointer"
                          >
                            <ListPlus className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                            <span className="hidden sm:inline">Add</span>
                          </button>
                        )}
                      </div>
                    </div>
                    </RevealItem>
                  );
                })}
              </div>
            </ScrollReveal>
          )}

          {/* Section 3: Discography Albums & Singles (Click to play full live album) */}
          {albums.length > 0 && (
            <ScrollReveal as="section" y={16} className="space-y-3.5" data-testid="artist-discography-albums">
              <div className="flex items-center gap-2">
                <Disc3 className="w-4 h-4 text-[var(--kova-signal)]" />
                <h2 className="text-lg font-semibold text-[var(--kova-text)]">Albums & Singles</h2>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3.5">
                {albums.map((al, idx) => (
                  <RevealItem key={al.id} index={idx}>
                  <button
                    type="button"
                    onClick={() => onPlayAlbum(al)}
                    className="group w-full h-full rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)]/70 hover:bg-[var(--kova-surface-alt)]/75 p-3 text-left transition cursor-pointer space-y-2.5"
                  >
                    <div className="relative aspect-square w-full rounded-xl overflow-hidden border border-[var(--kova-line)]/70 bg-[var(--kova-bg)]">
                      <AlbumArt
                        src={al.coverUrl}
                        alt={al.title}
                        sizes="180px"
                        className="group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute bottom-2 right-2 w-8 h-8 rounded-lg bg-[var(--kova-signal)] text-[#050505] flex items-center justify-center shadow-lg opacity-0 group-hover:opacity-100 transition">
                        <Play className="w-3.5 h-3.5 fill-current translate-x-[1px]" />
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[var(--kova-text)] truncate group-hover:text-[var(--kova-signal)] transition">
                        {al.title}
                      </div>
                      <div className="font-mono text-[10px] text-[var(--kova-muted)] uppercase mt-0.5 truncate tabular-nums">
                        {al.year} · {al.recordType || 'album'}
                      </div>
                    </div>
                  </button>
                  </RevealItem>
                ))}
              </div>
            </ScrollReveal>
          )}

          {/* Section 4: Fans Also Like / Related Artists */}
          {relatedArtists.length > 0 && (
            <ScrollReveal as="section" y={16} className="space-y-3.5" data-testid="artist-related">
              <div className="flex items-center gap-2">
                <UserRound className="w-4 h-4 text-[var(--kova-signal)]" />
                <h2 className="text-lg font-semibold text-[var(--kova-text)]">Fans Also Like</h2>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3.5">
                {relatedArtists.map((rel, idx) => (
                  <RevealItem key={rel.id} index={idx}>
                  <button
                    type="button"
                    onClick={() => onOpenArtist(rel)}
                    className="group w-full h-full rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)]/70 hover:bg-[var(--kova-surface-alt)]/80 p-3 text-center transition cursor-pointer space-y-2.5"
                  >
                    <div className="relative w-24 h-24 mx-auto rounded-full overflow-hidden border border-[var(--kova-line)] bg-[var(--kova-bg)]">
                      <AlbumArt
                        src={rel.imageUrl}
                        alt={rel.name}
                        sizes="96px"
                        className="group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-[var(--kova-text)] truncate group-hover:text-[var(--kova-signal)] transition">
                        {rel.name}
                      </div>
                      {rel.monthlyLabel && (
                        <div className="font-mono text-[10px] text-[var(--kova-muted)] truncate mt-0.5">
                          {rel.monthlyLabel}
                        </div>
                      )}
                    </div>
                  </button>
                  </RevealItem>
                ))}
              </div>
            </ScrollReveal>
          )}
        </>
      )}
    </div>
  );
}
