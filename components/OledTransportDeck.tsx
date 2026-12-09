'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Heart,
  ListMusic,
  ListPlus,
  Loader2,
  Mic2,
  PanelRight,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { LyricLine, Track } from '@/lib/types';
import { formatTime } from '@/lib/audio-utils';
import { getActiveLyricIndex } from '@/lib/lyrics-engine';
import { AlbumArt } from './AlbumArt';

interface OledTransportDeckProps {
  track: Track | null;
  isPlaying: boolean;
  isBuffering?: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: 'off' | 'all' | 'one';
  lyricsOpen: boolean;
  dockOpen: boolean;
  widgetOpen: boolean;
  queueCount: number;
  lyrics: LyricLine[];
  getAudioLevel?: () => number;
  getAudioBands?: (bars: number) => number[];
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (sec: number) => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleLike: (id: string) => void;
  onToggleLyrics: () => void;
  onToggleDock: () => void;
  onOpenQueue: () => void;
  onToggleWidget: () => void;
  onOpenPlaylistPicker: (track: Track) => void;
  onOpenArtist?: (artistName: string) => void;
}

const WAVE_BAR_COUNT = 24;
const IDLE_WAVE_BARS = Array.from({ length: WAVE_BAR_COUNT }, (_, i) => 0.16 + (i % 4) * 0.04);

export function OledTransportDeck({
  track,
  isPlaying,
  isBuffering = false,
  currentTime,
  duration,
  volume,
  muted,
  shuffle,
  repeat,
  lyricsOpen,
  dockOpen,
  widgetOpen,
  queueCount,
  lyrics,
  getAudioBands,
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onToggleLike,
  onToggleLyrics,
  onToggleDock,
  onOpenQueue,
  onToggleWidget,
  onOpenPlaylistPicker,
  onOpenArtist,
}: OledTransportDeckProps) {
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [waveBars, setWaveBars] = useState<number[]>(IDLE_WAVE_BARS);
  const getAudioBandsRef = useRef(getAudioBands);
  useEffect(() => {
    getAudioBandsRef.current = getAudioBands;
  }, [getAudioBands]);

  // Smooth audio-reactive live waveform bars synced to real audio engine output
  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let lastTs = 0;
    const loop = (ts: number) => {
      if (ts - lastTs >= 75) {
        lastTs = ts;
        const sampled = getAudioBandsRef.current?.(WAVE_BAR_COUNT);
        if (sampled && sampled.length === WAVE_BAR_COUNT) {
          setWaveBars(sampled.map((v) => Math.max(0.14, Math.min(1, v))));
        }
      }
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, [isPlaying]);

  const displayedWaveBars = isPlaying ? waveBars : IDLE_WAVE_BARS;

  const activeLyric = useMemo(() => {
    if (!lyrics.length) return '';
    const idx = getActiveLyricIndex(lyrics, currentTime);
    return lyrics[Math.max(0, idx)]?.text || '';
  }, [lyrics, currentTime]);

  const safeDuration = Math.max(1, duration || track?.durationSec || 1);
  const progressPct = Math.min(100, (currentTime / safeDuration) * 100);

  return (
    <footer
      data-testid="oled-transport-deck"
      className="hidden md:block shrink-0 px-3 pb-3 pt-1 z-30 select-none"
    >
      <div className="relative rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-deck)] backdrop-blur-2xl shadow-[0_18px_48px_rgba(0,0,0,0.28)] px-4 py-2.5">
        {/* Main 3-column Consumer Control Layout */}
        <div className="grid grid-cols-[minmax(210px,1fr)_minmax(340px,1.55fr)_minmax(210px,1fr)] items-center gap-4">
          {/* LEFT: Crisp Song Cover + Title/Artist + Like + Add to Playlist */}
          <div className="flex items-center gap-3 min-w-0">
            {track ? (
              <>
                <button
                  type="button"
                  onClick={onToggleDock}
                  aria-label="Toggle Now Playing Panel"
                  className="relative w-12 h-12 rounded-xl overflow-hidden border border-[var(--kova-glass-border)] shadow-md shrink-0 cursor-pointer group"
                >
                  <AlbumArt src={track.coverUrl} alt={track.title} sizes="48px" />
                </button>

                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-semibold text-[var(--kova-text)] truncate leading-snug">
                    {track.title}
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenArtist?.(track.artist)}
                    className="text-xs text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:underline truncate block max-w-full text-left cursor-pointer leading-snug"
                  >
                    {track.artist}
                  </button>
                  {activeLyric && (
                    <button
                      type="button"
                      onClick={onToggleLyrics}
                      className="mt-0.5 text-[11px] text-[var(--kova-signal-text)]/90 truncate block max-w-full text-left hover:underline cursor-pointer"
                    >
                      {activeLyric}
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleLike(track.id)}
                    aria-label={track.liked ? 'Unlike track' : 'Like track'}
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                      track.liked
                        ? 'text-rose-400 bg-rose-500/12'
                        : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-glass)]'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${track.liked ? 'fill-current' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenPlaylistPicker(track)}
                    aria-label="Add to playlist"
                    title="Add to Playlist"
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-glass)] transition cursor-pointer"
                  >
                    <ListPlus className="w-4 h-4" />
                  </button>
                </div>
              </>
            ) : (
              <div className="text-xs text-[var(--kova-muted)]">Select a song to start listening</div>
            )}
          </div>

          {/* CENTER: Tactile Playback Controls + Live Synced Progress Scrubber */}
          <div className="flex flex-col items-center gap-1.5 min-w-0">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onToggleShuffle}
                aria-label="Toggle Shuffle"
                title="Shuffle"
                className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                  shuffle
                    ? 'text-[var(--kova-signal)] bg-[var(--kova-signal)]/12'
                    : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                }`}
              >
                <Shuffle className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onPrev}
                aria-label="Previous Track"
                title="Previous (P)"
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--kova-text)] hover:bg-[var(--kova-glass)] active:scale-95 transition cursor-pointer"
              >
                <SkipBack className="w-4 h-4 fill-current" />
              </button>

              <button
                type="button"
                data-testid="play-pause-btn"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                title="Play / Pause (Space)"
                className="w-10 h-10 rounded-full bg-[var(--kova-signal)] text-[#050505] shadow-[0_6px_20px_rgba(0,0,0,0.28)] hover:brightness-105 active:scale-95 flex items-center justify-center transition cursor-pointer"
              >
                {isBuffering ? (
                  <Loader2 className="w-4.5 h-4.5 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-4.5 h-4.5 fill-current" />
                ) : (
                  <Play className="w-4.5 h-4.5 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={onNext}
                aria-label="Next Track"
                title="Next (N)"
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--kova-text)] hover:bg-[var(--kova-glass)] active:scale-95 transition cursor-pointer"
              >
                <SkipForward className="w-4 h-4 fill-current" />
              </button>

              <button
                type="button"
                onClick={onCycleRepeat}
                aria-label="Cycle Repeat Mode"
                title={`Repeat: ${repeat}`}
                className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                  repeat !== 'off'
                    ? 'text-[var(--kova-signal)] bg-[var(--kova-signal)]/12'
                    : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                }`}
              >
                {repeat === 'one' ? (
                  <Repeat1 className="w-4 h-4" />
                ) : (
                  <Repeat className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* Scrubber Row with Live Minimal Waveform */}
            <div className="w-full flex items-center gap-2.5">
              <span className="text-[11px] font-mono tabular-nums text-[var(--kova-muted)] w-9 text-right shrink-0">
                {formatTime(hoverTime ?? currentTime)}
              </span>

              <div
                className="relative flex-1 h-5 flex items-center group cursor-pointer"
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                  setHoverTime(pct * safeDuration);
                }}
                onMouseLeave={() => setHoverTime(null)}
              >
                {/* Live audio-synced waveform backdrop */}
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-3.5 flex items-center justify-between gap-[3px] px-0.5 pointer-events-none opacity-45"
                >
                  {displayedWaveBars.map((val, idx) => {
                    const barPct = (idx / (WAVE_BAR_COUNT - 1)) * 100;
                    const played = barPct <= progressPct;
                    return (
                      <span
                        key={idx}
                        className={`flex-1 rounded-full transition-all duration-100 ${
                          played ? 'bg-[var(--kova-signal)]' : 'bg-[var(--kova-muted)]/40'
                        }`}
                        style={{ height: `${Math.round(val * 100)}%` }}
                      />
                    );
                  })}
                </div>

                {/* Precision Scrubber Line */}
                <div className="relative w-full h-1 rounded-full bg-[var(--kova-glass-border)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--kova-signal)] rounded-full transition-[width] duration-150"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>

                <input
                  type="range"
                  min={0}
                  max={safeDuration}
                  step={0.5}
                  value={Math.min(currentTime, safeDuration)}
                  onChange={(e) => onSeek(Number(e.target.value))}
                  aria-label="Seek track progress"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>

              <span className="text-[11px] font-mono tabular-nums text-[var(--kova-muted)] w-9 shrink-0">
                {formatTime(safeDuration)}
              </span>
            </div>
          </div>

          {/* RIGHT: Lyrics, Scroll-to-Queue, Mini Widget, Volume, Panel Toggle (Zero Platinum Studio / EQ clutter) */}
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={onToggleLyrics}
              aria-label="Toggle Synced Lyrics"
              title="Lyrics (L)"
              className={`w-8 h-8 rounded-xl flex items-center justify-center transition cursor-pointer ${
                lyricsOpen
                  ? 'bg-[var(--kova-signal)]/16 text-[var(--kova-signal)]'
                  : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-glass)]'
              }`}
            >
              <Mic2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onOpenQueue}
              data-testid="deck-queue-btn"
              aria-label="Open Play Queue"
              title="Play Queue (below player controls)"
              className="relative h-8 px-2.5 rounded-xl flex items-center gap-1.5 text-xs font-medium text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-glass)] transition cursor-pointer"
            >
              <ListMusic className="w-4 h-4" />
              <span className="hidden lg:inline tabular-nums">{queueCount}</span>
            </button>

            <button
              type="button"
              onClick={onToggleWidget}
              aria-label="Toggle Floating Mini Player"
              title="Mini Player (W)"
              className={`w-8 h-8 rounded-xl flex items-center justify-center transition cursor-pointer ${
                widgetOpen
                  ? 'bg-[var(--kova-signal)]/16 text-[var(--kova-signal)]'
                  : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-glass)]'
              }`}
            >
              <PictureInPicture2 className="w-4 h-4" />
            </button>

            {/* Volume Control */}
            <div className="flex items-center gap-1.5 pl-1">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition cursor-pointer"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <div className="relative w-20 h-5 flex items-center">
                <div className="w-full h-1 rounded-full bg-[var(--kova-glass-border)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--kova-text)] rounded-full"
                    style={{ width: `${muted ? 0 : Math.round(volume * 100)}%` }}
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={muted ? 0 : volume}
                  onChange={(e) => onVolumeChange(Number(e.target.value))}
                  aria-label="Volume"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleDock}
              aria-label="Toggle Now Playing & Queue Sidebar"
              title="Now Playing & Queue"
              className={`hidden xl:flex w-8 h-8 rounded-xl items-center justify-center transition cursor-pointer ${
                dockOpen
                  ? 'bg-[var(--kova-signal)]/16 text-[var(--kova-signal)]'
                  : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-glass)]'
              }`}
            >
              <PanelRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
