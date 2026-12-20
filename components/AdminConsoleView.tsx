'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Crown,
  Disc3,
  LineChart,
  Moon,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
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
import { SEASONS, getMoodTheme, getSeasonDisplayName } from '@/lib/atmosphere';
import type { InterfaceSkinId, MoodThemeId, SeasonId, SeasonMode, ThemeMode } from '@/lib/types';
import { KovaLogo } from './KovaLogo';
import { KovaAmbientBackdrop } from './SeasonalAtmosphere';
import { ScrollReveal } from './ScrollReveal';
import { VercelAnalyticsPanel } from './VercelAnalyticsPanel';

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

type AdminTab = 'vercel' | 'overview' | 'chosen' | 'listeners' | 'feedback';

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

  const onlineChosenCount = useMemo(
    () => chosenCircle.filter((m) => deriveChosenMemberStatus(m).isOnline).length,
    [chosenCircle],
  );

  const maxDailyPlays = Math.max(
    1,
    ...overview.analytics.dailyTrends.map((d) => Math.max(d.plays, d.visitors)),
  );

  const maxPeakHour = Math.max(1, ...overview.analytics.peakHours.map((h) => h.count));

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
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    { id: 'vercel', label: 'Vercel Analytics', icon: LineChart, count: vercelQuick.activeVisitorsNow },
    { id: 'overview', label: 'Studio Overview', icon: BarChart3 },
    { id: 'chosen', label: 'Chosen Ones', icon: Crown, count: overview.invites.length },
    { id: 'listeners', label: 'Online Members', icon: Radio, count: Math.max(onlineMembersFiltered.length, overview.analytics.activeUsersCount) },
    { id: 'feedback', label: 'Feedback', icon: Star, count: overview.feedback.length },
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
        {/* Left Glass Navigation Rail */}
        <aside className="hidden lg:flex lg:flex-col lg:w-[244px] lg:shrink-0 border-r border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl h-full select-none">
          <div className="h-14 px-4 border-b border-[var(--kova-glass-border)] flex items-center justify-between gap-2 shrink-0">
            <Link href="/" className="flex items-center gap-2.5 min-w-0">
              <KovaLogo size={24} className="text-[var(--kova-text)] shrink-0" />
              <div className="leading-none min-w-0">
                <span
                  data-testid="admin-brand-wordmark"
                  className="block font-calligraphy text-[28px] leading-[0.9] tracking-wide text-[var(--kova-text)] pt-0.5"
                >
                  Kova
                </span>
                <span className="block text-[10px] font-medium text-[var(--kova-muted)] mt-0.5 whitespace-nowrap">
                  Creator Console
                </span>
              </div>
            </Link>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              data-testid="admin-sidebar-theme-toggle"
              className="w-8 h-8 rounded-xl flex items-center justify-center border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-[var(--kova-text)] hover:bg-[var(--kova-glass-strong)] hover:border-[var(--kova-signal)]/60 transition cursor-pointer shrink-0"
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6" aria-label="Creator Console Navigation">
            <div className="space-y-0.5">
              {TABS.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`admin-tab-${item.id}`}
                    onClick={() => setTab(item.id)}
                    className={`relative w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-[13px] transition cursor-pointer ${
                      active
                        ? 'text-[var(--kova-text)] font-semibold'
                        : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-glass)]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="admin-nav-active"
                        transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                        className="absolute inset-0 rounded-xl bg-[var(--kova-glass-strong)] border border-[var(--kova-glass-border)] shadow-xs"
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[var(--kova-signal)]' : ''}`} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {typeof item.count === 'number' && (
                      <span className="relative z-10 text-[11px] font-mono tabular-nums text-[var(--kova-muted)] shrink-0">
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="space-y-1">
              <div className="px-3 pb-0.5 text-[11px] font-medium text-[var(--kova-muted)]">
                Navigation
              </div>
              <Link
                href="/"
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-glass)] transition"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Main Player</span>
              </Link>
            </div>

            <div className="space-y-2 px-1">
              <label
                htmlFor="admin-season-select"
                className="px-2 text-[11px] font-medium text-[var(--kova-muted)] flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                Seasonal Theme
              </label>
              <select
                id="admin-season-select"
                value={seasonMode}
                onChange={(e) => onChangeSeasonMode(e.target.value as SeasonMode)}
                className="w-full h-9 px-3 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-xs font-medium text-[var(--kova-text)] outline-none focus:border-[var(--kova-signal)] cursor-pointer"
              >
                <option value="auto">Auto ({seasonLabel})</option>
                {SEASONS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
                <option value="none">Minimal Studio</option>
              </select>
            </div>
          </nav>

          {/* Creator Identity Footer */}
          <div className="p-3 border-t border-[var(--kova-glass-border)] shrink-0">
            <div className="px-3 py-2.5 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[var(--kova-signal)]/15 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 text-[var(--kova-signal)]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-[var(--kova-text)] truncate">
                  {overview.admin.displayName || 'xeno'}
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
          <header className="h-14 px-4 sm:px-6 border-b border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl flex items-center justify-between gap-8 shrink-0 z-20">
            <div className="flex items-center gap-3 min-w-0">
              <Link href="/" className="lg:hidden flex items-center gap-2 whitespace-nowrap shrink-0">
                <KovaLogo size={20} className="text-[var(--kova-text)] shrink-0" />
                <span className="font-calligraphy text-[26px] leading-none pt-0.5 text-[var(--kova-text)]">
                  Kova
                </span>
              </Link>
              <div className="hidden sm:flex items-center gap-2 text-xs text-[var(--kova-muted)] whitespace-nowrap">
                <span className="font-semibold text-[var(--kova-text)]">Studio Operations</span>
                <span aria-hidden="true">/</span>
                <span>{TABS.find((t) => t.id === tab)?.label}</span>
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
                className="lg:hidden w-9 h-9 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] flex items-center justify-center text-[var(--kova-text)] cursor-pointer shrink-0"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                className="h-9 px-4 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-[0_6px_18px_var(--kova-glow-a)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105 active:scale-95 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Sync Now
              </button>
            </div>
          </header>

          {/* Mobile Section Navigation */}
          <div className="lg:hidden px-4 py-2 border-b border-[var(--kova-glass-border)] bg-[var(--kova-glass)] backdrop-blur-xl flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
            {TABS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`h-8.5 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer ${
                    active
                      ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                      : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          <main className="flex-1 overflow-y-auto">
            <div className="max-w-6xl mx-auto px-4 sm:px-8 py-7 space-y-6">
              {/* Studio Header Line */}
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[var(--kova-glass-border)] pb-5">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--kova-muted)]">
                    <span className="font-medium text-[var(--kova-signal-text)]">Creator Operations</span>
                    <span aria-hidden="true">·</span>
                    <span>{seasonLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      Updated {formatRelativeLastSeen(overview.generatedAt)}
                    </span>
                  </div>
                  <h1 className="font-shoulders text-3xl sm:text-4xl tracking-tight text-[var(--kova-text)] leading-none">
                    {TABS.find((t) => t.id === tab)?.label}
                  </h1>
                </div>
              </div>

              {banner && (
                <div
                  role="status"
                  className={`px-4 py-3 rounded-2xl border text-xs font-medium ${
                    banner.kind === 'ok'
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {banner.text}
                </div>
              )}

              {/* TAB 1: FULL LIVE REAL-TIME VERCEL ANALYTICS */}
              {tab === 'vercel' && (
                <VercelAnalyticsPanel
                  events={analyticsEvents}
                  vercelMeta={vercelMeta}
                  onRefresh={onRefresh}
                  refreshing={refreshing}
                  syncError={syncError}
                />
              )}

              {/* TAB 2: STUDIO OVERVIEW */}
              {tab === 'overview' && (
                <div className="space-y-6">
                  <ScrollReveal immediate y={14}>
                    <section className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--kova-glass-border)]">
                      {[
                        {
                          label: 'Active Listeners',
                          value: overview.analytics.activeUsersCount,
                          sub: `${overview.analytics.liveListenersCount} playing audio now`,
                          icon: Activity,
                        },
                        {
                          label: '24h Pageviews',
                          value: vercelQuick.totalPageviews,
                          sub: `${vercelQuick.uniqueVisitors} unique visitors`,
                          icon: LineChart,
                        },
                        {
                          label: '7-Day Full Streams',
                          value: overview.analytics.totalPlays7d,
                          sub: `${overview.analytics.topSongs.length} distinct top tracks`,
                          icon: Disc3,
                        },
                        {
                          label: 'Chosen Ones',
                          value: overview.invites.length,
                          sub: `${onlineChosenCount} online in circle`,
                          icon: Crown,
                        },
                      ].map((stat) => {
                        const Icon = stat.icon;
                        return (
                          <div key={stat.label} className="p-5 sm:p-6 space-y-1.5">
                            <div className="flex items-center justify-between text-xs font-medium text-[var(--kova-muted)]">
                              <span>{stat.label}</span>
                              <Icon className="w-4 h-4 text-[var(--kova-signal)] shrink-0" />
                            </div>
                            <div className="font-shoulders text-4xl font-semibold tabular-nums text-[var(--kova-text)]">
                              {stat.value}
                            </div>
                            <div className="text-xs text-[var(--kova-muted)]">{stat.sub}</div>
                          </div>
                        );
                      })}
                    </section>
                  </ScrollReveal>

                  {/* 7-Day Stream Velocity + Peak Listening Hours */}
                  <ScrollReveal y={16} delay={0.04} className="grid lg:grid-cols-3 gap-5 items-stretch">
                    <section className="lg:col-span-2 rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl p-6 flex flex-col justify-between gap-5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h2 className="text-sm font-semibold text-[var(--kova-text)]">
                            7-Day Listening Activity
                          </h2>
                          <p className="text-xs text-[var(--kova-muted)]">
                            Daily full streams compared with unique listener sessions
                          </p>
                        </div>
                        <div className="flex items-center gap-4 text-[11px] text-[var(--kova-muted)] shrink-0">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-xs bg-[var(--kova-signal)]" />
                            Streams
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-xs bg-[var(--kova-text)]/25" />
                            Visitors
                          </span>
                        </div>
                      </div>

                      <div className="h-48 flex items-end justify-between gap-3 pt-4">
                        {overview.analytics.dailyTrends.map((day) => {
                          const playPct = Math.max(6, Math.round((day.plays / maxDailyPlays) * 100));
                          const visPct = Math.max(6, Math.round((day.visitors / maxDailyPlays) * 100));
                          return (
                            <div
                              key={day.dayKey}
                              className="flex-1 flex flex-col items-center gap-2 h-full justify-end"
                            >
                              <div className="text-[11px] font-mono tabular-nums text-[var(--kova-muted)]">
                                {day.plays}
                              </div>
                              <div className="w-full max-w-[46px] h-32 rounded-xl bg-[var(--kova-surface-alt)]/80 flex items-end justify-center gap-1 p-1.5">
                                <div
                                  title={`${day.plays} streams`}
                                  className="flex-1 rounded-md bg-[var(--kova-signal)] transition-all"
                                  style={{ height: `${playPct}%` }}
                                />
                                <div
                                  title={`${day.visitors} unique sessions`}
                                  className="w-2 rounded-md bg-[var(--kova-text)]/25 transition-all"
                                  style={{ height: `${visPct}%` }}
                                />
                              </div>
                              <div className="text-[11px] text-[var(--kova-muted)] whitespace-nowrap">
                                {day.label}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>

                    <section className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl p-6 flex flex-col justify-between gap-5">
                      <div>
                        <h2 className="text-sm font-semibold text-[var(--kova-text)]">Top Genres</h2>
                        <p className="text-xs text-[var(--kova-muted)]">Share across verified 7-day play logs</p>
                      </div>

                      {overview.analytics.topGenres.length === 0 ? (
                        <p className="text-xs text-[var(--kova-muted)] py-8 text-center">
                          Genre distribution appears once streams are logged.
                        </p>
                      ) : (
                        <div className="space-y-3.5">
                          {overview.analytics.topGenres.map((g) => (
                            <div key={g.genre} className="space-y-1.5">
                              <div className="flex items-center justify-between text-xs gap-2">
                                <span className="font-medium text-[var(--kova-text)] truncate">{g.genre}</span>
                                <span className="font-mono tabular-nums text-[var(--kova-muted)] shrink-0">
                                  {g.sharePct}% ({g.count})
                                </span>
                              </div>
                              <div className="h-1.5 rounded-full bg-[var(--kova-surface-alt)] overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-[var(--kova-signal)] transition-all"
                                  style={{ width: `${Math.max(8, g.sharePct)}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="pt-4 border-t border-[var(--kova-glass-border)] space-y-2">
                        <div className="flex items-center justify-between text-[11px] text-[var(--kova-muted)]">
                          <span>24h Activity Profile (UTC)</span>
                          <span className="font-mono tabular-nums">00–23h</span>
                        </div>
                        <div className="h-12 flex items-end gap-[3px]">
                          {overview.analytics.peakHours.map((slot) => {
                            const hPct = slot.count > 0 ? Math.max(16, Math.round((slot.count / maxPeakHour) * 100)) : 8;
                            return (
                              <div
                                key={slot.hour}
                                title={`${slot.label} UTC: ${slot.count} events`}
                                className={`flex-1 rounded-xs transition-all ${
                                  slot.count > 0 ? 'bg-[var(--kova-signal)]/80' : 'bg-[var(--kova-glass-border)]'
                                }`}
                                style={{ height: `${hPct}%` }}
                              />
                            );
                          })}
                        </div>
                      </div>
                    </section>
                  </ScrollReveal>

                  {/* Top Played Songs */}
                  <ScrollReveal y={18} delay={0.06}>
                    <section className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl overflow-hidden">
                      <div className="px-6 py-4 border-b border-[var(--kova-glass-border)] flex items-center justify-between">
                        <h2 className="text-sm font-semibold text-[var(--kova-text)]">Top Played Songs</h2>
                        <span className="text-xs font-mono tabular-nums text-[var(--kova-muted)]">
                          {overview.analytics.topSongs.length} ranked
                        </span>
                      </div>

                      {overview.analytics.topSongs.length === 0 ? (
                        <p className="text-xs text-[var(--kova-muted)] py-10 text-center">
                          No play events recorded yet.
                        </p>
                      ) : (
                        <div className="divide-y divide-[var(--kova-glass-border)]">
                          {overview.analytics.topSongs.map((song, i) => (
                            <div
                              key={`${song.title}-${song.artist}`}
                              className="px-6 py-3 flex items-center justify-between gap-4 hover:bg-[var(--kova-glass)] transition"
                            >
                              <div className="flex items-center gap-3.5 min-w-0">
                                <span className="w-6 text-xs font-mono tabular-nums text-[var(--kova-muted)] shrink-0">
                                  {String(i + 1).padStart(2, '0')}
                                </span>
                                <div className="min-w-0">
                                  <div className="text-xs sm:text-sm font-semibold text-[var(--kova-text)] truncate">
                                    {song.title}
                                  </div>
                                  <div className="text-xs text-[var(--kova-muted)] truncate">{song.artist}</div>
                                </div>
                              </div>
                              <span className="text-xs font-mono font-semibold tabular-nums text-[var(--kova-signal-text)] shrink-0">
                                {song.plays} {song.plays === 1 ? 'stream' : 'streams'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  </ScrollReveal>
                </div>
              )}

              {/* TAB 3: CHOSEN ONES (CREATOR FRIENDS SHARED SPACE IN SETTINGS) */}
              {tab === 'chosen' && (
                <div className="grid lg:grid-cols-12 gap-5 items-start">
                  <div className="lg:col-span-7 space-y-5">
                    <form
                      onSubmit={(e) => void handleInviteSubmit(e)}
                      className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl p-6 space-y-4"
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
                            className="w-full h-10 px-3.5 rounded-xl bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)] outline-none text-xs text-[var(--kova-text)]"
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
                            className="w-full h-10 px-3.5 rounded-xl bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)] outline-none text-xs text-[var(--kova-text)]"
                          />
                        </label>
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className="h-10 px-5 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-[0_6px_18px_var(--kova-glow-a)] text-xs font-semibold inline-flex items-center gap-2 hover:brightness-105 disabled:opacity-50 transition cursor-pointer whitespace-nowrap"
                      >
                        <Crown className="w-3.5 h-3.5" />
                        {submitting ? 'Adding...' : 'Add to Chosen Ones'}
                      </button>
                    </form>

                    {/* Chosen Ones Roster */}
                    <section className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl overflow-hidden">
                      <div className="px-6 py-4 border-b border-[var(--kova-glass-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--kova-text)]">
                          <span>Chosen Ones Circle</span>
                          <span className="text-xs font-mono tabular-nums text-[var(--kova-muted)]">
                            {filteredInvites.length}
                          </span>
                        </div>
                        <div className="relative w-full sm:w-56">
                          <Search className="w-3.5 h-3.5 text-[var(--kova-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="search"
                            value={chosenSearch}
                            onChange={(e) => setChosenSearch(e.target.value)}
                            placeholder="Filter Chosen Ones..."
                            aria-label="Filter Chosen Ones"
                            className="w-full h-8.5 pl-8.5 pr-3 rounded-xl bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)] outline-none text-xs text-[var(--kova-text)]"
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
                                            ? 'text-emerald-600 dark:text-emerald-400 font-medium'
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
                                  className="h-8 px-3 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500 hover:text-white text-rose-600 dark:text-rose-400 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 self-start sm:self-center whitespace-nowrap"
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
                  <section className="lg:col-span-5 rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl overflow-hidden">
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
                        <Search className="w-3.5 h-3.5 text-[var(--kova-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="search"
                          value={userPickerSearch}
                          onChange={(e) => setUserPickerSearch(e.target.value)}
                          placeholder="Search registered users by name or email..."
                          className="w-full h-9 pl-8.5 pr-3 rounded-xl bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)] outline-none text-xs text-[var(--kova-text)]"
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
                              className="h-8 px-3 rounded-xl border border-[var(--kova-signal)]/40 bg-[var(--kova-signal)]/10 hover:bg-[var(--kova-signal)] hover:text-[var(--kova-on-signal)] text-[var(--kova-signal-text)] text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer shrink-0 whitespace-nowrap"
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
                  <section className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl overflow-hidden">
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
                        <Search className="w-3.5 h-3.5 text-[var(--kova-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="search"
                          value={listenerSearch}
                          onChange={(e) => setListenerSearch(e.target.value)}
                          placeholder="Find member, guest, song, or section..."
                          aria-label="Find online members"
                          className="w-full h-9 pl-8.5 pr-3 rounded-xl bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)] outline-none text-xs text-[var(--kova-text)]"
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
                            <span className="text-[11px] font-mono tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0">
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

              {/* TAB 5: LISTENER FEEDBACK */}
              {tab === 'feedback' && (
                <section className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl overflow-hidden">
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
                          className={`h-8 px-3 rounded-xl text-xs font-semibold transition cursor-pointer ${
                            ratingFilter === f.id
                              ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                              : 'bg-[var(--kova-surface)] text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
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
                            <span className="font-mono font-semibold text-amber-500 shrink-0">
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
    </div>
  );
}
