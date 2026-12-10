'use client';

import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Plus, ListMusic, Play, RefreshCw, Share2, Disc3, Music2 } from 'lucide-react';
import type { NavSection, Playlist, Track } from '@/lib/types';
import { formatTotalDuration } from '@/lib/audio-utils';
import { AlbumArt } from './AlbumArt';

interface PlaylistsHubViewProps {
  playlists: Playlist[];
  allTracks: Track[];
  albumCount: number;
  activeSubView: 'playlists' | 'albums' | 'songs';
  syncingLive: boolean;
  onSelectSubView: (nav: NavSection) => void;
  onOpenPlaylist: (playlistId: string) => void;
  onPlayPlaylist: (playlistId: string) => void;
  onCreatePlaylist: (name: string) => void;
  onSyncDefault: () => void;
  onSharePlaylist: (playlist: Playlist, tracks: Track[]) => void;
}

export function PlaylistsHubView({
  playlists,
  allTracks,
  albumCount,
  activeSubView,
  syncingLive,
  onSelectSubView,
  onOpenPlaylist,
  onPlayPlaylist,
  onCreatePlaylist,
  onSyncDefault,
  onSharePlaylist,
}: PlaylistsHubViewProps) {
  const [newName, setNewName] = useState('');
  const trackMap = new Map(allTracks.map((t) => [t.id, t]));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCreatePlaylist(trimmed);
    setNewName('');
  };

  return (
    <div className="space-y-6 max-w-6xl" data-testid="playlists-hub-view">
      {/* Header + Library Sub-Navigation (Playlists | Albums | All Songs) */}
      <header className="space-y-4 border-b border-[var(--kova-line)] pb-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--kova-signal-text)]">
              Your Library
            </div>
            <h1 className="font-shoulders text-4xl sm:text-5xl uppercase tracking-tight text-[var(--kova-text)] leading-none">
              Playlists
            </h1>
            <p className="text-xs sm:text-sm text-[var(--kova-muted)]">
              {playlists.length} {playlists.length === 1 ? 'playlist' : 'playlists'} · {albumCount} albums · {allTracks.length} songs
            </p>
          </div>

          <form onSubmit={handleSubmit} className="flex items-center gap-2 w-full sm:w-auto">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New playlist name..."
              aria-label="New playlist name"
              className="flex-1 sm:w-52 h-10 px-3.5 rounded-xl bg-[var(--kova-surface)] border border-[var(--kova-line)] focus:border-[var(--kova-signal)] outline-none text-xs sm:text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)]"
            />
            <button
              type="submit"
              disabled={!newName.trim()}
              className="h-10 px-4 rounded-xl bg-[var(--kova-signal)] text-[#050505] font-mono text-xs font-semibold uppercase tracking-[0.08em] inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Create
            </button>
          </form>
        </div>

        {/* Clean Collection Switcher: Playlists | Albums | All Songs */}
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--kova-surface)] border border-[var(--kova-line)]">
          <button
            type="button"
            data-testid="library-tab-playlists"
            onClick={() => onSelectSubView('playlists')}
            className={`h-8 px-3.5 rounded-lg font-mono text-[11px] uppercase tracking-[0.06em] inline-flex items-center gap-1.5 transition cursor-pointer ${
              activeSubView === 'playlists'
                ? 'bg-[var(--kova-signal)] text-[#050505] font-semibold'
                : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
            }`}
          >
            <ListMusic className="w-3.5 h-3.5" />
            Playlists ({playlists.length})
          </button>
          <button
            type="button"
            data-testid="library-tab-albums"
            onClick={() => onSelectSubView('albums')}
            className={`h-8 px-3.5 rounded-lg font-mono text-[11px] uppercase tracking-[0.06em] inline-flex items-center gap-1.5 transition cursor-pointer ${
              activeSubView === 'albums'
                ? 'bg-[var(--kova-signal)] text-[#050505] font-semibold'
                : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
            }`}
          >
            <Disc3 className="w-3.5 h-3.5" />
            Albums ({albumCount})
          </button>
          <button
            type="button"
            data-testid="library-tab-songs"
            onClick={() => onSelectSubView('songs')}
            className={`h-8 px-3.5 rounded-lg font-mono text-[11px] uppercase tracking-[0.06em] inline-flex items-center gap-1.5 transition cursor-pointer ${
              activeSubView === 'songs'
                ? 'bg-[var(--kova-signal)] text-[#050505] font-semibold'
                : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
            }`}
          >
            <Music2 className="w-3.5 h-3.5" />
            All Songs ({allTracks.length})
          </button>
        </div>
      </header>

      {/* Restored Clean Editorial Square-Cover Playlist Cards */}
      {playlists.length === 0 ? (
        <div className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-10 text-center space-y-3">
          <ListMusic className="w-8 h-8 text-[var(--kova-signal)] mx-auto opacity-80" />
          <div className="text-sm font-medium text-[var(--kova-text)]">Loading your playlists...</div>
          <button
            type="button"
            onClick={onSyncDefault}
            disabled={syncingLive}
            className="h-9 px-4 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)] font-mono text-xs uppercase inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[var(--kova-signal)] ${syncingLive ? 'animate-spin' : ''}`} />
            Sync XenoSong
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-5">
          {playlists.map((pl, idx) => {
            const plTracks = pl.trackIds
              .map((id) => trackMap.get(id))
              .filter((t): t is Track => Boolean(t));
            const totalDurationSec = plTracks.reduce((sum, t) => sum + t.durationSec, 0);
            const coverUrl = pl.coverUrl || plTracks[0]?.coverUrl || '/covers/solstice-drift.jpg';
            const isXeno = Boolean(pl.isDefaultSet || pl.name.toLowerCase().includes('xeno'));

            return (
              <motion.article
                key={pl.id}
                initial={{ opacity: 0, y: 14, scale: 0.98 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, amount: 0.04 }}
                transition={{ duration: 0.32, delay: Math.min((idx % 5) * 0.04, 0.16), ease: [0.16, 1, 0.3, 1] }}
                data-testid={isXeno ? 'playlist-card-xenosong' : `playlist-card-${pl.id}`}
                className="group relative flex flex-col gap-2.5 select-none"
              >
                {/* 1:1 Square Editorial Cover with Hover Scrim + Floating Orange Play FAB & Share */}
                <div className="relative aspect-square w-full rounded-2xl overflow-hidden border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] shadow-md">
                  <button
                    type="button"
                    onClick={() => onOpenPlaylist(pl.id)}
                    aria-label={`Open ${pl.name}`}
                    className="w-full h-full block cursor-pointer"
                  >
                    <AlbumArt
                      src={coverUrl}
                      alt={`${pl.name} cover`}
                      sizes="240px"
                      priority={isXeno}
                      className="transition-transform duration-500 group-hover:scale-105"
                    />
                  </button>

                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200" />

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSharePlaylist(pl, plTracks);
                    }}
                    aria-label={`Share ${pl.name}`}
                    title={`Share ${pl.name}`}
                    className="absolute top-2.5 right-2.5 w-8 h-8 rounded-lg bg-black/85 text-white hover:text-[var(--kova-signal)] border border-white/15 flex items-center justify-center opacity-0 group-hover:opacity-100 transition cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPlayPlaylist(pl.id);
                    }}
                    disabled={plTracks.length === 0}
                    aria-label={`Play ${pl.name}`}
                    className="absolute bottom-2.5 right-2.5 w-10 h-10 rounded-xl bg-[var(--kova-signal)] text-[#050505] shadow-xl flex items-center justify-center opacity-0 translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer disabled:opacity-40"
                  >
                    <Play className="w-4 h-4 fill-current translate-x-[1px]" />
                  </button>
                </div>

                {/* Unboxed Clean Editorial Metadata */}
                <button
                  type="button"
                  onClick={() => onOpenPlaylist(pl.id)}
                  className="text-left min-w-0 space-y-0.5 cursor-pointer px-0.5"
                >
                  <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-signal-text)] truncate">
                    {isXeno ? 'Synced Spotify Set' : 'Custom Playlist'}
                  </div>
                  <h2 className="text-sm sm:text-[15px] font-semibold text-[var(--kova-text)] truncate leading-snug group-hover:text-[var(--kova-signal)] transition">
                    {pl.name}
                  </h2>
                  <div className="text-xs text-[var(--kova-muted)] truncate tabular-nums">
                    {plTracks.length} songs · {formatTotalDuration(totalDurationSec)}
                  </div>
                </button>
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
}
