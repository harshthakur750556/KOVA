'use client';

import React, { useMemo, useState } from 'react';
import {
  Play,
  Pause,
  Shuffle,
  Download,
  CheckCircle2,
  RefreshCw,
  Search,
  Clock,
  ExternalLink,
  Loader2,
  ArrowLeft,
  X,
  Share2,
  HardDrive,
} from 'lucide-react';
import type { Playlist, QualityMode, Track } from '@/lib/types';
import { formatTime, formatTotalDuration } from '@/lib/audio-utils';
import {
  filterAndSortPlaylistTracks,
  formatShortDate,
  type PlaylistFilterOption,
  type PlaylistSortOption,
} from '@/lib/playlist-filters';
import { AlbumArt } from './AlbumArt';
import { ArtistLinks } from './ArtistLinks';
import { RevealItem, ScrollReveal } from './ScrollReveal';
import { SortRadioDropdown } from './SortRadioDropdown';

interface PlaylistDetailViewProps {
  playlist: Playlist;
  tracks: Track[];
  currentTrackId: string | null;
  isPlaying: boolean;
  smartShuffle: boolean;
  qualityMode: QualityMode;
  syncingLive: boolean;
  syncMessage: string | null;
  batchDownload: { active: boolean; done: number; total: number; succeeded?: number; failed?: number } | null;
  onBackToPlaylists: () => void;
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onPlayAll: (tracks: Track[]) => void;
  onToggleSmartShuffle: () => void;
  onDownloadAllOffline: (tracks: Track[]) => void;
  failedOfflineTracks?: Track[];
  onRetryFailedOffline?: (tracks: Track[]) => void;
  onTogglePlaylistCache?: (playlist: Playlist, enabled: boolean) => void;
  purgingCache?: boolean;
  onSyncWithSpotify: () => void;
  onSharePlaylist: (playlist: Playlist, tracks: Track[]) => void;
  onOpenArtist?: (artistName: string) => void;
}

const FILTER_TABS: Array<{ id: PlaylistFilterOption; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'liked', label: 'Liked' },
  { id: 'offline', label: 'Offline' },
];

export function PlaylistDetailView({
  playlist,
  tracks,
  currentTrackId,
  isPlaying,
  smartShuffle,
  syncingLive,
  syncMessage,
  batchDownload,
  onBackToPlaylists,
  onPlayTrack,
  onPlayAll,
  onToggleSmartShuffle,
  onDownloadAllOffline,
  failedOfflineTracks = [],
  onRetryFailedOffline,
  onTogglePlaylistCache,
  purgingCache = false,
  onSyncWithSpotify,
  onSharePlaylist,
  onOpenArtist,
}: PlaylistDetailViewProps) {
  const [playlistSearch, setPlaylistSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<PlaylistFilterOption>('all');
  const [sortBy, setSortBy] = useState<PlaylistSortOption>('date_desc');

  const totalSec = useMemo(() => tracks.reduce((sum, t) => sum + t.durationSec, 0), [tracks]);
  const offlineCount = useMemo(() => tracks.filter((t) => t.offlineCached).length, [tracks]);
  const allOffline = tracks.length > 0 && offlineCount === tracks.length;
  const coverUrl = playlist.coverUrl || tracks[0]?.coverUrl || '/covers/solstice-drift.jpg';
  const isPlaylistPlaying = isPlaying && tracks.some((t) => t.id === currentTrackId);

  const visibleTracks = useMemo(
    () =>
      filterAndSortPlaylistTracks(tracks, {
        query: playlistSearch,
        filter: activeFilter,
        sort: sortBy,
      }),
    [tracks, playlistSearch, activeFilter, sortBy],
  );

  const hasActiveCriteria = Boolean(playlistSearch.trim()) || activeFilter !== 'all' || sortBy !== 'date_desc';

  return (
    <div className="space-y-5 sm:space-y-6 max-w-6xl" data-testid="playlist-detail-view">
      {/* Back to Playlists Hub */}
      <ScrollReveal immediate y={8}>
        <button
          type="button"
          data-testid="back-to-playlists-btn"
          onClick={onBackToPlaylists}
          className="inline-flex items-center gap-2 text-xs font-medium text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition cursor-pointer py-1"
        >
          <ArrowLeft className="w-4 h-4 text-[var(--kova-signal)]" />
          <span>All Playlists</span>
        </button>
      </ScrollReveal>

      {/* Playlist Cover Hero Banner */}
      <ScrollReveal as="section" immediate delay={0.04} y={14} className="relative rounded-3xl overflow-hidden border border-[var(--kova-line)] bg-[var(--kova-surface)]">
        <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-20 dark:opacity-30">
          <div className="relative w-full h-full scale-125 blur-3xl">
            <AlbumArt src={coverUrl} alt="" sizes="100vw" className="object-cover" />
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-[var(--kova-surface)] via-[var(--kova-surface)]/80 to-transparent" />
        </div>

        <div className="relative z-10 p-5 sm:p-7 flex flex-col md:flex-row items-center md:items-end text-center md:text-left gap-5 sm:gap-6">
          <div className="relative w-40 h-40 sm:w-48 sm:h-48 shrink-0 rounded-2xl overflow-hidden border border-[var(--kova-line)] shadow-xl bg-[var(--kova-surface-alt)]">
            <AlbumArt src={coverUrl} alt={`${playlist.name} playlist cover`} sizes="192px" priority />
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--kova-signal-text)]">
              <span>{playlist.isDefaultSet ? 'Synced Spotify Playlist' : 'Playlist'}</span>
              {playlist.autoSync && (
                <>
                  <span className="text-[var(--kova-muted)]">·</span>
                  <span className="text-[var(--kova-muted)]">Auto-Sync</span>
                </>
              )}
            </div>

            <h1 className="font-editorial text-4xl sm:text-5xl font-normal tracking-[-0.025em] text-[var(--kova-text)] leading-[1.02] truncate">
              {playlist.name}
            </h1>

            <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-2.5 gap-y-1 pt-1 font-mono text-xs text-[var(--kova-muted)] tabular-nums">
              <span className="text-[var(--kova-text)] font-medium">xeno</span>
              <span>·</span>
              <span>{tracks.length} songs</span>
              <span>·</span>
              <span>{formatTotalDuration(totalSec)}</span>
              <span>·</span>
              <span className="text-[var(--kova-signal-text)]">
                {offlineCount}/{tracks.length} Offline
              </span>
            </div>
          </div>
        </div>

        {/* Playlist-Level Action Bar */}
        <div className="relative z-10 px-4 sm:px-7 py-3.5 border-t border-[var(--kova-line)] bg-[var(--kova-surface)]/95 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <button
              type="button"
              data-testid="playlist-play-all"
              onClick={() => onPlayAll(visibleTracks.length > 0 ? visibleTracks : tracks)}
              disabled={tracks.length === 0}
              className="w-11 h-11 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] hover:brightness-110 active:scale-95 transition flex items-center justify-center shadow-lg shrink-0 cursor-pointer disabled:opacity-40"
              aria-label={`Play ${playlist.name}`}
            >
              {isPlaylistPlaying ? (
                <Pause className="w-5 h-5 fill-current" />
              ) : (
                <Play className="w-5 h-5 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onToggleSmartShuffle}
              aria-label={smartShuffle ? 'Disable shuffle' : 'Enable shuffle'}
              title={smartShuffle ? 'Shuffle On' : 'Shuffle'}
              className={`w-10 h-10 rounded-xl border inline-flex items-center justify-center transition shrink-0 cursor-pointer ${
                smartShuffle
                  ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)]/12 text-[var(--kova-signal-text)]'
                  : 'border-[var(--kova-line)] bg-[var(--kova-surface-alt)] text-[var(--kova-text)] hover:border-[var(--kova-signal)]'
              }`}
            >
              <Shuffle className="w-4 h-4" />
            </button>

            <button
              type="button"
              data-testid="share-playlist-btn"
              onClick={() => onSharePlaylist(playlist, tracks)}
              aria-label="Share playlist link"
              title="Share Link"
              className="w-10 h-10 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)] text-[var(--kova-text)] inline-flex items-center justify-center transition shrink-0 cursor-pointer"
            >
              <Share2 className="w-4 h-4 text-[var(--kova-signal)]" />
            </button>

            {/* Merged Offline Cache + Download All icon button */}
            <button
              type="button"
              data-testid="playlist-cache-download-btn"
              aria-label={
                batchDownload?.active
                  ? `Caching tracks offline (${batchDownload.succeeded ?? batchDownload.done} of ${batchDownload.total})`
                  : purgingCache
                    ? 'Clearing playlist offline cache'
                    : playlist.cacheEnabled && allOffline
                      ? 'Offline cache enabled — click to turn off and clear cached files'
                      : playlist.cacheEnabled && !allOffline
                        ? 'Download remaining songs to offline cache'
                        : 'Enable offline cache and download playlist'
              }
              title={
                batchDownload?.active
                  ? `Caching ${batchDownload.succeeded ?? batchDownload.done}/${batchDownload.total}...`
                  : purgingCache
                    ? 'Clearing offline cache...'
                    : playlist.cacheEnabled && allOffline
                      ? 'All songs cached offline (click to clear)'
                      : playlist.cacheEnabled && !allOffline
                        ? `Offline cache on (${offlineCount}/${tracks.length}) — click to download remaining`
                        : 'Download & cache playlist offline'
              }
              disabled={Boolean(batchDownload?.active) || purgingCache || tracks.length === 0}
              onClick={() => {
                if (onTogglePlaylistCache) {
                  if (!playlist.cacheEnabled) {
                    onTogglePlaylistCache(playlist, true);
                  } else if (allOffline) {
                    onTogglePlaylistCache(playlist, false);
                  } else {
                    onDownloadAllOffline(tracks);
                  }
                } else {
                  onDownloadAllOffline(tracks);
                }
              }}
              className={`relative w-10 h-10 rounded-xl border inline-flex items-center justify-center transition shrink-0 cursor-pointer disabled:opacity-60 ${
                allOffline || playlist.cacheEnabled
                  ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)]/12 text-[var(--kova-signal-text)]'
                  : 'border-[var(--kova-line)] bg-[var(--kova-surface-alt)] text-[var(--kova-text)] hover:border-[var(--kova-signal)]'
              }`}
            >
              {batchDownload?.active || purgingCache ? (
                <Loader2 className="w-4 h-4 animate-spin text-[var(--kova-signal)]" />
              ) : allOffline && playlist.cacheEnabled ? (
                <CheckCircle2 className="w-4 h-4 text-[var(--kova-signal)]" />
              ) : playlist.cacheEnabled ? (
                <HardDrive className="w-4 h-4 text-[var(--kova-signal)]" />
              ) : (
                <Download className="w-4 h-4 text-[var(--kova-signal)]" />
              )}
              {batchDownload?.active ? (
                <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-4 px-1 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] font-mono text-[9px] font-bold flex items-center justify-center tabular-nums shadow">
                  {batchDownload.succeeded ?? batchDownload.done}/{batchDownload.total}
                </span>
              ) : null}
            </button>

            {playlist.isDefaultSet && (
              <button
                type="button"
                data-testid="sync-spotify-now-btn"
                onClick={onSyncWithSpotify}
                disabled={syncingLive}
                aria-label={syncingLive ? 'Syncing playlist' : 'Sync playlist now'}
                title={syncingLive ? 'Syncing...' : 'Sync Now'}
                className="w-10 h-10 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)] text-[var(--kova-text)] inline-flex items-center justify-center transition shrink-0 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 text-[var(--kova-signal)] ${syncingLive ? 'animate-spin' : ''}`} />
              </button>
            )}

            {playlist.externalUrl && (
              <a
                href={playlist.externalUrl}
                target="_blank"
                rel="noreferrer"
                aria-label="Open on Spotify"
                title="Open on Spotify"
                className="w-10 h-10 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:border-[var(--kova-signal)] inline-flex items-center justify-center transition shrink-0"
              >
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
          </div>
        </div>

        {/* Batch Download Progress Bar, Failed Tracks Retry, or Sync Message */}
        {(batchDownload?.active || syncMessage || failedOfflineTracks.length > 0) && (
          <div className="relative z-10 px-5 sm:px-7 py-2.5 border-t border-[var(--kova-line)] bg-[var(--kova-bg)]/80 space-y-2">
            {batchDownload?.active && (
              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-[var(--kova-signal-text)] tabular-nums">
                  <span>CACHING TRACKS OFFLINE</span>
                  <span>
                    {batchDownload.succeeded ?? batchDownload.done} saved
                    {(batchDownload.failed ?? 0) > 0 ? ` · ${batchDownload.failed} unavailable` : ''}
                    {' '}({batchDownload.done} / {batchDownload.total})
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--kova-line)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--kova-signal)] transition-all duration-200"
                    style={{ width: `${Math.round((batchDownload.done / Math.max(1, batchDownload.total)) * 100)}%` }}
                  />
                </div>
              </div>
            )}
            {!batchDownload?.active && failedOfflineTracks.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-[10px] text-amber-300 uppercase tracking-wider">
                    {failedOfflineTracks.length} {failedOfflineTracks.length === 1 ? 'track' : 'tracks'} failed to download
                  </div>
                  <div className="text-[11px] text-[var(--kova-muted)] truncate">
                    {failedOfflineTracks.slice(0, 4).map((t) => t.title).join(', ')}
                    {failedOfflineTracks.length > 4 ? ` +${failedOfflineTracks.length - 4} more` : ''}
                  </div>
                </div>
                {onRetryFailedOffline && (
                  <button
                    type="button"
                    data-testid="retry-failed-downloads-btn"
                    onClick={() => onRetryFailedOffline(failedOfflineTracks)}
                    className="h-8 px-3 rounded-lg bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold hover:brightness-105 transition shrink-0 cursor-pointer"
                  >
                    Retry Failed ({failedOfflineTracks.length})
                  </button>
                )}
              </div>
            )}
            {syncMessage && !batchDownload?.active && (
              <div className="font-mono text-[11px] text-[var(--kova-signal-text)]">{syncMessage}</div>
            )}
          </div>
        )}
      </ScrollReveal>

      {/* Redesigned In-Playlist Search, Filter & Sort Studio Bar (strictly searches ONLY within this playlist) */}
      <ScrollReveal as="section" immediate delay={0.07} y={12} className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-3.5 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          {/* Scoped Playlist Search Input */}
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[var(--kova-signal)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              data-testid="playlist-search-input"
              value={playlistSearch}
              onChange={(e) => setPlaylistSearch(e.target.value)}
              placeholder={`Search only inside "${playlist.name}"...`}
              aria-label={`Search songs inside ${playlist.name}`}
              className="w-full h-11 pl-10 pr-10 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[var(--kova-signal)] outline-none text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] transition"
            />
            {playlistSearch && (
              <button
                type="button"
                onClick={() => setPlaylistSearch('')}
                aria-label="Clear playlist search"
                className="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Filter & Sort Controls */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)]"
              role="group"
              aria-label="Filter playlist tracks"
            >
              {FILTER_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`playlist-filter-${tab.id}`}
                  onClick={() => setActiveFilter(tab.id)}
                  className={`h-8 px-3 rounded-lg font-mono text-[11px] transition cursor-pointer whitespace-nowrap ${
                    activeFilter === tab.id
                      ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)] font-semibold'
                      : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <SortRadioDropdown
              value={sortBy}
              onChange={setSortBy}
              testId="playlist-sort-select"
              ariaLabel="Sort playlist songs"
            />
          </div>
        </div>

        {hasActiveCriteria && (
          <div className="flex items-center justify-between pt-2 border-t border-[var(--kova-line)]/70 font-mono text-[11px] text-[var(--kova-muted)]">
            <span className="tabular-nums">
              Showing {visibleTracks.length} of {tracks.length} songs in {playlist.name}
            </span>
            <button
              type="button"
              onClick={() => {
                setPlaylistSearch('');
                setActiveFilter('all');
                setSortBy('date_desc');
              }}
              className="text-[var(--kova-signal-text)] hover:underline cursor-pointer"
            >
              Reset Filter
            </button>
          </div>
        )}
      </ScrollReveal>

      {/* Clean Studio List View (NO cluttered inline like/download/delete/video buttons) */}
      <section className="space-y-2">
        <div className="hidden md:grid grid-cols-[44px_minmax(0,2.4fr)_minmax(0,1.4fr)_110px_68px] gap-4 px-4 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
          <span className="text-center">#</span>
          <span>Title</span>
          <span>Album</span>
          <span>Added</span>
          <span className="flex justify-end items-center">
            <Clock className="w-3.5 h-3.5" />
          </span>
        </div>

        {visibleTracks.length === 0 ? (
          <div className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-10 text-center space-y-2">
            <div className="text-sm font-medium text-[var(--kova-text)]">
              {tracks.length === 0 ? 'This playlist has no songs yet.' : 'No songs in this playlist match your search.'}
            </div>
            {hasActiveCriteria && (
              <button
                type="button"
                onClick={() => {
                  setPlaylistSearch('');
                  setActiveFilter('all');
                  setSortBy('date_desc');
                }}
                className="font-mono text-xs text-[var(--kova-signal-text)] hover:underline cursor-pointer"
              >
                Show all {tracks.length} songs
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-1.5" data-testid="playlist-track-list">
            {visibleTracks.map((track, idx) => {
              const active = track.id === currentTrackId;
              return (
                <RevealItem
                  key={track.id}
                  index={idx % 8}
                  immediate={idx < 8}
                  y={8}
                  scale={0.994}
                >
                  <div
                    role="button"
                    tabIndex={0}
                    data-testid={`playlist-track-row-${idx}`}
                    onClick={() => onPlayTrack(track, visibleTracks)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onPlayTrack(track, visibleTracks);
                      }
                    }}
                    className={`kova-cv-auto group w-full text-left rounded-2xl border transition-all grid grid-cols-[32px_minmax(0,1fr)_54px] md:grid-cols-[44px_minmax(0,2.4fr)_minmax(0,1.4fr)_110px_68px] gap-3 md:gap-4 items-center px-3 md:px-4 py-2.5 cursor-pointer ${
                      active
                        ? 'border-[var(--kova-signal)]/50 bg-[var(--kova-signal)]/[0.07]'
                        : 'border-transparent hover:border-[var(--kova-line)] bg-[var(--kova-surface)]/80 hover:bg-[var(--kova-surface-alt)]/75'
                    }`}
                  >
                    <div className="flex items-center justify-center">
                      {active && isPlaying ? (
                        <div className="flex items-end gap-[2px] h-3.5" aria-hidden="true">
                          <span className="w-[3px] h-2.5 bg-[var(--kova-signal)] rounded-full animate-pulse" />
                          <span className="w-[3px] h-3.5 bg-[var(--kova-signal)] rounded-full animate-pulse" />
                          <span className="w-[3px] h-2 bg-[var(--kova-signal)] rounded-full animate-pulse" />
                        </div>
                      ) : (
                        <>
                          <span
                            className={`font-mono text-xs tabular-nums group-hover:hidden ${
                              active ? 'text-[var(--kova-signal)] font-semibold' : 'text-[var(--kova-muted)]'
                            }`}
                          >
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <Play className="w-3.5 h-3.5 hidden group-hover:block fill-current text-[var(--kova-signal)]" />
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="relative w-12 h-12 rounded-xl overflow-hidden border border-[var(--kova-line)]/80 shrink-0 bg-[var(--kova-surface-alt)]">
                        <AlbumArt src={track.coverUrl} alt={track.album} sizes="48px" />
                      </div>
                      <div className="min-w-0">
                        <div
                          className={`text-sm font-medium truncate leading-snug ${
                            active ? 'text-[var(--kova-signal)]' : 'text-[var(--kova-text)]'
                          }`}
                        >
                          {track.title}
                        </div>
                        <div className="text-xs text-[var(--kova-muted)] truncate mt-0.5 leading-snug">
                          <ArtistLinks artist={track.artist} onOpenArtist={onOpenArtist} />
                        </div>
                      </div>
                    </div>

                    <div className="hidden md:block text-xs text-[var(--kova-muted)] truncate">
                      {track.album}
                    </div>

                    <div className="hidden md:block font-mono text-[11px] text-[var(--kova-muted)] tabular-nums truncate">
                      {formatShortDate(track.addedAt)}
                    </div>

                    <div className="text-right font-mono text-xs text-[var(--kova-muted)] tabular-nums">
                      {formatTime(track.durationSec)}
                    </div>
                  </div>
                </RevealItem>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
