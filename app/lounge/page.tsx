'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { User } from 'firebase/auth';
import { ArrowLeft, Crown, Lock, Loader2, LogIn, Moon, Sun } from 'lucide-react';
import {
  deleteLoungeMessage,
  markLoungeProfileOffline,
  sendLoungeMessage,
  signInWithGoogleVault,
  subscribeAuth,
  subscribeLoungeMessages,
  subscribeLoungeProfiles,
  subscribeMyEffectiveRole,
  upsertLoungeProfile,
  type VerifiedRoleResponse,
} from '@/lib/firebase';
import {
  canAccessVipLounge,
  LOUNGE_ONLINE_WINDOW_MS,
  type LoungeMessageRecord,
  type LoungeProfileRecord,
} from '@/lib/rbac';
import { VipLoungeView, type ActiveTrackSnapshot } from '@/components/VipLoungeView';
import { KovaLogo } from '@/components/KovaLogo';

const STORAGE_THEME_KEY = 'kova_theme_v2';

function readFreshNowPlayingFromStorage(): ActiveTrackSnapshot | null {
  try {
    const raw = window.localStorage.getItem('kova.lounge.nowPlaying');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveTrackSnapshot;
    if (!parsed || !parsed.title || !parsed.isPlaying) return null;
    const updatedMs = parsed.updatedAt ? Date.parse(parsed.updatedAt) : NaN;
    if (!Number.isFinite(updatedMs) || Date.now() - updatedMs > LOUNGE_ONLINE_WINDOW_MS) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export default function VipLoungePage() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [roleInfo, setRoleInfo] = useState<VerifiedRoleResponse | null>(null);
  const [profiles, setProfiles] = useState<LoungeProfileRecord[]>([]);
  const [messages, setMessages] = useState<LoungeMessageRecord[]>([]);
  const [activeTrack, setActiveTrack] = useState<ActiveTrackSnapshot | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'light';
    try {
      return window.localStorage.getItem(STORAGE_THEME_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const noteRef = useRef<string>('');
  const activeTrackRef = useRef<ActiveTrackSnapshot | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.classList.toggle('dark', next === 'dark');
      try {
        window.localStorage.setItem(STORAGE_THEME_KEY, next);
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  // Auth + real-time role listener (instantly locks if creator revokes VIP access)
  useEffect(() => {
    let unsubRole: (() => void) | null = null;
    const unsubAuth = subscribeAuth((u) => {
      setUser(u);
      setAuthReady(true);
      if (unsubRole) {
        unsubRole();
        unsubRole = null;
      }
      if (!u) {
        setRoleInfo(null);
        setProfiles([]);
        setMessages([]);
        return;
      }
      unsubRole = subscribeMyEffectiveRole(u, (info) => {
        setRoleInfo(info);
      });
    });

    return () => {
      unsubAuth();
      if (unsubRole) unsubRole();
    };
  }, []);

  const hasAccess = Boolean(user && roleInfo && canAccessVipLounge(roleInfo.role));

  // Real-time Firestore Lounge streams + truthful presence heartbeat + cross-tab playback sync
  useEffect(() => {
    if (!hasAccess || !user || !roleInfo) return;

    const displayName = user.displayName || user.email?.split('@')[0] || 'VIP Member';
    const badge = roleInfo.role === 'admin' ? 'Creator' : 'VIP Member';

    const syncOwnPresence = (online: boolean) => {
      const track = online ? readFreshNowPlayingFromStorage() : null;
      activeTrackRef.current = track;
      setActiveTrack(track);
      void upsertLoungeProfile({
        uid: user.uid,
        displayName,
        avatarUrl: user.photoURL || undefined,
        badge,
        statusText: noteRef.current,
        currentlyPlayingTitle: track?.title || '',
        currentlyPlayingArtist: track?.artist || '',
        currentlyPlayingCover: track?.coverUrl || '',
        currentlyPlayingGenre: track?.genre || '',
        totalMinutes: 0,
        isOnline: online,
      });
    };

    syncOwnPresence(true);

    const unsubProfiles = subscribeLoungeProfiles((nextProfiles) => {
      setProfiles(nextProfiles);
      const mine = nextProfiles.find((p) => p.uid === user.uid);
      if (mine && typeof mine.statusText === 'string') {
        noteRef.current = mine.statusText;
      }
    });
    const unsubMessages = subscribeLoungeMessages(setMessages);

    const heartbeat = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        syncOwnPresence(true);
      }
    }, 45_000);

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'kova.lounge.nowPlaying') {
        syncOwnPresence(true);
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncOwnPresence(true);
      }
    };
    const onLeave = () => {
      void markLoungeProfileOffline(user.uid);
    };

    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onLeave);

    return () => {
      window.clearInterval(heartbeat);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onLeave);
      unsubProfiles();
      unsubMessages();
      void markLoungeProfileOffline(user.uid);
    };
  }, [hasAccess, user, roleInfo]);

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogleVault();
    } finally {
      setSigningIn(false);
    }
  };

  if (!authReady || (user && !roleInfo)) {
    return (
      <div className="min-h-dvh bg-[var(--kova-bg)] text-[var(--kova-text)] flex flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="w-6 h-6 text-[var(--kova-signal)] animate-spin" />
        <p className="text-xs text-[var(--kova-muted)]">Syncing Kova VIP Lounge...</p>
      </div>
    );
  }

  if (!user || !hasAccess) {
    return (
      <div className="relative min-h-dvh bg-[var(--kova-bg)] text-[var(--kova-text)] flex flex-col overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden z-0">
          <div
            className="absolute -top-32 -left-24 w-[480px] h-[480px] rounded-full blur-3xl opacity-70"
            style={{ background: 'radial-gradient(circle, var(--kova-glow-a), transparent 70%)' }}
          />
          <div
            className="absolute -bottom-32 -right-24 w-[480px] h-[480px] rounded-full blur-3xl opacity-60"
            style={{ background: 'radial-gradient(circle, var(--kova-glow-b), transparent 70%)' }}
          />
        </div>

        <header className="relative z-10 h-15 px-4 sm:px-6 border-b border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="h-9 px-3 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] text-xs font-medium inline-flex items-center gap-1.5 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Player
            </Link>
            <div className="flex items-center gap-2">
              <KovaLogo size={20} className="text-[var(--kova-text)]" />
              <span
                data-testid="lounge-brand-wordmark"
                className="font-calligraphy text-[26px] leading-none pt-0.5"
              >
                Kova
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="w-9 h-9 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] flex items-center justify-center cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </header>

        <main className="relative z-10 flex-1 flex items-center justify-center p-6">
          <div
            data-testid="lounge-access-gate"
            className="w-full max-w-md rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl p-8 text-center space-y-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] dark:shadow-[0_24px_60px_rgba(0,0,0,0.4)]"
          >
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--kova-signal)]/12 border border-[var(--kova-signal)]/25 flex items-center justify-center">
              {user ? (
                <Lock className="w-6 h-6 text-[var(--kova-signal)]" />
              ) : (
                <Crown className="w-6 h-6 text-[var(--kova-signal)]" />
              )}
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--kova-signal-text)]">
                Members Only
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-[var(--kova-text)]">
                {user ? 'VIP Invite Required' : 'Sign in to VIP Lounge'}
              </h1>
              <p className="text-xs sm:text-sm text-[var(--kova-muted)] leading-relaxed">
                {user
                  ? `${user.email || 'Your account'} is not currently on the VIP Lounge guest list. Ask xeno to invite your email from the Admin Console.`
                  : 'Sign in with your invited Google account to join real-time listening sessions and member chat.'}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
              {!user && (
                <button
                  type="button"
                  onClick={() => void handleSignIn()}
                  disabled={signingIn}
                  className="w-full sm:w-auto h-11 px-6 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-[0_8px_22px_var(--kova-glow-a)] text-xs font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 transition cursor-pointer"
                >
                  {signingIn ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                  Continue with Google
                </button>
              )}
              <Link
                href="/"
                className="w-full sm:w-auto h-11 px-6 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] text-xs font-semibold inline-flex items-center justify-center transition"
              >
                Return to Kova
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <VipLoungeView
      currentUid={user.uid}
      currentName={user.displayName || user.email?.split('@')[0] || 'VIP Member'}
      currentRole={roleInfo!.role}
      theme={theme}
      onToggleTheme={toggleTheme}
      profiles={profiles}
      messages={messages}
      activeTrack={activeTrack}
      onSendMessage={async (text, includeCurrentTrack) => {
        const track = includeCurrentTrack ? activeTrackRef.current : null;
        await sendLoungeMessage({
          authorUid: user.uid,
          authorName: user.displayName || user.email?.split('@')[0] || 'VIP Member',
          authorAvatar: user.photoURL,
          authorRole: roleInfo!.role === 'admin' ? 'admin' : 'vip',
          text,
          sharedTrack: track
            ? {
                title: track.title,
                artist: track.artist,
                album: track.album,
                coverUrl: track.coverUrl,
                genre: track.genre,
              }
            : null,
        });
      }}
      onDeleteMessage={async (messageId) => {
        await deleteLoungeMessage(messageId);
      }}
      onUpdateStatusText={async (statusText) => {
        noteRef.current = statusText;
        const track = activeTrackRef.current;
        await upsertLoungeProfile({
          uid: user.uid,
          displayName: user.displayName || user.email?.split('@')[0] || 'VIP Member',
          avatarUrl: user.photoURL || undefined,
          badge: roleInfo!.role === 'admin' ? 'Creator' : 'VIP Member',
          statusText,
          currentlyPlayingTitle: track?.title || '',
          currentlyPlayingArtist: track?.artist || '',
          currentlyPlayingCover: track?.coverUrl || '',
          currentlyPlayingGenre: track?.genre || '',
          totalMinutes: 0,
          isOnline: true,
        });
      }}
    />
  );
}
