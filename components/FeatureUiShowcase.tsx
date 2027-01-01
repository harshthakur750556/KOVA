'use client';

import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  Heart,
  Layers,
  ListMusic,
  Music2,
  Pause,
  Play,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
} from 'lucide-react';

type HeaderBoxDemoMode = 'fab' | 'normal' | 'expanded' | 'gallery' | 'queue';

interface DemoTrack {
  id: string;
  title: string;
  artist: string;
  durationSec: number;
  gradient: string;
  accent: string;
  sourceLabel: string;
}

const DEMO_TRACKS: DemoTrack[] = [
  {
    id: 'demo_midnight',
    title: 'Midnight Drift',
    artist: 'KOVA Studio Demo',
    durationSec: 214,
    gradient: 'linear-gradient(135deg, #2b1d42 0%, #c2552d 100%)',
    accent: '#ff9a66',
    sourceLabel: 'Now Playing',
  },
  {
    id: 'demo_velvet',
    title: 'Velvet Horizon',
    artist: 'Sample Session',
    durationSec: 196,
    gradient: 'linear-gradient(135deg, #0f2e3b 0%, #2b8a88 100%)',
    accent: '#6ee7b7',
    sourceLabel: 'Added by You',
  },
  {
    id: 'demo_static',
    title: 'Static Bloom',
    artist: 'Ambient Tape',
    durationSec: 242,
    gradient: 'linear-gradient(135deg, #3b1d2e 0%, #e06c65 100%)',
    accent: '#fda4af',
    sourceLabel: 'Matching Songs',
  },
  {
    id: 'demo_amber',
    title: 'Amber Echoes',
    artist: 'Late Night Cut',
    durationSec: 185,
    gradient: 'linear-gradient(135deg, #2d2618 0%, #d97706 100%)',
    accent: '#fcd34d',
    sourceLabel: 'Matching Songs',
  },
  {
    id: 'demo_cobalt',
    title: 'Cobalt Sky',
    artist: 'Signal Collective',
    durationSec: 229,
    gradient: 'linear-gradient(135deg, #172554 0%, #3b82f6 100%)',
    accent: '#93c5fd',
    sourceLabel: 'Matching Songs',
  },
];

const DEMO_MODES: Array<{ id: HeaderBoxDemoMode; label: string; hint: string }> = [
  { id: 'fab', label: 'Header Box', hint: 'Compact top-right trigger with progress ring' },
  { id: 'normal', label: 'Normal (Mini)', hint: 'In-flow pill bar that pushes content cleanly' },
  { id: 'expanded', label: 'Expanded', hint: 'Live waveform seekbar & repeat capsule' },
  { id: 'gallery', label: '3D Gallery', hint: 'Cover-only 3D carousel for quick switching' },
  { id: 'queue', label: 'Queue', hint: 'Live synced queue with priority picks' },
];

const REPEAT_STOPS = ['1×', '3×', '5×', '10×', '15×', '∞'] as const;
const WAVE_BARS = [
  0.34, 0.58, 0.42, 0.85, 0.64, 0.36, 0.72, 0.92, 0.55, 0.44, 0.78, 0.62,
  0.48, 0.9, 0.7, 0.38, 0.52, 0.8, 0.66, 0.41, 0.74, 0.56, 0.32, 0.61,
  0.83, 0.49, 0.68, 0.44, 0.59, 0.37,
];

function formatSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function FeatureUiShowcase() {
  const [mode, setMode] = useState<HeaderBoxDemoMode>('normal');
  const [trackIdx, setTrackIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [liked, setLiked] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<'off' | 'all' | 'one'>('one');
  const [repeatIdx, setRepeatIdx] = useState(1);
  const [progressPct, setProgressPct] = useState(38);
  const [queueOrder, setQueueOrder] = useState<number[]>([0, 1, 2, 3, 4]);

  const activeTrack = DEMO_TRACKS[trackIdx] ?? DEMO_TRACKS[0];
  const currentSec = Math.round((activeTrack.durationSec * progressPct) / 100);
  const dashOffset = 100 - progressPct;
  const repeatLabel = REPEAT_STOPS[repeatIdx] ?? '1×';

  // Gentle simulated progress ticks strictly inside the interactive UI preview
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setProgressPct((prev) => (prev >= 99 ? 0 : prev + 0.6));
    }, 300);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  const stepTrack = (delta: number) => {
    setTrackIdx((prev) => (prev + delta + DEMO_TRACKS.length) % DEMO_TRACKS.length);
    setProgressPct(12);
  };

  const cycleRepeat = () => {
    setRepeatMode((prev) => (prev === 'off' ? 'one' : prev === 'one' ? 'all' : 'off'));
  };

  const moveQueueUp = (pos: number) => {
    if (pos <= 1) return;
    setQueueOrder((prev) => {
      const next = [...prev];
      const temp = next[pos - 1];
      next[pos - 1] = next[pos];
      next[pos] = temp;
      return next;
    });
  };

  const activeModeMeta = DEMO_MODES.find((m) => m.id === mode) ?? DEMO_MODES[0];

  return (
    <section
      data-testid="feature-ui-showcase"
      className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] p-4 sm:p-5 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-[var(--kova-signal-text)]">
            <Sparkles className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
            Interactive UI Showcase · Top-Right Header Box
          </div>
          <h3 className="text-sm sm:text-[15px] font-semibold text-[var(--kova-text)]">
            Try every state of the morphing header player
          </h3>
        </div>
        <span className="text-[11px] font-mono text-[var(--kova-muted)] shrink-0">
          {activeModeMeta.hint}
        </span>
      </div>

      {/* Mode Switcher */}
      <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
        {DEMO_MODES.map((m) => {
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              data-testid={`ui-showcase-mode-${m.id}`}
              onClick={() => setMode(m.id)}
              aria-pressed={active}
              className={`h-8 px-3.5 rounded-full text-xs font-semibold whitespace-nowrap border transition cursor-pointer shrink-0 ${
                active
                  ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)] border-transparent'
                  : 'bg-[var(--kova-surface)] text-[var(--kova-muted)] border-[var(--kova-glass-border)] hover:text-[var(--kova-text)]'
              }`}
            >
              {m.label}
            </button>
          );
        })}
      </div>

      {/* Simulated App Top Bar + Live Morphing Box Stage */}
      <div className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)]/75 overflow-hidden">
        {/* Mini simulated header chrome showing top-right anchor */}
        <div className="px-4 py-2.5 border-b border-[var(--kova-line)] flex items-center justify-between gap-3 bg-[var(--kova-bg)]/70">
          <div className="flex items-center gap-2 text-xs text-[var(--kova-muted)] min-w-0">
            <span className="font-editorial italic text-base text-[var(--kova-text)] font-medium leading-none">
              Ko<span className="not-italic uppercase tracking-[0.06em] text-[15px] font-normal">va</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate text-[11px] font-mono">Header Preview</span>
          </div>

          <button
            type="button"
            onClick={() => setMode((prev) => (prev === 'fab' ? 'normal' : prev === 'normal' ? 'expanded' : 'fab'))}
            title="Click to morph header box state"
            className="relative w-10 h-10 rounded-full bg-[var(--kova-surface-alt)] flex items-center justify-center text-[var(--kova-text)] cursor-pointer active:scale-90 transition shrink-0"
          >
            <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" viewBox="0 0 44 44" aria-hidden="true">
              <circle cx="22" cy="22" r="20" fill="none" stroke="currentColor" strokeOpacity="0.14" strokeWidth="2.5" />
              <circle
                cx="22"
                cy="22"
                r="20"
                fill="none"
                stroke="var(--kova-signal)"
                strokeWidth="2.5"
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray={100}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <Music2 className="w-4 h-4 text-[var(--kova-signal)]" />
          </button>
        </div>

        {/* Stage Body */}
        <div className="p-4 sm:p-5 flex flex-col items-center justify-center min-h-[220px]">
          {mode === 'fab' && (
            <div className="flex flex-col items-center text-center gap-4 max-w-sm">
              <button
                type="button"
                onClick={() => setMode('normal')}
                className="relative w-20 h-20 rounded-full bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] flex items-center justify-center shadow-lg cursor-pointer hover:scale-105 active:scale-95 transition"
              >
                <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" viewBox="0 0 80 80" aria-hidden="true">
                  <circle cx="40" cy="40" r="36" fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="3.5" />
                  <circle
                    cx="40"
                    cy="40"
                    r="36"
                    fill="none"
                    stroke="var(--kova-signal)"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    pathLength={100}
                    strokeDasharray={100}
                    strokeDashoffset={dashOffset}
                  />
                </svg>
                <Music2 className="w-7 h-7 text-[var(--kova-signal)]" />
              </button>
              <div className="space-y-1">
                <div className="text-sm font-semibold text-[var(--kova-text)]">
                  Top-Right Floating Progress Button
                </div>
                <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
                  Lives in the top-right header with a live SVG playback ring. Tap it to drop open the mini player bar without covering the page.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMode('normal')}
                className="h-8 px-4 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold cursor-pointer"
              >
                Open Normal Form →
              </button>
            </div>
          )}

          {mode === 'normal' && (
            <div className="w-full max-w-md space-y-3">
              <div className="rounded-[28px] border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] px-3 py-3 shadow-md flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setMode('expanded')}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <span
                    className="w-12 h-12 rounded-2xl shrink-0 block shadow-inner"
                    style={{ background: activeTrack.gradient }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13.5px] font-semibold text-[var(--kova-text)] truncate">
                      {activeTrack.title}
                    </span>
                    <span className="block text-xs text-[var(--kova-muted)] truncate">
                      {activeTrack.artist}
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={cycleRepeat}
                  aria-label="Cycle repeat"
                  className={`relative w-8 h-9 rounded-full flex items-center justify-center cursor-pointer ${
                    repeatMode !== 'off' ? 'text-[var(--kova-signal)]' : 'text-[var(--kova-muted)]'
                  }`}
                >
                  <Repeat className="w-4 h-4" />
                  {repeatMode !== 'off' && (
                    <span className="absolute -top-0.5 right-0 text-[9px] font-mono font-bold text-[var(--kova-signal)]">
                      {repeatMode === 'one' ? repeatLabel : 'A'}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => stepTrack(-1)}
                  aria-label="Previous demo track"
                  className="w-8 h-9 rounded-full flex items-center justify-center text-[var(--kova-text)] cursor-pointer"
                >
                  <SkipBack className="w-4 h-4 fill-current" />
                </button>

                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
                  className="relative w-11 h-11 rounded-full flex items-center justify-center text-[var(--kova-text)] cursor-pointer shrink-0"
                >
                  <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" viewBox="0 0 44 44" aria-hidden="true">
                    <circle cx="22" cy="22" r="20" fill="none" stroke="currentColor" strokeOpacity="0.14" strokeWidth="2.5" />
                    <circle
                      cx="22"
                      cy="22"
                      r="20"
                      fill="none"
                      stroke="var(--kova-signal)"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      pathLength={100}
                      strokeDasharray={100}
                      strokeDashoffset={dashOffset}
                    />
                  </svg>
                  {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                </button>

                <button
                  type="button"
                  onClick={() => stepTrack(1)}
                  aria-label="Next demo track"
                  className="w-8 h-9 rounded-full flex items-center justify-center text-[var(--kova-text)] cursor-pointer"
                >
                  <SkipForward className="w-4 h-4 fill-current" />
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--kova-muted)] px-1">
                <span>Tap track info to expand inline · Hold repeat for 1×–∞ controls</span>
                <button
                  type="button"
                  onClick={() => setMode('expanded')}
                  className="text-[var(--kova-signal-text)] font-medium hover:underline cursor-pointer"
                >
                  Expand Inline →
                </button>
              </div>
            </div>
          )}

          {mode === 'expanded' && (
            <div className="w-full max-w-md rounded-[28px] border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] p-4 shadow-md space-y-3.5">
              {/* Header row */}
              <div className="flex items-center gap-3">
                <span
                  className="w-12 h-12 rounded-2xl shrink-0 block"
                  style={{ background: activeTrack.gradient }}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-[var(--kova-text)] truncate">
                    {activeTrack.title}
                  </div>
                  <div className="text-xs text-[var(--kova-muted)] truncate">
                    {activeTrack.artist}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setLiked((v) => !v)}
                  aria-label="Toggle like preview"
                  className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
                    liked ? 'text-[var(--kova-signal)]' : 'text-[var(--kova-muted)]'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${liked ? 'fill-current' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setMode('normal')}
                  aria-label="Collapse to normal mini form"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] cursor-pointer"
                >
                  <ChevronDown className="w-5 h-5" />
                </button>
              </div>

              {/* Interactive waveform scrubber */}
              <div className="space-y-1.5">
                <div
                  className="h-12 flex items-center gap-[3px] cursor-pointer"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const pct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100));
                    setProgressPct(pct);
                  }}
                  role="slider"
                  aria-label="Demo waveform scrubber"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(progressPct)}
                  tabIndex={0}
                >
                  {WAVE_BARS.map((amp, i) => {
                    const active = (i / WAVE_BARS.length) * 100 <= progressPct;
                    return (
                      <span
                        key={i}
                        className="flex-1 rounded-full transition-colors"
                        style={{
                          height: `${Math.round(amp * 100)}%`,
                          backgroundColor: active ? 'var(--kova-signal)' : 'var(--kova-surface-alt)',
                        }}
                      />
                    );
                  })}
                </div>
                <div className="flex justify-between font-mono text-[10.5px] tabular-nums text-[var(--kova-muted)]">
                  <span>{formatSec(currentSec)}</span>
                  <span>{formatSec(activeTrack.durationSec)}</span>
                </div>
              </div>

              {/* Transport controls */}
              <div className="flex items-center justify-between px-2">
                <button
                  type="button"
                  onClick={() => setShuffle((s) => !s)}
                  aria-label="Toggle shuffle"
                  className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
                    shuffle ? 'text-[var(--kova-signal)]' : 'text-[var(--kova-muted)]'
                  }`}
                >
                  <Shuffle className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => stepTrack(-1)}
                  aria-label="Previous"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--kova-text)] cursor-pointer"
                >
                  <SkipBack className="w-5 h-5 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="w-13 h-13 rounded-full bg-[var(--kova-surface-alt)] text-[var(--kova-text)] flex items-center justify-center cursor-pointer border border-[var(--kova-glass-border)]"
                >
                  {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => stepTrack(1)}
                  aria-label="Next"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--kova-text)] cursor-pointer"
                >
                  <SkipForward className="w-5 h-5 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={cycleRepeat}
                  aria-label="Repeat"
                  className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
                    repeatMode !== 'off' ? 'text-[var(--kova-signal)]' : 'text-[var(--kova-muted)]'
                  }`}
                >
                  <Repeat className="w-4 h-4" />
                </button>
              </div>

              {/* Repeat count capsule stops */}
              <div className="h-8 rounded-full bg-[var(--kova-surface-alt)] border border-[var(--kova-line)] p-0.5 grid grid-cols-6 gap-0.5">
                {REPEAT_STOPS.map((stop, idx) => (
                  <button
                    key={stop}
                    type="button"
                    onClick={() => {
                      setRepeatIdx(idx);
                      setRepeatMode('one');
                    }}
                    className={`rounded-full font-mono text-[10.5px] font-bold transition cursor-pointer ${
                      idx === repeatIdx && repeatMode === 'one'
                        ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                        : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                    }`}
                  >
                    {stop}
                  </button>
                ))}
              </div>

              {/* Queue / Gallery quick jump bar */}
              <button
                type="button"
                onClick={() => setMode('gallery')}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[var(--kova-surface-alt)] border border-[var(--kova-line)] flex items-center justify-between text-xs cursor-pointer hover:border-[var(--kova-signal)]/50 transition"
              >
                <span className="flex items-center gap-2 text-[var(--kova-text)] font-medium">
                  <Layers className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                  Matching Songs · {DEMO_TRACKS.length} tracks
                </span>
                <span className="font-mono text-[10.5px] text-[var(--kova-signal-text)]">
                  Open 3D Gallery →
                </span>
              </button>
            </div>
          )}

          {mode === 'gallery' && (
            <div className="w-full max-w-lg space-y-4">
              <div className="flex items-center justify-center gap-2 sm:gap-3 py-3 overflow-hidden">
                {DEMO_TRACKS.map((track, idx) => {
                  const delta = idx - trackIdx;
                  const isCenter = delta === 0;
                  const scale = isCenter ? 1.12 : Math.abs(delta) === 1 ? 0.9 : 0.76;
                  const opacity = isCenter ? 1 : Math.abs(delta) === 1 ? 0.8 : 0.45;
                  return (
                    <button
                      key={track.id}
                      type="button"
                      onClick={() => {
                        setTrackIdx(idx);
                        setProgressPct(18);
                      }}
                      aria-label={`Select ${track.title}`}
                      className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl shrink-0 cursor-pointer transition-all duration-300 border shadow-lg"
                      style={{
                        background: track.gradient,
                        transform: `scale(${scale}) perspective(600px) rotateY(${delta * -12}deg)`,
                        opacity,
                        borderColor: isCenter ? 'var(--kova-signal)' : 'rgba(255,255,255,0.16)',
                      }}
                    >
                      <span
                        className="absolute bottom-2 left-2 w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: track.accent }}
                      />
                    </button>
                  );
                })}
              </div>
              <div className="text-center space-y-0.5">
                <div className="text-sm font-semibold text-[var(--kova-text)]">
                  {activeTrack.title}
                </div>
                <div className="text-xs text-[var(--kova-muted)]">
                  {activeTrack.artist} · {activeTrack.sourceLabel} · Click any square cover to jump
                </div>
              </div>
            </div>
          )}

          {mode === 'queue' && (
            <div className="w-full max-w-md rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] overflow-hidden divide-y divide-[var(--kova-line)]">
              <div className="px-4 py-2.5 flex items-center justify-between text-xs bg-[var(--kova-surface-alt)]/55">
                <span className="font-semibold text-[var(--kova-text)] flex items-center gap-2">
                  <ListMusic className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                  Synced Up Next Queue
                </span>
                <span className="font-mono text-[10.5px] text-[var(--kova-muted)]">
                  {queueOrder.length} tracks
                </span>
              </div>
              {queueOrder.map((tIndex, pos) => {
                const track = DEMO_TRACKS[tIndex];
                const isActive = tIndex === trackIdx;
                return (
                  <div
                    key={track.id}
                    className={`px-4 py-2.5 flex items-center justify-between gap-3 text-xs ${
                      isActive ? 'bg-[var(--kova-signal)]/[0.08]' : 'hover:bg-[var(--kova-surface-alt)]/45'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setTrackIdx(tIndex);
                        setIsPlaying(true);
                      }}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span
                        className="w-8 h-8 rounded-lg shrink-0 block"
                        style={{ background: track.gradient }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate font-medium ${isActive ? 'text-[var(--kova-signal-text)]' : 'text-[var(--kova-text)]'}`}>
                          {track.title}
                        </span>
                        <span className="block truncate text-[11px] text-[var(--kova-muted)]">
                          {isActive ? 'Now Playing' : track.sourceLabel} · {formatSec(track.durationSec)}
                        </span>
                      </span>
                    </button>
                    {pos > 1 && (
                      <button
                        type="button"
                        onClick={() => moveQueueUp(pos)}
                        className="px-2 py-1 rounded-md border border-[var(--kova-glass-border)] text-[10px] font-mono text-[var(--kova-muted)] hover:text-[var(--kova-text)] cursor-pointer shrink-0"
                      >
                        Move ↑
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default FeatureUiShowcase;
