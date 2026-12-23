'use client';

import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import {
  BarChart3,
  Disc3,
  Clock,
  Cloud,
  CloudOff,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  PictureInPicture2,
  ArrowRightLeft,
  Trash2,
  Loader2,
  Music2,
  Headphones,
} from 'lucide-react';
import type { HeadphoneProfile, ListeningEvent, Playlist, QualityMode, Track } from '@/lib/types';
import { computeListeningInsights } from '@/lib/platinum-analytics';
import { formatTime } from '@/lib/audio-utils';
import { AlbumArt } from './AlbumArt';
import { RevealItem, ScrollReveal } from './ScrollReveal';

interface InsightsPanelProps {
  events: ListeningEvent[];
  tracks: Track[];
  qualityMode: QualityMode;
  headphoneProfile: HeadphoneProfile;
  spatialAudio: boolean;
  cloudUserEmail: string | null;
  firestoreConnected: boolean | null;
  onSignInCloud: () => void;
  onPlayTrackById: (trackId: string) => void;
  onClearHistory: () => Promise<void> | void;
  currentTrack?: Track | null;
  isPlaying?: boolean;
  isBuffering?: boolean;
  currentTime?: number;
  durationSec?: number;
  playlists?: Playlist[];
  activePlaylistId?: string | null;
  activePlaylistName?: string;
  widgetOpen?: boolean;
  onTogglePlay?: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onSeek?: (sec: number) => void;
  onCyclePlaylist?: () => void;
  onToggleWidget?: () => void;
}

export function InsightsPanel({
  events,
  tracks,
  qualityMode,
  headphoneProfile,
  spatialAudio,
  cloudUserEmail,
  firestoreConnected,
  onSignInCloud,
  onPlayTrackById,
  onClearHistory,
  currentTrack = null,
  isPlaying = false,
  isBuffering = false,
  currentTime = 0,
  durationSec = 0,
  playlists = [],
  activePlaylistId = null,
  activePlaylistName = 'Library',
  widgetOpen = false,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onCyclePlaylist,
  onToggleWidget,
}: InsightsPanelProps) {
  const [clearing, setClearing] = React.useState(false);
  const insights = useMemo(() => computeListeningInsights(events), [events]);
  const offlineTracks = useMemo(() => tracks.filter((t) => t.offlineCached).length, [tracks]);

  const effectiveDuration = Math.max(1, durationSec || currentTrack?.durationSec || 1);
  const deckProgressPct = currentTrack
    ? Math.max(0, Math.min(100, (currentTime / effectiveDuration) * 100))
    : 0;
  const resolvedPlaylistName = useMemo(() => {
    if (activePlaylistId) {
      const found = playlists.find((p) => p.id === activePlaylistId);
      if (found) return `${found.name} (${found.trackIds.length})`;
    }
    return activePlaylistName || 'Library';
  }, [activePlaylistId, activePlaylistName, playlists]);

  const handleReset = async () => {
    if (clearing) return;
    setClearing(true);
    try {
      await onClearHistory();
    } finally {
      setClearing(false);
    }
  };

  const timeFormatted = useMemo(() => {
    if (insights.totalSeconds === 0) return '0m';
    if (insights.totalSeconds < 60) return `${insights.totalSeconds}s`;
    const hrs = Math.floor(insights.totalMinutes / 60);
    const mins = insights.totalMinutes % 60;
    return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
  }, [insights.totalSeconds, insights.totalMinutes]);

  return (
    <div className="space-y-6 max-w-5xl" data-testid="insights-panel">
      {/* Header + Firestore Live Sync Banner */}
      <ScrollReveal as="header" immediate y={12} className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--kova-signal-text)] flex items-center gap-1.5">
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Firestore Listening Telemetry</span>
          </div>
          <h1 className="font-shoulders text-4xl sm:text-5xl uppercase tracking-tight text-[var(--kova-text)]">
            Listening Insights
          </h1>
          <p className="text-sm text-[var(--kova-muted)]">
            Backed directly by your real playback sessions in Firebase Firestore — zero dummy or estimated stats.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {cloudUserEmail ? (
            <div className="h-9 px-3.5 rounded-xl border border-[var(--kova-signal)]/40 bg-[var(--kova-signal)]/10 font-mono text-[11px] text-[var(--kova-signal-text)] inline-flex items-center gap-2">
              <Cloud className="w-3.5 h-3.5" />
              <span className="truncate max-w-[190px]">Firestore Synced · xeno</span>
            </div>
          ) : (
            <button
              type="button"
              data-testid="insights-signin-firestore"
              onClick={onSignInCloud}
              className="h-10 px-4 rounded-xl bg-[var(--kova-signal)] text-[#050505] font-mono text-[11px] font-semibold uppercase tracking-[0.08em] inline-flex items-center gap-2 hover:brightness-110 active:scale-[0.98] transition cursor-pointer"
            >
              <CloudOff className="w-3.5 h-3.5" />
              Sign In to Sync Firestore
            </button>
          )}
          {(events.length > 0 || cloudUserEmail) && (
            <button
              type="button"
              data-testid="insights-reset-btn"
              disabled={clearing}
              onClick={() => void handleReset()}
              aria-label="Clear all listening history"
              className="h-10 px-3 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface)] text-[var(--kova-muted)] hover:text-red-500 hover:border-red-500/40 font-mono text-[11px] uppercase inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
            >
              {clearing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              {clearing ? 'Resetting...' : 'Reset'}
            </button>
          )}
        </div>
      </ScrollReveal>

      {/* Synced Widget & Background Playback Control Deck */}
      <section
        data-testid="insights-widget-deck"
        className="rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--kova-signal-text)] flex items-center gap-1.5">
              <PictureInPicture2 className="w-3.5 h-3.5" />
              <span>Widget &amp; Background Deck</span>
            </div>
            <div className="text-xs text-[var(--kova-muted)] truncate">
              Playlist: <span className="text-[var(--kova-text)] font-medium">{resolvedPlaylistName}</span> ·{' '}
              {isBuffering ? 'Buffering stream' : isPlaying ? 'Synced & Playing' : 'Paused / Ready'}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onCyclePlaylist && playlists.length > 1 && (
              <button
                type="button"
                onClick={onCyclePlaylist}
                className="h-8 px-3 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)]/60 text-xs font-medium text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <ArrowRightLeft className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                Switch Playlist
              </button>
            )}
            {onToggleWidget && (
              <button
                type="button"
                data-testid="insights-toggle-widget-btn"
                onClick={onToggleWidget}
                className={`h-8 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  widgetOpen
                    ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                    : 'border-[var(--kova-line)] bg-[var(--kova-surface-alt)] text-[var(--kova-text)] hover:border-[var(--kova-signal)]/60'
                }`}
              >
                <PictureInPicture2 className="w-3.5 h-3.5" />
                {widgetOpen ? 'Hide Widget' : 'Open Widget'}
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <div className="relative w-12 h-12 rounded-xl overflow-hidden border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] shrink-0">
              {currentTrack ? (
                <AlbumArt
                  src={currentTrack.coverUrl || '/covers/solstice-drift.jpg'}
                  alt={currentTrack.title}
                  sizes="48px"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[var(--kova-muted)]">
                  <Disc3 className="w-5 h-5" />
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-[var(--kova-text)] truncate">
                {currentTrack ? currentTrack.title : 'No active widget track'}
              </div>
              <div className="text-xs text-[var(--kova-muted)] truncate">
                {currentTrack ? currentTrack.artist : 'Start playback from the app or widget to sync controls'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onPrev}
              disabled={!onPrev || !currentTrack}
              aria-label="Previous widget track"
              className="w-9 h-9 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)]/60 text-[var(--kova-text)] disabled:opacity-40 flex items-center justify-center transition cursor-pointer"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              disabled={!onTogglePlay}
              aria-label={isPlaying ? 'Pause widget playback' : 'Play widget playback'}
              className="h-9 px-4 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105 active:scale-95 disabled:opacity-50 transition cursor-pointer"
            >
              {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
              {isPlaying ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              onClick={onNext}
              disabled={!onNext || !currentTrack}
              aria-label="Next widget track"
              className="w-9 h-9 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)]/60 text-[var(--kova-text)] disabled:opacity-40 flex items-center justify-center transition cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="relative h-4 flex items-center">
            <div className="w-full h-1.5 rounded-full bg-[var(--kova-surface-alt)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--kova-signal)] transition-[width] duration-150"
                style={{ width: `${deckProgressPct}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={effectiveDuration}
              step={1}
              value={Math.min(currentTime, effectiveDuration)}
              disabled={!onSeek || !currentTrack}
              onChange={(e) => onSeek?.(Number(e.target.value))}
              aria-label="Seek synchronized playback timeline"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-default"
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[var(--kova-muted)]">
            <span>{formatTime(currentTrack ? currentTime : 0)}</span>
            <span className="font-sans text-[11px] text-[var(--kova-muted)]">
              App, tray &amp; home widgets stay synchronized automatically
            </span>
            <span>{formatTime(currentTrack ? effectiveDuration : 0)}</span>
          </div>
        </div>
      </section>

      {/* Top 4 Real KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: 'Real Plays Logged',
            value: String(insights.totalPlays),
            sub: cloudUserEmail
              ? 'Stored in Firestore'
              : firestoreConnected
                ? 'Local session (Sign in to sync)'
                : 'Local session',
            accent: false,
          },
          {
            label: 'Actual Time Listened',
            value: timeFormatted,
            sub: `Peak hour: ${insights.peakHourLabel}`,
            accent: false,
          },
          {
            label: 'Studio Master Share',
            value: `${insights.hiResPercent}%`,
            sub: `Active tier: ${qualityMode.replace('_', ' ')}`,
            accent: true,
          },
          {
            label: 'Unique Artists Played',
            value: String(insights.uniqueArtists),
            sub: `${offlineTracks} offline · ${headphoneProfile.replace('_', ' ')}${spatialAudio ? ' · 3D' : ''}`,
            accent: false,
          },
        ].map((card, i) => (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: i * 0.04 }}
            className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-4 space-y-1"
          >
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
              {card.label}
            </div>
            <div
              className={`font-shoulders text-4xl tabular-nums ${
                card.accent ? 'text-[var(--kova-signal-text)]' : 'text-[var(--kova-text)]'
              }`}
            >
              {card.value}
            </div>
            <div className="text-xs text-[var(--kova-muted)] truncate">{card.sub}</div>
          </motion.div>
        ))}
      </div>

      {/* Top Tracks & Top Artists from Firestore */}
      <ScrollReveal y={18} className="grid lg:grid-cols-2 gap-5">
        {/* Most Played Tracks */}
        <section className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--kova-muted)] flex items-center gap-2">
              <Music2 className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
              Top Played Songs
            </h2>
            <span className="font-mono text-[10px] text-[var(--kova-muted)] tabular-nums">
              {insights.topTracks.length} tracked
            </span>
          </div>

          {insights.topTracks.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-[var(--kova-muted)] border border-dashed border-[var(--kova-line)] rounded-xl">
              No plays recorded yet. Play any full song from XenoSong or Discover — your real listening stats will log here automatically.
            </div>
          ) : (
            <div className="space-y-2">
              {insights.topTracks.map((item, idx) => (
                <RevealItem key={item.trackId} index={idx % 8} y={8} scale={0.994}>
                  <button
                    type="button"
                    onClick={() => onPlayTrackById(item.trackId)}
                    className="w-full p-2 rounded-xl hover:bg-[var(--kova-surface-alt)] transition flex items-center gap-3 text-left group cursor-pointer"
                  >
                    <span className="font-mono text-xs text-[var(--kova-muted)] w-5 text-center tabular-nums">
                      {idx + 1}
                    </span>
                    <div className="relative w-10 h-10 rounded-lg overflow-hidden border border-[var(--kova-line)] shrink-0 bg-[var(--kova-bg)]">
                      <AlbumArt src={item.coverUrl || '/covers/solstice-drift.jpg'} alt={item.title} sizes="40px" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-[var(--kova-text)] truncate group-hover:text-[var(--kova-signal)] transition">
                        {item.title}
                      </div>
                      <div className="text-xs text-[var(--kova-muted)] truncate">{item.artist}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-xs text-[var(--kova-text)] tabular-nums">
                        {item.plays} {item.plays === 1 ? 'play' : 'plays'}
                      </div>
                      <div className="font-mono text-[10px] text-[var(--kova-muted)] tabular-nums">
                        {formatTime(item.totalSec)}
                      </div>
                    </div>
                  </button>
                </RevealItem>
              ))}
            </div>
          )}
        </section>

        {/* Top Played Artists */}
        <section className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--kova-muted)] flex items-center gap-2">
              <Disc3 className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
              Top Played Artists
            </h2>
            <span className="font-mono text-[10px] text-[var(--kova-muted)] flex items-center gap-1">
              <Headphones className="w-3 h-3 text-[var(--kova-signal)]" />
              {cloudUserEmail ? 'FIRESTORE LIVE' : 'SESSION LIVE'}
            </span>
          </div>

          {insights.topArtists.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-[var(--kova-muted)] border border-dashed border-[var(--kova-line)] rounded-xl">
              Your top artists appear here once you start playing tracks.
            </div>
          ) : (
            <div className="space-y-3.5">
              {insights.topArtists.map((item, idx) => {
                const maxPlays = insights.topArtists[0]?.plays || 1;
                const widthPct = Math.max(12, Math.round((item.plays / maxPlays) * 100));
                return (
                  <div key={item.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-medium text-[var(--kova-text)] truncate">
                        {idx + 1}. {item.name}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--kova-muted)] tabular-nums shrink-0">
                        {item.plays} {item.plays === 1 ? 'play' : 'plays'} · {formatTime(item.totalSec)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--kova-surface-alt)] overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${widthPct}%` }}
                        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                        className="h-full bg-[var(--kova-signal)] rounded-full"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </ScrollReveal>

      {/* Real Chronological Firestore Play History */}
      <ScrollReveal as="section" y={18} className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--kova-muted)] flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
            Recent Listening History
          </h2>
          <span className="font-mono text-[10px] text-[var(--kova-muted)] tabular-nums">
            Last {insights.recentHistory.length} plays
          </span>
        </div>

        {insights.recentHistory.length === 0 ? (
          <div className="py-8 text-center text-xs text-[var(--kova-muted)]">
            Nothing played yet in this Firestore history.
          </div>
        ) : (
          <div className="divide-y divide-[var(--kova-line)]/70">
            {insights.recentHistory.map((ev, idx) => (
              <RevealItem key={ev.id} index={idx % 8} y={8} scale={0.994} className="py-2.5 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onPlayTrackById(ev.trackId)}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left group cursor-pointer"
                >
                  <div className="relative w-9 h-9 rounded-lg overflow-hidden border border-[var(--kova-line)] shrink-0 bg-[var(--kova-bg)]">
                    <AlbumArt src={ev.coverUrl || '/covers/solstice-drift.jpg'} alt={ev.title} sizes="36px" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[var(--kova-text)] truncate group-hover:text-[var(--kova-signal)] transition">
                      {ev.title}
                    </div>
                    <div className="text-xs text-[var(--kova-muted)] truncate">
                      {ev.artist} · {ev.codec}
                    </div>
                  </div>
                </button>
                <div className="flex items-center gap-3 shrink-0 font-mono text-[11px] text-[var(--kova-muted)] tabular-nums">
                  <span>{formatTime(ev.durationListenedSec)}</span>
                  <button
                    type="button"
                    onClick={() => onPlayTrackById(ev.trackId)}
                    aria-label={`Play ${ev.title}`}
                    className="w-8 h-8 rounded-lg border border-[var(--kova-line)] hover:border-[var(--kova-signal)] hover:text-[var(--kova-signal)] flex items-center justify-center transition cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  </button>
                </div>
              </RevealItem>
            ))}
          </div>
        )}
      </ScrollReveal>
    </div>
  );
}
