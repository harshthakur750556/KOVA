'use client';

import React from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronDown,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Heart,
  HardDriveDownload,
  SlidersHorizontal,
  Mic2,
} from 'lucide-react';
import type { QualityMode, Track } from '@/lib/types';
import { formatCodecBadge, formatTime } from '@/lib/audio-utils';

interface MobileNowPlayingSheetProps {
  open: boolean;
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  qualityMode: QualityMode;
  spectrum: number[];
  activeLyric: string;
  nextLyric: string;
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onToggleQuality: () => void;
  onToggleLike: (id: string) => void;
  onToggleOffline: (track: Track) => void;
  onOpenEq: () => void;
  onOpenLyrics: () => void;
}

export function MobileNowPlayingSheet({
  open,
  track,
  isPlaying,
  currentTime,
  qualityMode,
  spectrum,
  activeLyric,
  nextLyric,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onToggleQuality,
  onToggleLike,
  onToggleOffline,
  onOpenEq,
  onOpenLyrics,
}: MobileNowPlayingSheetProps) {
  return (
    <AnimatePresence>
      {open && track && (
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-50 bg-[#050505] text-[#eeede6] flex flex-col justify-between p-5 overflow-y-auto"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[#222222] pb-3">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close now playing sheet"
              className="w-9 h-9 flex items-center justify-center border border-[#222222] text-[#eeede6] cursor-pointer"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
            <div className="text-center">
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#8a8880]">
                KOVA OLED DECK
              </div>
              <div className="font-mono text-[11px] text-[#ff7a49] tabular-nums">
                {formatCodecBadge(track, qualityMode)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenEq();
              }}
              aria-label="Open DSP Equalizer"
              className="w-9 h-9 flex items-center justify-center border border-[#222222] text-[#eeede6] cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>

          {/* Square Album Artwork */}
          <div className="my-4 mx-auto w-full max-w-[270px] aspect-square relative border border-[#222222] bg-[#111111]">
            <Image
              src={track.coverUrl}
              alt={`${track.album} artwork`}
              fill
              sizes="270px"
              referrerPolicy="no-referrer"
              className="object-cover"
            />
          </div>

          {/* Metadata + Live Lyrics Preview + 14-bar FFT Spectrum */}
          <div className="space-y-3.5 max-w-md w-full mx-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-shoulders text-3xl uppercase tracking-wide text-[#eeede6] truncate">
                  {track.title}
                </h2>
                <p className="font-mono text-xs text-[#8a8880] truncate">
                  {track.artist} · {track.album} ({track.year})
                </p>
              </div>
              <button
                type="button"
                onClick={() => onToggleLike(track.id)}
                aria-label="Toggle favorite"
                className="w-10 h-10 flex items-center justify-center border border-[#222222] shrink-0 cursor-pointer"
              >
                <Heart className={`w-4 h-4 ${track.liked ? 'fill-[#ff5a1f] text-[#ff5a1f]' : 'text-[#8a8880]'}`} />
              </button>
            </div>

            {/* Live Synced 2-Line Lyrics Preview Card */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenLyrics();
              }}
              className="w-full text-left border border-[#222222] bg-[#0c0c0c] p-3 space-y-1 hover:border-[#ff5a1f] transition cursor-pointer"
            >
              <div className="flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.16em] text-[#ff7a49]">
                <span className="flex items-center gap-1.5">
                  <Mic2 className="w-3 h-3" />
                  Live Lyrics Preview
                </span>
                <span>TAP TO EXPAND</span>
              </div>
              <div className="text-xs font-medium text-[#eeede6] truncate">
                {activeLyric || 'Tap to view synchronized studio lyrics'}
              </div>
              {nextLyric && (
                <div className="text-[11px] text-[#7c7a72] truncate">{nextLyric}</div>
              )}
            </button>

            {/* Spectrum */}
            <div className="h-9 px-3 py-1.5 border border-[#222222] bg-[#0a0a0a] flex items-end justify-between gap-1">
              {spectrum.map((lvl, idx) => (
                <span
                  key={idx}
                  className="flex-1 bg-[#ff5a1f] transition-[height] duration-75"
                  style={{ height: `${Math.max(12, Math.round(lvl * 100))}%`, opacity: isPlaying ? 0.95 : 0.35 }}
                />
              ))}
            </div>

            {/* Scrubber */}
            <div className="space-y-1">
              <input
                type="range"
                min={0}
                max={track.durationSec}
                value={Math.min(track.durationSec, currentTime)}
                onChange={(e) => onSeek(Number(e.target.value))}
                aria-label="Seek timeline"
                className="w-full accent-[#ff5a1f] cursor-pointer"
              />
              <div className="flex justify-between font-mono text-[11px] text-[#8a8880] tabular-nums">
                <span>{formatTime(currentTime)}</span>
                <span>{formatTime(track.durationSec)}</span>
              </div>
            </div>

            {/* Transport controls */}
            <div className="flex items-center justify-center gap-6 py-1">
              <button
                type="button"
                onClick={onPrev}
                aria-label="Previous track"
                className="w-12 h-12 flex items-center justify-center border border-[#222222] text-[#eeede6] cursor-pointer"
              >
                <SkipBack className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="w-14 h-14 flex items-center justify-center bg-[#ff5a1f] text-[#050505] cursor-pointer"
              >
                {isPlaying ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current ml-0.5" />}
              </button>
              <button
                type="button"
                onClick={onNext}
                aria-label="Next track"
                className="w-12 h-12 flex items-center justify-center border border-[#222222] text-[#eeede6] cursor-pointer"
              >
                <SkipForward className="w-5 h-5" />
              </button>
            </div>

            {/* Hardware switches */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={onToggleQuality}
                className="py-2.5 border border-[#222222] bg-[#0e0e0e] font-mono text-[11px] uppercase tracking-[0.12em] text-[#eeede6] cursor-pointer"
              >
                {qualityMode === 'original' ? 'BIT-PERFECT ORIG' : 'DATA SAVER 160K'}
              </button>
              <button
                type="button"
                onClick={() => onToggleOffline(track)}
                className={`py-2.5 border font-mono text-[11px] uppercase tracking-[0.12em] flex items-center justify-center gap-1.5 cursor-pointer ${
                  track.offlineCached
                    ? 'border-[#ff5a1f] text-[#ff7a49] bg-[#ff5a1f]/10'
                    : 'border-[#222222] text-[#8a8880] bg-[#0e0e0e]'
                }`}
              >
                <HardDriveDownload className="w-3.5 h-3.5" />
                {track.offlineCached ? 'OFFLINE READY' : 'CACHE OFFLINE'}
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
