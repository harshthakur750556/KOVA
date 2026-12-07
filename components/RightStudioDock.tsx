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
} from 'lucide-react';
import type {
  HeadphoneProfile,
  LyricLine,
  QualityMode,
  RightDockTab,
  Track,
  VideoQuality,
} from '@/lib/types';
import { formatCodecBadge, formatTime } from '@/lib/audio-utils';
import { AlbumArt } from './AlbumArt';
import { AutoVideoCover } from './AutoVideoCover';

interface RightStudioDockProps {
  open: boolean;
  activeTab: RightDockTab;
  onSelectTab: (tab: RightDockTab) => void;
  onClose: () => void;
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  activeVideoId: string | null;
  candidateVideoIds: string[];
  videoStreamUrl: string | null;
  resolvingVideo: boolean;
  videoQuality: VideoQuality;
  onChangeVideoQuality: (q: VideoQuality) => void;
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
  currentTime,
  activeVideoId,
  candidateVideoIds,
  videoStreamUrl,
  resolvingVideo,
  videoQuality,
  onChangeVideoQuality,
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
      className="hidden xl:flex xl:flex-col w-[320px] shrink-0 border-l border-[var(--kova-line)] bg-[var(--kova-surface)] h-full select-none"
      aria-label="Now Playing and Studio Dock"
    >
      {/* Top 3-tab switcher */}
      <div className="h-14 px-3 border-b border-[var(--kova-line)] flex items-center justify-between gap-1">
        <div className="flex items-center gap-1 flex-1 bg-[var(--kova-bg)]/60 p-1 rounded-lg border border-[var(--kova-line)]/70">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                data-testid={`dock-tab-${t.id}`}
                onClick={() => onSelectTab(t.id)}
                className={`relative flex-1 h-7 rounded-md text-[11px] font-medium inline-flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                  active ? 'text-[var(--kova-text)]' : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="dock-tab-active"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-md bg-[var(--kova-surface-alt)] shadow-sm"
                  />
                )}
                <Icon className={`relative z-10 w-3.5 h-3.5 ${active ? 'text-[#ff5a1f]' : ''}`} />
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
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {activeTab === 'now_playing' && (
          <>
            {track ? (
              <>
                {/* Automatic YouTube Music Video replacing Cover Artwork with built-in Quality Settings */}
                <motion.div
                  animate={{ scale: isPlaying ? 1 : 0.97 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                  className="w-full"
                >
                  <AutoVideoCover
                    track={track}
                    activeVideoId={activeVideoId}
                    candidateVideoIds={candidateVideoIds}
                    videoStreamUrl={videoStreamUrl}
                    resolvingVideo={resolvingVideo}
                    isPlaying={isPlaying}
                    currentTime={currentTime}
                    videoQuality={videoQuality}
                    onChangeVideoQuality={onChangeVideoQuality}
                    sizes="288px"
                    testIdPrefix="dock-video"
                    className="w-full aspect-square rounded-2xl border border-[var(--kova-line)] shadow-xl"
                  />
                </motion.div>

                {/* Track Title + Actions */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-[var(--kova-text)] truncate">{track.title}</h3>
                    <p className="text-xs text-[var(--kova-muted)] truncate">{track.artist}</p>
                    <p className="font-mono text-[10px] text-[var(--kova-signal-text)] mt-1 tabular-nums">
                      Full Song · {formatCodecBadge(track, qualityMode)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleLike(track.id)}
                      aria-label="Toggle favorite"
                      className="w-8 h-8 rounded-lg border border-[var(--kova-line)] flex items-center justify-center text-[var(--kova-muted)] hover:text-[#ff5a1f] cursor-pointer"
                    >
                      <Heart className={`w-3.5 h-3.5 ${track.liked ? 'fill-[#ff5a1f] text-[#ff5a1f]' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleOffline(track)}
                      aria-label="Download offline"
                      className="w-8 h-8 rounded-lg border border-[var(--kova-line)] flex items-center justify-center text-[var(--kova-muted)] hover:text-[#ff5a1f] cursor-pointer"
                    >
                      {track.offlineCached ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#ff5a1f]" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Live Synced Lyrics Preview Card (Real LRCLIB Only) */}
                <button
                  type="button"
                  onClick={onOpenFullLyrics}
                  className="w-full text-left rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)]/65 hover:border-[#ff5a1f] p-3.5 space-y-1.5 transition cursor-pointer"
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
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#ff5a1f]" />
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
                      <Headphones className="w-3 h-3 text-[#ff5a1f]" />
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
                          ? 'border-[#ff5a1f] bg-[#ff5a1f]/12 text-[var(--kova-signal-text)]'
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
                <Loader2 className="w-5 h-5 animate-spin text-[#ff5a1f]" />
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
                  className="px-3 py-1.5 rounded-lg border border-[var(--kova-line)] hover:border-[#ff5a1f] font-mono text-[10px] uppercase text-[var(--kova-text)] cursor-pointer"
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
                          active ? 'text-[#ff5a1f]' : 'opacity-60'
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
          <div className="space-y-2">
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
              Up Next ({queue.length})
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
                    {active && isPlaying && <Play className="w-3 h-3 text-[#ff5a1f] fill-current shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
