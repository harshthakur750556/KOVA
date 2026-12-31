'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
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
import { GoogleLogo } from './GoogleLogo';
import { KovaLogo } from './KovaLogo';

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

  if (code === 'auth/missing-config' || code === 'auth/invalid-api-key' || /auth\/invalid-api-key/i.test(raw)) {
    return {
      needsEmailProviderSetup: false,
      message:
        'Cloud sign-in is not configured in this build. Add your NEXT_PUBLIC_FIREBASE_* variables to your hosting/GitHub build secrets and rebuild to enable login.',
    };
  }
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
  if (code === 'auth/inapp-webview-google-blocked' || /disallowed_useragent/i.test(raw)) {
    return {
      needsEmailProviderSetup: false,
      message: 'Google blocks embedded webviews. Use browser sign-in or email below.',
    };
  }
  return {
    needsEmailProviderSetup: false,
    message: raw.replace(/^Firebase:\s*/i, '').trim() || 'Authentication failed.',
  };
}

/**
 * Minimal cream-white + terracotta-orange starburst brand mark matching the uploaded reference aesthetic.
 */
export function KovaTerracottaBurst({ className = 'w-7 h-7' }: { className?: string }) {
  const rays = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <g transform="translate(18 18)" stroke="#d97757" strokeLinecap="round">
        {rays.map((deg, idx) => (
          <line
            key={deg}
            x1="0"
            y1="3.4"
            x2="0"
            y2={idx % 2 === 0 ? 14.5 : 11.4}
            strokeWidth={idx % 2 === 0 ? 2.5 : 2.1}
            transform={`rotate(${deg})`}
          />
        ))}
      </g>
      <circle cx="18" cy="18" r="3.4" fill="#d97757" />
    </svg>
  );
}

/**
 * Bespoke abstract editorial music artwork inspired by the latest KOVA login design:
 * connected terracotta acoustic nodes + continuous cream soundwave.
 */
export function KovaEditorialMusicArt() {
  return (
    <svg
      viewBox="0 0 340 280"
      fill="none"
      aria-hidden="true"
      className="w-full h-full max-w-[300px] sm:max-w-[330px] mx-auto block"
    >
      {/* Terracotta acoustic hub & harmonic node rays */}
      <g stroke="#d97757" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round">
        <line x1="148" y1="112" x2="86" y2="96" />
        <line x1="148" y1="112" x2="108" y2="54" />
        <line x1="148" y1="112" x2="168" y2="34" />
        <line x1="148" y1="112" x2="262" y2="86" />
        <line x1="148" y1="112" x2="220" y2="122" />
        <line x1="148" y1="112" x2="148" y2="164" />
        <line x1="148" y1="112" x2="176" y2="176" />
      </g>
      <g fill="#d97757">
        <circle cx="148" cy="112" r="19" />
        <circle cx="84" cy="96" r="13.5" />
        <circle cx="107" cy="54" r="12.5" />
        <circle cx="169" cy="34" r="14" />
        <circle cx="264" cy="86" r="15" />
        <circle cx="148" cy="166" r="13" />
        <circle cx="177" cy="176" r="11.5" />
      </g>

      {/* Cream-white organic continuous vinyl-wave / treble ribbon */}
      <path
        d="M52 198 C50 154, 62 154, 66 198 C70 218, 78 140, 84 140 C90 140, 92 212, 100 208 C108 204, 110 132, 118 134 C126 136, 126 206, 138 204 C150 202, 160 180, 174 188 C186 196, 184 238, 224 238 C264 238, 286 204, 270 170 C258 146, 226 146, 212 122 C196 96, 206 58, 240 44"
        stroke="#f4f3ee"
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Delicate acoustic pulse dot */}
      <circle cx="240" cy="44" r="4.5" fill="#f4f3ee" />
    </svg>
  );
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
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPasswordStep, setShowPasswordStep] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tokenOpen, setTokenOpen] = useState(false);
  const [tokenInput, setTokenInput] = useState('');

  const handleEmailAdvance = () => {
    setError(null);
    setNotice(null);
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes('@')) {
      setError('Enter a valid email address to continue.');
      return;
    }
    setShowPasswordStep(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!showPasswordStep && tab !== 'reset') {
      handleEmailAdvance();
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    setBusy(true);
    try {
      if (tab === 'reset') {
        await onPasswordReset(cleanEmail);
        setNotice('Password reset link sent. Check your inbox and spam folder.');
      } else if (tab === 'signup') {
        await onEmailRegister(cleanEmail, password, displayName.trim() || undefined);
        setNotice('Account created and cloud vault connected.');
      } else {
        await onEmailSignIn(cleanEmail, password);
        setNotice('Signed in successfully.');
      }
    } catch (err) {
      const parsed = formatFirebaseAuthError(err);
      setError(parsed.message);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await onGoogleSignIn();
    } catch (err) {
      const parsed = formatFirebaseAuthError(err);
      setError(parsed.message);
    } finally {
      setBusy(false);
    }
  };

  const handleTokenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onTokenSignIn || !tokenInput.trim()) return;
    setError(null);
    setBusy(true);
    try {
      await onTokenSignIn(tokenInput.trim());
      setTokenInput('');
      setNotice('Signed in via recovery token.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid sign-in token.');
    } finally {
      setBusy(false);
    }
  };

  // Signed-in Account Vault view styled cohesively in matte #141413 + terracotta-orange
  if (user) {
    return (
      <div
        data-testid="signin-account-view"
        className="max-w-4xl mx-auto py-4 sm:py-8 px-1 space-y-6"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <KovaLogo size={24} animated={false} className="text-[var(--kova-signal)]" />
            <span className="font-editorial text-[26px] tracking-[-0.02em] text-[var(--kova-text)] leading-none">
              KOVA Account
            </span>
          </div>
          {onBackToPlayer && (
            <button
              type="button"
              onClick={onBackToPlayer}
              className="h-9 px-4 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:bg-[var(--kova-surface-alt)] text-xs font-medium text-[var(--kova-text)] inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>
          )}
        </div>

        <div className="rounded-[28px] border border-[var(--kova-glass-border)] bg-[#1f1f1d] dark:bg-[#1f1f1d] text-[#f4f3ee] p-6 sm:p-8 flex flex-col md:flex-row md:items-center gap-6 justify-between">
          <div className="flex items-center gap-4 min-w-0">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Profile'}
                className="w-16 h-16 rounded-full object-cover border border-white/15 shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-[#d97757]/20 border border-[#d97757]/35 text-[#f08b5f] font-editorial text-2xl flex items-center justify-center shrink-0">
                {(user.displayName || user.email || 'K')[0]?.toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-editorial text-2xl tracking-[-0.02em] truncate">
                  {user.displayName || 'KOVA Listener'}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-[#d97757]/18 border border-[#d97757]/35 text-[10px] font-mono uppercase tracking-wider text-[#f08b5f]">
                  {userRole}
                </span>
              </div>
              <p className="text-sm text-[#a6a59f] truncate mt-0.5">{user.email || 'Cloud Vault Connected'}</p>
              <div className="inline-flex items-center gap-1.5 text-xs text-[#d6d5ce] mt-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#d97757]" />
                {cloudConnected ? 'Cloud sync active across devices' : 'Offline — changes queued locally'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {onForceSync && (
              <button
                type="button"
                onClick={onForceSync}
                className="h-10 px-5 rounded-full bg-white text-[#141413] text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#f4f3ee] transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Sync Now
              </button>
            )}
            {onOpenSync && (
              <button
                type="button"
                onClick={onOpenSync}
                className="h-10 px-5 rounded-full border border-white/15 bg-white/[0.06] hover:bg-white/[0.1] text-xs font-medium text-[#f4f3ee] inline-flex items-center gap-2 transition cursor-pointer"
              >
                <Cloud className="w-3.5 h-3.5" />
                Cloud Vault
              </button>
            )}
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="h-10 px-5 rounded-full border border-white/12 hover:bg-red-500/15 hover:border-red-400/35 text-xs font-medium text-[#f4f3ee] hover:text-red-300 inline-flex items-center gap-2 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="inapp-signin-page"
      className="min-h-[calc(100dvh-7.5rem)] w-full flex items-center justify-center py-3 sm:py-6 px-1"
    >
      <div className="w-full max-w-[440px] lg:max-w-[920px] rounded-[28px] bg-[#141413] border border-white/[0.07] p-5 sm:p-7 lg:p-8 shadow-[0_28px_80px_rgba(0,0,0,0.65)] text-[#f4f3ee]">
        {/* Top Brand Row: Clean KOVA Infinity Mark + Editorial Serif KOVA */}
        <div className="flex items-center justify-between mb-6 lg:mb-8">
          <div className="flex items-center gap-2.5 dark [--kova-signal:#e86f3f] [--kova-on-signal:#111113]">
            <KovaLogo size={22} animated={false} className="text-[#f4f3ee]" />
            <span className="font-editorial text-[28px] tracking-[-0.025em] leading-none text-[#f4f3ee]">
              KOVA
            </span>
          </div>
          {onBackToPlayer && (
            <button
              type="button"
              onClick={onBackToPlayer}
              aria-label="Back to player"
              className="h-9 px-3.5 rounded-full border border-white/12 bg-white/[0.04] hover:bg-white/[0.09] text-xs font-medium text-[#d6d5ce] inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>
          )}
        </div>

        {/* Mobile stacked layout / Desktop sleek 2-column split */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.06fr_1fr] gap-7 lg:gap-10 items-center">
          {/* Center Animated KOVA Logo Card (Poseidon → Bird → Infinity) */}
          <div className="dark [--kova-signal:#e86f3f] [--kova-on-signal:#111113] rounded-[28px] bg-[#2a2a28] border border-white/[0.06] px-6 py-10 sm:py-12 lg:py-16 flex flex-col items-center justify-center aspect-[16/10] lg:aspect-auto lg:min-h-[420px]">
            <KovaLogo
              size={120}
              animated
              bootSequence
              className="w-full max-w-[260px] sm:max-w-[300px] h-auto text-[#f4f3ee]"
            />
          </div>

          {/* Auth Column */}
          <div className="space-y-5 flex flex-col justify-center">
            <div className="space-y-2">
              <h1 className="font-editorial text-[36px] sm:text-[42px] leading-[1.06] tracking-[-0.025em] text-[#f4f3ee] font-normal">
                {tab === 'signup' ? (
                  <>
                    Start your
                    <br />
                    sound vault
                  </>
                ) : tab === 'reset' ? (
                  <>
                    Reset your
                    <br />
                    access key
                  </>
                ) : (
                  <>
                    Music made for
                    <br />
                    deep listening
                  </>
                )}
              </h1>
            </div>

            {/* Solid Crisp White Continue with Google Pill */}
            <button
              type="button"
              data-testid="signin-google-btn"
              disabled={busy}
              onClick={() => void handleGoogle()}
              className="w-full h-[52px] rounded-full bg-white text-[#141413] hover:bg-[#f4f3ee] active:scale-[0.985] text-[15px] font-medium inline-flex items-center justify-center gap-2.5 transition cursor-pointer disabled:opacity-60 shadow-sm"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#141413]" />
              ) : (
                <GoogleLogo className="w-[18px] h-[18px]" />
              )}
              Continue with Google
            </button>

            {onGoogleBrowserFallback && appRuntimeKind !== 'web' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void onGoogleBrowserFallback()}
                className="w-full h-9 rounded-full border border-white/12 text-xs text-[#c7c6bf] hover:text-white hover:bg-white/[0.05] inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open Google sign-in in browser
              </button>
            )}

            {/* Subtle OR Divider */}
            <div className="flex items-center justify-center">
              <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#9d9c95]">
                OR
              </span>
            </div>

            {/* Outline Rounded-Full Email Pill + Circular Arrow Submit */}
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
              <div className="relative flex items-center rounded-full border border-white/18 focus-within:border-[#d97757]/75 bg-transparent transition-colors">
                <input
                  type="email"
                  autoComplete="email"
                  data-testid="signin-email-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email"
                  aria-label="Email address"
                  className="w-full h-[54px] pl-5 pr-14 rounded-full bg-transparent outline-none text-[15px] text-[#f4f3ee] placeholder:text-[#8f8e88]"
                />
                <button
                  type="submit"
                  data-testid="signin-email-next-btn"
                  disabled={busy}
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
                        autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
                        data-testid="signin-password-input"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={tab === 'signup' ? 'Create password (6+ chars)' : 'Enter password'}
                        aria-label="Password"
                        className="w-full h-[46px] pl-5 pr-12 rounded-full border border-white/15 bg-white/[0.03] focus:border-[#d97757]/70 outline-none text-sm text-[#f4f3ee] placeholder:text-[#8f8e88]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3.5 text-[#8f8e88] hover:text-[#f4f3ee] cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  )}

                  <button
                    type="submit"
                    data-testid="signin-submit-btn"
                    disabled={busy}
                    className="w-full h-[46px] rounded-full bg-[#d97757] text-[#141413] text-sm font-semibold hover:brightness-105 active:scale-[0.985] transition cursor-pointer disabled:opacity-60"
                  >
                    {tab === 'signup'
                      ? 'Create Account'
                      : tab === 'reset'
                        ? 'Send Reset Link'
                        : 'Sign In'}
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

              {error && (
                <div className="rounded-2xl border border-red-400/25 bg-red-500/10 px-4 py-2.5 text-xs text-red-200 leading-snug">
                  {error}
                </div>
              )}
              {notice && (
                <div className="rounded-2xl border border-[#d97757]/30 bg-[#d97757]/12 px-4 py-2.5 text-xs text-[#f5c7b2] leading-snug">
                  {notice}
                </div>
              )}
            </form>

            {/* Optional Advanced Recovery Token Disclosure */}
            {onTokenSignIn && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setTokenOpen((v) => !v)}
                  className="mx-auto flex items-center gap-1 text-[11px] text-[#8f8e88] hover:text-[#d6d5ce] cursor-pointer"
                >
                  Recovery token
                  <ChevronDown className={`w-3 h-3 transition-transform ${tokenOpen ? 'rotate-180' : ''}`} />
                </button>
                {tokenOpen && (
                  <form onSubmit={(e) => void handleTokenSubmit(e)} className="mt-2 flex gap-2">
                    <input
                      type="text"
                      value={tokenInput}
                      onChange={(e) => setTokenInput(e.target.value)}
                      placeholder="Paste Firebase custom token"
                      className="flex-1 h-9 px-3 rounded-full border border-white/12 bg-white/[0.03] text-xs text-[#f4f3ee] placeholder:text-[#7c7b75] outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy || !tokenInput.trim()}
                      className="h-9 px-4 rounded-full bg-white/12 hover:bg-white/20 text-xs font-medium text-white cursor-pointer disabled:opacity-40"
                    >
                      Apply
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* Centered Muted Footer Disclaimer matching reference */}
            <p className="text-[11.5px] leading-relaxed text-[#94938d] text-center pt-1">
              By continuing, you sync playlists, likes, and listening history across your KOVA devices.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
