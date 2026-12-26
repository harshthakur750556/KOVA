'use client';

import React, { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Clock,
  Cloud,
  CloudOff,
  Disc3,
  Headphones,
  Loader2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type { HeadphoneProfile, ListeningEvent, Playlist, QualityMode, SeasonId, Track } from '@/lib/types';
import { computeListeningInsights } from '@/lib/platinum-analytics';
import { formatTime } from '@/lib/audio-utils';
import { AlbumArt } from './AlbumArt';
import { WinterSnowCap } from './WinterSnowCap';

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
  season?: SeasonId | null;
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
  onTogglePlay,
  onPrev,
  onNext,
  season = null,
}: InsightsPanelProps) {
  const [clearing, setClearing] = useState(false);
  const insights = useMemo(() => computeListeningInsights(events), [events]);
  const offlineCount = useMemo(() => tracks.filter((t) => t.offlineCached).length, [tracks]);

  const hourlyCounts = useMemo(() => {
    const buckets = new Array<number>(24).fill(0);
    for (const ev of events) {
      const dt = new Date(ev.playedAt);
      if (!Number.isNaN(dt.getTime())) {
        buckets[dt.getHours()] += 1;
      }
    }
    return buckets.map((count, hour) => ({ hour, count }));
  }, [events]);

  const maxHourPlays = Math.max(1, ...hourlyCounts.map((b) => b.count));
  const maxArtistPlays = Math.max(1, insights.topArtists[0]?.plays || 1);
  const safeDur = Math.max(1, durationSec || currentTrack?.durationSec || 1);
  const progressPct = Math.max(0, Math.min(100, (currentTime / safeDur) * 100));

  const coverByTrackId = useMemo(() => {
    const m = new Map<string, string>();
    for (const t of tracks) {
      if (t.id && t.coverUrl) m.set(t.id, t.coverUrl);
    }
    return m;
  }, [tracks]);

  const handleClear = async () => {
    if (clearing || events.length === 0) return;
    setClearing(true);
    try {
      await onClearHistory();
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-6" data-testid="insights-panel">
      {/* Editorial Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--kova-line)] pb-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.16em] text-[var(--kova-signal-text)]">
            <Activity className="w-3.5 h-3.5" />
            Listening Analytics
          </div>
          <h1 className="font-editorial text-[36px] sm:text-[46px] font-normal tracking-[-0.025em] leading-none text-[var(--kova-text)]">
            Your Insights
          </h1>
          <p className="text-xs sm:text-sm text-[var(--kova-muted)]">
            Live breakdown of what you play, when you listen, and how your library sounds.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onSignInCloud}
            className="relative h-9 px-4 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:bg-[var(--kova-surface-alt)] text-xs font-medium text-[var(--kova-text)] inline-flex items-center gap-2 transition cursor-pointer"
          >
            <WinterSnowCap season={season} variant="button" />
            {firestoreConnected && cloudUserEmail ? (
              <Cloud className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
            ) : (
              <CloudOff className="w-3.5 h-3.5 text-[var(--kova-muted)]" />
            )}
            {cloudUserEmail ? 'Cloud Synced' : 'Connect Cloud'}
          </button>

          {events.length > 0 && (
            <button
              type="button"
              disabled={clearing}
              onClick={() => void handleClear()}
              className="h-9 px-4 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:border-red-400/40 hover:text-red-400 text-xs font-medium text-[var(--kova-muted)] inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              {clearing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              Clear History
            </button>
          )}
        </div>
      </header>

      {/* Bento KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          {
            label: 'Total Plays',
            value: String(insights.totalPlays),
            sub: `${insights.uniqueArtists} unique artists`,
            icon: BarChart3,
          },
          {
            label: 'Listening Time',
            value: insights.totalMinutes >= 60 ? `${(insights.totalMinutes / 60).toFixed(1)}h` : `${insights.totalMinutes}m`,
            sub: `${insights.hiResPercent}% high quality`,
            icon: Clock,
          },
          {
            label: 'Library Saved',
            value: `${tracks.length}`,
            sub: `${offlineCount} cached offline`,
            icon: Disc3,
          },
          {
            label: 'Audio Setup',
            value: qualityMode.replace(/_/g, ' ').toUpperCase().slice(0, 10),
            sub: `${playlists.length} ${playlists.length === 1 ? 'playlist' : 'playlists'} · ${spatialAudio ? 'Spatial On' : headphoneProfile}`,
            icon: Headphones,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="relative rounded-[22px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-4 sm:p-5 flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-mono uppercase tracking-[0.14em] text-[var(--kova-muted)]">
                  {card.label}
                </span>
                <Icon className="w-4 h-4 text-[var(--kova-signal)] shrink-0" />
              </div>
              <div>
                <div className="font-editorial text-[28px] sm:text-[34px] leading-none text-[var(--kova-text)] tabular-nums">
                  {card.value}
                </div>
                <div className="text-[11px] text-[var(--kova-muted)] mt-1.5 truncate">
                  {card.sub}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Compact Live Session Deck (when track active) */}
      {currentTrack && (
        <div className="rounded-[24px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <div className="relative w-12 h-12 rounded-xl overflow-hidden border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] shrink-0">
              <AlbumArt src={currentTrack.coverUrl} alt={currentTrack.title} sizes="48px" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[var(--kova-signal-text)]">
                Active Session
              </div>
              <div className="text-sm font-semibold text-[var(--kova-text)] truncate">{currentTrack.title}</div>
              <div className="text-xs text-[var(--kova-muted)] truncate">{currentTrack.artist}</div>
              <div className="mt-2 h-1 rounded-full bg-[var(--kova-surface-alt)] overflow-hidden max-w-md">
                <div
                  className="h-full bg-[var(--kova-signal)] rounded-full transition-[width] duration-150"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <span className="text-[11px] font-mono text-[var(--kova-muted)] mr-1 tabular-nums">
              {formatTime(currentTime)} / {formatTime(safeDur)}
            </span>
            {onPrev && (
              <button
                type="button"
                onClick={onPrev}
                aria-label="Previous track"
                className="w-9 h-9 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] flex items-center justify-center text-[var(--kova-text)] cursor-pointer hover:brightness-110 transition"
              >
                <SkipBack className="w-4 h-4 fill-current" />
              </button>
            )}
            {onTogglePlay && (
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="w-10 h-10 rounded-full bg-[var(--kova-text)] text-[var(--kova-bg)] flex items-center justify-center cursor-pointer hover:brightness-95 transition"
              >
                {isBuffering && !isPlaying ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                )}
              </button>
            )}
            {onNext && (
              <button
                type="button"
                onClick={onNext}
                aria-label="Next track"
                className="w-9 h-9 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] flex items-center justify-center text-[var(--kova-text)] cursor-pointer hover:brightness-110 transition"
              >
                <SkipForward className="w-4 h-4 fill-current" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Analytics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        <section className="lg:col-span-7 rounded-[24px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--kova-text)]">Daily Listening Rhythm</h2>
              <p className="text-[11.5px] text-[var(--kova-muted)] mt-0.5">Plays distributed across 24 hours</p>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--kova-surface-alt)] text-[10.5px] font-mono text-[var(--kova-muted)]">
              <TrendingUp className="w-3 h-3 text-[var(--kova-signal)]" />
              Peak {insights.peakHourLabel}
            </span>
          </div>

          <div className="h-[170px] flex items-end gap-[5px] sm:gap-2 pt-4">
            {hourlyCounts.map((bucket) => {
              const pct = Math.max(6, Math.round((bucket.count / maxHourPlays) * 100));
              const isPeak = bucket.count === maxHourPlays && bucket.count > 0;
              return (
                <div
                  key={bucket.hour}
                  title={`${bucket.hour}:00 — ${bucket.count} plays`}
                  className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group"
                >
                  <div
                    className={`w-full rounded-t-md transition-all duration-300 ${
                      bucket.count === 0
                        ? 'bg-[var(--kova-surface-alt)]'
                        : isPeak
                          ? 'bg-[var(--kova-signal)]'
                          : 'bg-[var(--kova-text)]/70 group-hover:bg-[var(--kova-signal)]'
                    }`}
                    style={{ height: `${bucket.count === 0 ? 6 : pct}%` }}
                  />
                  {bucket.hour % 6 === 0 && (
                    <span className="text-[9.5px] font-mono text-[var(--kova-muted)]">
                      {bucket.hour}h
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 rounded-[24px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-[var(--kova-text)]">Most Played Artists</h2>
            <p className="text-[11.5px] text-[var(--kova-muted)] mt-0.5">Ranked by completed plays</p>
          </div>

          {insights.topArtists.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--kova-muted)]">
              Play a few tracks to unlock your artist ranking.
            </div>
          ) : (
            <div className="space-y-3">
              {insights.topArtists.slice(0, 6).map((artist, idx) => {
                const widthPct = Math.max(8, Math.round((artist.plays / maxArtistPlays) * 100));
                return (
                  <div key={artist.name} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[var(--kova-text)] truncate">
                        <span className="font-mono text-[var(--kova-muted)] mr-2">0{idx + 1}</span>
                        {artist.name}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--kova-muted)] shrink-0">
                        {artist.plays} plays
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--kova-surface-alt)] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${idx === 0 ? 'bg-[var(--kova-signal)]' : 'bg-[var(--kova-text)]/65'}`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Top Tracks Leaderboard */}
      <section className="rounded-[24px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[var(--kova-text)]">Top Tracks</h2>
            <p className="text-[11.5px] text-[var(--kova-muted)] mt-0.5">Tap any song to replay immediately</p>
          </div>
          <span className="text-[11px] font-mono text-[var(--kova-muted)]">
            {insights.topTracks.length} entries
          </span>
        </div>

        {insights.topTracks.length === 0 ? (
          <div className="py-12 text-center text-xs text-[var(--kova-muted)]">
            Your listening history will appear here automatically.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {insights.topTracks.slice(0, 8).map((item, idx) => {
              const cover = item.coverUrl || coverByTrackId.get(item.trackId) || '';
              return (
                <button
                  key={`${item.trackId}-${idx}`}
                  type="button"
                  onClick={() => onPlayTrackById(item.trackId)}
                  className="group flex items-center gap-3 p-2.5 rounded-2xl border border-transparent hover:border-[var(--kova-glass-border)] hover:bg-[var(--kova-surface-alt)] text-left transition cursor-pointer"
                >
                  <span className="w-6 text-center text-[11px] font-mono text-[var(--kova-muted)] shrink-0">
                    {idx + 1}
                  </span>
                  <div className="relative w-11 h-11 rounded-xl overflow-hidden bg-[var(--kova-surface-alt)] border border-[var(--kova-glass-border)] shrink-0">
                    <AlbumArt src={cover} alt={item.title} sizes="44px" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold text-[var(--kova-text)] truncate">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-[var(--kova-muted)] truncate">
                      {item.artist}
                    </div>
                  </div>
                  <div className="text-[11px] font-mono text-[var(--kova-muted)] shrink-0 pr-1">
                    {item.plays}×
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
