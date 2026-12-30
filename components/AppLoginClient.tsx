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
      ? deepLinkScheme === 'kova-beta'
        ? 'Android Beta handoff'
        : 'Android handoff'
      : mode === 'desktop'
        ? 'Desktop handoff'
        : 'Web studio';

  return (
    <div
      data-skin={uiSkin}
      data-mood={moodTheme}
      data-season={activeSeason ?? 'none'}
      className="relative min-h-dvh w-full bg-[#0e0e0d] text-[#f4f3ee] flex items-center justify-center px-4 sm:px-6 py-8 overflow-hidden"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_22%_18%,rgba(217,119,87,0.14),transparent_42%),radial-gradient(circle_at_82%_85%,rgba(217,119,87,0.08),transparent_46%)]"
      />

      <section
        data-testid="app-login-card"
        className="relative z-10 w-full max-w-[440px] lg:max-w-[920px] rounded-[28px] bg-[#141413] border border-white/[0.08] p-5 sm:p-7 lg:p-8 shadow-[0_28px_80px_rgba(0,0,0,0.65)] text-[#f4f3ee]"
      >
        {/* Top Brand Row: Clean KOVA Infinity Mark + Editorial Serif KOVA + Back link */}
        <div className="flex items-center justify-between gap-3 mb-6 lg:mb-8">
          <div className="flex items-center gap-2.5 min-w-0 dark [--kova-signal:#e86f3f] [--kova-on-signal:#111113]">
            <KovaLogo size={22} animated={false} className="text-[#f4f3ee] shrink-0" />
            <span className="font-editorial text-[28px] tracking-[-0.025em] leading-none text-[#f4f3ee]">
              KOVA
            </span>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden sm:inline text-[11px] font-mono uppercase tracking-[0.12em] text-[#9d9c95]">
              {modeCaption}
            </span>
            <Link
              href="/"
              aria-label="Back to player"
              className="h-9 px-3.5 rounded-full border border-white/12 bg-white/[0.04] hover:bg-white/[0.09] text-xs font-medium text-[#d6d5ce] inline-flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </Link>
          </div>
        </div>

        {/* Mobile stacked / Desktop sleek 2-column split matching InAppSignInView */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.06fr_1fr] gap-7 lg:gap-10 items-center">
          {/* Animated KOVA Logo Card (Poseidon → Bird → Infinity) */}
          <div className="dark [--kova-signal:#e86f3f] [--kova-on-signal:#111113] rounded-[28px] bg-[#2a2a28] border border-white/[0.06] px-6 py-10 sm:py-12 lg:py-16 flex flex-col items-center justify-center gap-4 aspect-[16/10] lg:aspect-auto lg:min-h-[430px]">
            <KovaLogo
              size={120}
              animated
              bootSequence
              className="w-full max-w-[260px] sm:max-w-[300px] h-auto text-[#f4f3ee]"
            />
            <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#a6a59f]">
              {modeCaption} · Adaptive sync
            </p>
          </div>

          {/* Auth Column */}
          <div className="space-y-5 flex flex-col justify-center">
            {creds ? (
              <div className="space-y-5" data-testid="app-login-handoff-view">
                {/* Editorial Verified Pill */}
                <div className="inline-flex items-center gap-2 rounded-full border border-[#d97757]/35 bg-[#d97757]/12 px-3 py-1 text-[11px] font-mono uppercase tracking-[0.14em] text-[#f5c7b2]">
                  <span className="w-2 h-2 rounded-full bg-[#d97757] animate-pulse" />
                  Session verified · {mode === 'android' ? 'Android' : mode === 'desktop' ? 'Desktop' : 'Web'}
                </div>

                {/* Editorial Display Headline */}
                <div className="space-y-2">
                  <h1 className="font-editorial text-[36px] sm:text-[42px] leading-[1.05] tracking-[-0.025em] text-[#f4f3ee] font-normal">
                    Welcome back
                    <br />
                    to KOVA
                  </h1>
                  <p className="text-sm text-[#a6a59f] leading-relaxed">
                    {mode === 'android'
                      ? 'Your Google session is verified and ready. Tap below to launch right back into the KOVA Android app.'
                      : mode === 'desktop'
                        ? 'Your Google session has been handed back to the KOVA Desktop app. You can close this tab once it signs in.'
                        : 'Your account is connected and synced across your devices.'}
                  </p>
                </div>

                {/* Connected Account Card */}
                <div className="rounded-[22px] border border-white/[0.1] bg-white/[0.04] p-3.5 flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-full bg-[#d97757]/18 border border-[#d97757]/35 text-[#f5c7b2] font-editorial text-xl flex items-center justify-center shrink-0">
                    {(creds.displayName || creds.email || 'K').trim().charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-[#f4f3ee] truncate">
                      {creds.displayName || 'KOVA Listener'}
                    </div>
                    {creds.email && (
                      <div className="text-xs text-[#9d9c95] truncate mt-0.5">
                        {creds.email}
                      </div>
                    )}
                  </div>
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                </div>

                {/* Subtle Auto-Handoff Status Strip */}
                {mode !== 'web' && (
                  <div className="space-y-1.5">
                    <div className="h-1 w-full rounded-full bg-white/[0.08] overflow-hidden">
                      <div className="h-full w-3/4 rounded-full bg-[#d97757] animate-pulse" />
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#9d9c95]">
                      <span>{mode === 'android' ? 'App link ready' : 'Loopback handoff sent'}</span>
                      <span>One-time encrypted token</span>
                    </div>
                  </div>
                )}

                {/* Primary Solid White CTA Pill */}
                {mode === 'android' && (
                  <a
                    href={deepLinkUrl}
                    className="w-full h-[52px] rounded-full bg-white text-[#141413] hover:bg-[#f4f3ee] active:scale-[0.985] text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition shadow-sm whitespace-nowrap"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Open KOVA Android App
                  </a>
                )}

                {/* Secondary Frosted Pill Actions */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  {mode !== 'web' && (
                    <button
                      type="button"
                      onClick={() => void copyToken()}
                      className="flex-1 h-[46px] px-4 rounded-full border border-white/14 bg-white/[0.04] hover:bg-white/[0.09] text-sm font-medium text-[#f4f3ee] inline-flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap"
                    >
                      {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-[#d97757]" />}
                      {copied ? 'Token Copied' : 'Copy Token'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setCreds(null);
                      setStatusMessage(null);
                      setError(null);
                      setCopied(false);
                    }}
                    className={`${mode !== 'web' ? 'sm:flex-none px-5' : 'w-full'} h-[46px] rounded-full border border-white/12 bg-transparent hover:bg-white/[0.06] text-xs font-medium text-[#a6a59f] hover:text-[#f4f3ee] inline-flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap`}
                  >
                    Switch account
                  </button>
                </div>

                {/* Compact Browser-Blocked Fallback Hint */}
                {mode === 'android' && (
                  <p className="text-[11.5px] leading-relaxed text-[#8f8e88] text-center pt-0.5">
                    App didn&apos;t open automatically? Tap <span className="text-[#d6d5ce]">Copy Token</span> above, switch back to KOVA, and paste it into the sign-in screen.
                  </p>
                )}
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <h1 className="font-editorial text-[36px] sm:text-[42px] leading-[1.06] tracking-[-0.025em] text-[#f4f3ee] font-normal">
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
                  <p className="text-sm text-[#9d9c95] leading-relaxed">
                    {mode === 'android'
                      ? 'Sign in once with Google to hand your session straight back to the Android app.'
                      : mode === 'desktop'
                        ? 'Sign in once with Google to hand your session straight back to the Desktop app.'
                        : 'Sign in with Google or email to sync playlists and listening state.'}
                  </p>
                </div>

                {/* Solid Crisp White Continue with Google Pill */}
                <button
                  type="button"
                  data-testid="app-login-google-btn"
                  disabled={googleBusy || busy}
                  onClick={() => void handleGoogleSignIn()}
                  className="w-full h-[52px] rounded-full bg-white text-[#141413] hover:bg-[#f4f3ee] active:scale-[0.985] text-[15px] font-medium inline-flex items-center justify-center gap-2.5 transition cursor-pointer disabled:opacity-60 shadow-sm whitespace-nowrap"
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
                      <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#9d9c95]">
                        OR
                      </span>
                    </div>

                    <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3">
                      <div className="relative flex items-center rounded-full border border-white/18 focus-within:border-[#d97757]/75 bg-transparent transition-colors">
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="Enter your email"
                          autoComplete="email"
                          aria-label="Email address"
                          className="w-full h-[54px] pl-5 pr-14 rounded-full bg-transparent outline-none text-[15px] text-[#f4f3ee] placeholder:text-[#8f8e88]"
                        />
                        <button
                          type="submit"
                          disabled={busy || googleBusy}
                          aria-label={showPasswordStep ? 'Submit sign in' : 'Continue with email'}
                          className="absolute right-2 w-10 h-10 rounded-full bg-[#3a3a36] hover:bg-[#d97757] text-[#f4f3ee] hover:text-[#141413] flex items-center justify-center transition cursor-pointer disabled:opacity-50"
                        >
                          {busy ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <ArrowRight className="w-4 h-4" />
                          )}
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
                              className="w-full h-[46px] px-5 rounded-full border border-white/15 bg-white/[0.03] focus:border-[#d97757]/70 outline-none text-sm text-[#f4f3ee] placeholder:text-[#8f8e88]"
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
                                className="w-full h-[46px] pl-5 pr-12 rounded-full border border-white/15 bg-white/[0.03] focus:border-[#d97757]/70 outline-none text-sm text-[#f4f3ee] placeholder:text-[#8f8e88]"
                              />
                              <button
                                type="button"
                                onClick={() => setShowPassword((v) => !v)}
                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                                className="absolute right-3.5 text-[#8f8e88] hover:text-[#f4f3ee] cursor-pointer"
                              >
                                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                              </button>
                            </div>
                          )}
                          <button
                            type="submit"
                            disabled={busy || googleBusy}
                            className="w-full h-[46px] rounded-full bg-[#d97757] text-[#141413] text-sm font-semibold hover:brightness-105 active:scale-[0.985] transition cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2 whitespace-nowrap"
                          >
                            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                            {tab === 'signup' ? 'Create Account' : tab === 'reset' ? 'Send Reset Link' : 'Sign In'}
                          </button>

                          <div className="flex items-center justify-center gap-4 text-[11.5px] text-[#9d9c95] pt-0.5">
                            {tab !== 'signin' && (
                              <button type="button" onClick={() => setTab('signin')} className="hover:text-white cursor-pointer underline-offset-4 hover:underline">
                                Sign in instead
                              </button>
                            )}
                            {tab !== 'signup' && (
                              <button type="button" onClick={() => setTab('signup')} className="hover:text-white cursor-pointer underline-offset-4 hover:underline">
                                Create account
                              </button>
                            )}
                            {tab !== 'reset' && (
                              <button type="button" onClick={() => setTab('reset')} className="hover:text-white cursor-pointer underline-offset-4 hover:underline">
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
                  <div className="rounded-2xl border border-red-400/25 bg-red-500/10 px-4 py-2.5 text-xs text-red-200 leading-snug">
                    {error}
                  </div>
                )}

                {statusMessage && (
                  <div className="rounded-2xl border border-[#d97757]/30 bg-[#d97757]/12 px-4 py-2.5 text-xs text-[#f5c7b2] leading-snug">
                    {statusMessage}
                  </div>
                )}

                <p className="text-[11.5px] leading-relaxed text-[#94938d] text-center pt-1">
                  By continuing, you sync playlists, likes, and listening history across your KOVA devices.
                </p>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

export default function AppLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-[#141413] text-[#f4f3ee] flex items-center justify-center">
          <KovaLogo size={44} animated bootSequence className="text-[#f4f3ee]" />
        </div>
      }
    >
      <AppLoginContent />
    </Suspense>
  );
}
