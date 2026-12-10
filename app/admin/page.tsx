'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { User } from 'firebase/auth';
import { ArrowLeft, Loader2, Lock, LogIn, Moon, ShieldCheck, Sun } from 'lucide-react';
import {
  deleteLoungeMessage,
  sendLoungeMessage,
  signInWithGoogleVault,
  subscribeAdminRealtimeData,
  subscribeAuth,
  subscribeMyEffectiveRole,
  type VerifiedRoleResponse,
} from '@/lib/firebase';
import { canAccessAdmin, isCreatorAccount } from '@/lib/rbac';
import { AdminConsoleView, type AdminOverviewPayload } from '@/components/AdminConsoleView';
import { KovaLogo } from '@/components/KovaLogo';

const STORAGE_THEME_KEY = 'kova_theme_v2';

export default function AdminConsolePage() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [roleInfo, setRoleInfo] = useState<VerifiedRoleResponse | null>(null);
  const [overview, setOverview] = useState<AdminOverviewPayload | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'light';
    try {
      return window.localStorage.getItem(STORAGE_THEME_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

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
        setOverview(null);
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

  const isCreator = Boolean(
    user &&
      roleInfo &&
      canAccessAdmin(roleInfo.role) &&
      isCreatorAccount(user.email, user.emailVerified),
  );

  const fetchOverview = useCallback(async (u: User) => {
    setRefreshing(true);
    try {
      const idToken = await u.getIdToken();
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${idToken}` },
        cache: 'no-store',
      });
      if (res.ok) {
        const json = (await res.json()) as AdminOverviewPayload;
        setOverview(json);
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  // Hydrate + subscribe to real-time Firestore streams so Admin & VIP Lounge stay 100% synced
  useEffect(() => {
    if (!isCreator || !user) return;
    let cancelled = false;
    void (async () => {
      try {
        const idToken = await user.getIdToken();
        const res = await fetch('/api/admin/overview', {
          headers: { Authorization: `Bearer ${idToken}` },
          cache: 'no-store',
        });
        if (res.ok && !cancelled) {
          const json = (await res.json()) as AdminOverviewPayload;
          setOverview(json);
        }
      } catch {
        /* realtime listener will populate */
      }
    })();

    const unsubRealtime = subscribeAdminRealtimeData((snap) => {
      if (cancelled) return;
      setOverview((prev) => ({
        admin: prev?.admin || {
          uid: user.uid,
          email: user.email || '',
          displayName: user.displayName || 'xeno',
        },
        analytics: snap.analytics,
        roles: snap.roles,
        invites: snap.invites,
        users: snap.users,
        feedback: snap.feedback,
        loungeProfiles: snap.loungeProfiles,
        loungeMessages: snap.loungeMessages,
        generatedAt: snap.updatedAt,
      }));
    });
    return () => {
      cancelled = true;
      unsubRealtime();
    };
  }, [isCreator, user]);

  const handleGrantVip = async (payload: { email: string; note?: string }) => {
    if (!user) return { ok: false, error: 'Not authenticated' };
    const idToken = await user.getIdToken();
    const res = await fetch('/api/admin/roles', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: payload.email, note: payload.note, role: 'vip' }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) return { ok: false, error: json.error || 'Failed to grant VIP access.' };
    return { ok: true };
  };

  const handleRevokeVip = async (payload: { email?: string; uid?: string }) => {
    if (!user) return { ok: false, error: 'Not authenticated' };
    const idToken = await user.getIdToken();
    const qs = new URLSearchParams();
    if (payload.email) qs.set('email', payload.email);
    if (payload.uid) qs.set('uid', payload.uid);
    const res = await fetch(`/api/admin/roles?${qs.toString()}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${idToken}` },
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) return { ok: false, error: json.error || 'Failed to revoke access.' };
    return { ok: true };
  };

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
        <p className="text-xs text-[var(--kova-muted)]">Verifying creator credentials...</p>
      </div>
    );
  }

  if (!user || !isCreator) {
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
                data-testid="admin-brand-wordmark"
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
            data-testid="admin-access-gate"
            className="w-full max-w-md rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl p-8 text-center space-y-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] dark:shadow-[0_24px_60px_rgba(0,0,0,0.4)]"
          >
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--kova-signal)]/12 border border-[var(--kova-signal)]/25 flex items-center justify-center">
              {user ? (
                <Lock className="w-6 h-6 text-[var(--kova-signal)]" />
              ) : (
                <ShieldCheck className="w-6 h-6 text-[var(--kova-signal)]" />
              )}
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--kova-signal-text)]">
                Creator Only
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-[var(--kova-text)]">
                {user ? 'Creator Access Required' : 'Kova Creator Console'}
              </h1>
              <p className="text-xs sm:text-sm text-[var(--kova-muted)] leading-relaxed">
                {user
                  ? 'The Admin Console can only be accessed by the verified Kova creator account.'
                  : 'Sign in with the verified creator Google account to access studio operations and VIP Lounge management.'}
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
                  Sign in as Creator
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

  if (!overview) {
    return (
      <div className="min-h-dvh bg-[var(--kova-bg)] text-[var(--kova-text)] flex flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="w-6 h-6 text-[var(--kova-signal)] animate-spin" />
        <p className="text-xs text-[var(--kova-muted)]">Connecting live studio telemetry...</p>
      </div>
    );
  }

  return (
    <AdminConsoleView
      overview={overview}
      theme={theme}
      onToggleTheme={toggleTheme}
      refreshing={refreshing}
      onRefresh={() => void fetchOverview(user)}
      onGrantVip={handleGrantVip}
      onRevokeVip={handleRevokeVip}
      onSendLoungeMessage={async (text) => {
        await sendLoungeMessage({
          authorUid: user.uid,
          authorName: user.displayName || 'xeno',
          authorAvatar: user.photoURL,
          authorRole: 'admin',
          text,
        });
      }}
      onDeleteLoungeMessage={async (messageId) => {
        await deleteLoungeMessage(messageId);
      }}
    />
  );
}
