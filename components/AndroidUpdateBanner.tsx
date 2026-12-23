'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Loader2, X, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { AndroidReleaseVersionInfo } from '@/lib/types';
import { fetchClientLatestReleaseInfo, isNewerAndroidRelease } from '@/lib/release-links';

interface KovaAndroidUpdaterBridge {
  getInstalledAppVersion?: () => string;
  downloadAndInstallApk?: (url: string, versionName: string) => boolean;
}

interface InstalledAppVersion {
  versionName: string;
  versionCode: number;
}

interface UpdateProgressEventDetail {
  status?: 'downloading' | 'installing' | 'permission' | 'error';
  percent?: number;
  message?: string;
}

const DISMISSED_KEY = 'kova_dismissed_apk_version';
const RECHECK_THROTTLE_MS = 120_000;

function getReleaseDismissKey(info: AndroidReleaseVersionInfo): string {
  return `${info.versionName}#${info.versionCode ?? 0}`;
}

export function AndroidUpdateBanner() {
  const [installed, setInstalled] = useState<InstalledAppVersion | null>(null);
  const [availableUpdate, setAvailableUpdate] = useState<AndroidReleaseVersionInfo | null>(null);
  const [phase, setPhase] = useState<'idle' | 'downloading' | 'installing' | 'permission' | 'error'>('idle');
  const [percent, setPercent] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const lastCheckAtRef = useRef<number>(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const bridge = (window as unknown as { KovaAndroidUpdater?: KovaAndroidUpdaterBridge })
      .KovaAndroidUpdater;
    if (!bridge?.getInstalledAppVersion) return;

    let current: InstalledAppVersion = { versionName: '0.0.0', versionCode: 0 };
    try {
      const parsed = JSON.parse(bridge.getInstalledAppVersion()) as Partial<InstalledAppVersion>;
      current = {
        versionName: String(parsed.versionName || '0.0.0'),
        versionCode: Number(parsed.versionCode || 0),
      };
    } catch {
      return;
    }

    let cancelled = false;

    const runCheck = async (force = false) => {
      const now = Date.now();
      if (!force && now - lastCheckAtRef.current < RECHECK_THROTTLE_MS) return;
      lastCheckAtRef.current = now;
      try {
        const release = await fetchClientLatestReleaseInfo({ bypassCache: force });
        if (cancelled || !release?.androidVersion) return;
        const latest = release.androidVersion;
        if (!latest.downloadUrl) return;
        if (!isNewerAndroidRelease(current, latest)) return;

        const dismissToken = getReleaseDismissKey(latest);
        try {
          const savedDismissed = window.localStorage.getItem(DISMISSED_KEY);
          if (savedDismissed === dismissToken || savedDismissed === latest.versionName) {
            return;
          }
        } catch {
          /* ignore storage restrictions */
        }

        setInstalled(current);
        setAvailableUpdate(latest);
        setDismissed(false);
      } catch {
        /* non-fatal update check error */
      }
    };

    const initialTimer = window.setTimeout(() => {
      void runCheck(true);
    }, 0);

    const onVisibilityOrForeground = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void runCheck(false);
    };

    const onProgress = (ev: Event) => {
      const detail = (ev as CustomEvent<UpdateProgressEventDetail>).detail || {};
      if (detail.status === 'downloading') {
        setPhase('downloading');
        setPercent(typeof detail.percent === 'number' ? Math.max(0, Math.min(100, detail.percent)) : 0);
        setMessage(detail.message || 'Downloading update...');
      } else if (detail.status === 'installing') {
        setPhase('installing');
        setPercent(100);
        setMessage(detail.message || 'Opening Android installer...');
      } else if (detail.status === 'permission') {
        setPhase('permission');
        setDismissed(false);
        setMessage(detail.message || 'Allow KOVA to install updates, then tap Upgrade Now again.');
      } else if (detail.status === 'error') {
        setPhase('error');
        setDismissed(false);
        setMessage(detail.message || 'Update failed. Check your connection or signing key.');
      }
    };

    window.addEventListener('kova-apk-update-progress', onProgress);
    window.addEventListener('kova-bg-foreground', onVisibilityOrForeground);
    document.addEventListener('visibilitychange', onVisibilityOrForeground);
    return () => {
      cancelled = true;
      window.clearTimeout(initialTimer);
      window.removeEventListener('kova-apk-update-progress', onProgress);
      window.removeEventListener('kova-bg-foreground', onVisibilityOrForeground);
      document.removeEventListener('visibilitychange', onVisibilityOrForeground);
    };
  }, []);

  const handleUpgrade = useCallback(() => {
    if (!availableUpdate || typeof window === 'undefined') return;
    const bridge = (window as unknown as { KovaAndroidUpdater?: KovaAndroidUpdaterBridge })
      .KovaAndroidUpdater;
    if (!bridge?.downloadAndInstallApk) return;
    setPhase('downloading');
    setPercent(0);
    setMessage(`Downloading v${availableUpdate.versionName}...`);
    bridge.downloadAndInstallApk(availableUpdate.downloadUrl, availableUpdate.versionName);
  }, [availableUpdate]);

  const handleDismiss = useCallback(() => {
    if (availableUpdate && typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(DISMISSED_KEY, getReleaseDismissKey(availableUpdate));
      } catch {
        /* ignore */
      }
    }
    setDismissed(true);
  }, [availableUpdate]);

  if (!availableUpdate || !installed || (dismissed && phase !== 'permission' && phase !== 'error')) {
    return null;
  }

  const isBusy = phase === 'downloading' || phase === 'installing';

  return (
    <div
      data-testid="android-update-banner"
      className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+148px)] z-[70] mx-auto max-w-md rounded-2xl border border-[var(--kova-signal)]/40 bg-[var(--kova-glass-strong)] backdrop-blur-2xl shadow-[0_14px_40px_rgba(0,0,0,0.45)] p-3.5 text-[var(--kova-text)]"
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--kova-signal-text)]">
            {phase === 'error' || phase === 'permission' ? (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-500" />
            ) : phase === 'installing' ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
            ) : (
              <Download className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>Update Available</span>
          </div>
          <div className="text-[11px] font-mono text-[var(--kova-muted)] truncate">
            v{installed.versionName} → v{availableUpdate.versionName}
          </div>
          {message && (
            <div className="text-[11px] text-[var(--kova-muted)] leading-snug">{message}</div>
          )}
        </div>

        {!isBusy && (
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss update banner"
            className="rounded-lg p-1 text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-glass)] transition cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {phase === 'downloading' && (
        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--kova-glass)] border border-[var(--kova-glass-border)]">
          <div
            className="h-full bg-[var(--kova-signal)] transition-all duration-200"
            style={{ width: `${percent}%` }}
          />
        </div>
      )}

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={handleUpgrade}
          disabled={isBusy}
          className="flex-1 h-9 px-3 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:brightness-105 active:scale-[0.99] transition cursor-pointer disabled:opacity-70"
        >
          {isBusy ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {phase === 'installing' ? 'Installing...' : `${percent}%`}
            </>
          ) : (
            <>
              <Download className="w-3.5 h-3.5" />
              Upgrade Now
            </>
          )}
        </button>
        {!isBusy && (
          <button
            type="button"
            onClick={handleDismiss}
            className="h-9 px-3.5 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-xs font-semibold text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition cursor-pointer"
          >
            Later
          </button>
        )}
      </div>
    </div>
  );
}
