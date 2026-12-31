'use client';

import React, { Suspense, useCallback, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  GoogleAuthProvider,
  signInWithPopup,
  type UserCredential,
} from 'firebase/auth';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Laptop,
  Loader2,
  Lock,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  assertFirebaseConfigured,
  getFirebaseAuth,
  getGoogleProvider,
  registerWithEmailVault,
  sendPasswordResetVault,
  signInWithEmailVault,
} from '@/lib/firebase';
import {
  buildAndroidDeepLink,
  encodeGoogleHandoffToken,
  type GoogleHandoffCredentials,
} from '@/lib/auth-handoff';
import { useKovaThemeSync } from '@/hooks/use-kova-theme';
import { KovaLogo } from '@/components/KovaLogo';
import { GoogleLogo } from '@/components/GoogleLogo';

type AuthTab = 'signin' | 'signup' | 'reset';

function isSafeLoopbackCallback(raw: string | null): raw is string {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return (
      parsed.protocol === 'http:' &&
      (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') &&
      parsed.pathname === '/auth-callback'
    );
  } catch {
    return false;
  }
}

function AppLoginContent() {
  const { activeSeason, moodTheme, uiSkin } = useKovaThemeSync();
  const searchParams = useSearchParams();
  const mode =
    searchParams.get('mode') === 'android'
      ? 'android'
      : searchParams.get('mode') === 'desktop'
        ? 'desktop'
        : 'web';
  const callbackUrl = searchParams.get('callback');
  const deepLinkScheme: 'kova' | 'kova-beta' =
    searchParams.get('scheme') === 'kova-beta' || searchParams.get('beta') === '1'
      ? 'kova-beta'
      : 'kova';

  const [tab, setTab] = useState<AuthTab>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPasswordStep, setShowPasswordStep] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creds, setCreds] = useState<GoogleHandoffCredentials | null>(null);
  const [copied, setCopied] = useState(false);
  const [launchedOnce, setLaunchedOnce] = useState(false);

  const completeHandoff = useCallback(
    (result: UserCredential) => {
      const oauthCred = GoogleAuthProvider.credentialFromResult(result);
      const idToken = oauthCred?.idToken || undefined;
      const accessToken = oauthCred?.accessToken || undefined;

      if (!idToken && !accessToken) {
        setError('Google sign-in completed, but no reusable token was returned. Try again.');
        return;
      }

      const nextCreds: GoogleHandoffCredentials = {
        idToken,
        accessToken,
        email: result.user.email || undefined,
        displayName: result.user.displayName || undefined,
      };
      // Present the clean redesigned handoff screen with an explicit "Open KOVA App" button
      // instead of firing an automatic OS popup redirect before the user clicks.
      setCreds(nextCreds);
      setLaunchedOnce(false);
    },
    [],
  );

  const handleGoogleSignIn = async () => {
    setGoogleBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      assertFirebaseConfigured();
      const authInstance = getFirebaseAuth();
      const provider = getGoogleProvider();
      const result = await signInWithPopup(authInstance, provider);
      if (mode === 'web') {
        const oauthCred = GoogleAuthProvider.credentialFromResult(result);
        setCreds({
          idToken: oauthCred?.idToken || undefined,
          accessToken: oauthCred?.accessToken || undefined,
          email: result.user.email || undefined,
          displayName: result.user.displayName || undefined,
        });
        setStatusMessage(`Signed in as ${result.user.email || result.user.displayName || 'your account'}.`);
      } else {
        completeHandoff(result);
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/missing-config' || code === 'auth/invalid-api-key') {
        setError(
          'Cloud sign-in is not configured in this build. Set the NEXT_PUBLIC_FIREBASE_* environment variables in your build/hosting settings and rebuild.',
        );
      } else if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location?.hostname : 'this domain';
        setError(
          `Domain "${host}" is not authorized in Firebase Auth. Add it under Firebase Console → Authentication → Settings → Authorized domains.`,
        );
      } else if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        setError('Your browser blocked the sign-in window. Allow popups or sign in with email and password below.');
      } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setError(err instanceof Error ? err.message : 'Could not sign in with Google.');
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);

    if (!showPasswordStep && tab !== 'reset') {
      const trimmed = email.trim();
      if (!trimmed || !trimmed.includes('@')) {
        setError('Enter a valid email address to continue.');
        return;
      }
      setShowPasswordStep(true);
      return;
    }

    if (!email.trim() || !email.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (tab !== 'reset' && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setBusy(true);
    try {
      if (tab === 'signin') {
        const user = await signInWithEmailVault(email.trim(), password);
        setPassword('');
        setStatusMessage(`Signed in as ${user.email || user.displayName || 'your account'}.`);
      } else if (tab === 'signup') {
        const user = await registerWithEmailVault(email.trim(), password, displayName.trim() || undefined);
        setPassword('');
        setStatusMessage(`Account created for ${user.email || 'your account'}.`);
      } else {
        await sendPasswordResetVault(email.trim());
        setStatusMessage('Password reset email sent. Check your inbox.');
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/missing-config' || code === 'auth/invalid-api-key') {
        setError(
          'Cloud sign-in is not configured in this build. Set the NEXT_PUBLIC_FIREBASE_* environment variables in your build/hosting settings and rebuild.',
        );
      } else if (code === 'auth/operation-not-allowed') {
        setError('Email/Password sign-in is not yet enabled in Firebase Console. Enable it under Authentication → Sign-in method.');
      } else {
        setError(
          err instanceof Error
            ? err.message.replace(/^Firebase:\s*/i, '').replace(/\s*\(auth\/[^)]+\)\.?/i, '').trim()
            : 'Authentication failed.',
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handoffToken = creds ? encodeGoogleHandoffToken(creds) : '';
  const deepLinkUrl = creds ? buildAndroidDeepLink(creds, deepLinkScheme) : '';
  const desktopCallbackHref = (() => {
    if (!creds || mode !== 'desktop' || !isSafeLoopbackCallback(callbackUrl)) return '';
    const target = new URL(callbackUrl);
    if (creds.idToken) target.searchParams.set('idToken', creds.idToken);
    if (creds.accessToken) target.searchParams.set('accessToken', creds.accessToken);
    return target.toString();
  })();

  const copyToken = async () => {
    if (!handoffToken) return;
    try {
      await navigator.clipboard.writeText(handoffToken);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  };

  const appTargetName =
    mode === 'android'
      ? deepLinkScheme === 'kova-beta'
        ? 'KOVA Beta App'
        : 'KOVA Android App'
      : mode === 'desktop'
        ? 'KOVA Desktop App'
        : 'KOVA Web Player';

  const modeCaption =
    mode === 'android'
      ? deepLinkScheme === 'kova-beta'
        ? 'Android Beta'
        : 'Android App'
      : mode === 'desktop'
        ? 'Desktop App'
        : 'Web Studio';

  const primaryHandoffHref =
    mode === 'android' ? deepLinkUrl : mode === 'desktop' ? desktopCallbackHref || '/' : '/';

  const TargetIcon = mode === 'desktop' ? Laptop : Smartphone;

  return (
    <div
      data-skin={uiSkin}
      data-mood={moodTheme}
      data-season={activeSeason ?? 'none'}
      className="relative min-h-dvh w-full bg-[var(--kova-bg)] text-[var(--kova-text)] flex flex-col items-center justify-center px-4 sm:px-6 py-8 overflow-hidden"
    >
      {/* Subtle Adaptive Theme Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/4 w-[420px] h-[420px] rounded-full opacity-20 blur-[110px]"
        style={{ backgroundColor: 'var(--kova-signal)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 right-1/4 w-[380px] h-[380px] rounded-full opacity-12 blur-[120px]"
        style={{ backgroundColor: 'var(--kova-signal)' }}
      />

      {creds ? (
        /* REDESIGNED FULL-FOCUS POST-LOGIN APP RETURN VIEW (no surprise auto-popup!) */
        <section
          data-testid="app-login-handoff-view"
          className="relative z-10 w-full max-w-[460px] rounded-[32px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] shadow-[0_28px_84px_rgba(0,0,0,0.48)] overflow-hidden"
        >
          {/* Top Brand Strip */}
          <div className="flex items-center justify-between gap-3 px-6 pt-6 pb-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <KovaLogo size={20} animated className="text-[var(--kova-text)] shrink-0" />
              <span className="font-editorial text-[24px] tracking-[-0.025em] leading-none text-[var(--kova-text)]">
                KOVA
              </span>
            </div>
            <span className="px-3 py-1 rounded-full text-[10px] font-mono uppercase tracking-[0.14em] border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] text-[var(--kova-muted)] inline-flex items-center gap-1.5">
              <TargetIcon className="w-3 h-3 text-[var(--kova-signal)]" />
              {modeCaption}
            </span>
          </div>

          {/* Center Emblem Stage */}
          <div className="px-6 pt-2 pb-5 flex flex-col items-center text-center gap-4">
            <div
              className="relative w-24 h-24 rounded-[28px] border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] flex items-center justify-center shadow-inner"
            >
              <div
                aria-hidden="true"
                className="absolute inset-0 rounded-[28px] opacity-25 blur-xl"
                style={{ backgroundColor: 'var(--kova-signal)' }}
              />
              <KovaLogo size={38} animated className="relative z-10 text-[var(--kova-text)]" />
              <span className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-emerald-500 text-[#092014] flex items-center justify-center shadow-md ring-2 ring-[var(--kova-surface)]">
                <Check className="w-4 h-4 stroke-[3]" />
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-[10.5px] font-mono uppercase tracking-[0.16em] text-emerald-400">
                <ShieldCheck className="w-3.5 h-3.5" />
                Sign-in complete
              </div>
              <h1 className="font-editorial text-[34px] sm:text-[38px] leading-[1.06] tracking-[-0.025em] text-[var(--kova-text)]">
                You&apos;re ready to go
              </h1>
              <p className="text-[13.5px] text-[var(--kova-muted)] leading-relaxed max-w-[340px] mx-auto">
                {mode === 'web'
                  ? 'Your KOVA account is connected and synced. Open the player to resume listening.'
                  : `Tap the button below to return directly to ${appTargetName}. No automatic popup was triggered.`}
              </p>
            </div>
          </div>

          {/* Connected Identity Pill */}
          <div className="px-6 pb-5">
            <div className="rounded-[22px] border border-[var(--kova-line)] bg-[var(--kova-bg)] p-3.5 flex items-center gap-3.5">
              <div
                className="w-11 h-11 rounded-full font-editorial text-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--kova-signal) 18%, transparent)',
                  color: 'var(--kova-signal)',
                  border: '1px solid color-mix(in srgb, var(--kova-signal) 36%, transparent)',
                }}
              >
                {(creds.displayName || creds.email || 'K').trim().charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-[var(--kova-text)] truncate">
                  {creds.displayName || 'KOVA Listener'}
                </div>
                {creds.email && (
                  <div className="text-xs text-[var(--kova-muted)] truncate mt-0.5">
                    {creds.email}
                  </div>
                )}
              </div>
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            </div>
          </div>

          {/* 3-Step Handoff Timeline */}
          {mode !== 'web' && (
            <div className="px-6 pb-5">
              <div className="grid grid-cols-3 gap-2 text-center">
                {[
                  { label: 'Verified', done: true, icon: ShieldCheck },
                  { label: 'Encrypted', done: true, icon: Lock },
                  { label: launchedOnce ? 'Opened' : 'Ready', done: launchedOnce, active: !launchedOnce, icon: ArrowUpRight },
                ].map((step) => {
                  const Icon = step.icon;
                  return (
                    <div
                      key={step.label}
                      className="rounded-2xl border px-2 py-2.5 flex flex-col items-center gap-1"
                      style={{
                        borderColor: step.done
                          ? 'rgba(16, 185, 129, 0.3)'
                          : step.active
                            ? 'var(--kova-signal)'
                            : 'var(--kova-line)',
                        backgroundColor: step.done
                          ? 'rgba(16, 185, 129, 0.08)'
                          : step.active
                            ? 'color-mix(in srgb, var(--kova-signal) 10%, transparent)'
                            : 'var(--kova-bg)',
                      }}
                    >
                      <Icon
                        className="w-3.5 h-3.5"
                        style={{
                          color: step.done ? '#34d399' : 'var(--kova-signal)',
                        }}
                      />
                      <span className="text-[10px] font-mono uppercase tracking-[0.08em] text-[var(--kova-text)]">
                        {step.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Primary User-Triggered Action Button */}
          <div className="px-6 pb-6 space-y-2.5">
            {mode === 'web' ? (
              <Link
                href="/"
                className="w-full h-[54px] rounded-full text-[15px] font-semibold inline-flex items-center justify-center gap-2 shadow-lg transition active:scale-[0.985] hover:brightness-105"
                style={{
                  backgroundColor: 'var(--kova-signal)',
                  color: 'var(--kova-on-signal)',
                }}
              >
                Open KOVA Web Player
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <a
                href={primaryHandoffHref}
                data-testid="app-login-open-app-btn"
                onClick={() => setLaunchedOnce(true)}
                className="w-full h-[54px] rounded-full text-[15px] font-semibold inline-flex items-center justify-center gap-2 shadow-lg transition active:scale-[0.985] hover:brightness-105"
                style={{
                  backgroundColor: 'var(--kova-signal)',
                  color: 'var(--kova-on-signal)',
                }}
              >
                Go to {appTargetName}
                <ArrowUpRight className="w-4 h-4 stroke-[2.5]" />
              </a>
            )}

            <div className="grid grid-cols-2 gap-2 pt-0.5">
              {mode !== 'web' ? (
                <button
                  type="button"
                  onClick={() => void copyToken()}
                  className="h-11 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] hover:bg-[var(--kova-surface-alt)] text-xs font-medium text-[var(--kova-text)] inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-[var(--kova-signal)]" />}
                  {copied ? 'Code Copied' : 'Copy Backup Code'}
                </button>
              ) : (
                <Link
                  href="/"
                  className="h-11 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] hover:bg-[var(--kova-surface-alt)] text-xs font-medium text-[var(--kova-text)] inline-flex items-center justify-center gap-1.5 transition"
                >
                  Go Home
                </Link>
              )}
              <button
                type="button"
                onClick={() => {
                  setCreds(null);
                  setStatusMessage(null);
                  setError(null);
                  setCopied(false);
                  setLaunchedOnce(false);
                }}
                className="h-11 rounded-full border border-[var(--kova-line)] bg-transparent hover:bg-[var(--kova-surface-alt)] text-xs font-medium text-[var(--kova-muted)] hover:text-[var(--kova-text)] inline-flex items-center justify-center transition cursor-pointer"
              >
                Switch account
              </button>
            </div>

            {mode === 'android' && (
              <p className="text-[11px] leading-relaxed text-[var(--kova-muted)] text-center pt-1.5">
                If your browser won&apos;t launch {appTargetName}, tap{' '}
                <span className="text-[var(--kova-text)] font-medium">Copy Backup Code</span> and paste it inside the app&apos;s sign-in screen.
              </p>
            )}
          </div>
        </section>
      ) : (
        /* SIGN-IN CARD (adapted to live KOVA theme tokens) */
        <section
          data-testid="app-login-card"
          className="relative z-10 w-full max-w-[440px] lg:max-w-[920px] rounded-[30px] bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] p-5 sm:p-7 lg:p-8 shadow-[0_28px_80px_rgba(0,0,0,0.48)] text-[var(--kova-text)]"
        >
          {/* Top Brand Row */}
          <div className="flex items-center justify-between gap-3 mb-6 lg:mb-8">
            <div className="flex items-center gap-2.5 min-w-0">
              <KovaLogo size={22} animated={false} className="text-[var(--kova-text)] shrink-0" />
              <span className="font-editorial text-[28px] tracking-[-0.025em] leading-none text-[var(--kova-text)]">
                KOVA
              </span>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <span className="hidden sm:inline text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--kova-muted)]">
                {modeCaption}
              </span>
              <Link
                href="/"
                aria-label="Back to player"
                className="h-9 px-3.5 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] hover:bg-[var(--kova-surface-alt)] text-xs font-medium text-[var(--kova-text)] inline-flex items-center gap-1.5 transition whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[1.06fr_1fr] gap-7 lg:gap-10 items-center">
            {/* Animated Emblem Stage */}
            <div className="rounded-[28px] bg-[var(--kova-bg)] border border-[var(--kova-line)] px-6 py-10 sm:py-12 lg:py-16 flex flex-col items-center justify-center gap-4 aspect-[16/10] lg:aspect-auto lg:min-h-[430px]">
              <KovaLogo
                size={116}
                animated
                bootSequence
                className="w-full max-w-[260px] sm:max-w-[300px] h-auto text-[var(--kova-text)]"
              />
              <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-[var(--kova-muted)]">
                {modeCaption} · Encrypted handoff
              </p>
            </div>

            {/* Auth Form Column */}
            <div className="space-y-5 flex flex-col justify-center">
              <div className="space-y-2">
                <h1 className="font-editorial text-[36px] sm:text-[42px] leading-[1.06] tracking-[-0.025em] text-[var(--kova-text)] font-normal">
                  {mode === 'web'
                    ? tab === 'signup'
                      ? (
                        <>
                          Start your
                          <br />
                          sound vault
                        </>
                      )
                      : tab === 'reset'
                        ? (
                          <>
                            Reset your
                            <br />
                            access key
                          </>
                        )
                        : (
                          <>
                            Music made for
                            <br />
                            deep listening
                          </>
                        )
                    : (
                      <>
                        Connect your
                        <br />
                        KOVA vault
                      </>
                    )}
                </h1>
                <p className="text-sm text-[var(--kova-muted)] leading-relaxed">
                  {mode === 'android'
                    ? `Sign in once with Google, then tap the button on the next screen to return to ${appTargetName}.`
                    : mode === 'desktop'
                      ? `Sign in once with Google to connect your session to ${appTargetName}.`
                      : 'Sign in with Google or email to sync playlists and listening state.'}
                </p>
              </div>

              <button
                type="button"
                data-testid="app-login-google-btn"
                disabled={googleBusy || busy}
                onClick={() => void handleGoogleSignIn()}
                className="w-full h-[52px] rounded-full bg-white text-[#141413] hover:bg-[#f4f3ee] active:scale-[0.985] text-[15px] font-semibold inline-flex items-center justify-center gap-2.5 transition cursor-pointer disabled:opacity-60 shadow-md whitespace-nowrap border border-black/10"
              >
                {googleBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#141413]" />
                ) : (
                  <GoogleLogo className="w-[18px] h-[18px] shrink-0" />
                )}
                Continue with Google
              </button>

              {mode === 'web' && (
                <>
                  <div className="flex items-center justify-center">
                    <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--kova-muted)]">
                      OR
                    </span>
                  </div>

                  <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3">
                    <div className="relative flex items-center rounded-full border border-[var(--kova-glass-border)] focus-within:border-[var(--kova-signal)] bg-[var(--kova-bg)] transition-colors">
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Enter your email"
                        autoComplete="email"
                        aria-label="Email address"
                        className="w-full h-[54px] pl-5 pr-14 rounded-full bg-transparent outline-none text-[15px] text-[var(--kova-text)] placeholder:text-[var(--kova-muted)]"
                      />
                      <button
                        type="submit"
                        disabled={busy || googleBusy}
                        aria-label={showPasswordStep ? 'Submit sign in' : 'Continue with email'}
                        className="absolute right-2 w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer disabled:opacity-50"
                        style={{
                          backgroundColor: 'var(--kova-signal)',
                          color: 'var(--kova-on-signal)',
                        }}
                      >
                        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                      </button>
                    </div>

                    {(showPasswordStep || tab === 'signup' || tab === 'reset') && (
                      <div className="space-y-2.5 pt-1">
                        {tab === 'signup' && (
                          <input
                            type="text"
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                            placeholder="Display name (optional)"
                            aria-label="Display name"
                            className="w-full h-[46px] px-5 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] focus:border-[var(--kova-signal)] outline-none text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)]"
                          />
                        )}
                        {tab !== 'reset' && (
                          <div className="relative flex items-center">
                            <input
                              type={showPassword ? 'text' : 'password'}
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder={tab === 'signup' ? 'Create password (6+ chars)' : 'Enter password'}
                              autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
                              aria-label="Password"
                              className="w-full h-[46px] pl-5 pr-12 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] focus:border-[var(--kova-signal)] outline-none text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)]"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((v) => !v)}
                              aria-label={showPassword ? 'Hide password' : 'Show password'}
                              className="absolute right-3.5 text-[var(--kova-muted)] hover:text-[var(--kova-text)] cursor-pointer"
                            >
                              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        )}
                        <button
                          type="submit"
                          disabled={busy || googleBusy}
                          className="w-full h-[46px] rounded-full text-sm font-semibold hover:brightness-105 active:scale-[0.985] transition cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2 whitespace-nowrap"
                          style={{
                            backgroundColor: 'var(--kova-signal)',
                            color: 'var(--kova-on-signal)',
                          }}
                        >
                          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                          {tab === 'signup' ? 'Create Account' : tab === 'reset' ? 'Send Reset Link' : 'Sign In'}
                        </button>

                        <div className="flex items-center justify-center gap-4 text-[11.5px] text-[var(--kova-muted)] pt-0.5">
                          {tab !== 'signin' && (
                            <button type="button" onClick={() => setTab('signin')} className="hover:text-[var(--kova-text)] cursor-pointer underline-offset-4 hover:underline">
                              Sign in instead
                            </button>
                          )}
                          {tab !== 'signup' && (
                            <button type="button" onClick={() => setTab('signup')} className="hover:text-[var(--kova-text)] cursor-pointer underline-offset-4 hover:underline">
                              Create account
                            </button>
                          )}
                          {tab !== 'reset' && (
                            <button type="button" onClick={() => setTab('reset')} className="hover:text-[var(--kova-text)] cursor-pointer underline-offset-4 hover:underline">
                              Forgot password?
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </form>
                </>
              )}

              {error && (
                <div className="rounded-2xl border border-red-400/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300 leading-snug">
                  {error}
                </div>
              )}

              {statusMessage && (
                <div
                  className="rounded-2xl border px-4 py-2.5 text-xs leading-snug"
                  style={{
                    borderColor: 'color-mix(in srgb, var(--kova-signal) 35%, transparent)',
                    backgroundColor: 'color-mix(in srgb, var(--kova-signal) 12%, transparent)',
                    color: 'var(--kova-text)',
                  }}
                >
                  {statusMessage}
                </div>
              )}

              <p className="text-[11.5px] leading-relaxed text-[var(--kova-muted)] text-center pt-1">
                By continuing, you sync playlists, likes, and listening history across your KOVA devices.
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

export default function AppLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-[var(--kova-bg)] text-[var(--kova-text)] flex items-center justify-center">
          <KovaLogo size={44} animated bootSequence className="text-[var(--kova-text)]" />
        </div>
      }
    >
      <AppLoginContent />
    </Suspense>
  );
}
