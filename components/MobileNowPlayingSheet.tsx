'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronDown,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Heart,
  Download,
  CheckCircle2,
  SlidersHorizontal,
  Mic2,
  Disc3,
  Loader2,
  ListPlus,
} from 'lucide-react';
import type { LyricLine, QualityMode, Track } from '@/lib/types';
import { formatCodecBadge, formatTime } from '@/lib/audio-utils';
import { AlbumArt } from './AlbumArt';
import { SquareWaveBackdrop } from './SquareWaveBackdrop';

interface MobileNowPlayingSheetProps {
  open: boolean;
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  durationSec: number;
  activeSourceLabel?: string | null;
  spectrum?: number[];
  getSpectrum?: (cols: number) => number[];
  shuffle: boolean;
  repeat: 'off' | 'all' | 'one';
  qualityMode: QualityMode;
  lyricLines: LyricLine[];
  activeLyricIndex: number;
  lyricsLoading: boolean;
  lyricSourceLabel: string;
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleQuality: () => void;
  onToggleLike: (id: string) => void;
  onToggleOffline: (track: Track) => void;
  onOpenEq: () => void;
  onOpenLyricsEditor: () => void;
  inPlaylist?: boolean;
  onAddToPlaylist?: (track: Track) => void;
}

export function MobileNowPlayingSheet({
  open,
  track,
  isPlaying,
  currentTime,
  durationSec,
  activeSourceLabel,
  spectrum = [],
  getSpectrum,
  shuffle,
  repeat,
  qualityMode,
  lyricLines,
  activeLyricIndex,
  lyricsLoading,
  lyricSourceLabel,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onToggleShuffle,
  onCycleRepeat,
  onToggleQuality,
  onToggleLike,
  onToggleOffline,
  onOpenEq,
  onOpenLyricsEditor,
  inPlaylist = true,
  onAddToPlaylist,
}: MobileNowPlayingSheetProps) {
  const [mode, setMode] = useState<'song' | 'lyrics'>('song');
  const activeLineRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (open && mode === 'lyrics' && activeLineRef.current) {
      activeLineRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLyricIndex, mode, open]);

  const effectiveDuration = Math.max(1, durationSec || track?.durationSec || 1);
  const currentLine = activeLyricIndex >= 0 ? lyricLines[activeLyricIndex]?.text : '';
  const nextLine = activeLyricIndex >= 0 ? lyricLines[activeLyricIndex + 1]?.text : '';

  return (
    <AnimatePresence>
      {open && track && (
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', stiffness: 320, damping: 32 }}
          data-testid="mobile-now-playing-sheet"
          className="fixed inset-0 z-50 bg-[#08080c] text-[#eeede6] flex flex-col overflow-hidden"
        >
          {/* Ambient Radial Vignette Backdrop */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 50% 24%, var(--kova-glow-a), transparent 56%), linear-gradient(180deg, rgba(12,12,18,0.88) 0%, #060609 100%)',
            }}
          />

          {/* Grab Handle + Top Controls */}
          <div className="relative z-30 px-5 pt-3 pb-2 shrink-0 bg-[#08080c]/90">
            <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-3" />
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onClose}
                aria-label="Close now playing sheet"
                className="w-11 h-11 rounded-2xl flex items-center justify-center bg-white/10 border border-white/15 text-[#eeede6] active:scale-95 transition cursor-pointer"
              >
                <ChevronDown className="w-5 h-5" />
              </button>

              {/* Mode Switcher: Now Playing (Song Cover) | Lyrics */}
              <div className="flex items-center gap-1 p-1 rounded-2xl bg-white/10 border border-white/15">
                <button
                  type="button"
                  onClick={() => setMode('song')}
                  className={`h-8 px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                    mode === 'song' ? 'bg-[var(--kova-signal)] text-[#050505]' : 'text-[#c9c7bf]'
                  }`}
                >
                  <Disc3 className="w-3.5 h-3.5" />
                  Now Playing
                </button>
                <button
                  type="button"
                  data-testid="mobile-sheet-lyrics-tab"
                  onClick={() => setMode('lyrics')}
                  className={`h-8 px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                    mode === 'lyrics' ? 'bg-[var(--kova-signal)] text-[#050505]' : 'text-[#c9c7bf]'
                  }`}
                >
                  <Mic2 className="w-3.5 h-3.5" />
                  Lyrics
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenEq();
                }}
                aria-label="Open DSP Equalizer"
                className="w-11 h-11 rounded-2xl flex items-center justify-center bg-white/10 border border-white/15 text-[#eeede6] active:scale-95 transition cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Middle Stage: Crisp High-Res Song Cover OR Full-Screen Synced Lyrics */}
          <div className="relative z-10 flex-1 min-h-0 overflow-y-auto px-5 py-2 flex flex-col justify-center">
            {mode === 'song' ? (
              <div className="flex flex-col items-center justify-center gap-3.5 max-w-md w-full mx-auto">
                {/* High-Res Song Cover Artwork (Covers Only — Zero Video Players) */}
                <motion.div
                  animate={{ scale: isPlaying ? 1 : 0.94 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                  data-testid="mobile-sheet-cover-art"
                  className="relative w-full max-w-[min(240px,30dvh)] aspect-square overflow-hidden rounded-3xl shrink-0 border border-white/15 bg-[#12121a] shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
                >
                  <AlbumArt
                    src={track.coverUrl}
                    alt={`${track.title} by ${track.artist}`}
                    sizes="240px"
                    priority
                  />
                  {isPlaying && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-3xl ring-1 ring-inset ring-[var(--kova-signal)]/40"
                    />
                  )}
                </motion.div>

                {/* Track Info + Like */}
                <div className="w-full flex items-center justify-between gap-3 pt-0.5">
                  <div className="min-w-0">
                    <h2 className="text-xl font-bold text-[#eeede6] truncate leading-tight">
                      {track.title}
                    </h2>
                    <p className="text-sm text-[#a6a49c] truncate mt-0.5">{track.artist}</p>
                    <p className="font-mono text-[10px] text-[var(--kova-signal-text)] mt-1 tabular-nums truncate">
                      {activeSourceLabel ? `${activeSourceLabel} · ` : 'Full Song · '}
                      {formatCodecBadge(track, qualityMode)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {!inPlaylist && onAddToPlaylist && (
                      <button
                        type="button"
                        data-testid="mobile-sheet-add-to-playlist-btn"
                        onClick={() => onAddToPlaylist(track)}
                        aria-label="Add song to playlist"
                        className="h-11 px-3 rounded-2xl flex items-center justify-center gap-1.5 bg-[var(--kova-signal)] text-[#050505] font-mono text-[11px] font-semibold uppercase active:scale-95 transition cursor-pointer"
                      >
                        <ListPlus className="w-4 h-4" />
                        <span>Add</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onToggleLike(track.id)}
                      aria-label="Toggle favorite"
                      className="w-11 h-11 rounded-2xl flex items-center justify-center bg-white/8 border border-white/10 shrink-0 active:scale-90 transition cursor-pointer"
                    >
                      <Heart
                        className={`w-5 h-5 ${
                          track.liked ? 'fill-[var(--kova-signal)] text-[var(--kova-signal)]' : 'text-[#c9c7bf]'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Synced Lyrics Preview Card */}
                <button
                  type="button"
                  data-testid="mobile-sheet-lyrics-teaser"
                  onClick={() => setMode('lyrics')}
                  className="w-full text-left rounded-2xl bg-[#14141d]/90 border border-white/12 px-4 py-2.5 space-y-1 active:scale-[0.98] transition cursor-pointer"
                >
                  <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-signal-text)]">
                    <span className="flex items-center gap-1.5">
                      <Mic2 className="w-3 h-3" />
                      {lyricsLoading ? 'Loading Lyrics...' : lyricSourceLabel || 'Lyrics'}
                    </span>
                    <span className="text-[#9b9990]">Tap for full</span>
                  </div>
                  {lyricsLoading ? (
                    <div className="flex items-center gap-2 text-xs text-[#a6a49c]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--kova-signal)]" />
                      <span>Fetching real lyrics...</span>
                    </div>
                  ) : lyricLines.length > 0 ? (
                    <>
                      <div className="text-sm font-medium text-white truncate">
                        {currentLine || lyricLines[0]?.text}
                      </div>
                      {(nextLine || lyricLines[1]?.text) && (
                        <div className="text-xs text-[#9b9990] truncate">
                          {nextLine || lyricLines[1]?.text}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="text-xs text-[#9b9990]">No lyrics available for this track</div>
                  )}
                </button>
              </div>
            ) : (
              /* Full-Screen Real Synced Karaoke Lyrics inside Mobile Sheet */
              <div className="flex-1 min-h-0 flex flex-col max-w-md w-full mx-auto py-2">
                <div className="flex items-center justify-between pb-3 border-b border-white/10 shrink-0">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">{track.title}</div>
                    <div className="text-xs text-[#9b9990] truncate">
                      {track.artist} · {lyricSourceLabel || 'Lyrics'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenLyricsEditor();
                    }}
                    className="h-8 px-3 rounded-xl bg-white/8 border border-white/10 font-mono text-[10px] uppercase text-[#c9c7bf] cursor-pointer shrink-0"
                  >
                    Edit LRC
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto py-4 space-y-2">
                  {lyricsLoading ? (
                    <div className="py-16 flex flex-col items-center justify-center gap-2 text-sm text-[#9b9990]">
                      <Loader2 className="w-6 h-6 animate-spin text-[var(--kova-signal)]" />
                      <span>Fetching real synced lyrics...</span>
                    </div>
                  ) : lyricLines.length === 0 ? (
                    <div className="py-16 text-center space-y-3">
                      <p className="text-sm text-[#9b9990]">No lyrics found for this track.</p>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenLyricsEditor();
                        }}
                        className="h-10 px-4 rounded-xl bg-white/10 text-xs font-medium text-white cursor-pointer"
                      >
                        Paste Custom .LRC
                      </button>
                    </div>
                  ) : (
                    lyricLines.map((line, idx) => {
                      const active = idx === activeLyricIndex;
                      const past = idx < activeLyricIndex;
                      return (
                        <button
                          key={`${line.timeSec}-${idx}`}
                          ref={active ? activeLineRef : undefined}
                          type="button"
                          onClick={() => onSeek(line.timeSec)}
                          className={`w-full text-left px-3 py-2.5 rounded-2xl transition-all cursor-pointer ${
                            active
                              ? 'bg-white/12 text-white text-xl font-semibold'
                              : past
                                ? 'text-white/40 text-base'
                                : 'text-white/70 text-base hover:text-white'
                          }`}
                        >
                          {line.text}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Bottom Docked Frosted-Surface Transport Controls with Small-Square Wave Backdrop */}
          <div className="relative z-20 mx-auto w-[calc(100%-2rem)] max-w-md mb-[max(1rem,env(safe-area-inset-bottom))] rounded-3xl border border-white/15 bg-[#0e0e16]/94 shadow-[0_18px_48px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.14)] px-5 py-3.5 space-y-3 shrink-0 overflow-hidden">
            <SquareWaveBackdrop
              spectrum={spectrum}
              getSpectrum={getSpectrum}
              isPlaying={isPlaying}
              cols={34}
              rows={5}
              className="absolute inset-0 px-3 py-2 opacity-80"
            />

            {currentLine && (
              <div className="relative z-10 min-h-[30px] flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#181823]/92 border border-white/12">
                <Mic2 className="w-3 h-3 text-[var(--kova-signal)] shrink-0" />
                <div className="min-w-0 flex-1 overflow-hidden">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={currentLine}
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -5 }}
                      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                      className="text-xs font-medium text-white truncate leading-snug"
                    >
                      {currentLine}
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
            )}

            <div className="relative z-10 space-y-1.5 pt-0.5">
              <input
                type="range"
                min={0}
                max={effectiveDuration}
                value={Math.min(effectiveDuration, currentTime)}
                onChange={(e) => onSeek(Number(e.target.value))}
                aria-label="Seek full song timeline"
                style={{ accentColor: 'var(--kova-signal)' }}
                className="w-full cursor-pointer h-1.5"
              />
              <div className="flex justify-between font-mono text-[11px] text-[#c9c7bf] tabular-nums">
                <span>{formatTime(currentTime)}</span>
                <span>{formatTime(effectiveDuration)}</span>
              </div>
            </div>

            <div className="relative z-10 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onToggleShuffle}
                aria-label="Toggle shuffle"
                className={`w-11 h-11 rounded-2xl flex items-center justify-center transition cursor-pointer ${
                  shuffle ? 'text-[var(--kova-signal)] bg-[var(--kova-signal)]/18' : 'text-[#c9c7bf]'
                }`}
              >
                <Shuffle className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={onPrev}
                aria-label="Previous track"
                className="w-12 h-12 rounded-2xl flex items-center justify-center text-white active:scale-90 transition cursor-pointer"
              >
                <SkipBack className="w-6 h-6 fill-current" />
              </button>
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="w-15 h-15 rounded-full bg-[var(--kova-signal)] text-[#050505] flex items-center justify-center shadow-xl active:scale-95 transition cursor-pointer"
              >
                {isPlaying ? <Pause className="w-7 h-7 fill-current" /> : <Play className="w-7 h-7 fill-current ml-0.5" />}
              </button>
              <button
                type="button"
                onClick={onNext}
                aria-label="Next track"
                className="w-12 h-12 rounded-2xl flex items-center justify-center text-white active:scale-90 transition cursor-pointer"
              >
                <SkipForward className="w-6 h-6 fill-current" />
              </button>
              <button
                type="button"
                onClick={onCycleRepeat}
                aria-label={`Repeat mode: ${repeat}`}
                className={`relative w-11 h-11 rounded-2xl flex items-center justify-center transition cursor-pointer ${
                  repeat !== 'off' ? 'text-[var(--kova-signal)] bg-[var(--kova-signal)]/18' : 'text-[#c9c7bf]'
                }`}
              >
                <Repeat className="w-5 h-5" />
                {repeat === 'one' && (
                  <span className="absolute top-1.5 right-1.5 font-mono text-[9px] font-bold text-[var(--kova-signal)]">
                    1
                  </span>
                )}
              </button>
            </div>

            <div className="relative z-10 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onToggleQuality}
                className="h-10 rounded-2xl border border-white/15 bg-white/10 font-mono text-[11px] uppercase tracking-[0.08em] text-[#eeede6] active:scale-[0.98] transition cursor-pointer"
              >
                {qualityMode === 'original' ? 'HiFi 24-Bit' : qualityMode.replace('_', ' ')}
              </button>
              <button
                type="button"
                onClick={() => onToggleOffline(track)}
                className={`h-10 rounded-2xl border font-mono text-[11px] uppercase tracking-[0.08em] inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition cursor-pointer ${
                  track.offlineCached
                    ? 'border-[var(--kova-signal)]/60 text-[var(--kova-signal-text)] bg-[var(--kova-signal)]/18'
                    : 'border-white/15 text-[#c9c7bf] bg-white/10'
                }`}
              >
                {track.offlineCached ? <CheckCircle2 className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                {track.offlineCached ? 'Offline Ready' : 'Save Offline'}
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
