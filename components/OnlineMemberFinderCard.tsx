'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Disc3, Play, Radio, Search, Users } from 'lucide-react';
import { subscribeChosenCircle, subscribeOnlineDirectory } from '@/lib/firebase';
import {
  canAccessAdmin,
  canAccessChosenSpace,
  deriveChosenMemberStatus,
  formatRelativeLastSeen,
  searchChosenOnlineMembers,
  searchOnlineMembers,
  type ChosenMemberRecord,
  type OnlineDirectoryRecord,
  type UserRole,
} from '@/lib/rbac';

interface OnlineMemberFinderCardProps {
  userRole: UserRole;
  onPlayTrack?: (track: { title: string; artist: string; coverUrl?: string }) => void;
}

export function OnlineMemberFinderCard({
  userRole,
  onPlayTrack,
}: OnlineMemberFinderCardProps) {
  const isCreator = canAccessAdmin(userRole);
  const isAllowed = canAccessChosenSpace(userRole);

  const [allMembers, setAllMembers] = useState<OnlineDirectoryRecord[]>([]);
  const [chosenMembers, setChosenMembers] = useState<ChosenMemberRecord[]>([]);
  const [queryText, setQueryText] = useState('');
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 20_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!isAllowed) return;
    if (isCreator) {
      const unsub = subscribeOnlineDirectory(
        (list) => {
          setAllMembers(list);
          setLoaded(true);
        },
        () => {
          setLoaded(true);
        },
      );
      return () => unsub();
    }

    // Chosen Ones strictly search other live online Chosen Ones & Creator only
    const unsub = subscribeChosenCircle(
      (list) => {
        setChosenMembers(list);
        setLoaded(true);
      },
      () => {
        setLoaded(true);
      },
    );
    return () => unsub();
  }, [isAllowed, isCreator]);

  const creatorActiveAll = useMemo(
    () => (isCreator ? searchOnlineMembers(allMembers, '', nowTick) : []),
    [isCreator, allMembers, nowTick],
  );
  const creatorFiltered = useMemo(
    () => (isCreator ? searchOnlineMembers(allMembers, queryText, nowTick) : []),
    [isCreator, allMembers, queryText, nowTick],
  );

  const chosenActiveAll = useMemo(
    () => (!isCreator && isAllowed ? searchChosenOnlineMembers(chosenMembers, '', nowTick) : []),
    [isCreator, isAllowed, chosenMembers, nowTick],
  );
  const chosenFiltered = useMemo(
    () => (!isCreator && isAllowed ? searchChosenOnlineMembers(chosenMembers, queryText, nowTick) : []),
    [isCreator, isAllowed, chosenMembers, queryText, nowTick],
  );

  // Strictly hidden from general public / normal consumers
  if (!isAllowed) return null;

  const loading = !loaded;
  const liveCount = isCreator ? creatorActiveAll.length : chosenActiveAll.length;
  const resultCount = isCreator ? creatorFiltered.length : chosenFiltered.length;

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
            <span className="text-xs font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold">
              {liveCount} live
            </span>
          </div>
          <p className="text-xs text-[var(--kova-muted)]">
            {isCreator
              ? 'Creator view — search all active listeners across KOVA, including signed-in members, Chosen Ones, and not-logged-in guests.'
              : 'Chosen Ones exclusive — find which other Chosen Ones or the Creator are online right now.'}
          </p>
        </div>

        <div className="relative w-full sm:w-64 shrink-0">
          <Search className="w-3.5 h-3.5 text-[var(--kova-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder={
              isCreator
                ? 'Find any member, guest, or song...'
                : 'Find online Chosen One or song...'
            }
            aria-label="Find online member"
            data-testid="online-member-search-input"
            className="w-full h-9 pl-8.5 pr-3 rounded-xl bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)] outline-none text-xs text-[var(--kova-text)]"
          />
        </div>
      </div>

      {loading ? (
        <div className="p-6 text-center text-xs text-[var(--kova-muted)]">
          Scanning online members...
        </div>
      ) : resultCount === 0 ? (
        <div className="p-6 text-center text-xs text-[var(--kova-muted)]">
          {queryText.trim()
            ? `No online members matching "${queryText.trim()}" right now.`
            : isCreator
              ? 'No active sessions detected at this moment.'
              : 'No other Chosen Ones are online at this moment.'}
        </div>
      ) : isCreator ? (
        <div className="divide-y divide-[var(--kova-glass-border)] max-h-[340px] overflow-y-auto">
          {creatorFiltered.map((member) => (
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
      ) : (
        <div className="divide-y divide-[var(--kova-glass-border)] max-h-[340px] overflow-y-auto">
          {chosenFiltered.map((member) => {
            const derived = deriveChosenMemberStatus(member, nowTick);
            return (
              <div
                key={member.uid}
                className="px-5 sm:px-6 py-3 flex items-center justify-between gap-3 hover:bg-[var(--kova-glass-strong)]/60 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative shrink-0">
                    {derived.activeTrack?.coverUrl ? (
                      <img
                        src={derived.activeTrack.coverUrl}
                        alt={derived.activeTrack.title}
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
                        derived.isListening ? 'bg-[var(--kova-signal)]' : 'bg-emerald-500'
                      }`}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs sm:text-sm font-semibold text-[var(--kova-text)] truncate">
                        {member.displayName}
                      </span>
                      <span className="text-[10px] font-medium text-[var(--kova-signal-text)] shrink-0">
                        {member.badge}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--kova-muted)] truncate flex items-center gap-1.5">
                      {derived.isListening && derived.activeTrack ? (
                        <>
                          <Radio className="w-3 h-3 text-[var(--kova-signal)] shrink-0" />
                          <span className="truncate">
                            {derived.activeTrack.title}
                            {derived.activeTrack.artist ? ` · ${derived.activeTrack.artist}` : ''}
                          </span>
                        </>
                      ) : (
                        <span>
                          {derived.activityLabel} · {formatRelativeLastSeen(member.updatedAt, nowTick)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {derived.isListening && derived.activeTrack && onPlayTrack && (
                  <button
                    type="button"
                    onClick={() =>
                      onPlayTrack({
                        title: derived.activeTrack!.title,
                        artist: derived.activeTrack!.artist,
                        coverUrl: derived.activeTrack!.coverUrl,
                      })
                    }
                    title="Listen along"
                    className="h-8 px-3 rounded-lg border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)] text-[11px] font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
                  >
                    <Play className="w-3 h-3 fill-current text-[var(--kova-signal)]" />
                    Play
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
