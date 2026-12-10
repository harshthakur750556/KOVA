'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Crown,
  Disc3,
  MessageSquare,
  Moon,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Star,
  Sun,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  deriveLoungeMemberStatus,
  formatRelativeLastSeen,
  type AdminAnalyticsSummary,
  type LoungeMessageRecord,
  type LoungeProfileRecord,
  type RoleRecord,
  type VipInviteRecord,
} from '@/lib/rbac';
import { KovaLogo } from './KovaLogo';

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
  loungeProfiles?: LoungeProfileRecord[];
  loungeMessages?: LoungeMessageRecord[];
  generatedAt: string;
}

interface AdminConsoleViewProps {
  overview: AdminOverviewPayload;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  refreshing: boolean;
  onRefresh: () => void;
  onGrantVip: (payload: { email: string; note?: string }) => Promise<{ ok: boolean; error?: string }>;
  onRevokeVip: (payload: { email?: string; uid?: string }) => Promise<{ ok: boolean; error?: string }>;
  onSendLoungeMessage: (text: string) => Promise<void>;
  onDeleteLoungeMessage: (messageId: string) => Promise<void>;
}

type AdminTab = 'overview' | 'vip' | 'listeners' | 'feedback';

export function AdminConsoleView({
  overview,
  theme,
  onToggleTheme,
  refreshing,
  onRefresh,
  onGrantVip,
  onRevokeVip,
  onSendLoungeMessage,
  onDeleteLoungeMessage,
}: AdminConsoleViewProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteNote, setInviteNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [chatDraft, setChatDraft] = useState('');
  const [sendingChat, setSendingChat] = useState(false);

  const loungeProfiles = useMemo(() => overview.loungeProfiles || [], [overview.loungeProfiles]);
  const loungeMessages = useMemo(() => overview.loungeMessages || [], [overview.loungeMessages]);

  const profileByUid = useMemo(() => {
    const map = new Map<string, LoungeProfileRecord>();
    for (const p of loungeProfiles) map.set(p.uid, p);
    return map;
  }, [loungeProfiles]);

  const userByEmail = useMemo(() => {
    const map = new Map<string, { uid: string; displayName: string; email: string }>();
    for (const u of overview.users) {
      if (u.email) map.set(u.email.toLowerCase(), u);
    }
    return map;
  }, [overview.users]);

  const maxDailyPlays = Math.max(
    1,
    ...overview.analytics.dailyTrends.map((d) => Math.max(d.plays, d.visitors)),
  );

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim() || submitting) return;
    setSubmitting(true);
    setBanner(null);
    try {
      const res = await onGrantVip({ email: inviteEmail.trim(), note: inviteNote.trim() || undefined });
      if (res.ok) {
        setBanner({ kind: 'ok', text: `VIP Lounge access granted to ${inviteEmail.trim()}.` });
        setInviteEmail('');
        setInviteNote('');
      } else {
        setBanner({ kind: 'err', text: res.error || 'Could not grant VIP access.' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async (email?: string, uid?: string) => {
    setBanner(null);
    const res = await onRevokeVip({ email, uid });
    if (res.ok) {
      setBanner({ kind: 'ok', text: `Revoked VIP Lounge access for ${email || uid}.` });
    } else {
      setBanner({ kind: 'err', text: res.error || 'Failed to revoke access.' });
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatDraft.trim() || sendingChat) return;
    setSendingChat(true);
    try {
      await onSendLoungeMessage(chatDraft.trim());
      setChatDraft('');
    } finally {
      setSendingChat(false);
    }
  };

  const TABS: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'vip', label: 'VIP Lounge & Access', icon: Crown },
    { id: 'listeners', label: 'Live Listeners', icon: Radio },
    { id: 'feedback', label: 'Feedback', icon: Star },
  ];

  return (
    <div
      data-testid="admin-console-page"
      className="relative min-h-dvh flex flex-col bg-[var(--kova-bg)] text-[var(--kova-text)]"
    >
      {/* Ambient KOVA Glass Glows */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div
          className="absolute -top-32 -left-24 w-[520px] h-[520px] rounded-full blur-3xl opacity-70"
          style={{ background: 'radial-gradient(circle, var(--kova-glow-a), transparent 70%)' }}
        />
        <div
          className="absolute -bottom-36 -right-24 w-[540px] h-[540px] rounded-full blur-3xl opacity-60"
          style={{ background: 'radial-gradient(circle, var(--kova-glow-b), transparent 70%)' }}
        />
      </div>

      {/* Unified KOVA Frosted-Glass Creator Header */}
      <header className="sticky top-0 z-20 h-15 px-4 sm:px-6 border-b border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/"
            className="h-9 px-3 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] text-xs font-medium text-[var(--kova-text)] inline-flex items-center gap-1.5 transition shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Player</span>
          </Link>

          <div className="flex items-center gap-2 min-w-0">
            <KovaLogo size={22} className="text-[var(--kova-text)] shrink-0" />
            <span
              data-testid="admin-brand-wordmark"
              className="font-calligraphy text-[28px] leading-none text-[var(--kova-text)] pt-0.5 shrink-0"
            >
              Kova
            </span>
            <span className="text-xs font-semibold text-[var(--kova-signal-text)] border-l border-[var(--kova-glass-border)] pl-2.5 inline-flex items-center gap-1.5 truncate">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              Creator Console
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/lounge"
            className="h-9 px-3.5 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:border-[var(--kova-signal)]/50 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition"
          >
            <Crown className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
            <span className="hidden sm:inline">VIP Lounge</span>
          </Link>

          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="h-9 px-3.5 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[var(--kova-signal)] ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Sync</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle theme"
            className="w-9 h-9 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] flex items-center justify-center transition cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Creator Identity Strip + Tab Navigation */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--kova-glass-border)] pb-5">
          <div className="space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--kova-signal-text)]">
              Creator-Only Access · {overview.admin.email}
            </div>
            <h1 className="font-shoulders text-3xl sm:text-4xl uppercase tracking-tight text-[var(--kova-text)] leading-none">
              Studio Operations
            </h1>
          </div>

          <nav className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1 rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] backdrop-blur-xl">
            {TABS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
                    active
                      ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-xs'
                      : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        {banner && (
          <div
            className={`px-4 py-3 rounded-2xl border text-xs font-medium ${
              banner.kind === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400'
            }`}
          >
            {banner.text}
          </div>
        )}

        {/* TAB 1: OVERVIEW */}
        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  label: 'Active Now',
                  value: overview.analytics.activeUsersCount,
                  sub: `${overview.analytics.liveListenersCount} listening live`,
                  icon: Activity,
                },
                {
                  label: '7-Day Listeners',
                  value: overview.analytics.totalVisitors7d,
                  sub: 'Unique sessions',
                  icon: Users,
                },
                {
                  label: '7-Day Plays',
                  value: overview.analytics.totalPlays7d,
                  sub: 'Verified full streams',
                  icon: Disc3,
                },
                {
                  label: 'VIP Members',
                  value: overview.invites.length,
                  sub: `${loungeProfiles.filter((p) => deriveLoungeMemberStatus(p).isOnline).length} in Lounge now`,
                  icon: Crown,
                },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div
                    key={stat.label}
                    className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-xl p-5 space-y-2 shadow-[0_6px_22px_rgba(15,23,42,0.04)]"
                  >
                    <div className="flex items-center justify-between text-xs font-medium text-[var(--kova-muted)]">
                      <span>{stat.label}</span>
                      <Icon className="w-4 h-4 text-[var(--kova-signal)]" />
                    </div>
                    <div className="text-3xl font-bold tabular-nums text-[var(--kova-text)]">
                      {stat.value}
                    </div>
                    <div className="text-[11px] text-[var(--kova-muted)]">{stat.sub}</div>
                  </div>
                );
              })}
            </div>

            {/* 7-Day Trend + Top Tracks */}
            <div className="grid lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[var(--kova-text)]">7-Day Listening Activity</h2>
                  <span className="text-[11px] text-[var(--kova-muted)]">Real-time Firestore sync</span>
                </div>
                <div className="h-44 flex items-end justify-between gap-2 pt-4">
                  {overview.analytics.dailyTrends.map((day) => {
                    const playPct = Math.max(8, Math.round((day.plays / maxDailyPlays) * 100));
                    return (
                      <div key={day.dayKey} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                        <div className="text-[10px] font-mono tabular-nums text-[var(--kova-muted)]">
                          {day.plays}
                        </div>
                        <div className="w-full max-w-[42px] h-28 rounded-xl bg-[var(--kova-surface-alt)] flex items-end overflow-hidden p-1">
                          <div
                            className="w-full rounded-lg bg-[var(--kova-signal)] transition-all"
                            style={{ height: `${playPct}%` }}
                          />
                        </div>
                        <div className="text-[10px] text-[var(--kova-muted)] whitespace-nowrap">
                          {day.label}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-xl p-5 space-y-3">
                <h2 className="text-sm font-semibold text-[var(--kova-text)]">Top Played Songs</h2>
                {overview.analytics.topSongs.length === 0 ? (
                  <p className="text-xs text-[var(--kova-muted)] py-6 text-center">No play events recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {overview.analytics.topSongs.slice(0, 6).map((song, i) => (
                      <div
                        key={`${song.title}-${song.artist}`}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[var(--kova-glass)] border border-[var(--kova-glass-border)]"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--kova-text)] truncate">
                            {i + 1}. {song.title}
                          </div>
                          <div className="text-[11px] text-[var(--kova-muted)] truncate">{song.artist}</div>
                        </div>
                        <span className="text-xs font-mono font-semibold text-[var(--kova-signal-text)] tabular-nums shrink-0">
                          {song.plays}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: VIP LOUNGE & ACCESS (Synced Live with /lounge) */}
        {tab === 'vip' && (
          <div className="grid lg:grid-cols-5 gap-5">
            {/* Left: Grant VIP Access + Active VIP Roster */}
            <div className="lg:col-span-3 space-y-5">
              <form
                onSubmit={(e) => void handleInviteSubmit(e)}
                className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-xl p-5 space-y-4"
              >
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-[var(--kova-text)] flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-[var(--kova-signal)]" />
                    Invite VIP Lounge Member
                  </h2>
                  <p className="text-xs text-[var(--kova-muted)]">
                    Grants instant VIP Lounge access upon Google sign-in. Admin Console access remains strictly creator-only.
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="member@gmail.com"
                    className="h-10 px-3.5 rounded-xl bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)] outline-none text-xs text-[var(--kova-text)]"
                  />
                  <input
                    type="text"
                    value={inviteNote}
                    onChange={(e) => setInviteNote(e.target.value)}
                    maxLength={120}
                    placeholder="Optional note (e.g. Friend / Beta)"
                    className="h-10 px-3.5 rounded-xl bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)] outline-none text-xs text-[var(--kova-text)]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="h-10 px-5 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-[0_6px_18px_var(--kova-glow-a)] text-xs font-semibold inline-flex items-center gap-2 hover:brightness-105 disabled:opacity-50 transition cursor-pointer"
                >
                  <Crown className="w-3.5 h-3.5" />
                  {submitting ? 'Granting...' : 'Grant VIP Access'}
                </button>
              </form>

              <div className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[var(--kova-text)]">
                    Invited VIP Members ({overview.invites.length})
                  </h2>
                  <span className="text-[11px] text-[var(--kova-muted)]">Live Lounge status synced</span>
                </div>

                {overview.invites.length === 0 ? (
                  <p className="text-xs text-[var(--kova-muted)] py-6 text-center">
                    No VIP members invited yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {overview.invites.map((inv) => {
                      const matchedUser = userByEmail.get(inv.email.toLowerCase());
                      const profile = matchedUser ? profileByUid.get(matchedUser.uid) : undefined;
                      const status = profile ? deriveLoungeMemberStatus(profile) : null;
                      return (
                        <div
                          key={inv.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)]"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  status?.state === 'listening'
                                    ? 'bg-[var(--kova-signal)]'
                                    : status?.state === 'online'
                                      ? 'bg-emerald-500'
                                      : 'bg-slate-400/70'
                                }`}
                              />
                              <span className="text-xs font-semibold text-[var(--kova-text)] truncate">
                                {inv.email}
                              </span>
                            </div>
                            <div className="text-[11px] text-[var(--kova-muted)] truncate pl-4">
                              {status?.activeTrack
                                ? `Listening to ${status.activeTrack.title} · ${status.activeTrack.artist}`
                                : status?.isOnline
                                  ? 'Online in VIP Lounge'
                                  : status
                                    ? status.lastSeenLabel
                                    : 'Invited · Not signed in yet'}
                              {inv.note ? ` · ${inv.note}` : ''}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => void handleRevoke(inv.email, matchedUser?.uid)}
                            className="h-8 px-3 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500 hover:text-white text-rose-500 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 self-start sm:self-center"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Revoke
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Live VIP Lounge Chat Stream & Creator Moderation */}
            <div className="lg:col-span-2 rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-xl flex flex-col overflow-hidden min-h-[440px] max-h-[640px]">
              <div className="px-4 py-3.5 border-b border-[var(--kova-glass-border)] flex items-center justify-between shrink-0">
                <h2 className="text-sm font-semibold text-[var(--kova-text)] flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[var(--kova-signal)]" />
                  Live Lounge Stream
                </h2>
                <span className="text-[11px] font-mono text-[var(--kova-muted)]">
                  {loungeMessages.length} msgs
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
                {loungeMessages.length === 0 ? (
                  <p className="text-xs text-[var(--kova-muted)] py-10 text-center">
                    No Lounge messages yet.
                  </p>
                ) : (
                  loungeMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-semibold text-[var(--kova-text)] truncate">
                            {msg.authorName}
                          </span>
                          <span className="text-[10px] text-[var(--kova-muted)]">
                            {formatRelativeLastSeen(msg.createdAt)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void onDeleteLoungeMessage(msg.id)}
                          aria-label="Delete lounge message"
                          className="text-[var(--kova-muted)] hover:text-rose-500 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-xs text-[var(--kova-text)]/90 break-words">{msg.text}</p>
                      {msg.sharedTrackTitle && (
                        <div className="text-[11px] text-[var(--kova-signal-text)] truncate">
                          Shared: {msg.sharedTrackTitle} — {msg.sharedTrackArtist}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={(e) => void handleSendChat(e)}
                className="p-3 border-t border-[var(--kova-glass-border)] bg-[var(--kova-glass)] flex items-center gap-2 shrink-0"
              >
                <input
                  type="text"
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  placeholder="Message VIP Lounge as Creator..."
                  className="flex-1 h-9 px-3 rounded-xl bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)] outline-none text-xs text-[var(--kova-text)]"
                />
                <button
                  type="submit"
                  disabled={sendingChat || !chatDraft.trim()}
                  className="w-9 h-9 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] flex items-center justify-center disabled:opacity-45 cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        )}

        {/* TAB 3: LIVE LISTENERS */}
        {tab === 'listeners' && (
          <div className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--kova-text)]">
                Active Listening Sessions ({overview.analytics.liveListening.length})
              </h2>
              <span className="text-[11px] text-[var(--kova-muted)]">Updated within last 5 minutes</span>
            </div>

            {overview.analytics.liveListening.length === 0 ? (
              <p className="text-xs text-[var(--kova-muted)] py-10 text-center">
                No active listening sessions right now.
              </p>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {overview.analytics.liveListening.map((p) => (
                  <div
                    key={p.sessionId}
                    className="flex items-center gap-3 p-3.5 rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)]"
                  >
                    {p.trackCoverUrl ? (
                      <img
                        src={p.trackCoverUrl}
                        alt={p.trackTitle || 'Track'}
                        className="w-11 h-11 rounded-xl object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-xl bg-[var(--kova-signal)]/15 flex items-center justify-center shrink-0">
                        <Disc3 className="w-5 h-5 text-[var(--kova-signal)]" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-[var(--kova-text)] truncate">
                        {p.displayName}
                      </div>
                      <div className="text-xs text-[var(--kova-signal-text)] truncate">
                        {p.trackTitle || 'Listening'}
                      </div>
                      <div className="text-[11px] text-[var(--kova-muted)] truncate">
                        {p.trackArtist || 'Kova Studio'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: FEEDBACK */}
        {tab === 'feedback' && (
          <div className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[var(--kova-text)]">
              Listener Feedback ({overview.feedback.length})
            </h2>
            {overview.feedback.length === 0 ? (
              <p className="text-xs text-[var(--kova-muted)] py-10 text-center">No feedback submitted yet.</p>
            ) : (
              <div className="grid md:grid-cols-2 gap-3">
                {overview.feedback.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--kova-text)]">
                        {item.senderAlias} · {item.category}
                      </span>
                      <span className="text-xs font-mono font-semibold text-[var(--kova-signal)]">
                        {'★'.repeat(Math.max(1, Math.min(5, item.rating)))}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--kova-muted)] leading-relaxed">{item.message}</p>
                    <div className="text-[10px] text-[var(--kova-muted)]">
                      {formatRelativeLastSeen(item.createdAt)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
