'use client';

import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Plus, ListMusic, Play, RefreshCw } from 'lucide-react';
import type { Playlist, Track } from '@/lib/types';
import { formatTotalDuration } from '@/lib/audio-utils';
import { AlbumArt } from './AlbumArt';

interface PlaylistsHubViewProps {
  playlists: Playlist[];
  allTracks: Track[];
  syncingLive: boolean;
  onOpenPlaylist: (playlistId: string) => void;
  onPlayPlaylist: (playlistId: string) => void;
  onCreatePlaylist: (name: string) => void;
  onSyncDefault: () => void;
}

export function PlaylistsHubView({
  playlists,
  allTracks,
  syncingLive,
  onOpenPlaylist,
  onPlayPlaylist,
  onCreatePlaylist,
  onSyncDefault,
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
      {/* Header + Create Playlist */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--kova-signal-text)]">
            Your Library
          </div>
          <h1 className="font-shoulders text-4xl sm:text-5xl uppercase tracking-tight text-[var(--kova-text)] leading-none">
            Playlists
          </h1>
          <p className="text-xs sm:text-sm text-[var(--kova-muted)]">
            {playlists.length} {playlists.length === 1 ? 'playlist' : 'playlists'} ready for instant playback & offline vaulting.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2 w-full sm:w-auto">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New playlist name..."
            aria-label="New playlist name"
            className="flex-1 sm:w-52 h-10 px-3.5 rounded-xl bg-[var(--kova-surface)] border border-[var(--kova-line)] focus:border-[#ff5a1f] outline-none text-xs sm:text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)]"
          />
          <button
            type="submit"
            disabled={!newName.trim()}
            className="h-10 px-4 rounded-xl bg-[#ff5a1f] text-[#050505] font-mono text-xs font-semibold uppercase tracking-[0.08em] inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Create
          </button>
        </form>
      </header>

      {/* Playlists Grid featuring XenoSong Card prominently */}
      {playlists.length === 0 ? (
        <div className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-10 text-center space-y-3">
          <ListMusic className="w-8 h-8 text-[#ff5a1f] mx-auto opacity-80" />
          <div className="text-sm font-medium text-[var(--kova-text)]">Loading your playlists...</div>
          <button
            type="button"
            onClick={onSyncDefault}
            disabled={syncingLive}
            className="h-9 px-4 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[#ff5a1f] font-mono text-xs uppercase inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#ff5a1f] ${syncingLive ? 'animate-spin' : ''}`} />
            Sync XenoSong
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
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
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, delay: Math.min(idx * 0.04, 0.2) }}
                data-testid={isXeno ? 'playlist-card-xenosong' : `playlist-card-${pl.id}`}
                className="group relative rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:bg-[var(--kova-surface-alt)] hover:border-[#ff5a1f]/60 transition-all overflow-hidden flex flex-col"
              >
                {/* Cover Artwork Banner */}
                <button
                  type="button"
                  onClick={() => onOpenPlaylist(pl.id)}
                  className="relative w-full aspect-[16/10] sm:aspect-square overflow-hidden bg-[var(--kova-surface-alt)] text-left cursor-pointer block"
                  aria-label={`Open ${pl.name} playlist`}
                >
                  <div className="w-full h-full transition-transform duration-300 ease-out group-hover:scale-[1.04]">
                    <AlbumArt
                      src={coverUrl}
                      alt={`${pl.name} playlist cover`}
                      sizes="(max-width: 640px) 100vw, 320px"
                      priority={idx === 0}
                    />
                  </div>
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                  <div className="absolute bottom-3 left-3.5 right-14">
                    <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#ff7a49]">
                      {isXeno ? 'Synced Spotify Set' : 'Custom Playlist'}
                    </div>
                    <h2 className="font-shoulders text-2xl sm:text-3xl uppercase tracking-tight text-white leading-tight truncate mt-0.5">
                      {pl.name}
                    </h2>
                  </div>
                </button>

                {/* Quick Play Floating Button on Cover */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPlayPlaylist(pl.id);
                  }}
                  aria-label={`Play ${pl.name}`}
                  className="absolute right-3.5 top-[calc(62.5%-3.2rem)] sm:top-[calc(100%-7.2rem)] w-11 h-11 rounded-full bg-[#ff5a1f] text-[#050505] shadow-xl flex items-center justify-center hover:scale-105 active:scale-95 transition cursor-pointer z-10"
                >
                  <Play className="w-5 h-5 fill-current ml-0.5" />
                </button>

                {/* Clean Metadata Footer */}
                <button
                  type="button"
                  onClick={() => onOpenPlaylist(pl.id)}
                  className="px-4 py-3.5 text-left flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-xs text-[var(--kova-text)] tabular-nums">
                      {pl.trackIds.length} songs
                      {totalDurationSec > 0 ? ` · ${formatTotalDuration(totalDurationSec)}` : ''}
                    </div>
                    <div className="text-xs text-[var(--kova-muted)] truncate mt-0.5">
                      {pl.autoSync ? 'Auto-synced with Spotify & YT Music video' : pl.description || 'Tap to view tracks'}
                    </div>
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
