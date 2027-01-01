'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { User } from 'firebase/auth';
import {
  Activity,
  ArrowUpRight,
  Crown,
  Loader2,
  Lock,
  LogIn,
  Moon,
  Radio,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  processAuthRedirectResult,
  signInWithGoogleVault,
  subscribeAdminRealtimeData,
  subscribeAuth,
  subscribeMyEffectiveRole,
  type VerifiedRoleResponse,
} from '@/lib/firebase';
import { canAccessAdmin, isCreatorAccount } from '@/lib/rbac';
import { mergeUniqueAnalyticsEvents } from '@/lib/vercel-analytics-bridge';
import { resolveApiUrl } from '@/lib/api-url';
import { getMoodTheme, getSeasonDisplayName } from '@/lib/atmosphere';
import { useKovaThemeSync } from '@/hooks/use-kova-theme';
import { AdminConsoleView, type AdminOverviewPayload } from '@/components/AdminConsoleView';
import type { CloudflareAdminAnalyticsPayload } from '@/components/CloudflareAnalyticsPanel';
import { KovaLogo } from '@/components/KovaLogo';
import { KovaAmbientBackdrop } from '@/components/SeasonalAtmosphere';
import { ScrollReveal } from '@/components/ScrollReveal';

export default function AdminConsolePage() {
  const { theme, toggleTheme, seasonMode, setSeasonMode, activeSeason, moodTheme, uiSkin } = useKovaThemeSync();
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [roleInfo, setRoleInfo] = useState<VerifiedRoleResponse | null>(null);
  const [overview, setOverview] = useState<AdminOverviewPayload | null>(null);
  const [vercelMeta, setVercelMeta] = useState<{
    sdkInstalled?: boolean;
    sdkPackage?: string;
    deploymentEnv?: string;
    region?: string;
    vercelApiConnected?: boolean;
    hasToken?: boolean;
    hasProjectId?: boolean;
    hasTeamId?: boolean;
    missingEnvVars?: string[];
    apiError?: string | null;
    checkedAt?: string;
    projectInfo?: {
      name?: string;
      framework?: string;
      latestDeploymentState?: string;
      analyticsEnabled?: boolean;
    } | null;
  } | null>(null);
  const [cloudflareData, setCloudflareData] = useState<CloudflareAdminAnalyticsPayload | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const moodDef = getMoodTheme(moodTheme);
  const seasonLabel = getSeasonDisplayName(activeSeason);

  useEffect(() => {
    void processAuthRedirectResult();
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
      let idToken = await u.getIdToken();
      let [res, vaRes, cfRes] = await Promise.all([
        fetch(resolveApiUrl('/api/admin/overview'), {
          headers: { Authorization: `Bearer ${idToken}` },
          cache: 'no-store',
        }),
        fetch(resolveApiUrl('/api/admin/vercel-analytics'), {
          headers: { Authorization: `Bearer ${idToken}` },
          cache: 'no-store',
        }).catch(() => null),
        fetch(resolveApiUrl('/api/admin/cloudflare-analytics'), {
          headers: { Authorization: `Bearer ${idToken}` },
          cache: 'no-store',
        }).catch(() => null),
      ]);
      if (res.status === 401 || vaRes?.status === 401 || cfRes?.status === 401) {
        idToken = await u.getIdToken(true);
        [res, vaRes, cfRes] = await Promise.all([
          fetch(resolveApiUrl('/api/admin/overview'), {
            headers: { Authorization: `Bearer ${idToken}` },
            cache: 'no-store',
          }),
          fetch(resolveApiUrl('/api/admin/vercel-analytics'), {
            headers: { Authorization: `Bearer ${idToken}` },
            cache: 'no-store',
          }).catch(() => null),
          fetch(resolveApiUrl('/api/admin/cloudflare-analytics'), {
            headers: { Authorization: `Bearer ${idToken}` },
            cache: 'no-store',
          }).catch(() => null),
        ]);
      }
      if (res.ok) {
        setSyncError(null);
        const json = (await res.json()) as AdminOverviewPayload;
        setOverview((prev) => ({
          ...json,
          analyticsEvents: mergeUniqueAnalyticsEvents(
            json.analyticsEvents || [],
            prev?.analyticsEvents || [],
          ),
        }));
      } else {
        setSyncError(`Admin analytics endpoint returned HTTP ${res.status}. Sign out and sign back in if your session expired.`);
      }
      if (vaRes && vaRes.ok) {
        const meta = (await vaRes.json()) as NonNullable<typeof vercelMeta>;
        setVercelMeta(meta);
      } else if (vaRes) {
        setVercelMeta((prev) => ({
          ...prev,
          vercelApiConnected: false,
          apiError: `Vercel Analytics endpoint returned HTTP ${vaRes.status}.`,
        }));
      } else {
        setVercelMeta((prev) => ({
          ...prev,
          vercelApiConnected: false,
          apiError: 'Unable to reach /api/admin/vercel-analytics from this build.',
        }));
      }
      if (cfRes && cfRes.ok) {
        const cf = (await cfRes.json()) as CloudflareAdminAnalyticsPayload;
        setCloudflareData(cf);
      }
    } catch {
      setSyncError('Unable to reach /api/admin/overview. Check your network connection and retry.');
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!isCreator || !user) return;
    let cancelled = false;
    void (async () => {
      try {
        const idToken = await user.getIdToken();
        const [res, vaRes, cfRes] = await Promise.all([
          fetch(resolveApiUrl('/api/admin/overview'), {
            headers: { Authorization: `Bearer ${idToken}` },
            cache: 'no-store',
          }),
          fetch(resolveApiUrl('/api/admin/vercel-analytics'), {
            headers: { Authorization: `Bearer ${idToken}` },
            cache: 'no-store',
          }).catch(() => null),
          fetch(resolveApiUrl('/api/admin/cloudflare-analytics'), {
            headers: { Authorization: `Bearer ${idToken}` },
            cache: 'no-store',
          }).catch(() => null),
        ]);
        if (res.ok && !cancelled) {
          const json = (await res.json()) as AdminOverviewPayload;
          setOverview((prev) => ({
            ...json,
            analyticsEvents: mergeUniqueAnalyticsEvents(
              json.analyticsEvents || [],
              prev?.analyticsEvents || [],
            ),
          }));
        }
        if (vaRes && vaRes.ok && !cancelled) {
          const meta = (await vaRes.json()) as NonNullable<typeof vercelMeta>;
          setVercelMeta(meta);
        } else if (vaRes && !cancelled) {
          setVercelMeta((prev) => ({
            ...prev,
            vercelApiConnected: false,
            apiError: `Vercel Analytics endpoint returned HTTP ${vaRes.status}.`,
          }));
        }
        if (cfRes && cfRes.ok && !cancelled) {
          const cf = (await cfRes.json()) as CloudflareAdminAnalyticsPayload;
          setCloudflareData(cf);
        }
      } catch {
        /* realtime listener will populate */
      }
    })();

    const unsubRealtime = subscribeAdminRealtimeData(
      (snap) => {
        if (cancelled) return;
        setOverview((prev) => {
          const hasAnalyticsInputs = snap.received.presence || snap.received.activityLogs;
          return {
            admin: prev?.admin || {
              uid: user.uid,
              email: user.email || '',
              displayName: user.displayName || 'xeno',
            },
            analytics: hasAnalyticsInputs ? snap.analytics : prev?.analytics || snap.analytics,
            roles: snap.received.roles ? snap.roles : prev?.roles || snap.roles,
            invites: snap.received.invites ? snap.invites : prev?.invites || snap.invites,
            users: snap.received.users ? snap.users : prev?.users || snap.users,
            feedback: snap.received.feedback ? snap.feedback : prev?.feedback || snap.feedback,
            chosenCircle: snap.received.chosenCircle
              ? snap.chosenCircle
              : prev?.chosenCircle || snap.chosenCircle,
            onlineDirectory: snap.received.onlineDirectory
              ? snap.onlineDirectory
              : prev?.onlineDirectory || snap.onlineDirectory,
            analyticsEvents: snap.received.analyticsEvents
              ? mergeUniqueAnalyticsEvents(snap.analyticsEvents, prev?.analyticsEvents || [])
              : prev?.analyticsEvents || snap.analyticsEvents,
            activityLogs: prev?.activityLogs,
            cloudflareAnalytics: prev?.cloudflareAnalytics,
            generatedAt: snap.updatedAt,
          };
        });
      },
      (err) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'Realtime analytics listener failed.';
        setSyncError(`Firestore live stream (${msg})`);
      },
    );
    const pollLatest = () => {
      if (cancelled || document.hidden) return;
      void (async () => {
        try {
          const idToken = await user.getIdToken();
          const [res, vaRes, cfRes] = await Promise.all([
            fetch(resolveApiUrl('/api/admin/overview'), {
              headers: { Authorization: `Bearer ${idToken}` },
              cache: 'no-store',
            }),
            fetch(resolveApiUrl('/api/admin/vercel-analytics'), {
              headers: { Authorization: `Bearer ${idToken}` },
              cache: 'no-store',
            }).catch(() => null),
            fetch(resolveApiUrl('/api/admin/cloudflare-analytics'), {
              headers: { Authorization: `Bearer ${idToken}` },
              cache: 'no-store',
            }).catch(() => null),
          ]);
          if (res.ok && !cancelled) {
            const json = (await res.json()) as AdminOverviewPayload;
            setOverview((prev) => ({
              ...json,
              analyticsEvents: mergeUniqueAnalyticsEvents(
                json.analyticsEvents || [],
                prev?.analyticsEvents || [],
              ),
            }));
          }
          if (vaRes && vaRes.ok && !cancelled) {
            const meta = (await vaRes.json()) as NonNullable<typeof vercelMeta>;
            setVercelMeta(meta);
          }
          if (cfRes && cfRes.ok && !cancelled) {
            const cf = (await cfRes.json()) as CloudflareAdminAnalyticsPayload;
            setCloudflareData(cf);
          }
        } catch {
          /* silent retry on next poll tick */
        }
      })();
    };

    const pollTimer = window.setInterval(pollLatest, 15_000);
    const onVisibility = () => {
      if (!document.hidden) pollLatest();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(pollTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      unsubRealtime();
    };
  }, [isCreator, user]);

  const handleGrantChosen = async (payload: { email: string; note?: string }) => {
    if (!user) return { ok: false, error: 'Not authenticated' };
    const idToken = await user.getIdToken();
    const res = await fetch(resolveApiUrl('/api/admin/roles'), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: payload.email, note: payload.note, role: 'vip' }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) return { ok: false, error: json.error || 'Failed to add Chosen One.' };
    return { ok: true };
  };

  const handleRevokeChosen = async (payload: { email?: string; uid?: string }) => {
    if (!user) return { ok: false, error: 'Not authenticated' };
    const idToken = await user.getIdToken();
    const qs = new URLSearchParams();
    if (payload.email) qs.set('email', payload.email);
    if (payload.uid) qs.set('uid', payload.uid);
    const res = await fetch(resolveApiUrl(`/api/admin/roles?${qs.toString()}`), {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${idToken}` },
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) return { ok: false, error: json.error || 'Failed to remove Chosen One.' };
    return { ok: true };
  };

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogleVault();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
    } finally {
      setSigningIn(false);
    }
  };

  if (!authReady || (user && !roleInfo)) {
    return (
      <div
        data-skin={uiSkin}
        data-mood={moodTheme}
        data-season={activeSeason ?? 'none'}
        className="relative min-h-dvh bg-[var(--kova-bg)] text-[var(--kova-text)] flex flex-col items-center justify-center gap-3 p-6 overflow-hidden"
      >
        <KovaAmbientBackdrop season={activeSeason} theme={theme} skinId={uiSkin} />
        <div className="relative z-10 flex flex-col items-center gap-3">
          <Loader2 className="w-6 h-6 text-[var(--kova-signal)] animate-spin" />
          <p className="text-xs text-[var(--kova-muted)]">Verifying creator credentials...</p>
        </div>
      </div>
    );
  }

  if (!user || !isCreator) {
    return (
      <div
        data-skin={uiSkin}
        data-mood={moodTheme}
        data-season={activeSeason ?? 'none'}
        className="relative min-h-dvh bg-[var(--kova-bg)] text-[var(--kova-text)] flex flex-col overflow-x-hidden"
      >
        <KovaAmbientBackdrop season={activeSeason} theme={theme} skinId={uiSkin} />

        {/* Clean Matte Editorial Header */}
        <header className="relative z-20 h-14 px-4 sm:px-8 border-b border-[var(--kova-line)] bg-[var(--kova-bg)] flex items-center justify-between gap-8">
          <Link href="/" className="flex items-center gap-2 whitespace-nowrap shrink-0" aria-label="KOVA Home">
            <KovaLogo size={20} className="text-[var(--kova-text)] shrink-0" />
            <span
              data-testid="admin-brand-wordmark"
              className="relative inline-flex items-baseline gap-0.5 leading-none"
            >
              <span className="font-editorial italic text-[24px] tracking-[-0.03em] text-[var(--kova-text)] font-medium">
                Ko
              </span>
              <span className="font-editorial text-[22px] tracking-[0.06em] uppercase text-[var(--kova-text)] font-normal">
                va
              </span>
              <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[var(--kova-signal)] ml-0.5 -translate-y-2.5 shrink-0" />
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-[var(--kova-muted)]">
            <Link href="/" className="hover:text-[var(--kova-text)] transition whitespace-nowrap shrink-0">
              Player
            </Link>
            <span className="text-[var(--kova-text)] font-semibold whitespace-nowrap shrink-0">
              Creator Console
            </span>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              data-testid="admin-theme-toggle"
              className="w-9 h-9 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:bg-[var(--kova-surface-alt)] flex items-center justify-center text-[var(--kova-text)] transition cursor-pointer shrink-0"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-[var(--kova-signal)]" /> : <Moon className="w-4 h-4 text-[var(--kova-signal)]" />}
            </button>
            <Link
              href="/"
              className="h-9 px-4 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:bg-[var(--kova-surface-alt)] text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
            >
              Open Player
              <ArrowUpRight className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
            </Link>
          </div>
        </header>

        {/* Matte Obsidian Split Creator Gate */}
        <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-8 py-10">
          <ScrollReveal immediate y={16} className="w-full max-w-5xl">
            <div
              data-testid="admin-access-gate"
              className="w-full rounded-[28px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] overflow-hidden shadow-[0_24px_64px_rgba(0,0,0,0.42)] grid lg:grid-cols-12 items-stretch"
            >
              {/* Left Primary Action Column */}
              <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-between gap-8">
                <div className="space-y-5">
                  <div className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.18em] text-[var(--kova-signal-text)] font-medium">
                    <ShieldCheck className="w-3.5 h-3.5 text-[var(--kova-signal)] shrink-0" />
                    <span>Creator Operations</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[var(--kova-muted)]">{seasonLabel}</span>
                  </div>

                  <div className="space-y-3">
                    <h1 className="font-editorial text-4xl sm:text-[50px] tracking-[-0.025em] text-[var(--kova-text)] leading-[0.98] text-balance font-normal">
                      {user ? 'Creator Verification Required' : 'KOVA Creator Console'}
                    </h1>
                    <p className="text-sm text-[var(--kova-muted)] leading-relaxed max-w-lg">
                      {user
                        ? `${user.email || 'This account'} does not have creator permissions. Sign in with the verified KOVA creator account to manage live analytics and Chosen Ones.`
                        : 'Monitor live Cloudflare & Vercel Analytics, active listeners, and manage your exclusive Chosen Ones circle from one obsidian command deck.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {!user && (
                      <button
                        type="button"
                        onClick={() => void handleSignIn()}
                        disabled={signingIn}
                        data-testid="admin-signin-btn"
                        className="h-11 px-6 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {signingIn ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <LogIn className="w-4 h-4" />
                        )}
                        Sign in as Creator
                      </button>
                    )}
                    <Link
                      href="/"
                      className="h-11 px-6 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-glass-border-hover)] text-xs font-semibold text-[var(--kova-text)] inline-flex items-center justify-center transition whitespace-nowrap shrink-0"
                    >
                      Return to Player
                    </Link>
                  </div>
                  {authError && (
                    <div className="rounded-2xl border border-rose-500/25 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-400">
                      {authError}
                    </div>
                  )}
                </div>

                <div className="pt-5 border-t border-[var(--kova-line)] flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] font-mono text-[var(--kova-muted)]">
                  <span>Role-Verified Firebase Auth</span>
                  <span aria-hidden="true">·</span>
                  <span>Live Vercel Analytics</span>
                  <span aria-hidden="true">·</span>
                  <span>{moodDef.name}</span>
                </div>
              </div>

              {/* Right Console Modules Column */}
              <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-[var(--kova-line)] bg-[var(--kova-bg)]/70 p-7 sm:p-9 flex flex-col justify-between gap-6">
                <div className="flex items-center justify-between text-xs text-[var(--kova-muted)]">
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-[var(--kova-text)]">Console Modules</span>
                  <span className="font-mono text-[10.5px]">{moodDef.name}</span>
                </div>

                <div className="divide-y divide-[var(--kova-glass-border)]">
                  {[
                    {
                      icon: Activity,
                      title: 'Live Vercel Analytics Pro',
                      desc: 'Real-time graphs, visitors, bounce rate, UTM campaigns, devices, geo, and Core Web Vitals.',
                    },
                    {
                      icon: Crown,
                      title: 'Chosen Ones (Creator Friends)',
                      desc: 'Add friends to the exclusive Settings shared space to see live music and stats together.',
                    },
                    {
                      icon: Radio,
                      title: 'Online Member Finder & Telemetry',
                      desc: 'Locate active online listeners across KOVA and review live feedback in real time.',
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div key={item.title} className="py-3.5 first:pt-0 last:pb-0 flex items-start gap-3">
                        <div className="w-8 h-8 rounded-xl bg-[var(--kova-signal)]/12 text-[var(--kova-signal)] flex items-center justify-center shrink-0 mt-0.5">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--kova-text)]">{item.title}</div>
                          <p className="text-xs text-[var(--kova-muted)] leading-relaxed mt-0.5">{item.desc}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between text-[11px] text-[var(--kova-muted)] pt-3 border-t border-[var(--kova-glass-border)]">
                  <span className="inline-flex items-center gap-1.5">
                    {user ? (
                      <Lock className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                    )}
                    {user ? 'Restricted session' : 'Creator account required'}
                  </span>
                  <Link href="/" className="text-[var(--kova-signal-text)] hover:underline font-medium whitespace-nowrap">
                    Kova Player
                  </Link>
                </div>
              </div>
            </div>
          </ScrollReveal>
        </main>
      </div>
    );
  }

  if (!overview) {
    return (
      <div
        data-skin={uiSkin}
        data-mood={moodTheme}
        data-season={activeSeason ?? 'none'}
        className="relative min-h-dvh bg-[var(--kova-bg)] text-[var(--kova-text)] flex flex-col items-center justify-center gap-3 p-6 overflow-hidden"
      >
        <KovaAmbientBackdrop season={activeSeason} theme={theme} skinId={uiSkin} />
        <div className="relative z-10 flex flex-col items-center gap-3">
          <Loader2 className="w-6 h-6 text-[var(--kova-signal)] animate-spin" />
          <p className="text-xs text-[var(--kova-muted)]">Connecting live studio &amp; analytics...</p>
        </div>
      </div>
    );
  }

  return (
    <AdminConsoleView
      overview={overview}
      vercelMeta={vercelMeta}
      cloudflareData={cloudflareData}
      theme={theme}
      onToggleTheme={toggleTheme}
      seasonMode={seasonMode}
      onChangeSeasonMode={setSeasonMode}
      activeSeason={activeSeason}
      moodTheme={moodTheme}
      uiSkin={uiSkin}
      refreshing={refreshing}
      syncError={syncError}
      onRefresh={() => void fetchOverview(user)}
      onGrantChosen={handleGrantChosen}
      onRevokeChosen={handleRevokeChosen}
    />
  );
}
