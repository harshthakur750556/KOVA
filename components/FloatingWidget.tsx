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
  syncedQueueTracks?: WidgetTrackItem[];
  syncedQueueLabel?: string;
  isCollectionQueue?: boolean;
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
  isBuffering = false,
  theme,
  spectrum,
  getWaveFrame,
  heightClass = 'h-[54px]',
}: {
  isPlaying: boolean;
  isBuffering?: boolean;
  theme: ThemeMode;
  spectrum: number[];
  getWaveFrame?: (bars?: number) => AudioWaveFrame;
  heightClass?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playingRef = useRef(isPlaying);
  const bufferingRef = useRef(isBuffering);
  const themeRef = useRef(theme);
  const spectrumRef = useRef(spectrum);
  const getWaveFrameRef = useRef(getWaveFrame);

  useEffect(() => {
    playingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    bufferingRef.current = isBuffering;
  }, [isBuffering]);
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

    const sampleCount = 36;
    const smoothed = new Array<number>(sampleCount).fill(0.08);
    let rafId = 0;
    let lastDraw = 0;
    let logicalW = 320;
    let logicalH = 54;

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      logicalW = rect.width;
      logicalH = rect.height;
      const nextW = Math.round(rect.width * dpr);
      const nextH = Math.round(rect.height * dpr);
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    syncSize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null;
    ro?.observe(canvas);

    const reduced =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    const drawRibbon = (
      xs: number[],
      ys: number[],
      baseY: number,
      signal: string,
      fillAlpha: number,
      strokeAlpha: number,
      lineWidth: number,
    ) => {
      if (xs.length < 2) return;
      const grad = ctx.createLinearGradient(0, Math.max(0, baseY - logicalH * 0.55), 0, logicalH);
      grad.addColorStop(0, signal);
      grad.addColorStop(1, 'transparent');

      ctx.beginPath();
      ctx.moveTo(xs[0], baseY);
      ctx.lineTo(xs[0], ys[0]);
      for (let i = 0; i < xs.length - 1; i++) {
        const xc = (xs[i] + xs[i + 1]) * 0.5;
        const yc = (ys[i] + ys[i + 1]) * 0.5;
        ctx.quadraticCurveTo(xs[i], ys[i], xc, yc);
      }
      ctx.lineTo(xs[xs.length - 1], ys[ys.length - 1]);
      ctx.lineTo(xs[xs.length - 1], baseY);
      ctx.closePath();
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

    const draw = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      const interval = reduced ? 1000 / 12 : 1000 / 32;
      if (now - lastDraw >= interval) {
        lastDraw = now;
        const w = logicalW;
        const h = logicalH;
        const centerY = h * 0.56;
        ctx.clearRect(0, 0, w, h);

        const frame = getWaveFrameRef.current?.(sampleCount);
        const liveBars = frame?.bands && frame.bands.length > 0 ? frame.bands : spectrumRef.current;
        const active = playingRef.current;
        const buffering = bufferingRef.current;
        const phase = now * (buffering ? 0.0052 : 0.0036);
        const isLight = themeRef.current === 'light';
        const signal =
          getComputedStyle(document.documentElement).getPropertyValue('--kova-signal').trim() ||
          '#e86f3f';

        const xs: number[] = [];
        const leadUpper: number[] = [];
        const midUpper: number[] = [];
        const farUpper: number[] = [];
        const mirrorLower: number[] = [];

        for (let i = 0; i < sampleCount; i++) {
          const t = i / (sampleCount - 1);
          const x = t * w;
          const srcIdx =
            liveBars.length > 0
              ? Math.min(liveBars.length - 1, Math.floor(t * liveBars.length))
              : 0;
          const raw = liveBars.length > 0 ? liveBars[srcIdx] || 0 : 0;
          // Smooth bell taper so ribbons glide cleanly from the edges
          const envelope = Math.pow(Math.sin(t * Math.PI), 1.15);

          const flowA = Math.sin(phase * 1.1 + t * Math.PI * 3.1);
          const flowB = Math.cos(phase * 0.85 - t * Math.PI * 2.4);
          const flowC = Math.sin(phase * 0.65 + t * Math.PI * 4.2);

          const target = active
            ? Math.max(0.14, Math.min(1, Math.max(raw * 0.92, 0.28 + 0.24 * Math.abs(flowA))))
            : buffering
              ? 0.2 + 0.14 * Math.abs(Math.sin(phase * 1.2 + t * Math.PI * 2.2))
              : 0.045 + 0.02 * Math.sin(phase * 0.4 + t * Math.PI * 2);

          smoothed[i] += (target - smoothed[i]) * (target > smoothed[i] ? 0.26 : 0.13);

          const ampLead = smoothed[i] * envelope * (h * 0.42);
          const ampMid =
            (smoothed[i] * 0.72 + (active ? 0.08 : 0.015) * flowB) * envelope * (h * 0.36);
          const ampFar =
            (smoothed[i] * 0.5 + (active ? 0.09 : 0.012) * flowC) * envelope * (h * 0.32);

          xs.push(x);
          leadUpper.push(Math.max(4, centerY - ampLead * (0.72 + 0.28 * flowA)));
          midUpper.push(Math.max(5, centerY - ampMid * (0.68 + 0.32 * flowB)));
          farUpper.push(Math.max(6, centerY - ampFar));
          mirrorLower.push(Math.min(h - 3, centerY + ampLead * (0.45 + 0.22 * flowB)));
        }

        // Subtle calm center horizon line
        ctx.beginPath();
        ctx.moveTo(0, centerY);
        ctx.lineTo(w, centerY);
        ctx.globalAlpha = active ? (isLight ? 0.16 : 0.14) : 0.1;
        ctx.strokeStyle = signal;
        ctx.lineWidth = 1;
        ctx.stroke();

        // Far ambient silk ribbon
        drawRibbon(
          xs,
          farUpper,
          h,
          signal,
          active ? (isLight ? 0.08 : 0.12) : 0.04,
          active ? 0.24 : 0.14,
          1.2,
        );
        // Subtle lower reflection wave for depth
        drawRibbon(
          xs,
          mirrorLower,
          centerY,
          signal,
          active ? (isLight ? 0.07 : 0.1) : 0.025,
          active ? 0.22 : 0.1,
          1.15,
        );
        // Mid counter-harmonic ribbon
        drawRibbon(
          xs,
          midUpper,
          centerY,
          signal,
          active ? (isLight ? 0.12 : 0.18) : 0.05,
          active ? 0.44 : 0.2,
          1.5,
        );
        // Lead bright fluid silk ribbon
        drawRibbon(
          xs,
          leadUpper,
          centerY,
          signal,
          active ? (isLight ? 0.2 : 0.26) : 0.08,
          active ? 0.94 : 0.36,
          2.1,
        );

        ctx.globalAlpha = 1;
      }
      if (!playingRef.current && !bufferingRef.current) {
        rafId = 0;
        return;
      }
      rafId = window.requestAnimationFrame(draw);
    };

    const onVis = () => {
      if (!document.hidden && !rafId && (playingRef.current || bufferingRef.current)) {
        rafId = window.requestAnimationFrame(draw);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    // Draw initial frame immediately; loop only while actively playing or buffering
    lastDraw = 0;
    rafId = window.requestAnimationFrame(draw);
    return () => {
      ro?.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying, isBuffering]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`w-full ${heightClass} block pointer-events-none`}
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
  syncedQueueTracks,
  syncedQueueLabel,
  isCollectionQueue = true,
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

  const usingSyncedQueue = !selectedPlaylistId && Boolean(syncedQueueTracks && syncedQueueTracks.length > 0);
  const visiblePlaylistTracks = useMemo(() => {
    const baseList = usingSyncedQueue && syncedQueueTracks
      ? syncedQueueTracks
      : activePlObj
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
  }, [usingSyncedQueue, syncedQueueTracks, activePlObj, allTracks, searchQuery, trackMap]);

  const qualityText =
    qualityMode === 'data_saver'
      ? 'Saver'
      : qualityMode === 'high_320'
        ? '320 kbps'
        : qualityMode === 'lossless_16'
          ? '16-bit'
          : 'HD';

  const statusMeta = activeSourceLabel
    ? `${qualityText} · ${activeSourceLabel}`
    : isBuffering
      ? `${qualityText} · Buffering`
      : isPlaying
        ? `${qualityText} · Now playing`
        : `${qualityText} · Paused`;

  const dragStyle = electronDragRegion
    ? ({ WebkitAppRegion: 'drag' } as React.CSSProperties)
    : undefined;
  const noDragStyle = electronDragRegion
    ? ({ WebkitAppRegion: 'no-drag' } as React.CSSProperties)
    : undefined;

  const queueCount = usingSyncedQueue && syncedQueueTracks
    ? syncedQueueTracks.length
    : activePlObj
      ? activePlObj.trackCount
      : allTracks.length;
  const headerQueueLabel = usingSyncedQueue && syncedQueueLabel
    ? syncedQueueLabel
    : !isCollectionQueue && syncedQueueLabel
      ? syncedQueueLabel
      : activePlaylistName || 'KOVA';

  return (
    <div
      data-testid="kova-widget"
      className="w-full rounded-[28px] border border-[var(--kova-glass-border)] bg-[var(--kova-glass-deck)] backdrop-blur-2xl text-[var(--kova-text)] shadow-[0_22px_60px_rgba(15,23,42,0.22)] dark:shadow-[0_28px_72px_rgba(0,0,0,0.68)] overflow-hidden select-none flex flex-col"
      aria-label="KOVA Curved Music Widget"
    >
      {/* Quiet Top Chrome */}
      <div
        style={dragStyle}
        className={`h-11 px-4 flex items-center justify-between gap-2 ${
          showDragHandle ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            style={noDragStyle}
            onClick={() => onToggleExpandedPlaylist(!expandedPlaylist)}
            className="flex items-center gap-1.5 min-w-0 text-left hover:opacity-80 transition cursor-pointer whitespace-nowrap"
            title="Toggle playlist queue"
          >
            {showDragHandle && (
              <GripHorizontal className="w-3.5 h-3.5 text-[var(--kova-muted)] shrink-0" />
            )}
            <span className="text-[12px] font-semibold tracking-tight text-[var(--kova-text)] truncate max-w-[164px]">
              {headerQueueLabel}
            </span>
            <span className="text-[11px] font-mono tabular-nums text-[var(--kova-muted)] shrink-0">
              {queueCount}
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
              className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-signal)] hover:bg-[var(--kova-surface-alt)] transition cursor-pointer shrink-0"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div style={noDragStyle} className="flex items-center gap-0.5 shrink-0">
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
            title={compact ? 'Show fluid wave & lyrics' : 'Compact player'}
            aria-label={compact ? 'Expand wave view' : 'Compact widget'}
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

      {/* Spacious Now-Playing Hero */}
      <div className="px-5 pt-0.5 pb-2 flex items-center gap-3.5">
        <button
          type="button"
          onClick={() => (onOpenMainApp ? onOpenMainApp() : onToggleExpandedPlaylist(!expandedPlaylist))}
          className="relative w-14 h-14 shrink-0 rounded-2xl bg-[var(--kova-surface-alt)] overflow-hidden cursor-pointer flex items-center justify-center shadow-[0_10px_24px_rgba(15,23,42,0.18)] dark:shadow-[0_12px_28px_rgba(0,0,0,0.52)]"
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
            <Disc3 className="w-6 h-6 text-[var(--kova-muted)]" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-semibold tracking-tight leading-snug text-[var(--kova-text)] truncate">
            {track?.title || 'No track selected'}
          </div>
          <div className="text-[12.5px] leading-snug text-[var(--kova-muted)] truncate mt-0.5">
            {track?.artist || 'Choose a song from playlist'}
          </div>
          <div className="text-[11px] text-[var(--kova-signal-text)] truncate mt-1">
            {statusMeta}
          </div>
        </div>
      </div>

      {/* Dedicated Full-Width Smooth Fluid Bezier Wave */}
      {!compact && (
        <div className="px-5 pt-1 pb-1">
          <KovaWidgetWaveCanvas
            isPlaying={isPlaying}
            isBuffering={isBuffering}
            theme={theme}
            spectrum={spectrum}
            getWaveFrame={getWaveFrame}
            heightClass="h-[54px]"
          />
          {activeLyric && (
            onOpenLyrics ? (
              <button
                type="button"
                onClick={onOpenLyrics}
                className="mt-1 w-full flex items-center justify-center gap-1.5 text-[11.5px] text-[var(--kova-muted)] hover:text-[var(--kova-signal-text)] transition truncate cursor-pointer"
                title="Open synced lyrics"
              >
                <Mic2 className="w-3 h-3 shrink-0 text-[var(--kova-signal)]" />
                <span className="truncate">{activeLyric}</span>
              </button>
            ) : (
              <div className="mt-1 text-center text-[11.5px] text-[var(--kova-muted)] truncate">
                {activeLyric}
              </div>
            )
          )}
        </div>
      )}

      {/* Interactive Timeline Scrubber (single timestamp source) */}
      <div className="px-5 pt-2">
        <div className="relative h-6 flex items-center group">
          <div className="w-full h-[3px] group-hover:h-1 rounded-full bg-[var(--kova-surface-alt)] overflow-hidden transition-[height] duration-150">
            <div
              className="h-full rounded-full bg-[var(--kova-signal)] transition-[width] duration-150"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-[var(--kova-signal)] ring-2 ring-[var(--kova-surface)] shadow-[0_0_10px_rgba(255,98,0,0.45)] opacity-90 group-hover:scale-110 transition-transform"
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
        <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums text-[var(--kova-muted)] -mt-0.5">
          <span>{formatTime(currentTime)}</span>
          <span>-{formatTime(Math.max(0, effectiveDuration - currentTime))}</span>
        </div>
      </div>

      {/* Centered Generous Transport Deck */}
      <div className="px-5 pt-2 pb-3 flex items-center justify-center gap-2.5">
        {onToggleShuffle ? (
          <button
            type="button"
            onClick={onToggleShuffle}
            aria-label="Toggle shuffle"
            aria-pressed={shuffle}
            title={shuffle ? 'Shuffle on' : 'Shuffle off'}
            className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer ${
              shuffle
                ? 'text-[var(--kova-signal)] bg-[var(--kova-signal)]/12'
                : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)]'
            }`}
          >
            <Shuffle className="w-4 h-4" />
          </button>
        ) : (
          <span className="w-10 h-10 shrink-0" aria-hidden="true" />
        )}

        <button
          type="button"
          onClick={onPrev}
          aria-label="Previous track"
          className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)] active:scale-95 transition cursor-pointer"
        >
          <SkipBack className="w-[18px] h-[18px]" />
        </button>

        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          className="w-[54px] h-[54px] rounded-full flex items-center justify-center bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-[0_10px_24px_rgba(255,98,0,0.34)] hover:brightness-105 active:scale-95 transition cursor-pointer"
        >
          {isPlaying ? (
            <Pause className="w-5 h-5 fill-current" />
          ) : (
            <Play className="w-5 h-5 fill-current ml-0.5" />
          )}
        </button>

        <button
          type="button"
          onClick={onNext}
          aria-label="Next track"
          className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)] active:scale-95 transition cursor-pointer"
        >
          <SkipForward className="w-[18px] h-[18px]" />
        </button>

        {onCycleRepeat ? (
          <button
            type="button"
            onClick={onCycleRepeat}
            aria-label="Cycle repeat mode"
            title={`Repeat: ${repeatMode}`}
            className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer ${
              repeatMode !== 'off'
                ? 'text-[var(--kova-signal)] bg-[var(--kova-signal)]/12'
                : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)]'
            }`}
          >
            {repeatMode === 'one' ? (
              <Repeat1 className="w-4 h-4" />
            ) : (
              <Repeat className="w-4 h-4" />
            )}
          </button>
        ) : (
          <span className="w-10 h-10 shrink-0" aria-hidden="true" />
        )}
      </div>

      {/* Quiet Bottom Utility Strip */}
      <div className="px-5 h-11 border-t border-[var(--kova-line)] flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onToggleExpandedPlaylist(!expandedPlaylist)}
          data-testid="widget-expand-playlist-btn"
          className="flex items-center gap-2 text-[12px] font-medium text-[var(--kova-text)] hover:text-[var(--kova-signal)] transition cursor-pointer whitespace-nowrap min-w-0"
        >
          <ListMusic className="w-4 h-4 text-[var(--kova-signal)] shrink-0" />
          <span className="truncate">
            {expandedPlaylist ? 'Hide queue' : 'Playlist queue'}
          </span>
          {expandedPlaylist ? (
            <ChevronUp className="w-3.5 h-3.5 text-[var(--kova-muted)] shrink-0" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-[var(--kova-muted)] shrink-0" />
          )}
        </button>

        {onSwitchSource && track && (
          <button
            type="button"
            onClick={() => onSwitchSource('next_match')}
            aria-label="Switch audio source"
            title="Switch audio source / next match"
            className="flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--kova-muted)] hover:text-[var(--kova-signal)] transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Radio className="w-3.5 h-3.5 shrink-0" />
            <span>Switch source</span>
          </button>
        )}
      </div>

      {/* Expandable Full Playlist Queue */}
      <AnimatePresence initial={false}>
        {expandedPlaylist && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            data-testid="widget-playlist-popup"
            className="border-t border-[var(--kova-line)] bg-[var(--kova-surface-alt)] overflow-hidden flex flex-col"
          >
            <div className="px-4 pt-3 pb-2 space-y-2.5">
              {playlists.length > 0 && (
                <div className="flex items-center gap-3 overflow-x-auto pb-1 border-b border-[var(--kova-line)]/70">
                  {playlists.map((pl) => {
                    const active = pl.id === effectivePlaylistId;
                    return (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => setSelectedPlaylistId(pl.id)}
                        className={`relative pb-1.5 text-[12px] whitespace-nowrap shrink-0 transition cursor-pointer ${
                          active
                            ? 'font-semibold text-[var(--kova-text)]'
                            : 'font-medium text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                        }`}
                      >
                        {pl.name}
                        <span className="ml-1 text-[10.5px] font-mono opacity-65">
                          {pl.trackCount}
                        </span>
                        {active && (
                          <span className="absolute inset-x-0 -bottom-[5px] h-[2px] rounded-full bg-[var(--kova-signal)]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {onPlayPlaylist && effectivePlaylistId && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onPlayPlaylist(effectivePlaylistId, false)}
                    className="flex-1 h-9 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 hover:brightness-105 active:scale-[0.99] transition cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Play playlist
                  </button>
                  <button
                    type="button"
                    onClick={() => onPlayPlaylist(effectivePlaylistId, true)}
                    className="h-9 px-3.5 rounded-xl bg-[var(--kova-surface-alt)] text-[12px] font-medium text-[var(--kova-text)] hover:text-[var(--kova-signal)] inline-flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                  >
                    <Shuffle className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                    Shuffle
                  </button>
                </div>
              )}

              <div className="relative flex items-center">
                <Search className="w-3.5 h-3.5 text-[var(--kova-muted)] absolute left-3 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter songs in playlist..."
                  aria-label="Filter songs in widget playlist"
                  className="w-full h-9 pl-9 pr-3 rounded-xl bg-[var(--kova-surface-alt)]/90 text-[12px] text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--kova-signal)]/60"
                />
              </div>
            </div>

            <div className="max-h-[256px] overflow-y-auto px-2.5 pb-3 space-y-0.5">
              {visiblePlaylistTracks.length === 0 ? (
                <div className="px-3 py-7 text-center text-[12px] text-[var(--kova-muted)]">
                  No matching tracks in this playlist.
                </div>
              ) : (
                visiblePlaylistTracks.map((item) => {
                  const isCurrent = track?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectTrack(item.id, effectivePlaylistId)}
                      className={`w-full min-h-[52px] px-2.5 py-2 rounded-xl flex items-center gap-3 text-left transition cursor-pointer ${
                        isCurrent
                          ? 'bg-[var(--kova-signal)]/12 text-[var(--kova-text)]'
                          : 'hover:bg-[var(--kova-surface-alt)]/80 text-[var(--kova-text)]'
                      }`}
                    >
                      <div className="w-9 h-9 shrink-0 rounded-lg overflow-hidden bg-[var(--kova-surface-alt)] flex items-center justify-center">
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
                          className={`text-[12.5px] font-medium truncate ${
                            isCurrent ? 'text-[var(--kova-signal-text)] font-semibold' : ''
                          }`}
                        >
                          {item.title}
                        </div>
                        <div className="text-[11px] text-[var(--kova-muted)] truncate flex items-center gap-1 mt-0.5">
                          {item.offlineCached && (
                            <HardDrive className="w-2.5 h-2.5 text-[var(--kova-signal)] shrink-0" />
                          )}
                          <span className="truncate">{item.artist}</span>
                        </div>
                      </div>
                      <div className="font-mono text-[10.5px] text-[var(--kova-muted)] tabular-nums shrink-0">
                        {isCurrent && isPlaying ? (
                          <span className="inline-block w-2 h-2 rounded-full bg-[var(--kova-signal)] animate-pulse" />
                        ) : (
                          formatTime(item.durationSec)
                        )}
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
  syncedQueueTracks?: Track[];
  syncedQueueLabel?: string;
  isCollectionQueue?: boolean;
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
  syncedQueueTracks,
  syncedQueueLabel,
  isCollectionQueue = true,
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

  const trackMap = useMemo(() => {
    const map = new Map(allTracks.map((t) => [t.id, t]));
    if (syncedQueueTracks) {
      for (const t of syncedQueueTracks) {
        if (!map.has(t.id)) map.set(t.id, t);
      }
    }
    return map;
  }, [allTracks, syncedQueueTracks]);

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

  const widgetSyncedTracks = useMemo<WidgetTrackItem[] | undefined>(
    () =>
      syncedQueueTracks
        ? syncedQueueTracks.map((t) => ({
            id: t.id,
            title: t.title,
            artist: t.artist,
            album: t.album,
            coverUrl: t.coverUrl,
            durationSec: t.durationSec,
            offlineCached: t.offlineCached,
          }))
        : undefined,
    [syncedQueueTracks],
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
            syncedQueueTracks={widgetSyncedTracks}
            syncedQueueLabel={syncedQueueLabel}
            isCollectionQueue={isCollectionQueue}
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
