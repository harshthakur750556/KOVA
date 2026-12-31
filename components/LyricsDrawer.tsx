'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Mic2, FileEdit, Check, Maximize2, Minimize2, Loader2 } from 'lucide-react';
import type { LyricLine, Track } from '@/lib/types';
import { formatTime } from '@/lib/audio-utils';

interface LyricsDrawerProps {
  open: boolean;
  onClose: () => void;
  track: Track | null;
  lines: LyricLine[];
  activeIndex: number;
  sourceLabel: string;
  loading: boolean;
  rawLrc: string;
  onSeek: (sec: number) => void;
  onSaveCustomLrc: (trackId: string, lrcText: string) => void;
  onRetryLyrics?: () => void;
}

export function LyricsDrawer({
  open,
  onClose,
  track,
  lines,
  activeIndex,
  sourceLabel,
  loading,
  rawLrc,
  onSeek,
  onSaveCustomLrc,
  onRetryLyrics,
}: LyricsDrawerProps) {
  const activeLineRef = useRef<HTMLButtonElement | null>(null);
  const [stageMode, setStageMode] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftLrc, setDraftLrc] = useState(rawLrc);

  useEffect(() => {
    if (open && activeLineRef.current) {
      activeLineRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeIndex, open]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/35 dark:bg-black/65 backdrop-blur-xs z-40"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            data-testid="lyrics-drawer"
            className={`fixed top-0 right-0 bottom-0 z-50 bg-[var(--kova-surface)] text-[var(--kova-text)] border-l border-[var(--kova-glass-border)] shadow-2xl flex flex-col transition-[max-width] duration-200 w-full ${
              stageMode ? 'max-w-[640px]' : 'max-w-[440px]'
            }`}
            aria-label="Synchronized Lyrics"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-[var(--kova-glass-border)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--kova-signal-text)]">
                  <Mic2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{loading ? 'Searching lyrics...' : sourceLabel || 'Synced Lyrics'}</span>
                </div>
                {track && (
                  <div className="text-sm font-semibold text-[var(--kova-text)] truncate mt-0.5">
                    {track.title} <span className="font-normal text-[var(--kova-muted)]">— {track.artist}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setDraftLrc(rawLrc);
                    setEditing((e) => !e);
                  }}
                  title="Edit or paste .LRC timestamps"
                  className={`w-9 h-9 rounded-xl flex items-center justify-center border transition cursor-pointer ${
                    editing
                      ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                      : 'border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                  }`}
                  aria-label="Edit LRC lyrics"
                >
                  <FileEdit className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setStageMode((s) => !s)}
                  title={stageMode ? 'Compact view' : 'Expand stage view'}
                  className="hidden sm:flex w-9 h-9 rounded-xl items-center justify-center border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition cursor-pointer"
                  aria-label="Toggle stage width"
                >
                  {stageMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close lyrics drawer"
                  className="w-9 h-9 rounded-xl flex items-center justify-center border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            {editing && track ? (
              <div className="flex-1 p-5 flex flex-col gap-3">
                <div className="text-xs text-[var(--kova-muted)]">
                  Paste standard timestamped <span className="font-mono text-[var(--kova-signal-text)]">[mm:ss.xx]</span> LRC lyrics for{' '}
                  <span className="font-semibold text-[var(--kova-text)]">{track.title}</span>:
                </div>
                <textarea
                  value={draftLrc}
                  onChange={(e) => setDraftLrc(e.target.value)}
                  rows={14}
                  placeholder="[00:12.40] Paste real synced lyrics here..."
                  className="flex-1 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)] outline-none p-3 font-mono text-xs text-[var(--kova-text)] resize-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="px-4 py-2 rounded-xl border border-[var(--kova-glass-border)] text-xs font-medium text-[var(--kova-muted)] hover:text-[var(--kova-text)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSaveCustomLrc(track.id, draftLrc);
                      setEditing(false);
                    }}
                    className="px-4 py-2 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Save Synced LRC
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto px-5 py-6 space-y-1.5">
                {loading && (
                  <div className="py-16 flex flex-col items-center justify-center gap-2.5 text-xs text-[var(--kova-muted)]">
                    <Loader2 className="w-5 h-5 animate-spin text-[var(--kova-signal)]" />
                    <span>Fetching synced lyrics...</span>
                  </div>
                )}
                {!loading && lines.length === 0 && (
                  <div className="py-16 text-center space-y-3">
                    <div className="text-sm font-medium text-[var(--kova-text)]">No lyrics found for this track.</div>
                    <p className="text-xs text-[var(--kova-muted)] max-w-xs mx-auto">
                      This song may be instrumental or missing from LRCLIB. You can paste your own .LRC file anytime.
                    </p>
                    {track && (
                      <div className="flex items-center justify-center gap-2">
                        {onRetryLyrics && (
                          <button
                            type="button"
                            onClick={onRetryLyrics}
                            className="px-4 py-2 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] text-[var(--kova-text)] text-xs font-semibold hover:bg-[var(--kova-glass)] transition cursor-pointer"
                          >
                            Retry Sync
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setDraftLrc('');
                            setEditing(true);
                          }}
                          className="px-4 py-2 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold cursor-pointer"
                        >
                          Paste Custom .LRC
                        </button>
                      </div>
                    )}
                  </div>
                )}
                {!loading &&
                  lines.map((line, idx) => {
                    const isActive = idx === activeIndex;
                    const isPast = idx < activeIndex;
                    return (
                      <button
                        key={`${line.timeSec}-${idx}`}
                        ref={isActive ? activeLineRef : undefined}
                        type="button"
                        onClick={() => onSeek(line.timeSec)}
                        className={`w-full text-left px-3.5 py-2.5 rounded-xl transition cursor-pointer flex items-baseline gap-3 border ${
                          isActive
                            ? 'border-[var(--kova-signal)]/45 bg-[var(--kova-surface-alt)] text-[var(--kova-text)]'
                            : isPast
                              ? 'border-transparent text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)]'
                              : 'border-transparent text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)]'
                        }`}
                      >
                        <span
                          className={`font-mono text-[10px] tabular-nums shrink-0 ${
                            isActive ? 'text-[var(--kova-signal-text)] font-semibold' : 'text-[var(--kova-muted)]'
                          }`}
                        >
                          {formatTime(line.timeSec)}
                        </span>
                        <span
                          className={`leading-snug transition-all ${
                            stageMode
                              ? isActive
                                ? 'text-xl font-bold text-[var(--kova-text)]'
                                : 'text-base'
                              : isActive
                                ? 'text-base font-bold text-[var(--kova-text)]'
                                : 'text-sm'
                          }`}
                        >
                          {line.text}
                        </span>
                      </button>
                    );
                  })}
              </div>
            )}

            {/* Footer hint */}
            <div className="px-5 py-3 border-t border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] text-xs text-[var(--kova-muted)] flex items-center justify-between">
              <span>Tap any line to jump</span>
              <span className="font-mono text-[11px] text-[var(--kova-signal-text)]">Shortcut · L</span>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
