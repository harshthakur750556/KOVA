'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  Crown,
  Disc3,
  MessageSquare,
  Moon,
  Music2,
  Pencil,
  Radio,
  Send,
  ShieldCheck,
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
import { KovaLogo } from './KovaLogo';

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
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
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

export function VipLoungeView({
  currentUid,
  currentName,
  currentRole,
  theme,
  onToggleTheme,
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
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const chatEndRef = useRef<HTMLDivElement | null>(null);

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

  const onlineCount = enrichedMembers.filter((m) => m.derived.isOnline).length;
  const listeningCount = enrichedMembers.filter((m) => m.derived.isListening).length;
  const canAttachActiveTrack = Boolean(activeTrack?.title && activeTrack.isPlaying);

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
      className="relative h-dvh flex flex-col bg-[var(--kova-bg)] text-[var(--kova-text)] overflow-hidden"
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

      {/* Unified Frosted-Glass KOVA Header */}
      <header className="relative z-20 h-15 px-4 sm:px-6 border-b border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl flex items-center justify-between gap-3 shrink-0">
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
              data-testid="lounge-brand-wordmark"
              className="font-calligraphy text-[28px] leading-none text-[var(--kova-text)] pt-0.5 shrink-0"
            >
              Kova
            </span>
            <span className="text-xs font-semibold text-[var(--kova-muted)] border-l border-[var(--kova-glass-border)] pl-2.5 truncate">
              VIP Lounge
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden md:flex items-center gap-3 px-3.5 h-9 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-xs text-[var(--kova-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <strong className="text-[var(--kova-text)] font-semibold tabular-nums">{onlineCount}</strong> online
            </span>
            {listeningCount > 0 && (
              <span className="inline-flex items-center gap-1.5 border-l border-[var(--kova-glass-border)] pl-3">
                <Radio className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                <strong className="text-[var(--kova-text)] font-semibold tabular-nums">{listeningCount}</strong> listening
              </span>
            )}
          </div>

          {currentRole === 'admin' && (
            <Link
              href="/admin"
              data-testid="lounge-to-admin-link"
              className="h-9 px-3.5 rounded-full border border-[var(--kova-signal)]/35 bg-[var(--kova-signal)]/10 text-[var(--kova-signal-text)] hover:bg-[var(--kova-signal)] hover:text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-1.5 transition"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Admin</span>
            </Link>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle theme"
            className="w-9 h-9 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] flex items-center justify-center text-[var(--kova-text)] transition cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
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
          Lounge Chat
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

      {/* Main Split Workspace: Truthful Member Roster + Frosted Glass Chat Stage */}
      <div className="relative z-10 flex-1 min-h-0 flex max-w-7xl w-full mx-auto lg:p-4 lg:gap-4 overflow-hidden">
        {/* LEFT RAIL: Real-Time Member Presence Roster */}
        <aside
          data-testid="lounge-members-panel"
          className={`${
            mobileTab === 'members' ? 'flex' : 'hidden'
          } lg:flex flex-col w-full lg:w-[320px] xl:w-[350px] shrink-0 lg:rounded-3xl lg:border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl overflow-hidden shadow-[0_12px_36px_rgba(15,23,42,0.06)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.3)]`}
        >
          <div className="px-4 py-3.5 border-b border-[var(--kova-glass-border)] flex items-center justify-between gap-2 shrink-0">
            <div>
              <h2 className="text-sm font-semibold text-[var(--kova-text)] flex items-center gap-2">
                <Crown className="w-4 h-4 text-[var(--kova-signal)]" />
                Members
              </h2>
              <p className="text-[11px] text-[var(--kova-muted)] mt-0.5">
                {onlineCount} active now · {enrichedMembers.length} synced
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setNoteDraft(myCustomNote);
                setEditingNote((v) => !v);
              }}
              className="h-8 px-2.5 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:border-[var(--kova-signal)]/50 text-[11px] font-medium text-[var(--kova-text)] inline-flex items-center gap-1 cursor-pointer transition"
            >
              <Pencil className="w-3 h-3 text-[var(--kova-signal)]" />
              {myCustomNote ? 'Edit Note' : 'Set Note'}
            </button>
          </div>

          {/* Optional User-Authored Note Editor (Empty by Default — Zero Fake Status Text) */}
          {editingNote && (
            <form
              onSubmit={(e) => void handleSaveNote(e)}
              className="px-4 py-3 border-b border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)]/60 space-y-2 shrink-0"
            >
              <label className="block text-[11px] font-medium text-[var(--kova-muted)]">
                Optional custom note (leave blank to clear)
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  maxLength={100}
                  placeholder="e.g. Working on a late-night playlist..."
                  className="flex-1 h-9 px-3 rounded-xl bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)] outline-none text-xs text-[var(--kova-text)]"
                />
                <button
                  type="submit"
                  aria-label="Save note"
                  className="w-9 h-9 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] flex items-center justify-center cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingNote(false)}
                  aria-label="Cancel"
                  className="w-9 h-9 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] text-[var(--kova-muted)] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}

          {/* Member Cards */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {enrichedMembers.length === 0 ? (
              <div className="py-12 text-center text-xs text-[var(--kova-muted)]">
                Connecting live member presence...
              </div>
            ) : (
              enrichedMembers.map(({ profile, derived, customNote }) => {
                const isMe = profile.uid === currentUid;
                const isCreatorBadge = profile.badge.toLowerCase() === 'creator';
                return (
                  <div
                    key={profile.uid}
                    data-testid={`lounge-member-${profile.uid}`}
                    className={`rounded-2xl border p-3 transition ${
                      derived.isListening
                        ? 'border-[var(--kova-signal)]/30 bg-[var(--kova-glass-strong)]'
                        : 'border-[var(--kova-glass-border)] bg-[var(--kova-glass)]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="relative shrink-0">
                        {profile.avatarUrl ? (
                          <img
                            src={profile.avatarUrl}
                            alt={profile.displayName}
                            className="w-10 h-10 rounded-full object-cover border border-[var(--kova-glass-border)]"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-[var(--kova-surface-alt)] border border-[var(--kova-glass-border)] flex items-center justify-center text-xs font-bold text-[var(--kova-text)]">
                            {getInitials(profile.displayName)}
                          </div>
                        )}
                        <span
                          title={
                            derived.state === 'listening'
                              ? 'Listening now'
                              : derived.state === 'online'
                                ? 'Online'
                                : 'Offline'
                          }
                          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-[var(--kova-surface)] ${
                            derived.state === 'listening'
                              ? 'bg-[var(--kova-signal)]'
                              : derived.state === 'online'
                                ? 'bg-emerald-500'
                                : 'bg-slate-400/70'
                          }`}
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[13px] font-semibold text-[var(--kova-text)] truncate">
                            {profile.displayName}
                          </span>
                          {isMe && (
                            <span className="text-[10px] font-medium text-[var(--kova-muted)]">(You)</span>
                          )}
                          {isCreatorBadge && (
                            <span className="text-[10px] font-semibold text-[var(--kova-signal-text)] bg-[var(--kova-signal)]/12 px-1.5 py-0.5 rounded-md">
                              Creator
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--kova-muted)] truncate mt-0.5">
                          {derived.state === 'listening'
                            ? 'Listening live'
                            : derived.state === 'online'
                              ? 'Online now'
                              : derived.lastSeenLabel}
                        </div>
                      </div>
                    </div>

                    {/* Real Currently Playing Track Card (Only when genuinely playing + fresh heartbeat) */}
                    {derived.activeTrack && (
                      <div className="mt-2.5 flex items-center gap-2.5 p-2 rounded-xl bg-[var(--kova-surface-alt)]/80 border border-[var(--kova-glass-border)]">
                        {derived.activeTrack.coverUrl ? (
                          <img
                            src={derived.activeTrack.coverUrl}
                            alt={derived.activeTrack.title}
                            className="w-8 h-8 rounded-lg object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-lg bg-[var(--kova-signal)]/15 flex items-center justify-center shrink-0">
                            <Disc3 className="w-4 h-4 text-[var(--kova-signal)] animate-spin" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-[var(--kova-text)] truncate">
                            {derived.activeTrack.title}
                          </div>
                          <div className="text-[11px] text-[var(--kova-muted)] truncate">
                            {derived.activeTrack.artist}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Optional User-Set Custom Note (Hidden when empty) */}
                    {customNote && (
                      <p className="mt-2 text-xs text-[var(--kova-muted)] italic leading-snug line-clamp-2">
                        &ldquo;{customNote}&rdquo;
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* RIGHT MAIN STAGE: KOVA Frosted-Glass Lounge Chat */}
        <section
          data-testid="lounge-chat-panel"
          className={`${
            mobileTab === 'chat' ? 'flex' : 'hidden'
          } lg:flex flex-1 min-w-0 flex-col lg:rounded-3xl lg:border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl overflow-hidden shadow-[0_12px_36px_rgba(15,23,42,0.06)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.3)]`}
        >
          {/* Chat Stage Header */}
          <div className="px-5 py-3.5 border-b border-[var(--kova-glass-border)] flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <h1 className="text-sm font-semibold text-[var(--kova-text)] truncate">
                Studio Listening Room
              </h1>
              <p className="text-[11px] text-[var(--kova-muted)] truncate">
                Real-time chat &amp; live track sharing for invited Kova members
              </p>
            </div>
            <div className="text-[11px] font-mono text-[var(--kova-muted)] tabular-nums shrink-0">
              {messages.length} messages
            </div>
          </div>

          {/* Messages Stream */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4">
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
                        className={`flex items-center gap-2 mb-1 px-1 ${
                          isMine ? 'flex-row-reverse' : ''
                        }`}
                      >
                        <span className="text-xs font-semibold text-[var(--kova-text)]">
                          {msg.authorName}
                        </span>
                        {msg.authorRole === 'admin' && (
                          <span className="text-[10px] font-semibold text-[var(--kova-signal-text)] bg-[var(--kova-signal)]/12 px-1.5 py-0.5 rounded-md">
                            Creator
                          </span>
                        )}
                        <span className="text-[10px] text-[var(--kova-muted)]">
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
                        className={`rounded-2xl px-4 py-2.5 text-[13px] leading-relaxed shadow-xs ${
                          isMine
                            ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)] rounded-br-md'
                            : 'bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] text-[var(--kova-text)] rounded-bl-md'
                        }`}
                      >
                        {msg.text && <p className="whitespace-pre-wrap break-words">{msg.text}</p>}

                        {msg.sharedTrackTitle && (
                          <div
                            className={`mt-2 flex items-center gap-2.5 p-2 rounded-xl border ${
                              isMine
                                ? 'bg-black/15 border-white/20'
                                : 'bg-[var(--kova-surface-alt)] border-[var(--kova-glass-border)]'
                            }`}
                          >
                            {msg.sharedTrackCover ? (
                              <img
                                src={msg.sharedTrackCover}
                                alt={msg.sharedTrackTitle}
                                className="w-9 h-9 rounded-lg object-cover shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-lg bg-[var(--kova-signal)]/20 flex items-center justify-center shrink-0">
                                <Music2 className="w-4 h-4" />
                              </div>
                            )}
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
                          </div>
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
            className="p-3 sm:p-4 border-t border-[var(--kova-glass-border)] bg-[var(--kova-glass)] backdrop-blur-2xl shrink-0 space-y-2.5"
          >
            {canAttachActiveTrack && activeTrack && (
              <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[var(--kova-surface-alt)]/80 border border-[var(--kova-glass-border)]">
                <div className="flex items-center gap-2 min-w-0">
                  <Disc3 className="w-3.5 h-3.5 text-[var(--kova-signal)] animate-spin shrink-0" />
                  <span className="text-[11px] text-[var(--kova-muted)] truncate">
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
                  className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold transition cursor-pointer shrink-0 ${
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
                className="h-11 px-5 rounded-2xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-[0_6px_18px_var(--kova-glow-a)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105 active:scale-95 disabled:opacity-45 transition cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
