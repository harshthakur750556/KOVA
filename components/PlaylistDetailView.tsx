'use client';

import React, { useMemo, useState } from 'react';
import {
  Play,
  Pause,
  Shuffle,
  Download,
  CheckCircle2,
  RefreshCw,
  Film,
  Search,
  Plus,
  Trash2,
  Heart,
  Clock,
  ExternalLink,
  Loader2,
  Sparkles,
} from 'lucide-react';
import type { Playlist, QualityMode, Track } from '@/lib/types';
import { formatCodecBadge, formatTime, formatTotalDuration } from '@/lib/audio-utils';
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
  onPlayTrack: (track: Track) => void;
  onPlayAll: (tracks: Track[]) => void;
  onToggleSmartShuffle: () => void;
  onDownloadAllOffline: (tracks: Track[]) => void;
  onToggleOfflineTrack: (track: Track) => void;
  onToggleLike: (trackId: string) => void;
  onWatchVideo: (track: Track) => void;
  onSyncWithSpotify: () => void;
  onAddTrackToPlaylist: (track: Track, playlistId: string) => void;
  onRemoveTrackFromPlaylist: (trackId: string, playlistId: string) => void;
}

export function PlaylistDetailView({
  playlist,
  tracks,
  currentTrackId,
  isPlaying,
  smartShuffle,
  qualityMode,
  syncingLive,
  syncMessage,
  batchDownload,
  onPlayTrack,
  onPlayAll,
  onToggleSmartShuffle,
  onDownloadAllOffline,
  onToggleOfflineTrack,
  onToggleLike,
  onWatchVideo,
  onSyncWithSpotify,
  onAddTrackToPlaylist,
  onRemoveTrackFromPlaylist,
}: PlaylistDetailViewProps) {
  const [filterText, setFilterText] = useState('');
  const [addSearch, setAddSearch] = useState('');
  const [addResults, setAddResults] = useState<Track[]>([]);
  const [searchingAdd, setSearchingAdd] = useState(false);

  const totalSec = useMemo(() => tracks.reduce((s, t) => s + t.durationSec, 0), [tracks]);
  const offlineCount = useMemo(() => tracks.filter((t) => t.offlineCached).length, [tracks]);
  const allOffline = tracks.length > 0 && offlineCount === tracks.length;
  const coverUrl = playlist.coverUrl || tracks[0]?.coverUrl || '/covers/solstice-drift.jpg';
  const isPlaylistPlaying = isPlaying && tracks.some((t) => t.id === currentTrackId);

  const filteredTracks = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return tracks;
    return tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q),
    );
  }, [tracks, filterText]);

  async function runAddSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = addSearch.trim();
    if (!q) return;
    setSearchingAdd(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&limit=8`);
      const data = (await res.json()) as { tracks?: Track[] };
      setAddResults(data.tracks || []);
    } catch {
      setAddResults([]);
    } finally {
      setSearchingAdd(false);
    }
  }

  return (
    <div className="space-y-5 sm:space-y-6" data-testid="playlist-detail-view">
      {/* Spotify-Style Playlist Cover Hero Banner */}
      <section className="relative rounded-2xl overflow-hidden border border-[var(--kova-line)] bg-[var(--kova-surface)]">
        {/* Ambient artwork backdrop */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-25 dark:opacity-35">
          <div className="relative w-full h-full scale-125 blur-3xl">
            <AlbumArt src={coverUrl} alt="" sizes="100vw" className="object-cover" />
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-[var(--kova-surface)] via-[var(--kova-surface)]/70 to-transparent" />
        </div>

        <div className="relative z-10 p-5 sm:p-8 flex flex-col md:flex-row items-center md:items-end text-center md:text-left gap-5 sm:gap-6">
          {/* Exact Square Cover Artwork */}
          <div className="relative w-44 h-44 sm:w-52 sm:h-52 shrink-0 rounded-2xl overflow-hidden border border-white/15 shadow-2xl bg-[var(--kova-surface-alt)]">
            <AlbumArt src={coverUrl} alt={`${playlist.name} playlist cover`} sizes="208px" priority />
          </div>

          {/* Playlist Metadata */}
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--kova-signal-text)]">
              <span>{playlist.isDefaultSet ? 'DEFAULT SYNCED PLAYLIST' : 'PLAYLIST'}</span>
              {playlist.autoSync && (
                <>
                  <span className="text-[var(--kova-muted)]">·</span>
                  <span className="text-[var(--kova-muted)]">AUTO-SYNC</span>
                </>
              )}
            </div>

            <h1 className="font-shoulders text-4xl sm:text-6xl uppercase tracking-tight text-[var(--kova-text)] leading-[0.95] truncate">
              {playlist.name}
            </h1>

            {playlist.description && (
              <p className="text-xs sm:text-sm text-[var(--kova-muted)] max-w-2xl line-clamp-2 mx-auto md:mx-0">
                {playlist.description}
              </p>
            )}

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

        {/* Action Control Bar */}
        <div className="relative z-10 px-4 sm:px-8 py-3.5 sm:py-4 border-t border-[var(--kova-line)] bg-[var(--kova-surface)]/85 backdrop-blur-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 sm:pb-0 no-scrollbar">
            <button
              type="button"
              data-testid="playlist-play-all"
              onClick={() => onPlayAll(tracks)}
              disabled={tracks.length === 0}
              className="w-12 h-12 rounded-full bg-[#ff5a1f] text-[#050505] hover:brightness-110 active:scale-95 transition flex items-center justify-center shadow-lg shrink-0 cursor-pointer disabled:opacity-40"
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

          {/* In-Playlist Filter */}
          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 text-[var(--kova-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder={`Filter ${tracks.length} songs...`}
              aria-label="Filter playlist songs"
              className="w-full h-10 pl-8 pr-3 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[#ff5a1f] outline-none text-xs text-[var(--kova-text)] placeholder:text-[var(--kova-muted)]"
            />
          </div>
        </div>

        {/* Batch Download Progress Bar or Sync Message */}
        {(batchDownload?.active || syncMessage) && (
          <div className="relative z-10 px-6 sm:px-8 py-2.5 border-t border-[var(--kova-line)] bg-[var(--kova-bg)]/80 space-y-1.5">
            {batchDownload?.active && (
              <div className="space-y-1">
                <div className="flex items-center justify-between font-mono text-[10px] text-[var(--kova-signal-text)] tabular-nums">
                  <span>INSTALLING AUDIO STREAMS TO INDEXEDDB OFFLINE VAULT</span>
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
              <div
                data-testid="live-sync-status"
                className="font-mono text-[11px] text-[var(--kova-signal-text)] flex items-center gap-2"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>{syncMessage}</span>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Tracklist Table */}
      <section className="rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface)] overflow-hidden">
        <div className="grid grid-cols-[36px_1fr_auto] md:grid-cols-[40px_1.5fr_1fr_92px_72px_88px] items-center gap-3 px-4 py-2.5 border-b border-[var(--kova-line)] font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
          <span className="text-center">#</span>
          <span>Title</span>
          <span className="hidden md:block">Album / Spec</span>
          <span className="hidden md:block text-center">Video</span>
          <span className="hidden md:flex justify-end">
            <Clock className="w-3.5 h-3.5" />
          </span>
          <span className="text-right">Actions</span>
        </div>

        <div className="divide-y divide-[var(--kova-line)]/70">
          {filteredTracks.map((track, idx) => {
            const active = track.id === currentTrackId;
            return (
              <div
                key={track.id}
                className={`grid grid-cols-[36px_1fr_auto] md:grid-cols-[40px_1.5fr_1fr_92px_72px_88px] items-center gap-3 px-4 py-2.5 transition group ${
                  active ? 'bg-[var(--kova-surface-alt)]' : 'hover:bg-[var(--kova-surface-alt)]/55'
                }`}
              >
                {/* Track Index / Play button */}
                <button
                  type="button"
                  onClick={() => onPlayTrack(track)}
                  aria-label={`Play ${track.title}`}
                  className="w-8 h-8 flex items-center justify-center font-mono text-xs tabular-nums text-[var(--kova-muted)] group-hover:text-[#ff5a1f] cursor-pointer"
                >
                  {active && isPlaying ? (
                    <Pause className="w-3.5 h-3.5 text-[#ff5a1f] fill-current" />
                  ) : (
                    <span className={active ? 'text-[#ff5a1f] font-semibold' : ''}>{idx + 1}</span>
                  )}
                </button>

                {/* Cover + Title + Artist */}
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => onPlayTrack(track)}
                    className="relative w-10 h-10 rounded-md overflow-hidden border border-[var(--kova-line)] shrink-0 bg-[var(--kova-surface-alt)] cursor-pointer"
                    aria-label={`Play ${track.title} by ${track.artist}`}
                  >
                    <AlbumArt src={track.coverUrl} alt={track.album} sizes="40px" />
                  </button>
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onPlayTrack(track)}
                      className={`block text-sm font-medium truncate text-left hover:text-[#ff5a1f] transition cursor-pointer max-w-full ${
                        active ? 'text-[var(--kova-signal-text)]' : 'text-[var(--kova-text)]'
                      }`}
                    >
                      {track.title}
                    </button>
                    <div className="text-xs text-[var(--kova-muted)] truncate flex items-center gap-1.5">
                      <span className="truncate">{track.artist}</span>
                      {track.offlineCached && (
                        <CheckCircle2 className="w-3 h-3 text-[#ff5a1f] shrink-0" aria-label="Offline cached" />
                      )}
                    </div>
                  </div>
                </div>

                {/* Album + Codec Spec */}
                <div className="hidden md:block min-w-0">
                  <div className="text-xs text-[var(--kova-muted)] truncate">{track.album}</div>
                  <div className="font-mono text-[10px] text-[var(--kova-muted)]/80 tabular-nums">
                    {formatCodecBadge(track, qualityMode)}
                  </div>
                </div>

                {/* Official Music Video Button */}
                <div className="hidden md:flex justify-center">
                  <button
                    type="button"
                    data-testid={`watch-video-${idx}`}
                    onClick={() => onWatchVideo(track)}
                    aria-label={`Watch music video for ${track.title}`}
                    className="px-2.5 py-1 rounded-md border border-[var(--kova-line)] bg-[var(--kova-bg)] hover:border-[#ff5a1f] hover:text-[var(--kova-signal-text)] font-mono text-[10px] text-[var(--kova-muted)] inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                  >
                    <Film className="w-3 h-3 text-[#ff5a1f]" />
                    Video
                  </button>
                </div>

                {/* Duration */}
                <div className="hidden md:block text-right font-mono text-xs tabular-nums text-[var(--kova-muted)]">
                  {formatTime(track.durationSec)}
                </div>

                {/* Row Actions: Mobile Video, Like, Offline Download, Remove */}
                <div className="flex items-center justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => onWatchVideo(track)}
                    aria-label={`Watch music video for ${track.title}`}
                    className="md:hidden w-7 h-7 rounded-md flex items-center justify-center text-[var(--kova-muted)] hover:text-[#ff5a1f] cursor-pointer"
                  >
                    <Film className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleLike(track.id)}
                    aria-label={`Like ${track.title}`}
                    className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--kova-muted)] hover:text-[#ff5a1f] cursor-pointer"
                  >
                    <Heart className={`w-3.5 h-3.5 ${track.liked ? 'fill-[#ff5a1f] text-[#ff5a1f]' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleOfflineTrack(track)}
                    aria-label={track.offlineCached ? `Remove ${track.title} offline copy` : `Download ${track.title} offline`}
                    title={track.offlineCached ? 'Saved Offline in Vault' : 'Download to Offline Vault'}
                    className={`w-7 h-7 rounded-md flex items-center justify-center cursor-pointer ${
                      track.offlineCached ? 'text-[#ff5a1f]' : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                    }`}
                  >
                    {track.offlineCached ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveTrackFromPlaylist(track.id, playlist.id)}
                    aria-label={`Remove ${track.title} from ${playlist.name}`}
                    title="Remove from playlist"
                    className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--kova-muted)] hover:text-red-500 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Inline Add Songs to Default Playlist Section */}
      <section className="rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--kova-text)]">
              Add Music to {playlist.name}
            </h2>
            <p className="text-xs text-[var(--kova-muted)]">
              Songs added here are automatically installed into your default playlist and cached for offline playback.
            </p>
          </div>
        </div>

        <form onSubmit={runAddSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--kova-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              data-testid="playlist-add-search-input"
              value={addSearch}
              onChange={(e) => setAddSearch(e.target.value)}
              placeholder="Search any song or artist to install into XenoSong..."
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[#ff5a1f] outline-none text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)]"
            />
          </div>
          <button
            type="submit"
            disabled={searchingAdd || !addSearch.trim()}
            className="h-10 px-4 rounded-lg bg-[#ff5a1f] text-[#050505] font-mono text-xs font-semibold uppercase tracking-[0.1em] hover:brightness-110 transition cursor-pointer disabled:opacity-40 whitespace-nowrap"
          >
            {searchingAdd ? 'Searching...' : 'Find Songs'}
          </button>
        </form>

        {addResults.length > 0 && (
          <div className="divide-y divide-[var(--kova-line)] border border-[var(--kova-line)] rounded-lg overflow-hidden">
            {addResults.map((candidate) => {
              const alreadyIn = playlist.trackIds.includes(candidate.id);
              return (
                <div
                  key={candidate.id}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-[var(--kova-bg)]/50 hover:bg-[var(--kova-surface-alt)] transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative w-10 h-10 rounded-md overflow-hidden border border-[var(--kova-line)] shrink-0">
                      <AlbumArt src={candidate.coverUrl} alt={candidate.album} sizes="40px" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--kova-text)] truncate">{candidate.title}</div>
                      <div className="text-xs text-[var(--kova-muted)] truncate">
                        {candidate.artist} · {candidate.album}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onWatchVideo(candidate)}
                      className="h-8 px-2.5 rounded-lg border border-[var(--kova-line)] text-xs text-[var(--kova-muted)] hover:text-[var(--kova-text)] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Film className="w-3.5 h-3.5 text-[#ff5a1f]" />
                      Video
                    </button>
                    <button
                      type="button"
                      disabled={alreadyIn}
                      onClick={() => onAddTrackToPlaylist(candidate, playlist.id)}
                      className={`h-8 px-3 rounded-lg font-mono text-[11px] font-semibold uppercase inline-flex items-center gap-1 transition cursor-pointer ${
                        alreadyIn
                          ? 'border border-[var(--kova-line)] text-[var(--kova-muted)] opacity-60 cursor-default'
                          : 'bg-[#ff5a1f] text-[#050505] hover:brightness-110'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {alreadyIn ? 'Installed' : 'Install'}
                    </button>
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
