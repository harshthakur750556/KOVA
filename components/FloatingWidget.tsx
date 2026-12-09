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
          className="fixed bottom-24 right-4 sm:right-6 z-40 w-[308px] border border-[#2f2f2f] bg-[#080808]/96 text-[#eeede6] shadow-2xl select-none"
          aria-label="KOVA Floating Hardware Mini-Player Widget"
        >
          {/* Drag Handle Bar */}
          <div className="px-3 py-1.5 border-b border-[#222222] bg-[#050505] flex items-center justify-between cursor-grab active:cursor-grabbing">
            <div className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.18em] text-[#ff7a49]">
              <GripHorizontal className="w-3.5 h-3.5 text-[#8a8880]" />
              <span>KOVA MINI WIDGET</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onPopOutDocumentPip}
                title="Pop out always-on-top OS Mini-Player (Document PiP)"
                aria-label="Pop out always-on-top OS widget"
                className="w-6 h-6 flex items-center justify-center text-[#8a8880] hover:text-[var(--kova-signal)] cursor-pointer"
              >
                <ExternalLink className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setCompact((c) => !c)}
                title={compact ? 'Expand widget' : 'Compact widget'}
                aria-label="Toggle compact widget"
                className="w-6 h-6 flex items-center justify-center text-[#8a8880] hover:text-[#eeede6] cursor-pointer"
              >
                {compact ? <Maximize2 className="w-3 h-3" /> : <Minimize2 className="w-3 h-3" />}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close floating widget"
                className="w-6 h-6 flex items-center justify-center text-[#8a8880] hover:text-[#eeede6] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Main Widget Body */}
          <div className="p-3 space-y-2.5">
            <div className="flex items-center gap-3">
              <div className="relative w-12 h-12 shrink-0 border border-[#2a2a2a] bg-[#121212] overflow-hidden">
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
                <div className="text-xs font-medium text-[#eeede6] truncate">{track.title}</div>
                <div className="font-mono text-[10px] text-[#8a8880] truncate">{track.artist}</div>
                <div className="font-mono text-[9px] text-[#ff7a49] tabular-nums mt-0.5">
                  {formatCodecBadge(track, qualityMode)} · {formatTime(currentTime)}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={onPrev}
                  aria-label="Widget previous track"
                  className="w-7 h-7 flex items-center justify-center text-[#c9c7bf] hover:text-[#eeede6] cursor-pointer"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label="Widget play pause"
                  className="w-8 h-8 flex items-center justify-center bg-[var(--kova-signal)] text-[#050505] cursor-pointer"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current ml-0.5" />}
                </button>
                <button
                  type="button"
                  onClick={onNext}
                  aria-label="Widget next track"
                  className="w-7 h-7 flex items-center justify-center text-[#c9c7bf] hover:text-[#eeede6] cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {!compact && (
              <>
                {/* Mini 10-bar OLED FFT Spectrum */}
                <div className="h-5 px-2 py-1 bg-[#050505] border border-[#1f1f1f] flex items-end gap-1">
                  {spectrum.slice(0, 12).map((lvl, idx) => (
                    <span
                      key={idx}
                      className="flex-1 bg-[var(--kova-signal)] transition-[height] duration-75"
                      style={{ height: `${Math.max(14, Math.round(lvl * 100))}%`, opacity: isPlaying ? 0.95 : 0.35 }}
                    />
                  ))}
                </div>

                {/* Live Synced Lyric Line inside Widget */}
                <button
                  type="button"
                  onClick={onOpenLyrics}
                  className="w-full text-left px-2.5 py-1.5 border border-[#222222] bg-[#0e0e0e] hover:border-[var(--kova-signal)] transition flex items-center gap-2 cursor-pointer"
                >
                  <Mic2 className="w-3 h-3 text-[var(--kova-signal)] shrink-0" />
                  <span className="font-mono text-[10px] text-[#c9c7bf] truncate">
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
