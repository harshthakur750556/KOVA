'use client';

import React, { useMemo } from 'react';
import { Cloud, Globe, RefreshCw, Route, ShieldCheck, Users, Eye } from 'lucide-react';
import type { CloudflareDailySummary } from '@/lib/cloudflare-analytics';
import type { VercelAnalyticsEventRecord } from '@/lib/vercel-analytics-bridge';

export interface CloudflareZoneDayMetric {
  date: string;
  requests: number;
  pageViews: number;
  uniques: number;
  bytes: number;
}

export interface CloudflareAdminAnalyticsPayload {
  ok?: boolean;
  hasBeaconToken?: boolean;
  hasApiToken?: boolean;
  hasZoneId?: boolean;
  hasAccountId?: boolean;
  cloudflareApiConnected?: boolean;
  missingEnvVars?: string[];
  apiError?: string | null;
  source?: string;
  today?: CloudflareDailySummary;
  daily?: CloudflareDailySummary[];
  zoneDays?: CloudflareZoneDayMetric[];
  hostedSince?: string | null;
  checkedAt?: string;
}

interface CloudflareAnalyticsPanelProps {
  data?: CloudflareAdminAnalyticsPayload | null;
  fallbackEvents?: VercelAnalyticsEventRecord[];
  onRefresh: () => void;
  refreshing: boolean;
}

function buildFallbackDailyFromEvents(events: VercelAnalyticsEventRecord[]): CloudflareDailySummary[] {
  const buckets = new Map<
    string,
    { visitors: Set<string>; pageviews: number; countries: Map<string, number>; routes: Map<string, number> }
  >();

  for (const ev of events) {
    const rawDate = (ev.createdAt || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) continue;
    let bucket = buckets.get(rawDate);
    if (!bucket) {
      bucket = {
        visitors: new Set<string>(),
        pageviews: 0,
        countries: new Map<string, number>(),
        routes: new Map<string, number>(),
      };
      buckets.set(rawDate, bucket);
    }
    bucket.pageviews += 1;
    const visitorKey = ev.visitorId || ev.sessionId || '';
    if (visitorKey) bucket.visitors.add(visitorKey);
    const country = (ev.region || 'XX').trim().slice(0, 24) || 'XX';
    bucket.countries.set(country, (bucket.countries.get(country) || 0) + 1);
    const route = ((ev.route || '/').split('?')[0] || '/').slice(0, 80);
    bucket.routes.set(route, (bucket.routes.get(route) || 0) + 1);
  }

  return Array.from(buckets.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 14)
    .map(([day, b]) => ({
      day,
      uniqueVisitors: b.visitors.size,
      pageviews: b.pageviews,
      countries: Object.fromEntries(Array.from(b.countries.entries()).sort((a, b2) => b2[1] - a[1]).slice(0, 12)),
      routes: Object.fromEntries(Array.from(b.routes.entries()).sort((a, b2) => b2[1] - a[1]).slice(0, 12)),
    }));
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${Math.round(bytes)} B`;
}

export function CloudflareAnalyticsPanel({
  data,
  fallbackEvents = [],
  onRefresh,
  refreshing,
}: CloudflareAnalyticsPanelProps) {
  const hasLiveBeaconData = useMemo(
    () => Boolean(data?.daily?.some((d) => d.pageviews > 0 || d.uniqueVisitors > 0)),
    [data?.daily],
  );

  const fallbackDaily = useMemo(
    () => buildFallbackDailyFromEvents(fallbackEvents),
    [fallbackEvents],
  );

  const activeDaily = hasLiveBeaconData ? data?.daily || [] : fallbackDaily;
  const usingFallback = !hasLiveBeaconData && fallbackDaily.length > 0;
  const zoneDays = useMemo(() => data?.zoneDays || [], [data?.zoneDays]);
  const hasZoneGraph = Boolean(data?.cloudflareApiConnected && zoneDays.length > 0);

  const todayKey = new Date().toISOString().slice(0, 10);
  const todaySummary = activeDaily.find((d) => d.day === todayKey) || {
    day: todayKey,
    uniqueVisitors: 0,
    pageviews: 0,
    countries: {},
    routes: {},
  };

  const totals = useMemo(() => {
    if (hasZoneGraph) {
      return zoneDays.reduce(
        (acc, d) => ({
          visitors: acc.visitors + d.uniques,
          pageviews: acc.pageviews + d.pageViews,
          requests: acc.requests + d.requests,
          bytes: acc.bytes + d.bytes,
        }),
        { visitors: 0, pageviews: 0, requests: 0, bytes: 0 },
      );
    }
    return activeDaily.reduce(
      (acc, d) => ({
        visitors: acc.visitors + d.uniqueVisitors,
        pageviews: acc.pageviews + d.pageviews,
        requests: 0,
        bytes: 0,
      }),
      { visitors: 0, pageviews: 0, requests: 0, bytes: 0 },
    );
  }, [activeDaily, hasZoneGraph, zoneDays]);

  const topRoutes = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of activeDaily) {
      for (const [route, count] of Object.entries(d.routes || {})) {
        map.set(route, (map.get(route) || 0) + count);
      }
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
  }, [activeDaily]);

  const topCountries = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of activeDaily) {
      for (const [country, count] of Object.entries(d.countries || {})) {
        map.set(country, (map.get(country) || 0) + count);
      }
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
  }, [activeDaily]);

  const chartSeries = useMemo(() => {
    if (hasZoneGraph) {
      return [...zoneDays]
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(-14)
        .map((d) => ({
          label: d.date.slice(5),
          primary: d.pageViews,
          secondary: d.uniques,
          extra: `${d.requests.toLocaleString()} req`,
        }));
    }
    return [...activeDaily]
      .sort((a, b) => a.day.localeCompare(b.day))
      .slice(-14)
      .map((d) => ({
        label: d.day.slice(5),
        primary: d.pageviews,
        secondary: d.uniqueVisitors,
        extra: `${d.uniqueVisitors.toLocaleString()} uniq`,
      }));
  }, [activeDaily, hasZoneGraph, zoneDays]);

  const maxPrimary = Math.max(1, ...chartSeries.map((c) => c.primary));
  const maxRoute = Math.max(1, ...topRoutes.map(([, c]) => c));
  const maxCountry = Math.max(1, ...topCountries.map(([, c]) => c));

  return (
    <div className="space-y-5" data-testid="cloudflare-analytics-panel">
      {/* Status Banner */}
      <div className="rounded-[24px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--kova-text)]">
            <Cloud className="w-4 h-4 text-[var(--kova-signal)] shrink-0" />
            <span>Cloudflare Analytics</span>
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] px-2 py-0.5 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] text-[var(--kova-signal-text)]">
              {hasZoneGraph ? 'GraphQL Live' : hasLiveBeaconData ? 'Beacon Active' : usingFallback ? 'Firestore Synced' : 'Ready'}
            </span>
          </div>
          <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
            {hasZoneGraph
              ? 'Connected directly to Cloudflare GraphQL Zone Analytics and first-party UTC-rotating visitor counts.'
              : usingFallback
                ? 'Showing aggregated daily visitor traffic from Firestore alongside the Cloudflare beacon endpoint.'
                : 'Privacy-preserving UTC-rotating visitor counts (no raw IPs stored). Pair with NEXT_PUBLIC_CF_WEB_ANALYTICS_TOKEN or CLOUDFLARE_API_TOKEN for full edge graphs.'}
          </p>
          {data?.apiError && (
            <p className="text-[11px] font-mono text-[#f09b95] pt-0.5">{data.apiError}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          className="h-9 px-4 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] hover:border-[var(--kova-signal)] text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 self-start sm:self-center"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[var(--kova-signal)] ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: hasZoneGraph ? '14D EDGE UNIQUES' : 'TODAY UNIQUE',
            value: (hasZoneGraph ? totals.visitors : todaySummary.uniqueVisitors).toLocaleString(),
            sub: hasZoneGraph ? 'Cloudflare GraphQL' : `UTC ${todayKey}`,
            icon: Users,
          },
          {
            label: hasZoneGraph ? '14D PAGEVIEWS' : 'TODAY PAGEVIEWS',
            value: (hasZoneGraph ? totals.pageviews : todaySummary.pageviews).toLocaleString(),
            sub: hasZoneGraph ? 'Zone edge traffic' : 'Beacon hits today',
            icon: Eye,
          },
          {
            label: hasZoneGraph ? '14D REQUESTS' : 'TRACKED UNIQUES',
            value: (hasZoneGraph ? totals.requests : totals.visitors).toLocaleString(),
            sub: hasZoneGraph ? formatBytes(totals.bytes) : `${activeDaily.length} active days`,
            icon: Globe,
          },
          {
            label: 'TOTAL PAGEVIEWS',
            value: totals.pageviews.toLocaleString(),
            sub: hasLiveBeaconData ? 'In-memory beacon' : usingFallback ? 'Firestore events' : 'Awaiting visits',
            icon: ShieldCheck,
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-[22px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-4 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)] truncate">
                  {kpi.label}
                </span>
                <Icon className="w-3.5 h-3.5 text-[var(--kova-signal)] shrink-0" />
              </div>
              <div className="font-editorial text-3xl leading-none text-[var(--kova-text)] tabular-nums">
                {kpi.value}
              </div>
              <div className="text-[11px] text-[var(--kova-muted)] truncate">{kpi.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Daily Traffic Bar Chart */}
      <section className="rounded-[24px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[var(--kova-text)]">Daily Traffic (Last 14 Days)</h2>
            <p className="text-xs text-[var(--kova-muted)]">
              {hasZoneGraph ? 'Edge pageviews and unique visitors from Cloudflare GraphQL' : 'UTC daily pageviews and unique visitors'}
            </p>
          </div>
          <span className="font-mono text-[11px] text-[var(--kova-muted)] tabular-nums">
            {chartSeries.length} days
          </span>
        </div>

        {chartSeries.length === 0 ? (
          <p className="py-10 text-center text-xs text-[var(--kova-muted)]">
            No daily Cloudflare beacon traffic recorded yet. Open pages in KOVA to populate live counts.
          </p>
        ) : (
          <div className="h-44 flex items-end gap-2 pt-4">
            {chartSeries.map((bar) => {
              const heightPct = Math.max(8, Math.round((bar.primary / maxPrimary) * 100));
              return (
                <div
                  key={bar.label}
                  className="flex-1 min-w-0 h-full flex flex-col items-center justify-end gap-1.5"
                  title={`${bar.label}: ${bar.primary.toLocaleString()} pageviews · ${bar.extra}`}
                >
                  <span className="font-mono text-[9.5px] text-[var(--kova-muted)] tabular-nums">
                    {bar.primary > 999 ? `${(bar.primary / 1000).toFixed(1)}k` : bar.primary}
                  </span>
                  <div className="w-full flex-1 flex items-end">
                    <div
                      className="w-full rounded-t-lg bg-[var(--kova-signal)] transition-all"
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="font-mono text-[9.5px] text-[var(--kova-muted)] tabular-nums truncate w-full text-center">
                    {bar.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Routes & Countries Breakdown */}
      <div className="grid lg:grid-cols-2 gap-4">
        <section className="rounded-[24px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[var(--kova-text)] flex items-center gap-2">
            <Route className="w-4 h-4 text-[var(--kova-signal)]" />
            Top Routes
          </h3>
          {topRoutes.length === 0 ? (
            <p className="text-xs text-[var(--kova-muted)] py-6 text-center">No route hits recorded yet.</p>
          ) : (
            <div className="space-y-2.5">
              {topRoutes.map(([route, count]) => (
                <div key={route} className="space-y-1">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="font-mono text-[var(--kova-text)] truncate">{route}</span>
                    <span className="font-mono text-[var(--kova-muted)] tabular-nums shrink-0">{count.toLocaleString()}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--kova-bg)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--kova-signal)]"
                      style={{ width: `${Math.max(4, Math.round((count / maxRoute) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-[24px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[var(--kova-text)] flex items-center gap-2">
            <Globe className="w-4 h-4 text-[var(--kova-signal)]" />
            Top Regions
          </h3>
          {topCountries.length === 0 ? (
            <p className="text-xs text-[var(--kova-muted)] py-6 text-center">No regional traffic recorded yet.</p>
          ) : (
            <div className="space-y-2.5">
              {topCountries.map(([country, count]) => (
                <div key={country} className="space-y-1">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="font-mono text-[var(--kova-text)]">
                      {country === 'XX' ? 'Local / Direct' : country}
                    </span>
                    <span className="font-mono text-[var(--kova-muted)] tabular-nums shrink-0">{count.toLocaleString()}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--kova-bg)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--kova-signal)]"
                      style={{ width: `${Math.max(4, Math.round((count / maxCountry) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Config Checklist */}
      {!data?.cloudflareApiConnected && (
        <section className="rounded-[24px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 space-y-2.5">
          <div className="text-xs font-semibold text-[var(--kova-text)]">
            Optional Cloudflare Edge GraphQL Setup
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { name: 'NEXT_PUBLIC_CF_WEB_ANALYTICS_TOKEN', ok: Boolean(data?.hasBeaconToken) },
              { name: 'CLOUDFLARE_API_TOKEN', ok: Boolean(data?.hasApiToken) },
              { name: 'CLOUDFLARE_ZONE_ID', ok: Boolean(data?.hasZoneId) },
            ].map((env) => (
              <span
                key={env.name}
                className={`px-2.5 py-1 rounded-full border font-mono text-[10.5px] ${
                  env.ok
                    ? 'border-[var(--kova-signal)]/50 bg-[var(--kova-bg)] text-[var(--kova-signal-text)]'
                    : 'border-[var(--kova-glass-border)] bg-[var(--kova-bg)] text-[var(--kova-muted)]'
                }`}
              >
                {env.ok ? '✓ ' : ''}
                {env.name}
              </span>
            ))}
          </div>
          <p className="text-[11px] text-[var(--kova-muted)] leading-relaxed">
            KOVA&apos;s built-in Cloudflare beacon (<span className="font-mono">/api/analytics/cloudflare-beacon</span>) works out of the box with zero configuration. Add the env vars above only if you also want Cloudflare Dashboard zone graphs synced here.
          </p>
        </section>
      )}
    </div>
  );
}

export default CloudflareAnalyticsPanel;
