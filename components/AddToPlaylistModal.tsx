'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ListPlus, Check, Plus, ListMusic } from 'lucide-react';
import type { Playlist, Track } from '@/lib/types';
import { AlbumArt } from './AlbumArt';

interface AddToPlaylistModalProps {
  track: Track | null;
  playlists: Playlist[];
  onClose: () => void;
  onAddTrackToPlaylist: (track: Track, playlistId: string) => void;
  onCreatePlaylistWithTrack: (name: string, track: Track) => void;
}

export function AddToPlaylistModal({
  track,
  playlists,
  onClose,
  onAddTrackToPlaylist,
  onCreatePlaylistWithTrack,
}: AddToPlaylistModalProps) {
  const [newName, setNewName] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!track || !newName.trim()) return;
    onCreatePlaylistWithTrack(newName.trim(), track);
    setNewName('');
    onClose();
  };

  return (
    <AnimatePresence>
      {track && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-black/70"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.18 }}
            role="dialog"
            aria-modal="true"
            aria-label="Add song to playlist"
            data-testid="add-to-playlist-modal"
            className="fixed inset-x-4 top-1/2 -translate-y-1/2 mx-auto max-w-md z-50 rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] text-[var(--kova-text)] shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-[var(--kova-line)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <ListPlus className="w-4 h-4 text-[var(--kova-signal)]" />
                <span>Add to Playlist</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close add to playlist modal"
                className="w-9 h-9 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Selected Track Preview */}
            <div className="px-5 py-3.5 bg-[var(--kova-surface-alt)]/55 border-b border-[var(--kova-line)] flex items-center gap-3">
              <div className="relative w-12 h-12 rounded-xl overflow-hidden border border-[var(--kova-line)] shrink-0">
                <AlbumArt src={track.coverUrl} alt={track.album} sizes="48px" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold truncate text-[var(--kova-text)]">{track.title}</div>
                <div className="text-xs text-[var(--kova-muted)] truncate">{track.artist}</div>
              </div>
            </div>

            {/* Existing Playlists */}
            <div className="p-4 max-h-64 overflow-y-auto space-y-1.5">
              {playlists.length === 0 ? (
                <div className="py-6 text-center text-xs text-[var(--kova-muted)]">
                  Create your first playlist below.
                </div>
              ) : (
                playlists.map((pl) => {
                  const alreadyIn = pl.trackIds.includes(track.id);
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      data-testid={`pick-playlist-${pl.isDefaultSet ? 'xenosong' : pl.id}`}
                      onClick={() => {
                        onAddTrackToPlaylist(track, pl.id);
                        onClose();
                      }}
                      className={`w-full px-3 py-2.5 rounded-2xl border flex items-center justify-between gap-3 text-left transition cursor-pointer ${
                        alreadyIn
                          ? 'border-[var(--kova-signal)]/50 bg-[var(--kova-signal)]/10'
                          : 'border-[var(--kova-line)] bg-[var(--kova-bg)]/60 hover:border-[var(--kova-signal)]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative w-10 h-10 rounded-xl overflow-hidden border border-[var(--kova-line)] shrink-0 bg-[var(--kova-surface-alt)] flex items-center justify-center">
                          {pl.coverUrl ? (
                            <AlbumArt src={pl.coverUrl} alt={pl.name} sizes="40px" />
                          ) : (
                            <ListMusic className="w-4 h-4 text-[var(--kova-muted)]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[var(--kova-text)] truncate">{pl.name}</div>
                          <div className="font-mono text-[10px] text-[var(--kova-muted)] tabular-nums">
                            {pl.trackIds.length} songs
                          </div>
                        </div>
                      </div>
                      {alreadyIn ? (
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-[var(--kova-signal-text)] shrink-0">
                          <Check className="w-3.5 h-3.5" />
                          Added
                        </span>
                      ) : (
                        <span className="w-8 h-8 rounded-lg bg-[var(--kova-surface-alt)] flex items-center justify-center text-[var(--kova-text)] shrink-0">
                          <Plus className="w-4 h-4 text-[var(--kova-signal)]" />
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {/* Create New Playlist Inline */}
            <form
              onSubmit={handleCreate}
              className="p-4 border-t border-[var(--kova-line)] bg-[var(--kova-surface-alt)]/35 flex items-center gap-2"
            >
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Or create new playlist..."
                aria-label="New playlist name"
                className="flex-1 h-10 px-3.5 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[var(--kova-signal)] outline-none text-xs sm:text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)]"
              />
              <button
                type="submit"
                disabled={!newName.trim()}
                className="h-10 px-4 rounded-xl bg-[var(--kova-signal)] text-[#050505] font-mono text-xs font-semibold uppercase tracking-[0.08em] hover:brightness-110 transition cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                Create & Add
              </button>
            </form>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
