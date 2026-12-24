'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { AndroidReleaseVersionInfo } from '@/lib/types';
import { fetchClientLatestReleaseInfo, isNewerAndroidRelease } from '@/lib/release-links';
import { logBetaEvent } from '@/lib/beta-logger';

interface KovaAndroidUpdaterBridge {
  getInstalledAppVersion?: () => string;
  downloadAndInstallApk?: (url: string, versionName: string) => boolean;
  canInstallPackages?: () => boolean;
  openDownloadedApk?: () => boolean;
  hasDownloadedApk?: () => boolean;
}

interface InstalledAppVersion {
  versionName: string;
  versionCode: number;
  packageName?: string;
  isBetaClone?: boolean;
}

interface UpdateProgressEventDetail {
  status?: 'downloading' | 'installing' | 'permission' | 'error';
  percent?: number;
  message?: string;
  code?: string;
}

const DISMISSED_KEY = 'kova_dismissed_apk_version';
const RECHECK_THROTTLE_MS = 90_000;

function getReleaseDismissKey(info: AndroidReleaseVersionInfo): string {
  return `${info.versionName}#${info.versionCode ?? 0}`;
}

function formatBuildDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/\./g, '-');
  const d = new Date(cleaned);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function AndroidUpdateBanner() {
  const [installed, setInstalled] = useState<InstalledAppVersion | null>(null);
  const [availableUpdate, setAvailableUpdate] = useState<AndroidReleaseVersionInfo | null>(null);
  const [phase, setPhase] = useState<
    'idle' | 'downloading' | 'installing' | 'permission' | 'error'
  >('idle');
  const [percent, setPercent] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [waitingPermission, setWaitingPermission] = useState(false);
  const lastCheckAtRef = useRef<number>(0);
  const phaseRef = useRef(phase);
  const waitingPermRef = useRef(waitingPermission);
  const availableRef = useRef(availableUpdate);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    waitingPermRef.current = waitingPermission;
  }, [waitingPermission]);
  useEffect(() => {
    availableRef.current = availableUpdate;
  }, [availableUpdate]);

  const startInstall = useCallback((target: AndroidReleaseVersionInfo) => {
    if (typeof window === 'undefined') return;
    const bridge = (window as unknown as { KovaAndroidUpdater?: KovaAndroidUpdaterBridge })
      .KovaAndroidUpdater;
    if (!bridge?.downloadAndInstallApk) {
      logBetaEvent('UPDATER', 'updater_bridge_missing_on_install', undefined, 'warn');
      return;
    }
    setErrorCode(null);
    setPhase('downloading');
    setPercent(0);
    setMessage(`Fetching v${target.versionName}...`);
    logBetaEvent(
      'UPDATER',
      'apk_install_started',
      {
        versionName: target.versionName,
        versionCode: target.versionCode ?? null,
        packageName: target.packageName ?? null,
        persistentKeystore: target.persistentKeystore ?? null,
      },
      'action',
    );
    bridge.downloadAndInstallApk(target.downloadUrl, target.versionName);
  }, []);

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
        packageName: parsed.packageName ? String(parsed.packageName) : undefined,
        isBetaClone: Boolean(parsed.isBetaClone),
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
        if (cancelled || !release) return;
        const isBetaInstall = Boolean(
          current.isBetaClone || current.packageName === 'com.xeno.kova.beta',
        );
        const latest = isBetaInstall ? release.androidBetaVersion : release.androidVersion;
        if (!latest?.downloadUrl) return;
        const newer = isNewerAndroidRelease(current, latest);
        logBetaEvent(
          'UPDATER',
          'update_check_result',
          {
            force,
            installedVersion: current.versionName,
            installedCode: current.versionCode,
            installedPkg: current.packageName || null,
            latestVersion: latest.versionName,
            latestCode: latest.versionCode ?? null,
            latestPkg: latest.packageName ?? null,
            newer,
          },
          'info',
        );
        if (!newer) {
          setAvailableUpdate(null);
          return;
        }

        const dismissToken = getReleaseDismissKey(latest);
        if (!force) {
          try {
            const savedDismissed = window.localStorage.getItem(DISMISSED_KEY);
            if (savedDismissed === dismissToken || savedDismissed === latest.versionName) {
              return;
            }
          } catch {
            /* ignore storage restrictions */
          }
        } else {
          try {
            const savedDismissed = window.localStorage.getItem(DISMISSED_KEY);
            if (savedDismissed === dismissToken || savedDismissed === latest.versionName) {
              setInstalled(current);
              setAvailableUpdate(latest);
              setDismissed(true);
              return;
            }
          } catch {
            /* ignore */
          }
        }

        setInstalled(current);
        setAvailableUpdate(latest);
        setDismissed(false);
      } catch (err) {
        logBetaEvent('UPDATER', 'update_check_failed', { error: err }, 'warn');
      }
    };

    const initialTimer = window.setTimeout(() => {
      void runCheck(true);
    }, 0);

    const onVisibilityOrForeground = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      // Auto-resume install once the user returns from "Install unknown apps" permission screen
      if (waitingPermRef.current && bridge.canInstallPackages?.()) {
        setWaitingPermission(false);
        const latest = availableRef.current;
        if (bridge.hasDownloadedApk?.() && bridge.openDownloadedApk?.()) {
          setPhase('installing');
          setPercent(100);
          setMessage('Opening Android package installer...');
          return;
        }
        if (latest) {
          startInstall(latest);
          return;
        }
      }
      if (phaseRef.current === 'idle') {
        void runCheck(false);
      }
    };

    const onProgress = (ev: Event) => {
      const detail = (ev as CustomEvent<UpdateProgressEventDetail>).detail || {};
      if (detail.status && detail.status !== 'downloading') {
        logBetaEvent(
          'UPDATER',
          `apk_update_${detail.status}`,
          {
            code: detail.code || null,
            message: detail.message || null,
          },
          detail.status === 'error' ? 'error' : 'info',
        );
      }
      if (detail.status === 'downloading') {
        setErrorCode(null);
        setPhase('downloading');
        setPercent(
          typeof detail.percent === 'number' ? Math.max(0, Math.min(100, detail.percent)) : 0,
        );
        setMessage(detail.message || 'Downloading APK package...');
      } else if (detail.status === 'installing') {
        setErrorCode(null);
        setWaitingPermission(false);
        setPhase('installing');
        setPercent(100);
        setMessage(detail.message || 'Opening Android package installer...');
      } else if (detail.status === 'permission') {
        setWaitingPermission(true);
        setPhase('permission');
        setDismissed(false);
        setMessage(
          detail.message || 'Enable "Install unknown apps" for KOVA, then return here.',
        );
      } else if (detail.status === 'error') {
        setWaitingPermission(false);
        setErrorCode(detail.code || null);
        setPhase('error');
        setDismissed(false);
        setMessage(
          detail.message || 'Package installer could not apply this update. Try downloading directly.',
        );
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
  }, [startInstall]);

  const handleUpgrade = useCallback(() => {
    if (!availableUpdate) return;
    startInstall(availableUpdate);
  }, [availableUpdate, startInstall]);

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

  if (
    !availableUpdate ||
    !installed ||
    (dismissed && phase !== 'permission' && phase !== 'error' && phase !== 'downloading')
  ) {
    return null;
  }

  const isBusy = phase === 'downloading' || phase === 'installing';
  const hasSigningRisk = availableUpdate.persistentKeystore === false || errorCode === 'SIGNATURE_MISMATCH';
  const buildDateLabel = formatBuildDate(availableUpdate.buildDate);

  const heading =
    phase === 'error'
      ? 'Update Needs Attention'
      : phase === 'permission'
        ? 'Allow App Installs'
        : phase === 'installing'
          ? 'Ready to Install'
          : phase === 'downloading'
            ? 'Downloading Update'
            : 'New Version Ready';

  return (
    <div
      data-testid="android-update-banner"
      role="status"
      aria-live="polite"
      className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+146px)] z-[75] mx-auto max-w-md rounded-3xl bg-[var(--kova-glass-strong)] backdrop-blur-2xl shadow-[0_20px_56px_rgba(0,0,0,0.48)] border border-[var(--kova-glass-border)] p-4 text-[var(--kova-text)]"
    >
      {/* Top Row: Icon + Heading + Version Jump + Dismiss */}
      <div className="flex items-start gap-3">
        <div
          className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
            phase === 'error' || phase === 'permission'
              ? 'bg-amber-500/15 text-amber-500'
              : phase === 'installing'
                ? 'bg-emerald-500/15 text-emerald-500'
                : 'bg-[var(--kova-signal)]/15 text-[var(--kova-signal)]'
          }`}
        >
          {phase === 'downloading' ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : phase === 'installing' ? (
            <CheckCircle2 className="w-5 h-5" />
          ) : phase === 'error' || phase === 'permission' ? (
            <AlertTriangle className="w-5 h-5" />
          ) : (
            <ArrowUpRight className="w-5 h-5" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-semibold tracking-tight text-[var(--kova-text)] truncate">
              {heading}
            </h3>
            {!isBusy && (
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Dismiss update notification"
                className="w-7 h-7 -mr-1 -mt-1 rounded-full flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)] transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <p className="text-xs text-[var(--kova-muted)] mt-0.5 tabular-nums">
            <span className="font-medium text-[var(--kova-text)]">v{availableUpdate.versionName}</span>
            <span className="mx-1.5 opacity-50">·</span>
            <span>from v{installed.versionName}</span>
            {buildDateLabel && (
              <>
                <span className="mx-1.5 opacity-50">·</span>
                <span>{buildDateLabel}</span>
              </>
            )}
          </p>
        </div>
      </div>

      {/* Status / Error Detail */}
      {(message || hasSigningRisk) && (
        <div
          className={`mt-3 rounded-2xl px-3 py-2.5 text-xs leading-relaxed flex items-start gap-2 ${
            hasSigningRisk || phase === 'error'
              ? 'bg-amber-500/10 text-[var(--kova-text)]'
              : 'bg-[var(--kova-surface-alt)]/70 text-[var(--kova-muted)]'
          }`}
        >
          {(hasSigningRisk || phase === 'error') && (
            <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          )}
          <div className="min-w-0 space-y-1">
            {message && <p>{message}</p>}
            {hasSigningRisk && (
              <p className="text-[11px] text-[var(--kova-muted)]">
                This release uses a rotated signing key. If Android refuses an in-place upgrade, download the APK directly, uninstall the old build, and install fresh (your cloud library stays synced).
              </p>
            )}
          </div>
        </div>
      )}

      {/* Smooth Progress Track */}
      {phase === 'downloading' && (
        <div className="mt-3 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-[var(--kova-muted)] tabular-nums">
            <span>Downloading APK</span>
            <span className="font-semibold text-[var(--kova-text)]">{percent}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--kova-surface-alt)]">
            <div
              className="h-full rounded-full bg-[var(--kova-signal)] transition-[width] duration-200 ease-out"
              style={{ width: `${Math.max(4, percent)}%` }}
            />
          </div>
        </div>
      )}

      {/* Clean Single-Row Action Bar */}
      <div className="mt-3.5 flex items-center gap-2">
        <button
          type="button"
          onClick={handleUpgrade}
          disabled={isBusy}
          className="flex-1 h-10 px-4 rounded-2xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-[13px] font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition cursor-pointer disabled:opacity-70 whitespace-nowrap"
        >
          {isBusy ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              {phase === 'installing' ? 'Opening Installer' : `${percent}%`}
            </>
          ) : phase === 'error' ? (
            <>
              <RefreshCw className="w-4 h-4" />
              Retry Install
            </>
          ) : phase === 'permission' ? (
            <>
              <Download className="w-4 h-4" />
              Install Now
            </>
          ) : (
            <>
              <Download className="w-4 h-4" />
              Update App
            </>
          )}
        </button>

        <a
          href={availableUpdate.downloadUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Download APK in browser"
          title="Direct APK link"
          className="h-10 px-3 rounded-2xl bg-[var(--kova-surface-alt)] text-[var(--kova-muted)] hover:text-[var(--kova-text)] inline-flex items-center justify-center gap-1.5 text-xs font-medium transition whitespace-nowrap shrink-0"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          APK
        </a>
      </div>
    </div>
  );
}
