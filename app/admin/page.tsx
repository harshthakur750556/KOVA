'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { User } from 'firebase/auth';
import { ArrowLeft, Lock, LogIn, ShieldAlert } from 'lucide-react';
import { signInWithGoogleVault, signOutVault, subscribeAuth } from '@/lib/firebase';
import { AdminConsoleView, type AdminOverviewPayload } from '@/components/AdminConsoleView';

type GuardState = 'checking' | 'signed_out' | 'forbidden' | 'authorized' | 'error';

export default function AdminPage() {
  const [user, setUser] = useState<User | null>(null);
  const [guardState, setGuardState] = useState<GuardState>('checking');
  const [overview, setOverview] = useState<AdminOverviewPayload | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadOverview = useCallback(async (activeUser: User, silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const idToken = await activeUser.getIdToken();
      const res = await fetch('/api/admin/overview', {
        method: 'GET',
        headers: { Authorization: `Bearer ${idToken}` },
        cache: 'no-store',
      });
      if (res.status === 401) {
        setOverview(null);
        setGuardState('signed_out');
        return;
      }
      if (res.status === 403) {
        setOverview(null);
        setGuardState('forbidden');
        return;
      }
      if (!res.ok) {
        setGuardState('error');
        return;
      }
      const data = (await res.json()) as AdminOverviewPayload;
      setOverview(data);
      setGuardState('authorized');
    } catch {
      setGuardState('error');
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const unsub = subscribeAuth((nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setOverview(null);
        setGuardState('signed_out');
        return;
      }
      setGuardState('checking');
      void loadOverview(nextUser);
    });
    return unsub;
  }, [loadOverview]);

  useEffect(() => {
    if (guardState !== 'authorized' || !user) return;
    const interval = window.setInterval(() => {
      void loadOverview(user, true);
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [guardState, user, loadOverview]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogleVault();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to complete sign-in.');
    }
  };

  const handleGrantRole = async (params: {
    email: string;
    uid?: string;
    displayName?: string;
    role: 'vip' | 'admin';
    note?: string;
  }): Promise<string | null> => {
    if (!user) return 'Not signed in.';
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/admin/roles', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(params),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        return data.error || 'Failed to update access.';
      }
      await loadOverview(user, true);
      return null;
    } catch {
      return 'Network error while updating role.';
    }
  };

  const handleRevokeRole = async (params: { email?: string; uid?: string }): Promise<string | null> => {
    if (!user) return 'Not signed in.';
    try {
      const idToken = await user.getIdToken();
      const qs = new URLSearchParams();
      if (params.email) qs.set('email', params.email);
      if (params.uid) qs.set('uid', params.uid);
      const res = await fetch(`/api/admin/roles?${qs.toString()}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        return data.error || 'Failed to revoke access.';
      }
      await loadOverview(user, true);
      return null;
    } catch {
      return 'Network error while revoking role.';
    }
  };

  if (guardState === 'checking') {
    return (
      <div className="min-h-screen bg-[var(--kova-bg)] text-[var(--kova-text)] flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm text-[var(--kova-muted)]">
          <span className="w-4 h-4 rounded-full border-2 border-[var(--kova-signal)] border-t-transparent animate-spin" />
          Verifying credentials…
        </div>
      </div>
    );
  }

  if (guardState === 'signed_out') {
    return (
      <div className="min-h-screen bg-[var(--kova-bg)] text-[var(--kova-text)] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-7 sm:p-8 shadow-sm text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-[var(--kova-glass)] border border-[var(--kova-glass-border)] flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5 text-[var(--kova-muted)]" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold tracking-tight">Restricted Area</h1>
            <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
              This route is restricted to verified administrators. Sign in with an authorized account to continue.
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
              Verify Administrator Account
            </button>
            <Link
              href="/"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-xs font-semibold text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Return to KOVA
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (guardState === 'forbidden' || guardState === 'error' || !overview) {
    return (
      <div className="min-h-screen bg-[var(--kova-bg)] text-[var(--kova-text)] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-7 sm:p-8 shadow-sm text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-5 h-5 text-red-500" />
          </div>
          <div className="space-y-1.5">
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-[var(--kova-muted)]">
              {guardState === 'forbidden' ? '403 · Access Denied' : 'Unavailable'}
            </div>
            <h1 className="text-lg font-bold tracking-tight">Page Not Accessible</h1>
            <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
              Your account does not have permission to view this resource.
            </p>
          </div>
          <div className="flex flex-col gap-2.5 pt-1">
            <Link
              href="/"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-sm font-semibold hover:opacity-90 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Home
            </Link>
            {user && (
              <button
                type="button"
                onClick={() => void signOutVault()}
                className="w-full px-4 py-2 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-xs font-semibold text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition cursor-pointer"
              >
                Switch Account
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <AdminConsoleView
      overview={overview}
      refreshing={refreshing}
      onRefresh={() => user && void loadOverview(user)}
      onGrantRole={handleGrantRole}
      onRevokeRole={handleRevokeRole}
      onSignOut={() => void signOutVault()}
    />
  );
}
