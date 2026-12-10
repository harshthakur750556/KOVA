'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'motion/react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  X,
  GripHorizontal,
  ExternalLink,
  Mic2,
  Minimize2,
  Maximize2,
} from 'lucide-react';
import type { QualityMode, Track } from '@/lib/types';
import { formatCodecBadge, formatTime } from '@/lib/audio-utils';

interface FloatingWidgetProps {
  open: boolean;
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  qualityMode: QualityMode;
  spectrum: number[];
  activeLyric: string;
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onOpenLyrics: () => void;
  onPopOutDocumentPip: () => void;
}

export function FloatingWidget({
  open,
  track,
  isPlaying,
  currentTime,
  qualityMode,
  spectrum,
  activeLyric,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onOpenLyrics,
  onPopOutDocumentPip,
}: FloatingWidgetProps) {
  const [compact, setCompact] = useState(false);

  return (
    <AnimatePresence>
      {open && track && (
        <motion.div
          drag
          dragMomentum={false}
          initial={{ opacity: 0, scale: 0.94, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 16 }}
          transition={{ duration: 0.2 }}
          data-testid="kova-widget"
          className="fixed bottom-32 lg:bottom-24 right-4 sm:right-6 z-40 w-[308px] rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-deck)] backdrop-blur-2xl text-[var(--kova-text)] shadow-[0_18px_48px_rgba(15,23,42,0.16)] dark:shadow-[0_22px_54px_rgba(0,0,0,0.48)] overflow-hidden select-none"
          aria-label="KOVA Floating Mini-Player Widget"
        >
          {/* Drag Handle Bar */}
          <div className="px-3.5 py-2 border-b border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)]/70 flex items-center justify-between cursor-grab active:cursor-grabbing">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--kova-signal-text)]">
              <GripHorizontal className="w-3.5 h-3.5 text-[var(--kova-muted)]" />
              <span>Mini Player</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onPopOutDocumentPip}
                title="Pop out always-on-top OS Mini-Player"
                aria-label="Pop out always-on-top OS widget"
                className="w-6 h-6 rounded-lg flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-signal)] hover:bg-[var(--kova-glass)] transition cursor-pointer"
              >
                <ExternalLink className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setCompact((c) => !c)}
                title={compact ? 'Expand widget' : 'Compact widget'}
                aria-label="Toggle compact widget"
                className="w-6 h-6 rounded-lg flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-glass)] transition cursor-pointer"
              >
                {compact ? <Maximize2 className="w-3 h-3" /> : <Minimize2 className="w-3 h-3" />}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close floating widget"
                className="w-6 h-6 rounded-lg flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-glass)] transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Main Widget Body */}
          <div className="p-3.5 space-y-3">
            <div className="flex items-center gap-3">
              <div className="relative w-12 h-12 shrink-0 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] overflow-hidden">
                <Image
                  src={track.coverUrl}
                  alt={track.album}
                  fill
                  sizes="48px"
                  referrerPolicy="no-referrer"
                  className="object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-[var(--kova-text)] truncate">{track.title}</div>
                <div className="text-[11px] text-[var(--kova-muted)] truncate">{track.artist}</div>
                <div className="font-mono text-[10px] text-[var(--kova-signal-text)] tabular-nums mt-0.5">
                  {formatCodecBadge(track, qualityMode)} · {formatTime(currentTime)}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={onPrev}
                  aria-label="Widget previous track"
                  className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)] transition cursor-pointer"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label="Widget play pause"
                  className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-sm hover:brightness-105 transition cursor-pointer"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current ml-0.5" />}
                </button>
                <button
                  type="button"
                  onClick={onNext}
                  aria-label="Widget next track"
                  className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)] transition cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {!compact && (
              <>
                {/* Mini Live Spectrum */}
                <div className="h-6 px-2.5 py-1.5 rounded-xl bg-[var(--kova-surface-alt)] border border-[var(--kova-glass-border)] flex items-end gap-1">
                  {spectrum.slice(0, 12).map((lvl, idx) => (
                    <span
                      key={idx}
                      className="flex-1 rounded-full bg-[var(--kova-signal)] transition-[height] duration-75"
                      style={{ height: `${Math.max(16, Math.round(lvl * 100))}%`, opacity: isPlaying ? 0.92 : 0.3 }}
                    />
                  ))}
                </div>

                {/* Live Synced Lyric Line inside Widget */}
                <button
                  type="button"
                  onClick={onOpenLyrics}
                  className="w-full text-left px-3 py-2 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)]/60 hover:border-[var(--kova-signal)]/50 transition flex items-center gap-2 cursor-pointer"
                >
                  <Mic2 className="w-3.5 h-3.5 text-[var(--kova-signal)] shrink-0" />
                  <span className="text-[11px] text-[var(--kova-muted)] truncate">
                    {activeLyric || 'Open synchronized lyrics preview...'}
                  </span>
                </button>
              </>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
