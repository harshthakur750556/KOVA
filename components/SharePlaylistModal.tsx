'use client';

import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Share2, Copy, Check, ExternalLink } from 'lucide-react';
import type { Playlist, Track } from '@/lib/types';
import { getApiOrigin } from '@/lib/api-url';
import { readBrowserPlatformSignals, resolvePublicShareOrigin } from '@/lib/platform-env';
import { buildPlaylistShareUrl } from '@/lib/playlist-share';
import { AlbumArt } from './AlbumArt';

interface SharePlaylistModalProps {
  playlist: Playlist | null;
  tracks: Track[];
  onClose: () => void;
}

export function SharePlaylistModal({ playlist, tracks, onClose }: SharePlaylistModalProps) {
  const [copied, setCopied] = useState(false);

  const shareUrl = useMemo(() => {
    if (!playlist) return '';
    const windowOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const origin = resolvePublicShareOrigin(readBrowserPlatformSignals(), windowOrigin, getApiOrigin());
    return buildPlaylistShareUrl(origin, playlist, tracks);
  }, [playlist, tracks]);

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  };

  return (
    <AnimatePresence>
      {playlist && (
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
            aria-label="Share playlist link"
            data-testid="share-playlist-modal"
            className="fixed inset-x-4 top-1/2 -translate-y-1/2 mx-auto max-w-lg z-50 rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] text-[var(--kova-text)] shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[var(--kova-line)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Share2 className="w-4 h-4 text-[var(--kova-signal)]" />
                <span>Share Playlist</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close share modal"
                className="w-9 h-9 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              <div className="flex items-center gap-4">
                <div className="relative w-16 h-16 rounded-2xl overflow-hidden border border-[var(--kova-line)] shrink-0 bg-[var(--kova-surface-alt)]">
                  <AlbumArt
                    src={playlist.coverUrl || tracks[0]?.coverUrl || '/covers/solstice-drift.jpg'}
                    alt={playlist.name}
                    sizes="64px"
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-base font-semibold text-[var(--kova-text)] truncate">{playlist.name}</div>
                  <div className="text-xs text-[var(--kova-muted)] mt-0.5">
                    Curated by xeno · {tracks.length} songs ready to import via link
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="kova-share-link-input"
                  className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)]"
                >
                  Direct KOVA Share Link
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="kova-share-link-input"
                    data-testid="share-playlist-url-input"
                    type="text"
                    readOnly
                    value={shareUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    className="flex-1 h-11 px-3.5 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)] font-mono text-xs text-[var(--kova-text)] outline-none"
                  />
                  <button
                    type="button"
                    data-testid="copy-share-link-btn"
                    onClick={() => void handleCopy()}
                    className="h-11 px-4 rounded-xl bg-[var(--kova-signal)] text-[#050505] font-mono text-xs font-semibold uppercase tracking-[0.08em] inline-flex items-center gap-1.5 hover:brightness-110 transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    {copied ? 'Copied' : 'Copy Link'}
                  </button>
                </div>
                <p className="text-[11px] text-[var(--kova-muted)]">
                  Anyone who opens this link in KOVA can listen immediately and save a copy to their playlists.
                </p>
              </div>

              {playlist.externalUrl && (
                <div className="pt-3 border-t border-[var(--kova-line)] flex items-center justify-between gap-3">
                  <span className="text-xs text-[var(--kova-muted)]">Original Spotify Playlist Link</span>
                  <a
                    href={playlist.externalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="h-9 px-3 rounded-xl border border-[var(--kova-line)] hover:border-[var(--kova-signal)] text-xs font-medium text-[var(--kova-text)] inline-flex items-center gap-1.5 transition"
                  >
                    Open Source
                    <ExternalLink className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                  </a>
                </div>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
