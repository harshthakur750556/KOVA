'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import {
  ChevronDown,
  Download,
  Heart,
  ListMusic,
  ListPlus,
  Mic2,
  X,
} from 'lucide-react';
import type { LyricLine, QueueSourceInfo, RightDockTab, ThemeMode, Track } from '@/lib/types';
import { getActiveLyricIndex } from '@/lib/lyrics-engine';
import { useCoverPalette } from '@/lib/use-cover-palette';
import { ArtistLinks } from './ArtistLinks';
import { MusicCoverBackdrop } from './MusicCoverBackdrop';
import { SpotifyQueuePanel } from './SpotifyQueuePanel';

interface RightStudioDockProps {
  open: boolean;
  onClose: () => void;
  tab: RightDockTab;
  onTabChange: (tab: RightDockTab) => void;
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  lyrics: LyricLine[];
  lyricsLoading: boolean;
  lyricsSource: string;
  onSeek: (sec: number) => void;
  userQueue: Track[];
  upcomingContextTracks: Track[];
  earlierContextTracks?: Track[];
  queueSource: QueueSourceInfo;
  smartAutoplayEnabled: boolean;
  smartAutoplayTracks: Track[];
  smartAutoplayReasons?: Record<string, string>;
  onToggleSmartAutoplay: () => void;
  onSelectTrack: (track: Track) => void;
  onPlayFromUserQueue: (track: Track) => void;
  onRemoveFromUserQueue: (trackId: string) => void;
  onReorderUserQueue: (fromIndex: number, toIndex: number) => void;
  onClearUserQueue: () => void;
  onRemoveFromContextQueue: (trackId: string) => void;
  onReorderContextQueue: (fromIndex: number, toIndex: number) => void;
  onAddToUserQueue: (track: Track) => void;
  onToggleLike: (id: string) => void;
  onDownloadOffline: (track: Track) => void;
  onOpenPlaylistPicker: (track: Track) => void;
  onOpenArtist?: (artistName: string) => void;
  queueScrollTick?: number;
  streamSourceLabel?: string | null;
  theme?: ThemeMode;
}

export function RightStudioDock({
  open,
  onClose,
  tab,
  onTabChange,
  track,
  isPlaying,
  currentTime,
  lyrics,
  lyricsLoading,
  lyricsSource,
  onSeek,
  userQueue,
  upcomingContextTracks,
  earlierContextTracks = [],
  queueSource,
  smartAutoplayEnabled,
  smartAutoplayTracks,
  smartAutoplayReasons = {},
  onToggleSmartAutoplay,
  onSelectTrack,
  onPlayFromUserQueue,
  onRemoveFromUserQueue,
  onReorderUserQueue,
  onClearUserQueue,
  onRemoveFromContextQueue,
  onReorderContextQueue,
  onAddToUserQueue,
  onToggleLike,
  onDownloadOffline,
  onOpenPlaylistPicker,
  onOpenArtist,
  queueScrollTick = 0,
  streamSourceLabel,
  theme = 'dark',
}: RightStudioDockProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const adaptiveBackdrop = useCoverPalette(track?.coverUrl, theme, track?.title || 'track');
  const queueSectionRef = useRef<HTMLDivElement | null>(null);
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);

  const activeLyricIdx = useMemo(
    () => getActiveLyricIndex(lyrics, currentTime),
    [lyrics, currentTime],
  );

  useEffect(() => {
    if (tab === 'lyrics' && activeLyricRef.current) {
      activeLyricRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLyricIdx, tab]);

  // Whenever the user clicks "Queue" in the bottom player or switches to queue tab, smoothly scroll directly to the Queue below the controls!
  useEffect(() => {
    if (!open) return;
    if (queueScrollTick > 0 || tab === 'queue') {
      const timer = setTimeout(() => {
        queueSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [queueScrollTick, tab, open]);

  if (!open) return null;

  const isLyricsMode = tab === 'lyrics';

  return (
    <aside
      data-testid="right-studio-dock"
      style={
        track
          ? {
              ...adaptiveBackdrop.surfaceCssVars,
              background: adaptiveBackdrop.panelBackground,
            }
          : undefined
      }
      className={`hidden xl:flex relative flex-col w-[348px] shrink-0 border-l h-full overflow-hidden transition-[background] duration-300 ${
        track
          ? 'border-[var(--kova-line)] text-[var(--kova-text)]'
          : 'border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)]'
      }`}
    >
      {track && (
        <MusicCoverBackdrop
          coverUrl={track.coverUrl}
          alt={track.title}
          variant="dock"
          palette={adaptiveBackdrop}
          testId="dock-cover-art"
        />
      )}

      {track && isLyricsMode && (
        <div
          aria-hidden="true"
          style={{
            backgroundColor: adaptiveBackdrop.isDark ? '#0b0b0d' : '#f7f6f3',
          }}
          className="pointer-events-none absolute inset-0 z-0"
        />
      )}

      {/* Seamless Floating Header over Top Cover (Zero Hard Divider) */}
      <div
        style={track ? { background: adaptiveBackdrop.headerScrim } : undefined}
        className={`relative z-10 px-4 py-3 flex items-center justify-between gap-2 shrink-0 ${
          track ? '' : 'border-b border-[var(--kova-glass-border)]'
        }`}
      >
        <div className="flex items-center gap-1 bg-[var(--kova-glass-strong)] rounded-xl p-1 border border-[var(--kova-glass-border)]">
          <button
            type="button"
            onClick={() => {
              onTabChange('now_playing');
              scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              !isLyricsMode
                ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-xs'
                : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
            }`}
          >
            Now Playing
          </button>
          <button
            type="button"
            onClick={() => onTabChange('lyrics')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
              isLyricsMode
                ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-xs'
                : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
            }`}
          >
            <Mic2 className="w-3.5 h-3.5" />
            Lyrics
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close Now Playing panel"
          className="w-8 h-8 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Main Scrollable Area: Now Playing + Scroll-Up Queue directly below */}
      <div
        ref={scrollContainerRef}
        className="relative z-10 flex-1 overflow-y-auto px-4 py-4 space-y-5 scroll-smooth"
      >
        {isLyricsMode ? (
          <div className="space-y-3 pb-24">
            <div className="flex items-center justify-between text-[11px] font-medium text-[var(--kova-muted)]">
              <span className="truncate">{track ? `${track.title} · ${track.artist}` : 'Lyrics'}</span>
              {lyricsSource && <span className="shrink-0">{lyricsSource}</span>}
            </div>

            {lyricsLoading ? (
              <div className="space-y-3 py-10">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-5 rounded-lg bg-[var(--kova-glass)] animate-pulse"
                    style={{ width: `${65 + ((i * 11) % 30)}%` }}
                  />
                ))}
              </div>
            ) : lyrics.length === 0 ? (
              <div className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] p-6 text-center space-y-1.5">
                <Mic2 className="w-6 h-6 text-[var(--kova-muted)] mx-auto" />
                <div className="text-sm font-medium text-[var(--kova-text)]">No synced lyrics yet</div>
                <p className="text-xs text-[var(--kova-muted)]">
                  Play any song to sync time-coded lyrics automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {lyrics.map((line, i) => {
                  const isActive = i === activeLyricIdx;
                  const isPast = activeLyricIdx >= 0 && i < activeLyricIdx;
                  return (
                    <button
                      key={`${line.timeSec}-${i}`}
                      ref={isActive ? activeLyricRef : null}
                      type="button"
                      onClick={() => onSeek(line.timeSec)}
                      className={`w-full text-left px-3 py-2 rounded-xl border transition-all duration-200 cursor-pointer ${
                        isActive
                          ? 'border-[var(--kova-signal)]/50 bg-[var(--kova-surface-alt)] text-[var(--kova-text)] font-bold text-[17px] leading-snug scale-[1.01]'
                          : isPast
                            ? 'border-transparent text-[var(--kova-muted)] text-sm hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)]'
                            : 'border-transparent text-[var(--kova-text)] text-sm hover:bg-[var(--kova-surface-alt)]'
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
          <>
            {/* Top Now Playing Cover Backdrop Clear Zone & Song Controls */}
            {track ? (
              <div className="space-y-4">
                <div className="pt-[248px] flex items-center justify-between gap-2 min-h-[272px]">
                  {streamSourceLabel ? (
                    <span className="px-2.5 py-1 rounded-lg bg-[var(--kova-glass-panel)] border border-[var(--kova-glass-border)] text-[10px] font-medium text-[var(--kova-text)]">
                      {streamSourceLabel}
                    </span>
                  ) : (
                    <span />
                  )}
                </div>

                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <h2 className="text-lg font-bold tracking-tight text-[var(--kova-text)] truncate">
                      {track.title}
                    </h2>
                    <div className="text-sm text-[var(--kova-muted)] truncate">
                      <ArtistLinks artist={track.artist} onOpenArtist={onOpenArtist} />
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0 pt-0.5">
                    <button
                      type="button"
                      onClick={() => onToggleLike(track.id)}
                      aria-label={track.liked ? 'Unlike track' : 'Like track'}
                      className={`w-9 h-9 rounded-full border flex items-center justify-center transition cursor-pointer ${
                        track.liked
                          ? 'border-rose-500/40 bg-rose-500/15 text-rose-400'
                          : 'border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${track.liked ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenPlaylistPicker(track)}
                      aria-label="Add to playlist"
                      title="Add to Playlist"
                      className="w-9 h-9 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition cursor-pointer"
                    >
                      <ListPlus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDownloadOffline(track)}
                      aria-label="Save track offline"
                      title={track.offlineCached ? 'Saved Offline' : 'Save Offline'}
                      className={`w-9 h-9 rounded-full border flex items-center justify-center transition cursor-pointer ${
                        track.offlineCached
                          ? 'border-[var(--kova-signal)]/50 bg-[var(--kova-signal)]/15 text-[var(--kova-signal)]'
                          : 'border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                      }`}
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Live Synced Lyric Preview Card */}
                {lyrics.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onTabChange('lyrics')}
                    className="w-full text-left rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] p-3.5 space-y-1.5 transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--kova-signal-text)]">
                      <span className="inline-flex items-center gap-1.5">
                        <Mic2 className="w-3.5 h-3.5" />
                        Live Lyrics
                      </span>
                      <span className="text-[var(--kova-muted)] font-normal">Expand</span>
                    </div>
                    <p className="text-sm font-semibold text-[var(--kova-text)] leading-snug line-clamp-2">
                      {lyrics[Math.max(0, activeLyricIdx)]?.text || lyrics[0]?.text}
                    </p>
                  </button>
                )}

                {/* Clear Scroll-Up / Jump-to-Queue Handle right below Player Card */}
                <button
                  type="button"
                  onClick={() =>
                    queueSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                  data-testid="dock-scroll-to-queue-btn"
                  className="w-full py-2.5 px-3.5 rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] flex items-center justify-between text-xs font-semibold text-[var(--kova-text)] transition cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <ListMusic className="w-4 h-4 text-[var(--kova-signal)]" />
                    Up Next · Scroll for Queue
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[var(--kova-muted)] tabular-nums">
                    {userQueue.length + upcomingContextTracks.length + earlierContextTracks.length}
                    <ChevronDown className="w-3.5 h-3.5" />
                  </span>
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] p-6 text-center text-sm text-[var(--kova-muted)]">
                Select any track to start playing.
              </div>
            )}

            {/* Directly Below Player Controls: Full Interactive Spotify-Grade Queue */}
            <div
              ref={queueSectionRef}
              data-testid="dock-queue-below-player"
              className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] p-3.5 pb-6"
            >
              <SpotifyQueuePanel
                currentTrack={track}
                isPlaying={isPlaying}
                userQueue={userQueue}
                upcomingContextTracks={upcomingContextTracks}
                earlierContextTracks={earlierContextTracks}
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
                onOpenArtist={onOpenArtist}
                compact
              />
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
