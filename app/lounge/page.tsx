'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type { User } from 'firebase/auth';
import { ArrowLeft, Crown, Lock, LogIn } from 'lucide-react';
import {
  deleteLoungeMessage,
  sendLoungeMessage,
  signInWithGoogleVault,
  signOutVault,
  subscribeAuth,
  subscribeLoungeMessages,
  subscribeLoungeProfiles,
  upsertLoungeProfile,
} from '@/lib/firebase';
import type { LoungeMessageRecord, LoungeProfileRecord } from '@/lib/rbac';
import { VipLoungeView, type LocalNowPlayingSnapshot } from '@/components/VipLoungeView';

type LoungeGuardState = 'checking' | 'signed_out' | 'forbidden' | 'authorized';

interface VerifiedLoungeUser {
  uid: string;
  email: string;
  displayName: string;
  avatarUrl?: string | null;
  role: 'admin' | 'vip';
}

function readLocalNowPlaying(): LocalNowPlayingSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem('kova.lounge.nowPlaying');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalNowPlayingSnapshot;
    if (parsed && typeof parsed.title === 'string' && parsed.title.trim()) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export default function VipLoungePage() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [guardState, setGuardState] = useState<LoungeGuardState>('checking');
  const [verifiedMember, setVerifiedMember] = useState<VerifiedLoungeUser | null>(null);
  const [messages, setMessages] = useState<LoungeMessageRecord[]>([]);
  const [profiles, setProfiles] = useState<LoungeProfileRecord[]>([]);
  const [localNowPlaying, setLocalNowPlaying] = useState<LocalNowPlayingSnapshot | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    setLocalNowPlaying(readLocalNowPlaying());
  }, []);

  useEffect(() => {
    const unsub = subscribeAuth(async (nextUser) => {
      setAuthUser(nextUser);
      if (!nextUser) {
        setVerifiedMember(null);
        setGuardState('signed_out');
        return;
      }

      setGuardState('checking');
      try {
        const idToken = await nextUser.getIdToken();
        const res = await fetch('/api/lounge/access', {
          method: 'GET',
          headers: { Authorization: `Bearer ${idToken}` },
          cache: 'no-store',
        });

        if (res.status === 401) {
          setVerifiedMember(null);
          setGuardState('signed_out');
          return;
        }
        if (!res.ok) {
          setVerifiedMember(null);
          setGuardState('forbidden');
          return;
        }

        const data = (await res.json()) as {
          allowed: boolean;
          uid: string;
          email: string;
          displayName: string;
          avatarUrl?: string | null;
          role: 'admin' | 'vip';
        };

        if (!data.allowed) {
          setVerifiedMember(null);
          setGuardState('forbidden');
          return;
        }

        setVerifiedMember({
          uid: data.uid,
          email: data.email,
          displayName: data.displayName,
          avatarUrl: data.avatarUrl,
          role: data.role === 'admin' ? 'admin' : 'vip',
        });
        setGuardState('authorized');
      } catch {
        setVerifiedMember(null);
        setGuardState('forbidden');
      }
    });
    return unsub;
  }, []);

  // Attach real-time Firestore listeners ONLY after server-verified VIP/Admin authorization
  useEffect(() => {
    if (guardState !== 'authorized' || !verifiedMember) return;

    const unsubMsgs = subscribeLoungeMessages(setMessages);
    const unsubProfiles = subscribeLoungeProfiles(setProfiles);

    const snap = readLocalNowPlaying();
    setLocalNowPlaying(snap);

    void upsertLoungeProfile({
      uid: verifiedMember.uid,
      displayName: verifiedMember.displayName,
      avatarUrl: verifiedMember.avatarUrl || undefined,
      badge: verifiedMember.role === 'admin' ? 'Creator' : 'Special Consumer',
      statusText: snap?.title ? `Listening to ${snap.title}` : 'In the VIP Lounge',
      currentlyPlayingTitle: snap?.title,
      currentlyPlayingArtist: snap?.artist,
      currentlyPlayingCover: snap?.coverUrl,
      currentlyPlayingGenre: snap?.genre,
      topTrackTitle: snap?.topTrackTitle,
      topTrackArtist: snap?.topTrackArtist,
      topGenre: snap?.topGenre,
      totalMinutes: snap?.totalMinutes ?? 0,
      isOnline: true,
    });

    return () => {
      unsubMsgs();
      unsubProfiles();
    };
  }, [guardState, verifiedMember]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogleVault();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to complete sign-in.');
    }
  };

  if (guardState === 'checking') {
    return (
      <div className="min-h-screen bg-[var(--kova-bg)] text-[var(--kova-text)] flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm text-[var(--kova-muted)]">
          <span className="w-4 h-4 rounded-full border-2 border-[var(--kova-signal)] border-t-transparent animate-spin" />
          Checking lounge invitation…
        </div>
      </div>
    );
  }

  if (guardState === 'signed_out') {
    return (
      <div className="min-h-screen bg-[var(--kova-bg)] text-[var(--kova-text)] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-7 sm:p-8 shadow-sm text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-[var(--kova-signal)]/12 border border-[var(--kova-signal)]/30 flex items-center justify-center mx-auto">
            <Crown className="w-5 h-5 text-[var(--kova-signal)]" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold tracking-tight">VIP / Special Consumers Lounge</h1>
            <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
              This space is reserved for creator-approved Special Consumers. Sign in with your invited account to enter.
            </p>
          </div>
          {authError && (
            <p className="text-xs text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">
              {authError}
            </p>
          )}
          <div className="flex flex-col gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleSignIn}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-sm font-semibold hover:opacity-90 transition cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              Sign In to Verify Invite
            </button>
            <Link
              href="/"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-xs font-semibold text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to KOVA
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (guardState === 'forbidden' || !verifiedMember) {
    return (
      <div className="min-h-screen bg-[var(--kova-bg)] text-[var(--kova-text)] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-7 sm:p-8 shadow-sm text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-[var(--kova-glass)] border border-[var(--kova-glass-border)] flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5 text-[var(--kova-muted)]" />
          </div>
          <div className="space-y-1.5">
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-[var(--kova-muted)]">
              403 · Invite Required
            </div>
            <h1 className="text-lg font-bold tracking-tight">Special Consumer Access Only</h1>
            <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
              Your account ({authUser?.email || 'signed in'}) has not been granted VIP Lounge access by the creator yet.
            </p>
          </div>
          <div className="flex flex-col gap-2.5 pt-1">
            <Link
              href="/"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-sm font-semibold hover:opacity-90 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              Return to KOVA Player
            </Link>
            <button
              type="button"
              onClick={() => void signOutVault()}
              className="w-full px-4 py-2 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-xs font-semibold text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition cursor-pointer"
            >
              Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <VipLoungeView
      currentUser={verifiedMember}
      messages={messages}
      profiles={profiles}
      localNowPlaying={localNowPlaying}
      onSendMessage={async (text, attachNowPlaying) => {
        await sendLoungeMessage({
          authorUid: verifiedMember.uid,
          authorName: verifiedMember.displayName,
          authorAvatar: verifiedMember.avatarUrl,
          authorRole: verifiedMember.role,
          text,
          sharedTrack: attachNowPlaying && localNowPlaying ? localNowPlaying : null,
        });
      }}
      onDeleteMessage={async (messageId) => {
        await deleteLoungeMessage(messageId);
      }}
      onUpdateMyCard={async (updates) => {
        const existing = profiles.find((p) => p.uid === verifiedMember.uid);
        await upsertLoungeProfile({
          uid: verifiedMember.uid,
          displayName: verifiedMember.displayName,
          avatarUrl: verifiedMember.avatarUrl || undefined,
          badge: updates.badge,
          statusText: updates.statusText,
          currentlyPlayingTitle: localNowPlaying?.title || existing?.currentlyPlayingTitle,
          currentlyPlayingArtist: localNowPlaying?.artist || existing?.currentlyPlayingArtist,
          currentlyPlayingCover: localNowPlaying?.coverUrl || existing?.currentlyPlayingCover,
          currentlyPlayingGenre: localNowPlaying?.genre || existing?.currentlyPlayingGenre,
          topTrackTitle: updates.topTrackTitle,
          topTrackArtist: updates.topTrackArtist,
          topGenre: updates.topGenre,
          totalMinutes: localNowPlaying?.totalMinutes ?? existing?.totalMinutes ?? 0,
          isOnline: true,
        });
      }}
    />
  );
}
