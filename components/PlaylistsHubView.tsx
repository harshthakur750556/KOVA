'use client';

import React, { useState } from 'react';
import { ListMusic, Play, Plus, RefreshCw, Share2 } from 'lucide-react';
import type { Playlist, SeasonId, Track } from '@/lib/types';
import { formatTotalDuration } from '@/lib/audio-utils';
import { AlbumArt } from './AlbumArt';
import { WinterSnowCap } from './WinterSnowCap';

interface PlaylistsHubViewProps {
  playlists: Playlist[];
  allTracks: Track[];
  syncingLive: boolean;
  season?: SeasonId | null;
  onOpenPlaylist: (playlistId: string) => void;
  onPlayPlaylist: (playlistId: string) => void;
  onCreatePlaylist: (name: string) => void;
  onSyncDefault: () => void;
  onSharePlaylist: (playlist: Playlist, tracks: Track[]) => void;
}

export function PlaylistsHubView({
  playlists,
  allTracks,
  syncingLive,
  season = null,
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

  const totalSavedTracks = allTracks.length;

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-6" data-testid="playlists-hub-view">
      {/* Editorial Header + Inline Creator */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 rounded-[26px] border border-black/[0.07] dark:border-white/[0.10] bg-white/58 dark:bg-white/[0.06] backdrop-blur-2xl p-5 sm:p-6 shadow-[0_12px_36px_rgba(15,23,42,0.06)] dark:shadow-[0_18px_44px_rgba(0,0,0,0.30),inset_0_1px_0_rgba(255,255,255,0.10)]">
        <div className="space-y-1.5">
          <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[var(--kova-signal-text)]">
            Your Library
          </div>
          <h1 className="font-editorial text-[36px] sm:text-[46px] font-normal tracking-[-0.025em] leading-none text-[var(--kova-text)]">
            Playlists
          </h1>
          <p className="text-xs sm:text-sm text-[var(--kova-muted)] tabular-nums">
            {playlists.length} {playlists.length === 1 ? 'collection' : 'collections'} · {totalSavedTracks} tracks indexed
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto">
          <form onSubmit={handleSubmit} className="flex items-center gap-2 flex-1 sm:flex-initial">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New playlist name…"
              aria-label="New playlist name"
              className="flex-1 sm:w-56 h-10 px-4 rounded-full bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)]/60 outline-none text-xs sm:text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] transition"
            />
            <button
              type="submit"
              disabled={!newName.trim()}
              className="relative h-10 px-4 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105 active:scale-95 transition cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <WinterSnowCap season={season} variant="button" />
              <Plus className="w-4 h-4" />
              Create
            </button>
          </form>

          <button
            type="button"
            onClick={onSyncDefault}
            disabled={syncingLive}
            className="h-10 px-4 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:bg-[var(--kova-surface-alt)] text-xs font-medium text-[var(--kova-text)] inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[var(--kova-signal)] ${syncingLive ? 'animate-spin' : ''}`} />
            Sync
          </button>
        </div>
      </header>

      {/* Editorial Grid of Playlist Collections */}
      {playlists.length === 0 ? (
        <div className="rounded-[26px] border border-black/[0.07] dark:border-white/[0.10] bg-white/58 dark:bg-white/[0.06] backdrop-blur-2xl p-12 text-center space-y-3">
          <ListMusic className="w-9 h-9 text-[var(--kova-signal)] mx-auto opacity-85" />
          <div className="font-editorial text-2xl text-[var(--kova-text)]">No playlists yet</div>
          <p className="text-xs sm:text-sm text-[var(--kova-muted)] max-w-sm mx-auto">
            Create your first collection above or sync your default Spotify playlist to fill your library.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
          {playlists.map((pl) => {
            const resolvedTracks = pl.trackIds
              .map((id) => trackMap.get(id))
              .filter((t): t is Track => Boolean(t));
            const hasCustomPlaylistCover = Boolean(pl.coverUrl && pl.coverUrl.trim());
            const seenCovers = new Set<string>();
            const uniqueCoverTracks: Track[] = [];
            for (const t of resolvedTracks) {
              const url = (t.coverUrl || '').trim();
              if (!url || seenCovers.has(url)) continue;
              seenCovers.add(url);
              uniqueCoverTracks.push(t);
              if (uniqueCoverTracks.length >= 4) break;
            }
            const collage = uniqueCoverTracks;
            const totalSec = resolvedTracks.reduce((acc, t) => acc + (t.durationSec || 0), 0);

            return (
              <div
                key={pl.id}
                data-testid="playlist-hub-card"
                className="group relative flex flex-col rounded-[22px] border border-black/[0.07] dark:border-white/[0.10] bg-white/55 dark:bg-white/[0.055] backdrop-blur-2xl p-2 shadow-[0_10px_30px_rgba(15,23,42,0.05)] dark:shadow-[0_14px_38px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.08)] hover:border-black/15 dark:hover:border-white/[0.20] transition"
              >
                <div className="relative aspect-square w-full rounded-[22px] overflow-hidden border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] shadow-[0_12px_28px_-14px_rgba(0,0,0,0.65)] group-hover:border-[var(--kova-glass-border-hover)] transition">
                  <button
                    type="button"
                    onClick={() => onOpenPlaylist(pl.id)}
                    aria-label={`Open playlist ${pl.name}`}
                    className="w-full h-full block cursor-pointer"
                  >
                    {hasCustomPlaylistCover ? (
                      <AlbumArt
                        src={pl.coverUrl!}
                        alt={pl.name}
                        sizes="240px"
                        className="object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                      />
                    ) : collage.length >= 4 ? (
                      <div className="grid grid-cols-2 grid-rows-2 w-full h-full">
                        {collage.map((t) => (
                          <div key={t.id} className="relative w-full h-full overflow-hidden">
                            <AlbumArt src={t.coverUrl} alt={t.title} sizes="140px" className="object-cover" />
                          </div>
                        ))}
                      </div>
                    ) : collage[0] ? (
                      <AlbumArt
                        src={collage[0].coverUrl}
                        alt={pl.name}
                        sizes="240px"
                        className="object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-[#18181b] text-[#9d9ca3]">
                        <ListMusic className="w-9 h-9 opacity-60" />
                      </div>
                    )}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/68 to-transparent"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => onPlayPlaylist(pl.id)}
                    aria-label={`Play ${pl.name}`}
                    className="absolute bottom-2.5 right-2.5 w-9 h-9 rounded-full bg-[#e86f3f] text-[#111113] flex items-center justify-center shadow-lg hover:brightness-105 active:scale-90 transition cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onSharePlaylist(pl, resolvedTracks)}
                    aria-label={`Share ${pl.name}`}
                    className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-black/70 border border-white/15 text-white opacity-0 group-hover:opacity-100 focus:opacity-100 flex items-center justify-center transition cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="pt-2.5 px-0.5 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => onOpenPlaylist(pl.id)}
                    className="w-full text-left text-[13.5px] font-semibold text-[var(--kova-text)] truncate cursor-pointer hover:text-[var(--kova-signal-text)] transition"
                  >
                    {pl.name}
                  </button>
                  <div className="text-[11px] text-[var(--kova-muted)] truncate tabular-nums">
                    {resolvedTracks.length} {resolvedTracks.length === 1 ? 'track' : 'tracks'}
                    {totalSec > 0 ? ` · ${formatTotalDuration(totalSec)}` : ''}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
