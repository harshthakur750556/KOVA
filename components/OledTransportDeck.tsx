'use client';

import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Volume2,
  VolumeX,
  SlidersHorizontal,
  Heart,
  ChevronUp,
  Mic2,
  PictureInPicture2,
  MoonStar,
  PanelRight,
  ListPlus,
} from 'lucide-react';
import type { QualityMode, Track } from '@/lib/types';
import { formatCodecBadge, formatTime } from '@/lib/audio-utils';
import { AlbumArt } from './AlbumArt';
import { SquareWaveBackdrop } from './SquareWaveBackdrop';

interface OledTransportDeckProps {
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  durationSec: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: 'off' | 'all' | 'one';
  qualityMode: QualityMode;
  spectrum: number[];
  getSpectrum?: (cols: number) => number[];
  eqOpen: boolean;
  lyricsOpen: boolean;
  widgetOpen: boolean;
  dockOpen: boolean;
  activeLyric: string;
  nextLyric?: string;
  sleepRemainingSec: number | null;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleQuality: () => void;
  onToggleEq: () => void;
  onToggleLyrics: () => void;
  onToggleWidget: () => void;
  onToggleDock: () => void;
  onToggleLike: (id: string) => void;
  onOpenMobileSheet: () => void;
  inPlaylist?: boolean;
  onAddToPlaylist?: (track: Track) => void;
}

export function OledTransportDeck({
  track,
  isPlaying,
  currentTime,
  durationSec,
  volume,
  muted,
  shuffle,
  repeat,
  qualityMode,
  spectrum,
  getSpectrum,
  eqOpen,
  lyricsOpen,
  widgetOpen,
  dockOpen,
  activeLyric,
  nextLyric = '',
  sleepRemainingSec,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onToggleQuality,
  onToggleEq,
  onToggleLyrics,
  onToggleWidget,
  onToggleDock,
  onToggleLike,
  onOpenMobileSheet,
  inPlaylist = true,
  onAddToPlaylist,
}: OledTransportDeckProps) {
  const duration = Math.max(1, durationSec || track?.durationSec || 1);
  const pct = Math.max(0, Math.min(100, (currentTime / duration) * 100));

  const qualityLabel =
    qualityMode === 'original'
      ? 'HIFI 24/96'
      : qualityMode === 'lossless_16'
        ? 'CD 16/44'
        : qualityMode === 'high_320'
          ? '320K'
          : 'SAVER';

  return (
    <footer
      data-testid="oled-transport-deck"
      className="hidden lg:block relative overflow-hidden shrink-0 border-t border-black/[0.08] dark:border-white/[0.12] bg-white/94 dark:bg-[#0b0b12]/94 text-[var(--kova-text)] shadow-[0_-10px_32px_rgba(0,0,0,0.06),inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-[0_-14px_40px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.09)] select-none z-30"
      aria-label="Glass Audio Transport Deck"
    >
      {/* Expressive Animated Live Lyrics Ribbon on Controller */}
      {track && (activeLyric || sleepRemainingSec !== null) && (
        <div
          data-testid="controller-lyrics-ribbon"
          className="relative z-10 flex items-center justify-between gap-4 px-5 py-1.5 bg-gradient-to-r from-black/[0.03] via-white/75 to-black/[0.03] dark:from-white/[0.03] dark:via-white/[0.07] dark:to-white/[0.03] border-b border-black/[0.06] dark:border-white/[0.09]"
        >
          {activeLyric ? (
            <button
              type="button"
              onClick={onToggleLyrics}
              data-testid="inline-lyric-preview"
              className="flex items-center gap-2.5 min-w-0 flex-1 text-left group cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--kova-signal)]/14 border border-[var(--kova-signal)]/30 shrink-0">
                <Mic2 className="w-3 h-3 text-[var(--kova-signal)]" />
                {isPlaying && (
                  <span className="inline-flex items-end gap-[2px] h-2.5" aria-hidden="true">
                    <span className="w-[2px] h-1.5 bg-[var(--kova-signal)] rounded-full animate-pulse" />
                    <span className="w-[2px] h-2.5 bg-[var(--kova-signal)] rounded-full animate-pulse [animation-delay:140ms]" />
                    <span className="w-[2px] h-1 bg-[var(--kova-signal)] rounded-full animate-pulse [animation-delay:260ms]" />
                  </span>
                )}
              </span>

              <div className="min-w-0 flex-1 overflow-hidden flex items-baseline gap-3">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={activeLyric}
                    initial={{ opacity: 0, y: 7, filter: 'blur(3px)' }}
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                    exit={{ opacity: 0, y: -7, filter: 'blur(3px)' }}
                    transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                    className="text-xs font-medium tracking-[0.01em] text-[var(--kova-text)] group-hover:text-[var(--kova-signal)] transition-colors truncate block"
                  >
                    {activeLyric}
                  </motion.span>
                </AnimatePresence>
                {nextLyric && (
                  <span className="hidden xl:inline text-[11px] text-[var(--kova-muted)]/75 truncate shrink-0 max-w-[34%]">
                    · {nextLyric}
                  </span>
                )}
              </div>
            </button>
          ) : (
            <span />
          )}

          {sleepRemainingSec !== null && (
            <span className="font-mono text-[10px] text-[var(--kova-signal-text)] tabular-nums inline-flex items-center gap-1 shrink-0">
              <MoonStar className="w-3 h-3" />
              SLEEP {formatTime(sleepRemainingSec)}
            </span>
          )}
        </div>
      )}

      {/* Scrub bar */}
      <div
        className="relative z-10 h-1.5 w-full bg-black/[0.08] dark:bg-white/[0.1] cursor-pointer group"
        onClick={(e) => {
          if (!track) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
          onSeek(ratio * duration);
        }}
      >
        <div
          className="h-full bg-[var(--kova-signal)] shadow-[0_0_8px_var(--kova-signal)] transition-[width] duration-150"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Main Transport Surface with Small-Square Background Wave */}
      <div className="relative px-5 h-[78px] flex items-center justify-between gap-3 overflow-hidden">
        <SquareWaveBackdrop
          spectrum={spectrum}
          getSpectrum={getSpectrum}
          isPlaying={isPlaying}
          cols={52}
          rows={7}
          className="absolute inset-0 px-5 py-1.5 opacity-90"
        />

        {/* Left: Cover + Track Info */}
        <div className="relative z-10 flex items-center gap-3 min-w-0 w-[270px]">
          {track ? (
            <>
              <button
                type="button"
                onClick={onOpenMobileSheet}
                className="relative w-12 h-12 rounded-xl shrink-0 border border-black/[0.1] dark:border-white/[0.14] overflow-hidden bg-[var(--kova-surface-alt)] shadow-md cursor-pointer"
                aria-label="Open full-screen now playing view"
              >
                <AlbumArt src={track.coverUrl} alt={`${track.album} cover`} sizes="48px" />
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenMobileSheet}
                    className="text-sm font-medium text-[var(--kova-text)] truncate hover:text-[var(--kova-signal)] transition text-left cursor-pointer"
                  >
                    {track.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleLike(track.id)}
                    aria-label={track.liked ? 'Remove from favorites' : 'Add to favorites'}
                    className="hidden sm:inline-flex text-[var(--kova-muted)] hover:text-[var(--kova-signal)] transition cursor-pointer shrink-0"
                  >
                    <Heart className={`w-3.5 h-3.5 ${track.liked ? 'fill-[var(--kova-signal)] text-[var(--kova-signal)]' : ''}`} />
                  </button>
                  {!inPlaylist && onAddToPlaylist && (
                    <button
                      type="button"
                      data-testid="deck-add-to-playlist-btn"
                      onClick={() => onAddToPlaylist(track)}
                      aria-label="Add playing song to playlist"
                      title="Add to playlist"
                      className="hidden sm:inline-flex text-[var(--kova-signal-text)] hover:text-[var(--kova-signal)] transition cursor-pointer shrink-0"
                    >
                      <ListPlus className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2 mt-0.5 font-mono text-[10px] text-[var(--kova-muted)] truncate">
                  <span className="truncate">{track.artist}</span>
                  <span className="opacity-40">/</span>
                  <span className="text-[var(--kova-signal-text)] uppercase shrink-0 tabular-nums">
                    {formatCodecBadge(track, qualityMode)}
                  </span>
                </div>
              </div>
            </>
          ) : (
            <div className="font-mono text-xs text-[var(--kova-muted)]">LOADING LIVE CATALOG...</div>
          )}
        </div>

        {/* Center: Glass Transport + OLED Spectrum Pill */}
        <div className="relative z-10 flex items-center gap-3 sm:gap-5">
          <div className="flex items-center gap-1.5 sm:gap-2 px-2.5 py-1.5 rounded-2xl border border-black/[0.08] dark:border-white/[0.12] bg-white/85 dark:bg-[#14141d]/90 shadow-sm">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label="Toggle smart shuffle"
              className={`hidden md:inline-flex w-8 h-8 rounded-lg items-center justify-center transition cursor-pointer ${
                shuffle ? 'text-[var(--kova-signal)] bg-[var(--kova-signal)]/12' : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
              }`}
            >
              <Shuffle className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous track"
              className="hidden sm:inline-flex w-8 h-8 rounded-lg items-center justify-center text-[var(--kova-text)]/80 hover:text-[var(--kova-text)] transition cursor-pointer"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-testid="play-pause-btn"
              data-playing={isPlaying ? 'true' : 'false'}
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause playback' : 'Start playback'}
              className="w-10 h-10 rounded-full flex items-center justify-center bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-[0_6px_18px_rgba(0,0,0,0.28)] hover:brightness-110 active:scale-95 transition cursor-pointer shrink-0"
            >
              {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
            </button>
            <button
              type="button"
              onClick={onNext}
              aria-label="Next track"
              className="w-8 h-8 rounded-lg items-center justify-center flex text-[var(--kova-text)]/80 hover:text-[var(--kova-text)] transition cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onCycleRepeat}
              aria-label={`Repeat mode: ${repeat}`}
              className={`hidden md:inline-flex w-8 h-8 rounded-lg items-center justify-center transition cursor-pointer relative ${
                repeat !== 'off' ? 'text-[var(--kova-signal)] bg-[var(--kova-signal)]/12' : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
              {repeat === 'one' && (
                <span className="absolute top-0.5 right-0.5 font-mono text-[8px] font-bold text-[var(--kova-signal)]">1</span>
              )}
            </button>
          </div>

          <div className="hidden xl:flex items-center gap-3 px-3 py-1.5 rounded-xl border border-black/[0.08] dark:border-white/[0.12] bg-white/85 dark:bg-[#14141d]/90">
            <span className="font-mono text-[11px] tabular-nums text-[var(--kova-text)] w-9 text-right">
              {formatTime(currentTime)}
            </span>
            <div className="flex items-end gap-[3px] h-5 w-[72px]" aria-hidden="true">
              {spectrum.map((lvl, idx) => (
                <span
                  key={idx}
                  className="w-[3px] rounded-t-[1px] bg-[var(--kova-signal)] transition-[height] duration-75"
                  style={{ height: `${Math.max(12, Math.round(lvl * 100))}%`, opacity: isPlaying ? 0.95 : 0.3 }}
                />
              ))}
            </div>
            <span className="font-mono text-[11px] tabular-nums text-[var(--kova-muted)] w-9">
              {track ? formatTime(duration) : '0:00'}
            </span>
          </div>
        </div>

        {/* Right: Glass Quality + Lyrics + Widget + Studio + Volume + Dock */}
        <div className="relative z-10 flex items-center gap-1.5 sm:gap-2 lg:w-[320px] justify-end">
          <button
            type="button"
            data-testid="quality-toggle"
            onClick={onToggleQuality}
            title="Cycle audio quality tier"
            className="hidden md:inline-flex h-8 px-2.5 rounded-lg border border-black/[0.09] dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.08] hover:border-[var(--kova-signal)] font-mono text-[10px] text-[var(--kova-signal-text)] uppercase items-center transition cursor-pointer whitespace-nowrap"
          >
            {qualityLabel}
          </button>

          <button
            type="button"
            data-testid="lyrics-btn"
            onClick={onToggleLyrics}
            aria-label="Toggle synchronized lyrics preview"
            title="Synced Lyrics (L)"
            className={`w-8 h-8 rounded-lg flex items-center justify-center border transition cursor-pointer ${
              lyricsOpen
                ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                : 'border-black/[0.09] dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.08] text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
            }`}
          >
            <Mic2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            data-testid="widget-btn"
            onClick={onToggleWidget}
            aria-label="Toggle floating mini-player widget"
            title="Floating Mini-Widget (W)"
            className={`hidden sm:inline-flex w-8 h-8 rounded-lg items-center justify-center border transition cursor-pointer ${
              widgetOpen
                ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                : 'border-black/[0.09] dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.08] text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
            }`}
          >
            <PictureInPicture2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            data-testid="eq-drawer-btn"
            onClick={onToggleEq}
            aria-label="Toggle Platinum Audio Studio and DSP EQ"
            title="Platinum Audio Studio & EQ (E)"
            className={`w-8 h-8 rounded-lg flex items-center justify-center border transition cursor-pointer ${
              eqOpen
                ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                : 'border-black/[0.09] dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.08] text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>

          <div className="hidden xl:flex items-center gap-1.5 pl-1">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition cursor-pointer"
            >
              {muted || volume === 0 ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={muted ? 0 : volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              aria-label="Master output volume"
              style={{ accentColor: 'var(--kova-signal)' }}
              className="w-14 cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={onToggleDock}
            aria-label="Toggle Right Studio Dock"
            title="Toggle Right Studio Dock"
            className={`hidden xl:inline-flex w-8 h-8 rounded-lg items-center justify-center border transition cursor-pointer ${
              dockOpen
                ? 'border-[var(--kova-signal)]/60 bg-[var(--kova-signal)]/12 text-[var(--kova-signal-text)]'
                : 'border-black/[0.09] dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.08] text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
            }`}
          >
            <PanelRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onOpenMobileSheet}
            aria-label="Expand mobile player"
            className="sm:hidden w-8 h-8 rounded-lg flex items-center justify-center border border-black/[0.09] dark:border-white/[0.12] text-[var(--kova-muted)] cursor-pointer"
          >
            <ChevronUp className="w-4 h-4" />
          </button>
        </div>
      </div>
    </footer>
  );
}
