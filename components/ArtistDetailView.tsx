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
import type { ArtistPageData, ArtistProfile, LiveAlbumCard, QualityMode, ThemeMode, Track } from '@/lib/types';
import { formatCodecBadge, formatTime } from '@/lib/audio-utils';
import { useCoverPalette } from '@/lib/use-cover-palette';
import { AlbumArt } from './AlbumArt';
import { MusicCoverBackdrop } from './MusicCoverBackdrop';
import { RevealItem, ScrollReveal } from './ScrollReveal';

interface ArtistDetailViewProps {
  artistName: string;
  coArtists?: string[];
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
  theme?: ThemeMode;
}

export function ArtistDetailView({
  artistName,
  coArtists,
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
  theme = 'light',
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

  const heroImageUrl = artist?.imageUrl || topTracks[0]?.coverUrl || latestReleases[0]?.coverUrl || '';
  const adaptiveBackdrop = useCoverPalette(heroImageUrl, theme, artist?.name || artistName);

  return (
    <div className="space-y-5" data-testid="artist-detail-view">
      {/* YouTube Music-Style Full-Bleed Artist Photo Top Background Melting Seamlessly Into Theme Canvas */}
      <section
        style={adaptiveBackdrop.surfaceCssVars}
        className="relative min-h-[460px] sm:min-h-[540px] lg:min-h-[580px] -mx-4 sm:-mx-6 lg:-mx-8 -mt-5 lg:-mt-6 px-4 sm:px-6 lg:px-8 pt-5 pb-14 sm:pb-16 text-[var(--kova-text)] overflow-hidden flex flex-col justify-between"
      >
        {heroImageUrl ? (
          <MusicCoverBackdrop
            coverUrl={heroImageUrl}
            alt={artist?.name || artistName}
            variant="artist"
            palette={adaptiveBackdrop}
            isPlaying={!loading}
          />
        ) : (
          <div
            aria-hidden="true"
            style={{ background: adaptiveBackdrop.panelBackground }}
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
          >
            {loading ? (
              <Loader2 className="w-8 h-8 text-[var(--kova-signal)] animate-spin opacity-80" />
            ) : (
              <UserRound className="w-12 h-12 text-[var(--kova-muted)] opacity-40" />
            )}
          </div>
        )}

        {/* Minimal Floating Header Controls Over Artist Photo */}
        <div className="relative z-10 max-w-6xl w-full space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={onBack}
              data-testid="artist-back-btn"
              className="h-9 px-3.5 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)] font-mono text-xs uppercase text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
              Back
            </button>

            <div className="flex items-center gap-2">
              {data?.sources && data.sources.length > 0 && (
                <span className="hidden sm:inline px-2.5 py-1 rounded-full bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--kova-muted)]">
                  Synced · {data.sources.join(' · ')}
                </span>
              )}
              <button
                type="button"
                onClick={onRefreshSync}
                disabled={loading}
                className="h-9 px-3.5 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)] font-mono text-[11px] uppercase text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[var(--kova-signal)] ${loading ? 'animate-spin' : ''}`} />
                Sync Artist
              </button>
            </div>
          </div>

          {coArtists && coArtists.length > 1 && (
            <div
              data-testid="co-artist-switcher"
              className="inline-flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] px-3.5 py-2"
            >
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)] mr-1">
                Featured Artists
              </span>
              {coArtists.map((coName) => {
                const isCurrent = coName.toLowerCase() === (artist?.name || artistName).toLowerCase();
                return (
                  <button
                    key={coName}
                    type="button"
                    onClick={() => onOpenArtist({ name: coName } as ArtistProfile)}
                    className={`h-7 px-2.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                      isCurrent
                        ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                        : 'border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] text-[var(--kova-text)] hover:border-[var(--kova-signal)]'
                    }`}
                  >
                    {coName}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <ScrollReveal immediate y={10} className="relative z-10 max-w-6xl w-full space-y-3 pt-36 sm:pt-48 lg:pt-56">
          <div className="flex flex-col sm:flex-row sm:items-end gap-4 max-w-3xl">
            {heroImageUrl && (
              <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] shadow-[0_12px_28px_rgba(0,0,0,0.45)] shrink-0">
                <AlbumArt
                  src={heroImageUrl}
                  alt={artist?.name || artistName}
                  sizes="96px"
                  priority
                  className="object-cover object-top"
                />
              </div>
            )}
            <div className="space-y-1.5 min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--kova-muted)]">
                Verified Live Artist Catalog · {artist?.genre || 'Global Artist'}
              </div>
              <h1 className="font-editorial text-4xl sm:text-5xl font-normal tracking-[-0.025em] text-[var(--kova-text)] leading-[1.02] truncate">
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
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onPlayAll(topTracks.length > 0 ? topTracks : latestReleases, false)}
              disabled={topTracks.length === 0 && latestReleases.length === 0}
              className="h-10 px-5 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] font-mono text-xs font-semibold uppercase tracking-[0.08em] inline-flex items-center gap-2 hover:brightness-110 active:scale-95 transition cursor-pointer disabled:opacity-40 shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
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
              className="h-10 px-4 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)] font-mono text-xs uppercase text-[var(--kova-text)] inline-flex items-center gap-2 transition cursor-pointer disabled:opacity-40"
            >
              <Shuffle className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
              Shuffle
            </button>

            {artist?.externalUrl && (
              <a
                href={artist.externalUrl}
                target="_blank"
                rel="noreferrer"
                className="h-10 px-3.5 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)] font-mono text-[11px] uppercase text-[var(--kova-text)] inline-flex items-center gap-1.5 transition"
              >
                Artist Source
                <ExternalLink className="w-3 h-3 text-[var(--kova-signal)]" />
              </a>
            )}
          </div>
        </ScrollReveal>
      </section>

      <div className="max-w-6xl space-y-8">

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
                          <div className="absolute bottom-2 right-2 w-8 h-8 rounded-lg bg-[var(--kova-signal)] text-[var(--kova-on-signal)] flex items-center justify-center shadow-lg opacity-0 group-hover:opacity-100 transition">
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
                      <div className="absolute bottom-2 right-2 w-8 h-8 rounded-lg bg-[var(--kova-signal)] text-[var(--kova-on-signal)] flex items-center justify-center shadow-lg opacity-0 group-hover:opacity-100 transition">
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

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 2xl:grid-cols-6 gap-3.5">
                {relatedArtists.map((rel, idx) => (
                  <RevealItem key={rel.id} index={idx}>
                  <button
                    type="button"
                    onClick={() => onOpenArtist(rel)}
                    className="group w-full h-full overflow-hidden rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)]/70 hover:bg-[var(--kova-surface-alt)]/80 p-3 text-center transition cursor-pointer space-y-2.5"
                  >
                    <div className="relative w-full max-w-[84px] aspect-square mx-auto rounded-full overflow-hidden border border-[var(--kova-line)] bg-[var(--kova-bg)]">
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
    </div>
  );
}
