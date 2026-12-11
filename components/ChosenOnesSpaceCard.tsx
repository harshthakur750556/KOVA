'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Crown, Disc3, Headphones, Play, Radio, Sparkles, Clock, Music2, Check } from 'lucide-react';
import {
  subscribeChosenCircle,
  upsertChosenMemberProfile,
} from '@/lib/firebase';
import {
  deriveChosenMemberStatus,
  type ChosenMemberRecord,
  type UserRole,
} from '@/lib/rbac';

interface ChosenOnesSpaceCardProps {
  currentUid: string | null;
  currentDisplayName: string;
  currentAvatarUrl?: string | null;
  userRole: UserRole;
  currentSection?: string;
  currentTrackTitle?: string;
  currentTrackArtist?: string;
  currentTrackCover?: string;
  currentTrackGenre?: string;
  topTrackTitle?: string;
  topTrackArtist?: string;
  topGenre?: string;
  totalMinutes: number;
  totalPlays: number;
  onPlaySharedTrack?: (track: { title: string; artist: string; coverUrl?: string; genre?: string }) => void;
}

function AvatarOrBadge({ name, avatarUrl, isCreator }: { name: string; avatarUrl?: string; isCreator: boolean }) {
  const [failed, setFailed] = useState(false);
  const initials = (name || 'C')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  if (avatarUrl && !failed) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-10 h-10 rounded-full object-cover border border-[var(--kova-glass-border)] shrink-0"
      />
    );
  }
  return (
    <div
      className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 border ${
        isCreator
          ? 'bg-[var(--kova-signal)]/15 border-[var(--kova-signal)]/40 text-[var(--kova-signal-text)]'
          : 'bg-[var(--kova-glass-strong)] border-[var(--kova-glass-border)] text-[var(--kova-text)]'
      }`}
    >
      {initials}
    </div>
  );
}

export function ChosenOnesSpaceCard({
  currentUid,
  currentDisplayName,
  currentAvatarUrl,
  userRole,
  currentSection = 'Settings',
  currentTrackTitle,
  currentTrackArtist,
  currentTrackCover,
  currentTrackGenre,
  topTrackTitle,
  topTrackArtist,
  topGenre,
  totalMinutes,
  totalPlays,
  onPlaySharedTrack,
}: ChosenOnesSpaceCardProps) {
  const [members, setMembers] = useState<ChosenMemberRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusInput, setStatusInput] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 20_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const unsub = subscribeChosenCircle(
      (list) => {
        setMembers(list);
        setLoading(false);
        if (currentUid) {
          const mine = list.find((m) => m.uid === currentUid);
          if (mine?.statusText) {
            setStatusInput((prev) => (prev ? prev : mine.statusText));
          }
        }
      },
      () => {
        setLoading(false);
      },
    );
    return () => unsub();
  }, [currentUid]);

  const sortedMembers = useMemo(() => {
    return [...members].sort((a, b) => {
      const sa = deriveChosenMemberStatus(a, nowTick);
      const sb = deriveChosenMemberStatus(b, nowTick);
      const rank = (s: ReturnType<typeof deriveChosenMemberStatus>) =>
        s.state === 'listening' ? 3 : s.isOnline ? 2 : 1;
      const diff = rank(sb) - rank(sa);
      if (diff !== 0) return diff;
      return Date.parse(b.updatedAt || '') - Date.parse(a.updatedAt || '');
    });
  }, [members, nowTick]);

  const onlineCount = useMemo(
    () => sortedMembers.filter((m) => deriveChosenMemberStatus(m, nowTick).isOnline).length,
    [sortedMembers, nowTick],
  );

  const handleSaveStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUid || savingStatus) return;
    setSavingStatus(true);
    try {
      await upsertChosenMemberProfile({
        uid: currentUid,
        displayName: currentDisplayName,
        avatarUrl: currentAvatarUrl || undefined,
        badge: userRole === 'admin' ? 'Creator' : 'Chosen One',
        statusText: statusInput.trim(),
        currentSection,
        currentlyPlayingTitle: currentTrackTitle,
        currentlyPlayingArtist: currentTrackArtist,
        currentlyPlayingCover: currentTrackCover,
        currentlyPlayingGenre: currentTrackGenre,
        topTrackTitle,
        topTrackArtist,
        topGenre,
        totalMinutes,
        totalPlays,
        isOnline: true,
      });
      setSavedFeedback(true);
      window.setTimeout(() => setSavedFeedback(false), 2000);
    } finally {
      setSavingStatus(false);
    }
  };

  return (
    <section
      data-testid="chosen-ones-shared-space"
      className="rounded-3xl border border-[var(--kova-signal)]/30 bg-[var(--kova-glass-strong)] backdrop-blur-2xl overflow-hidden shadow-[0_14px_40px_rgba(15,23,42,0.08)] dark:shadow-[0_18px_46px_rgba(0,0,0,0.36)]"
    >
      {/* Header */}
      <div className="px-5 sm:px-6 py-5 border-b border-[var(--kova-glass-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--kova-signal-text)]">
            <Crown className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
            <span>Special Feature · Private Circle</span>
          </div>
          <h2 className="text-lg font-semibold text-[var(--kova-text)]">
            Chosen Ones Shared Space
          </h2>
          <p className="text-xs text-[var(--kova-muted)]">
            Visible exclusively to the Creator and Chosen Ones — see live music, current activity, and listening stats in real time.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0 text-xs font-mono tabular-nums text-[var(--kova-muted)]">
          <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            {onlineCount} online
          </span>
          <span aria-hidden="true">·</span>
          <span>{sortedMembers.length} in circle</span>
        </div>
      </div>

      {/* Quick Status Updater for Current Chosen Member */}
      {currentUid && (
        <form
          onSubmit={(e) => void handleSaveStatus(e)}
          className="px-5 sm:px-6 py-3.5 border-b border-[var(--kova-glass-border)] bg-[var(--kova-glass)] flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
        >
          <input
            type="text"
            value={statusInput}
            onChange={(e) => setStatusInput(e.target.value)}
            maxLength={120}
            placeholder="Share a quick vibe or what you're working on with the circle..."
            className="flex-1 h-9 px-3.5 rounded-xl bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)] outline-none text-xs text-[var(--kova-text)]"
          />
          <button
            type="submit"
            disabled={savingStatus}
            className="h-9 px-4 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:brightness-105 disabled:opacity-60 transition cursor-pointer shrink-0 whitespace-nowrap"
          >
            {savedFeedback ? <Check className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
            {savedFeedback ? 'Updated' : savingStatus ? 'Saving...' : 'Update Status'}
          </button>
        </form>
      )}

      {/* Live Chosen Ones Grid */}
      <div className="p-5 sm:p-6">
        {loading ? (
          <div className="py-8 text-center text-xs text-[var(--kova-muted)]">
            Syncing Chosen Ones live activity...
          </div>
        ) : sortedMembers.length === 0 ? (
          <div className="py-8 text-center text-xs text-[var(--kova-muted)]">
            No circle activity synced yet. Play a track to appear live here.
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {sortedMembers.map((member) => {
              const status = deriveChosenMemberStatus(member, nowTick);
              const isCreator = member.badge.toLowerCase() === 'creator';
              const isMe = Boolean(currentUid && member.uid === currentUid);

              return (
                <div
                  key={member.uid}
                  className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)]/80 p-4 flex flex-col justify-between gap-3.5"
                >
                  {/* Member Identity + Live Status */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative shrink-0">
                        <AvatarOrBadge
                          name={member.displayName}
                          avatarUrl={member.avatarUrl}
                          isCreator={isCreator}
                        />
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[var(--kova-surface)] ${
                            status.state === 'listening'
                              ? 'bg-[var(--kova-signal)]'
                              : status.isOnline
                                ? 'bg-emerald-500'
                                : 'bg-[var(--kova-muted)]/50'
                          }`}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-[var(--kova-text)] truncate">
                            {member.displayName}
                          </span>
                          {isMe && (
                            <span className="text-[10px] font-medium text-[var(--kova-muted)]">(You)</span>
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--kova-muted)] flex items-center gap-1.5 truncate">
                          <span className={isCreator ? 'text-[var(--kova-signal-text)] font-semibold' : ''}>
                            {member.badge}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              status.state === 'listening'
                                ? 'text-[var(--kova-signal-text)] font-medium'
                                : status.isOnline
                                  ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                  : ''
                            }
                          >
                            {status.activityLabel}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Optional Status Note */}
                  {member.statusText && (
                    <p className="text-xs text-[var(--kova-text)]/85 bg-[var(--kova-glass)] rounded-xl px-3 py-2 border border-[var(--kova-glass-border)]">
                      {member.statusText}
                    </p>
                  )}

                  {/* Currently Listening Card */}
                  {status.activeTrack ? (
                    <div className="rounded-xl border border-[var(--kova-signal)]/25 bg-[var(--kova-signal)]/8 p-2.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {status.activeTrack.coverUrl ? (
                          <img
                            src={status.activeTrack.coverUrl}
                            alt={status.activeTrack.title}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-lg object-cover border border-[var(--kova-glass-border)] shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-lg bg-[var(--kova-glass-strong)] flex items-center justify-center shrink-0">
                            <Disc3 className="w-4 h-4 text-[var(--kova-signal)]" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--kova-signal-text)] flex items-center gap-1">
                            <Radio className="w-3 h-3" />
                            Listening Live
                          </div>
                          <div className="text-xs font-semibold text-[var(--kova-text)] truncate">
                            {status.activeTrack.title}
                          </div>
                          <div className="text-[11px] text-[var(--kova-muted)] truncate">
                            {status.activeTrack.artist}
                          </div>
                        </div>
                      </div>
                      {onPlaySharedTrack && (
                        <button
                          type="button"
                          onClick={() =>
                            onPlaySharedTrack({
                              title: status.activeTrack!.title,
                              artist: status.activeTrack!.artist,
                              coverUrl: status.activeTrack!.coverUrl,
                              genre: status.activeTrack!.genre,
                            })
                          }
                          title="Listen to this song"
                          className="w-8 h-8 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] flex items-center justify-center shrink-0 hover:brightness-105 active:scale-95 transition cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] px-3 py-2 flex items-center gap-2 text-xs text-[var(--kova-muted)]">
                      <Headphones className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {status.isOnline
                          ? member.currentSection
                            ? `Exploring ${member.currentSection}`
                            : 'Active in KOVA Studio'
                          : 'Not playing music right now'}
                      </span>
                    </div>
                  )}

                  {/* Member Listening Stats Strip */}
                  <div className="pt-2.5 border-t border-[var(--kova-glass-border)] grid grid-cols-3 gap-2 text-[11px]">
                    <div className="min-w-0">
                      <div className="text-[var(--kova-muted)] flex items-center gap-1">
                        <Clock className="w-3 h-3 shrink-0" />
                        Time
                      </div>
                      <div className="font-mono font-semibold tabular-nums text-[var(--kova-text)] truncate">
                        {member.totalMinutes}m
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[var(--kova-muted)] flex items-center gap-1">
                        <Music2 className="w-3 h-3 shrink-0" />
                        Top Genre
                      </div>
                      <div className="font-medium text-[var(--kova-text)] truncate">
                        {member.topGenre || '—'}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[var(--kova-muted)]">Top Track</div>
                      <div className="font-medium text-[var(--kova-text)] truncate" title={member.topTrackTitle || ''}>
                        {member.topTrackTitle || '—'}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
