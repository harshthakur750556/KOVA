'use client';

import React, { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import {
  Disc3,
  Mic2,
  ListMusic,
  Heart,
  Headphones,
  Play,
  Download,
  CheckCircle2,
  Loader2,
  X,
  ListPlus,
  Sparkles,
} from 'lucide-react';
import type {
  HeadphoneProfile,
  LyricLine,
  QualityMode,
  RightDockTab,
  Track,
} from '@/lib/types';
import { formatCodecBadge, formatTime } from '@/lib/audio-utils';
import { AlbumArt } from './AlbumArt';

interface RightStudioDockProps {
  open: boolean;
  activeTab: RightDockTab;
  onSelectTab: (tab: RightDockTab) => void;
  onClose: () => void;
  track: Track | null;
  isPlaying: boolean;
  activeSourceLabel?: string | null;
  qualityMode: QualityMode;
  spatialAudio: boolean;
  headphoneProfile: HeadphoneProfile;
  lyricLines: LyricLine[];
  activeLyricIndex: number;
  lyricsLoading: boolean;
  lyricSourceLabel: string;
  queue: Track[];
  onToggleLike: (id: string) => void;
  onToggleOffline: (track: Track) => void;
  onToggleSpatialAudio: () => void;
  onSeek: (sec: number) => void;
  onSelectTrack: (track: Track) => void;
  onOpenFullLyrics: () => void;
  onOpenAudioStudio: () => void;
  inPlaylist?: boolean;
  onAddToPlaylist?: (track: Track) => void;
  queueSourceLabel?: string;
  autoplayQueue?: Track[];
  autoplayReasons?: Record<string, string>;
  autoplayEnabled?: boolean;
  autoplayLoading?: boolean;
  onToggleAutoplay?: () => void;
  onSelectAutoplayTrack?: (track: Track) => void;
}

const TABS: Array<{ id: RightDockTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'now_playing', label: 'Now', icon: Disc3 },
  { id: 'lyrics', label: 'Lyrics', icon: Mic2 },
  { id: 'queue', label: 'Queue', icon: ListMusic },
];

export function RightStudioDock({
  open,
  activeTab,
  onSelectTab,
  onClose,
  track,
  isPlaying,
  activeSourceLabel,
  qualityMode,
  spatialAudio,
  headphoneProfile,
  lyricLines,
  activeLyricIndex,
  lyricsLoading,
  lyricSourceLabel,
  queue,
  onToggleLike,
  onToggleOffline,
  onToggleSpatialAudio,
  onSeek,
  onSelectTrack,
  onOpenFullLyrics,
  onOpenAudioStudio,
  inPlaylist = true,
  onAddToPlaylist,
  queueSourceLabel = 'Playback Queue',
  autoplayQueue = [],
  autoplayReasons = {},
  autoplayEnabled = true,
  autoplayLoading = false,
  onToggleAutoplay,
  onSelectAutoplayTrack,
}: RightStudioDockProps) {
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (activeTab === 'lyrics' && activeLyricRef.current) {
      activeLyricRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLyricIndex, activeTab]);

  if (!open) return null;

  const currentLine = activeLyricIndex >= 0 ? lyricLines[activeLyricIndex]?.text : '';
  const nextLine = activeLyricIndex >= 0 ? lyricLines[activeLyricIndex + 1]?.text : '';

  return (
    <aside
      data-testid="right-studio-dock"
      className="hidden xl:flex xl:flex-col w-[320px] shrink-0 border-l border-black/[0.08] dark:border-white/[0.12] bg-white/94 dark:bg-[#0c0c12]/94 h-full select-none overflow-hidden"
      aria-label="Now Playing and Studio Dock"
    >
      {/* Top 3-tab switcher */}
      <div
        data-testid="dock-header-tabs"
        className="relative z-30 shrink-0 h-14 px-3 border-b border-black/[0.08] dark:border-white/[0.12] bg-white/96 dark:bg-[#0c0c12]/96 flex items-center justify-between gap-1"
      >
        <div className="flex items-center gap-1 flex-1 bg-black/[0.05] dark:bg-white/[0.05] p-1 rounded-xl border border-black/[0.06] dark:border-white/[0.08]">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                data-testid={`dock-tab-${t.id}`}
                onClick={() => onSelectTab(t.id)}
                className={`relative flex-1 h-7 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                  active ? 'text-[var(--kova-text)]' : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="dock-tab-active"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-white dark:bg-white/[0.1] shadow-sm"
                  />
                )}
                <Icon className={`relative z-10 w-3.5 h-3.5 ${active ? 'text-[var(--kova-signal)]' : ''}`} />
                <span className="relative z-10">{t.label}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Collapse studio dock"
          className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Tab Body */}
      <div className="relative z-10 flex-1 overflow-y-auto p-4 space-y-4">
        {activeTab === 'now_playing' && (
          <>
            {track ? (
              <>
                {/* Crisp High-Res Song Cover Artwork (Covers Only — Zero Video Players) */}
                <motion.div
                  animate={{ scale: isPlaying ? 1 : 0.97 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                  data-testid="dock-cover-art"
                  className="relative z-10 w-full aspect-square overflow-hidden rounded-2xl border border-black/[0.1] dark:border-white/[0.14] bg-[var(--kova-bg)] shadow-xl"
                >
                  <AlbumArt
                    src={track.coverUrl}
                    alt={`${track.title} by ${track.artist}`}
                    sizes="288px"
                    priority
                    className="transition-transform duration-500"
                  />
                  {isPlaying && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-[var(--kova-signal)]/40"
                    />
                  )}
                </motion.div>

                {/* Track Title + Actions */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-[var(--kova-text)] truncate">{track.title}</h3>
                    <p className="text-xs text-[var(--kova-muted)] truncate">{track.artist}</p>
                    <p className="font-mono text-[10px] text-[var(--kova-signal-text)] mt-1 tabular-nums truncate">
                      {activeSourceLabel ? `${activeSourceLabel} · ` : 'Full Song · '}
                      {formatCodecBadge(track, qualityMode)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleLike(track.id)}
                      aria-label="Toggle favorite"
                      className="w-8 h-8 rounded-lg border border-[var(--kova-line)] flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-signal)] cursor-pointer"
                    >
                      <Heart className={`w-3.5 h-3.5 ${track.liked ? 'fill-[var(--kova-signal)] text-[var(--kova-signal)]' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleOffline(track)}
                      aria-label="Download offline"
                      className="w-8 h-8 rounded-lg border border-[var(--kova-line)] flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-signal)] cursor-pointer"
                    >
                      {track.offlineCached ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Add to Playlist action for playing songs not yet in any playlist */}
                {!inPlaylist && onAddToPlaylist && (
                  <button
                    type="button"
                    data-testid="dock-add-to-playlist-btn"
                    onClick={() => onAddToPlaylist(track)}
                    className="w-full h-9 px-3 rounded-xl border border-[var(--kova-signal)]/50 bg-[var(--kova-signal)]/10 hover:bg-[var(--kova-signal)] hover:text-[#050505] font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--kova-signal-text)] inline-flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <ListPlus className="w-4 h-4" />
                    Add to Playlist
                  </button>
                )}

                {/* Synced Lyrics Preview Card */}
                <button
                  type="button"
                  data-testid="dock-lyrics-teaser"
                  onClick={onOpenFullLyrics}
                  className="w-full text-left rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)]/65 hover:border-[var(--kova-signal)] p-3.5 space-y-1.5 transition cursor-pointer"
                >
                  <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-signal-text)]">
                    <span className="flex items-center gap-1.5">
                      <Mic2 className="w-3 h-3" />
                      {lyricsLoading ? 'Loading Lyrics...' : lyricSourceLabel || 'Lyrics'}
                    </span>
                    <span className="text-[var(--kova-muted)]">Expand</span>
                  </div>
                  {lyricsLoading ? (
                    <div className="flex items-center gap-2 text-xs text-[var(--kova-muted)] py-1">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--kova-signal)]" />
                      <span>Fetching synced lyrics...</span>
                    </div>
                  ) : lyricLines.length > 0 ? (
                    <>
                      <div className="text-xs font-medium text-[var(--kova-text)] line-clamp-2">
                        {currentLine || lyricLines[0]?.text}
                      </div>
                      {(nextLine || lyricLines[1]?.text) && (
                        <div className="text-[11px] text-[var(--kova-muted)] truncate">
                          {nextLine || lyricLines[1]?.text}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="text-xs text-[var(--kova-muted)]">
                      No lyrics available for this track yet — click to paste .LRC
                    </div>
                  )}
                </button>

                {/* Audio Chain Quick Card */}
                <div className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-bg)]/60 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)] flex items-center gap-1.5">
                      <Headphones className="w-3 h-3 text-[var(--kova-signal)]" />
                      Signal Chain
                    </span>
                    <button
                      type="button"
                      onClick={onOpenAudioStudio}
                      className="font-mono text-[10px] text-[var(--kova-signal-text)] hover:underline cursor-pointer"
                    >
                      Tune DSP
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={onToggleSpatialAudio}
                      className={`py-1.5 px-2 rounded-lg border font-mono text-[10px] uppercase transition cursor-pointer ${
                        spatialAudio
                          ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)]/12 text-[var(--kova-signal-text)]'
                          : 'border-[var(--kova-line)] text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                      }`}
                    >
                      Spatial {spatialAudio ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={onOpenAudioStudio}
                      className="py-1.5 px-2 rounded-lg border border-[var(--kova-line)] font-mono text-[10px] uppercase text-[var(--kova-text)] truncate cursor-pointer"
                    >
                      {headphoneProfile.replace('_', ' ')}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="py-16 text-center text-xs text-[var(--kova-muted)]">
                Select any track to start playback.
              </div>
            )}
          </>
        )}

        {activeTab === 'lyrics' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between pb-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
                {lyricsLoading ? 'Searching LRCLIB...' : lyricSourceLabel || 'Lyrics'}
              </span>
              <button
                type="button"
                onClick={onOpenFullLyrics}
                className="font-mono text-[10px] text-[var(--kova-signal-text)] hover:underline cursor-pointer"
              >
                Full Stage
              </button>
            </div>
            {lyricsLoading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-[var(--kova-muted)]">
                <Loader2 className="w-5 h-5 animate-spin text-[var(--kova-signal)]" />
                <span>Loading real synced lyrics...</span>
              </div>
            ) : lyricLines.length === 0 ? (
              <div className="py-12 text-center space-y-3">
                <div className="text-xs text-[var(--kova-muted)]">
                  No lyrics found for this track on LRCLIB.
                </div>
                <button
                  type="button"
                  onClick={onOpenFullLyrics}
                  className="px-3 py-1.5 rounded-lg border border-[var(--kova-line)] hover:border-[var(--kova-signal)] font-mono text-[10px] uppercase text-[var(--kova-text)] cursor-pointer"
                >
                  Paste Custom LRC
                </button>
              </div>
            ) : (
              <div className="space-y-1">
                {lyricLines.map((line, idx) => {
                  const active = idx === activeLyricIndex;
                  return (
                    <button
                      key={`${line.timeSec}-${idx}`}
                      ref={active ? activeLyricRef : undefined}
                      type="button"
                      onClick={() => onSeek(line.timeSec)}
                      className={`w-full text-left px-2.5 py-2 rounded-xl transition cursor-pointer flex items-baseline gap-2.5 ${
                        active
                          ? 'bg-[var(--kova-surface-alt)] text-[var(--kova-text)] font-medium'
                          : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)]/40'
                      }`}
                    >
                      <span
                        className={`font-mono text-[10px] tabular-nums shrink-0 ${
                          active ? 'text-[var(--kova-signal)]' : 'opacity-60'
                        }`}
                      >
                        {formatTime(line.timeSec)}
                      </span>
                      <span className="text-xs leading-snug">{line.text}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'queue' && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
                <span className="truncate text-[var(--kova-signal-text)]">{queueSourceLabel}</span>
                <span className="tabular-nums shrink-0">{queue.length} songs</span>
              </div>
              <div className="space-y-1">
                {queue.slice(0, 40).map((item) => {
                  const active = item.id === track?.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectTrack(item)}
                      className={`w-full px-2.5 py-2 rounded-xl flex items-center gap-2.5 text-left transition cursor-pointer ${
                        active
                          ? 'bg-[var(--kova-surface-alt)] text-[var(--kova-text)]'
                          : 'text-[var(--kova-muted)] hover:bg-[var(--kova-surface-alt)]/50 hover:text-[var(--kova-text)]'
                      }`}
                    >
                      <div className="relative w-9 h-9 rounded-lg overflow-hidden border border-[var(--kova-line)] shrink-0">
                        <AlbumArt src={item.coverUrl} alt={item.album} sizes="36px" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className={`text-xs truncate ${active ? 'text-[var(--kova-signal-text)] font-medium' : ''}`}>
                          {item.title}
                        </div>
                        <div className="text-[11px] text-[var(--kova-muted)] truncate">{item.artist}</div>
                      </div>
                      {active && isPlaying && <Play className="w-3 h-3 text-[var(--kova-signal)] fill-current shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Smart Autoplay Next-Up (Strictly outside active playlist, ranked by user taste) */}
            <div className="pt-3 border-t border-[var(--kova-line)] space-y-2" data-testid="dock-smart-autoplay">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--kova-text)] flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-[var(--kova-signal)]" />
                  Smart Autoplay
                </span>
                {onToggleAutoplay && (
                  <button
                    type="button"
                    onClick={onToggleAutoplay}
                    className={`h-6 px-2 rounded-md border font-mono text-[9px] uppercase transition cursor-pointer ${
                      autoplayEnabled
                        ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)]/15 text-[var(--kova-signal-text)] font-semibold'
                        : 'border-[var(--kova-line)] text-[var(--kova-muted)]'
                    }`}
                  >
                    {autoplayEnabled ? 'ON' : 'OFF'}
                  </button>
                )}
              </div>
              <p className="text-[10px] text-[var(--kova-muted)] leading-snug">
                Tracks outside this playlist matched to your listening taste & BPM.
              </p>

              {autoplayLoading ? (
                <div className="py-4 flex items-center gap-2 font-mono text-[10px] text-[var(--kova-muted)]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--kova-signal)]" />
                  <span>Matching recommendations...</span>
                </div>
              ) : autoplayQueue.length === 0 ? (
                <div className="py-3 font-mono text-[10px] text-[var(--kova-muted)]">
                  {autoplayEnabled ? 'Play a playlist to populate taste matches.' : 'Autoplay is paused.'}
                </div>
              ) : (
                <div className="space-y-1">
                  {autoplayQueue.slice(0, 12).map((item) => (
                    <button
                      key={`auto-${item.id}`}
                      type="button"
                      onClick={() => (onSelectAutoplayTrack ? onSelectAutoplayTrack(item) : onSelectTrack(item))}
                      className="w-full px-2.5 py-2 rounded-xl flex items-center gap-2.5 text-left text-[var(--kova-muted)] hover:bg-[var(--kova-surface-alt)]/50 hover:text-[var(--kova-text)] transition cursor-pointer"
                    >
                      <div className="relative w-9 h-9 rounded-lg overflow-hidden border border-[var(--kova-line)] shrink-0">
                        <AlbumArt src={item.coverUrl} alt={item.album} sizes="36px" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs text-[var(--kova-text)] truncate">{item.title}</div>
                        <div className="text-[10px] text-[var(--kova-muted)] truncate">
                          {item.artist}
                          {autoplayReasons[item.id] ? ` · ${autoplayReasons[item.id]}` : ''}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
