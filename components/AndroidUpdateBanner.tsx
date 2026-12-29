'use client';

import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  PackageCheck,
  RefreshCw,
  ShieldAlert,
  X,
  XCircle,
} from 'lucide-react';
import { formatBytes } from '@/lib/audio-utils';
import {
  formatApkBuildDate,
  getUpdaterErrorAdvice,
  useAndroidUpdater,
} from '@/lib/android-updater';

export function AndroidUpdateBanner() {
  const {
    phase,
    installed,
    latest,
    hasUpdate,
    isNativeAndroid,
    percent,
    receivedBytes,
    totalBytes,
    message,
    errorCode,
    persistentKeystoreWarning,
    bannerDismissed,
    canCancel,
    startUpdate,
    cancelUpdate,
    openPermissionSettings,
    continueAfterPermission,
    reopenInstaller,
    dismissBanner,
  } = useAndroidUpdater();

  const errorAdvice = useMemo(
    () => (phase === 'error' ? getUpdaterErrorAdvice(errorCode) : null),
    [phase, errorCode],
  );

  // Only show floating banner on native Android when a newer build is available
  // (or an active update/permission/error flow is underway).
  const isActiveFlow =
    phase === 'downloading' ||
    phase === 'verifying' ||
    phase === 'permission' ||
    phase === 'installing' ||
    phase === 'error';

  if (
    !isNativeAndroid ||
    !installed ||
    !latest ||
    (!hasUpdate && !isActiveFlow) ||
    (bannerDismissed &&
      phase !== 'permission' &&
      phase !== 'error' &&
      phase !== 'downloading' &&
      phase !== 'verifying')
  ) {
    return null;
  }

  const isBusy = phase === 'downloading' || phase === 'verifying' || phase === 'installing';
  const hasSigningRisk =
    persistentKeystoreWarning ||
    errorCode === 'SIGNATURE_MISMATCH' ||
    errorCode === 'INSTALL_CONFLICT';
  const buildDateLabel = formatApkBuildDate(latest.buildDate);
  const clampedPercent = Math.max(0, Math.min(100, Math.round(percent)));
  const hasKnownTotal = totalBytes > 0;

  const heading =
    phase === 'error'
      ? errorAdvice?.title || 'Update Needs Attention'
      : phase === 'permission'
        ? 'Allow App Installs'
        : phase === 'verifying'
          ? 'Verifying Update'
          : phase === 'installing'
            ? 'Ready to Install'
            : phase === 'downloading'
              ? 'Downloading Update'
              : 'New Version Ready';

  const handlePrimaryAction = () => {
    if (phase === 'installing') {
      reopenInstaller();
    } else if (phase === 'permission') {
      continueAfterPermission();
    } else {
      startUpdate(latest);
    }
  };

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
          {phase === 'downloading' || phase === 'verifying' ? (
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
                onClick={dismissBanner}
                aria-label="Dismiss update notification"
                className="w-7 h-7 -mr-1 -mt-1 rounded-full flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)] transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <p className="text-xs text-[var(--kova-muted)] mt-0.5 tabular-nums">
            <span className="font-medium text-[var(--kova-text)]">v{latest.versionName}</span>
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
      {(message || hasSigningRisk) && phase !== 'downloading' && (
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
            <p>{message || errorAdvice?.summary}</p>
            {hasSigningRisk && (
              <p className="text-[11px] text-[var(--kova-muted)]">
                {persistentKeystoreWarning
                  ? 'Builds are currently using temporary CI signing keys. If Android refuses an in-place upgrade, download the APK directly, uninstall the old build, and install fresh (your cloud library stays synced).'
                  : 'This release uses a different signing key. Download the APK directly, uninstall the old build, and install fresh (your cloud library stays synced).'}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Smooth Progress Track */}
      {phase === 'downloading' && (
        <div className="mt-3 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-[var(--kova-muted)] tabular-nums">
            <span>
              {hasKnownTotal
                ? `${formatBytes(receivedBytes)} / ${formatBytes(totalBytes)}`
                : receivedBytes > 0
                  ? `${formatBytes(receivedBytes)} downloaded`
                  : 'Downloading APK'}
            </span>
            <span className="font-semibold text-[var(--kova-text)]">
              {hasKnownTotal ? `${clampedPercent}%` : '…'}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--kova-surface-alt)]">
            {hasKnownTotal ? (
              <div
                className="h-full rounded-full bg-[var(--kova-signal)] transition-[width] duration-200 ease-out"
                style={{ width: `${Math.max(4, clampedPercent)}%` }}
              />
            ) : (
              <div className="h-full w-2/5 rounded-full bg-[var(--kova-signal)] animate-pulse" />
            )}
          </div>
        </div>
      )}

      {/* Clean Single-Row Action Bar */}
      <div className="mt-3.5 flex items-center gap-2">
        {phase === 'downloading' && canCancel ? (
          <button
            type="button"
            onClick={cancelUpdate}
            className="flex-1 h-10 px-4 rounded-2xl bg-[var(--kova-surface-alt)] text-[var(--kova-text)] text-[13px] font-semibold inline-flex items-center justify-center gap-2 hover:text-rose-400 transition cursor-pointer whitespace-nowrap"
          >
            <XCircle className="w-4 h-4" />
            Cancel Download
          </button>
        ) : phase === 'permission' ? (
          <>
            <button
              type="button"
              onClick={openPermissionSettings}
              className="flex-1 h-10 px-3.5 rounded-2xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 hover:brightness-105 active:scale-[0.98] transition cursor-pointer whitespace-nowrap"
            >
              <ArrowUpRight className="w-4 h-4" />
              Open Settings
            </button>
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="h-10 px-3 rounded-2xl bg-[var(--kova-surface-alt)] text-[var(--kova-text)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:brightness-105 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              Continue
            </button>
          </>
        ) : phase === 'error' && errorAdvice?.preferBrowserDownload ? (
          <a
            href={latest.downloadUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="android-update-banner-download-btn"
            className="flex-1 h-10 px-4 rounded-2xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-[13px] font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Download APK
          </a>
        ) : (
          <button
            type="button"
            onClick={handlePrimaryAction}
            disabled={phase === 'downloading' || phase === 'verifying'}
            className="flex-1 h-10 px-4 rounded-2xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-[13px] font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition cursor-pointer disabled:opacity-70 whitespace-nowrap"
          >
            {phase === 'downloading' ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {hasKnownTotal ? `${clampedPercent}%` : 'Downloading…'}
              </>
            ) : phase === 'verifying' ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Verifying…
              </>
            ) : phase === 'installing' ? (
              <>
                <PackageCheck className="w-4 h-4" />
                Re-open Installer
              </>
            ) : phase === 'error' ? (
              <>
                <RefreshCw className="w-4 h-4" />
                Retry Install
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                Update App
              </>
            )}
          </button>
        )}

        {!(phase === 'error' && errorAdvice?.preferBrowserDownload) && (
          <a
            href={latest.downloadUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Download APK in browser"
            title="Direct APK link"
            className="h-10 px-3 rounded-2xl bg-[var(--kova-surface-alt)] text-[var(--kova-muted)] hover:text-[var(--kova-text)] inline-flex items-center justify-center gap-1.5 text-xs font-medium transition whitespace-nowrap shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            APK
          </a>
        )}
      </div>
    </div>
  );
}
