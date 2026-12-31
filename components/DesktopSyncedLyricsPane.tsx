'use client';

import React, { useEffect, useRef, useState } from 'react';
import { LocateFixed, Loader2, Mic2, RefreshCw } from 'lucide-react';
import type { LyricLine, Track } from '@/lib/types';
import type { AdaptiveBackdropTheme } from '@/lib/cover-palette';
import { formatTime } from '@/lib/audio-utils';

interface DesktopSyncedLyricsPaneProps {
  track: Track;
  lyrics: LyricLine[];
  lyricsLoading: boolean;
  lyricsSource: string;
  activeLyricIdx: number;
  isPlaying: boolean;
  onSeek: (sec: number) => void;
  onRetryLyrics?: () => void;
  adaptiveBackdrop?: AdaptiveBackdropTheme;
}

export function DesktopSyncedLyricsPane({
  track,
  lyrics,
  lyricsLoading,
  lyricsSource,
  activeLyricIdx,
  isPlaying,
  onSeek,
  onRetryLyrics,
  adaptiveBackdrop,
}: DesktopSyncedLyricsPaneProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);
  const resumeTimerRef = useRef<number | null>(null);
  const [pausedForTrackId, setPausedForTrackId] = useState<string | null>(null);
  const userScrollPaused = pausedForTrackId === track.id;

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (userScrollPaused) return;
    const activeEl = activeLineRef.current;
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLyricIdx, track.id, userScrollPaused]);

  const handleUserBrowseLyrics = () => {
    if (!lyrics.length) return;
    const activeTrackId = track.id;
    setPausedForTrackId(activeTrackId);
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
    }
    resumeTimerRef.current = window.setTimeout(() => {
      setPausedForTrackId((cur) => (cur === activeTrackId ? null : cur));
      resumeTimerRef.current = null;
    }, 6500);
  };

  const handleResumeSync = () => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    setPausedForTrackId(null);
    activeLineRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleLineClick = (timeSec: number) => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    setPausedForTrackId(null);
    onSeek(timeSec);
  };

  const isDark = adaptiveBackdrop ? adaptiveBackdrop.isDark : true;
  const edgeStopTop = adaptiveBackdrop?.surfaceTop || '#000000';
  const edgeStopBottom = adaptiveBackdrop?.surfaceBottom || '#000000';

  return (
    <section
      aria-label="Synchronized Lyrics"
      data-testid="desktop-synced-lyrics-pane"
      style={
        adaptiveBackdrop
          ? { background: adaptiveBackdrop.surfaceBottom }
          : undefined
      }
      className={`hidden lg:flex flex-1 min-w-0 h-full flex-col border-l border-[var(--kova-line)] relative overflow-hidden ${
        isDark ? 'bg-[#0e0e11]' : 'bg-[#ffffff]'
      }`}
    >
      {/* Clean Solid Single-Elevation Pane Header */}
      <div
        className={`px-6 xl:px-8 py-3.5 border-b border-[var(--kova-line)] flex items-center justify-between gap-3 shrink-0 z-10 ${
          isDark ? 'bg-[#141418]' : 'bg-[#f6f5f1]'
        }`}
      >
        <div className="min-w-0 flex items-center gap-3">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--kova-text)] shrink-0">
            <Mic2 className="w-4 h-4 text-[var(--kova-signal)]" />
            <span>Lyrics</span>
          </div>
          <span aria-hidden="true" className="text-[var(--kova-muted)] opacity-50 text-xs">
            /
          </span>
          <span className="text-xs text-[var(--kova-muted)] truncate">
            {lyricsLoading ? 'Syncing timed lyrics...' : lyricsSource || 'Live Synced'}
          </span>
          {isPlaying && lyrics.length > 0 && (
            <span
              className="inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-[var(--kova-signal-text)] shrink-0"
              title="Audio time-synced"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--kova-signal)] animate-pulse" />
              {activeLyricIdx >= 0 ? `${activeLyricIdx + 1}/${lyrics.length}` : `0/${lyrics.length}`}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {userScrollPaused && lyrics.length > 0 && (
            <button
              type="button"
              onClick={handleResumeSync}
              data-testid="desktop-lyrics-resync-btn"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--kova-signal)]/50 bg-[var(--kova-signal)]/15 hover:bg-[var(--kova-signal)]/25 text-xs font-semibold text-[var(--kova-text)] whitespace-nowrap transition cursor-pointer"
            >
              <LocateFixed className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
              Sync to Live
            </button>
          )}
          {onRetryLyrics && !lyricsLoading && (
            <button
              type="button"
              onClick={onRetryLyrics}
              title="Refresh synced lyrics"
              aria-label="Refresh synced lyrics"
              className="w-8 h-8 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Lyrics Body + Soft Edge Gradient Masks */}
      <div className="relative flex-1 min-h-0">
        <div
          aria-hidden="true"
          style={{
            background: `linear-gradient(180deg, ${edgeStopTop} 0%, transparent 100%)`,
          }}
          className="pointer-events-none absolute top-0 inset-x-0 h-12 z-10"
        />
        <div
          aria-hidden="true"
          style={{
            background: `linear-gradient(0deg, ${edgeStopBottom} 0%, transparent 100%)`,
          }}
          className="pointer-events-none absolute bottom-0 inset-x-0 h-16 z-10"
        />

        <div
          ref={scrollContainerRef}
          onWheel={handleUserBrowseLyrics}
          onTouchMove={handleUserBrowseLyrics}
          className="h-full overflow-y-auto px-6 xl:px-10 py-14 scroll-smooth"
        >
          {lyricsLoading ? (
            <div className="h-full min-h-[320px] flex flex-col items-center justify-center gap-3 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-[var(--kova-signal)]" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[var(--kova-text)]">Syncing lyrics...</p>
                <p className="text-xs text-[var(--kova-muted)]">
                  Aligning timestamps for {track.title}
                </p>
              </div>
            </div>
          ) : lyrics.length === 0 ? (
            <div className="h-full min-h-[320px] flex items-center justify-center">
              <div className="max-w-sm rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] px-6 py-8 text-center space-y-3">
                <div className="w-10 h-10 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] flex items-center justify-center mx-auto text-[var(--kova-muted)]">
                  <Mic2 className="w-4 h-4" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[var(--kova-text)]">
                    No synced lyrics available yet
                  </p>
                  <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
                    This track may be instrumental or timed lyrics are not indexed yet.
                  </p>
                </div>
                {onRetryLyrics && (
                  <button
                    type="button"
                    onClick={onRetryLyrics}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] hover:border-[var(--kova-signal)] text-xs font-semibold text-[var(--kova-text)] transition cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Retry Sync
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="max-w-2xl mx-auto space-y-1.5 pb-24">
              {lyrics.map((line, i) => {
                const isActive = i === activeLyricIdx;
                const isPast = activeLyricIdx >= 0 && i < activeLyricIdx;
                return (
                  <button
                    key={`${line.timeSec}-${i}`}
                    ref={isActive ? activeLineRef : undefined}
                    type="button"
                    onClick={() => handleLineClick(line.timeSec)}
                    data-active-lyric={isActive ? 'true' : undefined}
                    className={`group w-full text-left px-4 py-3 rounded-2xl transition-all duration-200 cursor-pointer flex items-baseline gap-4 border ${
                      isActive
                        ? isDark
                          ? 'bg-[#212128] border-white/20 text-white shadow-[0_8px_24px_rgba(0,0,0,0.42)]'
                          : 'bg-[#efeee9] border-slate-900/18 text-slate-950 shadow-[0_8px_24px_rgba(15,23,42,0.08)]'
                        : isPast
                          ? isDark
                            ? 'border-transparent text-[#b8b8c2] hover:text-white hover:bg-[#19191f]'
                            : 'border-transparent text-slate-600 hover:text-slate-950 hover:bg-[#f2f1ec]'
                          : isDark
                            ? 'border-transparent text-[#e2e2ea] hover:text-white hover:bg-[#19191f]'
                            : 'border-transparent text-slate-800 hover:text-slate-950 hover:bg-[#f2f1ec]'
                    }`}
                  >
                    <span
                      className={`font-mono text-[11px] tabular-nums shrink-0 transition-colors ${
                        isActive
                          ? 'text-[var(--kova-signal)] font-semibold'
                          : isDark
                            ? 'text-[#9d9ca6] group-hover:text-white'
                            : 'text-slate-500 group-hover:text-slate-900'
                      }`}
                    >
                      {formatTime(line.timeSec)}
                    </span>
                    <span
                      className={`tracking-tight transition-all duration-200 ${
                        isActive
                          ? 'text-2xl xl:text-[26px] font-bold text-[var(--kova-text)] leading-snug'
                          : 'text-lg xl:text-[19px] font-medium leading-relaxed'
                      }`}
                    >
                      {line.text}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
