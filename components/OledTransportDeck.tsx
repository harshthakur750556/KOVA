'use client';

import React, { useMemo, useState } from 'react';
import {
  Download,
  Heart,
  ListMusic,
  ListPlus,
  Loader2,
  Maximize2,
  Mic2,
  PanelRight,
  Pause,
  PictureInPicture2,
  Play,
  RadioReceiver,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AudioSourceConfig, AudioSourceId, LyricLine, Track } from '@/lib/types';
import { RepeatControlPopover } from './RepeatControlPopover';
import { formatRepeatBadge, type RepeatCount, type RepeatMode } from '@/lib/repeat-logic';
import type { AudioWaveFrame } from '@/lib/audio-wave';
import { formatTime } from '@/lib/audio-utils';
import { getActiveLyricIndex } from '@/lib/lyrics-engine';
import { AlbumArt } from './AlbumArt';
import { ArtistLinks } from './ArtistLinks';
import { TrackSourceSwitcher, type SourceAvailabilityStatus } from './TrackSourceSwitcher';
import { ControllerAudioWaveBg } from './ControllerAudioWaveBg';

interface OledTransportDeckProps {
  track: Track | null;
  isPlaying: boolean;
  isBuffering?: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  repeatCount?: RepeatCount;
  repeatsDone?: number;
  lyricsOpen: boolean;
  dockOpen: boolean;
  widgetOpen: boolean;
  queueCount: number;
  lyrics: LyricLine[];
  getAudioLevel?: () => number;
  getAudioBands?: (bars: number) => number[];
  getWaveFrame?: (bars?: number) => AudioWaveFrame;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (sec: number) => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onSetRepeatMode?: (mode: RepeatMode) => void;
  onSetRepeatCount?: (count: RepeatCount) => void;
  onToggleLike: (id: string) => void;
  onToggleLyrics: () => void;
  onToggleDock: () => void;
  onOpenQueue: () => void;
  onToggleWidget: () => void;
  onPlayInWidgetBackground?: () => void;
  onExpandFullPlayer?: () => void;
  onOpenPlaylistPicker: (track: Track) => void;
  onOpenArtist?: (artistName: string) => void;
  audioSources?: AudioSourceConfig[];
  activeSourceLabel?: string | null;
  switchingSource?: boolean;
  sourceAvailability?: SourceAvailabilityStatus[];
  sourceAvailabilityLoading?: boolean;
  onProbeSourceAvailability?: () => void;
  onSwitchSource?: (target: AudioSourceId | 'next_match') => void;
  onOpenSourceSettings?: () => void;
  onDownloadTrackFile?: (track: Track) => void;
  downloadingTrackFile?: boolean;
}

const WAVE_BAR_COUNT = 28;
const IDLE_WAVE_BARS = Array.from({ length: WAVE_BAR_COUNT }, (_, i) => 0.18 + (i % 4) * 0.04);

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
  repeatCount = 'infinite',
  repeatsDone = 0,
  lyricsOpen,
  dockOpen,
  widgetOpen,
  queueCount,
  lyrics,
  getAudioBands,
  getWaveFrame,
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onSetRepeatMode,
  onSetRepeatCount,
  onToggleLike,
  onToggleLyrics,
  onToggleDock,
  onOpenQueue,
  onToggleWidget,
  onPlayInWidgetBackground,
  onExpandFullPlayer,
  onOpenPlaylistPicker,
  onOpenArtist,
  audioSources = [],
  activeSourceLabel = null,
  switchingSource = false,
  sourceAvailability,
  sourceAvailabilityLoading = false,
  onProbeSourceAvailability,
  onSwitchSource,
  onOpenSourceSettings,
  onDownloadTrackFile,
  downloadingTrackFile = false,
}: OledTransportDeckProps) {
  const [hoverInfo, setHoverInfo] = useState<{ sec: number; pct: number } | null>(null);
  const [repeatPopoverOpen, setRepeatPopoverOpen] = useState(false);
  const displayedWaveBars = IDLE_WAVE_BARS;

  const activeLyric = useMemo(() => {
    if (!lyrics.length) return '';
    const idx = getActiveLyricIndex(lyrics, currentTime);
    return lyrics[Math.max(0, idx)]?.text || '';
  }, [lyrics, currentTime]);

  const safeDuration = Math.max(1, duration || track?.durationSec || 1);
  const progressPct = Math.max(0, Math.min(100, (currentTime / safeDuration) * 100));
  const volumePct = muted ? 0 : Math.round(volume * 100);

  return (
    <footer
      data-testid="oled-transport-deck"
      className="kova-preserve-theme hidden lg:block shrink-0 px-3 pb-3 pt-1 z-30 select-none"
    >
      <div className="relative rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-deck)] backdrop-blur-2xl shadow-[0_8px_30px_rgba(15,23,42,0.08)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.36)] px-4 py-2.5">
        {/* Live Sound-Synced Flowing Music Wave Background */}
        <ControllerAudioWaveBg isPlaying={isPlaying} getAudioBands={getAudioBands} getWaveFrame={getWaveFrame} variant="deck" />

        {/* Responsive 3-column Playback Controller (fluid minmax(0, ...) prevents overflow on any desktop width) */}
        <div className="relative z-10 grid grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)_minmax(0,1fr)] items-center gap-4">
          {/* LEFT: Album Artwork + Track Meta + Quick Actions */}
          <div className="flex items-center gap-3 min-w-0">
            {track ? (
              <>
                <button
                  type="button"
                  onClick={onToggleDock}
                  aria-label="Toggle Now Playing Panel"
                  className="relative w-12 h-12 rounded-xl overflow-hidden border border-[var(--kova-glass-border)] shadow-xs shrink-0 cursor-pointer group"
                >
                  <AlbumArt src={track.coverUrl} alt={track.title} sizes="48px" />
                </button>

                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-semibold text-[var(--kova-text)] truncate leading-snug">
                    {track.title}
                  </div>
                  <div className="text-xs text-[var(--kova-muted)] truncate leading-snug">
                    <ArtistLinks artist={track.artist} onOpenArtist={onOpenArtist} />
                  </div>
                  {activeLyric && (
                    <button
                      type="button"
                      onClick={onToggleLyrics}
                      className="mt-0.5 text-[11px] text-[var(--kova-signal-text)] truncate block max-w-full text-left hover:underline cursor-pointer"
                    >
                      {activeLyric}
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleLike(track.id)}
                    aria-label={track.liked ? 'Unlike track' : 'Like track'}
                    title={track.liked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                      track.liked
                        ? 'text-rose-500 bg-rose-500/12'
                        : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)]'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${track.liked ? 'fill-current' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenPlaylistPicker(track)}
                    aria-label="Add to playlist"
                    title="Add to Playlist"
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)] transition cursor-pointer"
                  >
                    <ListPlus className="w-4 h-4" />
                  </button>
                </div>
              </>
            ) : (
              <div className="text-xs text-[var(--kova-muted)] truncate">Select a song to start listening</div>
            )}
          </div>

          {/* CENTER: Transport Controls + Precision Interactive Scrubber */}
          <div className="flex flex-col items-center gap-1.5 min-w-0">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onToggleShuffle}
                aria-label="Toggle Shuffle"
                aria-pressed={shuffle}
                title="Shuffle"
                className={`relative w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                  shuffle
                    ? 'text-[var(--kova-signal)] bg-[var(--kova-signal)]/12'
                    : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)]'
                }`}
              >
                <Shuffle className="w-4 h-4" />
                {shuffle && (
                  <span className="absolute bottom-1 w-1 h-1 rounded-full bg-[var(--kova-signal)]" />
                )}
              </button>

              <button
                type="button"
                onClick={onPrev}
                aria-label="Previous Track"
                title="Previous (P)"
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)] active:scale-95 transition cursor-pointer"
              >
                <SkipBack className="w-4 h-4 fill-current" />
              </button>

              <button
                type="button"
                data-testid="play-pause-btn"
                onClick={onTogglePlay}
                aria-label={isBuffering && !isPlaying ? 'Loading — click to stop' : isPlaying ? 'Pause' : 'Play'}
                title={isBuffering ? 'Loading stream (click to stop)' : 'Play / Pause (Space)'}
                className="relative w-10 h-10 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-[0_6px_18px_var(--kova-glow-a)] hover:brightness-105 active:scale-95 flex items-center justify-center transition cursor-pointer"
              >
                {isBuffering && !isPlaying ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isPlaying ? (
                  <>
                    <Pause className="w-4 h-4 fill-current" />
                    {isBuffering && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 rounded-full border-2 border-[var(--kova-on-signal)]/40 border-t-[var(--kova-on-signal)] animate-spin pointer-events-none"
                      />
                    )}
                  </>
                ) : (
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={onNext}
                aria-label="Next Track"
                title="Next (N)"
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)] active:scale-95 transition cursor-pointer"
              >
                <SkipForward className="w-4 h-4 fill-current" />
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    if (onSetRepeatMode && onSetRepeatCount) {
                      setRepeatPopoverOpen((o) => !o);
                    } else {
                      onCycleRepeat();
                    }
                  }}
                  aria-label="Repeat Mode"
                  aria-expanded={repeatPopoverOpen}
                  title={`Repeat: ${repeat}${repeat !== 'off' ? ` (${repeatCount === 'infinite' ? '∞' : `${repeatCount}x`})` : ''}`}
                  className={`relative w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                    repeat !== 'off'
                      ? 'text-[var(--kova-signal)] bg-[var(--kova-signal)]/12'
                      : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)]'
                  }`}
                >
                  {repeat === 'one' ? (
                    <Repeat1 className="w-4 h-4" />
                  ) : (
                    <Repeat className="w-4 h-4" />
                  )}
                  {formatRepeatBadge(repeat, repeatCount) && (
                    <span className="absolute -top-0.5 -right-1 px-1 min-w-[14px] h-[14px] rounded-full bg-[#c7f249] text-[#1f2607] text-[8px] font-bold font-mono flex items-center justify-center leading-none">
                      {formatRepeatBadge(repeat, repeatCount)}
                    </span>
                  )}
                </button>
                {onSetRepeatMode && onSetRepeatCount && (
                  <RepeatControlPopover
                    open={repeatPopoverOpen}
                    mode={repeat}
                    count={repeatCount}
                    repeatsDone={repeatsDone}
                    onChangeMode={onSetRepeatMode}
                    onChangeCount={onSetRepeatCount}
                    onClose={() => setRepeatPopoverOpen(false)}
                    align="center"
                  />
                )}
              </div>
            </div>

            {/* Scrubber Row with Hover Timestamp & Smooth Thumb */}
            <div className="w-full flex items-center gap-2.5">
              <span className="text-[11px] font-mono tabular-nums text-[var(--kova-muted)] w-9 text-right shrink-0">
                {formatTime(hoverInfo ? hoverInfo.sec : currentTime)}
              </span>

              <div
                className="relative flex-1 h-5 flex items-center group cursor-pointer"
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                  setHoverInfo({ sec: pct * safeDuration, pct: pct * 100 });
                }}
                onMouseLeave={() => setHoverInfo(null)}
              >
                {/* Hover timestamp tooltip */}
                {hoverInfo && (
                  <div
                    className="pointer-events-none absolute -top-7 -translate-x-1/2 px-2 py-0.5 rounded-md bg-[var(--kova-text)] text-[var(--kova-bg)] font-mono text-[10px] tabular-nums shadow-md"
                    style={{ left: `${hoverInfo.pct}%` }}
                  >
                    {formatTime(hoverInfo.sec)}
                  </div>
                )}

                {/* Subtle audio-synced waveform silhouette */}
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-3.5 flex items-center justify-between gap-[3px] px-0.5 pointer-events-none opacity-30 group-hover:opacity-45 transition-opacity"
                >
                  {displayedWaveBars.map((val, idx) => {
                    const barPct = (idx / (WAVE_BAR_COUNT - 1)) * 100;
                    const played = barPct <= progressPct;
                    return (
                      <span
                        key={idx}
                        className={`flex-1 rounded-full transition-all duration-100 ${
                          played ? 'bg-[var(--kova-signal)]' : 'bg-[var(--kova-muted)]/35'
                        }`}
                        style={{ height: `${Math.round(val * 100)}%` }}
                      />
                    );
                  })}
                </div>

                {/* Track rail */}
                <div className="relative w-full h-1.5 rounded-full bg-[var(--kova-surface-alt)] overflow-hidden">
                  <div
                    className="h-full w-full bg-[var(--kova-signal)] rounded-full origin-left transition-transform duration-150 will-change-transform"
                    style={{ transform: `scaleX(${Math.max(0, Math.min(1, progressPct / 100))})` }}
                  />
                </div>

                {/* Scrubber thumb */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-[var(--kova-signal)] ring-2 ring-[var(--kova-surface)] shadow-sm opacity-0 group-hover:opacity-100 transition-opacity"
                  style={{ left: `${progressPct}%` }}
                />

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

          {/* RIGHT: Source Switcher, Lyrics, Queue, Mini Widget, Volume, Dock Toggle */}
          <div className="flex items-center justify-end gap-1 min-w-0">
            {onSwitchSource && audioSources.length > 0 && (
              <TrackSourceSwitcher
                sources={audioSources}
                activeSourceLabel={activeSourceLabel}
                switching={switchingSource}
                disabled={!track}
                placement="top"
                usePortal
                availability={sourceAvailability}
                availabilityLoading={sourceAvailabilityLoading}
                onProbeAvailability={onProbeSourceAvailability}
                onSwitchSource={onSwitchSource}
                onOpenSettings={onOpenSourceSettings}
              />
            )}

            {onDownloadTrackFile && (
              <button
                type="button"
                data-testid="deck-download-file-btn"
                onClick={() => track && onDownloadTrackFile(track)}
                disabled={!track || downloadingTrackFile}
                aria-label="Download song file locally"
                title="Download song file to device"
                className="w-8 h-8 rounded-xl flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)] disabled:opacity-40 transition cursor-pointer shrink-0"
              >
                {downloadingTrackFile ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--kova-signal)]" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onToggleLyrics}
              aria-label="Toggle Synced Lyrics"
              title="Lyrics (L)"
              className={`w-8 h-8 rounded-xl flex items-center justify-center transition cursor-pointer shrink-0 ${
                lyricsOpen
                  ? 'bg-[var(--kova-signal)]/14 text-[var(--kova-signal)]'
                  : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)]'
              }`}
            >
              <Mic2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onOpenQueue}
              data-testid="deck-queue-btn"
              aria-label="Open Play Queue"
              title="Play Queue"
              className="relative h-8 px-2.5 rounded-xl flex items-center gap-1.5 text-xs font-medium text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)] transition cursor-pointer shrink-0"
            >
              <ListMusic className="w-4 h-4" />
              <span className="tabular-nums">{queueCount}</span>
            </button>

            {onPlayInWidgetBackground && (
              <button
                type="button"
                data-testid="deck-handoff-widget-btn"
                onClick={onPlayInWidgetBackground}
                disabled={!track}
                aria-label="Play in widget & background"
                title="Play current song & queue in widget in background"
                className="w-8 h-8 rounded-xl flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-signal)] hover:bg-[var(--kova-signal)]/12 disabled:opacity-40 transition cursor-pointer shrink-0"
              >
                <RadioReceiver className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onToggleWidget}
              aria-label="Toggle Floating Mini Player"
              title="Mini Player (W)"
              className={`w-8 h-8 rounded-xl flex items-center justify-center transition cursor-pointer shrink-0 ${
                widgetOpen
                  ? 'bg-[var(--kova-signal)]/14 text-[var(--kova-signal)]'
                  : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)]'
              }`}
            >
              <PictureInPicture2 className="w-4 h-4" />
            </button>

            {/* Volume Control */}
            <div className="flex items-center gap-1.5 pl-1 shrink-0">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)] transition cursor-pointer"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-4 h-4" />
                ) : volume < 0.45 ? (
                  <Volume1 className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <div className="relative w-20 h-5 flex items-center group">
                <div className="w-full h-1.5 rounded-full bg-[var(--kova-surface-alt)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--kova-text)] group-hover:bg-[var(--kova-signal)] rounded-full transition-colors"
                    style={{ width: `${volumePct}%` }}
                  />
                </div>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[var(--kova-text)] group-hover:bg-[var(--kova-signal)] opacity-0 group-hover:opacity-100 transition-opacity"
                  style={{ left: `${volumePct}%` }}
                />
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
              className={`hidden xl:flex w-8 h-8 rounded-xl items-center justify-center transition cursor-pointer shrink-0 ${
                dockOpen
                  ? 'bg-[var(--kova-signal)]/14 text-[var(--kova-signal)]'
                  : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)]'
              }`}
            >
              <PanelRight className="w-4 h-4" />
            </button>

            {onExpandFullPlayer && (
              <button
                type="button"
                data-testid="deck-expand-player-btn"
                onClick={onExpandFullPlayer}
                disabled={!track}
                aria-label="Open Extended Music Control Page"
                title="Extended Music Controls"
                className="w-8 h-8 rounded-xl flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)] disabled:opacity-40 transition cursor-pointer shrink-0"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
}
