'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Disc3, Play, Radio, Search, Users, LogIn } from 'lucide-react';
import { subscribeOnlineDirectory } from '@/lib/firebase';
import {
  formatRelativeLastSeen,
  searchOnlineMembers,
  type OnlineDirectoryRecord,
} from '@/lib/rbac';

interface OnlineMemberFinderCardProps {
  isSignedIn: boolean;
  onOpenCloudSync: () => void;
  onPlayTrack?: (track: { title: string; artist: string; coverUrl?: string }) => void;
}

export function OnlineMemberFinderCard({
  isSignedIn,
  onOpenCloudSync,
  onPlayTrack,
}: OnlineMemberFinderCardProps) {
  const [members, setMembers] = useState<OnlineDirectoryRecord[]>([]);
  const [queryText, setQueryText] = useState('');
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [loadedSignedIn, setLoadedSignedIn] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 20_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!isSignedIn) {
      return;
    }
    const unsub = subscribeOnlineDirectory(
      (list) => {
        setMembers(list);
        setLoadedSignedIn(true);
      },
      () => {
        setLoadedSignedIn(true);
      },
    );
    return () => {
      unsub();
    };
  }, [isSignedIn]);

  const loading = isSignedIn && !loadedSignedIn;
  const visibleMembers = useMemo(() => (isSignedIn ? members : []), [isSignedIn, members]);
  const activeAll = useMemo(() => searchOnlineMembers(visibleMembers, '', nowTick), [visibleMembers, nowTick]);
  const filtered = useMemo(
    () => searchOnlineMembers(visibleMembers, queryText, nowTick),
    [visibleMembers, queryText, nowTick],
  );

  return (
    <section
      data-testid="online-member-finder"
      className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] backdrop-blur-xl overflow-hidden"
    >
      <div className="px-5 sm:px-6 py-4 border-b border-[var(--kova-glass-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[var(--kova-signal)] shrink-0" />
            <h2 className="text-base font-semibold text-[var(--kova-text)]">
              Find Online Members
            </h2>
            {isSignedIn && (
              <span className="text-xs font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold">
                {activeAll.length} live
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--kova-muted)]">
            Search active listeners across KOVA by name, current song, or section.
          </p>
        </div>

        {isSignedIn && (
          <div className="relative w-full sm:w-64 shrink-0">
            <Search className="w-3.5 h-3.5 text-[var(--kova-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Find member by name or song..."
              aria-label="Find online member"
              data-testid="online-member-search-input"
              className="w-full h-9 pl-8.5 pr-3 rounded-xl bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)] outline-none text-xs text-[var(--kova-text)]"
            />
          </div>
        )}
      </div>

      {!isSignedIn ? (
        <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-xs text-[var(--kova-muted)]">
            Sign in with your Google account in Cloud Sync to search and see who is currently online in KOVA.
          </p>
          <button
            type="button"
            onClick={onOpenCloudSync}
            className="h-9 px-4 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:brightness-105 transition cursor-pointer shrink-0 whitespace-nowrap"
          >
            <LogIn className="w-3.5 h-3.5" />
            Sign In to Search
          </button>
        </div>
      ) : loading ? (
        <div className="p-6 text-center text-xs text-[var(--kova-muted)]">
          Scanning online members...
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-6 text-center text-xs text-[var(--kova-muted)]">
          {queryText.trim()
            ? `No online members matching "${queryText.trim()}" right now.`
            : 'No other members online at this moment.'}
        </div>
      ) : (
        <div className="divide-y divide-[var(--kova-glass-border)] max-h-[340px] overflow-y-auto">
          {filtered.map((member) => (
            <div
              key={member.sessionId}
              className="px-5 sm:px-6 py-3 flex items-center justify-between gap-3 hover:bg-[var(--kova-glass-strong)]/60 transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative shrink-0">
                  {member.trackCoverUrl ? (
                    <img
                      src={member.trackCoverUrl}
                      alt={member.trackTitle || member.displayName}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 rounded-lg object-cover border border-[var(--kova-glass-border)]"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-lg bg-[var(--kova-glass-strong)] border border-[var(--kova-glass-border)] flex items-center justify-center">
                      <Disc3 className="w-4 h-4 text-[var(--kova-signal)]" />
                    </div>
                  )}
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[var(--kova-surface)] ${
                      member.status === 'listening' ? 'bg-[var(--kova-signal)]' : 'bg-emerald-500'
                    }`}
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs sm:text-sm font-semibold text-[var(--kova-text)] truncate">
                      {member.displayName}
                    </span>
                    <span className="text-[10px] font-medium text-[var(--kova-muted)] shrink-0">
                      {member.roleBadge}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--kova-muted)] truncate flex items-center gap-1.5">
                    {member.status === 'listening' && member.trackTitle ? (
                      <>
                        <Radio className="w-3 h-3 text-[var(--kova-signal)] shrink-0" />
                        <span className="truncate">
                          {member.trackTitle}
                          {member.trackArtist ? ` · ${member.trackArtist}` : ''}
                        </span>
                      </>
                    ) : (
                      <span>
                        {member.currentSection ? `In ${member.currentSection}` : 'Online now'} ·{' '}
                        {formatRelativeLastSeen(member.lastSeenAt, nowTick)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {member.status === 'listening' && member.trackTitle && onPlayTrack && (
                <button
                  type="button"
                  onClick={() =>
                    onPlayTrack({
                      title: member.trackTitle!,
                      artist: member.trackArtist || 'Unknown Artist',
                      coverUrl: member.trackCoverUrl,
                    })
                  }
                  title="Play this song"
                  className="h-8 px-3 rounded-lg border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)] text-[11px] font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
                >
                  <Play className="w-3 h-3 fill-current text-[var(--kova-signal)]" />
                  Play
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
