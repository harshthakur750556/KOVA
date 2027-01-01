'use client';

import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Clock,
  Download,
  Globe,
  Home,
  Layers,
  Link2,
  MonitorSmartphone,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { CloudflareDailySummary } from '@/lib/cloudflare-analytics';
import type { ActivityLogRecord } from '@/lib/rbac';
import type { VercelAnalyticsEventRecord } from '@/lib/vercel-analytics-bridge';
import {
  computeVisitorAnalyticsSummary,
  exportVisitorAnalyticsCsv,
  type CloudflareZoneDayMetricInput,
  type VisitorDimensionRow,
  type VisitorTimeframeId,
} from '@/lib/visitor-analytics';

interface AdminVisitorInfographicsProps {
  cloudflareDaily?: CloudflareDailySummary[];
  cloudflareZoneDays?: CloudflareZoneDayMetricInput[];
  firestoreEvents?: VercelAnalyticsEventRecord[];
  activityLogs?: ActivityLogRecord[];
  hostedSince?: string | null;
  onRefresh: () => void;
  refreshing: boolean;
}

const TIMEFRAMES: Array<{ id: VisitorTimeframeId; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7 Days' },
  { id: '30d', label: '30 Days' },
  { id: '90d', label: '90 Days' },
  { id: 'all', label: 'All Time' },
];

const DONUT_COLORS = ['#e86f3f', '#10b981', '#38bdf8', '#f59e0b', '#a855f7', '#64748b'];

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${Math.round(bytes)} B`;
}

function SvgDonutChart({ rows }: { rows: VisitorDimensionRow[] }) {
  const top = rows.slice(0, 5);
  const total = top.reduce((sum, r) => sum + r.visits, 0);
  if (total <= 0) {
    return (
      <div className="w-32 h-32 rounded-full border-4 border-dashed border-[var(--kova-line)] flex items-center justify-center text-[11px] text-[var(--kova-muted)] shrink-0">
        No data
      </div>
    );
  }

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const segments = top.map((row, idx) => {
    const priorVisits = top.slice(0, idx).reduce((sum, r) => sum + r.visits, 0);
    const dash = Math.max(0, (row.visits / total) * circumference);
    const strokeOffset = -(priorVisits / total) * circumference;
    return { row, idx, dash, strokeOffset };
  });

  return (
    <div className="relative w-32 h-32 shrink-0">
      <svg viewBox="0 0 112 112" className="w-full h-full -rotate-90" role="img" aria-label="Device share donut chart">
        {segments.map(({ row, idx, dash, strokeOffset }) => (
          <circle
            key={row.label}
            cx="56"
            cy="56"
            r={radius}
            fill="none"
            stroke={DONUT_COLORS[idx % DONUT_COLORS.length]}
            strokeWidth="14"
            strokeDasharray={`${dash} ${circumference}`}
            strokeDashoffset={strokeOffset}
          />
        ))}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-editorial text-xl leading-none tabular-nums text-[var(--kova-text)]">
          {total.toLocaleString()}
        </span>
        <span className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--kova-muted)] mt-0.5">
          visits
        </span>
      </div>
    </div>
  );
}

function DimensionBars({
  rows,
  emptyLabel,
  highlightRoot = false,
}: {
  rows: VisitorDimensionRow[];
  emptyLabel: string;
  highlightRoot?: boolean;
}) {
  if (rows.length === 0) {
    return <p className="text-xs text-[var(--kova-muted)] py-6 text-center">{emptyLabel}</p>;
  }
  const maxVal = Math.max(1, ...rows.map((r) => r.visits));
  return (
    <div className="space-y-2.5">
      {rows.map((row) => (
        <div key={row.label} className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-[var(--kova-text)] truncate" title={row.label}>
              {row.label}
              {highlightRoot && row.label === '/' && (
                <span className="ml-1.5 font-mono text-[10px] text-[var(--kova-signal-text)]">
                  Hosting Page
                </span>
              )}
            </span>
            <span className="font-mono tabular-nums text-[var(--kova-muted)] shrink-0">
              {row.visits.toLocaleString()}
              {row.visitors > 0 ? ` · ${row.visitors.toLocaleString()} uniq` : ''}
              <span className="opacity-70"> ({row.sharePct}%)</span>
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-[var(--kova-surface-alt)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--kova-signal)] transition-all"
              style={{ width: `${Math.max(3, Math.round((row.visits / maxVal) * 100))}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AdminVisitorInfographics({
  cloudflareDaily = [],
  cloudflareZoneDays = [],
  firestoreEvents = [],
  activityLogs = [],
  hostedSince = null,
  onRefresh,
  refreshing,
}: AdminVisitorInfographicsProps) {
  const [timeframe, setTimeframe] = useState<VisitorTimeframeId>('30d');
  const [chartGranularity, setChartGranularity] = useState<'daily' | 'monthly'>('daily');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [regionQuery, setRegionQuery] = useState('');
  const [techTab, setTechTab] = useState<'devices' | 'os' | 'browsers'>('devices');

  const summary = useMemo(
    () =>
      computeVisitorAnalyticsSummary({
        cloudflareDaily,
        cloudflareZoneDays,
        firestoreEvents,
        activityLogs,
        hostedSinceOverride: hostedSince,
        timeframe,
      }),
    [cloudflareDaily, cloudflareZoneDays, firestoreEvents, activityLogs, hostedSince, timeframe],
  );

  const filteredRegions = useMemo(() => {
    const q = regionQuery.trim().toLowerCase();
    if (!q) return summary.regions;
    return summary.regions.filter((r) => r.label.toLowerCase().includes(q));
  }, [summary.regions, regionQuery]);

  const activeTechRows =
    techTab === 'devices'
      ? summary.devices
      : techTab === 'os'
        ? summary.operatingSystems
        : summary.browsers;

  const seriesItems = useMemo(() => {
    if (chartGranularity === 'monthly') {
      return summary.monthlySeries.map((m) => ({
        key: m.month,
        label: m.label,
        pageviews: m.pageviews,
        visits: m.totalVisits,
        uniques: m.uniqueVisitors,
        hostingVisits: m.hostingPageVisits,
      }));
    }
    return summary.activeSeries.map((d) => ({
      key: d.day,
      label: d.label,
      pageviews: d.pageviews,
      visits: d.totalVisits,
      uniques: d.uniqueVisitors,
      hostingVisits: d.hostingPageVisits,
    }));
  }, [chartGranularity, summary.activeSeries, summary.monthlySeries]);

  const chartW = 760;
  const chartH = 220;
  const padL = 40;
  const padR = 14;
  const padT = 18;
  const padB = 30;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const maxY = Math.max(4, ...seriesItems.map((p) => Math.max(p.pageviews, p.visits, p.uniques)));
  const maxHourHit = Math.max(1, ...summary.hourlyUtc.map((h) => h.hits));

  const hoveredItem =
    hoveredIdx !== null && hoveredIdx >= 0 && hoveredIdx < seriesItems.length
      ? seriesItems[hoveredIdx]
      : null;

  const handleExportCsv = () => {
    const csv = exportVisitorAnalyticsCsv(summary);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kova-visitors-${summary.todayKey}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const categoryCards = [
    summary.categories.today,
    summary.categories.yesterday,
    summary.categories.last7d,
    summary.categories.last30d,
    summary.categories.last90d,
    summary.categories.allTime,
  ];

  return (
    <div className="space-y-5" data-testid="admin-visitor-infographics">
      {/* Header & Actions */}
      <section className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[var(--kova-muted)]">
            <span className="text-[var(--kova-signal-text)]">{summary.sourceLabel}</span>
            <span aria-hidden="true">·</span>
            <span>
              {summary.hostedSince
                ? `Hosted since ${summary.hostedSince} (${summary.daysLive}d)`
                : 'Tracking starts on first visit'}
            </span>
          </div>
          <h2 className="text-base font-semibold text-[var(--kova-text)]">
            Visitor Overview &amp; Regional Infographics
          </h2>
          <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
            Numeric visitor totals across Today, Yesterday, 7 Days, 30 Days (1 Month), 90 Days, and All-Time cumulative visits from the hosting page (<span className="font-mono">/</span>) till now.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="h-9 px-3.5 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] hover:border-[var(--kova-signal)]/60 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="h-9 px-3.5 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] hover:border-[var(--kova-signal)]/60 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 disabled:opacity-60 transition cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[var(--kova-signal)] ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </section>

      {/* Categorized Numeric Visitor Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {categoryCards.map((cat) => {
          const isAllTime = cat.id === 'allTime';
          return (
            <div
              key={cat.id}
              data-testid={`visitor-card-${cat.id}`}
              className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${
                isAllTime
                  ? 'border-[var(--kova-signal)]/45 bg-[var(--kova-signal)]/[0.06]'
                  : 'border-[var(--kova-glass-border)] bg-[var(--kova-surface)]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
                    {cat.label}
                  </div>
                  <div className="text-[11px] text-[var(--kova-muted)] mt-0.5">{cat.sublabel}</div>
                </div>
                {isAllTime && <Home className="w-4 h-4 text-[var(--kova-signal)] shrink-0 mt-0.5" />}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <div className="font-editorial text-[32px] leading-none tabular-nums text-[var(--kova-text)]">
                    {cat.uniqueVisitors.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-[var(--kova-muted)] mt-1">Unique visitors</div>
                </div>
                <div>
                  <div className="font-editorial text-[32px] leading-none tabular-nums text-[var(--kova-text)]">
                    {cat.totalVisits.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-[var(--kova-muted)] mt-1">Total visits</div>
                </div>
              </div>

              <div className="pt-2.5 border-t border-[var(--kova-line)] flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-[var(--kova-muted)]">
                <span>
                  Hosting <span className="text-[var(--kova-text)] font-semibold">{cat.hostingPageVisitors.toLocaleString()}</span> uniq · <span className="text-[var(--kova-text)] font-semibold">{cat.hostingPageVisits.toLocaleString()}</span> hits
                </span>
                <span>
                  <span className="text-[var(--kova-text)] font-semibold">{cat.pageviews.toLocaleString()}</span> views
                </span>
              </div>
            </div>
          );
        })}
      </section>

      {/* Engagement Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: 'Hosting Page Share',
            value: `${summary.hostingPageSharePct}%`,
            sub: 'Visits hitting /',
          },
          {
            label: 'Views / Visit',
            value: summary.avgViewsPerVisit > 0 ? summary.avgViewsPerVisit.toFixed(2) : '0.00',
            sub: 'Avg page depth',
          },
          {
            label: 'Returning Visitors',
            value: summary.returningKnown ? `${summary.returningVisitorPct}%` : '—',
            sub: summary.returningKnown ? 'Multi-day Firestore visitors' : 'Requires event IDs',
          },
          {
            label: 'Edge Bandwidth / Req',
            value: summary.totalRequests > 0 ? summary.totalRequests.toLocaleString() : '—',
            sub: summary.totalBytes > 0 ? formatBytes(summary.totalBytes) : 'Cloudflare GraphQL optional',
          },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-4 space-y-1"
          >
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
              {item.label}
            </div>
            <div className="font-editorial text-[28px] leading-none tabular-nums text-[var(--kova-text)]">
              {item.value}
            </div>
            <div className="text-[11px] text-[var(--kova-muted)]">{item.sub}</div>
          </div>
        ))}
      </section>

      {/* Primary Time-Series Infographic */}
      <section className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--kova-text)] flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[var(--kova-signal)]" />
              Visits, Unique Visitors &amp; Pageviews Trend
            </h3>
            <p className="text-xs text-[var(--kova-muted)]">
              Hover any bar or bucket to inspect exact numeric counts including hosting page (<span className="font-mono">/</span>) traffic.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-0.5 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-bg)]">
              {(['daily', 'monthly'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    setChartGranularity(g);
                    setHoveredIdx(null);
                  }}
                  className={`h-7 px-3 rounded-full text-[11px] font-semibold capitalize transition cursor-pointer ${
                    chartGranularity === g
                      ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                      : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>

            {chartGranularity === 'daily' && (
              <div className="flex items-center gap-1 p-0.5 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] overflow-x-auto">
                {TIMEFRAMES.map((tf) => (
                  <button
                    key={tf.id}
                    type="button"
                    onClick={() => {
                      setTimeframe(tf.id);
                      setHoveredIdx(null);
                    }}
                    className={`h-7 px-2.5 rounded-full text-[11px] font-semibold whitespace-nowrap transition cursor-pointer ${
                      timeframe === tf.id
                        ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                        : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                    }`}
                  >
                    {tf.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Legend & Hover Readout */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-3.5 py-2 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)]">
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-[var(--kova-text)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[var(--kova-signal)]" />
              Pageviews
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
              Unique Visitors
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-sky-500" />
              Hosting Page (/)
            </span>
          </div>
          <div className="font-mono text-[11px] tabular-nums text-[var(--kova-muted)]">
            {hoveredItem ? (
              <span className="text-[var(--kova-text)] font-medium">
                {hoveredItem.label} · {hoveredItem.pageviews} views · {hoveredItem.visits} visits · {hoveredItem.uniques} uniq · {hoveredItem.hostingVisits} on /
              </span>
            ) : (
              <span>{seriesItems.length} {chartGranularity === 'monthly' ? 'month' : 'day'}{seriesItems.length === 1 ? '' : 's'} shown</span>
            )}
          </div>
        </div>

        {seriesItems.length === 0 ? (
          <div className="py-12 text-center text-xs text-[var(--kova-muted)]">
            No historical visitor data recorded yet. Traffic appears automatically as visitors open the app.
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="w-full min-w-[520px] h-[220px] select-none"
              onMouseLeave={() => setHoveredIdx(null)}
              role="img"
              aria-label="Visitor trend bar and line chart"
            >
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = padT + plotH * (1 - ratio);
                return (
                  <g key={ratio}>
                    <line
                      x1={padL}
                      x2={chartW - padR}
                      y1={y}
                      y2={y}
                      stroke="currentColor"
                      strokeOpacity={0.1}
                      strokeDasharray="3 4"
                    />
                    <text
                      x={padL - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-[var(--kova-muted)] text-[10px] font-mono"
                    >
                      {Math.round(maxY * ratio)}
                    </text>
                  </g>
                );
              })}

              {seriesItems.map((item, i) => {
                const slotW = plotW / Math.max(1, seriesItems.length);
                const xCenter = padL + i * slotW + slotW / 2;
                const barW = Math.max(3, Math.min(20, slotW * 0.42));
                const pvH = (item.pageviews / maxY) * plotH;
                const hostH = (item.hostingVisits / maxY) * plotH;
                const uniqY = padT + plotH - (item.uniques / maxY) * plotH;
                const showLabel =
                  seriesItems.length <= 10 ||
                  i === 0 ||
                  i === seriesItems.length - 1 ||
                  i % Math.ceil(seriesItems.length / 8) === 0;

                return (
                  <g key={item.key} onMouseEnter={() => setHoveredIdx(i)}>
                    {hoveredIdx === i && (
                      <rect
                        x={xCenter - slotW / 2}
                        y={padT}
                        width={slotW}
                        height={plotH}
                        fill="var(--kova-signal)"
                        fillOpacity={0.07}
                      />
                    )}
                    <rect
                      x={xCenter - barW / 2}
                      y={padT + plotH - pvH}
                      width={barW}
                      height={Math.max(item.pageviews > 0 ? 2 : 0, pvH)}
                      rx={3}
                      fill="var(--kova-signal)"
                      fillOpacity={0.78}
                    />
                    {item.hostingVisits > 0 && (
                      <rect
                        x={xCenter - barW / 2}
                        y={padT + plotH - hostH}
                        width={barW}
                        height={Math.max(2, hostH)}
                        rx={2}
                        fill="#0ea5e9"
                        fillOpacity={0.75}
                      />
                    )}
                    {item.uniques > 0 && (
                      <circle cx={xCenter} cy={uniqY} r={3.5} fill="#10b981" />
                    )}
                    {showLabel && (
                      <text
                        x={xCenter}
                        y={chartH - 8}
                        textAnchor="middle"
                        className="fill-[var(--kova-muted)] text-[10px] font-mono"
                      >
                        {item.label}
                      </text>
                    )}
                    <rect
                      x={xCenter - slotW / 2}
                      y={padT}
                      width={slotW}
                      height={plotH}
                      fill="transparent"
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </section>

      {/* Regions + Devices/OS/Browsers */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-7 rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[var(--kova-text)] flex items-center gap-2">
                <Globe className="w-4 h-4 text-[var(--kova-signal)]" />
                Regional &amp; Country Breakdown
              </h3>
              <p className="text-xs text-[var(--kova-muted)]">
                Edge country headers and locale timezones from real visits.
              </p>
            </div>
            <div className="relative w-full sm:w-48">
              <Search className="w-3.5 h-3.5 text-[var(--kova-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={regionQuery}
                onChange={(e) => setRegionQuery(e.target.value)}
                placeholder="Filter region…"
                aria-label="Filter regions"
                className="w-full h-8 pl-8 pr-3 rounded-full bg-[var(--kova-bg)] border border-[var(--kova-glass-border)] text-xs text-[var(--kova-text)] outline-none focus:border-[var(--kova-signal)]"
              />
            </div>
          </div>

          <DimensionBars
            rows={filteredRegions}
            emptyLabel={regionQuery ? `No regions match "${regionQuery}".` : 'Regional data appears as visitors connect.'}
          />
        </section>

        <section className="lg:col-span-5 rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--kova-text)] flex items-center gap-2">
              <MonitorSmartphone className="w-4 h-4 text-[var(--kova-signal)]" />
              Audience Platforms
            </h3>
            <div className="flex items-center gap-1 p-0.5 rounded-full bg-[var(--kova-bg)] border border-[var(--kova-glass-border)]">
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
                  className={`h-6.5 px-2.5 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                    techTab === t.id
                      ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                      : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {techTab === 'devices' && (
            <div className="flex flex-col sm:flex-row items-center gap-5 pb-1">
              <SvgDonutChart rows={summary.devices} />
              <div className="flex-1 w-full space-y-2">
                {summary.devices.slice(0, 5).map((row, idx) => (
                  <div key={row.label} className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-2 text-[var(--kova-text)] font-medium truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                      />
                      {row.label}
                    </span>
                    <span className="font-mono tabular-nums text-[var(--kova-muted)] shrink-0">
                      {row.visits.toLocaleString()} ({row.sharePct}%)
                    </span>
                  </div>
                ))}
                {summary.devices.length === 0 && (
                  <p className="text-xs text-[var(--kova-muted)]">No device hits recorded yet.</p>
                )}
              </div>
            </div>
          )}

          <DimensionBars
            rows={activeTechRows}
            emptyLabel="Platform telemetry populates as visitors load the app."
          />
        </section>
      </div>

      {/* 24-Hour Activity Histogram */}
      <section className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[var(--kova-text)] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[var(--kova-signal)]" />
              24-Hour Traffic Distribution (UTC)
            </h3>
            <p className="text-xs text-[var(--kova-muted)]">
              Combined hourly hits showing peak listening and browsing windows.
            </p>
          </div>
          <BarChart3 className="w-4 h-4 text-[var(--kova-muted)] shrink-0" />
        </div>

        <div className="grid grid-cols-12 sm:grid-cols-24 gap-1 items-end h-28 pt-2">
          {summary.hourlyUtc.map((b) => {
            const pct = b.hits > 0 ? Math.max(8, Math.round((b.hits / maxHourHit) * 100)) : 3;
            return (
              <div
                key={b.hour}
                className="flex flex-col items-center justify-end h-full gap-1 group"
                title={`${b.label} UTC: ${b.hits.toLocaleString()} hits`}
              >
                <div
                  className={`w-full rounded-t-sm transition-all ${
                    b.hits > 0
                      ? 'bg-[var(--kova-signal)]/80 group-hover:bg-[var(--kova-signal)]'
                      : 'bg-[var(--kova-surface-alt)]'
                  }`}
                  style={{ height: `${pct}%` }}
                />
                {b.hour % 3 === 0 ? (
                  <span className="font-mono text-[9px] text-[var(--kova-muted)] tabular-nums">
                    {String(b.hour).padStart(2, '0')}
                  </span>
                ) : (
                  <span className="text-[9px] opacity-0 select-none">00</span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Top Routes, Referrers, UTM */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <section className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[var(--kova-text)] flex items-center gap-2">
            <Layers className="w-4 h-4 text-[var(--kova-signal)]" />
            Top Pages &amp; Hosting Route
          </h3>
          <DimensionBars
            rows={summary.topRoutes}
            highlightRoot
            emptyLabel="Routes appear as visitors navigate across pages."
          />
        </section>

        <section className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[var(--kova-text)] flex items-center gap-2">
            <Link2 className="w-4 h-4 text-[var(--kova-signal)]" />
            Referrers &amp; Sources
          </h3>
          <DimensionBars
            rows={summary.referrers}
            emptyLabel="Direct and external referrer hosts appear as traffic arrives."
          />
        </section>

        <section className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[var(--kova-text)] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--kova-signal)]" />
            UTM Campaigns
          </h3>
          <DimensionBars
            rows={summary.utmCampaigns}
            emptyLabel="No UTM-tagged campaign visits recorded yet."
          />
        </section>
      </div>
    </div>
  );
}

export default AdminVisitorInfographics;
