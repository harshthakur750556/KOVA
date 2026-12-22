'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Cloud,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AppRuntimeKind } from '@/lib/platform-env';
import type { UserRole } from '@/lib/rbac';
import { KovaLogo } from './KovaLogo';
import { GoogleLogo } from './GoogleLogo';
import { ScrollReveal } from './ScrollReveal';

type AuthTab = 'signin' | 'signup' | 'reset';

const SHOWCASE_COVERS = [
  '/covers/solstice-drift.jpg',
  '/covers/chrome-nocturne.jpg',
  '/covers/velvet-static.jpg',
  '/covers/mineral-echoes.jpg',
];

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
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return {
      needsEmailProviderSetup: false,
      message: 'Sign-in window was closed before completing.',
    };
  }
  if (
    code === 'auth/inapp-webview-google-blocked' ||
    code === 'auth/inapp-popup-failed' ||
    code === 'auth/popup-blocked' ||
    code === 'auth/unauthorized-domain'
  ) {
    return {
      needsEmailProviderSetup: false,
      message: raw,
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
        await onEmailSignIn(email.trim(), password);
        setPassword('');
        setStatusMessage('Signed in to your KOVA vault.');
      } else if (tab === 'signup') {
        await onEmailRegister(email.trim(), password, displayName.trim() || undefined);
        setPassword('');
        setStatusMessage('Account created and synced.');
      } else {
        await onPasswordReset(email.trim());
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
      const code = (err as { code?: string })?.code || '';
      const formatted = formatFirebaseAuthError(err);
      setErrorMessage(formatted.message);
      if (code === 'auth/inapp-webview-google-blocked' || code === 'auth/inapp-popup-failed') {
        setShowAltOptions(true);
      }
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

  const runtimeLabel =
    appRuntimeKind === 'mobile_app'
      ? 'Android App'
      : appRuntimeKind === 'desktop_app'
        ? 'Desktop App'
        : 'Web Studio';

  return (
    <div className="w-full max-w-5xl mx-auto space-y-5" data-testid="inapp-signin-page">
      {onBackToPlayer && (
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToPlayer}
            data-testid="signin-back-player-btn"
            className="h-11 px-3 -ml-3 rounded-xl text-sm font-medium text-[var(--kova-muted)] hover:text-[var(--kova-text)] inline-flex items-center gap-2 cursor-pointer transition whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Player
          </button>
          <span className="text-xs text-[var(--kova-muted)] whitespace-nowrap">
            {runtimeLabel} · {cloudConnected ? 'Vault connected' : 'Local mode'}
          </span>
        </div>
      )}

      {user ? (
        <ScrollReveal
          as="section"
          immediate
          y={10}
          className="rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-6 sm:p-10 shadow-[0_24px_64px_rgba(0,0,0,0.18)] space-y-8"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 pb-8 border-b border-[var(--kova-line)]">
            <div className="flex items-center gap-4 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Account'}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-2xl object-cover shrink-0 border border-[var(--kova-line)]"
                />
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-[var(--kova-signal)]/14 flex items-center justify-center text-2xl font-semibold text-[var(--kova-signal-text)] shrink-0">
                  {(user.displayName || user.email || 'K')[0]?.toUpperCase()}
                </div>
              )}
              <div className="min-w-0 space-y-1">
                <h1 className="font-shoulders text-3xl sm:text-4xl uppercase tracking-tight text-[var(--kova-text)] leading-none truncate">
                  {user.displayName || 'KOVA Listener'}
                </h1>
                <p className="text-sm text-[var(--kova-muted)] truncate">
                  {user.email || 'Authenticated session'}
                </p>
                <p className="text-xs text-[var(--kova-signal-text)]">
                  Vault active
                  {userRole === 'admin' ? ' · Creator access' : userRole === 'vip' ? ' · Chosen Circle' : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {onForceSync && (
                <button
                  type="button"
                  onClick={handleManualSync}
                  disabled={syncingNow}
                  className="h-11 px-5 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-sm font-semibold inline-flex items-center gap-2 hover:brightness-105 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-4 h-4 ${syncingNow ? 'animate-spin' : ''}`} />
                  {syncingNow ? 'Syncing…' : 'Sync Library'}
                </button>
              )}
              {onOpenSync && (
                <button
                  type="button"
                  onClick={onOpenSync}
                  className="h-11 px-4 rounded-xl border border-[var(--kova-line)] bg-transparent text-sm font-medium text-[var(--kova-text)] inline-flex items-center gap-2 hover:bg-[var(--kova-glass)] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Cloud className="w-4 h-4" />
                  Open Sync
                </button>
              )}
            </div>
          </div>

          {statusMessage && (
            <div className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-sm text-[var(--kova-muted)]">
              Your playlists, likes, listening history, and audio preferences stay synced across every signed-in device.
            </p>
            <button
              type="button"
              data-testid="signin-page-signout-btn"
              onClick={() => void onSignOut()}
              className="h-11 px-4 rounded-xl border border-[var(--kova-line)] hover:bg-rose-500/10 hover:border-rose-500/40 text-sm font-medium text-rose-500 inline-flex items-center justify-center gap-2 cursor-pointer transition whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </ScrollReveal>
      ) : (
        <ScrollReveal
          as="section"
          immediate
          y={10}
          className="grid lg:grid-cols-12 rounded-3xl overflow-hidden border border-[var(--kova-line)] bg-[var(--kova-surface)] shadow-[0_24px_64px_rgba(0,0,0,0.22)]"
        >
          {/* Left Editorial Album Mosaic */}
          <div className="relative lg:col-span-5 min-h-[220px] lg:min-h-[580px] flex flex-col justify-between p-7 sm:p-9 overflow-hidden bg-neutral-950 text-white">
            <div className="absolute inset-0 grid grid-cols-2 grid-rows-2 gap-1.5 opacity-85 scale-105">
              {SHOWCASE_COVERS.map((src, i) => (
                <div key={src} className="relative overflow-hidden bg-neutral-900">
                  <img
                    src={src}
                    alt=""
                    aria-hidden="true"
                    className={`w-full h-full object-cover ${
                      i % 2 === 0 ? 'scale-105' : 'scale-110'
                    }`}
                  />
                </div>
              ))}
            </div>
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-neutral-950 via-neutral-950/75 to-neutral-950/45"
            />

            <div className="relative z-10 flex items-center gap-2.5">
              <KovaLogo size={26} className="text-white" />
              <span className="font-calligraphy text-[30px] leading-none pt-0.5 text-white">
                Kova
              </span>
            </div>

            <div className="relative z-10 space-y-4 pt-12 lg:pt-0">
              <h1
                className="font-shoulders text-4xl sm:text-5xl uppercase tracking-tight leading-[0.95] text-white"
                style={{ textWrap: 'balance' }}
              >
                Your music, without the interruptions.
              </h1>
              <p className="text-sm text-white/75 leading-relaxed max-w-sm">
                Sign in directly inside KOVA to keep your playlists, offline vault, and playback state ready everywhere you listen.
              </p>
              <p className="text-xs text-white/65 tracking-wide">
                Adaptive streaming · Offline vault · Live sync
              </p>
            </div>
          </div>

          {/* Right Clean Auth Workspace */}
          <div className="lg:col-span-7 p-6 sm:p-10 lg:p-12 flex flex-col justify-center gap-6">
            <div className="space-y-1.5">
              <h2 className="font-shoulders text-3xl sm:text-4xl uppercase tracking-tight text-[var(--kova-text)] leading-none">
                {tab === 'signup'
                  ? 'Create account'
                  : tab === 'reset'
                    ? 'Reset password'
                    : 'Welcome back'}
              </h2>
              <p className="text-sm text-[var(--kova-muted)]">
                {tab === 'signup'
                  ? 'Set up your personal vault directly inside the app.'
                  : tab === 'reset'
                    ? 'We will email you a link to choose a new password.'
                    : 'Sign in with Google or your email and password.'}
              </p>
            </div>

            {/* Segmented Tab Switcher */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)]">
              {(
                [
                  ['signin', 'Sign In'],
                  ['signup', 'Sign Up'],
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
                    setNeedsEmailSetup(false);
                  }}
                  className={`h-10 rounded-lg text-xs sm:text-sm font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
                    tab === id
                      ? 'bg-[var(--kova-surface)] text-[var(--kova-text)] shadow-sm border border-[var(--kova-line)]'
                      : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Primary Google In-App Action */}
            {tab !== 'reset' && (
              <>
                <button
                  type="button"
                  disabled={busy || googleBusy}
                  data-testid="signin-google-inapp-btn"
                  onClick={() => void handleGoogle()}
                  className="w-full h-12 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-bg)] hover:bg-[var(--kova-glass)] hover:border-[var(--kova-text)]/30 text-sm font-semibold text-[var(--kova-text)] inline-flex items-center justify-center gap-3 transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {googleBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <GoogleLogo className="w-4.5 h-4.5 shrink-0" />
                  )}
                  Continue with Google
                </button>
                {appRuntimeKind === 'mobile_app' && (
                  <p className="text-xs text-[var(--kova-muted)] text-center -mt-3">
                    Uses your Android Google account or a secure in-app sign-in window.
                  </p>
                )}

                <div className="flex items-center gap-3 text-xs text-[var(--kova-muted)]">
                  <div className="h-px flex-1 bg-[var(--kova-line)]" />
                  <span className="whitespace-nowrap">or continue with email</span>
                  <div className="h-px flex-1 bg-[var(--kova-line)]" />
                </div>
              </>
            )}

            {/* Email & Password Form */}
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {tab === 'signup' && (
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[var(--kova-muted)]">Display name</span>
                  <input
                    type="text"
                    data-testid="signin-displayname-input"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your name"
                    autoComplete="name"
                    className="w-full h-12 px-4 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[var(--kova-signal)] outline-none text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)]/70 transition"
                  />
                </label>
              )}

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[var(--kova-muted)]">Email address</span>
                <input
                  type="email"
                  data-testid="signin-email-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  className="w-full h-12 px-4 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[var(--kova-signal)] outline-none text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)]/70 transition"
                />
              </label>

              {tab !== 'reset' && (
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[var(--kova-muted)]">Password</span>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      data-testid="signin-password-input"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
                      className="w-full h-12 pl-4 pr-12 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[var(--kova-signal)] outline-none text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)]/70 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 rounded-lg inline-flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] cursor-pointer transition"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>
              )}

              {errorMessage && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300 space-y-1.5 leading-relaxed">
                  <div>{errorMessage}</div>
                  {needsEmailSetup && (
                    <div className="text-xs opacity-90">
                      Enable <strong>Email/Password</strong> in Firebase Console under Authentication → Sign-in method.
                    </div>
                  )}
                </div>
              )}

              {statusMessage && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300">
                  {statusMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={busy || googleBusy}
                data-testid="signin-email-submit-btn"
                className="w-full h-12 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-sm font-semibold hover:brightness-105 active:scale-[0.99] transition cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                {tab === 'signup'
                  ? 'Create account'
                  : tab === 'reset'
                    ? 'Send reset email'
                    : 'Sign in'}
              </button>
            </form>

            {/* Collapsed Optional Fallback Disclosure (Desktop / Mobile only) */}
            {(appRuntimeKind === 'desktop_app' || appRuntimeKind === 'mobile_app') &&
              (onGoogleBrowserFallback || onTokenSignIn) && (
                <div className="pt-4 border-t border-[var(--kova-line)] space-y-3">
                  <button
                    type="button"
                    onClick={() => setShowAltOptions((v) => !v)}
                    className="w-full min-h-[40px] flex items-center justify-between text-xs font-medium text-[var(--kova-muted)] hover:text-[var(--kova-text)] cursor-pointer transition"
                  >
                    <span>Other sign-in options</span>
                    <ChevronDown
                      className={`w-4 h-4 transition-transform ${showAltOptions ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {showAltOptions && (
                    <div className="space-y-3 pt-1">
                      {onGoogleBrowserFallback && (
                        <button
                          type="button"
                          onClick={() => void handleBrowserHandoff()}
                          disabled={googleBusy}
                          className="w-full h-11 px-4 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-bg)] text-xs font-medium text-[var(--kova-text)] inline-flex items-center justify-center gap-2 hover:border-[var(--kova-signal)] cursor-pointer transition whitespace-nowrap"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Connect Google via browser
                        </button>
                      )}

                      {onTokenSignIn && (
                        <form onSubmit={(e) => void handleTokenSubmit(e)} className="flex gap-2">
                          <input
                            type="text"
                            value={tokenInput}
                            onChange={(e) => setTokenInput(e.target.value)}
                            placeholder="Paste sign-in token"
                            className="flex-1 h-11 px-3.5 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)] text-xs font-mono text-[var(--kova-text)] outline-none focus:border-[var(--kova-signal)]"
                          />
                          <button
                            type="submit"
                            disabled={busy || !tokenInput.trim()}
                            className="h-11 px-4 rounded-xl bg-[var(--kova-text)] text-[var(--kova-bg)] text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                          >
                            Apply
                          </button>
                        </form>
                      )}
                    </div>
                  )}
                </div>
              )}
          </div>
        </ScrollReveal>
      )}
    </div>
  );
}
