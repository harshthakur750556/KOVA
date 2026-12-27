'use client';

import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  HardDrive,
  KeyRound,
  Laptop,
  ListMusic,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { formatBytes } from '@/lib/audio-utils';
import type { AppRuntimeKind } from '@/lib/platform-env';
import type { Playlist, Track } from '@/lib/types';
import { RevealItem, ScrollReveal } from './ScrollReveal';

interface CloudSyncPanelProps {
  user: User | null;
  cloudConnected: boolean;
  tracks: Track[];
  playlists: Playlist[];
  offlineBytes: number;
  showSessionCard?: boolean;
  appRuntimeKind?: AppRuntimeKind;
  onOpenInAppSignIn?: () => void;
  onSignIn: () => Promise<void> | void;
  onSignInWithToken?: (token: string) => Promise<void> | void;
  onSignOut: () => void;
  onForceSync: () => void;
}

function detectCurrentSessionDevice(): { label: string; platform: string; isMobile: boolean } {
  if (typeof navigator === 'undefined') {
    return { label: 'Current Browser Session', platform: 'Web App', isMobile: false };
  }
  const ua = navigator.userAgent || '';
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const os = /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/i.test(ua)
      ? 'iOS'
      : /Windows/i.test(ua)
        ? 'Windows'
        : /Mac OS X|Macintosh/i.test(ua)
          ? 'macOS'
          : /Linux/i.test(ua)
            ? 'Linux'
            : 'Desktop';
  const browser = /Edg\//i.test(ua)
    ? 'Microsoft Edge'
    : /Firefox\//i.test(ua)
      ? 'Firefox'
      : /Chrome\//i.test(ua)
        ? 'Chrome'
        : /Safari\//i.test(ua)
          ? 'Safari'
          : 'Web Browser';

  return {
    label: `${browser} on ${os}`,
    platform: isMobile ? 'Mobile Web' : 'Desktop Web',
    isMobile,
  };
}

export function CloudSyncPanel({
  user,
  cloudConnected,
  tracks,
  playlists,
  offlineBytes,
  showSessionCard = true,
  appRuntimeKind = 'web',
  onOpenInAppSignIn,
  onSignIn,
  onSignInWithToken,
  onSignOut,
  onForceSync,
}: CloudSyncPanelProps) {
  const [syncingNow, setSyncingNow] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showTokenInput, setShowTokenInput] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const currentDevice = useMemo(() => detectCurrentSessionDevice(), []);
  const offlineCount = useMemo(() => tracks.filter((t) => t.offlineCached).length, [tracks]);
  const isInstalledApp = appRuntimeKind === 'desktop_app' || appRuntimeKind === 'mobile_app' || appRuntimeKind === 'pwa';

  const handleManualSync = () => {
    if (!user) return;
    setSyncingNow(true);
    onForceSync();
    window.setTimeout(() => {
      setSyncingNow(false);
      setLastSyncedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    }, 550);
  };

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await onSignIn();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
      if (isInstalledApp) {
        setShowTokenInput(true);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleTokenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSignInWithToken || !tokenInput.trim()) return;
    setSigningIn(true);
    setAuthError(null);
    try {
      await onSignInWithToken(tokenInput.trim());
      setTokenInput('');
      setShowTokenInput(false);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Invalid sign-in token.');
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="space-y-7 max-w-4xl" data-testid="cloud-sync-panel">
      <ScrollReveal as="header" immediate y={10} className="space-y-1.5 border-b border-[var(--kova-line)] pb-5">
        <div className="text-xs font-medium text-[var(--kova-signal-text)]">Account &amp; Sync</div>
        <h1 className="font-editorial text-[36px] sm:text-[44px] font-normal tracking-[-0.025em] text-[var(--kova-text)] leading-none">
          Cloud Sync
        </h1>
        <p className="text-sm text-[var(--kova-muted)] max-w-2xl">
          Sign in directly inside KOVA with Email &amp; Password or Google to back up and synchronize your playlists, likes, and listening preferences across sessions.
        </p>
      </ScrollReveal>

      {/* Real Account & Sync Status Card */}
      <ScrollReveal as="section" immediate y={14} delay={0.04} className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Account avatar'}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-2xl object-cover border border-[var(--kova-glass-border)] shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-2xl bg-[var(--kova-signal)]/12 border border-[var(--kova-signal)]/25 flex items-center justify-center shrink-0">
                {user ? (
                  <Cloud className="w-5 h-5 text-[var(--kova-signal)]" />
                ) : (
                  <CloudOff className="w-5 h-5 text-[var(--kova-muted)]" />
                )}
              </div>
            )}

            <div className="min-w-0 space-y-0.5">
              <div className="text-base font-semibold text-[var(--kova-text)] truncate">
                {user ? user.displayName || user.email || 'Signed In' : 'Not Signed In'}
              </div>
              <div className="text-xs text-[var(--kova-muted)] truncate">
                {user
                  ? user.email || 'Cloud Sync connected'
                  : cloudConnected
                    ? 'Sign in directly inside KOVA — no external browser redirect required.'
                    : 'Using local device storage until you connect your KOVA account.'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={handleManualSync}
                  disabled={syncingNow}
                  className="h-10 px-4 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105 transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingNow ? 'animate-spin' : ''}`} />
                  {syncingNow ? 'Syncing…' : 'Sync Now'}
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="h-10 px-3.5 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] text-xs font-semibold text-[var(--kova-muted)] hover:text-[var(--kova-text)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </>
            ) : (
              <>
                {onOpenInAppSignIn && (
                  <button
                    type="button"
                    data-testid="cloud-open-inapp-signin-btn"
                    onClick={onOpenInAppSignIn}
                    className="h-10 px-4 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-2 hover:brightness-105 transition cursor-pointer whitespace-nowrap"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    In-App Sign In
                  </button>
                )}
                <button
                  type="button"
                  data-testid="cloud-signin-btn"
                  disabled={signingIn}
                  onClick={() => void handleGoogleSignIn()}
                  className={`h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition cursor-pointer disabled:opacity-60 whitespace-nowrap ${
                    onOpenInAppSignIn
                      ? 'border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-[var(--kova-text)] hover:border-[var(--kova-signal)]'
                      : 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)] hover:brightness-105'
                  }`}
                >
                  {signingIn ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <LogIn className="w-3.5 h-3.5" />
                  )}
                  {signingIn ? 'Signing in…' : 'Google (In-App)'}
                </button>
              </>
            )}
          </div>
        </div>

        {authError && (
          <div className="rounded-2xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
            {authError}
          </div>
        )}

        {!user && isInstalledApp && onSignInWithToken && (
          <div className="pt-3 border-t border-[var(--kova-line)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-[var(--kova-muted)]">
                Browser completed login without returning?
              </span>
              <button
                type="button"
                onClick={() => setShowTokenInput((v) => !v)}
                className="text-xs font-semibold text-[var(--kova-signal-text)] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {showTokenInput ? 'Hide Token Box' : 'Paste Sign-In Token'}
              </button>
            </div>

            {showTokenInput && (
              <form onSubmit={(e) => void handleTokenSubmit(e)} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="Paste kova_auth_v1... token copied from login page"
                  className="flex-1 h-10 px-3.5 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[var(--kova-signal)] outline-none font-mono text-xs text-[var(--kova-text)]"
                />
                <button
                  type="submit"
                  disabled={signingIn || !tokenInput.trim()}
                  className="h-10 px-4 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold hover:brightness-105 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  Complete Sign-In
                </button>
              </form>
            )}
          </div>
        )}

        {lastSyncedAt && user && (
          <div className="pt-3 border-t border-[var(--kova-line)] flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Library synced to your private cloud account at {lastSyncedAt}.</span>
          </div>
        )}
      </ScrollReveal>

      {/* Session Card (Website Only) & Synced Library Summary */}
      <section className={`grid gap-4 ${showSessionCard ? 'sm:grid-cols-2' : 'grid-cols-1'}`}>
        {showSessionCard && (
          <RevealItem
            index={0}
            immediate
            data-testid="cloud-session-card"
            className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--kova-text)]">
                {currentDevice.isMobile ? (
                  <Smartphone className="w-4 h-4 text-[var(--kova-signal)]" />
                ) : (
                  <Laptop className="w-4 h-4 text-[var(--kova-signal)]" />
                )}
                <span>This Session</span>
              </div>
              <span className="text-[11px] font-medium text-[var(--kova-muted)]">
                {currentDevice.platform}
              </span>
            </div>
            <div className="text-sm font-semibold text-[var(--kova-text)]">{currentDevice.label}</div>
            <div className="pt-2 border-t border-[var(--kova-line)] flex items-center justify-between text-xs text-[var(--kova-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                {user ? 'Synced to your private UID' : 'Local-only until signed in'}
              </span>
            </div>
          </RevealItem>
        )}

        <RevealItem
          index={showSessionCard ? 1 : 0}
          immediate
          data-testid="cloud-overview-card"
          className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--kova-text)]">
              <ListMusic className="w-4 h-4 text-[var(--kova-signal)]" />
              <span>Synced Data Overview</span>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-[var(--kova-muted)]">
              {playlists.length} playlists
            </span>
          </div>
          <div className="text-sm font-semibold text-[var(--kova-text)] tabular-nums">
            {playlists.length} {playlists.length === 1 ? 'playlist' : 'playlists'} · {tracks.length} library tracks
          </div>
          <div className="pt-2 border-t border-[var(--kova-line)] flex items-center justify-between text-xs text-[var(--kova-muted)] tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
              Downloaded Offline Audio
            </span>
            <span className="font-mono">
              {offlineCount} {offlineCount === 1 ? 'song' : 'songs'} · {formatBytes(offlineBytes)}
            </span>
          </div>
        </RevealItem>
      </section>
    </div>
  );
}
