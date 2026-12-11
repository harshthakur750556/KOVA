'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  Heart,
  ListMusic,
  ListPlus,
  Loader2,
  Mic2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import type { AudioSourceConfig, AudioSourceId, LyricLine, QueueSourceInfo, Track } from '@/lib/types';
import { formatTime } from '@/lib/audio-utils';
import { getActiveLyricIndex, getLiveLyricStageSnapshot } from '@/lib/lyrics-engine';
import type { AudioWaveFrame } from '@/lib/audio-wave';
import { AlbumArt } from './AlbumArt';
import { ControllerAudioWaveBg } from './ControllerAudioWaveBg';
import { SpotifyQueuePanel } from './SpotifyQueuePanel';
import { TrackSourceSwitcher } from './TrackSourceSwitcher';

interface MobileNowPlayingSheetProps {
  open: boolean;
  onClose: () => void;
  track: Track | null;
  isPlaying: boolean;
  isBuffering?: boolean;
  currentTime: number;
  duration: number;
  shuffle: boolean;
  repeat: 'off' | 'all' | 'one';
  lyrics: LyricLine[];
  lyricsLoading: boolean;
  lyricsSource: string;
  userQueue: Track[];
  upcomingContextTracks: Track[];
  queueSource: QueueSourceInfo;
  smartAutoplayEnabled: boolean;
  smartAutoplayTracks: Track[];
  smartAutoplayReasons?: Record<string, string>;
  onToggleSmartAutoplay: () => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (sec: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleLike: (id: string) => void;
  onDownloadOffline: (track: Track) => void;
  onOpenPlaylistPicker: (track: Track) => void;
  onSelectTrack: (track: Track) => void;
  onPlayFromUserQueue: (track: Track) => void;
  onRemoveFromUserQueue: (trackId: string) => void;
  onReorderUserQueue: (fromIndex: number, toIndex: number) => void;
  onClearUserQueue: () => void;
  onRemoveFromContextQueue: (trackId: string) => void;
  onReorderContextQueue: (fromIndex: number, toIndex: number) => void;
  onAddToUserQueue: (track: Track) => void;
  onOpenArtist?: (artistName: string) => void;
  streamSourceLabel?: string | null;
  audioSources?: AudioSourceConfig[];
  switchingSource?: boolean;
  onSwitchSource?: (target: AudioSourceId | 'next_match') => void;
  onOpenSourceSettings?: () => void;
  getWaveFrame?: (bars?: number) => AudioWaveFrame;
}

export function MobileNowPlayingSheet({
  open,
  onClose,
  track,
  isPlaying,
  isBuffering = false,
  currentTime,
  duration,
  shuffle,
  repeat,
  lyrics,
  lyricsLoading,
  lyricsSource,
  userQueue,
  upcomingContextTracks,
  queueSource,
  smartAutoplayEnabled,
  smartAutoplayTracks,
  smartAutoplayReasons = {},
  onToggleSmartAutoplay,
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
  onToggleShuffle,
  onCycleRepeat,
  onToggleLike,
  onDownloadOffline,
  onOpenPlaylistPicker,
  onSelectTrack,
  onPlayFromUserQueue,
  onRemoveFromUserQueue,
  onReorderUserQueue,
  onClearUserQueue,
  onRemoveFromContextQueue,
  onReorderContextQueue,
  onAddToUserQueue,
  onOpenArtist,
  streamSourceLabel,
  audioSources = [],
  switchingSource = false,
  onSwitchSource,
  onOpenSourceSettings,
  getWaveFrame,
}: MobileNowPlayingSheetProps) {
  const [mode, setMode] = useState<'player' | 'lyrics'>('player');
  const prefersReducedMotion = useReducedMotion();
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);
  const queueAnchorRef = useRef<HTMLDivElement | null>(null);
  const sheetScrollRef = useRef<HTMLDivElement | null>(null);

  const activeLyricIdx = useMemo(
    () => getActiveLyricIndex(lyrics, currentTime),
    [lyrics, currentTime],
  );
  const liveLyricStage = useMemo(
    () => getLiveLyricStageSnapshot(lyrics, currentTime),
    [lyrics, currentTime],
  );

  useEffect(() => {
    if (open && mode === 'lyrics' && activeLyricRef.current) {
      activeLyricRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLyricIdx, mode, open]);

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <AnimatePresence>
      {open && track && (
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          data-testid="mobile-now-playing-sheet"
          className="fixed inset-0 z-50 flex flex-col bg-[var(--kova-bg)] text-[var(--kova-text)] overflow-hidden"
        >
          {/* Ambient Blurred Album Cover Glass Backdrop */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden opacity-35 dark:opacity-45"
          >
            <div
              className="w-full h-full bg-cover bg-center scale-125 blur-3xl saturate-150"
              style={{ backgroundImage: `url(${track.coverUrl})` }}
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[var(--kova-bg)]/55 via-[var(--kova-bg)]/80 to-[var(--kova-bg)]" />
          </div>

          {/* Synchronized Full-Screen Ambient Music Wave Backdrop */}
          <ControllerAudioWaveBg isPlaying={isPlaying} getWaveFrame={getWaveFrame} variant="sheet" />

          {/* Top Bar */}
          <div className="relative z-10 flex items-center justify-between px-4 pt-4 pb-3 border-b border-[var(--kova-glass-border)] bg-[var(--kova-glass)] backdrop-blur-xl shrink-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Minimize Now Playing"
              className="w-10 h-10 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] flex items-center justify-center text-[var(--kova-text)] cursor-pointer"
            >
              <ChevronDown className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-1 p-1 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)]">
              <button
                type="button"
                onClick={() => {
                  setMode('player');
                  sheetScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  mode === 'player'
                    ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-xs'
                    : 'text-[var(--kova-muted)]'
                }`}
              >
                Now Playing
              </button>
              <button
                type="button"
                onClick={() => setMode('lyrics')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  mode === 'lyrics'
                    ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-xs'
                    : 'text-[var(--kova-muted)]'
                }`}
              >
                <Mic2 className="w-3.5 h-3.5" />
                Lyrics
              </button>
            </div>

            <button
              type="button"
              onClick={() => onOpenPlaylistPicker(track)}
              aria-label="Add song to playlist"
              className="w-10 h-10 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] flex items-center justify-center text-[var(--kova-text)] cursor-pointer"
            >
              <ListPlus className="w-4 h-4" />
            </button>
          </div>

          {/* Scrollable Body: Player Controls on top + Scroll Up directly reveals Spotify Queue */}
          <div
            ref={sheetScrollRef}
            className="relative z-10 flex-1 overflow-y-auto px-5 py-5 scroll-smooth"
          >
            {mode === 'lyrics' ? (
              <div className="max-w-lg mx-auto space-y-3 pb-16">
                <div className="flex items-center justify-between text-xs text-[var(--kova-muted)]">
                  <span>{track.title}</span>
                  <span>{lyricsSource || 'Synced Lyrics'}</span>
                </div>
                {lyricsLoading ? (
                  <div className="py-12 text-center text-sm text-[var(--kova-muted)]">
                    Syncing lyrics...
                  </div>
                ) : lyrics.length === 0 ? (
                  <div className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] p-8 text-center text-sm text-[var(--kova-muted)]">
                    No synced lyrics available for this song yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {lyrics.map((line, i) => {
                      const isActive = i === activeLyricIdx;
                      return (
                        <button
                          key={`${line.timeSec}-${i}`}
                          ref={isActive ? activeLyricRef : null}
                          type="button"
                          onClick={() => onSeek(line.timeSec)}
                          className={`w-full text-left px-3 py-2 rounded-xl transition cursor-pointer ${
                            isActive
                              ? 'bg-[var(--kova-signal)]/16 text-[var(--kova-text)] text-xl font-bold leading-snug'
                              : 'text-[var(--kova-muted)] text-base hover:text-[var(--kova-text)]'
                          }`}
                        >
                          {line.text}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="max-w-md mx-auto space-y-6 pb-16">
                {/* Crisp Album Artwork */}
                <div
                  data-testid="mobile-sheet-cover-art"
                  className="relative aspect-square w-full max-w-[330px] mx-auto rounded-3xl overflow-hidden border border-[var(--kova-glass-border)] shadow-[0_24px_60px_rgba(0,0,0,0.45)]"
                >
                  <AlbumArt src={track.coverUrl} alt={track.title} sizes="330px" priority />
                  {streamSourceLabel && (
                    <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-black/65 backdrop-blur-md border border-white/15 text-[10px] font-medium text-white">
                      {streamSourceLabel}
                    </div>
                  )}
                </div>

                {/* Track Title, Artist, Like & Save Offline */}
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-xl font-bold tracking-tight text-[var(--kova-text)] truncate">
                      {track.title}
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenArtist?.(track.artist);
                        onClose();
                      }}
                      className="text-sm text-[var(--kova-muted)] hover:text-[var(--kova-text)] truncate block text-left cursor-pointer"
                    >
                      {track.artist}
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleLike(track.id)}
                      aria-label={track.liked ? 'Unlike' : 'Like'}
                      className={`w-10 h-10 rounded-full border flex items-center justify-center transition cursor-pointer ${
                        track.liked
                          ? 'border-rose-500/45 bg-rose-500/15 text-rose-400'
                          : 'border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-[var(--kova-muted)]'
                      }`}
                    >
                      <Heart className={`w-4.5 h-4.5 ${track.liked ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDownloadOffline(track)}
                      aria-label="Save offline"
                      className={`w-10 h-10 rounded-full border flex items-center justify-center transition cursor-pointer ${
                        track.offlineCached
                          ? 'border-[var(--kova-signal)]/50 bg-[var(--kova-signal)]/15 text-[var(--kova-signal)]'
                          : 'border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-[var(--kova-muted)]'
                      }`}
                    >
                      <Download className="w-4.5 h-4.5" />
                    </button>
                  </div>
                </div>

                {/* Active Audio Source Switcher Bar */}
                {onSwitchSource && audioSources.length > 0 && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)]">
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-[var(--kova-muted)]">Playing via</div>
                      <div className="text-xs font-semibold text-[var(--kova-text)] truncate">
                        {streamSourceLabel || 'Auto Full-Track Source'}
                      </div>
                    </div>
                    <TrackSourceSwitcher
                      sources={audioSources}
                      activeSourceLabel={streamSourceLabel || null}
                      switching={switchingSource}
                      placement="bottom"
                      compact
                      onSwitchSource={onSwitchSource}
                      onOpenSettings={
                        onOpenSourceSettings
                          ? () => {
                              onClose();
                              onOpenSourceSettings();
                            }
                          : undefined
                      }
                    />
                  </div>
                )}

                {/* Animated Live Lyrics Line Stage (Replaces Waveform Visualizer) */}
                <button
                  type="button"
                  data-testid="extended-player-live-lyrics"
                  onClick={() => setMode('lyrics')}
                  aria-label="Open full synced lyrics"
                  className="group w-full min-h-[104px] rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] hover:border-[var(--kova-signal)]/45 backdrop-blur-xl px-4 py-3.5 text-left transition cursor-pointer flex flex-col justify-between gap-2 overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--kova-muted)]">
                    <span className="inline-flex items-center gap-1.5 text-[var(--kova-signal-text)]">
                      <Mic2 className="w-3 h-3 text-[var(--kova-signal)]" />
                      Live Lyrics
                    </span>
                    <span className="group-hover:text-[var(--kova-text)] transition-colors">
                      {lyricsLoading ? 'Syncing...' : 'Tap for full'}
                    </span>
                  </div>

                  <div className="relative min-h-[52px] flex flex-col justify-center overflow-hidden">
                    <AnimatePresence mode="wait" initial={false}>
                      {lyricsLoading ? (
                        <motion.p
                          key="lyrics-loading"
                          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                          className="text-sm font-medium text-[var(--kova-muted)]"
                        >
                          Syncing live lyrics for {track.title}...
                        </motion.p>
                      ) : !liveLyricStage.hasLyrics ? (
                        <motion.p
                          key="lyrics-empty"
                          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                          className="text-sm font-medium text-[var(--kova-muted)]"
                        >
                          Instrumental or lyrics unavailable · Tap to inspect lyrics
                        </motion.p>
                      ) : liveLyricStage.phase === 'intro' ? (
                        <motion.div
                          key="lyrics-intro"
                          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, filter: 'blur(3px)' }}
                          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10, filter: 'blur(3px)' }}
                          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                          className="space-y-1"
                        >
                          <p className="text-base font-semibold text-[var(--kova-text)] leading-snug">
                            Intro · Listening in...
                          </p>
                          {liveLyricStage.nextLine && (
                            <p className="text-xs text-[var(--kova-muted)] truncate">
                              Up next: {liveLyricStage.nextLine.text}
                            </p>
                          )}
                        </motion.div>
                      ) : (
                        <motion.div
                          key={`${track.id}-${liveLyricStage.activeIndex}`}
                          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, filter: 'blur(3px)' }}
                          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -12, filter: 'blur(3px)' }}
                          transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
                          className="space-y-1"
                        >
                          <p className="text-base sm:text-lg font-bold tracking-tight text-[var(--kova-text)] leading-snug line-clamp-2">
                            {liveLyricStage.currentLine?.text}
                          </p>
                          {liveLyricStage.nextLine && (
                            <p className="text-xs text-[var(--kova-muted)] truncate">
                              {liveLyricStage.nextLine.text}
                            </p>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </button>

                {/* Progress Scrubber */}
                <div className="space-y-1.5">
                  <div className="relative h-6 flex items-center">
                    <div className="w-full h-1.5 rounded-full bg-[var(--kova-surface-alt)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--kova-signal)] rounded-full transition-[width] duration-150"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[var(--kova-signal)] ring-2 ring-[var(--kova-surface)] shadow-sm"
                      style={{ left: `${progressPct}%` }}
                    />
                    <input
                      type="range"
                      min={0}
                      max={Math.max(1, duration)}
                      step={0.5}
                      value={Math.min(currentTime, Math.max(1, duration))}
                      onChange={(e) => onSeek(Number(e.target.value))}
                      aria-label="Seek track position"
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[var(--kova-muted)]">
                    <span>{formatTime(currentTime)}</span>
                    <span>{formatTime(duration || track.durationSec)}</span>
                  </div>
                </div>

                {/* Main Consumer Transport Controls */}
                <div className="flex items-center justify-between px-1">
                  <button
                    type="button"
                    onClick={onToggleShuffle}
                    aria-label="Toggle Shuffle"
                    className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer ${
                      shuffle ? 'text-[var(--kova-signal)]' : 'text-[var(--kova-muted)]'
                    }`}
                  >
                    <Shuffle className="w-5 h-5" />
                  </button>

                  <button
                    type="button"
                    onClick={onPrev}
                    aria-label="Previous Track"
                    className="w-12 h-12 rounded-full bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] flex items-center justify-center text-[var(--kova-text)] active:scale-95 transition cursor-pointer"
                  >
                    <SkipBack className="w-5 h-5 fill-current" />
                  </button>

                  <button
                    type="button"
                    onClick={onTogglePlay}
                    aria-label={isBuffering && !isPlaying ? 'Loading — tap to stop' : isPlaying ? 'Pause' : 'Play'}
                    className="relative w-16 h-16 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-[0_12px_28px_var(--kova-glow-a)] flex items-center justify-center active:scale-95 transition cursor-pointer"
                  >
                    {isBuffering && !isPlaying ? (
                      <Loader2 className="w-7 h-7 animate-spin" />
                    ) : isPlaying ? (
                      <>
                        <Pause className="w-7 h-7 fill-current" />
                        {isBuffering && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-0 rounded-full border-2 border-[var(--kova-on-signal)]/40 border-t-[var(--kova-on-signal)] animate-spin pointer-events-none"
                          />
                        )}
                      </>
                    ) : (
                      <Play className="w-7 h-7 fill-current ml-0.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onNext}
                    aria-label="Next Track"
                    className="w-12 h-12 rounded-full bg-[var(--kova-glass)] border border-[var(--kova-glass-border)] flex items-center justify-center text-[var(--kova-text)] active:scale-95 transition cursor-pointer"
                  >
                    <SkipForward className="w-5 h-5 fill-current" />
                  </button>

                  <button
                    type="button"
                    onClick={onCycleRepeat}
                    aria-label="Cycle Repeat Mode"
                    className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer ${
                      repeat !== 'off' ? 'text-[var(--kova-signal)]' : 'text-[var(--kova-muted)]'
                    }`}
                  >
                    {repeat === 'one' ? <Repeat1 className="w-5 h-5" /> : <Repeat className="w-5 h-5" />}
                  </button>
                </div>

                {/* Scroll Up Handle to Queue directly below the controls */}
                <button
                  type="button"
                  onClick={() =>
                    queueAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                  data-testid="mobile-scroll-up-queue-btn"
                  className="w-full py-3 px-4 rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] backdrop-blur-xl flex items-center justify-between text-xs font-semibold text-[var(--kova-text)] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <ListMusic className="w-4 h-4 text-[var(--kova-signal)]" />
                    Scroll Up for Queue
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[var(--kova-muted)] tabular-nums">
                    {userQueue.length + upcomingContextTracks.length} up next
                    <ChevronUp className="w-4 h-4" />
                  </span>
                </button>

                {/* Full Interactive Spotify Queue Directly Below Mobile Controls */}
                <div
                  ref={queueAnchorRef}
                  data-testid="mobile-queue-below-controls"
                  className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl p-4"
                >
                  <SpotifyQueuePanel
                    currentTrack={track}
                    isPlaying={isPlaying}
                    userQueue={userQueue}
                    upcomingContextTracks={upcomingContextTracks}
                    queueSource={queueSource}
                    smartAutoplayEnabled={smartAutoplayEnabled}
                    smartAutoplayTracks={smartAutoplayTracks}
                    smartAutoplayReasons={smartAutoplayReasons}
                    onToggleSmartAutoplay={onToggleSmartAutoplay}
                    onSelectTrack={onSelectTrack}
                    onPlayFromUserQueue={onPlayFromUserQueue}
                    onRemoveFromUserQueue={onRemoveFromUserQueue}
                    onReorderUserQueue={onReorderUserQueue}
                    onClearUserQueue={onClearUserQueue}
                    onRemoveFromContextQueue={onRemoveFromContextQueue}
                    onReorderContextQueue={onReorderContextQueue}
                    onAddToUserQueue={onAddToUserQueue}
                    compact
                  />
                </div>
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
