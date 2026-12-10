'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  Activity,
  ArrowLeft,
  Clock,
  Crown,
  Headphones,
  LogOut,
  MessageSquare,
  Music2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  AdminAnalyticsSummary,
  RoleRecord,
  VipInviteRecord,
} from '@/lib/rbac';
import { PRIMARY_ADMIN_EMAIL } from '@/lib/rbac';
import { KovaLogo } from './KovaLogo';
import { AlbumArt } from './AlbumArt';

export interface AdminOverviewPayload {
  admin: {
    uid: string;
    email: string;
    displayName: string;
  };
  analytics: AdminAnalyticsSummary;
  roles: RoleRecord[];
  invites: VipInviteRecord[];
  users: Array<{
    uid: string;
    displayName: string;
    email: string;
    updatedAt: string;
  }>;
  feedback: Array<{
    id: string;
    rating: number;
    category: string;
    message: string;
    senderAlias: string;
    createdAt: string;
  }>;
  generatedAt: string;
}

interface AdminConsoleViewProps {
  overview: AdminOverviewPayload;
  refreshing: boolean;
  onRefresh: () => void;
  onGrantRole: (params: { email: string; uid?: string; displayName?: string; role: 'vip' | 'admin'; note?: string }) => Promise<string | null>;
  onRevokeRole: (params: { email?: string; uid?: string }) => Promise<string | null>;
  onSignOut: () => void;
}

function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 'just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function AdminConsoleView({
  overview,
  refreshing,
  onRefresh,
  onGrantRole,
  onRevokeRole,
  onSignOut,
}: AdminConsoleViewProps) {
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'vip' | 'admin'>('vip');
  const [inviteNote, setInviteNote] = useState('');
  const [savingRole, setSavingRole] = useState(false);
  const [roleStatus, setRoleStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const { analytics } = overview;

  const maxDailyMetric = useMemo(() => {
    return Math.max(
      1,
      ...analytics.dailyTrends.map((d) => Math.max(d.visitors, d.plays)),
    );
  }, [analytics.dailyTrends]);

  const maxPeakHour = useMemo(() => {
    return Math.max(1, ...analytics.peakHours.map((h) => h.count));
  }, [analytics.peakHours]);

  const busiestHour = useMemo(() => {
    return analytics.peakHours.reduce(
      (best, cur) => (cur.count > best.count ? cur : best),
      analytics.peakHours[0] || { hour: 0, label: '00:00', count: 0 },
    );
  }, [analytics.peakHours]);

  const activeVipEmails = useMemo(() => {
    const set = new Set<string>();
    overview.invites.forEach((inv) => set.add(inv.email.toLowerCase()));
    overview.roles.filter((r) => r.role === 'vip' || r.role === 'admin').forEach((r) => set.add(r.email.toLowerCase()));
    return set;
  }, [overview.invites, overview.roles]);

  const handleGrantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setSavingRole(true);
    setRoleStatus(null);
    const err = await onGrantRole({
      email: inviteEmail.trim(),
      role: inviteRole,
      note: inviteNote.trim() || undefined,
    });
    setSavingRole(false);
    if (err) {
      setRoleStatus({ type: 'err', text: err });
    } else {
      setRoleStatus({
        type: 'ok',
        text: `Granted ${inviteRole === 'admin' ? 'Admin' : 'Special Consumer (VIP)'} access to ${inviteEmail.trim()}.`,
      });
      setInviteEmail('');
      setInviteNote('');
    }
  };

  const handleQuickGrantUser = async (user: { uid: string; email: string; displayName: string }) => {
    if (!user.email) return;
    setSavingRole(true);
    setRoleStatus(null);
    const err = await onGrantRole({
      email: user.email,
      uid: user.uid,
      displayName: user.displayName,
      role: 'vip',
      note: 'Approved from Admin Console',
    });
    setSavingRole(false);
    if (err) {
      setRoleStatus({ type: 'err', text: err });
    } else {
      setRoleStatus({ type: 'ok', text: `Granted VIP Lounge access to ${user.displayName} (${user.email}).` });
    }
  };

  const handleRevoke = async (email?: string, uid?: string) => {
    setSavingRole(true);
    setRoleStatus(null);
    const err = await onRevokeRole({ email, uid });
    setSavingRole(false);
    if (err) {
      setRoleStatus({ type: 'err', text: err });
    } else {
      setRoleStatus({ type: 'ok', text: `Revoked special access for ${email || uid}.` });
    }
  };

  return (
    <div className="min-h-screen bg-[var(--kova-bg)] text-[var(--kova-text)]">
      {/* Top Admin Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="w-9 h-9 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] flex items-center justify-center text-[var(--kova-text)] transition shrink-0"
              title="Back to KOVA Player"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <KovaLogo size={24} className="text-[var(--kova-text)] shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-doto text-sm sm:text-base font-bold tracking-[0.18em] truncate">
                  KOVA ADMIN CONSOLE
                </h1>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--kova-signal)]/12 border border-[var(--kova-signal)]/30 text-[10px] font-semibold uppercase tracking-wider text-[var(--kova-signal-text)]">
                  <ShieldCheck className="w-3 h-3" /> Verified
                </span>
              </div>
              <p className="text-[11px] text-[var(--kova-muted)] truncate">
                {overview.admin.email} · Updated {formatRelativeTime(overview.generatedAt)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/lounge"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] text-xs font-semibold text-[var(--kova-text)] transition"
            >
              <Crown className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
              VIP Lounge
            </Link>
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] text-xs font-semibold text-[var(--kova-text)] transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:border-red-500/40 hover:text-red-500 text-xs font-semibold text-[var(--kova-muted)] transition cursor-pointer"
              title="Sign out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* KPI Row */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[
            {
              label: 'Active Users',
              value: analytics.activeUsersCount,
              sub: 'Online in last 5 min',
              icon: Users,
              accent: true,
            },
            {
              label: 'Live Listeners',
              value: analytics.liveListenersCount,
              sub: 'Playing tracks right now',
              icon: Headphones,
              accent: false,
            },
            {
              label: 'Visitors (7 Days)',
              value: analytics.totalVisitors7d,
              sub: 'Unique sessions & accounts',
              icon: TrendingUp,
              accent: false,
            },
            {
              label: 'Track Plays (7 Days)',
              value: analytics.totalPlays7d,
              sub: busiestHour.count > 0 ? `Peak at ${busiestHour.label} UTC` : 'No peak hour yet',
              icon: Activity,
              accent: false,
            },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <motion.div
                key={kpi.label}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-4 sm:p-5 shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--kova-muted)]">{kpi.label}</span>
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                      kpi.accent
                        ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                        : 'bg-[var(--kova-glass)] text-[var(--kova-signal)]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight tabular-nums">
                  {kpi.value.toLocaleString()}
                </div>
                <div className="mt-1 text-[11px] text-[var(--kova-muted)]">{kpi.sub}</div>
              </motion.div>
            );
          })}
        </section>

        {/* Visitor Trends + Live Listening Activity */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* 7-Day Visitor & Plays Trend */}
          <div className="lg:col-span-7 rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
              <div>
                <h2 className="text-sm font-bold text-[var(--kova-text)]">Visitor & Play Trends (7 Days)</h2>
                <p className="text-xs text-[var(--kova-muted)]">Daily unique visitors compared with track plays</p>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-[var(--kova-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[var(--kova-signal)]" /> Plays
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[var(--kova-text)]/25" /> Visitors
                </span>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-2 sm:gap-3 items-end h-44 pt-4">
              {analytics.dailyTrends.map((day) => {
                const visitorPct = Math.max(6, Math.round((day.visitors / maxDailyMetric) * 100));
                const playPct = Math.max(6, Math.round((day.plays / maxDailyMetric) * 100));
                return (
                  <div key={day.dayKey} className="flex flex-col items-center gap-2 h-full justify-end">
                    <div className="text-[10px] font-mono tabular-nums text-[var(--kova-muted)]">
                      {day.plays}/{day.visitors}
                    </div>
                    <div className="w-full flex items-end justify-center gap-1 h-28">
                      <div
                        className="w-3 sm:w-4 rounded-t-md bg-[var(--kova-signal)] transition-all"
                        style={{ height: `${day.plays > 0 ? playPct : 4}%` }}
                        title={`${day.label}: ${day.plays} plays`}
                      />
                      <div
                        className="w-3 sm:w-4 rounded-t-md bg-[var(--kova-text)]/20 transition-all"
                        style={{ height: `${day.visitors > 0 ? visitorPct : 4}%` }}
                        title={`${day.label}: ${day.visitors} visitors`}
                      />
                    </div>
                    <span className="text-[10px] font-medium text-[var(--kova-muted)] truncate max-w-full">
                      {day.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live Listening Activity */}
          <div className="lg:col-span-5 rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 shadow-xs flex flex-col">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-bold text-[var(--kova-text)]">Live Listening Activity</h2>
                <p className="text-xs text-[var(--kova-muted)]">Tracks currently spinning across KOVA</p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                {analytics.liveListening.length} live
              </span>
            </div>

            {analytics.liveListening.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4 rounded-xl border border-dashed border-[var(--kova-glass-border)]">
                <Headphones className="w-6 h-6 text-[var(--kova-muted)] mb-2" />
                <p className="text-xs font-semibold text-[var(--kova-text)]">No active playback sessions right now</p>
                <p className="text-[11px] text-[var(--kova-muted)] mt-1">
                  Live streams appear here automatically when users play music.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {analytics.liveListening.map((session) => (
                  <div
                    key={session.sessionId}
                    className="flex items-center gap-3 p-2.5 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)]"
                  >
                    <div className="relative w-10 h-10 rounded-lg overflow-hidden border border-[var(--kova-glass-border)] shrink-0">
                      <AlbumArt
                        src={session.trackCoverUrl || '/covers/solstice-drift.webp'}
                        alt={session.trackTitle || 'Track'}
                        sizes="40px"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-[var(--kova-text)] truncate">
                        {session.trackTitle}
                      </div>
                      <div className="text-[11px] text-[var(--kova-muted)] truncate">
                        {session.trackArtist || 'Unknown Artist'} · {session.displayName}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      {session.genre && (
                        <span className="block text-[10px] font-semibold text-[var(--kova-signal-text)] truncate max-w-[76px]">
                          {session.genre}
                        </span>
                      )}
                      <span className="text-[10px] text-[var(--kova-muted)] tabular-nums">
                        {formatRelativeTime(session.lastSeenAt)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Platform Insights: Top Songs, Top Genres, Peak Hours */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Top Songs */}
          <div className="lg:col-span-5 rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 shadow-xs">
            <div className="flex items-center gap-2 mb-4">
              <Music2 className="w-4 h-4 text-[var(--kova-signal)]" />
              <h2 className="text-sm font-bold text-[var(--kova-text)]">Top Songs</h2>
            </div>
            {analytics.topSongs.length === 0 ? (
              <p className="text-xs text-[var(--kova-muted)] py-6 text-center">
                No play events recorded yet.
              </p>
            ) : (
              <div className="space-y-3">
                {analytics.topSongs.map((song, idx) => {
                  const maxPlays = analytics.topSongs[0]?.plays || 1;
                  return (
                    <div key={`${song.title}-${song.artist}`} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0 truncate">
                          <span className="font-mono text-[var(--kova-muted)] mr-2">{idx + 1}.</span>
                          <span className="font-semibold text-[var(--kova-text)]">{song.title}</span>
                          <span className="text-[var(--kova-muted)]"> · {song.artist}</span>
                        </div>
                        <span className="font-mono text-[11px] font-semibold tabular-nums shrink-0">
                          {song.plays} plays
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--kova-glass)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--kova-signal)]"
                          style={{ width: `${Math.max(8, Math.round((song.plays / maxPlays) * 100))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Top Genres */}
          <div className="lg:col-span-3 rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 shadow-xs">
            <div className="flex items-center gap-2 mb-4">
              <Sparkles className="w-4 h-4 text-[var(--kova-signal)]" />
              <h2 className="text-sm font-bold text-[var(--kova-text)]">Top Genres</h2>
            </div>
            {analytics.topGenres.length === 0 ? (
              <p className="text-xs text-[var(--kova-muted)] py-6 text-center">
                Genre breakdown appears after streams begin.
              </p>
            ) : (
              <div className="space-y-3">
                {analytics.topGenres.map((item) => (
                  <div key={item.genre} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[var(--kova-text)] truncate">{item.genre}</span>
                      <span className="font-mono text-[11px] text-[var(--kova-muted)] tabular-nums">
                        {item.sharePct}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--kova-glass)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--kova-text)]/70"
                        style={{ width: `${Math.max(6, item.sharePct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Peak Usage Hours */}
          <div className="lg:col-span-4 rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[var(--kova-signal)]" />
                <h2 className="text-sm font-bold text-[var(--kova-text)]">Peak Usage Hours (UTC)</h2>
              </div>
              {busiestHour.count > 0 && (
                <span className="text-[11px] font-mono text-[var(--kova-signal-text)] font-semibold">
                  Peak {busiestHour.label}
                </span>
              )}
            </div>
            <div className="grid grid-cols-12 gap-1 items-end h-32 pt-2">
              {analytics.peakHours
                .filter((_, idx) => idx % 2 === 0)
                .map((slot, i) => {
                  const combined = slot.count + (analytics.peakHours[i * 2 + 1]?.count || 0);
                  const pct = Math.max(6, Math.round((combined / (maxPeakHour * 2)) * 100));
                  return (
                    <div key={slot.hour} className="flex flex-col items-center gap-1 h-full justify-end">
                      <div
                        className="w-full rounded-t-sm bg-[var(--kova-signal)]/80 hover:bg-[var(--kova-signal)] transition-all"
                        style={{ height: `${combined > 0 ? pct : 6}%` }}
                        title={`${slot.label}–${String(slot.hour + 2).padStart(2, '0')}:00 UTC: ${combined} events`}
                      />
                      <span className="text-[9px] font-mono text-[var(--kova-muted)]">
                        {String(slot.hour).padStart(2, '0')}
                      </span>
                    </div>
                  );
                })}
            </div>
          </div>
        </section>

        {/* Creator-Managed VIP / Role Access Controls */}
        <section className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 sm:p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Crown className="w-4 h-4 text-[var(--kova-signal)]" />
                <h2 className="text-base font-bold text-[var(--kova-text)]">
                  Special Consumers & Role Access Manager
                </h2>
              </div>
              <p className="text-xs text-[var(--kova-muted)] mt-0.5">
                Grant or revoke invite-only access to the VIP Lounge or Admin Console by verified email address.
              </p>
            </div>
          </div>

          <form onSubmit={handleGrantSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="listener@example.com"
              className="sm:col-span-4 px-3.5 py-2.5 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] focus:outline-none focus:border-[var(--kova-signal)]"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as 'vip' | 'admin')}
              aria-label="Role to grant"
              className="sm:col-span-2 px-3 py-2.5 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-sm text-[var(--kova-text)] focus:outline-none focus:border-[var(--kova-signal)]"
            >
              <option value="vip">VIP / Special</option>
              <option value="admin">Admin</option>
            </select>
            <input
              type="text"
              value={inviteNote}
              onChange={(e) => setInviteNote(e.target.value)}
              placeholder="Optional note (e.g. Early supporter)"
              maxLength={140}
              className="sm:col-span-4 px-3.5 py-2.5 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] focus:outline-none focus:border-[var(--kova-signal)]"
            />
            <button
              type="submit"
              disabled={savingRole}
              className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold hover:opacity-90 transition cursor-pointer disabled:opacity-50"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {savingRole ? 'Saving…' : 'Grant Access'}
            </button>
          </form>

          {roleStatus && (
            <div
              className={`px-3.5 py-2.5 rounded-xl text-xs font-medium border ${
                roleStatus.type === 'ok'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300'
              }`}
            >
              {roleStatus.text}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Active Grants */}
            <div className="rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--kova-muted)]">
                  Approved Special Consumers ({overview.invites.length})
                </h3>
              </div>
              {overview.invites.length === 0 ? (
                <p className="text-xs text-[var(--kova-muted)] py-4">
                  No invited VIP members yet. Add an email above to grant instant Lounge access.
                </p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {overview.invites.map((inv) => {
                    const isCreator = inv.email.toLowerCase() === PRIMARY_ADMIN_EMAIL;
                    return (
                      <div
                        key={inv.id}
                        className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)]"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-[var(--kova-text)] truncate">
                              {inv.email}
                            </span>
                            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase bg-[var(--kova-signal)]/12 text-[var(--kova-signal-text)]">
                              {inv.role}
                            </span>
                          </div>
                          {inv.note && (
                            <div className="text-[11px] text-[var(--kova-muted)] truncate mt-0.5">{inv.note}</div>
                          )}
                        </div>
                        {!isCreator && (
                          <button
                            type="button"
                            disabled={savingRole}
                            onClick={() => handleRevoke(inv.email)}
                            className="p-1.5 rounded-lg text-[var(--kova-muted)] hover:text-red-500 hover:bg-red-500/10 transition cursor-pointer shrink-0"
                            title={`Revoke ${inv.email}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Registered Accounts Quick-Grant */}
            <div className="rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--kova-muted)]">
                  Signed-In Accounts ({overview.users.length})
                </h3>
              </div>
              {overview.users.length === 0 ? (
                <p className="text-xs text-[var(--kova-muted)] py-4">No synced accounts found yet.</p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {overview.users.map((u) => {
                    const lowerEmail = u.email.toLowerCase();
                    const isCreator = lowerEmail === PRIMARY_ADMIN_EMAIL;
                    const alreadyVip = isCreator || activeVipEmails.has(lowerEmail);
                    return (
                      <div
                        key={u.uid}
                        className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)]"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--kova-text)] truncate">
                            {u.displayName}
                          </div>
                          <div className="text-[11px] text-[var(--kova-muted)] truncate">
                            {u.email || u.uid}
                          </div>
                        </div>
                        {isCreator ? (
                          <span className="text-[10px] font-bold uppercase px-2 py-1 rounded-lg bg-[var(--kova-signal)]/12 text-[var(--kova-signal-text)] shrink-0">
                            Creator Admin
                          </span>
                        ) : alreadyVip ? (
                          <button
                            type="button"
                            disabled={savingRole}
                            onClick={() => handleRevoke(u.email, u.uid)}
                            className="px-2.5 py-1 rounded-lg border border-red-500/30 text-red-600 dark:text-red-400 text-[11px] font-semibold hover:bg-red-500/10 transition cursor-pointer shrink-0"
                          >
                            Revoke VIP
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={savingRole || !u.email}
                            onClick={() => handleQuickGrantUser(u)}
                            className="px-2.5 py-1 rounded-lg bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-[11px] font-semibold hover:opacity-90 transition cursor-pointer shrink-0 disabled:opacity-40"
                          >
                            Grant VIP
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

        {/* Recent Private Feedback Inbox */}
        <section className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[var(--kova-signal)]" />
              <h2 className="text-sm font-bold text-[var(--kova-text)]">
                Feedback Inbox ({overview.feedback.length})
              </h2>
            </div>
          </div>
          {overview.feedback.length === 0 ? (
            <p className="text-xs text-[var(--kova-muted)] py-4">No feedback submissions yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {overview.feedback.slice(0, 8).map((fb) => (
                <div
                  key={fb.id}
                  className="rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-semibold text-[var(--kova-text)] truncate">
                        {fb.senderAlias}
                      </span>
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] text-[var(--kova-muted)]">
                        {fb.category}
                      </span>
                    </div>
                    <div className="flex items-center gap-0.5 text-amber-500 shrink-0">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`w-3 h-3 ${i < fb.rating ? 'fill-current' : 'opacity-25'}`}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="text-xs text-[var(--kova-text)]/90 leading-relaxed line-clamp-3">
                    {fb.message}
                  </p>
                  <div className="text-[10px] text-[var(--kova-muted)]">
                    {formatRelativeTime(fb.createdAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
