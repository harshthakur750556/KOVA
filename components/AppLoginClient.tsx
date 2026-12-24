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
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
} from 'lucide-react';
import {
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
import { KovaAmbientBackdrop } from '@/components/SeasonalAtmosphere';

type AuthTab = 'signin' | 'signup' | 'reset';

const SHOWCASE_COVERS = [
  '/covers/solstice-drift.jpg',
  '/covers/chrome-nocturne.jpg',
  '/covers/velvet-static.jpg',
  '/covers/mineral-echoes.jpg',
];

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
  const { theme, activeSeason, moodTheme, uiSkin } = useKovaThemeSync();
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
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creds, setCreds] = useState<GoogleHandoffCredentials | null>(null);
  const [copied, setCopied] = useState(false);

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
      setCreds(nextCreds);

      if (mode === 'desktop' && isSafeLoopbackCallback(callbackUrl)) {
        const target = new URL(callbackUrl);
        if (idToken) target.searchParams.set('idToken', idToken);
        if (accessToken) target.searchParams.set('accessToken', accessToken);
        window.location.href = target.toString();
        return;
      }

      if (mode === 'android') {
        const deepLink = buildAndroidDeepLink(nextCreds, deepLinkScheme);
        window.location.href = deepLink;
      }
    },
    [callbackUrl, deepLinkScheme, mode],
  );

  const handleGoogleSignIn = async () => {
    setGoogleBusy(true);
    setError(null);
    setStatusMessage(null);
    const authInstance = getFirebaseAuth();
    const provider = getGoogleProvider();
    try {
      const result = await signInWithPopup(authInstance, provider);
      if (mode === 'web') {
        setStatusMessage(`Signed in as ${result.user.email || result.user.displayName || 'your account'}.`);
      } else {
        completeHandoff(result);
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/unauthorized-domain') {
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
    if (!email.trim()) {
      setError('Enter your email address.');
      return;
    }
    if (tab !== 'reset' && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setBusy(true);
    setError(null);
    setStatusMessage(null);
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
      if (code === 'auth/operation-not-allowed') {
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

  const modeCaption =
    mode === 'android'
      ? 'Android handoff'
      : mode === 'desktop'
        ? 'Desktop handoff'
        : 'Web studio';

  return (
    <div
      data-skin={uiSkin}
      data-mood={moodTheme}
      data-season={activeSeason ?? 'none'}
      className="relative min-h-dvh bg-[var(--kova-bg)] text-[var(--kova-text)] flex flex-col items-center justify-center px-4 sm:px-8 py-8 overflow-hidden"
    >
      <KovaAmbientBackdrop season={activeSeason} theme={theme} skinId={uiSkin} />

      <div className="relative z-10 w-full max-w-5xl space-y-5">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/"
            className="h-11 px-3 -ml-3 rounded-xl text-sm font-medium text-[var(--kova-muted)] hover:text-[var(--kova-text)] inline-flex items-center gap-2 transition whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Player
          </Link>
          <span className="text-xs text-[var(--kova-muted)] whitespace-nowrap">
            {modeCaption} · Firebase Auth
          </span>
        </div>

        <section
          data-testid="app-login-card"
          className="grid lg:grid-cols-12 rounded-3xl overflow-hidden border border-[var(--kova-line)] bg-[var(--kova-surface)] shadow-[0_24px_64px_rgba(0,0,0,0.22)]"
        >
          {/* Left Showcase */}
          <div className="relative lg:col-span-5 min-h-[210px] lg:min-h-[560px] flex flex-col justify-between p-7 sm:p-9 overflow-hidden bg-neutral-950 text-white">
            <div className="absolute inset-0 grid grid-cols-2 grid-rows-2 gap-1.5 opacity-85 scale-105">
              {SHOWCASE_COVERS.map((src, i) => (
                <div key={src} className="relative overflow-hidden bg-neutral-900">
                  <img
                    src={src}
                    alt=""
                    aria-hidden="true"
                    className={`w-full h-full object-cover ${i % 2 === 0 ? 'scale-105' : 'scale-110'}`}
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

            <div className="relative z-10 space-y-4 pt-10 lg:pt-0">
              <h1
                className="font-shoulders text-4xl sm:text-5xl uppercase tracking-tight leading-[0.95] text-white"
                style={{ textWrap: 'balance' }}
              >
                Connect your KOVA vault.
              </h1>
              <p className="text-sm text-white/75 leading-relaxed max-w-sm">
                {mode === 'android'
                  ? 'Sign in once with Google to send your session straight back to the KOVA Android app.'
                  : mode === 'desktop'
                    ? 'Sign in once with Google to hand your session straight back to the KOVA Desktop app.'
                    : 'Sign in with Google or your email and password to sync playlists and listening preferences across devices.'}
              </p>
              <p className="text-xs text-white/65 tracking-wide">
                Adaptive streaming · Offline vault · Live sync
              </p>
            </div>
          </div>

          {/* Right Form */}
          <div className="lg:col-span-7 p-6 sm:p-10 lg:p-12 flex flex-col justify-center gap-6">
            {creds ? (
              <div className="space-y-5">
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                    Signed in{creds.email ? ` as ${creds.email}` : ''}
                  </div>
                  <p className="text-sm text-[var(--kova-muted)] leading-relaxed">
                    {mode === 'android'
                      ? 'Tap below to reopen the KOVA Android app, or copy your one-time sign-in token if your browser blocked the app link.'
                      : 'Returning your credentials to the KOVA Desktop app.'}
                  </p>
                </div>

                {mode === 'android' && (
                  <a
                    href={deepLinkUrl}
                    className="w-full h-12 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 transition whitespace-nowrap"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Open KOVA Android App
                  </a>
                )}

                {mode !== 'web' && (
                  <button
                    type="button"
                    onClick={() => void copyToken()}
                    className="w-full h-12 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-bg)] text-sm font-medium text-[var(--kova-text)] inline-flex items-center justify-center gap-2 hover:border-[var(--kova-signal)] transition cursor-pointer whitespace-nowrap"
                  >
                    {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                    {copied ? 'Sign-In Token Copied' : 'Copy Sign-In Token'}
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <h2 className="font-shoulders text-3xl sm:text-4xl uppercase tracking-tight text-[var(--kova-text)] leading-none">
                    {mode === 'web'
                      ? tab === 'signup'
                        ? 'Create account'
                        : tab === 'reset'
                          ? 'Reset password'
                          : 'Welcome back'
                      : 'Continue with Google'}
                  </h2>
                  <p className="text-sm text-[var(--kova-muted)]">
                    {mode === 'web'
                      ? 'No redirects — sign in right here.'
                      : 'Authenticate with Google to return securely to your app.'}
                  </p>
                </div>

                <button
                  type="button"
                  data-testid="app-login-google-btn"
                  disabled={googleBusy || busy}
                  onClick={() => void handleGoogleSignIn()}
                  className="w-full h-12 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-bg)] hover:bg-[var(--kova-glass)] hover:border-[var(--kova-text)]/30 text-sm font-semibold text-[var(--kova-text)] inline-flex items-center justify-center gap-3 transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {googleBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <GoogleLogo className="w-4.5 h-4.5 shrink-0" />
                  )}
                  Continue with Google
                </button>

                {mode === 'web' && (
                  <>
                    <div className="flex items-center gap-3 text-xs text-[var(--kova-muted)]">
                      <div className="h-px flex-1 bg-[var(--kova-line)]" />
                      <span className="whitespace-nowrap">or use email</span>
                      <div className="h-px flex-1 bg-[var(--kova-line)]" />
                    </div>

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
                          onClick={() => {
                            setTab(id);
                            setError(null);
                            setStatusMessage(null);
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

                    <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-4">
                      {tab === 'signup' && (
                        <label className="block space-y-1.5">
                          <span className="text-xs font-medium text-[var(--kova-muted)]">Display name</span>
                          <input
                            type="text"
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                            placeholder="Your name"
                            className="w-full h-12 px-4 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[var(--kova-signal)] outline-none text-sm text-[var(--kova-text)]"
                          />
                        </label>
                      )}
                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-[var(--kova-muted)]">Email address</span>
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          autoComplete="email"
                          className="w-full h-12 px-4 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[var(--kova-signal)] outline-none text-sm text-[var(--kova-text)]"
                        />
                      </label>
                      {tab !== 'reset' && (
                        <label className="block space-y-1.5">
                          <span className="text-xs font-medium text-[var(--kova-muted)]">Password</span>
                          <div className="relative">
                            <input
                              type={showPassword ? 'text' : 'password'}
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="At least 6 characters"
                              autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
                              className="w-full h-12 pl-4 pr-12 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[var(--kova-signal)] outline-none text-sm text-[var(--kova-text)]"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((v) => !v)}
                              aria-label={showPassword ? 'Hide password' : 'Show password'}
                              className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 rounded-lg inline-flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] cursor-pointer"
                            >
                              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </label>
                      )}
                      <button
                        type="submit"
                        disabled={busy || googleBusy}
                        className="w-full h-12 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-sm font-semibold hover:brightness-105 transition cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2 whitespace-nowrap"
                      >
                        {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                        {tab === 'signup' ? 'Create account' : tab === 'reset' ? 'Send reset email' : 'Sign in'}
                      </button>
                    </form>
                  </>
                )}

                {error && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300 leading-relaxed">
                    {error}
                  </div>
                )}

                {statusMessage && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300">
                    {statusMessage}
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export default function AppLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-neutral-950 text-white flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      }
    >
      <AppLoginContent />
    </Suspense>
  );
}
