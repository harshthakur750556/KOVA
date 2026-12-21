'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Cloud,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AppRuntimeKind } from '@/lib/platform-env';
import type { UserRole } from '@/lib/rbac';
import { KovaLogo } from './KovaLogo';
import { ScrollReveal } from './ScrollReveal';

type AuthTab = 'signin' | 'signup' | 'reset';

interface InAppSignInViewProps {
  user: User | null;
  appRuntimeKind?: AppRuntimeKind;
  userRole?: UserRole;
  cloudConnected?: boolean;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailRegister: (email: string, password: string, displayName?: string) => Promise<void>;
  onPasswordReset: (email: string) => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
  onGoogleBrowserFallback?: () => Promise<void>;
  onTokenSignIn?: (token: string) => Promise<void>;
  onSignOut: () => Promise<void> | void;
  onForceSync?: () => void;
  onOpenSync?: () => void;
  onBackToPlayer?: () => void;
}

function formatFirebaseAuthError(err: unknown): { message: string; needsEmailProviderSetup: boolean } {
  const code = (err as { code?: string })?.code || '';
  const raw = err instanceof Error ? err.message : String(err || 'Authentication failed.');

  if (code === 'auth/operation-not-allowed') {
    return {
      needsEmailProviderSetup: true,
      message: 'Email/Password sign-in is not yet enabled in Firebase Console for this project.',
    };
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return {
      needsEmailProviderSetup: false,
      message: 'Incorrect email or password. Double-check your credentials or reset your password.',
    };
  }
  if (code === 'auth/email-already-in-use') {
    return {
      needsEmailProviderSetup: false,
      message: 'An account with this email already exists. Switch to Sign In instead.',
    };
  }
  if (code === 'auth/weak-password') {
    return {
      needsEmailProviderSetup: false,
      message: 'Password must be at least 6 characters long.',
    };
  }
  if (code === 'auth/invalid-email') {
    return {
      needsEmailProviderSetup: false,
      message: 'Enter a valid email address.',
    };
  }
  if (code === 'auth/popup-closed-by-user') {
    return {
      needsEmailProviderSetup: false,
      message: 'Sign-in window was closed before completing.',
    };
  }
  return {
    needsEmailProviderSetup: false,
    message: raw.replace(/^Firebase:\s*/i, '').replace(/\s*\(auth\/[^)]+\)\.?/i, '').trim() || raw,
  };
}

export function InAppSignInView({
  user,
  appRuntimeKind = 'web',
  userRole = 'user',
  cloudConnected = true,
  onEmailSignIn,
  onEmailRegister,
  onPasswordReset,
  onGoogleSignIn,
  onGoogleBrowserFallback,
  onTokenSignIn,
  onSignOut,
  onForceSync,
  onOpenSync,
  onBackToPlayer,
}: InAppSignInViewProps) {
  const [tab, setTab] = useState<AuthTab>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [syncingNow, setSyncingNow] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsEmailSetup, setNeedsEmailSetup] = useState(false);
  const [showAltOptions, setShowAltOptions] = useState(false);
  const [tokenInput, setTokenInput] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setErrorMessage('Enter your email address.');
      return;
    }
    if (tab !== 'reset' && password.length < 6) {
      setErrorMessage('Password must be at least 6 characters.');
      return;
    }

    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    setNeedsEmailSetup(false);
    try {
      if (tab === 'signin') {
        await onEmailSignIn(email, password);
        setPassword('');
        setStatusMessage('Signed in cleanly.');
      } else if (tab === 'signup') {
        await onEmailRegister(email, password, displayName);
        setPassword('');
        setStatusMessage('Account created and synced.');
      } else {
        await onPasswordReset(email);
        setStatusMessage('Password reset email sent. Check your inbox.');
      }
    } catch (err) {
      const formatted = formatFirebaseAuthError(err);
      setErrorMessage(formatted.message);
      setNeedsEmailSetup(formatted.needsEmailProviderSetup);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setGoogleBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    setNeedsEmailSetup(false);
    try {
      await onGoogleSignIn();
    } catch (err) {
      const formatted = formatFirebaseAuthError(err);
      setErrorMessage(formatted.message);
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleBrowserHandoff = async () => {
    if (!onGoogleBrowserFallback) return;
    setGoogleBusy(true);
    setErrorMessage(null);
    try {
      await onGoogleBrowserFallback();
    } catch (err) {
      const formatted = formatFirebaseAuthError(err);
      setErrorMessage(formatted.message);
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleTokenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onTokenSignIn || !tokenInput.trim()) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      await onTokenSignIn(tokenInput.trim());
      setTokenInput('');
      setStatusMessage('Signed in with pasted token.');
    } catch (err) {
      const formatted = formatFirebaseAuthError(err);
      setErrorMessage(formatted.message);
    } finally {
      setBusy(false);
    }
  };

  const handleManualSync = () => {
    if (!onForceSync) return;
    setSyncingNow(true);
    onForceSync();
    window.setTimeout(() => {
      setSyncingNow(false);
      setStatusMessage('Playlists, likes, and settings synced to your vault.');
    }, 550);
  };

  return (
    <div className="max-w-3xl space-y-6" data-testid="inapp-signin-page">
      <ScrollReveal as="header" immediate y={10} className="space-y-2 border-b border-[var(--kova-line)] pb-5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <KovaLogo size={24} className="text-[var(--kova-text)]" />
            <span className="text-xs font-medium text-[var(--kova-signal-text)]">
              In-App Account &amp; Cloud Vault
            </span>
          </div>
          {onBackToPlayer && (
            <button
              type="button"
              onClick={onBackToPlayer}
              data-testid="signin-back-player-btn"
              className="h-8.5 px-3 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] text-xs font-medium text-[var(--kova-text)] inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Player
            </button>
          )}
        </div>
        <h1 className="font-shoulders text-4xl sm:text-5xl uppercase tracking-tight text-[var(--kova-text)] leading-none">
          {user ? 'Your KOVA Account' : 'Sign In to KOVA'}
        </h1>
        <p className="text-sm text-[var(--kova-muted)] max-w-2xl">
          Sign in directly inside KOVA using Email &amp; Password or in-app Google Auth — zero external web server redirect needed.
        </p>
      </ScrollReveal>

      {user ? (
        <ScrollReveal
          as="section"
          immediate
          y={12}
          className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Account'}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-2xl object-cover border border-[var(--kova-glass-border)] shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-2xl bg-[var(--kova-signal)]/14 border border-[var(--kova-signal)]/30 flex items-center justify-center text-lg font-bold text-[var(--kova-signal-text)] shrink-0">
                  {(user.displayName || user.email || 'K')[0]?.toUpperCase()}
                </div>
              )}
              <div className="min-w-0 space-y-0.5">
                <div className="text-base font-semibold text-[var(--kova-text)] truncate">
                  {user.displayName || 'KOVA Listener'}
                </div>
                <div className="text-xs text-[var(--kova-muted)] truncate">
                  {user.email || 'Authenticated Firebase Session'}
                </div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    Connected {userRole === 'admin' ? '· Creator Vault' : userRole === 'vip' ? '· Chosen Circle' : ''}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onForceSync && (
                <button
                  type="button"
                  onClick={handleManualSync}
                  disabled={syncingNow}
                  className="h-10 px-4 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingNow ? 'animate-spin' : ''}`} />
                  {syncingNow ? 'Syncing…' : 'Sync Library Now'}
                </button>
              )}
              {onOpenSync && (
                <button
                  type="button"
                  onClick={onOpenSync}
                  className="h-10 px-3.5 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 hover:bg-[var(--kova-glass-strong)] cursor-pointer"
                >
                  <Cloud className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                  Vault Details
                </button>
              )}
              <button
                type="button"
                data-testid="signin-page-signout-btn"
                onClick={() => void onSignOut()}
                className="h-10 px-3.5 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] text-xs font-semibold text-red-500 hover:bg-red-500/10 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </div>

          {statusMessage && (
            <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-300">
              {statusMessage}
            </div>
          )}
        </ScrollReveal>
      ) : (
        <div className="grid md:grid-cols-5 gap-5">
          {/* Primary Inbuilt Sign-In Card */}
          <ScrollReveal
            as="section"
            immediate
            y={12}
            className="md:col-span-3 rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-6 space-y-5"
          >
            {/* Tabs: Sign In / Create Account / Reset */}
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[var(--kova-bg)] border border-[var(--kova-line)]">
              {(
                [
                  ['signin', 'Sign In'],
                  ['signup', 'Create Account'],
                  ['reset', 'Reset'],
                ] as Array<[AuthTab, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  data-testid={`signin-tab-${id}`}
                  onClick={() => {
                    setTab(id);
                    setErrorMessage(null);
                    setStatusMessage(null);
                  }}
                  className={`h-9 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    tab === id
                      ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-xs'
                      : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
              {tab === 'signup' && (
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[var(--kova-muted)]">Display Name</span>
                  <input
                    type="text"
                    data-testid="signin-displayname-input"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Harsh"
                    className="w-full h-11 px-3.5 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[var(--kova-signal)] outline-none text-sm text-[var(--kova-text)]"
                  />
                </label>
              )}

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[var(--kova-muted)]">Email Address</span>
                <input
                  type="email"
                  data-testid="signin-email-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  className="w-full h-11 px-3.5 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[var(--kova-signal)] outline-none text-sm text-[var(--kova-text)]"
                />
              </label>

              {tab !== 'reset' && (
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[var(--kova-muted)]">Password</span>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      data-testid="signin-password-input"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
                      className="w-full h-11 pl-3.5 pr-10 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[var(--kova-signal)] outline-none text-sm text-[var(--kova-text)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--kova-muted)] hover:text-[var(--kova-text)] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>
              )}

              {errorMessage && (
                <div className="rounded-2xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300 space-y-1.5">
                  <div>{errorMessage}</div>
                  {needsEmailSetup && (
                    <div className="text-[11px] opacity-90">
                      To enable email accounts: Firebase Console → Authentication → Sign-in method → Enable <strong>Email/Password</strong> (Google Sign-In works immediately below).
                    </div>
                  )}
                </div>
              )}

              {statusMessage && (
                <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-300">
                  {statusMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={busy || googleBusy}
                data-testid="signin-email-submit-btn"
                className="w-full h-11 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-sm font-semibold hover:brightness-105 transition cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : tab === 'signup' ? (
                  <UserPlus className="w-4 h-4" />
                ) : tab === 'reset' ? (
                  <Mail className="w-4 h-4" />
                ) : (
                  <LogIn className="w-4 h-4" />
                )}
                {tab === 'signup'
                  ? 'Create KOVA Account'
                  : tab === 'reset'
                    ? 'Send Password Reset Link'
                    : 'Sign In Inside App'}
              </button>
            </form>

            <div className="flex items-center gap-3 text-[11px] text-[var(--kova-muted)]">
              <div className="h-px flex-1 bg-[var(--kova-line)]" />
              <span>or</span>
              <div className="h-px flex-1 bg-[var(--kova-line)]" />
            </div>

            <button
              type="button"
              disabled={busy || googleBusy}
              data-testid="signin-google-inapp-btn"
              onClick={() => void handleGoogle()}
              className="w-full h-11 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] hover:border-[var(--kova-signal)] text-sm font-semibold text-[var(--kova-text)] inline-flex items-center justify-center gap-2.5 transition cursor-pointer disabled:opacity-60"
            >
              {googleBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4 text-[var(--kova-signal)]" />}
              Continue with Google (In-App)
            </button>

            {(appRuntimeKind === 'desktop_app' || appRuntimeKind === 'mobile_app') && (
              <div className="pt-2 border-t border-[var(--kova-line)] space-y-2.5">
                <button
                  type="button"
                  onClick={() => setShowAltOptions((v) => !v)}
                  className="text-xs font-medium text-[var(--kova-signal-text)] hover:underline cursor-pointer"
                >
                  {showAltOptions ? 'Hide alternative sign-in options' : 'Use system browser or paste sign-in token'}
                </button>

                {showAltOptions && (
                  <div className="space-y-3 pt-1">
                    {onGoogleBrowserFallback && (
                      <button
                        type="button"
                        onClick={() => void handleBrowserHandoff()}
                        disabled={googleBusy}
                        className="w-full h-9.5 px-3 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-bg)] text-xs font-medium text-[var(--kova-text)] inline-flex items-center justify-center gap-2 hover:border-[var(--kova-signal)] cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Optional: Open Google Sign-In via Live Mirror
                      </button>
                    )}

                    {onTokenSignIn && (
                      <form onSubmit={(e) => void handleTokenSubmit(e)} className="flex gap-2">
                        <input
                          type="text"
                          value={tokenInput}
                          onChange={(e) => setTokenInput(e.target.value)}
                          placeholder="Paste kova_auth_v1... token"
                          className="flex-1 h-9.5 px-3 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)] text-xs font-mono text-[var(--kova-text)] outline-none"
                        />
                        <button
                          type="submit"
                          disabled={busy || !tokenInput.trim()}
                          className="h-9.5 px-3.5 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Apply
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            )}
          </ScrollReveal>

          {/* Info & Offline Resilience Card */}
          <ScrollReveal
            as="div"
            immediate
            y={14}
            delay={0.04}
            className="md:col-span-2 rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] backdrop-blur-xl p-5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-2xl bg-[var(--kova-signal)]/14 border border-[var(--kova-signal)]/25 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5 text-[var(--kova-signal)]" />
              </div>
              <h2 className="text-base font-semibold text-[var(--kova-text)]">
                Built to Keep Playing
              </h2>
              <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
                KOVA runs directly on your device with embedded playback and direct Firestore sync. Even if a web mirror is offline or down, your player, catalog, search, and account keep working.
              </p>
            </div>

            <div className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)]/80 p-3.5 space-y-1.5 text-xs">
              <div className="font-semibold text-[var(--kova-text)]">Vault Connection</div>
              <div className="text-[var(--kova-muted)]">
                {cloudConnected ? 'Firebase Cloud Vault reachable now' : 'Offline — local vault active and will auto-sync'}
              </div>
            </div>
          </ScrollReveal>
        </div>
      )}
    </div>
  );
}
