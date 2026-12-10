'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Clock,
  Crown,
  Disc3,
  Edit3,
  Headphones,
  MessageCircle,
  Music2,
  Play,
  Send,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { LoungeMessageRecord, LoungeProfileRecord } from '@/lib/rbac';
import { KovaLogo } from './KovaLogo';
import { AlbumArt } from './AlbumArt';

export interface LocalNowPlayingSnapshot {
  title: string;
  artist: string;
  album?: string;
  coverUrl?: string;
  genre?: string;
  topTrackTitle?: string;
  topTrackArtist?: string;
  topGenre?: string;
  totalMinutes?: number;
}

interface VipLoungeViewProps {
  currentUser: {
    uid: string;
    displayName: string;
    email: string;
    avatarUrl?: string | null;
    role: 'admin' | 'vip';
  };
  messages: LoungeMessageRecord[];
  profiles: LoungeProfileRecord[];
  localNowPlaying: LocalNowPlayingSnapshot | null;
  onSendMessage: (text: string, attachNowPlaying: boolean) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onUpdateMyCard: (updates: {
    statusText: string;
    badge: string;
    topTrackTitle?: string;
    topTrackArtist?: string;
    topGenre?: string;
  }) => Promise<void>;
}

function formatChatTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || 'K';
}

export function VipLoungeView({
  currentUser,
  messages,
  profiles,
  localNowPlaying,
  onSendMessage,
  onDeleteMessage,
  onUpdateMyCard,
}: VipLoungeViewProps) {
  const [mobileTab, setMobileTab] = useState<'chat' | 'insights'>('chat');
  const [draft, setDraft] = useState('');
  const [attachTrack, setAttachTrack] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const myProfile = useMemo(
    () => profiles.find((p) => p.uid === currentUser.uid) || null,
    [profiles, currentUser.uid],
  );

  const [editingCard, setEditingCard] = useState(false);
  const [statusInput, setStatusInput] = useState(myProfile?.statusText || 'Listening in lossless mode');
  const [badgeInput, setBadgeInput] = useState(
    myProfile?.badge || (currentUser.role === 'admin' ? 'Creator' : 'Special Consumer'),
  );
  const [topTrackInput, setTopTrackInput] = useState(
    myProfile?.topTrackTitle || localNowPlaying?.topTrackTitle || '',
  );
  const [topArtistInput, setTopArtistInput] = useState(
    myProfile?.topTrackArtist || localNowPlaying?.topTrackArtist || '',
  );
  const [topGenreInput, setTopGenreInput] = useState(
    myProfile?.topGenre || localNowPlaying?.topGenre || '',
  );
  const [savingCard, setSavingCard] = useState(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const handleOpenEditor = () => {
    setStatusInput(myProfile?.statusText || 'Exploring new mixes');
    setBadgeInput(myProfile?.badge || (currentUser.role === 'admin' ? 'Creator' : 'Special Consumer'));
    setTopTrackInput(myProfile?.topTrackTitle || localNowPlaying?.topTrackTitle || '');
    setTopArtistInput(myProfile?.topTrackArtist || localNowPlaying?.topTrackArtist || '');
    setTopGenreInput(myProfile?.topGenre || localNowPlaying?.topGenre || '');
    setEditingCard(true);
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCard(true);
    try {
      await onUpdateMyCard({
        statusText: statusInput.trim(),
        badge: badgeInput.trim() || 'Special Consumer',
        topTrackTitle: topTrackInput.trim() || undefined,
        topTrackArtist: topArtistInput.trim() || undefined,
        topGenre: topGenreInput.trim() || undefined,
      });
      setEditingCard(false);
    } finally {
      setSavingCard(false);
    }
  };

  const handleSubmitMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || sending) return;
    setSending(true);
    setSendError(null);
    try {
      await onSendMessage(cleaned, attachTrack);
      setDraft('');
      setAttachTrack(false);
    } catch {
      setSendError('Message could not be sent. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const onlineCount = useMemo(() => {
    const cutoff = Date.now() - 10 * 60 * 1000;
    return profiles.filter((p) => p.isOnline && Date.parse(p.updatedAt) >= cutoff).length;
  }, [profiles]);

  return (
    <div className="min-h-screen bg-[var(--kova-bg)] text-[var(--kova-text)] flex flex-col">
      {/* Top Exclusive Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="w-9 h-9 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] flex items-center justify-center text-[var(--kova-text)] transition shrink-0"
              title="Back to KOVA"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <KovaLogo size={24} className="text-[var(--kova-text)] shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-doto text-sm sm:text-base font-bold tracking-[0.18em] truncate">
                  SPECIAL CONSUMERS LOUNGE
                </h1>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--kova-signal)]/12 border border-[var(--kova-signal)]/30 text-[10px] font-semibold uppercase tracking-wider text-[var(--kova-signal-text)]">
                  <Crown className="w-3 h-3" /> Invite Only
                </span>
              </div>
              <p className="text-[11px] text-[var(--kova-muted)] truncate">
                {profiles.length} member{profiles.length === 1 ? '' : 's'} · {Math.max(1, onlineCount)} active now
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleOpenEditor}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] text-xs font-semibold text-[var(--kova-text)] transition cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
              <span className="hidden sm:inline">My Insights Card</span>
            </button>
          </div>
        </div>

        {/* Mobile Tab Switcher */}
        <div className="lg:hidden border-t border-[var(--kova-glass-border)] px-4 py-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileTab('chat')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              mobileTab === 'chat'
                ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                : 'bg-[var(--kova-glass)] text-[var(--kova-muted)]'
            }`}
          >
            <MessageCircle className="w-3.5 h-3.5" />
            Lounge Chat ({messages.length})
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('insights')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              mobileTab === 'insights'
                ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                : 'bg-[var(--kova-glass)] text-[var(--kova-muted)]'
            }`}
          >
            <Headphones className="w-3.5 h-3.5" />
            Song Insights ({profiles.length})
          </button>
        </div>
      </header>

      {/* Main Responsive Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-0">
        {/* Persistent Real-Time Lounge Chat */}
        <section
          className={`lg:col-span-7 flex flex-col rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] shadow-xs overflow-hidden min-h-[540px] max-h-[calc(100vh-148px)] ${
            mobileTab === 'chat' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="px-5 py-4 border-b border-[var(--kova-glass-border)] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[var(--kova-signal)]/12 text-[var(--kova-signal)] flex items-center justify-center">
                <MessageCircle className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[var(--kova-text)]">Member Lounge Chat</h2>
                <p className="text-[11px] text-[var(--kova-muted)]">
                  Real-time persistent feed · Share tracks and listening notes
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Synced
            </span>
          </div>

          {/* Message Feed */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
                <Sparkles className="w-8 h-8 text-[var(--kova-signal)] mb-3" />
                <h3 className="text-sm font-bold text-[var(--kova-text)]">Welcome to the VIP Lounge</h3>
                <p className="text-xs text-[var(--kova-muted)] max-w-xs mt-1 leading-relaxed">
                  Start the conversation or share what you are listening to right now. All messages are saved across sessions.
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isOwn = msg.authorUid === currentUser.uid;
                const canDelete = isOwn || currentUser.role === 'admin';
                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`flex gap-3 ${isOwn ? 'flex-row-reverse' : 'flex-row'}`}
                  >
                    <div className="w-8 h-8 rounded-full bg-[var(--kova-glass-strong)] border border-[var(--kova-glass-border)] flex items-center justify-center text-[11px] font-bold text-[var(--kova-text)] shrink-0 mt-0.5">
                      {getInitials(msg.authorName)}
                    </div>

                    <div className={`max-w-[82%] space-y-1.5 ${isOwn ? 'items-end' : 'items-start'} flex flex-col`}>
                      <div className={`flex items-center gap-2 text-[11px] ${isOwn ? 'flex-row-reverse' : ''}`}>
                        <span className="font-semibold text-[var(--kova-text)]">{msg.authorName}</span>
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-[var(--kova-signal)]/12 text-[var(--kova-signal-text)]">
                          {msg.authorRole === 'admin' ? 'Creator' : 'VIP'}
                        </span>
                        <span className="text-[var(--kova-muted)] tabular-nums">{formatChatTime(msg.createdAt)}</span>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => void onDeleteMessage(msg.id)}
                            className="text-[var(--kova-muted)] hover:text-red-500 transition cursor-pointer"
                            title="Delete message"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      <div
                        className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed border ${
                          isOwn
                            ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)] border-transparent rounded-tr-sm'
                            : 'bg-[var(--kova-glass)] text-[var(--kova-text)] border-[var(--kova-glass-border)] rounded-tl-sm'
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                      </div>

                      {/* Interactive Shared Song Card */}
                      {msg.sharedTrackTitle && (
                        <Link
                          href={`/?play=${encodeURIComponent(`${msg.sharedTrackTitle} ${msg.sharedTrackArtist || ''}`.trim())}`}
                          className="w-full max-w-sm flex items-center gap-3 p-2.5 rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:border-[var(--kova-signal)]/60 hover:bg-[var(--kova-glass-strong)] transition group"
                        >
                          <div className="relative w-11 h-11 rounded-xl overflow-hidden border border-[var(--kova-glass-border)] shrink-0">
                            <AlbumArt
                              src={msg.sharedTrackCover || '/covers/solstice-drift.webp'}
                              alt={msg.sharedTrackTitle}
                              sizes="44px"
                            />
                          </div>
                          <div className="min-w-0 flex-1 text-left">
                            <div className="text-xs font-bold text-[var(--kova-text)] truncate">
                              {msg.sharedTrackTitle}
                            </div>
                            <div className="text-[11px] text-[var(--kova-muted)] truncate">
                              {msg.sharedTrackArtist || 'Unknown Artist'}
                              {msg.sharedTrackGenre ? ` · ${msg.sharedTrackGenre}` : ''}
                            </div>
                          </div>
                          <div className="w-8 h-8 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] flex items-center justify-center shrink-0 group-hover:scale-105 transition">
                            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                          </div>
                        </Link>
                      )}
                    </div>
                  </motion.div>
                );
              })
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Message Composer */}
          <form
            onSubmit={handleSubmitMessage}
            className="p-3.5 sm:p-4 border-t border-[var(--kova-glass-border)] bg-[var(--kova-glass)] space-y-2.5 shrink-0"
          >
            {localNowPlaying && (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setAttachTrack((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition cursor-pointer ${
                    attachTrack
                      ? 'bg-[var(--kova-signal)]/15 border-[var(--kova-signal)]/50 text-[var(--kova-signal-text)]'
                      : 'bg-[var(--kova-surface)] border-[var(--kova-glass-border)] text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                  }`}
                >
                  <Music2 className="w-3.5 h-3.5" />
                  {attachTrack ? 'Sharing Now Playing:' : 'Share Now Playing:'} {localNowPlaying.title}
                </button>
                {attachTrack && (
                  <button
                    type="button"
                    onClick={() => setAttachTrack(false)}
                    className="p-1 text-[var(--kova-muted)] hover:text-[var(--kova-text)] cursor-pointer"
                    aria-label="Remove attached track"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {sendError && <p className="text-xs text-red-500">{sendError}</p>}

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Write a message to the VIP Lounge…"
                maxLength={1000}
                className="flex-1 px-4 py-2.5 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] focus:outline-none focus:border-[var(--kova-signal)]"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold hover:opacity-90 transition cursor-pointer disabled:opacity-40"
              >
                <Send className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </div>
          </form>
        </section>

        {/* Member Song Insights Cards */}
        <section
          className={`lg:col-span-5 space-y-4 ${
            mobileTab === 'insights' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--kova-signal)]" />
              <h2 className="text-sm font-bold text-[var(--kova-text)]">Member Song Insights</h2>
            </div>
            <span className="text-[11px] text-[var(--kova-muted)]">Live listening cards</span>
          </div>

          {/* Inline Editor for Own Song Insights Card */}
          {editingCard && (
            <form
              onSubmit={handleSaveCard}
              className="rounded-2xl border border-[var(--kova-signal)]/40 bg-[var(--kova-surface)] p-4 space-y-3 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--kova-signal-text)]">
                  Update My Insights Card
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingCard(false)}
                  className="p-1 text-[var(--kova-muted)] hover:text-[var(--kova-text)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-2.5">
                <input
                  type="text"
                  value={statusInput}
                  onChange={(e) => setStatusInput(e.target.value)}
                  maxLength={140}
                  placeholder="Listening note or mood…"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-xs text-[var(--kova-text)] focus:outline-none focus:border-[var(--kova-signal)]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={topTrackInput}
                    onChange={(e) => setTopTrackInput(e.target.value)}
                    maxLength={180}
                    placeholder="Pinned Top Track"
                    className="px-3 py-2 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-xs text-[var(--kova-text)] focus:outline-none focus:border-[var(--kova-signal)]"
                  />
                  <input
                    type="text"
                    value={topArtistInput}
                    onChange={(e) => setTopArtistInput(e.target.value)}
                    maxLength={140}
                    placeholder="Pinned Artist"
                    className="px-3 py-2 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-xs text-[var(--kova-text)] focus:outline-none focus:border-[var(--kova-signal)]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={topGenreInput}
                    onChange={(e) => setTopGenreInput(e.target.value)}
                    maxLength={80}
                    placeholder="Favorite Genre"
                    className="px-3 py-2 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-xs text-[var(--kova-text)] focus:outline-none focus:border-[var(--kova-signal)]"
                  />
                  <input
                    type="text"
                    value={badgeInput}
                    onChange={(e) => setBadgeInput(e.target.value)}
                    maxLength={40}
                    placeholder="Member Badge"
                    className="px-3 py-2 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-xs text-[var(--kova-text)] focus:outline-none focus:border-[var(--kova-signal)]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingCard(false)}
                  className="px-3 py-1.5 rounded-xl border border-[var(--kova-glass-border)] text-xs font-semibold text-[var(--kova-muted)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCard}
                  className="px-4 py-1.5 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold hover:opacity-90 transition cursor-pointer disabled:opacity-50"
                >
                  {savingCard ? 'Saving…' : 'Save Card'}
                </button>
              </div>
            </form>
          )}

          {/* Member Cards List */}
          <div className="space-y-3 max-h-[calc(100vh-210px)] overflow-y-auto pr-1">
            {profiles.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-6 text-center">
                <Disc3 className="w-6 h-6 text-[var(--kova-muted)] mx-auto mb-2" />
                <p className="text-xs font-semibold text-[var(--kova-text)]">No listening cards synced yet</p>
                <p className="text-[11px] text-[var(--kova-muted)] mt-1">
                  Play any track in KOVA or click “My Insights Card” to publish your listening card.
                </p>
              </div>
            ) : (
              profiles.map((member) => {
                const isSelf = member.uid === currentUser.uid;
                const recentlyActive =
                  member.isOnline && Date.parse(member.updatedAt) >= Date.now() - 10 * 60 * 1000;
                return (
                  <motion.div
                    key={member.uid}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`rounded-2xl border p-4 shadow-xs space-y-3 bg-[var(--kova-surface)] ${
                      isSelf ? 'border-[var(--kova-signal)]/45' : 'border-[var(--kova-glass-border)]'
                    }`}
                  >
                    {/* Member Identity */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative w-10 h-10 rounded-full bg-[var(--kova-glass-strong)] border border-[var(--kova-glass-border)] flex items-center justify-center text-xs font-bold text-[var(--kova-text)] shrink-0">
                          {getInitials(member.displayName)}
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[var(--kova-surface)] ${
                              recentlyActive ? 'bg-emerald-500' : 'bg-[var(--kova-muted)]/50'
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-bold text-[var(--kova-text)] truncate">
                              {member.displayName}
                            </span>
                            {isSelf && (
                              <span className="text-[10px] font-semibold text-[var(--kova-muted)]">(You)</span>
                            )}
                          </div>
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--kova-signal-text)]">
                            <Crown className="w-2.5 h-2.5" /> {member.badge}
                          </span>
                        </div>
                      </div>

                      <div className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--kova-muted)] shrink-0">
                        <Clock className="w-3 h-3" />
                        {member.totalMinutes}m
                      </div>
                    </div>

                    {member.statusText && (
                      <p className="text-xs text-[var(--kova-muted)] italic">“{member.statusText}”</p>
                    )}

                    {/* Currently Playing Mini-Card */}
                    {member.currentlyPlayingTitle ? (
                      <Link
                        href={`/?play=${encodeURIComponent(
                          `${member.currentlyPlayingTitle} ${member.currentlyPlayingArtist || ''}`.trim(),
                        )}`}
                        className="flex items-center gap-3 p-2.5 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:border-[var(--kova-signal)]/50 transition group"
                      >
                        <div className="relative w-11 h-11 rounded-lg overflow-hidden border border-[var(--kova-glass-border)] shrink-0">
                          <AlbumArt
                            src={member.currentlyPlayingCover || '/covers/solstice-drift.webp'}
                            alt={member.currentlyPlayingTitle}
                            sizes="44px"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                            Now Listening
                          </div>
                          <div className="text-xs font-bold text-[var(--kova-text)] truncate">
                            {member.currentlyPlayingTitle}
                          </div>
                          <div className="text-[11px] text-[var(--kova-muted)] truncate">
                            {member.currentlyPlayingArtist || 'Unknown Artist'}
                          </div>
                        </div>
                        <div className="w-7 h-7 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] flex items-center justify-center shrink-0 group-hover:scale-105 transition">
                          <Play className="w-3 h-3 fill-current ml-0.5" />
                        </div>
                      </Link>
                    ) : (
                      <div className="px-3 py-2 rounded-xl border border-dashed border-[var(--kova-glass-border)] text-[11px] text-[var(--kova-muted)]">
                        Idle · Not currently streaming
                      </div>
                    )}

                    {/* Member Listening Stats Footer */}
                    {(member.topTrackTitle || member.topGenre) && (
                      <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[var(--kova-glass-border)] text-[11px]">
                        <div className="min-w-0">
                          <span className="block text-[10px] uppercase tracking-wider text-[var(--kova-muted)]">
                            Top Track
                          </span>
                          <span className="block font-semibold text-[var(--kova-text)] truncate">
                            {member.topTrackTitle || '—'}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="block text-[10px] uppercase tracking-wider text-[var(--kova-muted)]">
                            Top Genre
                          </span>
                          <span className="block font-semibold text-[var(--kova-text)] truncate">
                            {member.topGenre || '—'}
                          </span>
                        </div>
                      </div>
                    )}
                  </motion.div>
                );
              })
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
