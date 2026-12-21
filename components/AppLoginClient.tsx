'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  GoogleAuthProvider,
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  type UserCredential,
} from 'firebase/auth';
import { ArrowLeft, Check, CheckCircle2, Copy, ExternalLink, Loader2, LogIn, ShieldCheck } from 'lucide-react';
import { getFirebaseAuth, getGoogleProvider } from '@/lib/firebase';
import { buildAndroidDeepLink, encodeGoogleHandoffToken, type GoogleHandoffCredentials } from '@/lib/auth-handoff';
import { useKovaThemeSync } from '@/hooks/use-kova-theme';
import { KovaLogo } from '@/components/KovaLogo';
import { KovaAmbientBackdrop } from '@/components/SeasonalAtmosphere';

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
  const mode = searchParams.get('mode') === 'android' ? 'android' : searchParams.get('mode') === 'desktop' ? 'desktop' : 'web';
  const callbackUrl = searchParams.get('callback');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creds, setCreds] = useState<GoogleHandoffCredentials | null>(null);
  const [copied, setCopied] = useState(false);

  const completeHandoff = useCallback(
    (result: UserCredential) => {
      const oauthCred = GoogleAuthProvider.credentialFromResult(result);
      const idToken = oauthCred?.idToken || undefined;
      const accessToken = oauthCred?.accessToken || undefined;

      if (!idToken && !accessToken) {
        setError('Google sign-in completed, but no reusable credential token was returned. Try signing in again.');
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
        const deepLink = buildAndroidDeepLink(nextCreds);
        window.location.href = deepLink;
      }
    },
    [callbackUrl, mode],
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const result = await getRedirectResult(getFirebaseAuth());
        if (active && result) {
          completeHandoff(result);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to complete Google sign-in redirect.');
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [completeHandoff]);

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setError(null);
    const authInstance = getFirebaseAuth();
    const provider = getGoogleProvider();
    try {
      const result = await signInWithPopup(authInstance, provider);
      completeHandoff(result);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        await signInWithRedirect(authInstance, provider);
        return;
      }
      if (code !== 'auth/popup-closed-by-user') {
        setError(err instanceof Error ? err.message : 'Could not sign in with Google.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handoffToken = creds ? encodeGoogleHandoffToken(creds) : '';
  const deepLinkUrl = creds ? buildAndroidDeepLink(creds) : '';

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

  return (
    <div
      data-skin={uiSkin}
      data-mood={moodTheme}
      data-season={activeSeason ?? 'none'}
      className="relative min-h-dvh bg-[var(--kova-bg)] text-[var(--kova-text)] flex flex-col items-center justify-center p-5 overflow-hidden"
    >
      <KovaAmbientBackdrop season={activeSeason} theme={theme} skinId={uiSkin} />

      <div
        data-testid="app-login-card"
        className="relative z-10 w-full max-w-md rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl p-7 shadow-[0_24px_64px_rgba(0,0,0,0.28)] space-y-6"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <KovaLogo size={24} className="text-[var(--kova-text)]" />
            <span className="font-calligraphy text-[28px] leading-none pt-0.5 text-[var(--kova-text)]">
              Kova
            </span>
          </div>
          <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--kova-signal-text)]">
            {mode === 'android' ? 'Android App Auth' : mode === 'desktop' ? 'Desktop App Auth' : 'Google Sign-In'}
          </span>
        </div>

        <div className="space-y-2">
          <h1 className="font-shoulders text-4xl uppercase tracking-tight text-[var(--kova-text)] leading-none">
            Sign in with Gmail
          </h1>
          <p className="text-xs sm:text-sm text-[var(--kova-muted)] leading-relaxed">
            {mode === 'android'
              ? 'Authenticate with your Google account in your system browser, then return directly to the KOVA Android app.'
              : mode === 'desktop'
                ? 'Authenticate with your Google account and this page will hand your session straight back to the KOVA Desktop app.'
                : 'Connect your Google account to synchronize your KOVA playlists and listening preferences across devices.'}
          </p>
        </div>

        {error && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {!creds ? (
          <button
            type="button"
            data-testid="app-login-google-btn"
            disabled={busy}
            onClick={() => void handleGoogleSignIn()}
            className="w-full h-12 rounded-2xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-sm font-semibold inline-flex items-center justify-center gap-2.5 hover:brightness-105 active:scale-[0.99] transition cursor-pointer disabled:opacity-60 shadow-[0_10px_24px_var(--kova-glow-a)]"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
            Continue with Google
          </button>
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                Signed in{creds.email ? ` as ${creds.email}` : ''}
              </div>
              <p className="text-xs text-[var(--kova-muted)]">
                {mode === 'android'
                  ? 'Tap below to reopen the KOVA Android app, or copy your one-time Sign-In Token if your browser blocked deep links.'
                  : mode === 'desktop'
                    ? 'Returning your credentials to the KOVA Desktop app…'
                    : 'Your Google Cloud Sync session is active.'}
              </p>
            </div>

            {mode === 'android' && (
              <a
                href={deepLinkUrl}
                className="w-full h-11 rounded-2xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 transition"
              >
                <ExternalLink className="w-4 h-4" />
                Open KOVA Android App
              </a>
            )}

            {mode !== 'web' && (
              <button
                type="button"
                onClick={() => void copyToken()}
                className="w-full h-11 rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] text-xs font-semibold text-[var(--kova-text)] inline-flex items-center justify-center gap-2 hover:border-[var(--kova-signal)] transition cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4 text-[var(--kova-signal)]" />}
                {copied ? 'Sign-In Token Copied' : 'Copy Sign-In Token'}
              </button>
            )}
          </div>
        )}

        <div className="pt-4 border-t border-[var(--kova-glass-border)] flex items-center justify-between text-xs text-[var(--kova-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
            Firebase Auth
          </span>
          <Link href="/" className="inline-flex items-center gap-1 hover:text-[var(--kova-text)] transition">
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Player
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function AppLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-black text-white flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      }
    >
      <AppLoginContent />
    </Suspense>
  );
}
