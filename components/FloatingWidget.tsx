'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  X,
  GripHorizontal,
  ExternalLink,
  Mic2,
  ListMusic,
  ChevronDown,
  ChevronUp,
  Shuffle,
  Repeat,
  Repeat1,
  Radio,
  Search,
  HardDrive,
  Disc3,
  Minimize2,
  Maximize2,
  ArrowRightLeft,
} from 'lucide-react';
import type { AudioWaveFrame } from '@/lib/audio-wave';
import type { AudioSourceId, Playlist, QualityMode, ThemeMode, Track } from '@/lib/types';
import { formatTime } from '@/lib/audio-utils';
import { NekoHeroCat } from './NekoHeroCat';

export interface WidgetTrackItem {
  id: string;
  title: string;
  artist: string;
  album: string;
  coverUrl: string;
  durationSec: number;
  offlineCached?: boolean;
}

export interface WidgetPlaylistItem {
  id: string;
  name: string;
  trackCount: number;
  trackIds: string[];
}

export interface KovaWidgetCardProps {
  theme: ThemeMode;
  track: WidgetTrackItem | null;
  isPlaying: boolean;
  isBuffering?: boolean;
  currentTime: number;
  durationSec: number;
  qualityMode: QualityMode;
  spectrum: number[];
  getWaveFrame?: (bars?: number) => AudioWaveFrame;
  activeLyric: string;
  playlists: WidgetPlaylistItem[];
  allTracks: WidgetTrackItem[];
  activePlaylistId: string | null;
  activePlaylistName: string;
  repeatMode?: 'off' | 'all' | 'one';
  shuffle?: boolean;
  activeSourceLabel?: string | null;
  expandedPlaylist: boolean;
  onToggleExpandedPlaylist: (next: boolean) => void;
  compact: boolean;
  onToggleCompact: () => void;
  showDragHandle?: boolean;
  electronDragRegion?: boolean;
  showPopOutButton?: boolean;
  popOutLabel?: string;
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek?: (sec: number) => void;
  onSelectTrack: (trackId: string, playlistId?: string | null) => void;
  onPlayPlaylist?: (playlistId: string, shuffle?: boolean) => void;
  onCyclePlaylist?: () => void;
  onToggleShuffle?: () => void;
  onCycleRepeat?: () => void;
  onSwitchSource?: (target: AudioSourceId | 'next_match') => void;
  onOpenLyrics?: () => void;
  onPopOut?: () => void;
  onOpenMainApp?: () => void;
}

const KovaWidgetWaveCanvas = React.memo(function KovaWidgetWaveCanvas({
  isPlaying,
  theme,
  spectrum,
  getWaveFrame,
}: {
  isPlaying: boolean;
  theme: ThemeMode;
  spectrum: number[];
  getWaveFrame?: (bars?: number) => AudioWaveFrame;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playingRef = useRef(isPlaying);
  const themeRef = useRef(theme);
  const spectrumRef = useRef(spectrum);
  const getWaveFrameRef = useRef(getWaveFrame);

  useEffect(() => {
    playingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);
  useEffect(() => {
    spectrumRef.current = spectrum;
  }, [spectrum]);
  useEffect(() => {
    getWaveFrameRef.current = getWaveFrame;
  }, [getWaveFrame]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const barsCount = 28;
    const smoothed = new Array<number>(barsCount).fill(0.14);
    let rafId = 0;
    let lastDraw = 0;
    const reduced =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    const draw = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      const interval = reduced ? 1000 / 12 : 1000 / 30;
      if (now - lastDraw >= interval) {
        lastDraw = now;
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        const frame = getWaveFrameRef.current?.(barsCount);
        const liveBars = frame?.bands && frame.bands.length > 0 ? frame.bands : spectrumRef.current;
        const active = playingRef.current;
        const phase = now * 0.004;

        const isLight = themeRef.current === 'light';
        const rootStyle = getComputedStyle(document.documentElement);
        const signal = rootStyle.getPropertyValue('--kova-signal').trim() || '#ff6200';

        const sampleCount = 24;
        const ptsX: number[] = [];
        const ptsY1: number[] = [];
        const ptsY2: number[] = [];

        for (let i = 0; i < sampleCount; i++) {
          const t = i / (sampleCount - 1);
          const x = t * w;
          const srcIdx =
            liveBars.length > 0
              ? Math.min(liveBars.length - 1, Math.floor(t * liveBars.length))
              : 0;
          const raw = liveBars.length > 0 ? liveBars[srcIdx] || 0 : 0;
          const envelope = Math.sin(t * Math.PI);
          const synth = active
            ? 0.25 + 0.2 * Math.sin(phase * 1.15 + t * 8.5)
            : 0.08 + 0.04 * Math.sin(phase * 0.45 + t * 5.0);
          const target = Math.max(
            0.06,
            Math.min(1, active ? Math.max(raw * 0.95, synth) : 0.08 + raw * 0.16),
          );
          smoothed[i] += (target - smoothed[i]) * (target > smoothed[i] ? 0.28 : 0.14);

          const amp1 = smoothed[i] * (0.35 + 0.65 * envelope) * (h * 0.72);
          const amp2 =
            (smoothed[i] * 0.75 +
              0.12 * Math.cos(phase * 0.9 + t * 6.5)) *
            (0.4 + 0.6 * envelope) *
            (h * 0.56);

          ptsX.push(x);
          ptsY1.push(Math.max(4, h - 3 - amp1));
          ptsY2.push(Math.max(6, h - 2 - Math.max(2, amp2)));
        }

        const drawFluidCurve = (
          xs: number[],
          ys: number[],
          fillAlpha: number,
          strokeAlpha: number,
          lineWidth: number,
        ) => {
          ctx.beginPath();
          ctx.moveTo(0, h);
          ctx.lineTo(xs[0], ys[0]);
          for (let i = 0; i < xs.length - 1; i++) {
            const xc = (xs[i] + xs[i + 1]) * 0.5;
            const yc = (ys[i] + ys[i + 1]) * 0.5;
            ctx.quadraticCurveTo(xs[i], ys[i], xc, yc);
          }
          ctx.lineTo(xs[xs.length - 1], ys[ys.length - 1]);
          ctx.lineTo(w, h);
          ctx.closePath();

          const grad = ctx.createLinearGradient(0, 0, 0, h);
          grad.addColorStop(0, signal);
          grad.addColorStop(1, 'transparent');
          ctx.globalAlpha = fillAlpha;
          ctx.fillStyle = grad;
          ctx.fill();

          ctx.beginPath();
          ctx.moveTo(xs[0], ys[0]);
          for (let i = 0; i < xs.length - 1; i++) {
            const xc = (xs[i] + xs[i + 1]) * 0.5;
            const yc = (ys[i] + ys[i + 1]) * 0.5;
            ctx.quadraticCurveTo(xs[i], ys[i], xc, yc);
          }
          ctx.lineTo(xs[xs.length - 1], ys[ys.length - 1]);
          ctx.globalAlpha = strokeAlpha;
          ctx.strokeStyle = signal;
          ctx.lineWidth = lineWidth;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke();
        };

        drawFluidCurve(
          ptsX,
          ptsY2,
          active ? (isLight ? 0.14 : 0.2) : 0.08,
          active ? 0.35 : 0.18,
          1.4,
        );
        drawFluidCurve(
          ptsX,
          ptsY1,
          active ? (isLight ? 0.24 : 0.32) : 0.12,
          active ? 0.88 : 0.34,
          2,
        );
        ctx.globalAlpha = 1;
      }
      rafId = window.requestAnimationFrame(draw);
    };

    const onVis = () => {
      if (!document.hidden && !rafId) {
        rafId = window.requestAnimationFrame(draw);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    rafId = window.requestAnimationFrame(draw);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={280}
      height={44}
      aria-hidden="true"
      className="w-full h-11 block pointer-events-none"
    />
  );
});

export function KovaWidgetCard({
  theme,
  track,
  isPlaying,
  isBuffering = false,
  currentTime,
  durationSec,
  qualityMode,
  spectrum,
  getWaveFrame,
  activeLyric,
  playlists,
  allTracks,
  activePlaylistId,
  activePlaylistName,
  repeatMode = 'off',
  shuffle = false,
  activeSourceLabel = null,
  expandedPlaylist,
  onToggleExpandedPlaylist,
  compact,
  onToggleCompact,
  showDragHandle = true,
  electronDragRegion = false,
  showPopOutButton = true,
  popOutLabel = 'Pop out desktop widget',
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onSelectTrack,
  onPlayPlaylist,
  onCyclePlaylist,
  onToggleShuffle,
  onCycleRepeat,
  onSwitchSource,
  onOpenLyrics,
  onPopOut,
  onOpenMainApp,
}: KovaWidgetCardProps) {
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [coverFailedId, setCoverFailedId] = useState<string | null>(null);

  const effectivePlaylistId = selectedPlaylistId || activePlaylistId || playlists[0]?.id || null;
  const activePlObj = playlists.find((p) => p.id === effectivePlaylistId) || null;
  const effectiveDuration = Math.max(durationSec || track?.durationSec || 0, 1);
  const progressPct = Math.max(0, Math.min(100, (currentTime / effectiveDuration) * 100));

  const trackMap = useMemo(() => {
    const map = new Map<string, WidgetTrackItem>();
    for (const t of allTracks) map.set(t.id, t);
    return map;
  }, [allTracks]);

  const visiblePlaylistTracks = useMemo(() => {
    const baseList = activePlObj
      ? activePlObj.trackIds.map((id) => trackMap.get(id)).filter((t): t is WidgetTrackItem => Boolean(t))
      : allTracks;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return baseList;
    return baseList.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q),
    );
  }, [activePlObj, allTracks, searchQuery, trackMap]);

  const catState = isBuffering ? 'buffering' : isPlaying ? 'playing' : 'idle';
  const qualityText =
    qualityMode === 'data_saver'
      ? 'Saver'
      : qualityMode === 'high_320'
        ? '320 kbps'
        : qualityMode === 'lossless_16'
          ? '16-bit'
          : 'HD';

  const dragStyle = electronDragRegion
    ? ({ WebkitAppRegion: 'drag' } as React.CSSProperties)
    : undefined;
  const noDragStyle = electronDragRegion
    ? ({ WebkitAppRegion: 'no-drag' } as React.CSSProperties)
    : undefined;

  return (
    <div
      data-testid="kova-widget"
      className="w-full rounded-[28px] border border-[var(--kova-glass-border)] bg-[var(--kova-glass-deck)] backdrop-blur-2xl text-[var(--kova-text)] shadow-[0_20px_54px_rgba(15,23,42,0.2)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.62)] overflow-hidden select-none flex flex-col"
      aria-label="KOVA Curved Music Widget"
    >
      {/* Curved Header / Drag Bar */}
      <div
        style={dragStyle}
        className={`px-4 pt-2.5 pb-1.5 flex items-center justify-between gap-2 ${
          showDragHandle ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            style={noDragStyle}
            onClick={() => onToggleExpandedPlaylist(!expandedPlaylist)}
            className="flex items-center gap-1.5 min-w-0 text-left hover:opacity-85 transition cursor-pointer whitespace-nowrap"
            title="Toggle full playlist view"
          >
            {showDragHandle && <GripHorizontal className="w-3.5 h-3.5 text-[var(--kova-muted)] shrink-0" />}
            <span className="text-[12px] font-semibold tracking-tight text-[var(--kova-text)] truncate max-w-[132px]">
              {activePlaylistName || 'KOVA'}
            </span>
            <span className="text-[11px] text-[var(--kova-muted)] shrink-0">
              · {activePlObj ? activePlObj.trackCount : allTracks.length}
            </span>
          </button>

          {onCyclePlaylist && playlists.length > 1 && (
            <button
              type="button"
              style={noDragStyle}
              onClick={onCyclePlaylist}
              data-testid="widget-cycle-playlist-btn"
              title="Switch playlist"
              aria-label="Switch active playlist"
              className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-signal)] hover:bg-[var(--kova-surface-alt)] transition cursor-pointer shrink-0"
            >
              <ArrowRightLeft className="w-3 h-3" />
            </button>
          )}
        </div>

        <div style={noDragStyle} className="flex items-center gap-1 shrink-0">
          {showPopOutButton && onPopOut && (
            <button
              type="button"
              onClick={onPopOut}
              title={popOutLabel}
              aria-label={popOutLabel}
              className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-signal)] hover:bg-[var(--kova-surface-alt)] transition cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onToggleCompact}
            title={compact ? 'Show cat & wave banner' : 'Compact widget'}
            aria-label={compact ? 'Show banner' : 'Compact widget'}
            className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)] transition cursor-pointer"
          >
            {compact ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close widget"
            className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)] transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Hero Cat + Live Audio Wave Banner */}
      {!compact && (
        <div className="relative mx-3 mb-2 h-[82px] rounded-[20px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)]/75 overflow-hidden">
          <div className="absolute inset-x-0 bottom-0 h-[32px] px-2 pb-1 opacity-45 pointer-events-none">
            <KovaWidgetWaveCanvas
              isPlaying={isPlaying}
              theme={theme}
              spectrum={spectrum}
              getWaveFrame={getWaveFrame}
            />
          </div>

          <div className="relative z-10 h-full px-3 flex items-stretch justify-between gap-2">
            <div className="pt-2.5 pb-2 min-w-0 max-w-[60%] flex flex-col justify-start">
              <div className="text-[11px] font-semibold text-[var(--kova-muted)] truncate">
                {qualityText} · {isPlaying ? 'Playing' : isBuffering ? 'Loading' : 'Paused'}
              </div>
              {onOpenLyrics ? (
                <button
                  type="button"
                  onClick={onOpenLyrics}
                  className="mt-1 flex items-center gap-1 text-[11px] font-medium text-[var(--kova-text)] hover:text-[var(--kova-signal)] transition truncate max-w-full cursor-pointer"
                  title="Open synced lyrics"
                >
                  <Mic2 className="w-3 h-3 shrink-0 text-[var(--kova-signal)]" />
                  <span className="truncate">{activeLyric || 'Tap cat for poses'}</span>
                </button>
              ) : (
                <div className="mt-1 text-[11px] font-medium text-[var(--kova-text)]/85 truncate">
                  {activeLyric || 'Tap cat for poses'}
                </div>
              )}
            </div>

            <div className="shrink-0 w-[124px] h-full flex items-end justify-end -mr-2 -mb-1 pointer-events-auto">
              <div className="origin-bottom-right scale-[0.56]">
                <NekoHeroCat theme={theme} catState={catState} getWaveFrame={getWaveFrame} />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Active Track Row + Curved Controls */}
      <div className="px-4 pb-3 pt-1 space-y-2.5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => (onOpenMainApp ? onOpenMainApp() : onToggleExpandedPlaylist(!expandedPlaylist))}
            className="relative w-12 h-12 shrink-0 rounded-[14px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] overflow-hidden cursor-pointer flex items-center justify-center"
            title={onOpenMainApp ? 'Open full app' : 'Expand playlist'}
          >
            {track?.coverUrl && coverFailedId !== track.id ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={track.coverUrl}
                alt={track.album || track.title}
                referrerPolicy="no-referrer"
                onError={() => setCoverFailedId(track.id)}
                className="w-full h-full object-cover"
              />
            ) : (
              <Disc3 className="w-5 h-5 text-[var(--kova-muted)]" />
            )}
          </button>

          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-semibold leading-tight text-[var(--kova-text)] truncate">
              {track?.title || 'No track selected'}
            </div>
            <div className="text-[11px] text-[var(--kova-muted)] truncate mt-0.5">
              {track?.artist || 'Choose a song from playlist'}
            </div>
            <div className="font-mono text-[10px] text-[var(--kova-signal-text)] tabular-nums mt-0.5">
              {formatTime(currentTime)} / {formatTime(effectiveDuration)}
            </div>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous track"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)] transition cursor-pointer"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-10 h-10 rounded-full flex items-center justify-center bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-sm hover:brightness-105 active:scale-95 transition cursor-pointer"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={onNext}
              aria-label="Next track"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)] transition cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Interactive Timeline Scrubber + Timestamps */}
        <div className="space-y-1">
          <div className="relative h-4 flex items-center group">
            <div className="w-full h-1.5 rounded-full bg-[var(--kova-surface-alt)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--kova-signal)] transition-[width] duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[var(--kova-signal)] ring-2 ring-[var(--kova-surface)] shadow-sm opacity-85 group-hover:opacity-100 transition-opacity"
              style={{ left: `${progressPct}%` }}
            />
            <input
              type="range"
              min={0}
              max={effectiveDuration}
              step={1}
              value={Math.min(currentTime, effectiveDuration)}
              disabled={!onSeek || !track}
              onChange={(e) => onSeek?.(Number(e.target.value))}
              aria-label="Seek track timeline"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-default"
            />
          </div>

          <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[var(--kova-muted)]">
            <span>{formatTime(currentTime)}</span>
            {activeSourceLabel && (
              <span className="truncate max-w-[140px] text-[var(--kova-signal-text)] font-sans font-medium">
                {activeSourceLabel}
              </span>
            )}
            <span>-{formatTime(Math.max(0, effectiveDuration - currentTime))}</span>
          </div>
        </div>

        {/* Full Playback & Playlist Control Strip */}
        <div className="flex items-center gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={() => onToggleExpandedPlaylist(!expandedPlaylist)}
            data-testid="widget-expand-playlist-btn"
            className="flex-1 h-9 px-3 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)]/75 hover:border-[var(--kova-signal)]/50 transition flex items-center justify-between gap-2 text-[12px] font-medium text-[var(--kova-text)] cursor-pointer whitespace-nowrap min-w-0"
          >
            <span className="flex items-center gap-2 min-w-0">
              <ListMusic className="w-3.5 h-3.5 text-[var(--kova-signal)] shrink-0" />
              <span className="truncate">
                {expandedPlaylist ? 'Hide playlist' : 'Playlist queue'}
              </span>
            </span>
            {expandedPlaylist ? (
              <ChevronUp className="w-3.5 h-3.5 text-[var(--kova-muted)] shrink-0" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-[var(--kova-muted)] shrink-0" />
            )}
          </button>

          {onToggleShuffle && (
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label="Toggle shuffle"
              aria-pressed={shuffle}
              title={shuffle ? 'Shuffle on' : 'Shuffle off'}
              className={`h-9 w-9 shrink-0 rounded-xl border transition flex items-center justify-center cursor-pointer ${
                shuffle
                  ? 'border-[var(--kova-signal)]/60 bg-[var(--kova-signal)]/15 text-[var(--kova-signal)]'
                  : 'border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)]/75 text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
              }`}
            >
              <Shuffle className="w-3.5 h-3.5" />
            </button>
          )}

          {onCycleRepeat && (
            <button
              type="button"
              onClick={onCycleRepeat}
              aria-label="Cycle repeat mode"
              title={`Repeat: ${repeatMode}`}
              className={`h-9 w-9 shrink-0 rounded-xl border transition flex items-center justify-center cursor-pointer ${
                repeatMode !== 'off'
                  ? 'border-[var(--kova-signal)]/60 bg-[var(--kova-signal)]/15 text-[var(--kova-signal)]'
                  : 'border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)]/75 text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
              }`}
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="w-3.5 h-3.5" />
              ) : (
                <Repeat className="w-3.5 h-3.5" />
              )}
            </button>
          )}

          {onSwitchSource && track && (
            <button
              type="button"
              onClick={() => onSwitchSource('next_match')}
              aria-label="Switch audio source"
              title="Switch audio source / next match"
              className="h-9 w-9 shrink-0 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)]/75 hover:border-[var(--kova-signal)]/50 hover:text-[var(--kova-signal)] text-[var(--kova-muted)] flex items-center justify-center transition cursor-pointer"
            >
              <Radio className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Expandable Full Playlist Popup Section */}
      <AnimatePresence initial={false}>
        {expandedPlaylist && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            data-testid="widget-playlist-popup"
            className="border-t border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)]/55 overflow-hidden flex flex-col"
          >
            <div className="px-3.5 pt-2.5 pb-2 space-y-2">
              {playlists.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {playlists.map((pl) => {
                    const active = pl.id === effectivePlaylistId;
                    return (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => setSelectedPlaylistId(pl.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition cursor-pointer ${
                          active
                            ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                            : 'bg-[var(--kova-glass)] text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                        }`}
                      >
                        {pl.name} · {pl.trackCount}
                      </button>
                    );
                  })}
                </div>
              )}

              {onPlayPlaylist && effectivePlaylistId && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onPlayPlaylist(effectivePlaylistId, false)}
                    className="flex-1 h-8 rounded-lg bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 hover:brightness-105 transition cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    Play playlist
                  </button>
                  <button
                    type="button"
                    onClick={() => onPlayPlaylist(effectivePlaylistId, true)}
                    className="h-8 px-3 rounded-lg border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-[11px] font-semibold text-[var(--kova-text)] hover:border-[var(--kova-signal)]/50 inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Shuffle className="w-3 h-3 text-[var(--kova-signal)]" />
                    Shuffle all
                  </button>
                </div>
              )}

              <div className="relative flex items-center">
                <Search className="w-3.5 h-3.5 text-[var(--kova-muted)] absolute left-2.5 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter songs in playlist..."
                  aria-label="Filter songs in widget playlist"
                  className="w-full h-8 pl-8 pr-3 rounded-lg border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-[12px] text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] focus:outline-none focus:border-[var(--kova-signal)]"
                />
              </div>
            </div>

            <div className="max-h-[240px] overflow-y-auto px-2 pb-2.5 space-y-0.5">
              {visiblePlaylistTracks.length === 0 ? (
                <div className="px-3 py-6 text-center text-[12px] text-[var(--kova-muted)]">
                  No matching tracks in this playlist.
                </div>
              ) : (
                visiblePlaylistTracks.slice(0, 60).map((item) => {
                  const isCurrent = track?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectTrack(item.id, effectivePlaylistId)}
                      className={`w-full px-2 py-2 rounded-xl flex items-center gap-2.5 text-left transition cursor-pointer ${
                        isCurrent
                          ? 'bg-[var(--kova-signal)]/15 text-[var(--kova-text)]'
                          : 'hover:bg-[var(--kova-glass)] text-[var(--kova-text)]'
                      }`}
                    >
                      <div className="w-9 h-9 shrink-0 rounded-lg overflow-hidden bg-[var(--kova-glass)] flex items-center justify-center">
                        {item.coverUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.coverUrl}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Disc3 className="w-4 h-4 text-[var(--kova-muted)]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-[12px] font-medium truncate ${
                            isCurrent ? 'text-[var(--kova-signal-text)] font-semibold' : ''
                          }`}
                        >
                          {item.title}
                        </div>
                        <div className="text-[11px] text-[var(--kova-muted)] truncate flex items-center gap-1">
                          {item.offlineCached && (
                            <HardDrive className="w-2.5 h-2.5 text-[var(--kova-signal)] shrink-0" />
                          )}
                          <span className="truncate">{item.artist}</span>
                        </div>
                      </div>
                      <div className="font-mono text-[10px] text-[var(--kova-muted)] tabular-nums shrink-0">
                        {isCurrent && isPlaying ? '▶' : formatTime(item.durationSec)}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface FloatingWidgetProps {
  open: boolean;
  theme?: ThemeMode;
  track: Track | null;
  isPlaying: boolean;
  isBuffering?: boolean;
  currentTime: number;
  durationSec?: number;
  qualityMode: QualityMode;
  spectrum: number[];
  getWaveFrame?: (bars?: number) => AudioWaveFrame;
  activeLyric: string;
  playlists?: Playlist[];
  allTracks?: Track[];
  activePlaylistId?: string | null;
  activePlaylistName?: string;
  repeatMode?: 'off' | 'all' | 'one';
  shuffle?: boolean;
  activeSourceLabel?: string | null;
  expandedPlaylist?: boolean;
  onExpandedPlaylistChange?: (next: boolean) => void;
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek?: (sec: number) => void;
  onSelectTrack?: (track: Track, playlistId?: string | null) => void;
  onPlayPlaylist?: (playlistId: string, shuffle?: boolean) => void;
  onCyclePlaylist?: () => void;
  onToggleShuffle?: () => void;
  onCycleRepeat?: () => void;
  onSwitchSource?: (target: AudioSourceId | 'next_match') => void;
  onOpenLyrics: () => void;
  onPopOutDocumentPip: () => void;
}

export function FloatingWidget({
  open,
  theme = 'dark',
  track,
  isPlaying,
  isBuffering = false,
  currentTime,
  durationSec = 0,
  qualityMode,
  spectrum,
  getWaveFrame,
  activeLyric,
  playlists = [],
  allTracks = [],
  activePlaylistId = null,
  activePlaylistName = 'Library',
  repeatMode = 'off',
  shuffle = false,
  activeSourceLabel = null,
  expandedPlaylist,
  onExpandedPlaylistChange,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onSelectTrack,
  onPlayPlaylist,
  onCyclePlaylist,
  onToggleShuffle,
  onCycleRepeat,
  onSwitchSource,
  onOpenLyrics,
  onPopOutDocumentPip,
}: FloatingWidgetProps) {
  const [compact, setCompact] = useState(false);
  const [localExpanded, setLocalExpanded] = useState(false);
  const isExpanded = expandedPlaylist !== undefined ? expandedPlaylist : localExpanded;
  const setExpanded = (next: boolean) => {
    setLocalExpanded(next);
    onExpandedPlaylistChange?.(next);
  };

  const trackMap = useMemo(() => new Map(allTracks.map((t) => [t.id, t])), [allTracks]);

  const widgetPlaylists = useMemo<WidgetPlaylistItem[]>(
    () =>
      playlists.map((p) => ({
        id: p.id,
        name: p.name,
        trackCount: p.trackIds.length,
        trackIds: p.trackIds,
      })),
    [playlists],
  );

  const widgetTracks = useMemo<WidgetTrackItem[]>(
    () =>
      allTracks.map((t) => ({
        id: t.id,
        title: t.title,
        artist: t.artist,
        album: t.album,
        coverUrl: t.coverUrl,
        durationSec: t.durationSec,
        offlineCached: t.offlineCached,
      })),
    [allTracks],
  );

  const currentItem: WidgetTrackItem | null = track
    ? {
        id: track.id,
        title: track.title,
        artist: track.artist,
        album: track.album,
        coverUrl: track.coverUrl,
        durationSec: durationSec || track.durationSec,
        offlineCached: track.offlineCached,
      }
    : null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          drag
          dragMomentum={false}
          initial={{ opacity: 0, scale: 0.94, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 16 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="fixed bottom-28 lg:bottom-24 right-3 sm:right-6 z-40 w-[min(368px,calc(100vw-24px))]"
        >
          <KovaWidgetCard
            theme={theme}
            track={currentItem}
            isPlaying={isPlaying}
            isBuffering={isBuffering}
            currentTime={currentTime}
            durationSec={durationSec || track?.durationSec || 0}
            qualityMode={qualityMode}
            spectrum={spectrum}
            getWaveFrame={getWaveFrame}
            activeLyric={activeLyric}
            playlists={widgetPlaylists}
            allTracks={widgetTracks}
            activePlaylistId={activePlaylistId}
            activePlaylistName={activePlaylistName}
            repeatMode={repeatMode}
            shuffle={shuffle}
            activeSourceLabel={activeSourceLabel}
            expandedPlaylist={isExpanded}
            onToggleExpandedPlaylist={setExpanded}
            compact={compact}
            onToggleCompact={() => setCompact((c) => !c)}
            onClose={onClose}
            onTogglePlay={onTogglePlay}
            onPrev={onPrev}
            onNext={onNext}
            onSeek={onSeek}
            onSelectTrack={(trackId, playlistId) => {
              const found = trackMap.get(trackId);
              if (found) onSelectTrack?.(found, playlistId);
            }}
            onPlayPlaylist={onPlayPlaylist}
            onCyclePlaylist={onCyclePlaylist}
            onToggleShuffle={onToggleShuffle}
            onCycleRepeat={onCycleRepeat}
            onSwitchSource={onSwitchSource}
            onOpenLyrics={onOpenLyrics}
            onPopOut={onPopOutDocumentPip}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
