'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Globe,
  Gauge,
  Layers,
  Link2,
  MonitorSmartphone,
  MousePointerClick,
  Radio,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  computeVercelAnalyticsSummary,
  type AnalyticsBreakdownRow,
  type VercelAnalyticsEventRecord,
  type VercelAnalyticsRange,
} from '@/lib/vercel-analytics-bridge';
import { formatRelativeLastSeen } from '@/lib/rbac';

interface VercelAnalyticsPanelProps {
  events: VercelAnalyticsEventRecord[];
  onRefresh?: () => void;
  refreshing?: boolean;
  syncError?: string | null;
  vercelMeta?: {
    sdkInstalled?: boolean;
    sdkPackage?: string;
    deploymentEnv?: string;
    region?: string;
    vercelApiConnected?: boolean;
    hasToken?: boolean;
    hasProjectId?: boolean;
    hasTeamId?: boolean;
    missingEnvVars?: string[];
    apiError?: string | null;
    checkedAt?: string;
    projectInfo?: {
      name?: string;
      framework?: string;
      latestDeploymentState?: string;
      analyticsEnabled?: boolean;
    } | null;
  } | null;
}

const RANGE_OPTIONS: Array<{ id: VercelAnalyticsRange; label: string }> = [
  { id: '30m', label: 'Live 30m' },
  { id: '24h', label: '24 Hours' },
  { id: '7d', label: '7 Days' },
  { id: '30d', label: '30 Days' },
];

function formatDurationCompact(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0s';
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  if (m === 0) return `${s}s`;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

function BreakdownCard({
  title,
  subtitle,
  icon: Icon,
  rows,
  emptyLabel,
}: {
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  rows: AnalyticsBreakdownRow[];
  emptyLabel: string;
}) {
  return (
    <section className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl p-5 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[var(--kova-text)]">{title}</h3>
          <p className="text-[11px] text-[var(--kova-muted)]">{subtitle}</p>
        </div>
        <Icon className="w-4 h-4 text-[var(--kova-signal)] shrink-0 mt-0.5" />
      </div>

      {rows.length === 0 ? (
        <p className="text-xs text-[var(--kova-muted)] py-6 text-center">{emptyLabel}</p>
      ) : (
        <div className="space-y-3">
          {rows.slice(0, 8).map((row) => (
            <div key={row.label} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[var(--kova-text)] truncate" title={row.label}>
                  {row.label}
                </span>
                <span className="font-mono tabular-nums text-[var(--kova-muted)] shrink-0">
                  {row.count} <span className="opacity-70">({row.sharePct}%)</span>
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-[var(--kova-surface-alt)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--kova-signal)] transition-all"
                  style={{ width: `${Math.max(4, row.sharePct)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function VercelAnalyticsPanel({
  events,
  vercelMeta,
  onRefresh,
  refreshing = false,
  syncError = null,
}: VercelAnalyticsPanelProps) {
  const [range, setRange] = useState<VercelAnalyticsRange>('24h');
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [techTab, setTechTab] = useState<'devices' | 'os' | 'browsers'>('devices');
  const [chartMode, setChartMode] = useState<'all' | 'pageviews' | 'visitors' | 'events'>('all');

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 10_000);
    return () => window.clearInterval(timer);
  }, []);

  const summary = useMemo(
    () => computeVercelAnalyticsSummary(events, range, nowTick),
    [events, range, nowTick],
  );

  // Build crisp SVG multi-series line & area chart geometry
  const chartWidth = 760;
  const chartHeight = 230;
  const padLeft = 36;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 30;
  const plotW = chartWidth - padLeft - padRight;
  const plotH = chartHeight - padTop - padBottom;

  const maxY = useMemo(() => {
    let m = 4;
    for (const b of summary.series) {
      if (chartMode === 'all' || chartMode === 'pageviews') m = Math.max(m, b.pageviews);
      if (chartMode === 'all' || chartMode === 'visitors') m = Math.max(m, b.visitors);
      if (chartMode === 'all' || chartMode === 'events') m = Math.max(m, b.events);
    }
    return m;
  }, [summary.series, chartMode]);

  const { series } = summary;
  const seriesPoints = useMemo(() => {
    const n = Math.max(1, series.length);
    const xFor = (i: number) => padLeft + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW);
    const yFor = (val: number) => padTop + plotH - (val / maxY) * plotH;

    const toLine = (getter: (b: (typeof series)[number]) => number) =>
      series.map((b, i) => `${i === 0 ? 'M' : 'L'}${xFor(i).toFixed(1)},${yFor(getter(b)).toFixed(1)}`).join(' ');

    const toArea = (getter: (b: (typeof series)[number]) => number) => {
      if (series.length === 0) return '';
      const line = toLine(getter);
      const lastX = xFor(series.length - 1).toFixed(1);
      const firstX = xFor(0).toFixed(1);
      const baseY = (padTop + plotH).toFixed(1);
      return `${line} L${lastX},${baseY} L${firstX},${baseY} Z`;
    };

    return {
      xFor,
      yFor,
      pvLine: toLine((b) => b.pageviews),
      pvArea: toArea((b) => b.pageviews),
      visLine: toLine((b) => b.visitors),
      visArea: toArea((b) => b.visitors),
      evtLine: toLine((b) => b.events),
    };
  }, [series, maxY, plotW, plotH]);

  const hoveredBucket =
    hoveredIdx !== null && hoveredIdx >= 0 && hoveredIdx < summary.series.length
      ? summary.series[hoveredIdx]
      : null;

  const activeTechRows =
    techTab === 'devices'
      ? summary.devices
      : techTab === 'os'
        ? summary.operatingSystems
        : summary.browsers;

  return (
    <div className="space-y-6" data-testid="vercel-analytics-dashboard">
      {/* Top Bar: Live Status + Range Switcher */}
      <div className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Live Event Stream
              </span>
              <span aria-hidden="true" className="text-[var(--kova-muted)]">·</span>
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                  vercelMeta?.vercelApiConnected
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    vercelMeta?.vercelApiConnected ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                {vercelMeta?.vercelApiConnected
                  ? 'Vercel API Connected'
                  : 'Vercel API Not Linked'}
              </span>
              <span aria-hidden="true" className="text-[var(--kova-muted)]">·</span>
              <span className="font-mono text-[11px] text-[var(--kova-text)]">
                {events.length.toLocaleString()} events synced
              </span>
              {vercelMeta?.projectInfo?.name && (
                <>
                  <span aria-hidden="true" className="text-[var(--kova-muted)]">·</span>
                  <span className="text-[11px] text-[var(--kova-text)] font-medium">
                    {vercelMeta.projectInfo.name}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-base font-semibold text-[var(--kova-text)]">
              Vercel Analytics &amp; Speed Insights (Pro Telemetry)
            </h2>
            <p className="text-xs text-[var(--kova-muted)]">
              First-party real-time sync via <span className="font-mono text-[11px]">/api/analytics/collect</span> + Firestore live stream + 15s polling.
              {events.length > 0 && summary.totalPageviews === 0 && range !== '30d' && (
                <>
                  {' '}
                  <button
                    type="button"
                    onClick={() => {
                      setRange('30d');
                      setHoveredIdx(null);
                    }}
                    className="text-[var(--kova-signal)] font-semibold hover:underline cursor-pointer"
                  >
                    View {events.length} historical events in 30 Days →
                  </button>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start md:self-center">
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                data-testid="vercel-sync-now-btn"
                className="h-9 px-3 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)]/50 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 disabled:opacity-60 transition cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[var(--kova-signal)] ${refreshing ? 'animate-spin' : ''}`} />
                {refreshing ? 'Syncing…' : 'Sync Now'}
              </button>
            )}

            <div className="flex items-center gap-1 p-1 rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)]">
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setRange(opt.id);
                    setHoveredIdx(null);
                  }}
                  className={`h-8 px-3 rounded-xl text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                    range === opt.id
                      ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-xs'
                      : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {syncError && (
          <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
            <div className="min-w-0 leading-relaxed">
              <span className="font-semibold">Analytics Sync Issue:</span> {syncError}
            </div>
          </div>
        )}

        {vercelMeta && !vercelMeta.vercelApiConnected && (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div className="min-w-0 leading-relaxed">
              <span className="font-semibold">Live first-party telemetry is active.</span>{' '}
              {vercelMeta.apiError ? (
                <span>{vercelMeta.apiError}</span>
              ) : (
                <span>
                  To pull Vercel deployment &amp; project metadata, set{' '}
                  <span className="font-mono text-[11px]">
                    {(vercelMeta.missingEnvVars?.length
                      ? vercelMeta.missingEnvVars
                      : ['VERCEL_API_TOKEN', 'VERCEL_PROJECT_ID']
                    ).join(', ')}
                  </span>{' '}
                  (and optional <span className="font-mono text-[11px]">VERCEL_TEAM_ID</span>) in your Vercel environment variables.
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 6 Pro KPI Cards */}
      <section className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 divide-y md:divide-y-0 md:divide-x divide-[var(--kova-glass-border)]">
        {[
          {
            label: 'Active Now',
            value: summary.activeVisitorsNow,
            sub: 'Last 5 min live',
            accent: true,
          },
          {
            label: 'Pageviews',
            value: summary.totalPageviews,
            sub: `${summary.pagesPerSession} / session`,
          },
          {
            label: 'Unique Visitors',
            value: summary.uniqueVisitors,
            sub: `${range} window`,
          },
          {
            label: 'Bounce Rate',
            value: `${summary.bounceRatePct}%`,
            sub: 'Single-page visits',
          },
          {
            label: 'Avg Session',
            value: formatDurationCompact(summary.avgSessionDurationSec),
            sub: 'Engagement time',
          },
          {
            label: 'Custom Events',
            value: summary.totalCustomEvents,
            sub: 'track() telemetry',
          },
        ].map((kpi) => (
          <div key={kpi.label} className="p-4 sm:p-5 space-y-1">
            <div className="text-[11px] font-medium text-[var(--kova-muted)] flex items-center gap-1.5">
              {kpi.accent && <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />}
              {kpi.label}
            </div>
            <div className="font-editorial text-3xl sm:text-[34px] font-normal leading-none tabular-nums text-[var(--kova-text)]">
              {kpi.value}
            </div>
            <div className="text-[11px] text-[var(--kova-muted)]">{kpi.sub}</div>
          </div>
        ))}
      </section>

      {/* Interactive Detailed Multi-Series SVG Graph */}
      <section className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--kova-text)] flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[var(--kova-signal)]" />
              Traffic &amp; Custom Events Timeline ({range})
            </h3>
            <p className="text-xs text-[var(--kova-muted)]">
              Hover any time bucket to inspect exact live pageviews, unique visitors, and custom events.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All Series' },
                { id: 'pageviews', label: 'Pageviews' },
                { id: 'visitors', label: 'Visitors' },
                { id: 'events', label: 'Events' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setChartMode(mode.id)}
                className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  chartMode === mode.id
                    ? 'bg-[var(--kova-glass-strong)] border border-[var(--kova-signal)]/50 text-[var(--kova-text)]'
                    : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        {/* Hover Readout Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs px-3.5 py-2 rounded-xl bg-[var(--kova-surface)] border border-[var(--kova-glass-border)]">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-[var(--kova-text)]">
              <span className="w-2.5 h-2.5 rounded-xs bg-[var(--kova-signal)]" />
              Pageviews
            </span>
            <span className="inline-flex items-center gap-1.5 text-[var(--kova-text)]">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
              Visitors
            </span>
            <span className="inline-flex items-center gap-1.5 text-[var(--kova-text)]">
              <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
              Custom Events
            </span>
          </div>
          <div className="font-mono tabular-nums text-[11px] text-[var(--kova-muted)]">
            {hoveredBucket ? (
              <span className="text-[var(--kova-text)] font-medium">
                {hoveredBucket.label} · {hoveredBucket.pageviews} views · {hoveredBucket.visitors} visitors · {hoveredBucket.events} events
              </span>
            ) : (
              <span>{summary.series.length} live buckets synced</span>
            )}
          </div>
        </div>

        {/* SVG Chart */}
        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            className="w-full min-w-[520px] h-[230px] select-none"
            onMouseLeave={() => setHoveredIdx(null)}
            role="img"
            aria-label="Live Vercel Analytics time-series graph"
          >
            <defs>
              <linearGradient id="kovaVaPvGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--kova-signal)" stopOpacity="0.32" />
                <stop offset="100%" stopColor="var(--kova-signal)" stopOpacity="0.02" />
              </linearGradient>
              <linearGradient id="kovaVaVisGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Horizontal Gridlines & Y Labels */}
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const y = padTop + plotH * (1 - ratio);
              const val = Math.round(maxY * ratio);
              return (
                <g key={ratio}>
                  <line
                    x1={padLeft}
                    x2={chartWidth - padRight}
                    y1={y}
                    y2={y}
                    stroke="currentColor"
                    strokeOpacity={0.1}
                    strokeDasharray="3 4"
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    className="fill-[var(--kova-muted)] text-[10px] font-mono"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* Area & Line Series */}
            {(chartMode === 'all' || chartMode === 'pageviews') && seriesPoints.pvArea && (
              <>
                <path d={seriesPoints.pvArea} fill="url(#kovaVaPvGrad)" />
                <path
                  d={seriesPoints.pvLine}
                  fill="none"
                  stroke="var(--kova-signal)"
                  strokeWidth={2.2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </>
            )}

            {(chartMode === 'all' || chartMode === 'visitors') && seriesPoints.visArea && (
              <>
                <path d={seriesPoints.visArea} fill="url(#kovaVaVisGrad)" />
                <path
                  d={seriesPoints.visLine}
                  fill="none"
                  stroke="#10b981"
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </>
            )}

            {(chartMode === 'all' || chartMode === 'events') && seriesPoints.evtLine && (
              <path
                d={seriesPoints.evtLine}
                fill="none"
                stroke="#f59e0b"
                strokeWidth={1.8}
                strokeDasharray="5 3"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}

            {/* Hover Guide & Active Points */}
            {hoveredIdx !== null && hoveredBucket && (
              <g>
                <line
                  x1={seriesPoints.xFor(hoveredIdx)}
                  x2={seriesPoints.xFor(hoveredIdx)}
                  y1={padTop}
                  y2={padTop + plotH}
                  stroke="var(--kova-signal)"
                  strokeOpacity={0.45}
                  strokeWidth={1.2}
                />
                {(chartMode === 'all' || chartMode === 'pageviews') && (
                  <circle
                    cx={seriesPoints.xFor(hoveredIdx)}
                    cy={seriesPoints.yFor(hoveredBucket.pageviews)}
                    r={4.2}
                    fill="var(--kova-signal)"
                  />
                )}
                {(chartMode === 'all' || chartMode === 'visitors') && (
                  <circle
                    cx={seriesPoints.xFor(hoveredIdx)}
                    cy={seriesPoints.yFor(hoveredBucket.visitors)}
                    r={3.8}
                    fill="#10b981"
                  />
                )}
                {(chartMode === 'all' || chartMode === 'events') && (
                  <circle
                    cx={seriesPoints.xFor(hoveredIdx)}
                    cy={seriesPoints.yFor(hoveredBucket.events)}
                    r={3.4}
                    fill="#f59e0b"
                  />
                )}
              </g>
            )}

            {/* X-Axis Labels + Invisible Hover Hit Zones */}
            {summary.series.map((b, i) => {
              const x = seriesPoints.xFor(i);
              const showLabel =
                summary.series.length <= 8 ||
                i === 0 ||
                i === summary.series.length - 1 ||
                i % Math.ceil(summary.series.length / 7) === 0;
              const hitW = plotW / Math.max(1, summary.series.length);
              return (
                <g key={b.key}>
                  {showLabel && (
                    <text
                      x={x}
                      y={chartHeight - 8}
                      textAnchor="middle"
                      className="fill-[var(--kova-muted)] text-[10px] font-mono"
                    >
                      {b.label}
                    </text>
                  )}
                  <rect
                    x={x - hitW / 2}
                    y={padTop}
                    width={Math.max(10, hitW)}
                    height={plotH}
                    fill="transparent"
                    onMouseEnter={() => setHoveredIdx(i)}
                  />
                </g>
              );
            })}
          </svg>
        </div>
      </section>

      {/* Core Web Vitals (Speed Insights Pro) */}
      <section className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[var(--kova-text)] flex items-center gap-2">
              <Gauge className="w-4 h-4 text-[var(--kova-signal)]" />
              Core Web Vitals (P75 Real-User Performance)
            </h3>
            <p className="text-xs text-[var(--kova-muted)]">
              Live browser PerformanceObserver readings mirrored alongside Vercel Analytics.
            </p>
          </div>
          <span className="text-[11px] font-mono text-[var(--kova-muted)]">P75 · Real RUM</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {summary.webVitals.map((v) => {
            const badgeColor =
              v.rating === 'good'
                ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/12 border-emerald-500/30'
                : v.rating === 'needs-improvement'
                  ? 'text-amber-600 dark:text-amber-400 bg-amber-500/12 border-amber-500/30'
                  : v.rating === 'poor'
                    ? 'text-rose-600 dark:text-rose-400 bg-rose-500/12 border-rose-500/30'
                    : 'text-[var(--kova-muted)] bg-[var(--kova-glass)] border-[var(--kova-glass-border)]';

            return (
              <div
                key={v.name}
                className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)]/80 p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono font-bold text-[var(--kova-text)]">{v.name}</span>
                  <span className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold capitalize ${badgeColor}`}>
                    {v.rating === 'no-data' ? 'Pending' : v.rating.replace('-', ' ')}
                  </span>
                </div>
                <div className="font-editorial text-2xl font-normal leading-none tabular-nums text-[var(--kova-text)]">
                  {v.p75 === null ? '—' : `${v.p75}${v.unit}`}
                </div>
                <div className="text-[10px] font-mono text-[var(--kova-muted)]">
                  {v.samples} {v.samples === 1 ? 'sample' : 'samples'}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Pro Breakdowns: Pages, Referrers, Custom Events */}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
        <BreakdownCard
          title="Top Pages"
          subtitle="Most visited routes in selected window"
          icon={Layers}
          rows={summary.topPages}
          emptyLabel="Pageviews appear live as visitors navigate."
        />
        <BreakdownCard
          title="Referrers"
          subtitle="Incoming traffic sources & direct visits"
          icon={Link2}
          rows={summary.topReferrers}
          emptyLabel="Referrer hosts appear as traffic arrives."
        />
        <BreakdownCard
          title="Custom Events (track)"
          subtitle="Real @vercel/analytics track() interactions"
          icon={MousePointerClick}
          rows={summary.customEvents}
          emptyLabel="Custom events stream here on play, search, and navigation."
        />
      </div>

      {/* Pro Breakdowns: Regions, UTM Campaigns, Devices/OS/Browsers */}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
        <BreakdownCard
          title="Regions & Timezones"
          subtitle="Geographic distribution of active visitors"
          icon={Globe}
          rows={summary.regions}
          emptyLabel="Regions appear once visitors connect."
        />
        <BreakdownCard
          title="UTM Campaigns"
          subtitle="utm_source / utm_medium / utm_campaign attribution"
          icon={Sparkles}
          rows={summary.utmCampaigns}
          emptyLabel="No UTM-tagged visits recorded in this window."
        />

        {/* Devices / OS / Browsers Tabbed Pro Breakdown */}
        <section className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-0.5 rounded-xl bg-[var(--kova-surface)] border border-[var(--kova-glass-border)]">
              {(
                [
                  { id: 'devices', label: 'Devices' },
                  { id: 'os', label: 'OS' },
                  { id: 'browsers', label: 'Browsers' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTechTab(t.id)}
                  className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                    techTab === t.id
                      ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                      : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <MonitorSmartphone className="w-4 h-4 text-[var(--kova-signal)] shrink-0" />
          </div>

          {activeTechRows.length === 0 ? (
            <p className="text-xs text-[var(--kova-muted)] py-6 text-center">
              Client platform telemetry appears as sessions arrive.
            </p>
          ) : (
            <div className="space-y-3">
              {activeTechRows.slice(0, 7).map((row) => (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[var(--kova-text)] truncate">{row.label}</span>
                    <span className="font-mono tabular-nums text-[var(--kova-muted)] shrink-0">
                      {row.count} ({row.sharePct}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--kova-surface-alt)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--kova-signal)] transition-all"
                      style={{ width: `${Math.max(4, row.sharePct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Live Real-Time Event Feed */}
      <section className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--kova-glass-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-[var(--kova-signal)]" />
            <h3 className="text-sm font-semibold text-[var(--kova-text)]">
              Live Real-Time Analytics Stream
            </h3>
          </div>
          <span className="text-xs font-mono tabular-nums text-[var(--kova-muted)]">
            {summary.recentStream.length} latest events
          </span>
        </div>

        {summary.recentStream.length === 0 ? (
          <p className="text-xs text-[var(--kova-muted)] py-10 text-center">
            Waiting for live pageviews, custom events, or Web Vitals...
          </p>
        ) : (
          <div className="divide-y divide-[var(--kova-glass-border)] max-h-[380px] overflow-y-auto">
            {summary.recentStream.map((evt) => (
              <div
                key={evt.id}
                className="px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[var(--kova-glass)] transition text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold uppercase shrink-0 ${
                      evt.kind === 'pageview'
                        ? 'bg-[var(--kova-signal)]/15 text-[var(--kova-signal-text)]'
                        : evt.kind === 'vital'
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {evt.kind}
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--kova-text)] truncate">
                      {evt.kind === 'pageview' ? evt.route : evt.name}
                      {evt.propsSummary ? (
                        <span className="font-normal text-[var(--kova-muted)]"> · {evt.propsSummary}</span>
                      ) : null}
                    </div>
                    <div className="text-[11px] text-[var(--kova-muted)] truncate">
                      {evt.device} · {evt.os} · {evt.browser} · {evt.region} · {evt.referrer}
                    </div>
                  </div>
                </div>
                <span className="font-mono tabular-nums text-[11px] text-[var(--kova-muted)] shrink-0">
                  {formatRelativeLastSeen(evt.createdAt, nowTick)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
