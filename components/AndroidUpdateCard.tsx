'use client';

import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Cloud,
  Download,
  ExternalLink,
  HardDrive,
  Loader2,
  PackageCheck,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { formatExactBytesCount, formatExactFileSize } from '@/lib/audio-utils';
import {
  formatApkBuildDate,
  formatRelativeCheckTime,
  getUpdaterErrorAdvice,
  useAndroidUpdater,
} from '@/lib/android-updater';

interface AndroidUpdateCardProps {
  /** Optional override to show Beta/Web channel wording when native bridge isn't attached */
  isDesktopApp?: boolean;
}

function shortenSha256(hash: string): string {
  const clean = hash.trim().toLowerCase();
  if (clean.length < 16) return clean;
  return `${clean.slice(0, 8)}…${clean.slice(-6)}`;
}

export function AndroidUpdateCard({ isDesktopApp = false }: AndroidUpdateCardProps) {
  const updater = useAndroidUpdater();
  const {
    phase,
    installed,
    latest,
    release,
    hasUpdate,
    isNativeAndroid,
    isBetaChannel,
    percent,
    receivedBytes,
    totalBytes,
    message,
    errorCode,
    isChecking,
    hasDownloadedApk,
    persistentKeystoreWarning,
    lastCheckedAt,
    releasesPageUrl,
    canCancel,
    canClearCachedApk,
    checkForUpdates,
    startUpdate,
    cancelUpdate,
    openPermissionSettings,
    continueAfterPermission,
    reopenInstaller,
    clearCachedApk,
    autoUpdateEnabled,
    setAutoUpdateEnabled,
  } = updater;

  const errorAdvice = useMemo(
    () => (phase === 'error' ? getUpdaterErrorAdvice(errorCode) : null),
    [phase, errorCode],
  );

  const buildDateLabel = formatApkBuildDate(latest?.buildDate);
  const lastCheckedLabel = formatRelativeCheckTime(lastCheckedAt);
  const hasKnownTotal = totalBytes > 0;
  const knownApkSize =
    typeof latest?.sizeBytes === 'number' && latest.sizeBytes > 0 ? latest.sizeBytes : null;
  const clampedPercent = Math.max(0, Math.min(100, Math.round(percent)));

  const channelLabel = isNativeAndroid
    ? isBetaChannel
      ? 'Developer Beta · com.xeno.kova.beta'
      : 'Stable · com.xeno.kova'
    : isDesktopApp
      ? 'Desktop App'
      : 'Web';

  const statusDotClass =
    phase === 'error'
      ? errorAdvice?.tone === 'rose'
        ? 'bg-rose-400'
        : errorAdvice?.tone === 'neutral'
          ? 'bg-[var(--kova-muted)]'
          : 'bg-amber-400'
      : phase === 'permission'
        ? 'bg-amber-400'
        : phase === 'installing' || (phase === 'up_to_date' && !hasUpdate)
          ? 'bg-emerald-400'
          : phase === 'downloading' || phase === 'verifying' || phase === 'update_available'
            ? 'bg-[var(--kova-signal)]'
            : 'bg-[var(--kova-muted)]/60';

  const isBusyPulse =
    phase === 'checking' ||
    phase === 'downloading' ||
    phase === 'verifying' ||
    phase === 'update_available';

  const headline = (() => {
    switch (phase) {
      case 'checking':
        return 'Checking Release Feed…';
      case 'downloading':
        return hasKnownTotal
          ? `Downloading v${latest?.versionName || 'Update'} (${clampedPercent}%)`
          : `Downloading v${latest?.versionName || 'Update'}`;
      case 'verifying':
        return 'Verifying APK Integrity…';
      case 'permission':
        return 'Allow Unknown App Installs';
      case 'installing':
        return 'Opening Package Installer';
      case 'error':
        return errorAdvice?.title || 'Update Needs Attention';
      case 'update_available':
        return latest ? `Update Ready · v${latest.versionName}` : 'Update Ready';
      case 'up_to_date':
        if (isNativeAndroid) return 'You Are Up to Date';
        return latest ? `Latest APK · v${latest.versionName}` : 'Release Feed Ready';
      default:
        return release ? `Release Feed · ${release.tagName || 'latest'}` : 'App Updates & Version';
    }
  })();

  const subline = (() => {
    if (phase === 'checking') {
      return isBetaChannel
        ? 'Querying Developer Beta release channel and canonical manifest.'
        : 'Querying Stable release channel and canonical manifest.';
    }
    if (phase === 'downloading') {
      if (hasKnownTotal) {
        return `${formatExactFileSize(receivedBytes)} of ${formatExactFileSize(totalBytes)} downloaded · safe atomic staging`;
      }
      if (receivedBytes > 0) {
        return `${formatExactFileSize(receivedBytes)} downloaded · total size reported by server unavailable`;
      }
      return message || 'Connecting to GitHub Releases CDN…';
    }
    if (phase === 'verifying') {
      return (
        message ||
        'Checking ZIP structure, SHA-256 digest, package ID, version code, and signing certificate.'
      );
    }
    if (phase === 'permission') {
      return (
        message ||
        'Grant install permission once for KOVA so Android can launch the package installer.'
      );
    }
    if (phase === 'installing') {
      return (
        message ||
        'Follow the Android system prompt to finish installing. Dismissed it? Re-open below.'
      );
    }
    if (phase === 'error') {
      return message || errorAdvice?.summary || 'Could not complete update.';
    }
    if (phase === 'update_available' && installed && latest) {
      return `Ready to move from build ${installed.versionCode} to ${latest.versionCode ?? 'latest'}.`;
    }
    if (isNativeAndroid && installed) {
      return `Installed v${installed.versionName} (build ${installed.versionCode})${
        lastCheckedLabel ? ` · Checked ${lastCheckedLabel}` : ''
      }`;
    }
    return `${isDesktopApp ? 'Desktop' : 'Web'} runtime${
      lastCheckedLabel ? ` · Checked ${lastCheckedLabel}` : ''
    }`;
  })();

  const showSigningNotice =
    persistentKeystoreWarning &&
    isNativeAndroid &&
    (hasUpdate || phase === 'permission' || phase === 'installing') &&
    phase !== 'error';

  const errorBannerClass =
    errorAdvice?.tone === 'rose'
      ? 'border-rose-500/30 bg-rose-500/10'
      : errorAdvice?.tone === 'neutral'
        ? 'border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)]/65'
        : 'border-amber-500/30 bg-amber-500/10';

  const errorIconClass =
    errorAdvice?.tone === 'rose'
      ? 'text-rose-400'
      : errorAdvice?.tone === 'neutral'
        ? 'text-[var(--kova-muted)]'
        : 'text-amber-400';

  return (
    <section
      data-testid="settings-updates-box"
      className="relative rounded-[26px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] overflow-hidden"
    >
      {/* Top gradient hairline matching KOVA telemetry card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-[var(--kova-signal)]/65 to-transparent"
      />

      <div className="p-4 sm:p-5 bg-[linear-gradient(135deg,rgba(232,111,63,0.06)_0%,transparent_48%)] space-y-4">
        {/* Header Row */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="relative mt-1 flex items-center justify-center w-6 h-6 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] shrink-0">
              {phase === 'checking' || phase === 'verifying' ? (
                <Loader2 className="w-3.5 h-3.5 text-[var(--kova-signal)] animate-spin" />
              ) : (
                <span className={`w-2 h-2 rounded-full ${statusDotClass}`} />
              )}
              {isBusyPulse && phase !== 'checking' && phase !== 'verifying' && (
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full border border-[var(--kova-signal)]/40 animate-ping"
                />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--kova-signal-text)]">
                  App Updates &amp; Version
                </span>
                <span
                  data-testid="settings-updates-channel"
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[9.5px] tracking-[0.04em] ${
                    isBetaChannel
                      ? 'border-[var(--kova-signal)]/35 bg-[var(--kova-signal)]/10 text-[var(--kova-signal-text)]'
                      : 'border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)]/80 text-[var(--kova-muted)]'
                  }`}
                >
                  {channelLabel}
                </span>
              </div>

              <h3 className="font-editorial text-[21px] leading-tight text-[var(--kova-text)] mt-1">
                {headline}
              </h3>

              <p className="text-[12px] text-[var(--kova-muted)] leading-snug mt-1 tabular-nums">
                {subline}
              </p>
            </div>
          </div>

          {/* Right Quick Refresh (always accessible when idle/error/up_to_date/update_available) */}
          {phase !== 'downloading' && phase !== 'verifying' && (
            <button
              type="button"
              data-testid="settings-updates-check-btn"
              onClick={() => void checkForUpdates(true)}
              disabled={isChecking}
              className="h-9 px-3 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)]/60 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60 shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
              {isChecking ? 'Checking…' : 'Check Updates'}
            </button>
          )}
        </div>

        {/* Metadata Detail Tiles */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {/* Tile 1: Installed Version */}
          <div className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)]/45 px-3.5 py-2.5">
            <div className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
              Installed
            </div>
            <div className="text-[13px] font-semibold text-[var(--kova-text)] mt-0.5 tabular-nums truncate">
              {installed ? `v${installed.versionName}` : isDesktopApp ? 'Desktop' : 'Web App'}
            </div>
            <div className="font-mono text-[10.5px] text-[var(--kova-muted)] tabular-nums mt-0.5">
              {installed ? `build ${installed.versionCode}` : 'Auto-updated'}
            </div>
          </div>

          {/* Tile 2: Latest Release / Delta */}
          <div className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)]/45 px-3.5 py-2.5">
            <div className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
              {hasUpdate ? 'Update Jump' : 'Latest Release'}
            </div>
            {hasUpdate && installed && latest ? (
              <>
                <div className="text-[13px] font-semibold text-[var(--kova-signal-text)] mt-0.5 tabular-nums flex items-center gap-1 flex-wrap">
                  <span>v{installed.versionName.split('-')[0]}</span>
                  <ArrowRight className="w-3 h-3 shrink-0" />
                  <span>v{latest.versionName.split('-')[0]}</span>
                </div>
                <div className="font-mono text-[10.5px] text-[var(--kova-muted)] tabular-nums mt-0.5">
                  build {installed.versionCode} → {latest.versionCode ?? '—'}
                </div>
              </>
            ) : (
              <>
                <div className="text-[13px] font-semibold text-[var(--kova-text)] mt-0.5 tabular-nums truncate">
                  {latest ? `v${latest.versionName}` : release?.tagName || '—'}
                </div>
                <div className="font-mono text-[10.5px] text-[var(--kova-muted)] tabular-nums mt-0.5">
                  {latest?.versionCode
                    ? `build ${latest.versionCode}`
                    : buildDateLabel || 'Canonical feed'}
                </div>
              </>
            )}
          </div>

          {/* Tile 3: Size / Build Date / Integrity */}
          <div className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)]/45 px-3.5 py-2.5">
            <div className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
              Package Details
            </div>
            <div className="text-[13px] font-semibold text-[var(--kova-text)] mt-0.5 tabular-nums flex items-center gap-1.5 truncate">
              <HardDrive className="w-3.5 h-3.5 text-[var(--kova-muted)] shrink-0" />
              <span title={knownApkSize ? formatExactBytesCount(knownApkSize) : undefined}>
                {knownApkSize ? formatExactFileSize(knownApkSize) : 'Size on download'}
              </span>
            </div>
            <div className="font-mono text-[10.5px] text-[var(--kova-muted)] tabular-nums mt-0.5 truncate">
              {buildDateLabel || (lastCheckedLabel ? `checked ${lastCheckedLabel}` : 'GitHub Releases')}
            </div>
          </div>
        </div>

        {/* Release Notes & SHA-256 Verified Badge */}
        {latest && (latest.releaseNotes || latest.sha256) && phase !== 'downloading' && (
          <div className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-bg)]/55 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            {latest.releaseNotes ? (
              <p className="text-xs text-[var(--kova-text)]/90 leading-snug min-w-0 flex-1">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--kova-muted)] mr-2">
                  Notes
                </span>
                {latest.releaseNotes}
              </p>
            ) : (
              <span className="text-xs text-[var(--kova-muted)]">Manifest integrity metadata published</span>
            )}
            {latest.sha256 && (
              <span
                title={`SHA-256: ${latest.sha256}`}
                className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 font-mono text-[10px] text-emerald-400 shrink-0 self-start sm:self-center tabular-nums"
              >
                <ShieldCheck className="w-3 h-3" />
                SHA-256 · {shortenSha256(latest.sha256)}
              </span>
            )}
          </div>
        )}

        {/* Signing Key Notice (persistentKeystore === false) */}
        {showSigningNotice && (
          <div
            data-testid="settings-updates-signing-notice"
            className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-3 flex items-start gap-2.5"
          >
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-1 text-xs leading-relaxed">
              <div className="font-semibold text-[var(--kova-text)]">Signing Key Notice</div>
              <p className="text-[var(--kova-muted)]">
                This release uses a temporary CI signing key (<span className="font-mono text-[11px]">persistentKeystore: false</span>). If Android rejects an in-place upgrade with a package conflict, download the APK directly, uninstall your current build, and install fresh — your cloud library and playlists stay synced.
              </p>
            </div>
          </div>
        )}

        {/* Downloading Progress Panel */}
        {phase === 'downloading' && (
          <div
            data-testid="settings-updates-progress"
            className="rounded-2xl border border-[var(--kova-signal)]/25 bg-[var(--kova-bg)]/60 p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
              <span className="font-medium text-[var(--kova-text)] inline-flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 text-[var(--kova-signal)] animate-spin shrink-0" />
                {hasKnownTotal
                  ? `${formatExactFileSize(receivedBytes)} / ${formatExactFileSize(totalBytes)}`
                  : `${formatExactFileSize(receivedBytes)} downloaded`}
              </span>
              <span className="font-mono text-xs font-semibold text-[var(--kova-signal-text)]">
                {hasKnownTotal ? `${clampedPercent}%` : 'Downloading…'}
              </span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--kova-surface-alt)]">
              {hasKnownTotal ? (
                <div
                  className="h-full rounded-full bg-[var(--kova-signal)] transition-[width] duration-200 ease-out"
                  style={{ width: `${Math.max(4, clampedPercent)}%` }}
                />
              ) : (
                <div className="h-full w-2/5 rounded-full bg-[var(--kova-signal)] animate-pulse" />
              )}
            </div>

            {message && (
              <p className="text-[11px] text-[var(--kova-muted)] truncate">{message}</p>
            )}
          </div>
        )}

        {/* Verifying Panel */}
        {phase === 'verifying' && (
          <div
            data-testid="settings-updates-verifying"
            className="rounded-2xl border border-[var(--kova-signal)]/25 bg-[var(--kova-bg)]/60 px-3.5 py-3 flex items-start gap-2.5"
          >
            <PackageCheck className="w-4.5 h-4.5 text-[var(--kova-signal)] shrink-0 mt-0.5 animate-pulse" />
            <div className="min-w-0 space-y-0.5 text-xs">
              <div className="font-semibold text-[var(--kova-text)]">
                Running Pre-Install Safety Checks
              </div>
              <p className="text-[var(--kova-muted)] leading-snug">
                Verifying ZIP archive structure, SHA-256 checksum, package ID, version code, and signing certificate before handing off to Android.
              </p>
            </div>
          </div>
        )}

        {/* Permission Needed Panel */}
        {phase === 'permission' && (
          <div
            data-testid="settings-updates-permission"
            className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 space-y-2.5"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="min-w-0 space-y-1 text-xs">
                <div className="font-semibold text-[var(--kova-text)]">
                  One-time install permission required
                </div>
                <ol className="list-decimal list-inside space-y-1 text-[var(--kova-muted)] leading-snug">
                  <li>
                    Tap <span className="font-semibold text-[var(--kova-text)]">Open Settings</span> and enable <span className="font-semibold text-[var(--kova-text)]">&ldquo;Allow from this source&rdquo;</span> for KOVA.
                  </li>
                  <li>
                    Return here — KOVA resumes automatically, or tap <span className="font-semibold text-[var(--kova-text)]">I Allowed It — Continue</span>.
                  </li>
                </ol>
              </div>
            </div>
          </div>
        )}

        {/* Error / Conflict Remediation Panel */}
        {phase === 'error' && errorAdvice && (
          <div
            data-testid="settings-updates-error"
            className={`rounded-2xl border p-3.5 space-y-2.5 ${errorBannerClass}`}
          >
            <div className="flex items-start gap-2.5">
              {errorAdvice.tone === 'neutral' ? (
                <XCircle className={`w-4 h-4 shrink-0 mt-0.5 ${errorIconClass}`} />
              ) : (
                <ShieldAlert className={`w-4 h-4 shrink-0 mt-0.5 ${errorIconClass}`} />
              )}
              <div className="min-w-0 space-y-1.5 text-xs leading-relaxed">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[var(--kova-text)]">
                    {errorAdvice.title}
                  </span>
                  {errorCode && (
                    <span className="rounded-md bg-[var(--kova-bg)]/70 border border-[var(--kova-glass-border)] px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--kova-muted)]">
                      {errorCode}
                    </span>
                  )}
                </div>
                <p className="text-[var(--kova-muted)]">{errorAdvice.summary}</p>
                {message && message !== errorAdvice.summary && (
                  <p className="text-[11px] text-[var(--kova-text)]/80 font-mono break-words">
                    {message}
                  </p>
                )}
                {errorAdvice.steps && errorAdvice.steps.length > 0 && (
                  <ol className="list-decimal list-inside space-y-0.5 text-[11.5px] text-[var(--kova-muted)] pt-0.5">
                    {errorAdvice.steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                )}
                {errorAdvice.showCloudSyncNote && (
                  <div className="inline-flex items-center gap-1.5 text-[11px] text-emerald-400 pt-0.5">
                    <Cloud className="w-3.5 h-3.5 shrink-0" />
                    <span>Your cloud library &amp; playlists remain synced after reinstalling.</span>
                  </div>
                )}
                {persistentKeystoreWarning && errorAdvice.preferBrowserDownload && (
                  <p className="text-[11px] text-amber-300/90 pt-0.5">
                    Builds are currently using temporary CI signing keys (<span className="font-mono">persistentKeystore: false</span>) until permanent keystore secrets are configured.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Action Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {phase === 'downloading' && (
            <>
              {canCancel && (
                <button
                  type="button"
                  data-testid="settings-updates-cancel-btn"
                  onClick={cancelUpdate}
                  className="h-9 px-3.5 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] hover:border-rose-500/50 hover:text-rose-400 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Cancel
                </button>
              )}
              {latest?.downloadUrl && (
                <a
                  href={latest.downloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)]/60 text-xs font-semibold text-[var(--kova-muted)] hover:text-[var(--kova-text)] inline-flex items-center gap-1.5 transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Direct APK
                </a>
              )}
            </>
          )}

          {phase === 'permission' && (
            <>
              <button
                type="button"
                data-testid="settings-updates-open-settings-btn"
                onClick={openPermissionSettings}
                className="h-9 px-3.5 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105 active:scale-[0.98] transition cursor-pointer"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                Open Settings
              </button>
              <button
                type="button"
                data-testid="settings-updates-continue-perm-btn"
                onClick={continueAfterPermission}
                className="h-9 px-3.5 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)]/60 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                I Allowed It — Continue
              </button>
            </>
          )}

          {phase === 'installing' && (
            <>
              <button
                type="button"
                data-testid="settings-updates-reopen-btn"
                onClick={reopenInstaller}
                className="h-9 px-3.5 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105 active:scale-[0.98] transition cursor-pointer"
              >
                <PackageCheck className="w-3.5 h-3.5" />
                Re-open Installer
              </button>
              {latest?.downloadUrl && (
                <a
                  href={latest.downloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)]/60 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                  APK
                </a>
              )}
            </>
          )}

          {phase === 'error' && (
            <>
              {errorAdvice?.preferBrowserDownload ? (
                <a
                  href={latest?.downloadUrl || releasesPageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="settings-updates-download-browser-btn"
                  className="h-9 px-4 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105 active:scale-[0.98] transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download APK
                </a>
              ) : (
                <>
                  {latest?.downloadUrl && isNativeAndroid && (
                    <button
                      type="button"
                      data-testid="settings-updates-retry-btn"
                      onClick={() => startUpdate(latest)}
                      className="h-9 px-3.5 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105 active:scale-[0.98] transition cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Retry
                    </button>
                  )}
                  <a
                    href={latest?.downloadUrl || releasesPageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-9 px-3 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)]/60 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                    Open in Browser
                  </a>
                </>
              )}
              {hasDownloadedApk && canClearCachedApk && (
                <button
                  type="button"
                  data-testid="settings-updates-clear-cache-btn"
                  onClick={clearCachedApk}
                  className="h-9 px-3 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-amber-500/50 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 text-amber-400" />
                  Clear Cached APK
                </button>
              )}
              {errorAdvice?.preferBrowserDownload && (
                <a
                  href={releasesPageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)]/60 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                  Open in Browser
                </a>
              )}
            </>
          )}

          {phase === 'update_available' && latest && (
            <>
              {isNativeAndroid && (
                <button
                  type="button"
                  data-testid="settings-updates-install-btn"
                  onClick={() => startUpdate(latest)}
                  className="h-9 px-4 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105 active:scale-[0.98] transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Update Now
                </button>
              )}
              <a
                href={latest.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="h-9 px-3 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)]/60 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                APK
              </a>
            </>
          )}

          {(phase === 'idle' || phase === 'up_to_date') && (
            <>
              {!isNativeAndroid && latest?.downloadUrl && (
                <a
                  href={latest.downloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3.5 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105 transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download APK
                </a>
              )}
              <a
                href={releasesPageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="h-9 px-3 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)]/60 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition"
              >
                Releases
                <ExternalLink className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
              </a>
              {hasDownloadedApk && canClearCachedApk && (
                <button
                  type="button"
                  data-testid="settings-updates-clear-cache-btn"
                  onClick={clearCachedApk}
                  className="h-9 px-3 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-amber-500/50 text-xs font-semibold text-[var(--kova-muted)] hover:text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear Cached APK
                </button>
              )}
            </>
          )}
        </div>

        {isNativeAndroid && (
          <div className="pt-3 border-t border-[var(--kova-line)] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[12px] font-medium text-[var(--kova-text)] leading-tight">
                Auto-update when available
              </p>
              <p className="text-[10.5px] text-[var(--kova-muted)] leading-tight mt-0.5">
                Automatically downloads verified updates and opens the installer
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoUpdateEnabled}
              aria-label="Toggle automatic updates"
              data-testid="settings-auto-update-toggle"
              onClick={() => setAutoUpdateEnabled(!autoUpdateEnabled)}
              className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                autoUpdateEnabled ? 'bg-[var(--kova-signal)]' : 'bg-[var(--kova-surface-alt)] border border-[var(--kova-line)]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`block w-4.5 h-4.5 rounded-full bg-white shadow-sm transition-transform ${
                  autoUpdateEnabled ? 'translate-x-[22px]' : 'translate-x-[3px]'
                }`}
              />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
