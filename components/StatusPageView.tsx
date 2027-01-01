'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Cloud,
  Disc3,
  Globe,
  HardDriveDownload,
  Laptop,
  Moon,
  Palette,
  Radio,
  RefreshCw,
  Search,
  Server,
  Smartphone,
  Sun,
  Users,
  WifiOff,
  XCircle,
} from 'lucide-react';
import {
  FEATURE_CATEGORY_LABELS,
  type EvaluatedFeatureEntry,
  type FeatureCategory,
} from '@/lib/feature-registry';
import type { HostingServiceStatus } from '@/lib/hosting';
import {
  computeOverallStatus,
  featureStatusToServiceState,
  formatRuntimeLabel,
  getPublicStateLabel,
  PUBLIC_STATUS_CATEGORIES,
  type PublicServiceState,
  type PublicStatusPayload,
  type PublicStatusServiceItem,
} from '@/lib/status-checks';
import type { InterfaceSkinId, MoodThemeId, SeasonId, ThemeMode } from '@/lib/types';
import { KovaLogo } from './KovaLogo';
import { KovaAmbientBackdrop } from './SeasonalAtmosphere';

interface StatusPageViewProps {
  statusData: PublicStatusPayload | null;
  hostingStatuses: HostingServiceStatus[];
  features: EvaluatedFeatureEntry[];
  clientRuntime: string;
  isOnline: boolean;
  apiLatencyMs: number | null;
  loading: boolean;
  refreshing: boolean;
  fetchError: string | null;
  lastCheckedAt: string | null;
  onRefresh: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  activeSeason: SeasonId | null;
  moodTheme: MoodThemeId;
  uiSkin?: InterfaceSkinId;
}

const CATEGORY_ICONS: Record<FeatureCategory, React.ComponentType<{ className?: string }>> = {
  playback: Disc3,
  sources: Radio,
  offline: HardDriveDownload,
  android_native: Smartphone,
  sync_auth: Cloud,
  ui_themes: Palette,
  community: Users,
  developer: Activity,
};

function StateBadge({ state }: { state: PublicServiceState }) {
  const styles: Record<PublicServiceState, { cls: string; Icon: React.ComponentType<{ className?: string }> }> = {
    operational: {
      cls: 'text-emerald-700 dark:text-emerald-400',
      Icon: CheckCircle2,
    },
    degraded: {
      cls: 'text-amber-700 dark:text-amber-400',
      Icon: AlertTriangle,
    },
    unavailable: {
      cls: 'text-rose-700 dark:text-rose-400',
      Icon: XCircle,
    },
    offline: {
      cls: 'text-[var(--kova-muted)]',
      Icon: WifiOff,
    },
  };
  const { cls, Icon } = styles[state];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${cls}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{getPublicStateLabel(state)}</span>
    </span>
  );
}

function StatusRow({
  name,
  summary,
  detail,
  state,
  extraMeta,
}: {
  name: string;
  summary: string;
  detail?: string;
  state: PublicServiceState;
  extraMeta?: string;
}) {
  return (
    <div className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[var(--kova-surface-alt)]/45 transition-colors">
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13.5px] font-medium text-[var(--kova-text)]">{name}</span>
          {extraMeta && (
            <span className="font-mono text-[10.5px] text-[var(--kova-muted)] tabular-nums">
              {extraMeta}
            </span>
          )}
        </div>
        <p className="text-xs text-[var(--kova-muted)] leading-relaxed">{summary}</p>
        {detail && (
          <p className="font-mono text-[10.5px] text-[var(--kova-muted)]/85 truncate">{detail}</p>
        )}
      </div>
      <div className="shrink-0 sm:pl-4">
        <StateBadge state={state} />
      </div>
    </div>
  );
}

export function StatusPageView({
  statusData,
  hostingStatuses,
  features,
  clientRuntime,
  isOnline,
  apiLatencyMs,
  loading,
  refreshing,
  fetchError,
  lastCheckedAt,
  onRefresh,
  theme,
  onToggleTheme,
  activeSeason,
  moodTheme,
  uiSkin = 'xeno',
}: StatusPageViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<FeatureCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedFeatureId, setExpandedFeatureId] = useState<string | null>(null);

  const services = useMemo<PublicStatusServiceItem[]>(
    () => statusData?.services ?? [],
    [statusData],
  );

  const overall = useMemo(
    () =>
      computeOverallStatus({
        services,
        features,
        isOnline,
      }),
    [services, features, isOnline],
  );

  const groupedServices = useMemo(() => {
    const groups: Record<'core' | 'apis' | 'streaming' | 'apps', PublicStatusServiceItem[]> = {
      core: [],
      apis: [],
      streaming: [],
      apps: [],
    };
    for (const svc of services) {
      if (svc.group === 'hosting') {
        groups.core.push(svc);
      } else {
        groups[svc.group].push(svc);
      }
    }
    return groups;
  }, [services]);

  const filteredFeatures = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return features.filter((feat) => {
      if (selectedCategory !== 'all' && feat.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        feat.name.toLowerCase().includes(q) ||
        feat.description.toLowerCase().includes(q) ||
        feat.detail.toLowerCase().includes(q) ||
        FEATURE_CATEGORY_LABELS[feat.category].toLowerCase().includes(q)
      );
    });
  }, [features, searchQuery, selectedCategory]);

  const bannerTone =
    overall.overall === 'operational'
      ? 'border-emerald-500/30 bg-emerald-500/[0.08]'
      : overall.overall === 'degraded'
        ? 'border-amber-500/30 bg-amber-500/[0.08]'
        : overall.overall === 'unavailable'
          ? 'border-rose-500/35 bg-rose-500/[0.08]'
          : 'border-[var(--kova-glass-border)] bg-[var(--kova-surface)]';

  const BannerIcon =
    overall.overall === 'operational'
      ? CheckCircle2
      : overall.overall === 'degraded'
        ? AlertTriangle
        : overall.overall === 'unavailable'
          ? XCircle
          : WifiOff;

  const bannerIconColor =
    overall.overall === 'operational'
      ? 'text-emerald-600 dark:text-emerald-400'
      : overall.overall === 'degraded'
        ? 'text-amber-600 dark:text-amber-400'
        : overall.overall === 'unavailable'
          ? 'text-rose-600 dark:text-rose-400'
          : 'text-[var(--kova-muted)]';

  const formattedChecked = lastCheckedAt
    ? new Date(lastCheckedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : 'Checking…';

  return (
    <div
      data-testid="public-status-page"
      data-skin={uiSkin}
      data-mood={moodTheme}
      data-season={activeSeason ?? 'none'}
      className="relative min-h-dvh w-full bg-[var(--kova-bg)] text-[var(--kova-text)] flex flex-col overflow-x-hidden"
    >
      <KovaAmbientBackdrop season={activeSeason} theme={theme} skinId={uiSkin} />

      {/* Header */}
      <header className="sticky top-0 z-30 h-14 px-4 sm:px-8 border-b border-[var(--kova-line)] bg-[var(--kova-bg)]/95 backdrop-blur-md flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/" className="flex items-center gap-2 shrink-0" aria-label="KOVA Home">
            <KovaLogo size={20} className="text-[var(--kova-text)] shrink-0" />
            <span className="relative inline-flex items-baseline gap-0.5 leading-none">
              <span className="font-editorial italic text-[23px] tracking-[-0.03em] text-[var(--kova-text)] font-medium">
                Ko
              </span>
              <span className="font-editorial text-[21px] tracking-[0.06em] uppercase text-[var(--kova-text)] font-normal">
                va
              </span>
              <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[var(--kova-signal)] ml-0.5 -translate-y-2.5 shrink-0" />
            </span>
          </Link>
          <span aria-hidden="true" className="hidden sm:inline text-[var(--kova-muted)]">/</span>
          <span className="hidden sm:inline font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--kova-muted)] truncate">
            System Status
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            className="w-9 h-9 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:bg-[var(--kova-surface-alt)] flex items-center justify-center text-[var(--kova-text)] transition cursor-pointer shrink-0"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-[var(--kova-signal)]" /> : <Moon className="w-4 h-4 text-[var(--kova-signal)]" />}
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            data-testid="status-refresh-btn"
            className="h-9 px-3.5 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)]/60 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 disabled:opacity-60 transition cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[var(--kova-signal)] ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{refreshing ? 'Checking…' : 'Refresh'}</span>
          </button>

          <Link
            href="/"
            className="h-9 px-4 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105 transition whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Player</span>
          </Link>
        </div>
      </header>

      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 py-8 sm:py-10 space-y-8">
        {/* Title & Overall Banner */}
        <section className="space-y-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
              <span>Live Health &amp; Capabilities</span>
              <span aria-hidden="true">·</span>
              <span>{formatRuntimeLabel(clientRuntime)}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Checked {formattedChecked}</span>
            </div>
            <h1 className="font-editorial text-[36px] sm:text-[46px] leading-[1.02] tracking-[-0.025em] text-[var(--kova-text)] font-normal">
              System &amp; Feature Status
            </h1>
            <p className="text-sm text-[var(--kova-muted)] max-w-2xl leading-relaxed">
              Real-time availability for the KOVA website, streaming APIs, cloud mirrors, desktop and Android apps, and every public functional capability.
            </p>
          </div>

          <div
            role="status"
            aria-live="polite"
            className={`rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${bannerTone}`}
          >
            <div className="flex items-start gap-3.5 min-w-0">
              <BannerIcon className={`w-6 h-6 shrink-0 mt-0.5 ${bannerIconColor}`} />
              <div className="min-w-0 space-y-0.5">
                <h2 className="text-base font-semibold text-[var(--kova-text)]">
                  {loading && !statusData ? 'Checking live services…' : overall.headline}
                </h2>
                <p className="text-xs sm:text-[13px] text-[var(--kova-muted)] leading-relaxed">
                  {loading && !statusData
                    ? 'Probing hosting endpoints, streaming providers, and browser capabilities.'
                    : overall.subline}
                </p>
              </div>
            </div>
            {apiLatencyMs !== null && (
              <div className="font-mono text-xs tabular-nums text-[var(--kova-muted)] shrink-0 sm:text-right">
                <div className="text-[10px] uppercase tracking-[0.12em]">API Latency</div>
                <div className="text-base font-semibold text-[var(--kova-text)]">{apiLatencyMs} ms</div>
              </div>
            )}
          </div>

          {fetchError && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>{fetchError} Showing live local runtime checks.</span>
            </div>
          )}

          {/* Numeric Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: 'Operational', value: overall.counts.operational, sub: 'Healthy checks' },
              { label: 'Degraded / Failover', value: overall.counts.degraded, sub: 'Fallback active' },
              { label: 'Public Features', value: features.length, sub: 'Web, Desktop & Android' },
              {
                label: 'Hosting Mirrors',
                value: `${hostingStatuses.filter((h) => h.state === 'functional').length}/${hostingStatuses.length}`,
                sub: statusData?.runtime ? formatRuntimeLabel(statusData.runtime) : 'Checking…',
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-4 sm:p-5 space-y-1"
              >
                <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
                  {kpi.label}
                </div>
                <div className="font-editorial text-[32px] leading-none tabular-nums text-[var(--kova-text)]">
                  {kpi.value}
                </div>
                <div className="text-[11px] text-[var(--kova-muted)]">{kpi.sub}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Hosting Platforms Live Probe Grid */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--kova-text)] flex items-center gap-2">
              <Globe className="w-4 h-4 text-[var(--kova-signal)]" />
              Website &amp; Hosting Infrastructure
            </h2>
            <span className="font-mono text-[11px] text-[var(--kova-muted)]">Live endpoint probes</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {hostingStatuses.map((host) => {
              const mappedState: PublicServiceState =
                host.state === 'functional'
                  ? 'operational'
                  : host.state === 'checking'
                    ? 'operational'
                    : 'degraded';
              return (
                <div
                  key={host.id}
                  className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-semibold text-[var(--kova-text)] truncate">
                        {host.name}
                      </div>
                      <div className="text-[11px] text-[var(--kova-muted)] truncate">
                        {host.roleLabel} · {host.providerBadge}
                      </div>
                    </div>
                    {host.state === 'checking' ? (
                      <span className="text-xs font-mono text-[var(--kova-muted)]">Checking…</span>
                    ) : (
                      <StateBadge state={mappedState} />
                    )}
                  </div>
                  <div className="font-mono text-[11px] text-[var(--kova-muted)] truncate">
                    {host.hostname}
                    {host.isCurrentHost ? ' · Active session' : ''}
                    {host.latencyMs !== null ? ` · ${host.latencyMs}ms` : ''}
                  </div>
                  <p className="text-xs text-[var(--kova-muted)] leading-relaxed">{host.statusNote}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Core Services, APIs & Streaming Providers */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          <div className="space-y-5">
            <div className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[var(--kova-line)] flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--kova-text)] flex items-center gap-2">
                  <Server className="w-4 h-4 text-[var(--kova-signal)]" />
                  Core Website &amp; Platform APIs
                </h2>
                <span className="font-mono text-[11px] tabular-nums text-[var(--kova-muted)]">
                  {groupedServices.core.length + groupedServices.apis.length} services
                </span>
              </div>
              <div className="divide-y divide-[var(--kova-line)]">
                {[...groupedServices.core, ...groupedServices.apis].map((svc) => (
                  <StatusRow
                    key={svc.id}
                    name={svc.name}
                    summary={svc.summary}
                    detail={svc.detail}
                    state={isOnline ? svc.state : 'offline'}
                  />
                ))}
                {services.length === 0 && (
                  <div className="px-5 py-8 text-xs text-[var(--kova-muted)] text-center">
                    Probing core services…
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[var(--kova-line)] flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--kova-text)] flex items-center gap-2">
                  <Laptop className="w-4 h-4 text-[var(--kova-signal)]" />
                  Apps &amp; Client Platforms
                </h2>
                <span className="font-mono text-[11px] tabular-nums text-[var(--kova-muted)]">
                  {groupedServices.apps.length} platforms
                </span>
              </div>
              <div className="divide-y divide-[var(--kova-line)]">
                {groupedServices.apps.map((svc) => (
                  <StatusRow
                    key={svc.id}
                    name={svc.name}
                    summary={svc.summary}
                    detail={svc.detail}
                    state={isOnline ? svc.state : 'offline'}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--kova-line)] flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--kova-text)] flex items-center gap-2">
                <Radio className="w-4 h-4 text-[var(--kova-signal)]" />
                Streaming Audio Providers
              </h2>
              <span className="font-mono text-[11px] tabular-nums text-[var(--kova-muted)]">
                {groupedServices.streaming.length} providers
              </span>
            </div>
            <div className="divide-y divide-[var(--kova-line)]">
              {groupedServices.streaming.map((svc) => (
                <StatusRow
                  key={svc.id}
                  name={svc.name}
                  summary={svc.summary}
                  detail={svc.detail}
                  state={isOnline ? svc.state : 'offline'}
                />
              ))}
              {groupedServices.streaming.length === 0 && (
                <div className="px-5 py-8 text-xs text-[var(--kova-muted)] text-center">
                  Checking streaming source pool…
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Functional Feature Directory (strictly public — zero admin console items) */}
        <section className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[var(--kova-text)] flex items-center gap-2">
                <Activity className="w-4 h-4 text-[var(--kova-signal)]" />
                Functional Feature Status
              </h2>
              <p className="text-xs text-[var(--kova-muted)]">
                Every public feature available across KOVA evaluated against your current device runtime and live backend health.
              </p>
            </div>
            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-[var(--kova-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter features or APIs…"
                aria-label="Filter features"
                className="w-full h-9 pl-9 pr-4 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] text-xs text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] outline-none focus:border-[var(--kova-signal)]"
              />
            </div>
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`h-8 px-3.5 rounded-full text-xs font-medium whitespace-nowrap border transition cursor-pointer shrink-0 ${
                selectedCategory === 'all'
                  ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)] border-transparent'
                  : 'bg-[var(--kova-surface)] text-[var(--kova-muted)] border-[var(--kova-glass-border)] hover:text-[var(--kova-text)]'
              }`}
            >
              All ({features.length})
            </button>
            {PUBLIC_STATUS_CATEGORIES.map((cat) => {
              const Icon = CATEGORY_ICONS[cat];
              const count = features.filter((f) => f.category === cat).length;
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`h-8 px-3 rounded-full text-xs font-medium whitespace-nowrap border inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
                    active
                      ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)] border-transparent'
                      : 'bg-[var(--kova-surface)] text-[var(--kova-muted)] border-[var(--kova-glass-border)] hover:text-[var(--kova-text)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{FEATURE_CATEGORY_LABELS[cat]}</span>
                  <span className="font-mono text-[10px] opacity-75">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] overflow-hidden divide-y divide-[var(--kova-line)]">
            {filteredFeatures.length === 0 ? (
              <div className="px-6 py-10 text-center text-xs text-[var(--kova-muted)]">
                No features match &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              filteredFeatures.map((feat) => {
                const Icon = CATEGORY_ICONS[feat.category];
                const state = featureStatusToServiceState(feat.status, isOnline);
                const isExpanded = expandedFeatureId === feat.id;
                const statusText =
                  feat.status === 'unavailable'
                    ? 'App / Device Only'
                    : feat.status === 'web_only'
                      ? 'Web & Desktop'
                      : feat.status === 'beta_only'
                        ? 'Beta Channel'
                        : getPublicStateLabel(state);

                return (
                  <button
                    key={feat.id}
                    type="button"
                    onClick={() => setExpandedFeatureId(isExpanded ? null : feat.id)}
                    className="w-full text-left px-5 py-3.5 hover:bg-[var(--kova-surface-alt)]/45 transition-colors cursor-pointer"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-[var(--kova-surface-alt)] flex items-center justify-center text-[var(--kova-signal)] shrink-0 mt-0.5">
                          <Icon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="text-[13.5px] font-medium text-[var(--kova-text)]">
                              {feat.name}
                            </span>
                            <span className="text-[11px] text-[var(--kova-muted)]">
                              {FEATURE_CATEGORY_LABELS[feat.category]}
                            </span>
                          </div>
                          <p className="text-xs text-[var(--kova-muted)] mt-0.5 leading-relaxed">
                            {feat.description}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10.5px] text-[var(--kova-muted)]">
                            <span>{feat.platforms.map((p) => p.toUpperCase()).join(' · ')}</span>
                            <span aria-hidden="true">·</span>
                            <span>{feat.detail}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 sm:pl-4">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${
                            state === 'operational'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : state === 'degraded'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-[var(--kova-muted)]'
                          }`}
                        >
                          {state === 'operational' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : state === 'degraded' ? (
                            <AlertTriangle className="w-3.5 h-3.5" />
                          ) : (
                            <Smartphone className="w-3.5 h-3.5" />
                          )}
                          <span>{statusText}</span>
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-[var(--kova-muted)] transition-transform ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                        />
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="mt-3 pt-3 pl-11 border-t border-[var(--kova-line)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--kova-muted)]">
                        <span>
                          Channel: <strong className="text-[var(--kova-text)] font-medium">{feat.channel === 'beta_dev' ? 'Beta & Dev' : 'Stable & Beta'}</strong>
                        </span>
                        {feat.bridgeOrApi && (
                          <span className="font-mono text-[11px] text-[var(--kova-signal-text)]">
                            {feat.bridgeOrApi}
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Footer */}
        <footer className="pt-6 border-t border-[var(--kova-line)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[var(--kova-muted)]">
          <span>All checks reflect live runtime health with zero cached or simulated uptime claims.</span>
          <Link href="/" className="font-medium text-[var(--kova-signal-text)] hover:underline whitespace-nowrap">
            Return to KOVA Player →
          </Link>
        </footer>
      </main>
    </div>
  );
}
