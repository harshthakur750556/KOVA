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
  ArrowUpDown,
  X,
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

interface PlaylistDetailViewProps {
  playlist: Playlist;
  tracks: Track[];
  currentTrackId: string | null;
  isPlaying: boolean;
  smartShuffle: boolean;
  qualityMode: QualityMode;
  syncingLive: boolean;
  syncMessage: string | null;
  batchDownload: { active: boolean; done: number; total: number } | null;
  onBackToPlaylists: () => void;
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onPlayAll: (tracks: Track[]) => void;
  onToggleSmartShuffle: () => void;
  onDownloadAllOffline: (tracks: Track[]) => void;
  onSyncWithSpotify: () => void;
}

const FILTER_TABS: Array<{ id: PlaylistFilterOption; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'liked', label: 'Liked' },
  { id: 'offline', label: 'Offline' },
  { id: 'hires', label: 'Hi-Res' },
];

const SORT_OPTIONS: Array<{ value: PlaylistSortOption; label: string }> = [
  { value: 'default', label: 'Playlist Order' },
  { value: 'title_asc', label: 'Name (A–Z)' },
  { value: 'title_desc', label: 'Name (Z–A)' },
  { value: 'artist_asc', label: 'Artist (A–Z)' },
  { value: 'date_desc', label: 'Date Added (Newest)' },
  { value: 'date_asc', label: 'Date Added (Oldest)' },
  { value: 'duration_asc', label: 'Duration (Shortest)' },
  { value: 'duration_desc', label: 'Duration (Longest)' },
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
  onSyncWithSpotify,
}: PlaylistDetailViewProps) {
  const [playlistSearch, setPlaylistSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<PlaylistFilterOption>('all');
  const [sortBy, setSortBy] = useState<PlaylistSortOption>('default');

  const totalSec = useMemo(() => tracks.reduce((s, t) => s + t.durationSec, 0), [tracks]);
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

  const hasActiveCriteria = Boolean(playlistSearch.trim()) || activeFilter !== 'all' || sortBy !== 'default';

  return (
    <div className="space-y-5 sm:space-y-6" data-testid="playlist-detail-view">
      {/* Back to Playlists Hub */}
      <div>
        <button
          type="button"
          data-testid="back-to-playlists-btn"
          onClick={onBackToPlaylists}
          className="inline-flex items-center gap-2 text-xs font-medium text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition cursor-pointer py-1"
        >
          <ArrowLeft className="w-4 h-4 text-[#ff5a1f]" />
          <span>All Playlists</span>
        </button>
      </div>

      {/* Playlist Cover Hero Banner */}
      <section className="relative rounded-2xl overflow-hidden border border-[var(--kova-line)] bg-[var(--kova-surface)]">
        <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-25 dark:opacity-35">
          <div className="relative w-full h-full scale-125 blur-3xl">
            <AlbumArt src={coverUrl} alt="" sizes="100vw" className="object-cover" />
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-[var(--kova-surface)] via-[var(--kova-surface)]/75 to-transparent" />
        </div>

        <div className="relative z-10 p-5 sm:p-7 flex flex-col md:flex-row items-center md:items-end text-center md:text-left gap-5 sm:gap-6">
          <div className="relative w-40 h-40 sm:w-48 sm:h-48 shrink-0 rounded-2xl overflow-hidden border border-white/15 shadow-2xl bg-[var(--kova-surface-alt)]">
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

            <h1 className="font-shoulders text-4xl sm:text-6xl uppercase tracking-tight text-[var(--kova-text)] leading-[0.95] truncate">
              {playlist.name}
            </h1>

            <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-2.5 gap-y-1 pt-1 font-mono text-xs text-[var(--kova-muted)] tabular-nums">
              <span className="text-[var(--kova-text)] font-medium">Harsh Thakur</span>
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
        <div className="relative z-10 px-4 sm:px-7 py-3.5 border-t border-[var(--kova-line)] bg-[var(--kova-surface)]/90 backdrop-blur-md flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            <button
              type="button"
              data-testid="playlist-play-all"
              onClick={() => onPlayAll(visibleTracks.length > 0 ? visibleTracks : tracks)}
              disabled={tracks.length === 0}
              className="w-11 h-11 rounded-full bg-[#ff5a1f] text-[#050505] hover:brightness-110 active:scale-95 transition flex items-center justify-center shadow-lg shrink-0 cursor-pointer disabled:opacity-40"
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
              className={`h-10 px-3.5 rounded-xl border font-mono text-[11px] uppercase tracking-[0.08em] inline-flex items-center gap-1.5 transition shrink-0 cursor-pointer whitespace-nowrap ${
                smartShuffle
                  ? 'border-[#ff5a1f] bg-[#ff5a1f]/12 text-[var(--kova-signal-text)]'
                  : 'border-[var(--kova-line)] bg-[var(--kova-surface-alt)] text-[var(--kova-text)] hover:border-[#ff5a1f]'
              }`}
            >
              <Shuffle className="w-3.5 h-3.5" />
              Shuffle
            </button>

            <button
              type="button"
              data-testid="download-all-offline-btn"
              onClick={() => onDownloadAllOffline(tracks)}
              disabled={Boolean(batchDownload?.active) || tracks.length === 0}
              className={`h-10 px-3.5 rounded-xl border font-mono text-[11px] uppercase tracking-[0.08em] inline-flex items-center gap-1.5 transition shrink-0 cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                allOffline
                  ? 'border-[#ff5a1f] bg-[#ff5a1f]/12 text-[var(--kova-signal-text)]'
                  : 'border-[var(--kova-line)] bg-[var(--kova-surface-alt)] text-[var(--kova-text)] hover:border-[#ff5a1f]'
              }`}
            >
              {batchDownload?.active ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#ff5a1f]" />
                  <span>
                    {batchDownload.done}/{batchDownload.total}
                  </span>
                </>
              ) : allOffline ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#ff5a1f]" />
                  <span>All Offline</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5 text-[#ff5a1f]" />
                  <span>Download All</span>
                </>
              )}
            </button>

            {playlist.isDefaultSet && (
              <button
                type="button"
                data-testid="sync-spotify-now-btn"
                onClick={onSyncWithSpotify}
                disabled={syncingLive}
                className="h-10 px-3.5 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[#ff5a1f] font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--kova-text)] inline-flex items-center gap-1.5 transition shrink-0 cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#ff5a1f] ${syncingLive ? 'animate-spin' : ''}`} />
                {syncingLive ? 'Syncing...' : 'Sync Now'}
              </button>
            )}

            {playlist.externalUrl && (
              <a
                href={playlist.externalUrl}
                target="_blank"
                rel="noreferrer"
                className="hidden md:inline-flex h-10 px-3 rounded-xl border border-[var(--kova-line)] text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:border-[#ff5a1f] font-mono text-[11px] items-center gap-1.5 transition shrink-0 whitespace-nowrap"
              >
                Spotify
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>

        {/* Batch Download Progress Bar or Sync Message */}
        {(batchDownload?.active || syncMessage) && (
          <div className="relative z-10 px-5 sm:px-7 py-2.5 border-t border-[var(--kova-line)] bg-[var(--kova-bg)]/80 space-y-1.5">
            {batchDownload?.active && (
              <div className="space-y-1">
                <div className="flex items-center justify-between font-mono text-[10px] text-[var(--kova-signal-text)] tabular-nums">
                  <span>CACHING TRACKS TO OFFLINE VAULT</span>
                  <span>
                    {batchDownload.done} / {batchDownload.total}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--kova-surface-alt)] overflow-hidden">
                  <div
                    className="h-full bg-[#ff5a1f] transition-[width] duration-200"
                    style={{ width: `${Math.round((batchDownload.done / Math.max(1, batchDownload.total)) * 100)}%` }}
                  />
                </div>
              </div>
            )}
            {syncMessage && (
              <div data-testid="live-sync-status" className="font-mono text-[11px] text-[var(--kova-signal-text)]">
                {syncMessage}
              </div>
            )}
          </div>
        )}
      </section>

      {/* In-Playlist Search + Filter + Sort Toolbar */}
      <section
        aria-label="Search, filter, and sort playlist"
        className="flex flex-col lg:flex-row lg:items-center justify-between gap-3"
      >
        {/* Strictly In-Playlist Search Bar */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[var(--kova-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            data-testid="playlist-search-input"
            value={playlistSearch}
            onChange={(e) => setPlaylistSearch(e.target.value)}
            placeholder={`Search songs in ${playlist.name}...`}
            aria-label={`Search songs in ${playlist.name}`}
            className="w-full h-10 pl-10 pr-9 rounded-xl bg-[var(--kova-surface)] border border-[var(--kova-line)] focus:border-[#ff5a1f] outline-none text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] transition"
          />
          {playlistSearch && (
            <button
              type="button"
              onClick={() => setPlaylistSearch('')}
              aria-label="Clear playlist search"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Filter Segmented Control + Sort Dropdown */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Filter playlist tracks"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--kova-surface)] border border-[var(--kova-line)]"
          >
            {FILTER_TABS.map((tab) => {
              const active = activeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`playlist-filter-${tab.id}`}
                  onClick={() => setActiveFilter(tab.id)}
                  className={`h-8 px-3 rounded-lg text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#ff5a1f] text-[#050505] font-semibold'
                      : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative inline-flex items-center">
            <ArrowUpDown className="w-3.5 h-3.5 text-[var(--kova-muted)] absolute left-3 pointer-events-none" />
            <select
              data-testid="playlist-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as PlaylistSortOption)}
              aria-label="Sort playlist songs"
              className="h-10 pl-8 pr-8 rounded-xl bg-[var(--kova-surface)] border border-[var(--kova-line)] focus:border-[#ff5a1f] outline-none text-xs font-medium text-[var(--kova-text)] cursor-pointer appearance-none"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Active filter summary line */}
      {hasActiveCriteria && (
        <div className="flex items-center justify-between text-xs text-[var(--kova-muted)] px-1">
          <span className="font-mono tabular-nums">
            Showing {visibleTracks.length} of {tracks.length} songs in {playlist.name}
          </span>
          <button
            type="button"
            onClick={() => {
              setPlaylistSearch('');
              setActiveFilter('all');
              setSortBy('default');
            }}
            className="text-[var(--kova-signal-text)] hover:underline font-medium cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      )}

      {/* Clean, Minimalist Studio List Rows (NO inline like/download/delete/video clutter) */}
      <section className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] overflow-hidden">
        {/* Column Header */}
        <div className="grid grid-cols-[28px_1fr_48px] md:grid-cols-[36px_1.6fr_1fr_110px_56px] items-center gap-3 sm:gap-4 px-4 sm:px-5 py-3 border-b border-[var(--kova-line)] font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
          <span className="text-center">#</span>
          <span>Song</span>
          <span className="hidden md:block">Album</span>
          <span className="hidden md:block">Date Added</span>
          <span className="flex justify-end">
            <Clock className="w-3.5 h-3.5" />
          </span>
        </div>

        {visibleTracks.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-2.5">
            <div className="text-sm font-medium text-[var(--kova-text)]">
              No matching songs in {playlist.name}
            </div>
            <p className="text-xs text-[var(--kova-muted)]">
              Try a different keyword or reset the active filter.
            </p>
            {hasActiveCriteria && (
              <button
                type="button"
                onClick={() => {
                  setPlaylistSearch('');
                  setActiveFilter('all');
                  setSortBy('default');
                }}
                className="mt-1 h-9 px-4 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[#ff5a1f] text-xs font-medium text-[var(--kova-text)] cursor-pointer"
              >
                Show All {tracks.length} Songs
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[var(--kova-line)]/55" data-testid="playlist-track-list">
            {visibleTracks.map((track, idx) => {
              const active = track.id === currentTrackId;
              return (
                <button
                  key={track.id}
                  type="button"
                  data-testid={`playlist-row-${idx}`}
                  onClick={() => onPlayTrack(track, visibleTracks)}
                  aria-label={`${active && isPlaying ? 'Pause' : 'Play'} ${track.title} by ${track.artist}`}
                  className={`w-full text-left grid grid-cols-[28px_1fr_48px] md:grid-cols-[36px_1.6fr_1fr_110px_56px] items-center gap-3 sm:gap-4 px-4 sm:px-5 py-3 transition-colors group cursor-pointer ${
                    active
                      ? 'bg-[var(--kova-surface-alt)]'
                      : 'hover:bg-[var(--kova-surface-alt)]/60 active:bg-[var(--kova-surface-alt)]'
                  }`}
                >
                  {/* Track Index / Active Indicator */}
                  <div className="flex items-center justify-center font-mono text-xs tabular-nums">
                    {active && isPlaying ? (
                      <span className="inline-flex items-end gap-[2px] h-3.5" aria-hidden="true">
                        <span className="w-[2.5px] bg-[#ff5a1f] rounded-full animate-[bounce_0.75s_infinite]" style={{ height: '65%' }} />
                        <span className="w-[2.5px] bg-[#ff5a1f] rounded-full animate-[bounce_0.55s_infinite_0.15s]" style={{ height: '100%' }} />
                        <span className="w-[2.5px] bg-[#ff5a1f] rounded-full animate-[bounce_0.68s_infinite_0.3s]" style={{ height: '48%' }} />
                      </span>
                    ) : (
                      <>
                        <span className={`group-hover:hidden ${active ? 'text-[#ff5a1f] font-semibold' : 'text-[var(--kova-muted)]'}`}>
                          {idx + 1}
                        </span>
                        <Play className="w-3.5 h-3.5 text-[#ff5a1f] fill-current hidden group-hover:block" />
                      </>
                    )}
                  </div>

                  {/* Cover + Title + Artist */}
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`relative w-11 h-11 sm:w-12 sm:h-12 rounded-xl overflow-hidden shrink-0 bg-[var(--kova-surface-alt)] border transition ${
                        active ? 'border-[#ff5a1f]/70 shadow-md shadow-[#ff5a1f]/15' : 'border-[var(--kova-line)]'
                      }`}
                    >
                      <AlbumArt src={track.coverUrl} alt={track.album} sizes="48px" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div
                        className={`text-sm font-medium truncate leading-snug transition-colors ${
                          active ? 'text-[var(--kova-signal-text)]' : 'text-[var(--kova-text)] group-hover:text-[#ff5a1f]'
                        }`}
                      >
                        {track.title}
                      </div>
                      <div className="text-xs text-[var(--kova-muted)] truncate flex items-center gap-1.5">
                        <span className="truncate">{track.artist}</span>
                        {track.explicit && (
                          <span className="font-mono text-[9px] text-[var(--kova-muted)]/80 shrink-0">· E</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Album (Desktop) */}
                  <div className="hidden md:block text-xs text-[var(--kova-muted)] truncate">
                    {track.album}
                  </div>

                  {/* Date Added (Desktop) */}
                  <div className="hidden md:block font-mono text-[11px] text-[var(--kova-muted)] tabular-nums whitespace-nowrap">
                    {formatShortDate(track.addedAt)}
                  </div>

                  {/* Duration */}
                  <div className="text-right font-mono text-xs tabular-nums text-[var(--kova-muted)]">
                    {formatTime(track.durationSec)}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
