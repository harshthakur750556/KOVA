'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Crown,
  Disc3,
  LineChart,
  Moon,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Sun,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  deriveChosenMemberStatus,
  formatRelativeLastSeen,
  searchOnlineMembers,
  type AdminAnalyticsSummary,
  type ChosenMemberRecord,
  type OnlineDirectoryRecord,
  type RoleRecord,
  type VipInviteRecord,
} from '@/lib/rbac';
import {
  computeVercelAnalyticsSummary,
  type VercelAnalyticsEventRecord,
} from '@/lib/vercel-analytics-bridge';
import { getMoodTheme, getSeasonDisplayName } from '@/lib/atmosphere';
import type { InterfaceSkinId, MoodThemeId, SeasonId, SeasonMode, ThemeMode } from '@/lib/types';
import { KovaLogo } from './KovaLogo';
import { KovaAmbientBackdrop } from './SeasonalAtmosphere';
import { WinterSnowCap } from './WinterSnowCap';
import { VercelAnalyticsPanel } from './VercelAnalyticsPanel';
import {
  CloudflareAnalyticsPanel,
  type CloudflareAdminAnalyticsPayload,
} from './CloudflareAnalyticsPanel';
import { AdminVisitorInfographics } from './AdminVisitorInfographics';
import type { ActivityLogRecord } from '@/lib/rbac';

export interface AdminOverviewPayload {
  admin: { uid: string; email: string; displayName: string };
  analytics: AdminAnalyticsSummary;
  roles: RoleRecord[];
  invites: VipInviteRecord[];
  users: Array<{ uid: string; displayName: string; email: string; updatedAt: string }>;
  feedback: Array<{
    id: string;
    rating: number;
    category: string;
    message: string;
    senderAlias: string;
    createdAt: string;
  }>;
  chosenCircle?: ChosenMemberRecord[];
  onlineDirectory?: OnlineDirectoryRecord[];
  analyticsEvents?: VercelAnalyticsEventRecord[];
  activityLogs?: ActivityLogRecord[];
  cloudflareAnalytics?: {
    today?: CloudflareAdminAnalyticsPayload['today'];
    daily?: CloudflareAdminAnalyticsPayload['daily'];
    hostedSince?: string | null;
  };
  generatedAt: string;
}

interface AdminConsoleViewProps {
  overview: AdminOverviewPayload;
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
  cloudflareData?: CloudflareAdminAnalyticsPayload | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
  seasonMode: SeasonMode;
  onChangeSeasonMode: (mode: SeasonMode) => void;
  activeSeason: SeasonId | null;
  moodTheme: MoodThemeId;
  uiSkin?: InterfaceSkinId;
  refreshing: boolean;
  syncError?: string | null;
  onRefresh: () => void;
  onGrantChosen: (payload: { email: string; note?: string }) => Promise<{ ok: boolean; error?: string }>;
  onRevokeChosen: (payload: { email?: string; uid?: string }) => Promise<{ ok: boolean; error?: string }>;
}

type AdminTab = 'vercel' | 'chosen' | 'listeners' | 'feedback';

function CoverWithFallback({
  src,
  alt,
  sizeClass = 'w-10 h-10 rounded-lg',
}: {
  src?: string;
  alt: string;
  sizeClass?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div
        className={`${sizeClass} bg-[var(--kova-signal)]/12 border border-[var(--kova-glass-border)] flex items-center justify-center shrink-0`}
      >
        <Disc3 className="w-4 h-4 text-[var(--kova-signal)]" />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} object-cover border border-[var(--kova-glass-border)] shrink-0`}
    />
  );
}

export function AdminConsoleView({
  overview,
  vercelMeta,
  cloudflareData,
  theme,
  onToggleTheme,
  seasonMode,
  onChangeSeasonMode,
  activeSeason,
  moodTheme,
  uiSkin = 'xeno',
  refreshing,
  syncError,
  onRefresh,
  onGrantChosen,
  onRevokeChosen,
}: AdminConsoleViewProps) {
  const [tab, setTab] = useState<AdminTab>('vercel');
  const [analyticsProvider, setAnalyticsProvider] = useState<'overview' | 'cloudflare' | 'vercel'>('overview');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteNote, setInviteNote] = useState('');
  const [chosenSearch, setChosenSearch] = useState('');
  const [userPickerSearch, setUserPickerSearch] = useState('');
  const [listenerSearch, setListenerSearch] = useState('');
  const [ratingFilter, setRatingFilter] = useState<'all' | '5' | '4' | 'low'>('all');
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const moodDef = getMoodTheme(moodTheme);
  const seasonLabel = getSeasonDisplayName(activeSeason);
  const chosenCircle = useMemo(() => overview.chosenCircle || [], [overview.chosenCircle]);
  const onlineDirectory = useMemo(() => overview.onlineDirectory || [], [overview.onlineDirectory]);
  const analyticsEvents = useMemo(() => overview.analyticsEvents || [], [overview.analyticsEvents]);

  const vercelQuick = useMemo(
    () => computeVercelAnalyticsSummary(analyticsEvents, '24h'),
    [analyticsEvents],
  );

  const chosenByUid = useMemo(() => {
    const map = new Map<string, ChosenMemberRecord>();
    for (const m of chosenCircle) map.set(m.uid, m);
    return map;
  }, [chosenCircle]);

  const invitedEmailSet = useMemo(
    () => new Set(overview.invites.map((i) => i.email.toLowerCase())),
    [overview.invites],
  );

  const userByEmail = useMemo(() => {
    const map = new Map<string, { uid: string; displayName: string; email: string }>();
    for (const u of overview.users) {
      if (u.email) map.set(u.email.toLowerCase(), u);
    }
    return map;
  }, [overview.users]);

  const filteredInvites = useMemo(() => {
    const q = chosenSearch.trim().toLowerCase();
    if (!q) return overview.invites;
    return overview.invites.filter(
      (inv) =>
        inv.email.toLowerCase().includes(q) || (inv.note || '').toLowerCase().includes(q),
    );
  }, [overview.invites, chosenSearch]);

  const candidateUsers = useMemo(() => {
    const q = userPickerSearch.trim().toLowerCase();
    return overview.users
      .filter((u) => {
        if (!u.email) return false;
        const emailLower = u.email.toLowerCase();
        if (emailLower === overview.admin.email.toLowerCase()) return false;
        if (invitedEmailSet.has(emailLower)) return false;
        if (!q) return true;
        return (
          u.displayName.toLowerCase().includes(q) || emailLower.includes(q)
        );
      })
      .slice(0, 12);
  }, [overview.users, overview.admin.email, invitedEmailSet, userPickerSearch]);

  const onlineMembersFiltered = useMemo(
    () => searchOnlineMembers(onlineDirectory, listenerSearch),
    [onlineDirectory, listenerSearch],
  );

  const filteredListeners = useMemo(() => {
    const q = listenerSearch.trim().toLowerCase();
    if (!q) return overview.analytics.liveListening;
    return overview.analytics.liveListening.filter(
      (p) =>
        p.displayName.toLowerCase().includes(q) ||
        (p.trackTitle || '').toLowerCase().includes(q) ||
        (p.trackArtist || '').toLowerCase().includes(q),
    );
  }, [overview.analytics.liveListening, listenerSearch]);

  const filteredFeedback = useMemo(() => {
    return overview.feedback.filter((item) => {
      if (ratingFilter === '5') return item.rating === 5;
      if (ratingFilter === '4') return item.rating === 4;
      if (ratingFilter === 'low') return item.rating <= 3;
      return true;
    });
  }, [overview.feedback, ratingFilter]);

  const avgRating = useMemo(() => {
    if (overview.feedback.length === 0) return '0.0';
    const sum = overview.feedback.reduce((acc, f) => acc + (f.rating || 0), 0);
    return (sum / overview.feedback.length).toFixed(1);
  }, [overview.feedback]);

  const handleGrant = async (email: string, note?: string) => {
    if (!email.trim() || submitting) return;
    setSubmitting(true);
    setBanner(null);
    try {
      const res = await onGrantChosen({ email: email.trim(), note: note?.trim() || undefined });
      if (res.ok) {
        setBanner({
          kind: 'ok',
          text: `${email.trim()} added to Chosen Ones! They can now see the exclusive Shared Space inside Settings.`,
        });
        setInviteEmail('');
        setInviteNote('');
      } else {
        setBanner({ kind: 'err', text: res.error || 'Could not add Chosen One.' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await handleGrant(inviteEmail, inviteNote);
  };

  const handleRevoke = async (email?: string, uid?: string) => {
    setBanner(null);
    const res = await onRevokeChosen({ email, uid });
    if (res.ok) {
      setBanner({ kind: 'ok', text: `Removed ${email || uid} from Chosen Ones.` });
    } else {
      setBanner({ kind: 'err', text: res.error || 'Failed to remove Chosen One.' });
    }
  };

  const TABS: Array<{
    id: AdminTab;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    { id: 'vercel', label: 'Analytics', shortLabel: 'Analytics', icon: LineChart, count: vercelQuick.activeVisitorsNow },
    { id: 'chosen', label: 'Chosen Ones', shortLabel: 'Chosen', icon: Crown, count: overview.invites.length },
    { id: 'listeners', label: 'Online Members', shortLabel: 'Online', icon: Radio, count: Math.max(onlineMembersFiltered.length, overview.analytics.activeUsersCount) },
    { id: 'feedback', label: 'Feedback', shortLabel: 'Feedback', icon: Star, count: overview.feedback.length },
  ];

  return (
    <div
      data-testid="admin-console-page"
      data-skin={uiSkin}
      data-mood={moodTheme}
      data-season={activeSeason ?? 'none'}
      className="relative h-dvh w-full flex flex-col bg-[var(--kova-bg)] text-[var(--kova-text)] overflow-hidden"
    >
      <KovaAmbientBackdrop season={activeSeason} theme={theme} skinId={uiSkin} />

      <div className="relative z-10 flex-1 flex min-h-0 overflow-hidden">
        {/* Left Matte Obsidian Navigation Rail */}
        <aside className="hidden lg:flex lg:flex-col lg:w-[248px] lg:shrink-0 border-r border-[var(--kova-line)] bg-[var(--kova-bg)] h-full select-none">
          <div className="h-14 px-4 border-b border-[var(--kova-line)] flex items-center justify-between gap-2 shrink-0">
            <Link href="/" className="flex items-center gap-2 min-w-0" aria-label="KOVA Home">
              <KovaLogo size={20} className="text-[var(--kova-text)] shrink-0" />
              <span
                data-testid="admin-brand-wordmark"
                className="relative inline-flex items-baseline gap-0.5 leading-none min-w-0"
              >
                <span className="font-editorial italic text-[24px] tracking-[-0.03em] text-[var(--kova-text)] font-medium">
                  Ko
                </span>
                <span className="font-editorial text-[22px] tracking-[0.06em] uppercase text-[var(--kova-text)] font-normal">
                  va
                </span>
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[var(--kova-signal)] ml-0.5 -translate-y-2.5 shrink-0" />
              </span>
            </Link>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              data-testid="admin-sidebar-theme-toggle"
              className="w-8 h-8 rounded-full flex items-center justify-center border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] text-[var(--kova-text)] hover:border-[var(--kova-signal)]/60 transition cursor-pointer shrink-0"
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-[var(--kova-signal)]" /> : <Moon className="w-3.5 h-3.5 text-[var(--kova-signal)]" />}
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6" aria-label="Creator Console Navigation">
            <div className="space-y-1">
              <div className="px-3 pb-1 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--kova-muted)]">
                Command Deck
              </div>
              {TABS.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`admin-tab-${item.id}`}
                    onClick={() => setTab(item.id)}
                    className={`relative w-full flex items-center justify-between px-3.5 py-2.5 rounded-full text-[13px] transition cursor-pointer ${
                      active
                        ? 'text-[var(--kova-text)] font-semibold'
                        : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface)]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="admin-nav-active"
                        transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                        className="absolute inset-0 rounded-full bg-[var(--kova-surface-alt)] border border-[var(--kova-glass-border)]"
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[var(--kova-signal)]' : ''}`} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {typeof item.count === 'number' && (
                      <span className="relative z-10 text-[10.5px] font-mono tabular-nums px-2 py-0.5 rounded-full bg-[var(--kova-bg)] border border-[var(--kova-line)] text-[var(--kova-muted)] shrink-0">
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="space-y-1">
              <div className="px-3 pb-1 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--kova-muted)]">
                Navigation
              </div>
              <Link
                href="/"
                className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-full text-[13px] text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface)] transition"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Main Player</span>
              </Link>
            </div>
          </nav>

          {/* Creator Identity Footer */}
          <div className="p-3 border-t border-[var(--kova-line)] shrink-0">
            <div className="px-3 py-2.5 rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[var(--kova-signal)]/16 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 text-[var(--kova-signal)]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-[var(--kova-text)] truncate">
                  {overview.admin.displayName || 'Creator'}
                </div>
                <div className="text-[11px] text-[var(--kova-muted)] truncate">
                  {overview.admin.email}
                </div>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Content Stage */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Header */}
          <header className="h-14 px-4 sm:px-6 border-b border-[var(--kova-line)] bg-[var(--kova-bg)] flex items-center justify-between gap-6 shrink-0 z-20">
            <div className="flex items-center gap-3 min-w-0">
              <Link href="/" className="lg:hidden flex items-center gap-2 whitespace-nowrap shrink-0" aria-label="KOVA Home">
                <KovaLogo size={18} className="text-[var(--kova-text)] shrink-0" />
                <span className="relative inline-flex items-baseline gap-0.5 leading-none">
                  <span className="font-editorial italic text-[22px] tracking-[-0.03em] text-[var(--kova-text)] font-medium">Ko</span>
                  <span className="font-editorial text-[20px] tracking-[0.06em] uppercase text-[var(--kova-text)] font-normal">va</span>
                  <span aria-hidden="true" className="w-1 h-1 rounded-full bg-[var(--kova-signal)] ml-0.5 -translate-y-2 shrink-0" />
                </span>
              </Link>
              <div className="hidden sm:flex items-center gap-2 text-xs text-[var(--kova-muted)] whitespace-nowrap">
                <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[var(--kova-signal-text)]">Creator Operations</span>
                <span aria-hidden="true">/</span>
                <span className="text-[var(--kova-text)] font-medium">{TABS.find((t) => t.id === tab)?.label}</span>
              </div>
            </div>

            <nav className="hidden xl:flex items-center gap-6 text-xs font-medium text-[var(--kova-muted)]">
              <Link href="/" className="hover:text-[var(--kova-text)] transition whitespace-nowrap shrink-0">
                Player
              </Link>
              <span className="text-[var(--kova-text)] whitespace-nowrap shrink-0">
                {moodDef.name}
              </span>
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label="Toggle theme"
                className="lg:hidden w-9 h-9 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] flex items-center justify-center text-[var(--kova-text)] cursor-pointer shrink-0"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4 text-[var(--kova-signal)]" /> : <Moon className="w-4 h-4 text-[var(--kova-signal)]" />}
              </button>

              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                className="h-9 px-4 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105 active:scale-95 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Sync Now
              </button>
            </div>
          </header>

          <main className="flex-1 overflow-y-auto">
            <div className="max-w-6xl mx-auto px-4 sm:px-8 pt-6 pb-28 lg:py-8 space-y-6">
              {/* Editorial Header Line */}
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[var(--kova-line)] pb-5">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.16em] text-[var(--kova-muted)]">
                    <span className="text-[var(--kova-signal-text)]">Creator Console</span>
                    <span aria-hidden="true">·</span>
                    <span>{seasonLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      Updated {formatRelativeLastSeen(overview.generatedAt)}
                    </span>
                  </div>
                  <h1 className="font-editorial text-[36px] sm:text-[44px] font-normal tracking-[-0.025em] text-[var(--kova-text)] leading-none">
                    {TABS.find((t) => t.id === tab)?.label}
                  </h1>
                </div>
              </div>

              {/* Matte Obsidian Telemetry KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { label: 'LIVE VISITORS', value: vercelQuick.activeVisitorsNow, sub: 'Active right now' },
                  { label: 'CHOSEN ONES', value: overview.invites.length, sub: 'Invited circle' },
                  { label: 'ONLINE SESSIONS', value: Math.max(onlineMembersFiltered.length, overview.analytics.activeUsersCount), sub: `${overview.analytics.liveListening.length} listening` },
                  { label: 'FEEDBACK AVG', value: `${avgRating}★`, sub: `${overview.feedback.length} entries` },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="rounded-[22px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-4 sm:p-5 space-y-1.5"
                  >
                    <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--kova-muted)]">
                      {kpi.label}
                    </div>
                    <div className="font-editorial text-3xl sm:text-[34px] leading-none text-[var(--kova-text)] tabular-nums">
                      {kpi.value}
                    </div>
                    <div className="text-[11px] text-[var(--kova-muted)]">{kpi.sub}</div>
                  </div>
                ))}
              </div>

              {banner && (
                <div
                  role="status"
                  className={`px-4 py-3 rounded-2xl border text-xs font-medium ${
                    banner.kind === 'ok'
                      ? 'border-[var(--kova-signal)]/40 bg-[var(--kova-signal)]/12 text-[var(--kova-signal-text)]'
                      : 'border-[#e06c65]/40 bg-[#e06c65]/12 text-[#f09b95]'
                  }`}
                >
                  {banner.text}
                </div>
              )}

              {/* TAB 1: UNIFIED ANALYTICS (VISITOR OVERVIEW, CLOUDFLARE & VERCEL) */}
              {tab === 'vercel' && (
                <div className="space-y-4">
                  <div className="inline-flex flex-wrap items-center p-1 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface)]">
                    {(
                      [
                        { id: 'overview', label: 'Visitors & Infographics' },
                        { id: 'cloudflare', label: 'Cloudflare Analytics' },
                        { id: 'vercel', label: 'Vercel Analytics' },
                      ] as const
                    ).map((opt) => {
                      const active = analyticsProvider === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`analytics-provider-${opt.id}`}
                          onClick={() => setAnalyticsProvider(opt.id)}
                          aria-pressed={active}
                          className={`h-8 px-4 rounded-full text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                              : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {analyticsProvider === 'overview' ? (
                    <AdminVisitorInfographics
                      cloudflareDaily={cloudflareData?.daily || overview.cloudflareAnalytics?.daily || []}
                      cloudflareZoneDays={cloudflareData?.zoneDays || []}
                      firestoreEvents={analyticsEvents}
                      activityLogs={overview.activityLogs || []}
                      hostedSince={cloudflareData?.hostedSince || overview.cloudflareAnalytics?.hostedSince || null}
                      onRefresh={onRefresh}
                      refreshing={refreshing}
                    />
                  ) : analyticsProvider === 'cloudflare' ? (
                    <CloudflareAnalyticsPanel
                      data={cloudflareData || overview.cloudflareAnalytics || null}
                      fallbackEvents={analyticsEvents}
                      onRefresh={onRefresh}
                      refreshing={refreshing}
                    />
                  ) : (
                    <VercelAnalyticsPanel
                      events={analyticsEvents}
                      vercelMeta={vercelMeta}
                      onRefresh={onRefresh}
                      refreshing={refreshing}
                      syncError={syncError}
                    />
                  )}
                </div>
              )}

              {/* TAB 2: CHOSEN ONES (CREATOR FRIENDS SHARED SPACE IN SETTINGS) */}
              {tab === 'chosen' && (
                <div className="grid lg:grid-cols-12 gap-5 items-start">
                  <div className="lg:col-span-7 space-y-5">
                    <form
                      onSubmit={(e) => void handleInviteSubmit(e)}
                      className="rounded-[24px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-6 space-y-4"
                    >
                      <div className="space-y-1">
                        <h2 className="text-sm font-semibold text-[var(--kova-text)] flex items-center gap-2">
                          <UserPlus className="w-4 h-4 text-[var(--kova-signal)]" />
                          Add Friend to Chosen Ones
                        </h2>
                        <p className="text-xs text-[var(--kova-muted)]">
                          Chosen Ones unlock the exclusive private Shared Space inside Settings to see what the Creator and other Chosen Ones are doing and listening to live.
                        </p>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-3">
                        <label className="block space-y-1">
                          <span className="text-[11px] font-medium text-[var(--kova-muted)]">
                            Friend&apos;s Google Email
                          </span>
                          <input
                            type="email"
                            required
                            value={inviteEmail}
                            onChange={(e) => setInviteEmail(e.target.value)}
                            placeholder="friend@gmail.com"
                            className="w-full h-10 px-4 rounded-full bg-[var(--kova-bg)]/60 border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)] outline-none text-xs text-[var(--kova-text)]"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-[11px] font-medium text-[var(--kova-muted)]">
                            Label / Note (optional)
                          </span>
                          <input
                            type="text"
                            value={inviteNote}
                            onChange={(e) => setInviteNote(e.target.value)}
                            maxLength={120}
                            placeholder="e.g. Close friend"
                            className="w-full h-10 px-4 rounded-full bg-[var(--kova-bg)]/60 border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)] outline-none text-xs text-[var(--kova-text)]"
                          />
                        </label>
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className="h-10 px-5 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-2 hover:brightness-105 disabled:opacity-50 transition cursor-pointer whitespace-nowrap"
                      >
                        <Crown className="w-3.5 h-3.5" />
                        {submitting ? 'Adding...' : 'Add to Chosen Ones'}
                      </button>
                    </form>

                    {/* Chosen Ones Roster */}
                    <section className="rounded-[24px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] overflow-hidden">
                      <div className="px-6 py-4 border-b border-[var(--kova-glass-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--kova-text)]">
                          <span>Chosen Ones Circle</span>
                          <span className="text-xs font-mono tabular-nums text-[var(--kova-muted)]">
                            {filteredInvites.length}
                          </span>
                        </div>
                        <div className="relative w-full sm:w-56">
                          <Search className="w-3.5 h-3.5 text-[var(--kova-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="search"
                            value={chosenSearch}
                            onChange={(e) => setChosenSearch(e.target.value)}
                            placeholder="Filter Chosen Ones..."
                            aria-label="Filter Chosen Ones"
                            className="w-full h-8.5 pl-9 pr-3.5 rounded-full bg-[var(--kova-bg)]/60 border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)] outline-none text-xs text-[var(--kova-text)]"
                          />
                        </div>
                      </div>

                      {filteredInvites.length === 0 ? (
                        <p className="text-xs text-[var(--kova-muted)] py-10 text-center">
                          {overview.invites.length === 0
                            ? 'No friends added to Chosen Ones yet.'
                            : 'No Chosen Ones match that filter.'}
                        </p>
                      ) : (
                        <div className="divide-y divide-[var(--kova-glass-border)]">
                          {filteredInvites.map((inv) => {
                            const matchedUser = userByEmail.get(inv.email.toLowerCase());
                            const profile = matchedUser ? chosenByUid.get(matchedUser.uid) : undefined;
                            const status = profile ? deriveChosenMemberStatus(profile) : null;
                            const statusSummary = status?.activeTrack
                              ? `Listening to ${status.activeTrack.title} · ${status.activeTrack.artist}`
                              : status?.isOnline
                                ? status.activityLabel
                                : status
                                  ? status.lastSeenLabel
                                  : 'Added · Waiting for sign-in';

                            return (
                              <div
                                key={inv.id}
                                className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--kova-glass)] transition"
                              >
                                <div className="min-w-0 space-y-0.5">
                                  <div className="text-xs sm:text-sm font-semibold text-[var(--kova-text)] truncate">
                                    {matchedUser?.displayName ? `${matchedUser.displayName} (${inv.email})` : inv.email}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--kova-muted)]">
                                    <span
                                      className={
                                        status?.state === 'listening'
                                          ? 'text-[var(--kova-signal-text)] font-medium'
                                          : status?.isOnline
                                            ? 'text-[var(--kova-text)] font-medium'
                                            : ''
                                      }
                                    >
                                      {statusSummary}
                                    </span>
                                    {inv.note && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span>{inv.note}</span>
                                      </>
                                    )}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => void handleRevoke(inv.email, matchedUser?.uid)}
                                  className="h-8 px-3.5 rounded-full border border-[#e06c65]/35 bg-[#e06c65]/10 hover:bg-[#e06c65] hover:text-white text-[#f09b95] text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 self-start sm:self-center whitespace-nowrap"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Remove
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  </div>

                  {/* Quick-Add Registered KOVA Members to Chosen Ones */}
                  <section className="lg:col-span-5 rounded-[24px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] overflow-hidden">
                    <div className="px-5 py-4 border-b border-[var(--kova-glass-border)] space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-sm font-semibold text-[var(--kova-text)] flex items-center gap-2">
                          <Users className="w-4 h-4 text-[var(--kova-signal)]" />
                          Quick-Add Registered Users
                        </h2>
                        <span className="text-xs font-mono tabular-nums text-[var(--kova-muted)]">
                          {overview.users.length} total
                        </span>
                      </div>
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-[var(--kova-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="search"
                          value={userPickerSearch}
                          onChange={(e) => setUserPickerSearch(e.target.value)}
                          placeholder="Search registered users by name or email..."
                          className="w-full h-9 pl-9 pr-3.5 rounded-full bg-[var(--kova-bg)]/60 border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)] outline-none text-xs text-[var(--kova-text)]"
                        />
                      </div>
                    </div>

                    {candidateUsers.length === 0 ? (
                      <p className="text-xs text-[var(--kova-muted)] py-10 text-center px-5">
                        No remaining registered accounts match your search.
                      </p>
                    ) : (
                      <div className="divide-y divide-[var(--kova-glass-border)] max-h-[440px] overflow-y-auto">
                        {candidateUsers.map((u) => (
                          <div
                            key={u.uid}
                            className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[var(--kova-glass)] transition"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[var(--kova-text)] truncate">
                                {u.displayName}
                              </div>
                              <div className="text-[11px] text-[var(--kova-muted)] truncate">{u.email}</div>
                            </div>
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => void handleGrant(u.email, 'Added from Creator Console')}
                              className="h-8 px-3.5 rounded-full border border-[var(--kova-signal)]/40 bg-[var(--kova-signal)]/10 hover:bg-[var(--kova-signal)] hover:text-[var(--kova-on-signal)] text-[var(--kova-signal-text)] text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer shrink-0 whitespace-nowrap"
                            >
                              <UserPlus className="w-3 h-3" />
                              Add
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* TAB 4: ONLINE MEMBERS & LIVE LISTENING */}
              {tab === 'listeners' && (
                <div className="space-y-5">
                  <section className="rounded-[24px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] overflow-hidden">
                    <div className="px-6 py-4 border-b border-[var(--kova-glass-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h2 className="text-sm font-semibold text-[var(--kova-text)]">
                          Find Online Members Live
                        </h2>
                        <p className="text-xs text-[var(--kova-muted)]">
                          Creator view — inspect and search every active session in KOVA, including signed-in members, Chosen Ones, and not-logged-in guests.
                        </p>
                      </div>
                      <div className="relative w-full sm:w-64">
                        <Search className="w-3.5 h-3.5 text-[var(--kova-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="search"
                          value={listenerSearch}
                          onChange={(e) => setListenerSearch(e.target.value)}
                          placeholder="Find member, guest, song, or section..."
                          aria-label="Find online members"
                          className="w-full h-9 pl-9 pr-3.5 rounded-full bg-[var(--kova-bg)]/60 border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)] outline-none text-xs text-[var(--kova-text)]"
                        />
                      </div>
                    </div>

                    {onlineMembersFiltered.length === 0 && filteredListeners.length === 0 ? (
                      <p className="text-xs text-[var(--kova-muted)] py-12 text-center">
                        {listenerSearch.trim()
                          ? `No online members match "${listenerSearch.trim()}".`
                          : 'No active sessions detected right now.'}
                      </p>
                    ) : onlineMembersFiltered.length > 0 ? (
                      <div className="divide-y divide-[var(--kova-glass-border)]">
                        {onlineMembersFiltered.map((m) => (
                          <div
                            key={m.sessionId}
                            className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-[var(--kova-glass)] transition"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <CoverWithFallback
                                src={m.trackCoverUrl}
                                alt={m.trackTitle || m.displayName}
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs sm:text-sm font-semibold text-[var(--kova-text)] truncate">
                                    {m.displayName}
                                  </span>
                                  <span
                                    className={`text-[10px] font-medium ${
                                      m.roleBadge === 'Guest'
                                        ? 'text-[var(--kova-muted)]'
                                        : 'text-[var(--kova-signal-text)]'
                                    }`}
                                  >
                                    {m.roleBadge === 'Guest' ? 'Guest (Not Logged In)' : m.roleBadge}
                                  </span>
                                </div>
                                <div className="text-xs text-[var(--kova-muted)] truncate">
                                  {m.status === 'listening' && m.trackTitle
                                    ? `Listening to ${m.trackTitle}${m.trackArtist ? ` · ${m.trackArtist}` : ''}`
                                    : m.currentSection
                                      ? `Browsing ${m.currentSection}`
                                      : 'Active in studio'}
                                </div>
                              </div>
                            </div>
                            <span className="text-[11px] font-mono tabular-nums text-[var(--kova-signal-text)] shrink-0">
                              {formatRelativeLastSeen(m.lastSeenAt)}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="divide-y divide-[var(--kova-glass-border)]">
                        {filteredListeners.map((p) => (
                          <div
                            key={p.sessionId}
                            className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-[var(--kova-glass)] transition"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <CoverWithFallback
                                src={p.trackCoverUrl}
                                alt={p.trackTitle || p.displayName}
                              />
                              <div className="min-w-0">
                                <div className="text-xs sm:text-sm font-semibold text-[var(--kova-text)] truncate">
                                  {p.displayName}
                                </div>
                                <div className="text-xs text-[var(--kova-muted)] truncate">
                                  {p.trackTitle || 'Listening'}
                                  {p.trackArtist ? ` · ${p.trackArtist}` : ''}
                                </div>
                              </div>
                            </div>
                            <span className="text-[11px] font-mono tabular-nums text-[var(--kova-muted)] shrink-0">
                              {formatRelativeLastSeen(p.lastSeenAt)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* TAB 4: LISTENER FEEDBACK */}
              {tab === 'feedback' && (
                <section className="rounded-[24px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] overflow-hidden">
                  <div className="px-6 py-4 border-b border-[var(--kova-glass-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <h2 className="text-sm font-semibold text-[var(--kova-text)]">
                        Listener Feedback Stream
                      </h2>
                      <span className="text-xs font-mono tabular-nums text-[var(--kova-signal-text)] font-semibold">
                        ★ {avgRating} avg
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          { id: 'all', label: 'All' },
                          { id: '5', label: '5★' },
                          { id: '4', label: '4★' },
                          { id: 'low', label: '≤ 3★' },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setRatingFilter(f.id)}
                          className={`h-8 px-3.5 rounded-full text-xs font-semibold transition cursor-pointer border ${
                            ratingFilter === f.id
                              ? 'bg-[var(--kova-signal)] border-transparent text-[var(--kova-on-signal)]'
                              : 'bg-[var(--kova-bg)]/50 border-[var(--kova-glass-border)] text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredFeedback.length === 0 ? (
                    <p className="text-xs text-[var(--kova-muted)] py-12 text-center">
                      No feedback entries match this filter.
                    </p>
                  ) : (
                    <div className="divide-y divide-[var(--kova-glass-border)]">
                      {filteredFeedback.map((fb) => (
                        <div key={fb.id} className="px-6 py-4 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-semibold text-[var(--kova-text)] truncate">
                                {fb.senderAlias}
                              </span>
                              <span aria-hidden="true" className="text-[var(--kova-muted)]">·</span>
                              <span className="text-[var(--kova-muted)]">{fb.category}</span>
                            </div>
                            <span className="font-mono font-semibold text-[var(--kova-signal)] shrink-0">
                              {'★'.repeat(Math.max(1, Math.min(5, Math.round(fb.rating))))}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-[var(--kova-text)]/90 leading-relaxed">
                            {fb.message}
                          </p>
                          <div className="text-[11px] font-mono text-[var(--kova-muted)]">
                            {formatRelativeLastSeen(fb.createdAt)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>
          </main>
        </div>
      </div>

      {/* Mobile / Tablet Fixed Bottom Capsule Tab Dock (matching MobileBottomBar) */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 pointer-events-none">
        <div className="bg-gradient-to-t from-[var(--kova-bg)] via-[var(--kova-bg)]/96 to-transparent pt-3">
          <nav
            data-testid="admin-mobile-bottom-nav"
            aria-label="Admin Mobile Navigation"
            className="pointer-events-auto border-t border-[var(--kova-line)] bg-[var(--kova-bg)]/98 px-2.5 pt-2 pb-[max(0.6rem,env(safe-area-inset-bottom))]"
          >
            <div className="relative flex items-center justify-between max-w-[440px] mx-auto gap-1">
              {TABS.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`admin-mobile-tab-${item.id}`}
                    aria-label={item.label}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setTab(item.id)}
                    className={`relative flex-1 min-w-0 h-[50px] px-1.5 rounded-2xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--kova-surface-alt)] text-[var(--kova-text)] border border-[var(--kova-glass-border)]'
                        : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)] border border-transparent'
                    }`}
                  >
                    {active && <WinterSnowCap season={activeSeason} variant="button" />}
                    <span className="relative flex items-center justify-center">
                      <Icon className={`w-[18px] h-[18px] ${active ? 'text-[var(--kova-signal)]' : ''}`} />
                      {typeof item.count === 'number' && item.count > 0 && (
                        <span className="absolute -top-1.5 -right-3 min-w-[15px] h-[15px] px-1 rounded-full bg-[var(--kova-signal)]/20 text-[var(--kova-signal-text)] font-mono text-[9px] font-semibold leading-none flex items-center justify-center tabular-nums">
                          {item.count > 99 ? '99+' : item.count}
                        </span>
                      )}
                    </span>
                    <span className={`text-[10px] leading-none truncate max-w-full ${active ? 'font-semibold text-[var(--kova-text)]' : 'font-medium'}`}>
                      {item.shortLabel}
                    </span>
                  </button>
                );
              })}
              <Link
                href="/"
                data-testid="admin-mobile-tab-player"
                aria-label="Back to Player"
                className="relative flex-1 min-w-0 h-[50px] px-1.5 rounded-2xl flex flex-col items-center justify-center gap-0.5 transition-colors text-[var(--kova-muted)] hover:text-[var(--kova-text)] border border-transparent"
              >
                <ArrowLeft className="w-[18px] h-[18px]" />
                <span className="text-[10px] leading-none font-medium truncate max-w-full">
                  Player
                </span>
              </Link>
            </div>
          </nav>
        </div>
      </div>
    </div>
  );
}
