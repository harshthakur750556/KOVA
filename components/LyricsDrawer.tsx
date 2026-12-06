'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Mic2, FileEdit, Check, Maximize2, Minimize2 } from 'lucide-react';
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
            className="fixed inset-0 bg-black/65 z-40"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            data-testid="lyrics-drawer"
            className={`fixed top-0 right-0 bottom-0 z-50 bg-[#080808] text-[#eeede6] border-l border-[#242424] flex flex-col transition-[max-width] duration-200 w-full ${
              stageMode ? 'max-w-[640px]' : 'max-w-[420px]'
            }`}
            aria-label="Synchronized Lyrics Preview"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-[#222222] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#ff7a49]">
                  <Mic2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Synced Lyrics Preview · {sourceLabel}</span>
                </div>
                {track && (
                  <div className="text-sm font-medium text-[#eeede6] truncate mt-1">
                    {track.title} <span className="text-[#8a8880]">— {track.artist}</span>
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
                  className={`w-8 h-8 flex items-center justify-center border transition cursor-pointer ${
                    editing
                      ? 'border-[#ff5a1f] bg-[#ff5a1f] text-[#050505]'
                      : 'border-[#262626] text-[#8a8880] hover:text-[#eeede6]'
                  }`}
                  aria-label="Edit LRC lyrics"
                >
                  <FileEdit className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setStageMode((s) => !s)}
                  title={stageMode ? 'Compact view' : 'Expand stage view'}
                  className="hidden sm:flex w-8 h-8 items-center justify-center border border-[#262626] text-[#8a8880] hover:text-[#eeede6] cursor-pointer"
                  aria-label="Toggle stage width"
                >
                  {stageMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close lyrics drawer"
                  className="w-8 h-8 flex items-center justify-center border border-[#262626] text-[#8a8880] hover:text-[#eeede6] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            {editing && track ? (
              <div className="flex-1 p-5 flex flex-col gap-3">
                <div className="font-mono text-[11px] text-[#8a8880]">
                  Paste standard timestamped <span className="text-[#ff7a49]">[mm:ss.xx]</span> LRC lyrics for{' '}
                  <span className="text-[#eeede6]">{track.title}</span>:
                </div>
                <textarea
                  value={draftLrc}
                  onChange={(e) => setDraftLrc(e.target.value)}
                  rows={14}
                  className="flex-1 bg-[#050505] border border-[#262626] focus:border-[#ff5a1f] outline-none p-3 font-mono text-xs text-[#eeede6] resize-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="px-3.5 py-2 border border-[#262626] font-mono text-xs uppercase text-[#8a8880] hover:text-[#eeede6] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSaveCustomLrc(track.id, draftLrc);
                      setEditing(false);
                    }}
                    className="px-4 py-2 bg-[#ff5a1f] text-[#050505] font-mono text-xs font-semibold uppercase tracking-[0.12em] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Save Synced LRC
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto px-5 py-6 space-y-2">
                {loading && (
                  <div className="font-mono text-xs text-[#8a8880] py-8 text-center">
                    Querying synced lyric timestamps...
                  </div>
                )}
                {!loading && lines.length === 0 && (
                  <div className="font-mono text-xs text-[#8a8880] py-8 text-center">
                    No lyric lines available for this track.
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
                        className={`w-full text-left px-3 py-2.5 border-l-2 transition cursor-pointer flex items-baseline gap-3 ${
                          isActive
                            ? 'border-[#ff5a1f] bg-[#141414] text-[#eeede6]'
                            : isPast
                              ? 'border-transparent text-[#6f6d66] hover:text-[#c9c7bf]'
                              : 'border-transparent text-[#9c9a92] hover:text-[#eeede6] hover:bg-[#111111]'
                        }`}
                      >
                        <span
                          className={`font-mono text-[10px] tabular-nums shrink-0 ${
                            isActive ? 'text-[#ff5a1f]' : 'text-[#5a5852]'
                          }`}
                        >
                          {formatTime(line.timeSec)}
                        </span>
                        <span
                          className={`leading-snug transition-all ${
                            stageMode
                              ? isActive
                                ? 'text-xl font-semibold text-[#eeede6]'
                                : 'text-base'
                              : isActive
                                ? 'text-base font-medium text-[#eeede6]'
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
            <div className="px-5 py-3 border-t border-[#222222] bg-[#050505] font-mono text-[10px] text-[#8a8880] flex items-center justify-between">
              <span>CLICK ANY LINE TO SEEK</span>
              <span className="text-[#ff7a49]">HOTKEY · L</span>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
