'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Crown,
  Disc3,
  MessageSquare,
  Moon,
  Music2,
  Pencil,
  Play,
  Radio,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  deriveLoungeMemberStatus,
  formatRelativeLastSeen,
  type LoungeMessageRecord,
  type LoungeProfileRecord,
  type UserRole,
} from '@/lib/rbac';
import { SEASONS, getMoodTheme, getSeasonDisplayName } from '@/lib/atmosphere';
import type { InterfaceSkinId, MoodThemeId, SeasonId, SeasonMode, ThemeMode } from '@/lib/types';
import { KovaLogo } from './KovaLogo';
import { KovaAmbientBackdrop } from './SeasonalAtmosphere';
import { ScrollReveal } from './ScrollReveal';

export interface ActiveTrackSnapshot {
  title: string;
  artist: string;
  album?: string;
  coverUrl?: string;
  genre?: string;
  isPlaying?: boolean;
  updatedAt?: string;
}

interface VipLoungeViewProps {
  currentUid: string;
  currentName: string;
  currentRole: UserRole;
  theme: ThemeMode;
  onToggleTheme: () => void;
  seasonMode: SeasonMode;
  onChangeSeasonMode: (mode: SeasonMode) => void;
  activeSeason: SeasonId | null;
  moodTheme: MoodThemeId;
  uiSkin?: InterfaceSkinId;
  profiles: LoungeProfileRecord[];
  messages: LoungeMessageRecord[];
  activeTrack: ActiveTrackSnapshot | null;
  onSendMessage: (text: string, includeCurrentTrack: boolean) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onUpdateStatusText: (statusText: string) => Promise<void>;
}

const LEGACY_FAKE_STATUS_RX =
  /^(listening in lossless mode|in the vip lounge|spinning .+)$/i;

function sanitizeUserNote(raw: string | undefined): string {
  const cleaned = (raw || '').trim();
  if (!cleaned || LEGACY_FAKE_STATUS_RX.test(cleaned)) return '';
  return cleaned;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'K';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function MemberAvatar({ url, name }: { url?: string; name: string }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    return (
      <div className="w-10 h-10 rounded-full bg-[var(--kova-surface-alt)] border border-[var(--kova-glass-border)] flex items-center justify-center text-xs font-semibold text-[var(--kova-text)] shrink-0">
        {getInitials(name)}
      </div>
    );
  }
  return (
    <img
      src={url}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-10 h-10 rounded-full object-cover border border-[var(--kova-glass-border)] shrink-0"
    />
  );
}

function TrackThumb({ src, title, sizeClass = 'w-8 h-8 rounded-lg' }: { src?: string; title: string; sizeClass?: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className={`${sizeClass} bg-[var(--kova-signal)]/15 flex items-center justify-center shrink-0`}>
        <Disc3 className="w-4 h-4 text-[var(--kova-signal)]" />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={title}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} object-cover shrink-0`}
    />
  );
}

export function VipLoungeView({
  currentUid,
  currentName,
  currentRole,
  theme,
  onToggleTheme,
  seasonMode,
  onChangeSeasonMode,
  activeSeason,
  moodTheme,
  uiSkin = 'xeno',
  profiles,
  messages,
  activeTrack,
  onSendMessage,
  onDeleteMessage,
  onUpdateStatusText,
}: VipLoungeViewProps) {
  const [draft, setDraft] = useState('');
  const [attachTrack, setAttachTrack] = useState(false);
  const [sending, setSending] = useState(false);
  const [mobileTab, setMobileTab] = useState<'chat' | 'members'>('chat');
  const [memberSearch, setMemberSearch] = useState('');
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const moodDef = getMoodTheme(moodTheme);
  const seasonLabel = getSeasonDisplayName(activeSeason);

  useEffect(() => {
    const iv = window.setInterval(() => setNowMs(Date.now()), 20_000);
    return () => window.clearInterval(iv);
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const myProfile = useMemo(
    () => profiles.find((p) => p.uid === currentUid) || null,
    [profiles, currentUid],
  );
  const myCustomNote = sanitizeUserNote(myProfile?.statusText);

  const enrichedMembers = useMemo(() => {
    return profiles
      .map((profile) => {
        const derived = deriveLoungeMemberStatus(profile, nowMs);
        const customNote = sanitizeUserNote(profile.statusText);
        return { profile, derived, customNote };
      })
      .sort((a, b) => {
        const rank = (s: 'listening' | 'online' | 'offline') =>
          s === 'listening' ? 0 : s === 'online' ? 1 : 2;
        const diff = rank(a.derived.state) - rank(b.derived.state);
        if (diff !== 0) return diff;
        return Date.parse(b.profile.updatedAt || '') - Date.parse(a.profile.updatedAt || '');
      });
  }, [profiles, nowMs]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return enrichedMembers;
    return enrichedMembers.filter(
      (m) =>
        m.profile.displayName.toLowerCase().includes(q) ||
        (m.derived.activeTrack?.title || '').toLowerCase().includes(q) ||
        (m.derived.activeTrack?.artist || '').toLowerCase().includes(q),
    );
  }, [enrichedMembers, memberSearch]);

  const spinningMembers = useMemo(
    () => enrichedMembers.filter((m) => m.derived.isListening && m.derived.activeTrack),
    [enrichedMembers],
  );

  const onlineCount = enrichedMembers.filter((m) => m.derived.isOnline).length;
  const listeningCount = spinningMembers.length;
  const canAttachActiveTrack = Boolean(activeTrack?.title && activeTrack.isPlaying);
  const ambientCover = activeTrack?.coverUrl || spinningMembers[0]?.derived.activeTrack?.coverUrl || null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if ((!trimmed && !(attachTrack && canAttachActiveTrack)) || sending) return;
    setSending(true);
    try {
      await onSendMessage(trimmed || `Sharing ${activeTrack?.title || 'a track'}`, attachTrack && canAttachActiveTrack);
      setDraft('');
      setAttachTrack(false);
    } finally {
      setSending(false);
    }
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateStatusText(noteDraft.trim());
    setEditingNote(false);
  };

  return (
    <div
      data-testid="vip-lounge-page"
      data-skin={uiSkin}
      data-mood={moodTheme}
      data-season={activeSeason ?? 'none'}
      className="relative h-dvh w-full flex flex-col bg-[var(--kova-bg)] text-[var(--kova-text)] overflow-hidden"
    >
      {/* Exact Main-App Seasonal & Interface-Skin Backdrop + Three.js Layer */}
      <KovaAmbientBackdrop
        season={activeSeason}
        theme={theme}
        skinId={uiSkin}
        coverUrl={ambientCover}
      />

      {/* Unified 3-Zone Frosted-Glass KOVA Header */}
      <header className="relative z-20 h-14 px-4 sm:px-6 border-b border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl flex items-center justify-between gap-8 shrink-0">
        <Link href="/" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <KovaLogo size={22} className="text-[var(--kova-text)] shrink-0" />
          <span
            data-testid="lounge-brand-wordmark"
            className="font-calligraphy text-[28px] leading-none text-[var(--kova-text)] pt-0.5"
          >
            Kova
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-[var(--kova-muted)]">
          <Link href="/" className="hover:text-[var(--kova-text)] transition whitespace-nowrap shrink-0">
            Player
          </Link>
          <span className="text-[var(--kova-text)] font-semibold whitespace-nowrap shrink-0">
            VIP Lounge
          </span>
          {currentRole === 'admin' && (
            <Link
              href="/admin"
              data-testid="lounge-to-admin-link"
              className="hover:text-[var(--kova-text)] transition whitespace-nowrap shrink-0 inline-flex items-center gap-1"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
              Creator Console
            </Link>
          )}
          <span className="text-[var(--kova-muted)] whitespace-nowrap shrink-0 font-mono tabular-nums">
            {onlineCount} online · {listeningCount} spinning
          </span>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            data-testid="lounge-theme-toggle"
            className="w-9 h-9 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] flex items-center justify-center text-[var(--kova-text)] transition cursor-pointer shrink-0"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <Link
            href="/"
            className="h-9 px-4 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-[0_6px_18px_var(--kova-glow-a)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105 transition whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Player
          </Link>
        </div>
      </header>

      {/* Mobile View Switcher (Chat vs Members) */}
      <div className="lg:hidden relative z-10 px-4 py-2 border-b border-[var(--kova-glass-border)] bg-[var(--kova-glass)] backdrop-blur-xl flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => setMobileTab('chat')}
          className={`flex-1 h-9 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
            mobileTab === 'chat'
              ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-xs'
              : 'bg-[var(--kova-surface-alt)] text-[var(--kova-muted)]'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          Listening Room
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('members')}
          className={`flex-1 h-9 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
            mobileTab === 'members'
              ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-xs'
              : 'bg-[var(--kova-surface-alt)] text-[var(--kova-muted)]'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          Members ({onlineCount}/{enrichedMembers.length})
        </button>
      </div>

      {/* Unified Single-Elevation Frosted Studio Split Container */}
      <div className="relative z-10 flex-1 min-h-0 w-full max-w-7xl mx-auto lg:p-4 overflow-hidden flex">
        <ScrollReveal
          immediate
          y={14}
          className="flex-1 min-h-0 flex w-full lg:rounded-3xl lg:border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl overflow-hidden shadow-[0_14px_44px_rgba(15,23,42,0.07)] dark:shadow-[0_22px_58px_rgba(0,0,0,0.36)]"
        >
          {/* LEFT RAIL: Real-Time Member Presence Roster */}
          <aside
            data-testid="lounge-members-panel"
            className={`${
              mobileTab === 'members' ? 'flex' : 'hidden'
            } lg:flex flex-col w-full lg:w-[328px] xl:w-[352px] shrink-0 lg:border-r border-[var(--kova-glass-border)] overflow-hidden`}
          >
            <div className="px-5 py-4 border-b border-[var(--kova-glass-border)] flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-[var(--kova-text)] flex items-center gap-2">
                  <Crown className="w-4 h-4 text-[var(--kova-signal)] shrink-0" />
                  Members
                </h2>
                <p className="text-xs text-[var(--kova-muted)] mt-0.5 tabular-nums">
                  {onlineCount} active · {enrichedMembers.length} synced
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setNoteDraft(myCustomNote);
                  setEditingNote((v) => !v);
                }}
                className="h-8 px-3 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:border-[var(--kova-signal)]/50 text-xs font-medium text-[var(--kova-text)] inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
              >
                <Pencil className="w-3 h-3 text-[var(--kova-signal)]" />
                {myCustomNote ? 'Edit Note' : 'Set Note'}
              </button>
            </div>

            {editingNote && (
              <form
                onSubmit={(e) => void handleSaveNote(e)}
                className="px-5 py-3.5 border-b border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)]/60 space-y-2 shrink-0"
              >
                <label className="block text-[11px] font-medium text-[var(--kova-muted)]">
                  Custom status note (leave blank to clear)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    maxLength={100}
                    placeholder="e.g. Curating late-night chill..."
                    className="flex-1 h-9 px-3 rounded-xl bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)] outline-none text-xs text-[var(--kova-text)]"
                  />
                  <button
                    type="submit"
                    aria-label="Save note"
                    className="w-9 h-9 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingNote(false)}
                    aria-label="Cancel"
                    className="w-9 h-9 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] text-[var(--kova-muted)] flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </form>
            )}

            {enrichedMembers.length > 4 && (
              <div className="px-4 py-2.5 border-b border-[var(--kova-glass-border)] shrink-0">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--kova-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Filter members or tracks..."
                    aria-label="Filter lounge members"
                    className="w-full h-8.5 pl-8.5 pr-3 rounded-xl bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)] outline-none text-xs text-[var(--kova-text)]"
                  />
                </div>
              </div>
            )}

            {/* Hairline-Separated Member Rows */}
            <div className="flex-1 overflow-y-auto divide-y divide-[var(--kova-glass-border)]">
              {filteredMembers.length === 0 ? (
                <div className="py-12 px-5 text-center text-xs text-[var(--kova-muted)]">
                  {enrichedMembers.length === 0
                    ? 'Connecting live member presence...'
                    : 'No members match your filter.'}
                </div>
              ) : (
                filteredMembers.map(({ profile, derived, customNote }) => {
                  const isMe = profile.uid === currentUid;
                  const isCreatorBadge = profile.badge.toLowerCase() === 'creator';
                  return (
                    <div
                      key={profile.uid}
                      data-testid={`lounge-member-${profile.uid}`}
                      className={`px-5 py-3.5 space-y-2.5 transition ${
                        derived.isListening ? 'bg-[var(--kova-glass)]' : 'hover:bg-[var(--kova-glass)]/60'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <MemberAvatar url={profile.avatarUrl} name={profile.displayName} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 text-[13px]">
                            <span className="font-semibold text-[var(--kova-text)] truncate">
                              {profile.displayName}
                            </span>
                            {isMe && (
                              <span className="text-[11px] text-[var(--kova-muted)] shrink-0">You</span>
                            )}
                            {isCreatorBadge && (
                              <span className="text-[11px] font-medium text-[var(--kova-signal-text)] shrink-0">
                                · Creator
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[var(--kova-muted)] truncate mt-0.5">
                            {derived.state === 'listening' ? (
                              <span className="text-[var(--kova-signal-text)] font-medium">
                                Listening live
                              </span>
                            ) : derived.state === 'online' ? (
                              <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                Online now
                              </span>
                            ) : (
                              derived.lastSeenLabel
                            )}
                          </div>
                        </div>
                      </div>

                      {derived.activeTrack && (
                        <Link
                          href={`/?play=${encodeURIComponent(`${derived.activeTrack.title} ${derived.activeTrack.artist}`)}`}
                          className="flex items-center gap-2.5 p-2 rounded-xl bg-[var(--kova-surface-alt)]/75 hover:bg-[var(--kova-surface-alt)] transition group"
                          title="Play this track in Kova Player"
                        >
                          <TrackThumb
                            src={derived.activeTrack.coverUrl}
                            title={derived.activeTrack.title}
                            sizeClass="w-8 h-8 rounded-lg"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-[var(--kova-text)] truncate group-hover:text-[var(--kova-signal)] transition">
                              {derived.activeTrack.title}
                            </div>
                            <div className="text-[11px] text-[var(--kova-muted)] truncate">
                              {derived.activeTrack.artist}
                            </div>
                          </div>
                          <Play className="w-3.5 h-3.5 text-[var(--kova-signal)] shrink-0 mr-1" />
                        </Link>
                      )}

                      {customNote && (
                        <p className="text-xs text-[var(--kova-muted)] italic leading-snug line-clamp-2">
                          &ldquo;{customNote}&rdquo;
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer Season Switcher Synced With Main App */}
            <div className="px-5 py-3 border-t border-[var(--kova-glass-border)] bg-[var(--kova-glass)] flex items-center justify-between gap-2 shrink-0">
              <label
                htmlFor="lounge-season-select"
                className="text-[11px] font-medium text-[var(--kova-muted)] inline-flex items-center gap-1.5 shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                Atmosphere
              </label>
              <select
                id="lounge-season-select"
                value={seasonMode}
                onChange={(e) => onChangeSeasonMode(e.target.value as SeasonMode)}
                className="h-8 px-2.5 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] text-xs font-medium text-[var(--kova-text)] outline-none focus:border-[var(--kova-signal)] cursor-pointer max-w-[175px]"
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
          </aside>

          {/* RIGHT MAIN STAGE: Frosted Studio Listening Room */}
          <section
            data-testid="lounge-chat-panel"
            className={`${
              mobileTab === 'chat' ? 'flex' : 'hidden'
            } lg:flex flex-1 min-w-0 flex-col overflow-hidden`}
          >
            {/* Stage Header */}
            <div className="px-6 py-4 border-b border-[var(--kova-glass-border)] flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <h1 className="font-shoulders text-2xl tracking-tight text-[var(--kova-text)] truncate leading-none">
                  Studio Listening Room
                </h1>
                <p className="text-xs text-[var(--kova-muted)] truncate mt-1">
                  {seasonLabel} · {moodDef.name} · Live chat &amp; track handoff
                </p>
              </div>
              <div className="text-xs font-mono text-[var(--kova-muted)] tabular-nums shrink-0">
                {messages.length} messages
              </div>
            </div>

            {/* Live Spinning Strip (Only when members are genuinely playing) */}
            {spinningMembers.length > 0 && (
              <div className="px-6 py-2.5 border-b border-[var(--kova-glass-border)] bg-[var(--kova-glass)] flex items-center justify-between gap-4 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0 text-xs">
                  <Radio className="w-3.5 h-3.5 text-[var(--kova-signal)] shrink-0" />
                  <span className="font-medium text-[var(--kova-text)] truncate">
                    {spinningMembers[0].profile.displayName} is spinning{' '}
                    <span className="text-[var(--kova-signal-text)]">
                      {spinningMembers[0].derived.activeTrack!.title}
                    </span>{' '}
                    by {spinningMembers[0].derived.activeTrack!.artist}
                  </span>
                </div>
                <Link
                  href={`/?play=${encodeURIComponent(`${spinningMembers[0].derived.activeTrack!.title} ${spinningMembers[0].derived.activeTrack!.artist}`)}`}
                  className="text-xs font-semibold text-[var(--kova-signal-text)] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  Open in Player
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}

            {/* Messages Stream */}
            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-4">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center max-w-sm mx-auto py-12 space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-[var(--kova-signal)]/12 border border-[var(--kova-signal)]/25 flex items-center justify-center">
                    <Music2 className="w-6 h-6 text-[var(--kova-signal)]" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-[var(--kova-text)]">
                      Start the conversation
                    </h3>
                    <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
                      Welcome, {currentName}. Drop a message or share what you are currently playing in Kova.
                    </p>
                  </div>
                </div>
              ) : (
                messages.map((msg, idx) => {
                  const isMine = msg.authorUid === currentUid;
                  const canDelete = isMine || currentRole === 'admin';
                  const prev = idx > 0 ? messages[idx - 1] : null;
                  const groupedWithPrev =
                    prev &&
                    prev.authorUid === msg.authorUid &&
                    Date.parse(msg.createdAt) - Date.parse(prev.createdAt) < 120_000;

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'} ${
                        groupedWithPrev ? '-mt-2.5' : ''
                      }`}
                    >
                      {!groupedWithPrev && (
                        <div
                          className={`flex items-center gap-1.5 mb-1 px-1 text-xs ${
                            isMine ? 'flex-row-reverse' : ''
                          }`}
                        >
                          <span className="font-semibold text-[var(--kova-text)]">
                            {msg.authorName}
                          </span>
                          {msg.authorRole === 'admin' && (
                            <span className="text-[11px] font-medium text-[var(--kova-signal-text)]">
                              · Creator
                            </span>
                          )}
                          <span aria-hidden="true" className="text-[var(--kova-muted)]">·</span>
                          <span className="text-[11px] font-mono tabular-nums text-[var(--kova-muted)]">
                            {formatRelativeLastSeen(msg.createdAt, nowMs)}
                          </span>
                        </div>
                      )}

                      <div
                        className={`group flex items-end gap-2 max-w-[85%] sm:max-w-[74%] ${
                          isMine ? 'flex-row-reverse' : ''
                        }`}
                      >
                        <div
                          className={`rounded-2xl px-4 py-2.5 text-[13px] leading-relaxed ${
                            isMine
                              ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)] rounded-br-md shadow-xs'
                              : 'bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] text-[var(--kova-text)] rounded-bl-md'
                          }`}
                        >
                          {msg.text && <p className="whitespace-pre-wrap break-words">{msg.text}</p>}

                          {msg.sharedTrackTitle && (
                            <Link
                              href={`/?play=${encodeURIComponent(`${msg.sharedTrackTitle} ${msg.sharedTrackArtist || ''}`)}`}
                              className={`mt-2 flex items-center gap-2.5 p-2 rounded-xl transition ${
                                isMine
                                  ? 'bg-black/15 hover:bg-black/25'
                                  : 'bg-[var(--kova-surface-alt)] hover:bg-[var(--kova-surface-alt)]/80'
                              }`}
                            >
                              <TrackThumb
                                src={msg.sharedTrackCover}
                                title={msg.sharedTrackTitle}
                                sizeClass="w-9 h-9 rounded-lg"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-semibold truncate">{msg.sharedTrackTitle}</div>
                                <div
                                  className={`text-[11px] truncate ${
                                    isMine ? 'opacity-85' : 'text-[var(--kova-muted)]'
                                  }`}
                                >
                                  {msg.sharedTrackArtist || 'Unknown Artist'}
                                </div>
                              </div>
                              <Play className="w-3.5 h-3.5 shrink-0 mr-1" />
                            </Link>
                          )}
                        </div>

                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => void onDeleteMessage(msg.id)}
                            aria-label="Delete message"
                            title="Delete message"
                            className="opacity-0 group-hover:opacity-100 focus:opacity-100 w-7 h-7 rounded-full hover:bg-rose-500/12 text-[var(--kova-muted)] hover:text-rose-500 flex items-center justify-center transition cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Frosted-Glass Composer Bar */}
            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="p-3.5 sm:p-4 border-t border-[var(--kova-glass-border)] bg-[var(--kova-glass)] backdrop-blur-2xl shrink-0 space-y-2.5"
            >
              {canAttachActiveTrack && activeTrack && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[var(--kova-surface-alt)]/80 border border-[var(--kova-glass-border)]">
                  <div className="flex items-center gap-2 min-w-0">
                    <Disc3 className="w-3.5 h-3.5 text-[var(--kova-signal)] animate-spin shrink-0" />
                    <span className="text-xs text-[var(--kova-muted)] truncate">
                      Playing now:{' '}
                      <strong className="text-[var(--kova-text)] font-medium">
                        {activeTrack.title}
                      </strong>{' '}
                      · {activeTrack.artist}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAttachTrack((v) => !v)}
                    className={`h-7 px-3 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                      attachTrack
                        ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                        : 'border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] text-[var(--kova-text)] hover:border-[var(--kova-signal)]/50'
                    }`}
                  >
                    {attachTrack ? 'Track Attached' : 'Attach Track'}
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  data-testid="lounge-chat-input"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a message to the VIP Lounge..."
                  maxLength={1000}
                  className="flex-1 h-11 px-4 rounded-2xl bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)] outline-none text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] transition"
                />
                <button
                  type="submit"
                  data-testid="lounge-chat-send"
                  disabled={sending || (!draft.trim() && !(attachTrack && canAttachActiveTrack))}
                  className="h-11 px-5 rounded-2xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-[0_6px_18px_var(--kova-glow-a)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105 active:scale-95 disabled:opacity-45 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </div>
            </form>
          </section>
        </ScrollReveal>
      </div>
    </div>
  );
}
