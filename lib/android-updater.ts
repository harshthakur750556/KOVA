'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import type { AndroidReleaseVersionInfo, GitHubReleaseInfo } from './types';
import {
  buildGitHubReleasesPageUrl,
  fetchClientLatestReleaseInfo,
  isNewerAndroidRelease,
} from './release-links';
import { logBetaEvent } from './beta-logger';

/**
 * Compatible extension of AndroidReleaseVersionInfo that includes the optional
 * manifest metadata fields added alongside the hardened updater pipeline.
 */
export interface ExtendedAndroidReleaseVersionInfo extends AndroidReleaseVersionInfo {
  sizeBytes?: number | null;
  sha256?: string | null;
  minSdkVersion?: number | null;
  releaseNotes?: string | null;
}

export interface InstalledAndroidAppInfo {
  versionName: string;
  versionCode: number;
  packageName?: string;
  isBetaClone?: boolean;
  signingCertSha256?: string | null;
}

export interface NativeUpdateBridgeState {
  downloading?: boolean;
  verifying?: boolean;
  percent?: number;
  receivedBytes?: number;
  totalBytes?: number;
  hasDownloadedApk?: boolean;
  canInstall?: boolean;
  downloadedBytes?: number;
  downloadedVersionName?: string | null;
  lastErrorCode?: string | null;
  lastErrorMessage?: string | null;
}

export interface KovaAndroidUpdaterBridge {
  getInstalledAppVersion?: () => string;
  downloadAndInstallApk?: (url: string, versionName: string) => boolean;
  downloadAndInstallApkVerified?: (
    rawUrl: string,
    versionName: string,
    expectedSha256: string,
    expectedSizeBytes: number,
  ) => boolean;
  cancelDownload?: () => boolean;
  canInstallPackages?: () => boolean;
  openInstallSettings?: () => boolean;
  hasDownloadedApk?: () => boolean;
  openDownloadedApk?: () => boolean;
  clearDownloadedApk?: () => boolean;
  getUpdateBridgeState?: () => string;
}

export type UpdaterPhase =
  | 'idle'
  | 'checking'
  | 'up_to_date'
  | 'update_available'
  | 'downloading'
  | 'verifying'
  | 'permission'
  | 'installing'
  | 'error';

export interface UpdateProgressEventDetail {
  status?: string;
  phase?: string;
  percent?: number;
  receivedBytes?: number;
  totalBytes?: number;
  message?: string;
  errorCode?: string;
  code?: string;
}

export interface UpdaterErrorAdvice {
  title: string;
  summary: string;
  tone: 'amber' | 'rose' | 'neutral';
  steps?: string[];
  showCloudSyncNote?: boolean;
  preferBrowserDownload?: boolean;
}

export interface AndroidUpdaterState {
  phase: UpdaterPhase;
  installed: InstalledAndroidAppInfo | null;
  latest: ExtendedAndroidReleaseVersionInfo | null;
  release: GitHubReleaseInfo | null;
  hasUpdate: boolean;
  isNativeAndroid: boolean;
  isBetaChannel: boolean;
  percent: number;
  receivedBytes: number;
  totalBytes: number;
  message: string | null;
  errorCode: string | null;
  isChecking: boolean;
  waitingPermission: boolean;
  hasDownloadedApk: boolean;
  persistentKeystoreWarning: boolean;
  lastCheckedAt: number | null;
  bannerDismissed: boolean;
  releasesPageUrl: string;
  canCancel: boolean;
  canClearCachedApk: boolean;
  canOpenInstallSettings: boolean;
  autoUpdateEnabled: boolean;
}

const DEFAULT_REPO_URL = buildGitHubReleasesPageUrl('harshthakur750556/KOVA');
const DISMISSED_KEY = 'kova_dismissed_apk_version';
const AUTO_UPDATE_KEY = 'kova_auto_update_enabled_v1';
const RECHECK_THROTTLE_MS = 90_000;
const PERIODIC_RECHECK_MS = 30 * 60 * 1000;

function readAutoUpdateEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(AUTO_UPDATE_KEY);
    if (raw === '0' || raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

const INITIAL_STATE: AndroidUpdaterState = {
  phase: 'idle',
  installed: null,
  latest: null,
  release: null,
  hasUpdate: false,
  isNativeAndroid: false,
  isBetaChannel: false,
  percent: 0,
  receivedBytes: 0,
  totalBytes: 0,
  message: null,
  errorCode: null,
  isChecking: false,
  waitingPermission: false,
  hasDownloadedApk: false,
  persistentKeystoreWarning: false,
  lastCheckedAt: null,
  bannerDismissed: false,
  releasesPageUrl: DEFAULT_REPO_URL,
  canCancel: false,
  canClearCachedApk: false,
  canOpenInstallSettings: false,
  autoUpdateEnabled: true,
};

let storeState: AndroidUpdaterState = INITIAL_STATE;
const listeners = new Set<() => void>();
let activeMountCount = 0;
let listenersAttached = false;
let inFlightCheck: Promise<void> | null = null;
let initialBootScheduled = false;
let lastAutoCheckAt = 0;
let lastEventTickAt = 0;
let lastAutoTriggeredReleaseKey = '';

function getBridge(): KovaAndroidUpdaterBridge | null {
  if (typeof window === 'undefined') return null;
  return (window as unknown as { KovaAndroidUpdater?: KovaAndroidUpdaterBridge }).KovaAndroidUpdater || null;
}

function getReleaseDismissKey(info: Pick<AndroidReleaseVersionInfo, 'versionName' | 'versionCode'>): string {
  return `${info.versionName}#${info.versionCode ?? 0}`;
}

function readDismissedToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(DISMISSED_KEY);
  } catch {
    return null;
  }
}

function isBannerDismissedFor(info: ExtendedAndroidReleaseVersionInfo | null): boolean {
  if (!info) return false;
  const saved = readDismissedToken();
  if (!saved) return false;
  return saved === getReleaseDismissKey(info) || saved === info.versionName;
}

function normalizeSigningCertSha256(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase();
  return /^[a-f0-9]{64}$/.test(cleaned) ? cleaned : null;
}

export function hasSigningCertMismatch(
  installed: Pick<InstalledAndroidAppInfo, 'signingCertSha256'> | null | undefined,
  manifest: Pick<ExtendedAndroidReleaseVersionInfo, 'signingCertSha256'> | null | undefined,
): boolean {
  const installedCert = normalizeSigningCertSha256(installed?.signingCertSha256);
  const manifestCert = normalizeSigningCertSha256(manifest?.signingCertSha256);
  if (!installedCert || !manifestCert) return false;
  return installedCert !== manifestCert;
}

const SIGNING_CONFLICT_PREFLIGHT_MESSAGE =
  'This update was signed with a different key than your installed KOVA app, so Android will block an in-place upgrade. Download the APK below, uninstall the current build, and reinstall — your cloud playlists, likes, and library stay safe.';

export function readInstalledAndroidAppVersion(): InstalledAndroidAppInfo | null {
  const bridge = getBridge();
  if (!bridge?.getInstalledAppVersion) return null;
  try {
    const raw = bridge.getInstalledAppVersion();
    const parsed = JSON.parse(raw) as Partial<InstalledAndroidAppInfo>;
    return {
      versionName: String(parsed.versionName || '0.0.0'),
      versionCode: Number.isFinite(Number(parsed.versionCode)) ? Number(parsed.versionCode) : 0,
      packageName: parsed.packageName ? String(parsed.packageName) : undefined,
      isBetaClone: Boolean(parsed.isBetaClone),
      signingCertSha256: normalizeSigningCertSha256(parsed.signingCertSha256),
    };
  } catch {
    return null;
  }
}

function readBridgeCapabilities(bridge: KovaAndroidUpdaterBridge | null) {
  return {
    isNativeAndroid: Boolean(bridge),
    canCancel: typeof bridge?.cancelDownload === 'function',
    canClearCachedApk: typeof bridge?.clearDownloadedApk === 'function',
    canOpenInstallSettings: typeof bridge?.openInstallSettings === 'function',
  };
}

function readNativeHasDownloadedApk(bridge: KovaAndroidUpdaterBridge | null): boolean {
  if (!bridge) return false;
  try {
    if (typeof bridge.hasDownloadedApk === 'function') {
      return Boolean(bridge.hasDownloadedApk());
    }
  } catch {
    /* ignore bridge error */
  }
  return false;
}

function readNativeBridgeState(bridge: KovaAndroidUpdaterBridge | null): NativeUpdateBridgeState | null {
  if (!bridge || typeof bridge.getUpdateBridgeState !== 'function') return null;
  try {
    const raw = bridge.getUpdateBridgeState();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as NativeUpdateBridgeState;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function setState(patch: Partial<AndroidUpdaterState>): void {
  storeState = { ...storeState, ...patch };
  for (const listener of listeners) {
    listener();
  }
}

function syncFromNativeBridge(): void {
  const bridge = getBridge();
  const caps = readBridgeCapabilities(bridge);
  const installed = readInstalledAndroidAppVersion();
  const isBetaChannel = Boolean(
    installed?.isBetaClone || installed?.packageName === 'com.xeno.kova.beta',
  );
  const nativeState = readNativeBridgeState(bridge);
  const hasDownloadedApk =
    typeof nativeState?.hasDownloadedApk === 'boolean'
      ? nativeState.hasDownloadedApk
      : readNativeHasDownloadedApk(bridge);

  const nextPatch: Partial<AndroidUpdaterState> = {
    ...caps,
    hasDownloadedApk,
    ...(installed ? { installed, isBetaChannel } : {}),
  };

  if (nativeState) {
    if (nativeState.downloading && storeState.phase !== 'verifying') {
      nextPatch.phase = 'downloading';
      nextPatch.bannerDismissed = false;
      if (typeof nativeState.percent === 'number' && Number.isFinite(nativeState.percent)) {
        nextPatch.percent = Math.max(0, Math.min(100, Math.round(nativeState.percent)));
      }
      if (typeof nativeState.receivedBytes === 'number' && Number.isFinite(nativeState.receivedBytes)) {
        nextPatch.receivedBytes = Math.max(0, nativeState.receivedBytes);
      }
      if (typeof nativeState.totalBytes === 'number' && Number.isFinite(nativeState.totalBytes)) {
        nextPatch.totalBytes = Math.max(0, nativeState.totalBytes);
      }
    } else if (nativeState.verifying) {
      nextPatch.phase = 'verifying';
      nextPatch.percent = 100;
      nextPatch.bannerDismissed = false;
    } else if (
      nativeState.lastErrorCode &&
      storeState.phase !== 'downloading' &&
      storeState.phase !== 'verifying' &&
      storeState.phase !== 'installing' &&
      storeState.phase !== 'permission' &&
      !storeState.errorCode
    ) {
      nextPatch.phase = 'error';
      nextPatch.errorCode = nativeState.lastErrorCode;
      if (nativeState.lastErrorMessage) {
        nextPatch.message = nativeState.lastErrorMessage;
      }
    }
  }

  setState(nextPatch);
}

function isActiveInstallPhase(phase: UpdaterPhase): boolean {
  return (
    phase === 'downloading' ||
    phase === 'verifying' ||
    phase === 'permission' ||
    phase === 'installing'
  );
}

export async function checkForUpdates(force = false): Promise<void> {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  if (!force && lastAutoCheckAt > 0 && now - lastAutoCheckAt < RECHECK_THROTTLE_MS) {
    syncFromNativeBridge();
    return;
  }
  if (inFlightCheck) {
    if (!force) return inFlightCheck;
    await inFlightCheck.catch(() => {});
  }

  lastAutoCheckAt = now;
  const bridge = getBridge();
  const caps = readBridgeCapabilities(bridge);
  const installed = readInstalledAndroidAppVersion();
  const isBetaChannel = Boolean(
    installed?.isBetaClone || installed?.packageName === 'com.xeno.kova.beta',
  );
  const hasDownloadedApk = readNativeHasDownloadedApk(bridge);

  const preserveActive = isActiveInstallPhase(storeState.phase);
  setState({
    ...caps,
    installed,
    isBetaChannel,
    hasDownloadedApk,
    isChecking: true,
    ...(preserveActive ? {} : { phase: 'checking', message: null, errorCode: null }),
  });

  const task = (async () => {
    try {
      const release = await fetchClientLatestReleaseInfo({ bypassCache: force });
      if (!release) {
        setState({
          isChecking: false,
          lastCheckedAt: Date.now(),
          ...(isActiveInstallPhase(storeState.phase)
            ? {}
            : force
              ? {
                  phase: 'error',
                  errorCode: 'FEED_UNAVAILABLE',
                  message: 'Could not reach the release feed right now. Check your connection or open GitHub Releases.',
                }
              : {
                  phase: storeState.hasUpdate ? 'update_available' : 'idle',
                }),
        });
        return;
      }

      const rawLatest = isBetaChannel ? release.androidBetaVersion : release.androidVersion;
      const latest = (rawLatest || null) as ExtendedAndroidReleaseVersionInfo | null;
      const hasUpdate = Boolean(
        installed && latest?.downloadUrl && isNewerAndroidRelease(installed, latest),
      );
      const releasesPageUrl = release.repoUrl
        ? `${release.repoUrl.replace(/\/+$/, '')}/releases`
        : DEFAULT_REPO_URL;
      const persistentKeystoreWarning = Boolean(latest && latest.persistentKeystore === false);

      if (installed && latest) {
        logBetaEvent(
          'UPDATER',
          'update_check_result',
          {
            force,
            installedVersion: installed.versionName,
            installedCode: installed.versionCode,
            installedPkg: installed.packageName || null,
            latestVersion: latest.versionName,
            latestCode: latest.versionCode ?? null,
            latestPkg: latest.packageName ?? null,
            newer: hasUpdate,
            persistentKeystore: latest.persistentKeystore ?? null,
          },
          'info',
        );
      }

      const certMismatch = Boolean(hasUpdate && hasSigningCertMismatch(installed, latest));
      const dismissed = hasUpdate ? isBannerDismissedFor(latest) : false;
      const stillActive = isActiveInstallPhase(storeState.phase);
      const nextPhase: UpdaterPhase = stillActive
        ? storeState.phase
        : certMismatch
          ? 'error'
          : hasUpdate
            ? 'update_available'
            : latest
              ? 'up_to_date'
              : 'idle';

      setState({
        release,
        latest,
        hasUpdate,
        releasesPageUrl,
        persistentKeystoreWarning,
        bannerDismissed: certMismatch ? false : dismissed,
        isChecking: false,
        lastCheckedAt: Date.now(),
        phase: nextPhase,
        ...(stillActive
          ? {}
          : certMismatch
            ? { errorCode: 'SIGNATURE_MISMATCH', message: SIGNING_CONFLICT_PREFLIGHT_MESSAGE }
            : { errorCode: null, message: null }),
        totalBytes:
          stillActive && storeState.totalBytes > 0
            ? storeState.totalBytes
            : typeof latest?.sizeBytes === 'number' && latest.sizeBytes > 0
              ? latest.sizeBytes
              : 0,
      });

      // Automatically download, verify, and launch installer when enabled and install permission is already granted.
      if (
        bridge &&
        storeState.autoUpdateEnabled &&
        hasUpdate &&
        latest &&
        !certMismatch &&
        !stillActive &&
        typeof bridge.canInstallPackages === 'function'
      ) {
        let canInstall = false;
        try {
          canInstall = Boolean(bridge.canInstallPackages());
        } catch {
          canInstall = false;
        }
        const releaseKey = getReleaseDismissKey(latest);
        if (canInstall && lastAutoTriggeredReleaseKey !== releaseKey) {
          lastAutoTriggeredReleaseKey = releaseKey;
          logBetaEvent(
            'UPDATER',
            'auto_update_triggered',
            { versionName: latest.versionName, versionCode: latest.versionCode ?? null },
            'info',
          );
          startUpdate(latest);
        }
      }
    } catch (err) {
      logBetaEvent('UPDATER', 'update_check_failed', { error: err }, 'warn');
      setState({
        isChecking: false,
        lastCheckedAt: Date.now(),
        ...(isActiveInstallPhase(storeState.phase)
          ? {}
          : force
            ? {
                phase: 'error',
                errorCode: 'FEED_UNAVAILABLE',
                message: 'Failed to check release status. Please try again.',
              }
            : { phase: storeState.hasUpdate ? 'update_available' : 'idle' }),
      });
    }
  })();

  inFlightCheck = task;
  try {
    await task;
  } finally {
    if (inFlightCheck === task) inFlightCheck = null;
  }
}

export function startUpdate(targetOverride?: ExtendedAndroidReleaseVersionInfo | null): boolean {
  const target = targetOverride || storeState.latest;
  if (!target?.downloadUrl) return false;
  const bridge = getBridge();
  if (!bridge) {
    setState({
      phase: 'error',
      errorCode: 'BRIDGE_MISSING',
      message: 'In-app installer is only available in the KOVA Android app. Use the APK button to download.',
      bannerDismissed: false,
    });
    return false;
  }

  const installedInfo = readInstalledAndroidAppVersion() || storeState.installed;
  if (hasSigningCertMismatch(installedInfo, target)) {
    logBetaEvent(
      'UPDATER',
      'apk_install_blocked_signature_mismatch',
      {
        versionName: target.versionName,
        installedCert: installedInfo?.signingCertSha256?.slice(0, 12) || null,
        manifestCert: target.signingCertSha256?.slice(0, 12) || null,
      },
      'warn',
    );
    setState({
      latest: target,
      installed: installedInfo,
      phase: 'error',
      errorCode: 'SIGNATURE_MISMATCH',
      message: SIGNING_CONFLICT_PREFLIGHT_MESSAGE,
      waitingPermission: false,
      percent: 0,
      receivedBytes: 0,
      bannerDismissed: false,
    });
    return false;
  }

  const hasVerifiedMethod = typeof bridge.downloadAndInstallApkVerified === 'function';
  const hasLegacyMethod = typeof bridge.downloadAndInstallApk === 'function';
  if (!hasVerifiedMethod && !hasLegacyMethod) {
    logBetaEvent('UPDATER', 'updater_bridge_missing_on_install', undefined, 'warn');
    setState({
      phase: 'error',
      errorCode: 'BRIDGE_MISSING',
      message: 'This build does not support in-app updates. Download the APK directly below.',
      bannerDismissed: false,
    });
    return false;
  }

  const beforeTick = lastEventTickAt;
  const expectedSize =
    typeof target.sizeBytes === 'number' && target.sizeBytes > 0 ? target.sizeBytes : 0;

  setState({
    latest: target,
    errorCode: null,
    waitingPermission: false,
    phase: 'downloading',
    percent: 0,
    receivedBytes: 0,
    totalBytes: expectedSize,
    message: `Fetching v${target.versionName}...`,
    bannerDismissed: false,
  });

  logBetaEvent(
    'UPDATER',
    'apk_install_started',
    {
      versionName: target.versionName,
      versionCode: target.versionCode ?? null,
      packageName: target.packageName ?? null,
      persistentKeystore: target.persistentKeystore ?? null,
      verifiedBridge: hasVerifiedMethod,
      hasSha256: Boolean(target.sha256),
    },
    'action',
  );

  let ok = false;
  try {
    if (hasVerifiedMethod) {
      ok = Boolean(
        bridge.downloadAndInstallApkVerified!(
          target.downloadUrl,
          target.versionName,
          target.sha256 || '',
          expectedSize > 0 ? expectedSize : -1,
        ),
      );
    } else {
      ok = Boolean(bridge.downloadAndInstallApk!(target.downloadUrl, target.versionName));
    }
  } catch {
    ok = false;
  }

  // If the bridge returned false without emitting a more specific error/permission event, surface a fallback error.
  if (!ok && lastEventTickAt === beforeTick && storeState.phase === 'downloading') {
    setState({
      phase: 'error',
      errorCode: 'INSTALL_FAILED',
      message: 'Could not start the in-app update download. Try the direct APK link below.',
      bannerDismissed: false,
    });
  }
  return ok;
}

export function cancelUpdate(): boolean {
  const bridge = getBridge();
  let ok = false;
  if (typeof bridge?.cancelDownload === 'function') {
    try {
      ok = Boolean(bridge.cancelDownload());
    } catch {
      ok = false;
    }
  }
  setState({
    phase: 'error',
    errorCode: 'CANCELLED',
    percent: 0,
    receivedBytes: 0,
    waitingPermission: false,
    message: 'Download cancelled. You can retry whenever you are ready.',
    hasDownloadedApk: readNativeHasDownloadedApk(bridge),
    bannerDismissed: false,
  });
  return ok;
}

export function openPermissionSettings(): boolean {
  const bridge = getBridge();
  if (!bridge) return false;
  setState({
    waitingPermission: true,
    phase: 'permission',
    errorCode: null,
    bannerDismissed: false,
    message: 'Enable "Install unknown apps" for KOVA in Settings, then return here.',
  });

  if (typeof bridge.openInstallSettings === 'function') {
    try {
      return Boolean(bridge.openInstallSettings());
    } catch {
      return false;
    }
  }

  // Legacy APK fallback: calling downloadAndInstallApk or openDownloadedApk triggers unknown-sources prompt.
  if (readNativeHasDownloadedApk(bridge) && typeof bridge.openDownloadedApk === 'function') {
    try {
      return Boolean(bridge.openDownloadedApk());
    } catch {
      return false;
    }
  }
  if (storeState.latest) {
    return startUpdate(storeState.latest);
  }
  return false;
}

export function continueAfterPermission(): boolean {
  const bridge = getBridge();
  if (!bridge) return false;
  let allowed = false;
  try {
    allowed = typeof bridge.canInstallPackages === 'function' ? Boolean(bridge.canInstallPackages()) : true;
  } catch {
    allowed = false;
  }

  if (!allowed) {
    setState({
      waitingPermission: true,
      phase: 'permission',
      message: 'Permission is still disabled. Turn on "Allow from this source" for KOVA, then tap Continue.',
      bannerDismissed: false,
    });
    return false;
  }

  setState({ waitingPermission: false, errorCode: null });
  if (readNativeHasDownloadedApk(bridge) && typeof bridge.openDownloadedApk === 'function') {
    try {
      if (bridge.openDownloadedApk()) {
        setState({
          phase: 'installing',
          percent: 100,
          hasDownloadedApk: true,
          message: 'Opening Android package installer...',
          bannerDismissed: false,
        });
        return true;
      }
    } catch {
      /* fall through to fresh download */
    }
  }
  if (storeState.latest) {
    return startUpdate(storeState.latest);
  }
  return false;
}

export function reopenInstaller(): boolean {
  const bridge = getBridge();
  if (readNativeHasDownloadedApk(bridge) && typeof bridge?.openDownloadedApk === 'function') {
    try {
      if (bridge.openDownloadedApk()) {
        setState({
          phase: 'installing',
          percent: 100,
          hasDownloadedApk: true,
          errorCode: null,
          waitingPermission: false,
          message: 'Opening Android package installer...',
          bannerDismissed: false,
        });
        return true;
      }
    } catch {
      /* fall through */
    }
  }
  if (storeState.latest) {
    return startUpdate(storeState.latest);
  }
  return false;
}

export function clearCachedApk(): boolean {
  const bridge = getBridge();
  let cleared = false;
  if (typeof bridge?.clearDownloadedApk === 'function') {
    try {
      cleared = Boolean(bridge.clearDownloadedApk());
    } catch {
      cleared = false;
    }
  }
  const hasDownloadedApk = readNativeHasDownloadedApk(bridge);
  setState({
    hasDownloadedApk,
    errorCode: null,
    percent: 0,
    receivedBytes: 0,
    phase: storeState.hasUpdate ? 'update_available' : storeState.latest ? 'up_to_date' : 'idle',
    message: cleared
      ? 'Cached APK cleared. Ready for a fresh download.'
      : hasDownloadedApk
        ? 'Could not remove the cached APK file.'
        : 'No cached APK found.',
  });
  return cleared;
}

export function dismissBanner(): void {
  if (storeState.latest && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DISMISSED_KEY, getReleaseDismissKey(storeState.latest));
    } catch {
      /* ignore storage restrictions */
    }
  }
  setState({ bannerDismissed: true });
}

function handleProgressEvent(ev: Event): void {
  lastEventTickAt = Date.now();
  const detail = (ev as CustomEvent<UpdateProgressEventDetail>).detail || {};
  const rawPhase = String(detail.phase || detail.status || '').toLowerCase();
  const code = detail.errorCode || detail.code || null;

  if (rawPhase && rawPhase !== 'downloading') {
    logBetaEvent(
      'UPDATER',
      `apk_update_${rawPhase}`,
      {
        code,
        message: detail.message || null,
      },
      rawPhase === 'error' ? 'error' : 'info',
    );
  }

  const bridge = getBridge();

  if (rawPhase === 'downloading') {
    const percent =
      typeof detail.percent === 'number' && Number.isFinite(detail.percent)
        ? Math.max(0, Math.min(100, Math.round(detail.percent)))
        : storeState.percent;
    const receivedBytes =
      typeof detail.receivedBytes === 'number' && Number.isFinite(detail.receivedBytes)
        ? Math.max(0, detail.receivedBytes)
        : storeState.receivedBytes;
    const totalBytes =
      typeof detail.totalBytes === 'number' && Number.isFinite(detail.totalBytes)
        ? detail.totalBytes > 0
          ? detail.totalBytes
          : 0
        : storeState.totalBytes;

    setState({
      phase: 'downloading',
      errorCode: null,
      waitingPermission: false,
      percent,
      receivedBytes,
      totalBytes,
      message: detail.message || 'Downloading APK package...',
      bannerDismissed: false,
    });
  } else if (rawPhase === 'verifying') {
    setState({
      phase: 'verifying',
      errorCode: null,
      waitingPermission: false,
      percent: 100,
      message: detail.message || 'Verifying ZIP, SHA-256 checksum, package ID & signing certificate...',
      bannerDismissed: false,
    });
  } else if (rawPhase === 'installing') {
    setState({
      phase: 'installing',
      errorCode: null,
      waitingPermission: false,
      percent: 100,
      hasDownloadedApk: true,
      message: detail.message || 'Opening Android package installer...',
      bannerDismissed: false,
    });
  } else if (rawPhase === 'installed') {
    setState({
      phase: 'up_to_date',
      hasUpdate: false,
      errorCode: null,
      waitingPermission: false,
      percent: 100,
      hasDownloadedApk: false,
      message: detail.message || 'Update installed successfully.',
      bannerDismissed: true,
    });
  } else if (rawPhase === 'permission') {
    setState({
      phase: 'permission',
      waitingPermission: true,
      hasDownloadedApk: readNativeHasDownloadedApk(bridge),
      message:
        detail.message || 'Enable "Install unknown apps" for KOVA in Settings, then return here.',
      bannerDismissed: false,
    });
  } else if (rawPhase === 'error') {
    setState({
      phase: 'error',
      waitingPermission: false,
      errorCode: code || 'INSTALL_FAILED',
      hasDownloadedApk: readNativeHasDownloadedApk(bridge),
      message:
        detail.message || 'Package installer could not apply this update. Try downloading directly.',
      bannerDismissed: false,
    });
  }
}

function handleResumeOrForeground(): void {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
  const bridge = getBridge();
  syncFromNativeBridge();

  if (storeState.waitingPermission && bridge?.canInstallPackages?.()) {
    continueAfterPermission();
    return;
  }

  if (!isActiveInstallPhase(storeState.phase) && storeState.phase !== 'checking') {
    void checkForUpdates(false);
  }
}

function attachGlobalListeners(): void {
  if (listenersAttached || typeof window === 'undefined') return;
  listenersAttached = true;
  window.addEventListener('kova-apk-update-progress', handleProgressEvent);
  window.addEventListener('kova-updater-resume', handleResumeOrForeground);
  window.addEventListener('kova-bg-foreground', handleResumeOrForeground);
  window.addEventListener('focus', handleResumeOrForeground);
  document.addEventListener('visibilitychange', handleResumeOrForeground);
}

function detachGlobalListeners(): void {
  if (!listenersAttached || typeof window === 'undefined') return;
  listenersAttached = false;
  window.removeEventListener('kova-apk-update-progress', handleProgressEvent);
  window.removeEventListener('kova-updater-resume', handleResumeOrForeground);
  window.removeEventListener('kova-bg-foreground', handleResumeOrForeground);
  window.removeEventListener('focus', handleResumeOrForeground);
  document.removeEventListener('visibilitychange', handleResumeOrForeground);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): AndroidUpdaterState {
  return storeState;
}

function getServerSnapshot(): AndroidUpdaterState {
  return INITIAL_STATE;
}

export function setAutoUpdateEnabled(enabled: boolean): void {
  const next = Boolean(enabled);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(AUTO_UPDATE_KEY, next ? '1' : '0');
    } catch {
      /* ignore storage errors */
    }
  }
  setState({ autoUpdateEnabled: next });
}

export function useAndroidUpdater() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    activeMountCount += 1;
    attachGlobalListeners();
    setState({ autoUpdateEnabled: readAutoUpdateEnabled() });
    syncFromNativeBridge();

    let bootTimer: number | null = null;
    if (!initialBootScheduled) {
      initialBootScheduled = true;
      bootTimer = window.setTimeout(() => {
        void checkForUpdates(true);
      }, 0);
    }

    const periodicTimer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (isActiveInstallPhase(storeState.phase) || storeState.phase === 'checking') return;
      void checkForUpdates(false);
    }, PERIODIC_RECHECK_MS);

    return () => {
      if (bootTimer !== null) window.clearTimeout(bootTimer);
      window.clearInterval(periodicTimer);
      activeMountCount = Math.max(0, activeMountCount - 1);
      if (activeMountCount === 0) {
        detachGlobalListeners();
      }
    };
  }, []);

  const check = useCallback((force?: boolean) => checkForUpdates(Boolean(force)), []);
  const start = useCallback(
    (target?: ExtendedAndroidReleaseVersionInfo | null) => startUpdate(target),
    [],
  );
  const cancel = useCallback(() => cancelUpdate(), []);
  const openSettings = useCallback(() => openPermissionSettings(), []);
  const continuePerm = useCallback(() => continueAfterPermission(), []);
  const reopen = useCallback(() => reopenInstaller(), []);
  const clearCache = useCallback(() => clearCachedApk(), []);
  const dismiss = useCallback(() => dismissBanner(), []);
  const setAutoUpdate = useCallback((enabled: boolean) => setAutoUpdateEnabled(enabled), []);

  return {
    ...state,
    checkForUpdates: check,
    startUpdate: start,
    cancelUpdate: cancel,
    openPermissionSettings: openSettings,
    continueAfterPermission: continuePerm,
    reopenInstaller: reopen,
    clearCachedApk: clearCache,
    dismissBanner: dismiss,
    setAutoUpdateEnabled: setAutoUpdate,
  };
}

export function getUpdaterErrorAdvice(errorCode: string | null | undefined): UpdaterErrorAdvice {
  switch (errorCode) {
    case 'SIGNATURE_MISMATCH':
    case 'INSTALL_CONFLICT':
      return {
        title: 'Signing Key Conflict',
        summary:
          'Android blocked an in-place upgrade because this release was signed with a different certificate than the installed build. Your cloud library, likes, and playlists stay safely synced after signing back in.',
        tone: 'amber',
        showCloudSyncNote: true,
        preferBrowserDownload: true,
        steps: [
          'Download the APK directly using the button below.',
          'Uninstall the current KOVA build from your device.',
          'Install the downloaded APK and sign back in to restore your synced library.',
        ],
      };
    case 'PACKAGE_MISMATCH':
      return {
        title: 'Wrong Release Channel',
        summary:
          'The downloaded APK belongs to a different package ID (Stable com.xeno.kova vs Developer Beta com.xeno.kova.beta).',
        tone: 'amber',
        preferBrowserDownload: true,
        steps: [
          'Clear the cached APK and retry so KOVA fetches your exact channel.',
          'Or pick the matching APK manually on GitHub Releases.',
        ],
      };
    case 'VERSION_DOWNGRADE':
      return {
        title: 'Installed Build Is Newer',
        summary:
          'Android prevents downgrading to an older versionCode over your currently installed build.',
        tone: 'neutral',
      };
    case 'STORAGE_LOW':
      return {
        title: 'Storage Space Low',
        summary:
          'KOVA needs at least ~180 MB of free storage to download, verify, and stage the APK safely.',
        tone: 'amber',
        steps: [
          'Free up space or clear cached APK data below.',
          'Tap Retry once storage is available.',
        ],
      };
    case 'INCOMPLETE_DOWNLOAD':
      return {
        title: 'Download Cut Short',
        summary:
          'The APK transfer ended before reaching the expected file size, so KOVA rejected it to avoid a parse error.',
        tone: 'amber',
      };
    case 'CHECKSUM_MISMATCH':
      return {
        title: 'Checksum Verification Failed',
        summary:
          'The downloaded file did not match the SHA-256 hash published in the release manifest. Clear the cache and retry.',
        tone: 'rose',
      };
    case 'INVALID_APK':
      return {
        title: 'Corrupted APK Package',
        summary:
          'The downloaded archive failed ZIP/AndroidManifest integrity checks. KOVA blocked installation before Android could show a parse error.',
        tone: 'rose',
      };
    case 'INSTALL_INCOMPATIBLE':
      return {
        title: 'Device Incompatible',
        summary:
          'Android reported this package is incompatible with your OS version or device architecture.',
        tone: 'rose',
        preferBrowserDownload: true,
      };
    case 'INSTALL_BLOCKED':
      return {
        title: 'Install Blocked by System',
        summary:
          'Android security settings or Play Protect paused the installation. Check system prompts or install the APK via your file manager.',
        tone: 'amber',
        preferBrowserDownload: true,
      };
    case 'UNTRUSTED_URL':
      return {
        title: 'Blocked Update Source',
        summary:
          'The update URL failed KOVA HTTPS/GitHub host validation and was blocked for safety.',
        tone: 'rose',
      };
    case 'HTTP_ERROR':
    case 'DOWNLOAD_FAILED':
      return {
        title: 'Download Failed',
        summary:
          'Could not fetch the APK from GitHub Releases. Check your network connection or download directly in your browser.',
        tone: 'amber',
      };
    case 'FEED_UNAVAILABLE':
      return {
        title: 'Release Feed Unreachable',
        summary:
          'Could not reach KOVA update servers or canonical GitHub manifests right now.',
        tone: 'neutral',
      };
    case 'CANCELLED':
      return {
        title: 'Download Cancelled',
        summary: 'The update download was stopped before finishing. You can resume anytime.',
        tone: 'neutral',
      };
    default:
      return {
        title: 'Update Could Not Complete',
        summary:
          'Android could not apply this update automatically. You can retry, clear the cached APK, or download directly in your browser.',
        tone: 'amber',
      };
  }
}

export function formatApkBuildDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/\./g, '-');
  const d = new Date(cleaned);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatRelativeCheckTime(timestampMs: number | null): string | null {
  if (!timestampMs || !Number.isFinite(timestampMs)) return null;
  const diffSec = Math.max(0, Math.round((Date.now() - timestampMs) / 1000));
  if (diffSec < 15) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const d = new Date(timestampMs);
  return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}
