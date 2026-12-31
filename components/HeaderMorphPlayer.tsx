'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  Heart,
  Loader2,
  Music2,
  Pause,
  Play,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import { formatTime } from '@/lib/audio-utils';
import type { AudioWaveFrame } from '@/lib/audio-wave';
import {
  REPEAT_COUNT_STEPS,
  coerceRepeatForMode,
  formatRepeatCountLabel,
  repeatCountToSliderIndex,
  repeatModeToOrdinal,
  sliderIndexToRepeatCount,
  type RepeatCount,
  type RepeatMode,
} from '@/lib/repeat-logic';
import type { QueueSourceInfo, Track } from '@/lib/types';
import { AlbumArt } from './AlbumArt';
import { InfinityLineCanvas } from './InfinityLineCanvas';
import { QueueCoverGallery3D, type GalleryTrackItem } from './QueueCoverGallery3D';

export interface QueueEntry {
  track: Track;
  source: 'user' | 'context';
}

interface HeaderMorphPlayerProps {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  currentTrack: Track | null;
  isPlaying: boolean;
  isBuffering?: boolean;
  currentTime: number;
  durationSec: number;
  shuffle: boolean;
  repeat: RepeatMode;
  repeatCount: RepeatCount;
  repeatsDone: number;
  userQueue: Track[];
  upcomingContextTracks: Track[];
  earlierContextTracks?: Track[];
  queueSource?: QueueSourceInfo;
  smartAutoplayTracks?: Track[];
  getWaveFrame?: (bars?: number) => AudioWaveFrame;
  getSpectrum?: (cols: number) => number[];
  onTogglePlay: () => void;
  onStartPlayback: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onToggleLike: (trackId: string) => void;
  onToggleShuffle: () => void;
  onSetRepeat: (mode: RepeatMode, count?: RepeatCount) => void;
  onSelectQueueTrack: (entry: QueueEntry) => void;
  onRemoveQueueTrack: (entry: QueueEntry) => void;
  onExpandFullSheet?: () => void;
  dockContainer?: HTMLElement | null;
}

const MODE_LABELS: ReadonlyArray<{ mode: RepeatMode; label: string; hint: string }> = [
  { mode: 'off', label: 'Off', hint: 'Plays each song N×, then stops' },
  { mode: 'all', label: 'All', hint: 'Plays each queue song N×, loops' },
  { mode: 'one', label: 'One', hint: 'Repeats current track (supports ∞)' },
];


export function HeaderMorphPlayer({
  open,
  onOpenChange,
  currentTrack,
  isPlaying,
  isBuffering = false,
  currentTime,
  durationSec,
  shuffle,
  repeat,
  repeatCount,
  repeatsDone,
  userQueue,
  upcomingContextTracks,
  earlierContextTracks = [],
  queueSource,
  smartAutoplayTracks = [],
  getWaveFrame,
  getSpectrum,
  onTogglePlay,
  onStartPlayback,
  onPrev,
  onNext,
  onSeek,
  onToggleLike,
  onToggleShuffle,
  onSetRepeat,
  onSelectQueueTrack,
  onExpandFullSheet,
  dockContainer,
}: HeaderMorphPlayerProps) {
  const [mounted, setMounted] = useState(false);
  const [full, setFull] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [repeatModalOpen, setRepeatModalOpen] = useState(false);
  const [infinityAnimKey, setInfinityAnimKey] = useState(0);
  const [holdingRep, setHoldingRep] = useState(false);
  const [holdingMini, setHoldingMini] = useState(false);
  const [draggingSlider, setDraggingSlider] = useState(false);
  const [dragPos, setDragPos] = useState(0);

  const fabRef = useRef<HTMLButtonElement | null>(null);
  const pillRef = useRef<HTMLDivElement | null>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sliderTrackRef = useRef<HTMLDivElement | null>(null);
  const lastFiniteCountRef = useRef<Exclude<RepeatCount, 'infinite'>>(
    repeatCount === 'infinite' ? 1 : repeatCount,
  );
  const holdTimerRef = useRef<number | null>(null);
  const heldRef = useRef(false);
  const miniHoldTimerRef = useRef<number | null>(null);
  const miniLongPressedRef = useRef(false);
  const miniPointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const energyRef = useRef(0);
  const playingRef = useRef(isPlaying);
  const currentTimeRef = useRef(currentTime);
  const durationRef = useRef(Math.max(1, durationSec || currentTrack?.durationSec || 1));
  const trackSeedRef = useRef(0);
  const getWaveFrameRef = useRef(getWaveFrame);
  const getSpectrumRef = useRef(getSpectrum);

  const effectiveDuration = Math.max(1, durationSec || currentTrack?.durationSec || 1);
  const progressPct = Math.max(0, Math.min(100, (currentTime / effectiveDuration) * 100));
  const dashOffset = 100 - progressPct;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    playingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    currentTimeRef.current = currentTime;
  }, [currentTime]);
  useEffect(() => {
    durationRef.current = effectiveDuration;
  }, [effectiveDuration]);
  useEffect(() => {
    getWaveFrameRef.current = getWaveFrame;
  }, [getWaveFrame]);
  useEffect(() => {
    getSpectrumRef.current = getSpectrum;
  }, [getSpectrum]);
  useEffect(() => {
    if (!currentTrack?.id) {
      trackSeedRef.current = 0;
      return;
    }
    let hash = 0;
    for (let i = 0; i < currentTrack.id.length; i += 1) {
      hash = (hash * 31 + currentTrack.id.charCodeAt(i)) | 0;
    }
    trackSeedRef.current = Math.abs(hash % 23);
  }, [currentTrack?.id]);

  const isCollectionContext =
    queueSource?.type === 'playlist' || queueSource?.type === 'album';
  const queueLabel = useMemo(() => {
    if (!isCollectionContext) return 'Matching Songs';
    const clean = (queueSource?.label || '').replace(/\s*·\s*Shuffled$/i, '').trim();
    return clean || (queueSource?.type === 'album' ? 'Album' : 'Playlist');
  }, [isCollectionContext, queueSource?.label, queueSource?.type]);

  // Synced 1-to-1 with full-screen music control queue (ZERO 40-song cap):
  // - Playlist/Album: FULL list in order (earlier played -> current -> user priority -> upcoming)
  // - Standalone song: Matching Songs (current -> smartAutoplayTracks)
  const queueEntries = useMemo<QueueEntry[]>(() => {
    const combined: QueueEntry[] = [];
    const seen = new Set<string>();
    const pushUnique = (track: Track, source: 'user' | 'context') => {
      if (!track || seen.has(track.id)) return;
      seen.add(track.id);
      combined.push({ track, source });
    };
    if (isCollectionContext) {
      for (const t of earlierContextTracks) pushUnique(t, 'context');
      if (currentTrack) pushUnique(currentTrack, 'context');
      for (const t of userQueue) pushUnique(t, 'user');
      for (const t of upcomingContextTracks) pushUnique(t, 'context');
    } else {
      if (currentTrack) pushUnique(currentTrack, 'context');
      for (const t of userQueue) pushUnique(t, 'user');
      for (const t of smartAutoplayTracks) pushUnique(t, 'context');
      // Fallback only if no matching songs have loaded yet
      if (combined.length <= 1) {
        for (const t of upcomingContextTracks) pushUnique(t, 'context');
      }
    }
    return combined;
  }, [
    isCollectionContext,
    userQueue,
    upcomingContextTracks,
    earlierContextTracks,
    smartAutoplayTracks,
    currentTrack,
  ]);

  const galleryItems = useMemo<GalleryTrackItem<QueueEntry>[]>(
    () =>
      queueEntries.map((entry, idx) => ({
        key: `${entry.source}-${entry.track.id}-${idx}`,
        track: entry.track,
        payload: entry,
      })),
    [queueEntries],
  );

  const stopIndex = repeatCountToSliderIndex(repeatCount);
  const modeOrd = repeatModeToOrdinal(repeat);
  const isForever = repeat === 'one' && repeatCount === 'infinite';
  const remainingCount =
    repeatCount === 'infinite' ? Infinity : Math.max(1, repeatCount - repeatsDone);

  useEffect(() => {
    if (repeatCount !== 'infinite') {
      lastFiniteCountRef.current = repeatCount;
    }
  }, [repeatCount]);

  // Collapse sub-states whenever the pill closes
  useEffect(() => {
    if (!open) {
      setFull(false);
      setQueueOpen(false);
    }
  }, [open]);

  // Clear timers on unmount
  useEffect(() => {
    return () => {
      if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
      if (miniHoldTimerRef.current !== null) window.clearTimeout(miniHoldTimerRef.current);
    };
  }, []);

  // Click outside + Escape handling (never closes while Repeat Controls Modal is open)
  useEffect(() => {
    if (!open && !repeatModalOpen) return;
    const onPointerDown = (ev: MouseEvent) => {
      const target = ev.target as Node;
      if (repeatModalOpen) return;
      if (fabRef.current?.contains(target)) return;
      if (pillRef.current?.contains(target)) return;
      onOpenChange(false);
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      if (repeatModalOpen) {
        setRepeatModalOpen(false);
      } else if (open) {
        onOpenChange(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, repeatModalOpen, onOpenChange]);

  // Interactive waveform canvas (bars + two flowing sine ribbons, drag to seek)
  useEffect(() => {
    if (!mounted || !open || !full) return;
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastDraw = 0;
    const isCoarseMobile =
      window.matchMedia?.('(pointer: coarse)').matches ||
      /Android|iPhone|iPad|iPod|Mobile|wv|Capacitor/i.test(navigator.userAgent || '');
    const frameBudget = isCoarseMobile ? 42 : 24;
    // Read CSS tokens ONCE per effect instead of forcing synchronous getComputedStyle every frame
    const cachedAccent =
      getComputedStyle(document.documentElement).getPropertyValue('--kova-signal').trim() || '#e86f42';
    const cachedUnplayed = document.documentElement.classList.contains('light')
      ? 'rgba(15,23,42,0.16)'
      : 'rgba(255,255,255,0.16)';

    const render = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      if (now - lastDraw < frameBudget) {
        rafId = window.requestAnimationFrame(render);
        return;
      }
      lastDraw = now;

      const dpr = Math.min(window.devicePixelRatio || 1, isCoarseMobile ? 1 : 1.5);
      const W = canvas.clientWidth || 340;
      const H = 64;
      const targetW = Math.round(W * dpr);
      const targetH = Math.round(H * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const isPlayingNow = playingRef.current;
      energyRef.current += ((isPlayingNow ? 1 : 0) - energyRef.current) * 0.1;
      if (!isPlayingNow && energyRef.current < 0.005) energyRef.current = 0;
      const energy = energyRef.current;
      const accent = cachedAccent;
      const unplayedColor = cachedUnplayed;

      const count = Math.max(20, Math.floor(W / 6));
      const done = Math.max(0, Math.min(1, currentTimeRef.current / Math.max(1, durationRef.current)));
      const frame = isPlayingNow ? getWaveFrameRef.current?.(count) : undefined;
      const bars = frame?.bands?.length ? frame.bands : isPlayingNow ? getSpectrumRef.current?.(count) || [] : [];
      const seed = trackSeedRef.current;

      for (let i = 0; i < count; i += 1) {
        const base = 0.24 + 0.52 * Math.abs(Math.sin(i * 0.7) * Math.cos(i * 0.23 + seed));
        const liveIdx = bars.length ? Math.min(bars.length - 1, Math.floor((i / count) * bars.length)) : 0;
        const liveBoost = bars.length ? (bars[liveIdx] || 0) * 0.55 : 0;
        const waveMod = 1 + energy * (0.35 * Math.sin(now / 140 - i * 0.45) + liveBoost);
        const h = Math.max(4, Math.min(H * 0.84, H * 0.72 * base * waveMod));
        ctx.fillStyle = i / count < done ? accent : unplayedColor;
        ctx.fillRect(i * 6, (H - h) / 2, 3, h);
      }

      if (energy > 0.005) {
        const ribbons: Array<[number, number, string]> = [
          [13, 260, 'rgba(255,179,122,0.6)'],
          [8.5, -190, 'rgba(255,93,138,0.42)'],
        ];
        for (const [amp, speed, color] of ribbons) {
          ctx.beginPath();
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.5;
          for (let x = 0; x <= W; x += 4) {
            const y = H / 2 + Math.sin(x / 28 + now / speed) * amp * energy * Math.sin((Math.PI * x) / W);
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }

      // Stop loop completely when paused and settled to save battery
      if (!isPlayingNow && energy === 0) {
        rafId = 0;
        return;
      }
      rafId = window.requestAnimationFrame(render);
    };

    const onVisibility = () => {
      if (!document.hidden && playingRef.current && !rafId) {
        rafId = window.requestAnimationFrame(render);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    rafId = window.requestAnimationFrame(render);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [mounted, open, full, isPlaying]);

  const applyRepeat = useCallback(
    (nextMode: RepeatMode, nextCount?: RepeatCount) => {
      const requestedCount = nextCount ?? repeatCount;
      // Dragging/selecting ∞ from any mode forces single-track 'one' mode.
      // Switching to 'off' or 'all' while on ∞ resets count to the last finite selection.
      const resolvedMode: RepeatMode =
        nextCount === 'infinite' ? 'one' : nextMode;
      const coerced = coerceRepeatForMode(
        resolvedMode,
        requestedCount,
        lastFiniteCountRef.current,
      );
      if (coerced.count !== 'infinite') {
        lastFiniteCountRef.current = coerced.count;
      }
      const wasForever = repeat === 'one' && repeatCount === 'infinite';
      const nowForever = coerced.mode === 'one' && coerced.count === 'infinite';
      if (!wasForever && nowForever) {
        setInfinityAnimKey((k) => k + 1);
      }
      onSetRepeat(coerced.mode, coerced.count);
    },
    [onSetRepeat, repeat, repeatCount],
  );

  const clearMiniHoldTimer = useCallback(() => {
    if (miniHoldTimerRef.current !== null) {
      window.clearTimeout(miniHoldTimerRef.current);
      miniHoldTimerRef.current = null;
    }
    miniPointerStartRef.current = null;
    setHoldingMini(false);
  }, []);

  const handleMiniAreaPointerDown = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    miniLongPressedRef.current = false;
    miniPointerStartRef.current = { x: e.clientX, y: e.clientY };
    setHoldingMini(true);
    miniHoldTimerRef.current = window.setTimeout(() => {
      miniLongPressedRef.current = true;
      miniHoldTimerRef.current = null;
      setHoldingMini(false);
      try {
        navigator.vibrate?.(18);
      } catch {
        // ignore unsupported vibration
      }
      setFull((prev) => !prev);
    }, 380);
  }, []);

  const handleMiniAreaPointerMove = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const start = miniPointerStartRef.current;
      if (!start) return;
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) {
        clearMiniHoldTimer();
      }
    },
    [clearMiniHoldTimer],
  );

  const handleMiniAreaClick = useCallback(
    (ev: React.MouseEvent<HTMLButtonElement>) => {
      if (miniLongPressedRef.current && ev.detail > 0) {
        miniLongPressedRef.current = false;
        return;
      }
      miniLongPressedRef.current = false;
      onExpandFullSheet?.();
    },
    [onExpandFullSheet],
  );

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldingRep(false);
  }, []);

  const handleRepeatPointerDown = useCallback(() => {
    heldRef.current = false;
    setHoldingRep(true);
    holdTimerRef.current = window.setTimeout(() => {
      heldRef.current = true;
      clearHoldTimer();
      try {
        navigator.vibrate?.(20);
      } catch {
        // ignore unsupported vibration
      }
      setRepeatModalOpen(true);
    }, 450);
  }, [clearHoldTimer]);

  const handleRepeatClick = useCallback(
    (ev: React.MouseEvent) => {
      if (heldRef.current && ev.detail > 0) return;
      if (repeat === 'off') {
        if (!isPlaying) onTogglePlay();
        applyRepeat('one', 1);
      } else {
        applyRepeat(repeat === 'one' ? 'all' : 'off');
      }
    },
    [applyRepeat, isPlaying, onTogglePlay, repeat],
  );

  // Waveform pointer seek
  const seekFromCanvasEvent = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(0.99, (e.clientX - rect.left) / Math.max(1, rect.width)));
    onSeek(ratio * effectiveDuration);
  };

  // Repeat slider drag helpers
  const computeSliderPos = (clientX: number) => {
    const el = sliderTrackRef.current;
    if (!el) return stopIndex / 5;
    const rect = el.getBoundingClientRect();
    const w = el.offsetWidth || rect.width;
    const raw = ((clientX - rect.left) * (w / Math.max(1, rect.width)) - 36) / Math.max(1, w - 72);
    return Math.max(0, Math.min(1, raw));
  };

  const lastDragInfRef = useRef(false);

  const handleSliderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = computeSliderPos(e.clientX);
    const idx = Math.round(p * (REPEAT_COUNT_STEPS.length - 1));
    lastDragInfRef.current = sliderIndexToRepeatCount(idx) === 'infinite';
    setDragPos(p);
    setDraggingSlider(true);
  };

  const handleSliderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingSlider) return;
    const p = computeSliderPos(e.clientX);
    setDragPos(p);
    const idx = Math.round(p * (REPEAT_COUNT_STEPS.length - 1));
    const isNowInf = sliderIndexToRepeatCount(idx) === 'infinite';
    if (isNowInf && !lastDragInfRef.current) {
      lastDragInfRef.current = true;
      setInfinityAnimKey((k) => k + 1);
    } else if (!isNowInf) {
      lastDragInfRef.current = false;
    }
  };

  const handleSliderPointerUp = () => {
    if (!draggingSlider) return;
    setDraggingSlider(false);
    const idx = Math.round(dragPos * (REPEAT_COUNT_STEPS.length - 1));
    const nextCount = sliderIndexToRepeatCount(idx);
    // Keep current mode for all finite counts (1x, 3x, 5x, 10x, 15x); only ∞ forces 'one'
    const alreadyTriggeredDuringDrag = lastDragInfRef.current && nextCount === 'infinite';
    lastDragInfRef.current = false;
    if (alreadyTriggeredDuringDrag) {
      onSetRepeat('one', 'infinite');
    } else {
      applyRepeat(nextCount === 'infinite' ? 'one' : repeat, nextCount);
    }
  };

  const activeKnobPos = draggingSlider ? dragPos : stopIndex / (REPEAT_COUNT_STEPS.length - 1);
  const activeKnobLabel = formatRepeatCountLabel(
    draggingSlider
      ? sliderIndexToRepeatCount(Math.round(dragPos * (REPEAT_COUNT_STEPS.length - 1)))
      : repeatCount,
  );
  const repeatBadgeText = remainingCount === Infinity ? '∞' : `${remainingCount}`;
  const showRepeatBadge =
    repeat === 'one' || (repeat === 'all' && repeatCount !== 1) || (repeat === 'off' && repeatCount !== 1);

  const modalSubtitle =
    repeat === 'off'
      ? repeatCount === 1
        ? 'Repeat off · plays once'
        : `Off · ${remainingCount} of ${repeatCount} each, then stop`
      : repeat === 'all'
        ? repeatCount === 1
          ? 'Queue · loops all songs'
          : `Queue · ${remainingCount} of ${repeatCount} each song`
        : remainingCount === Infinity
          ? 'Track · loops forever'
          : `Track · ${remainingCount} of ${repeatCount}`;

  const pillNode = (
    <div
      className={`kp-dock-slot ${open ? 'kp-open' : ''} ${full ? 'kp-full' : ''} ${
        queueOpen ? 'kp-queue-open' : ''
      } ${isForever ? 'kp-inf' : ''}`}
    >
      <div className="kp-dock-inner">
        <div className="kp-dock-pad">
          <div
            ref={pillRef}
            data-testid="header-now-playing-pill"
            className="kp-pill"
          >
            <div className="flex flex-col">
              {/* Top Row: Album Art + Track Info (Tap = Full Music Player · Long-press = Expand Inline) */}
              <div className="flex items-center gap-1.5 px-2.5 py-3 min-h-[72px]">
                {currentTrack ? (
                  <>
                    <button
                      type="button"
                      data-testid="mini-player-track-trigger"
                      onPointerDown={handleMiniAreaPointerDown}
                      onPointerMove={handleMiniAreaPointerMove}
                      onPointerUp={clearMiniHoldTimer}
                      onPointerLeave={clearMiniHoldTimer}
                      onPointerCancel={clearMiniHoldTimer}
                      onContextMenu={(e) => e.preventDefault()}
                      onClick={handleMiniAreaClick}
                      aria-label="Tap to open full player, hold to expand mini player"
                      title="Tap to open full player · Hold to expand inline"
                      className={`flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer rounded-2xl transition-transform duration-150 ${
                        holdingMini ? 'scale-[0.97]' : ''
                      }`}
                    >
                      <span className="kp-art bg-[var(--kova-surface-alt)] border border-[var(--kova-glass-border)] relative block shrink-0">
                        <AlbumArt src={currentTrack.coverUrl} alt={currentTrack.title} sizes="64px" />
                      </span>
                      <span className="min-w-0 flex-1 leading-[1.35]">
                        <b className="block text-[14px] font-semibold text-[var(--kova-text)] truncate">
                          {currentTrack.title}
                        </b>
                        <span className="block text-[12px] text-[var(--kova-muted)] truncate">
                          {currentTrack.artist}
                        </span>
                      </span>
                    </button>

                      {/* Mini Transport Cluster */}
                      <div className="kp-mini-group gap-0.5 shrink-0">
                        <button
                          type="button"
                          onPointerDown={handleRepeatPointerDown}
                          onPointerUp={clearHoldTimer}
                          onPointerLeave={clearHoldTimer}
                          onPointerCancel={clearHoldTimer}
                          onContextMenu={(e) => e.preventDefault()}
                          onClick={handleRepeatClick}
                          aria-label="Repeat, hold for options"
                          title="Tap to cycle repeat · Hold for repeat controls"
                          className={`relative kp-rep w-8 h-10 rounded-full flex items-center justify-center transition active:scale-82 cursor-pointer ${
                            holdingRep ? 'kp-hold' : ''
                          } ${
                            repeat !== 'off' || repeatCount !== 1
                              ? 'kp-rep-on text-[var(--kova-signal)]'
                              : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                          }`}
                        >
                          <Repeat className="w-[18px] h-[18px] kp-rep-icon" />
                          <em className={`kp-badge ${showRepeatBadge ? 'kp-badge-show' : ''}`}>
                            {repeatBadgeText}
                          </em>
                        </button>

                        <button
                          type="button"
                          onClick={() => (currentTime > 3 ? onSeek(0) : onPrev())}
                          aria-label="Previous track"
                          className="w-8 h-10 rounded-full flex items-center justify-center text-[var(--kova-text)] active:scale-82 transition cursor-pointer"
                        >
                          <SkipBack className="w-[17px] h-[17px] fill-current" />
                        </button>

                        <button
                          type="button"
                          onClick={onTogglePlay}
                          aria-label={isPlaying ? 'Pause' : 'Play'}
                          className="relative w-12 h-12 rounded-full flex items-center justify-center text-[var(--kova-text)] active:scale-90 transition cursor-pointer shrink-0"
                        >
                          <svg
                            className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
                            viewBox="0 0 48 48"
                            aria-hidden="true"
                          >
                            <circle cx="24" cy="24" r="22" fill="none" stroke="currentColor" strokeOpacity="0.14" strokeWidth="2.5" />
                            <circle
                              cx="24"
                              cy="24"
                              r="22"
                              fill="none"
                              stroke="var(--kova-signal)"
                              strokeWidth="2.5"
                              strokeLinecap="round"
                              pathLength={100}
                              strokeDasharray={100}
                              strokeDashoffset={dashOffset}
                            />
                          </svg>
                          {isBuffering && !isPlaying ? (
                            <Loader2 className="w-[18px] h-[18px] animate-spin" />
                          ) : isPlaying ? (
                            <Pause className="w-[18px] h-[18px] fill-current" />
                          ) : (
                            <Play className="w-[18px] h-[18px] fill-current ml-0.5" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={onNext}
                          aria-label="Next track"
                          className="w-8 h-10 rounded-full flex items-center justify-center text-[var(--kova-text)] active:scale-82 transition cursor-pointer"
                        >
                          <SkipForward className="w-[17px] h-[17px] fill-current" />
                        </button>
                      </div>

                      {/* Expanded Top-Right Actions */}
                      <div className="kp-big-group gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleLike(currentTrack.id)}
                          aria-label={currentTrack.liked ? 'Unlike' : 'Like'}
                          className={`w-9 h-10 rounded-full flex items-center justify-center active:scale-82 transition cursor-pointer ${
                            currentTrack.liked ? 'text-[var(--kova-signal)]' : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                          }`}
                        >
                          <Heart className={`w-[19px] h-[19px] ${currentTrack.liked ? 'fill-current' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFull(false);
                            setQueueOpen(false);
                          }}
                          aria-label="Collapse player"
                          className="w-9 h-10 rounded-full flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] active:scale-82 transition cursor-pointer"
                        >
                          <ChevronDown className="w-5 h-5" />
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center justify-between gap-3 w-full px-2">
                      <span className="text-[13px] text-[var(--kova-muted)] truncate">
                        Nothing playing — tap Play to begin.
                      </span>
                      <button
                        type="button"
                        onClick={onStartPlayback}
                        className="h-9 px-4 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-[12px] font-semibold cursor-pointer shrink-0 active:scale-95 transition"
                      >
                        Play
                      </button>
                    </div>
                  )}
                </div>

                {/* Expanded Body: Pure CSS grid accordion for zero-glitch expand/collapse */}
                {currentTrack && (
                  <div className="kp-more-wrap">
                    <div className="kp-more-inner">
                      <div className="px-4 pb-3.5">
                    <canvas
                      ref={waveCanvasRef}
                      aria-label="Waveform, drag to seek"
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        seekFromCanvasEvent(e);
                      }}
                      onPointerMove={(e) => {
                        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                          seekFromCanvasEvent(e);
                        }
                      }}
                      className="w-full h-16 block cursor-pointer touch-none"
                    />

                    <div className="flex items-center justify-between font-mono text-[11px] text-[var(--kova-muted)] tabular-nums mb-1.5">
                      <span>{formatTime(currentTime)}</span>
                      <span>{formatTime(effectiveDuration)}</span>
                    </div>

                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={onToggleShuffle}
                        aria-label="Shuffle"
                        className={`w-9 h-10 rounded-full flex items-center justify-center active:scale-82 transition cursor-pointer ${
                          shuffle ? 'text-[var(--kova-signal)]' : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                        }`}
                      >
                        <Shuffle className="w-[18px] h-[18px]" />
                      </button>

                      <button
                        type="button"
                        onClick={() => (currentTime > 3 ? onSeek(0) : onPrev())}
                        aria-label="Previous track"
                        className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--kova-text)] active:scale-82 transition cursor-pointer"
                      >
                        <SkipBack className="w-5 h-5 fill-current" />
                      </button>

                      <button
                        type="button"
                        onClick={onTogglePlay}
                        aria-label={isPlaying ? 'Pause' : 'Play'}
                        className="relative w-16 h-16 rounded-full bg-[var(--kova-surface-alt)] flex items-center justify-center text-[var(--kova-text)] active:scale-92 transition cursor-pointer shrink-0"
                      >
                        <svg
                          className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
                          viewBox="0 0 48 48"
                          aria-hidden="true"
                        >
                          <circle cx="24" cy="24" r="22" fill="none" stroke="currentColor" strokeOpacity="0.14" strokeWidth="2.5" />
                          <circle
                            cx="24"
                            cy="24"
                            r="22"
                            fill="none"
                            stroke="var(--kova-signal)"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            pathLength={100}
                            strokeDasharray={100}
                            strokeDashoffset={dashOffset}
                          />
                        </svg>
                        {isBuffering && !isPlaying ? (
                          <Loader2 className="w-6 h-6 animate-spin" />
                        ) : isPlaying ? (
                          <Pause className="w-6 h-6 fill-current" />
                        ) : (
                          <Play className="w-6 h-6 fill-current ml-0.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={onNext}
                        aria-label="Next track"
                        className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--kova-text)] active:scale-82 transition cursor-pointer"
                      >
                        <SkipForward className="w-5 h-5 fill-current" />
                      </button>

                      <button
                        type="button"
                        onPointerDown={handleRepeatPointerDown}
                        onPointerUp={clearHoldTimer}
                        onPointerLeave={clearHoldTimer}
                        onPointerCancel={clearHoldTimer}
                        onContextMenu={(e) => e.preventDefault()}
                        onClick={handleRepeatClick}
                        aria-label="Repeat, hold for options"
                        title="Tap to cycle repeat · Hold for repeat controls"
                        className={`relative kp-rep w-9 h-10 rounded-full flex items-center justify-center active:scale-82 transition cursor-pointer ${
                          holdingRep ? 'kp-hold' : ''
                        } ${
                          repeat !== 'off' || repeatCount !== 1
                            ? 'kp-rep-on text-[var(--kova-signal)]'
                            : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                        }`}
                      >
                        <Repeat className="w-[18px] h-[18px] kp-rep-icon" />
                        <em className={`kp-badge ${showRepeatBadge ? 'kp-badge-show' : ''}`}>
                          {repeatBadgeText}
                        </em>
                      </button>
                    </div>

                    {/* Up Next Queue Toggle */}
                    <button
                      type="button"
                      onClick={() => setQueueOpen((q) => !q)}
                      aria-expanded={queueOpen}
                      className="w-full mt-3 px-3.5 py-2.5 rounded-[20px] bg-[var(--kova-surface-alt)] border border-[var(--kova-glass-border)] flex items-center justify-between gap-2.5 text-left cursor-pointer"
                    >
                      <span className="min-w-0 flex-1 leading-tight">
                        <span className="block text-[11px] text-[var(--kova-muted)] truncate">
                          {queueLabel} · {queueEntries.length} {queueEntries.length === 1 ? 'track' : 'tracks'}
                        </span>
                        <b className="block text-[13px] font-semibold text-[var(--kova-text)] truncate mt-0.5">
                          {currentTrack?.title || queueEntries[0]?.track.title || 'Nothing queued'}
                        </b>
                      </span>
                      <ChevronDown className="w-4 h-4 text-[var(--kova-muted)] kp-q-chevron shrink-0" />
                    </button>

                    {/* Virtualized 60fps 3D Square Cover-Only Gallery (unlimited songs, zero text) */}
                    <div className="kp-queue-wrap">
                      <div className="kp-queue-inner pt-1">
                        <QueueCoverGallery3D
                          items={galleryItems}
                          activeTrackId={currentTrack?.id ?? null}
                          size={80}
                          showCenteredTitle={false}
                          isVisible={open && full && queueOpen}
                          ariaLabel="Mini player queue cover gallery"
                          testId="mini-queue-cover-gallery"
                          onSelect={onSelectQueueTrack}
                        />
                      </div>
                    </div>
                      </div>
                    </div>
                  </div>
                )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  const modalNode = (
    <div
      className={`kp-modal ${repeatModalOpen ? 'kp-modal-show' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Repeat controls"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) setRepeatModalOpen(false);
      }}
    >
      <div className={`kp-modal-box ${isForever ? 'kp-forever' : ''}`}>
        {/* Minimal white ∞ reveal strictly contained inside the Repeat Controls box */}
        <InfinityLineCanvas triggerKey={infinityAnimKey} />

        <div className="flex items-center gap-3 mb-4">
          <span className="w-11 h-11 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] flex items-center justify-center shrink-0">
            <Repeat className="w-5 h-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-bold text-[var(--kova-text)]">Repeat Controls</div>
            <div className="font-mono text-[12px] text-[var(--kova-muted)] mt-0.5 truncate">
              {modalSubtitle}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setRepeatModalOpen(false)}
            aria-label="Close repeat controls"
            className="w-10 h-10 rounded-full bg-[var(--kova-surface-alt)] text-[var(--kova-muted)] hover:text-[var(--kova-text)] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Off | All | One Switch */}
        <div
          className="relative grid grid-cols-3 p-[5px] rounded-full bg-[var(--kova-bg)] border border-[var(--kova-glass-border)]"
          style={{ ['--kp-m' as string]: modeOrd }}
        >
          <i className="kp-seg-thumb" aria-hidden="true" />
          {MODE_LABELS.map((item) => (
            <button
              key={item.mode}
              type="button"
              onClick={() => applyRepeat(item.mode)}
              className={`relative z-10 h-11 rounded-full text-[13px] font-semibold transition-colors cursor-pointer ${
                repeat === item.mode ? 'text-[#111111]' : 'text-[var(--kova-muted)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Slider Track — All finite counts (1x–15x) enabled for Off, All, and One; ∞ switches to One */}
        <div>
          <div
            ref={sliderTrackRef}
            tabIndex={0}
            role="slider"
            aria-label="Repeat count"
            aria-valuemin={0}
            aria-valuemax={REPEAT_COUNT_STEPS.length - 1}
            aria-valuenow={stopIndex}
            onPointerDown={handleSliderPointerDown}
            onPointerMove={handleSliderPointerMove}
            onPointerUp={handleSliderPointerUp}
            onPointerCancel={handleSliderPointerUp}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') {
                const next = sliderIndexToRepeatCount(stopIndex + 1);
                applyRepeat(next === 'infinite' ? 'one' : repeat, next);
              } else if (e.key === 'ArrowLeft') {
                const prev = sliderIndexToRepeatCount(stopIndex - 1);
                applyRepeat(prev === 'infinite' ? 'one' : repeat, prev);
              }
            }}
            className={`relative h-[74px] mt-4 rounded-full bg-[var(--kova-bg)] border border-[var(--kova-glass-border)] cursor-pointer touch-none ${
              draggingSlider ? 'kp-drag' : ''
            }`}
            style={{ ['--kp-p' as string]: activeKnobPos }}
          >
            <i className="kp-fill absolute" aria-hidden="true" />
            {REPEAT_COUNT_STEPS.map((step, i) => (
              <i
                key={String(step)}
                aria-hidden="true"
                className="absolute top-[31px] w-2.5 h-2.5 -ml-[5px] rounded-full bg-white/25"
                style={{
                  left: `calc(36px + (100% - 72px) * ${i / (REPEAT_COUNT_STEPS.length - 1)})`,
                }}
              />
            ))}
            <div
              className="kp-knob absolute flex items-center justify-center font-mono font-bold text-[16px]"
            >
              {activeKnobLabel}
            </div>
          </div>

          {/* Quick Stop Labels */}
          <div className="relative h-10 mt-2.5">
            {REPEAT_COUNT_STEPS.map((step, i) => {
              const active = stopIndex === i;
              const isInfStep = step === 'infinite';
              return (
                <button
                  key={String(step)}
                  type="button"
                  title={
                    isInfStep && repeat !== 'one'
                      ? 'Infinity repeats current track only (switches to One)'
                      : `Play each song ${formatRepeatCountLabel(step)}`
                  }
                  onClick={() => applyRepeat(isInfStep ? 'one' : repeat, step)}
                  className={`absolute top-0 w-[42px] h-9 -ml-[21px] rounded-full font-mono text-[13px] font-bold transition cursor-pointer ${
                    active
                      ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                      : isInfStep && repeat !== 'one'
                        ? 'text-[var(--kova-muted)]/60 hover:text-[var(--kova-signal)]'
                        : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                  }`}
                  style={{
                    left: `calc(36px + (100% - 72px) * ${i / (REPEAT_COUNT_STEPS.length - 1)})`,
                  }}
                >
                  {formatRepeatCountLabel(step)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--kova-glass-border)] mt-3 pt-3.5 text-[12px] text-[var(--kova-muted)] gap-2">
          <span className="truncate">{MODE_LABELS[modeOrd]?.hint}</span>
          <span className="shrink-0">∞ = One only</span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Header Right-Side FAB Button with Live SVG Progress Ring & Bobbing Note */}
      <button
        ref={fabRef}
        type="button"
        data-testid="topbar-music-pill-toggle"
        onClick={() => {
          onOpenChange(!open);
        }}
        aria-expanded={open}
        aria-label={open ? 'Collapse now playing mini player' : 'Toggle player'}
        title={open ? 'Close mini player' : 'Open mini player'}
        className={`relative w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-colors duration-200 cursor-pointer active:scale-90 ${
          isPlaying ? 'kp-playing' : ''
        } ${
          open
            ? 'bg-[var(--kova-surface-alt)] text-[var(--kova-text)]'
            : 'bg-[var(--kova-surface)] text-[var(--kova-text)] hover:text-[var(--kova-signal)]'
        }`}
      >
        <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" viewBox="0 0 48 48" aria-hidden="true">
          <circle
            cx="24"
            cy="24"
            r="22"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.14"
            strokeWidth="2.5"
          />
          <circle
            cx="24"
            cy="24"
            r="22"
            fill="none"
            stroke="var(--kova-signal)"
            strokeWidth="2.5"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={100}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <Music2 className="w-[19px] h-[19px] kp-fab-note" />
      </button>

      {/* In-Flow Docked Morphing Pill (pushes hero banner down cleanly — ZERO overlap!) */}
      {mounted && dockContainer ? createPortal(pillNode, dockContainer) : null}

      {/* Centered Repeat Controls Modal */}
      {mounted ? createPortal(modalNode, document.body) : null}
    </>
  );
}

export default HeaderMorphPlayer;
