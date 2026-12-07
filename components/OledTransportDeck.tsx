'use client';

import React from 'react';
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
  Film,
  PanelRight,
} from 'lucide-react';
import type { QualityMode, Track } from '@/lib/types';
import { formatCodecBadge, formatTime } from '@/lib/audio-utils';
import { AlbumArt } from './AlbumArt';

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
  eqOpen: boolean;
  lyricsOpen: boolean;
  widgetOpen: boolean;
  dockOpen: boolean;
  activeLyric: string;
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
  onWatchVideo: (track: Track) => void;
  onToggleLike: (id: string) => void;
  onOpenMobileSheet: () => void;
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
  eqOpen,
  lyricsOpen,
  widgetOpen,
  dockOpen,
  activeLyric,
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
  onWatchVideo,
  onToggleLike,
  onOpenMobileSheet,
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
      className="hidden lg:block shrink-0 bg-[var(--kova-disp)] text-[#eeede6] border-t border-[#222228] select-none z-30"
      aria-label="OLED Audio Transport Deck"
    >
      {/* Inline Live Synced Lyrics Strip */}
      {track && activeLyric && (
        <div className="flex items-center justify-between px-5 py-1 bg-[#060609] border-b border-[#1b1b21]">
          <button
            type="button"
            onClick={onToggleLyrics}
            data-testid="inline-lyric-preview"
            className="flex items-center gap-2 min-w-0 text-left hover:text-[#ff7a49] transition cursor-pointer"
          >
            <Mic2 className="w-3 h-3 text-[#ff5a1f] shrink-0" />
            <span className="font-mono text-[10px] text-[#c9c7bf] truncate">{activeLyric}</span>
          </button>
          {sleepRemainingSec !== null && (
            <span className="font-mono text-[10px] text-[#ff7a49] tabular-nums inline-flex items-center gap-1 shrink-0">
              <MoonStar className="w-3 h-3" />
              SLEEP {formatTime(sleepRemainingSec)}
            </span>
          )}
        </div>
      )}

      {/* Scrub bar */}
      <div
        className="relative h-1.5 w-full bg-[#1a1a20] cursor-pointer group"
        onClick={(e) => {
          if (!track) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
          onSeek(ratio * duration);
        }}
      >
        <div
          className="h-full bg-[#ff5a1f] transition-[width] duration-150"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="px-5 h-[76px] flex items-center justify-between gap-3">
        {/* Left: Cover + Track Info */}
        <div className="flex items-center gap-3 min-w-0 w-[270px]">
          {track ? (
            <>
              <button
                type="button"
                onClick={onOpenMobileSheet}
                className="relative w-12 h-12 rounded-xl shrink-0 border border-[#2a2a32] overflow-hidden bg-[#141418] cursor-pointer"
                aria-label="Open full-screen now playing view"
              >
                <AlbumArt src={track.coverUrl} alt={`${track.album} cover`} sizes="48px" />
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenMobileSheet}
                    className="text-sm font-medium text-[#eeede6] truncate hover:text-[#ff7a49] transition text-left cursor-pointer"
                  >
                    {track.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleLike(track.id)}
                    aria-label={track.liked ? 'Remove from favorites' : 'Add to favorites'}
                    className="hidden sm:inline-flex text-[#8a8880] hover:text-[#ff5a1f] transition cursor-pointer shrink-0"
                  >
                    <Heart className={`w-3.5 h-3.5 ${track.liked ? 'fill-[#ff5a1f] text-[#ff5a1f]' : ''}`} />
                  </button>
                </div>
                <div className="flex items-center gap-2 mt-0.5 font-mono text-[10px] text-[#8a8880] truncate">
                  <span className="truncate">{track.artist}</span>
                  <span className="text-[#3a3a42]">/</span>
                  <span className="text-[#ff7a49] uppercase shrink-0 tabular-nums">
                    {formatCodecBadge(track, qualityMode)}
                  </span>
                </div>
              </div>
            </>
          ) : (
            <div className="font-mono text-xs text-[#8a8880]">LOADING LIVE CATALOG...</div>
          )}
        </div>

        {/* Center: Transport + OLED Spectrum */}
        <div className="flex items-center gap-3 sm:gap-5">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label="Toggle smart shuffle"
              className={`hidden md:inline-flex w-8 h-8 rounded-lg items-center justify-center transition cursor-pointer ${
                shuffle ? 'text-[#ff5a1f] bg-[#ff5a1f]/10' : 'text-[#8a8880] hover:text-[#eeede6]'
              }`}
            >
              <Shuffle className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous track"
              className="hidden sm:inline-flex w-8 h-8 rounded-lg items-center justify-center text-[#c9c7bf] hover:text-[#eeede6] transition cursor-pointer"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-testid="play-pause-btn"
              data-playing={isPlaying ? 'true' : 'false'}
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause playback' : 'Start playback'}
              className="w-10 h-10 rounded-full flex items-center justify-center bg-[#ff5a1f] text-[#050505] hover:brightness-110 active:scale-95 transition cursor-pointer shrink-0"
            >
              {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
            </button>
            <button
              type="button"
              onClick={onNext}
              aria-label="Next track"
              className="w-8 h-8 rounded-lg items-center justify-center flex text-[#c9c7bf] hover:text-[#eeede6] transition cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onCycleRepeat}
              aria-label={`Repeat mode: ${repeat}`}
              className={`hidden md:inline-flex w-8 h-8 rounded-lg items-center justify-center transition cursor-pointer relative ${
                repeat !== 'off' ? 'text-[#ff5a1f] bg-[#ff5a1f]/10' : 'text-[#8a8880] hover:text-[#eeede6]'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
              {repeat === 'one' && (
                <span className="absolute top-0.5 right-0.5 font-mono text-[8px] font-bold text-[#ff5a1f]">1</span>
              )}
            </button>
          </div>

          <div className="hidden xl:flex items-center gap-3 px-3 py-1.5 rounded-lg border border-[#222228] bg-[#060609]">
            <span className="font-mono text-[11px] tabular-nums text-[#eeede6] w-9 text-right">
              {formatTime(currentTime)}
            </span>
            <div className="flex items-end gap-[3px] h-5 w-[72px]" aria-hidden="true">
              {spectrum.map((lvl, idx) => (
                <span
                  key={idx}
                  className="w-[3px] rounded-t-[1px] bg-[#ff5a1f] transition-[height] duration-75"
                  style={{ height: `${Math.max(12, Math.round(lvl * 100))}%`, opacity: isPlaying ? 0.95 : 0.3 }}
                />
              ))}
            </div>
            <span className="font-mono text-[11px] tabular-nums text-[#8a8880] w-9">
              {track ? formatTime(duration) : '0:00'}
            </span>
          </div>
        </div>

        {/* Right: Video + Quality + Lyrics + Widget + Studio + Volume + Dock */}
        <div className="flex items-center gap-1.5 sm:gap-2 lg:w-[360px] justify-end">
          {track && (
            <button
              type="button"
              data-testid="transport-video-btn"
              onClick={() => onWatchVideo(track)}
              aria-label="Watch official music video"
              title="Switch to Official Music Video"
              className="hidden sm:inline-flex h-8 px-2.5 rounded-lg border border-[#282830] bg-[#121218] text-[#eeede6] hover:border-[#ff5a1f] font-mono text-[10px] items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              <Film className="w-3.5 h-3.5 text-[#ff5a1f]" />
              <span className="hidden md:inline">Video</span>
            </button>
          )}

          <button
            type="button"
            data-testid="quality-toggle"
            onClick={onToggleQuality}
            title="Cycle audio quality tier"
            className="hidden md:inline-flex h-8 px-2.5 rounded-lg border border-[#282830] bg-[#0c0c10] hover:border-[#ff5a1f] font-mono text-[10px] text-[#ff7a49] uppercase items-center transition cursor-pointer whitespace-nowrap"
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
                ? 'border-[#ff5a1f] bg-[#ff5a1f] text-[#050505]'
                : 'border-[#26262e] text-[#c9c7bf] hover:text-[#eeede6]'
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
                ? 'border-[#ff5a1f] bg-[#ff5a1f] text-[#050505]'
                : 'border-[#26262e] text-[#c9c7bf] hover:text-[#eeede6]'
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
                ? 'border-[#ff5a1f] bg-[#ff5a1f] text-[#050505]'
                : 'border-[#26262e] text-[#c9c7bf] hover:text-[#eeede6]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>

          <div className="hidden xl:flex items-center gap-1.5 pl-1">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="text-[#8a8880] hover:text-[#eeede6] transition cursor-pointer"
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
              className="w-14 accent-[#ff5a1f] cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={onToggleDock}
            aria-label="Toggle Right Studio Dock"
            title="Toggle Right Studio Dock"
            className={`hidden xl:inline-flex w-8 h-8 rounded-lg items-center justify-center border transition cursor-pointer ${
              dockOpen
                ? 'border-[#ff5a1f]/60 bg-[#ff5a1f]/12 text-[#ff7a49]'
                : 'border-[#26262e] text-[#8a8880] hover:text-[#eeede6]'
            }`}
          >
            <PanelRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onOpenMobileSheet}
            aria-label="Expand mobile player"
            className="sm:hidden w-8 h-8 rounded-lg flex items-center justify-center border border-[#26262e] text-[#c9c7bf] cursor-pointer"
          >
            <ChevronUp className="w-4 h-4" />
          </button>
        </div>
      </div>
    </footer>
  );
}
