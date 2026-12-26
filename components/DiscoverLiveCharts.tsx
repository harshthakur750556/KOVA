'use client';

import React, { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Activity, BarChart3, Radio, TrendingUp } from 'lucide-react';
import type { RankedArtistEntry, Track } from '@/lib/types';
import {
  buildArtistMomentumSeries,
  buildGenreDistribution,
  buildTempoBuckets,
} from '@/lib/discover-analytics';
import { formatFansCompact } from '@/lib/discover-rankings';
import { RevealItem } from './ScrollReveal';

interface DiscoverLiveChartsProps {
  rankings: RankedArtistEntry[];
  tracks: Track[];
  selectedRank: number;
  onSelectRank: (rank: number) => void;
  sourceLabel?: string;
}

export function DiscoverLiveCharts({
  rankings,
  tracks,
  selectedRank,
  onSelectRank,
  sourceLabel = 'Live Spotify & Global Web Charts',
}: DiscoverLiveChartsProps) {
  const reduceMotion = useReducedMotion();
  const [hoveredRank, setHoveredRank] = useState<number | null>(null);

  const series = useMemo(() => buildArtistMomentumSeries(rankings), [rankings]);
  const genres = useMemo(() => buildGenreDistribution(tracks, rankings), [tracks, rankings]);
  const tempos = useMemo(() => buildTempoBuckets(tracks), [tracks]);

  const activePoint = useMemo(() => {
    const targetRank = hoveredRank ?? selectedRank;
    return series.find((p) => p.rank === targetRank) || series[0] || null;
  }, [series, hoveredRank, selectedRank]);

  // SVG chart geometry (viewBox 560 x 176)
  const W = 560;
  const H = 176;
  const padX = 24;
  const padTop = 22;
  const padBottom = 26;
  const innerW = W - padX * 2;
  const innerH = H - padTop - padBottom;

  const coords = useMemo(() => {
    if (series.length === 0) return [];
    const denom = Math.max(1, series.length - 1);
    return series.map((pt, i) => {
      const x = padX + (i / denom) * innerW;
      const y = padTop + (1 - pt.score / 100) * innerH;
      return { ...pt, x, y };
    });
  }, [series, innerW, innerH]);

  const linePath = useMemo(() => {
    if (coords.length === 0) return '';
    if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
    let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    for (let i = 0; i < coords.length - 1; i++) {
      const p0 = coords[i];
      const p1 = coords[i + 1];
      const cx = ((p0.x + p1.x) / 2).toFixed(1);
      d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    return d;
  }, [coords]);

  const areaPath = useMemo(() => {
    if (!linePath || coords.length === 0) return '';
    const last = coords[coords.length - 1];
    const first = coords[0];
    return `${linePath} L ${last.x.toFixed(1)} ${(H - padBottom).toFixed(1)} L ${first.x.toFixed(1)} ${(H - padBottom).toFixed(1)} Z`;
  }, [linePath, coords]);

  if (series.length === 0 && tracks.length === 0) {
    return null;
  }

  return (
    <section
      data-testid="discover-live-charts"
      className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] gap-4"
    >
      {/* Left: Animated Global Artist Chart Reach Curve */}
      <RevealItem index={0} immediate className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--kova-muted)]">
              <TrendingUp className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
              <span>Global Chart Velocity</span>
              <span aria-hidden="true">·</span>
              <span>{sourceLabel}</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-[var(--kova-text)]">
              {activePoint ? `#${activePoint.rank} ${activePoint.name}` : 'Live Global Reach'}
            </h2>
          </div>

          {activePoint && (
            <div className="text-right tabular-nums">
              <div className="text-sm font-bold text-[var(--kova-signal-text)]">
                {formatFansCompact(activePoint.fansCount)}
              </div>
              <div className="text-[11px] text-[var(--kova-muted)] truncate max-w-[180px]">
                Top hit: {activePoint.topSongTitle}
              </div>
            </div>
          )}
        </div>

        {/* Interactive Animated Area Chart */}
        <div className="relative w-full">
          {coords.length > 0 ? (
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="w-full h-44 sm:h-48 overflow-visible"
              role="img"
              aria-label="Live top artist chart momentum graph"
            >
              <defs>
                <linearGradient id="kovaChartAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--kova-signal)" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="var(--kova-signal)" stopOpacity="0.01" />
                </linearGradient>
                <linearGradient id="kovaChartLineGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="var(--kova-signal)" />
                  <stop offset="100%" stopColor="var(--kova-signal-text)" />
                </linearGradient>
              </defs>

              {/* Subtle Horizontal Gridlines */}
              {[0.2, 0.5, 0.8].map((ratio) => {
                const gy = padTop + ratio * innerH;
                return (
                  <line
                    key={ratio}
                    x1={padX}
                    x2={W - padX}
                    y1={gy}
                    y2={gy}
                    stroke="currentColor"
                    strokeOpacity={0.08}
                    strokeDasharray="3 5"
                  />
                );
              })}

              {/* Area Fill */}
              <motion.path
                d={areaPath}
                fill="url(#kovaChartAreaGrad)"
                initial={reduceMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
              />

              {/* Animated Curve Stroke */}
              <motion.path
                d={linePath}
                fill="none"
                stroke="url(#kovaChartLineGrad)"
                strokeWidth={2.75}
                strokeLinecap="round"
                initial={reduceMotion ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
              />

              {/* Interactive Artist Nodes */}
              {coords.map((pt) => {
                const isSelected = pt.rank === (hoveredRank ?? selectedRank);
                return (
                  <g
                    key={pt.artistId}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredRank(pt.rank)}
                    onMouseLeave={() => setHoveredRank(null)}
                    onClick={() => onSelectRank(pt.rank)}
                  >
                    {isSelected && (
                      <line
                        x1={pt.x}
                        x2={pt.x}
                        y1={pt.y}
                        y2={H - padBottom}
                        stroke="var(--kova-signal)"
                        strokeOpacity={0.35}
                        strokeWidth={1.25}
                        strokeDasharray="2 3"
                      />
                    )}
                    {isSelected && !reduceMotion && (
                      <motion.circle
                        cx={pt.x}
                        cy={pt.y}
                        r={10}
                        fill="var(--kova-signal)"
                        initial={{ opacity: 0.35, scale: 0.7 }}
                        animate={{ opacity: [0.32, 0.08, 0.32], scale: [0.9, 1.3, 0.9] }}
                        transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                      />
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isSelected ? 5.5 : 3.5}
                      fill={isSelected ? 'var(--kova-signal)' : 'var(--kova-surface)'}
                      stroke="var(--kova-signal)"
                      strokeWidth={2}
                    />
                    <text
                      x={pt.x}
                      y={H - 7}
                      textAnchor="middle"
                      className="fill-[var(--kova-muted)] text-[10px] font-mono tabular-nums"
                    >
                      #{pt.rank}
                    </text>
                  </g>
                );
              })}
            </svg>
          ) : (
            <div className="h-44 flex items-center justify-center text-xs text-[var(--kova-muted)]">
              Loading live chart curve…
            </div>
          )}
        </div>

        <div className="flex items-center justify-between text-[11px] text-[var(--kova-muted)] border-t border-[var(--kova-line)] pt-3">
          <span>Click any point to inspect that artist&apos;s live Top 5 songs</span>
          <span className="font-mono tabular-nums">{series.length} ranked artists</span>
        </div>
      </RevealItem>

      {/* Right: Live Genre Mix & Tempo Cadence Bars */}
      <RevealItem index={1} immediate className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 sm:p-6 flex flex-col justify-between gap-5 shadow-xs">
        {/* Top half: Genre Velocity Breakdown (or Top Chart Leaders when feed shares one global chart tag) */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--kova-text)]">
              <BarChart3 className="w-4 h-4 text-[var(--kova-signal)]" />
              <span>{genres.length > 1 ? 'Live Genre Pulse' : 'Chart Leaders Pulse'}</span>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-[var(--kova-muted)]">
              {tracks.length} live tracks
            </span>
          </div>

          <div className="space-y-2.5">
            {genres.length > 1
              ? genres.slice(0, 4).map((g, idx) => (
                  <div key={g.genre} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--kova-text)] truncate">{g.genre}</span>
                      <span className="font-mono text-[11px] tabular-nums text-[var(--kova-muted)]">
                        {g.percent}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--kova-surface-alt)] overflow-hidden">
                      <motion.div
                        initial={reduceMotion ? false : { scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{
                          duration: 0.65,
                          delay: idx * 0.08,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        style={{ width: `${g.percent}%`, transformOrigin: 'left center' }}
                        className="h-full rounded-full bg-gradient-to-r from-[var(--kova-signal)] to-[var(--kova-signal-text)]"
                      />
                    </div>
                  </div>
                ))
              : series.slice(0, 4).map((pt, idx) => (
                  <button
                    key={pt.artistId}
                    type="button"
                    onClick={() => onSelectRank(pt.rank)}
                    className="w-full text-left space-y-1 group cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-medium text-[var(--kova-text)] group-hover:text-[var(--kova-signal)] truncate transition-colors">
                        #{pt.rank} {pt.name}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-[var(--kova-muted)] shrink-0">
                        {pt.score}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--kova-surface-alt)] overflow-hidden">
                      <motion.div
                        initial={reduceMotion ? false : { scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{
                          duration: 0.65,
                          delay: idx * 0.08,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        style={{ width: `${pt.score}%`, transformOrigin: 'left center' }}
                        className="h-full rounded-full bg-gradient-to-r from-[var(--kova-signal)] to-[var(--kova-signal-text)]"
                      />
                    </div>
                  </button>
                ))}
          </div>
        </div>

        {/* Bottom half: Animated Tempo Cadence Histogram */}
        <div className="space-y-2.5 pt-3 border-t border-[var(--kova-line)]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--kova-text)]">
              <Activity className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
              <span>Tempo Cadence</span>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--kova-muted)]">
              <Radio className="w-3 h-3 text-[var(--kova-signal)]" />
              Live Feed
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2 items-end h-20 pt-2">
            {tempos.map((bucket, idx) => (
              <div key={bucket.label} className="flex flex-col items-center gap-1 h-full justify-end">
                <div className="w-full flex-1 flex items-end">
                  <motion.div
                    initial={reduceMotion ? false : { scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{
                      duration: 0.55,
                      delay: 0.1 + idx * 0.07,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    style={{
                      height: `${Math.max(14, bucket.percent)}%`,
                      transformOrigin: 'bottom center',
                    }}
                    className="w-full rounded-t-lg bg-[var(--kova-signal)]/80 hover:bg-[var(--kova-signal)] transition-colors"
                    title={`${bucket.label} (${bucket.range}): ${bucket.count} tracks`}
                  />
                </div>
                <span className="text-[10px] font-mono tabular-nums text-[var(--kova-muted)] truncate max-w-full">
                  {bucket.range.replace(' BPM', '')}
                </span>
              </div>
            ))}
          </div>
        </div>
      </RevealItem>
    </section>
  );
}
