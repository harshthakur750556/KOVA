'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { User } from 'firebase/auth';
import {
  ArrowUpRight,
  Crown,
  Disc3,
  Loader2,
  Lock,
  LogIn,
  MessageSquare,
  Moon,
  Radio,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  deleteLoungeMessage,
  markLoungeProfileOffline,
  processAuthRedirectResult,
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
import { getMoodTheme, getSeasonDisplayName } from '@/lib/atmosphere';
import { useKovaThemeSync } from '@/hooks/use-kova-theme';
import { VipLoungeView, type ActiveTrackSnapshot } from '@/components/VipLoungeView';
import { KovaLogo } from '@/components/KovaLogo';
import { KovaAmbientBackdrop } from '@/components/SeasonalAtmosphere';
import { ScrollReveal } from '@/components/ScrollReveal';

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
  const { theme, toggleTheme, seasonMode, setSeasonMode, activeSeason, moodTheme, uiSkin } = useKovaThemeSync();
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [roleInfo, setRoleInfo] = useState<VerifiedRoleResponse | null>(null);
  const [profiles, setProfiles] = useState<LoungeProfileRecord[]>([]);
  const [messages, setMessages] = useState<LoungeMessageRecord[]>([]);
  const [activeTrack, setActiveTrack] = useState<ActiveTrackSnapshot | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const noteRef = useRef<string>('');
  const activeTrackRef = useRef<ActiveTrackSnapshot | null>(null);

  const moodDef = getMoodTheme(moodTheme);
  const seasonLabel = getSeasonDisplayName(activeSeason);

  useEffect(() => {
    void processAuthRedirectResult();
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
    setAuthError(null);
    try {
      await signInWithGoogleVault();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
    } finally {
      setSigningIn(false);
    }
  };

  if (!authReady || (user && !roleInfo)) {
    return (
      <div
        data-skin={uiSkin}
        data-mood={moodTheme}
        data-season={activeSeason ?? 'none'}
        className="relative min-h-dvh bg-[var(--kova-bg)] text-[var(--kova-text)] flex flex-col items-center justify-center gap-3 p-6 overflow-hidden"
      >
        <KovaAmbientBackdrop season={activeSeason} theme={theme} skinId={uiSkin} />
        <div className="relative z-10 flex flex-col items-center gap-3">
          <Loader2 className="w-6 h-6 text-[var(--kova-signal)] animate-spin" />
          <p className="text-xs text-[var(--kova-muted)]">Syncing Kova VIP Lounge...</p>
        </div>
      </div>
    );
  }

  if (!user || !hasAccess) {
    return (
      <div
        data-skin={uiSkin}
        data-mood={moodTheme}
        data-season={activeSeason ?? 'none'}
        className="relative min-h-dvh bg-[var(--kova-bg)] text-[var(--kova-text)] flex flex-col overflow-x-hidden"
      >
        <KovaAmbientBackdrop season={activeSeason} theme={theme} skinId={uiSkin} />

        {/* Clean 3-Zone Frosted Studio Header */}
        <header className="relative z-20 h-14 px-4 sm:px-8 border-b border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl flex items-center justify-between gap-8">
          <Link
            href="/"
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <KovaLogo size={22} className="text-[var(--kova-text)] shrink-0" />
            <span
              data-testid="lounge-brand-wordmark"
              className="font-calligraphy text-[28px] leading-none pt-0.5 text-[var(--kova-text)]"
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
            <Link href="/admin" className="hover:text-[var(--kova-text)] transition whitespace-nowrap shrink-0">
              Creator Console
            </Link>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              data-testid="lounge-theme-toggle"
              className="w-9 h-9 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] flex items-center justify-center text-[var(--kova-text)] transition cursor-pointer shrink-0"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <Link
              href="/"
              className="h-9 px-4 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
            >
              Open Player
              <ArrowUpRight className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
            </Link>
          </div>
        </header>

        {/* Full-Presence Split VIP Lounge Gate */}
        <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-8 py-10">
          <ScrollReveal immediate y={16} className="w-full max-w-5xl">
            <div
              data-testid="lounge-access-gate"
              className="w-full rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl overflow-hidden shadow-[0_20px_60px_rgba(15,23,42,0.08)] dark:shadow-[0_28px_72px_rgba(0,0,0,0.45)] grid lg:grid-cols-12 items-stretch"
            >
            {/* Left Primary Invitation Column */}
            <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-between gap-8">
              <div className="space-y-5">
                <div className="flex items-center gap-2 text-xs text-[var(--kova-signal-text)] font-medium">
                  <Crown className="w-4 h-4 text-[var(--kova-signal)] shrink-0" />
                  <span>Invite-Only Listening Room</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[var(--kova-muted)]">{seasonLabel}</span>
                </div>

                <div className="space-y-3">
                  <h1 className="font-shoulders text-4xl sm:text-5xl tracking-tight text-[var(--kova-text)] leading-[0.98] text-balance">
                    {user ? 'VIP Guest List Required' : 'Kova VIP Lounge'}
                  </h1>
                  <p className="text-sm text-[var(--kova-muted)] leading-relaxed max-w-lg">
                    {user
                      ? `${user.email || 'Your account'} is not currently on the VIP Lounge guest list. Ask xeno to invite your email from the Creator Console.`
                      : 'Sign in with your invited Google account to see what members are spinning in real time, share tracks directly into the player, and chat in the studio room.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {!user && (
                    <button
                      type="button"
                      onClick={() => void handleSignIn()}
                      disabled={signingIn}
                      data-testid="lounge-signin-btn"
                      className="h-11 px-6 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-[0_10px_24px_var(--kova-glow-a)] text-xs font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {signingIn ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <LogIn className="w-4 h-4" />
                      )}
                      Continue with Google
                    </button>
                  )}
                  <Link
                    href="/"
                    className="h-11 px-6 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] text-xs font-semibold text-[var(--kova-text)] inline-flex items-center justify-center transition whitespace-nowrap shrink-0"
                  >
                    Return to Player
                  </Link>
                </div>
                {authError && (
                  <div className="rounded-2xl border border-rose-500/25 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                    {authError}
                  </div>
                )}
              </div>

              <div className="pt-5 border-t border-[var(--kova-glass-border)] flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--kova-muted)]">
                <span>Live Track Presence</span>
                <span aria-hidden="true">·</span>
                <span>One-Click Song Sharing</span>
                <span aria-hidden="true">·</span>
                <span>{moodDef.name}</span>
              </div>
            </div>

            {/* Right Architectural Lounge Preview Column */}
            <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)]/55 p-7 sm:p-9 flex flex-col justify-between gap-6">
              <div className="flex items-center justify-between text-xs text-[var(--kova-muted)]">
                <span className="font-medium text-[var(--kova-text)]">Inside the Lounge</span>
                <span className="font-mono text-[11px]">{moodDef.name}</span>
              </div>

              <div className="divide-y divide-[var(--kova-glass-border)]">
                {[
                  {
                    icon: Radio,
                    title: 'Real-Time Now Playing',
                    desc: 'Automatically broadcasts your active Kova track to invited members.',
                  },
                  {
                    icon: Disc3,
                    title: 'Instant Track Handoff',
                    desc: 'Open any shared song straight into the Kova audio engine.',
                  },
                  {
                    icon: MessageSquare,
                    title: 'Synced Studio Chat',
                    desc: 'Drop notes, custom status lines, and track recommendations live.',
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.title} className="py-3.5 first:pt-0 last:pb-0 flex items-start gap-3">
                      <div className="w-8 h-8 rounded-xl bg-[var(--kova-signal)]/12 text-[var(--kova-signal)] flex items-center justify-center shrink-0 mt-0.5">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--kova-text)]">{item.title}</div>
                        <p className="text-xs text-[var(--kova-muted)] leading-relaxed mt-0.5">{item.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between text-[11px] text-[var(--kova-muted)] pt-3 border-t border-[var(--kova-glass-border)]">
                <span className="inline-flex items-center gap-1.5">
                  {user ? <Lock className="w-3.5 h-3.5 text-[var(--kova-signal)]" /> : <Sparkles className="w-3.5 h-3.5 text-[var(--kova-signal)]" />}
                  {user ? 'Not on guest list' : 'Invitation required'}
                </span>
                <Link
                  href="/admin"
                  className="text-[var(--kova-signal-text)] hover:underline font-medium whitespace-nowrap"
                >
                  Creator Console
                </Link>
              </div>
            </div>
            </div>
          </ScrollReveal>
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
      seasonMode={seasonMode}
      onChangeSeasonMode={setSeasonMode}
      activeSeason={activeSeason}
      moodTheme={moodTheme}
      uiSkin={uiSkin}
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
