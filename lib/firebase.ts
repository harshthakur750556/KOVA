import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  disableNetwork,
  doc,
  enableNetwork,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  onSnapshot,
  orderBy,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  setDoc,
  updateDoc,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import { firebaseConfig, hasFirebaseConfig } from './firebase-config';
import { getApiOrigin, resolveApiUrl } from './api-url';
import {
  buildExternalGoogleLoginUrl,
  canUseFirebasePopupInRuntime,
  parseGoogleHandoffInput,
  shouldFallbackToBrowserHandoffOnNativeError,
} from './auth-handoff';
import { resolveAvailableAuthOrigin, resolveCurrentPublicWebOrigin } from './hosting';
import { getAppRuntimeKind, readBrowserPlatformSignals } from './platform-env';
import { isKnownPreviewClipUrl } from './sources-config';
import type { ListeningEvent, Playlist, QualityMode, ThemeMode, Track } from './types';
import {
  canAccessAdmin,
  canAccessChosenSpace,
  computeAdminAnalytics,
  emailToDocKey,
  formatUtcDayKey,
  resolveEffectiveRole,
  type ActivityLogRecord,
  type AdminAnalyticsSummary,
  type ChosenMemberRecord,
  type OnlineDirectoryRecord,
  type PresenceRecord,
  type RoleRecord,
  type UserRole,
  type VipInviteRecord,
} from './rbac';
import {
  buildInvertedEventId,
  type VercelAnalyticsEventRecord,
} from './vercel-analytics-bridge';
import { isBetaBuildMode, logBetaEvent } from './beta-logger';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  code?: string;
  operationType: OperationType;
  path: string | null;
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;
let cachedDbMeta: {
  branch: string;
  transport: string;
  databaseId: string;
  isAndroidWebView: boolean;
} | null = null;
let cachedGoogleProvider: GoogleAuthProvider | null = null;

export interface FirestoreConnectionCheckResult {
  ok: boolean;
  code?: string;
  message?: string;
  transport?: string;
  databaseId?: string;
  isAndroidWebView?: boolean;
  permissionDeniedReachable?: boolean;
}

export function assertFirebaseConfigured(): void {
  if (!hasFirebaseConfig()) {
    const err = new Error(
      'Cloud sign-in is not configured in this build. Set the NEXT_PUBLIC_FIREBASE_* environment variables in your build/hosting settings and rebuild to enable login.',
    ) as Error & { code?: string };
    err.code = 'auth/missing-config';
    throw err;
  }
}

export function getFirebaseApp(): FirebaseApp {
  if (!cachedApp) {
    assertFirebaseConfigured();
    cachedApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  }
  return cachedApp;
}

export function getFirebaseAuth(): Auth {
  if (!cachedAuth) {
    cachedAuth = getAuth(getFirebaseApp());
  }
  return cachedAuth;
}

export function getFirebaseDb(): Firestore {
  if (!cachedDb) {
    const app = getFirebaseApp();
    if (typeof window !== 'undefined') {
      const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
      const origin = window.location?.origin || '';
      const isAndroidWebView =
        /;\s*wv\)/i.test(ua) ||
        origin === 'https://localhost' ||
        origin === 'capacitor://localhost' ||
        Boolean((window as unknown as { KovaAndroidAuth?: unknown }).KovaAndroidAuth);
      const transportOpts = isAndroidWebView
        ? { experimentalForceLongPolling: true }
        : { experimentalAutoDetectLongPolling: true };
      const transport = isAndroidWebView ? 'force_long_polling' : 'auto_detect_long_polling';
      try {
        cachedDb = initializeFirestore(
          app,
          {
            ...transportOpts,
            localCache: persistentLocalCache({
              tabManager: persistentMultipleTabManager(),
            }),
          },
          firebaseConfig.firestoreDatabaseId || '(default)',
        );
        cachedDbMeta = {
          branch: 'persistent_multi_tab',
          transport,
          databaseId: firebaseConfig.firestoreDatabaseId || '(default)',
          isAndroidWebView,
        };
      } catch {
        try {
          cachedDb = initializeFirestore(
            app,
            {
              ...transportOpts,
              localCache: persistentLocalCache(),
            },
            firebaseConfig.firestoreDatabaseId || '(default)',
          );
          cachedDbMeta = {
            branch: 'persistent_single_tab',
            transport,
            databaseId: firebaseConfig.firestoreDatabaseId || '(default)',
            isAndroidWebView,
          };
        } catch {
          cachedDb = getFirestore(app, firebaseConfig.firestoreDatabaseId || '(default)');
          cachedDbMeta = {
            branch: 'get_firestore_existing',
            transport: 'existing_instance',
            databaseId: firebaseConfig.firestoreDatabaseId || '(default)',
            isAndroidWebView,
          };
        }
      }
      logBetaEvent('AUTH_SYNC', 'firestore_db_init', cachedDbMeta, 'info');
    } else {
      cachedDb = getFirestore(app, firebaseConfig.firestoreDatabaseId || '(default)');
      cachedDbMeta = {
        branch: 'ssr_get_firestore',
        transport: 'default',
        databaseId: firebaseConfig.firestoreDatabaseId || '(default)',
        isAndroidWebView: false,
      };
    }
  }
  return cachedDb;
}

export function getGoogleProvider(): GoogleAuthProvider {
  if (!cachedGoogleProvider) {
    cachedGoogleProvider = new GoogleAuthProvider();
    cachedGoogleProvider.setCustomParameters({ prompt: 'select_account' });
  }
  return cachedGoogleProvider;
}

const PLAYBACK_PERMISSION_DENIED_COOLDOWN_MS = 60_000;
const playbackWriteBackoffUntilByUid = new Map<string, number>();

function clearPlaybackWriteBackoff(uid?: string): void {
  if (uid) {
    playbackWriteBackoffUntilByUid.delete(uid);
  } else {
    playbackWriteBackoffUntilByUid.clear();
  }
}

function extractFirestoreErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    return String((err as { code?: unknown }).code || '').trim();
  }
  return '';
}

export async function pauseFirestoreNetwork(): Promise<void> {
  if (!cachedDb) return;
  try {
    await disableNetwork(cachedDb);
  } catch {
    /* ignore network toggle errors */
  }
}

export async function resumeFirestoreNetwork(): Promise<void> {
  if (!cachedDb) return;
  try {
    await enableNetwork(cachedDb);
  } catch {
    /* ignore network toggle errors */
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const currentUser = typeof window !== 'undefined' && cachedAuth ? cachedAuth.currentUser : null;
  const code = extractFirestoreErrorCode(error);
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    ...(code ? { code } : {}),
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  logBetaEvent(
    'AUTH_SYNC',
    'firestore_error',
    {
      operationType,
      path,
      error: errInfo.error,
      ...(code ? { code } : {}),
      signedIn: Boolean(currentUser),
    },
    'error',
  );
}

export async function verifyFirestoreConnectionDetailed(): Promise<FirestoreConnectionCheckResult> {
  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  if (typeof window === 'undefined') {
    return {
      ok: false,
      code: 'ssr',
      message: 'Cannot verify Firestore connection outside browser runtime.',
      databaseId,
      isAndroidWebView: false,
    };
  }
  if (!hasFirebaseConfig()) {
    return {
      ok: false,
      code: 'missing_config',
      message: 'Firebase environment variables not configured in this build.',
      databaseId,
      isAndroidWebView: false,
    };
  }
  try {
    const db = getFirebaseDb();
    await getDocFromServer(doc(db, 'test', 'connection'));
    return {
      ok: true,
      transport: cachedDbMeta?.transport,
      databaseId: cachedDbMeta?.databaseId || databaseId,
      isAndroidWebView: cachedDbMeta?.isAndroidWebView,
    };
  } catch (err) {
    const rawCode =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const message = err instanceof Error ? err.message : String(err);
    const lowerMsg = message.toLowerCase();
    const permissionDeniedReachable =
      rawCode === 'permission-denied' ||
      lowerMsg.includes('permission') ||
      lowerMsg.includes('insufficient');
    return {
      ok: permissionDeniedReachable,
      ...(rawCode ? { code: rawCode } : {}),
      message: message.slice(0, 500),
      transport: cachedDbMeta?.transport,
      databaseId: cachedDbMeta?.databaseId || databaseId,
      isAndroidWebView: cachedDbMeta?.isAndroidWebView,
      ...(permissionDeniedReachable ? { permissionDeniedReachable: true } : {}),
    };
  }
}

export async function verifyFirestoreConnection(): Promise<boolean> {
  return (await verifyFirestoreConnectionDetailed()).ok;
}

export function subscribeAuth(cb: (user: User | null) => void): Unsubscribe {
  if (typeof window === 'undefined') return () => {};
  if (!hasFirebaseConfig()) {
    queueMicrotask(() => cb(null));
    return () => {};
  }
  let lastUid: string | null | undefined = undefined;
  try {
    return onAuthStateChanged(getFirebaseAuth(), (user) => {
      const nextUid = user?.uid ?? null;
      if (lastUid !== nextUid) {
        clearPlaybackWriteBackoff();
        lastUid = nextUid;
      }
      cb(user);
    });
  } catch (err) {
    logBetaEvent('AUTH_SYNC', 'auth_subscribe_init_error', { error: err }, 'warn');
    queueMicrotask(() => cb(null));
    return () => {};
  }
}

interface KovaNativeBridgeWindow {
  kovaDesktop?: {
    startGoogleAuth?: (webOrigin?: string) => Promise<{ idToken?: string; accessToken?: string }>;
    openExternal?: (url: string) => Promise<boolean>;
  };
  KovaAndroidAuth?: {
    openExternalAuth?: (url: string) => void;
    consumePendingAuthUrl?: () => string;
    startNativeGoogleSignIn?: (serverClientId: string) => void;
  };
  __kovaPendingNativeAuth?: string;
}

export async function signInWithGoogleCredentialToken(rawInput: string): Promise<User> {
  const creds = parseGoogleHandoffInput(rawInput);
  if (!creds) {
    throw new Error('Invalid sign-in token. Please paste the full token or link from the login page.');
  }
  if (creds.error) {
    throw new Error(creds.error);
  }
  if (!creds.idToken && !creds.accessToken) {
    throw new Error('No Google credential token was included.');
  }
  assertFirebaseConfigured();
  const credential = GoogleAuthProvider.credential(creds.idToken || null, creds.accessToken || null);
  const res = await signInWithCredential(getFirebaseAuth(), credential);
  return res.user;
}

export async function processAuthRedirectResult(): Promise<User | null> {
  if (typeof window === 'undefined' || !hasFirebaseConfig()) return null;
  const win = window as unknown as KovaNativeBridgeWindow;

  const pendingUrl =
    win.__kovaPendingNativeAuth ||
    (typeof win.KovaAndroidAuth?.consumePendingAuthUrl === 'function'
      ? win.KovaAndroidAuth.consumePendingAuthUrl()
      : '');
  if (pendingUrl) {
    win.__kovaPendingNativeAuth = undefined;
    try {
      const u = await signInWithGoogleCredentialToken(pendingUrl);
      logBetaEvent('AUTH_SYNC', 'native_auth_redirect_consumed', { uid: u.uid }, 'info');
      return u;
    } catch (err) {
      logBetaEvent('AUTH_SYNC', 'native_auth_redirect_invalid', { error: err }, 'warn');
    }
  }

  const runtimeKind = getAppRuntimeKind(readBrowserPlatformSignals());
  if (!canUseFirebasePopupInRuntime(runtimeKind)) {
    return null;
  }

  try {
    const res = await getRedirectResult(getFirebaseAuth());
    if (res?.user) {
      logBetaEvent('AUTH_SYNC', 'web_redirect_auth_success', { uid: res.user.uid }, 'info');
    }
    return res?.user || null;
  } catch (err) {
    logBetaEvent('AUTH_SYNC', 'web_redirect_auth_error', { error: err }, 'warn');
    return null;
  }
}

function waitForAndroidNativeAuthDeepLink(timeoutMs = 180_000): Promise<User> {
  return new Promise((resolve, reject) => {
    const win = window as unknown as KovaNativeBridgeWindow;
    let settled = false;

    const cleanup = () => {
      window.removeEventListener('kova-native-auth', onAuthEvent as EventListener);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.clearTimeout(timerId);
    };

    const handleRawUrl = async (rawUrl: string) => {
      if (settled || !rawUrl) return;
      settled = true;
      win.__kovaPendingNativeAuth = undefined;
      cleanup();
      try {
        const user = await signInWithGoogleCredentialToken(rawUrl);
        resolve(user);
      } catch (err) {
        reject(err);
      }
    };

    const onAuthEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<string>).detail;
      if (typeof detail === 'string' && detail) {
        void handleRawUrl(detail);
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      const pending =
        win.__kovaPendingNativeAuth ||
        (typeof win.KovaAndroidAuth?.consumePendingAuthUrl === 'function'
          ? win.KovaAndroidAuth.consumePendingAuthUrl()
          : '');
      if (pending) {
        void handleRawUrl(pending);
      }
    };

    const timerId = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Google sign-in was cancelled or did not return to the app. You can paste a Sign-In Token below.'));
    }, timeoutMs);

    window.addEventListener('kova-native-auth', onAuthEvent as EventListener);
    document.addEventListener('visibilitychange', onVisibilityChange);
  });
}

export async function signInWithEmailVault(email: string, password: string): Promise<User> {
  if (typeof window === 'undefined') {
    throw new Error('Sign-in is only available in the interactive app.');
  }
  assertFirebaseConfigured();
  const res = await signInWithEmailAndPassword(getFirebaseAuth(), email.trim(), password);
  return res.user;
}

export async function registerWithEmailVault(
  email: string,
  password: string,
  displayName?: string,
): Promise<User> {
  if (typeof window === 'undefined') {
    throw new Error('Account creation is only available in the interactive app.');
  }
  assertFirebaseConfigured();
  const res = await createUserWithEmailAndPassword(getFirebaseAuth(), email.trim(), password);
  const cleanName = (displayName || '').trim();
  if (cleanName) {
    try {
      await updateProfile(res.user, { displayName: cleanName });
    } catch {
      /* optional profile displayName update */
    }
  }
  return res.user;
}

export async function sendPasswordResetVault(email: string): Promise<void> {
  if (typeof window === 'undefined') return;
  assertFirebaseConfigured();
  await sendPasswordResetEmail(getFirebaseAuth(), email.trim());
}

export async function signInWithGoogleBrowserHandoff(): Promise<User | null> {
  if (typeof window === 'undefined') {
    throw new Error('Google sign-in is only available in the interactive app.');
  }
  assertFirebaseConfigured();
  const signals = readBrowserPlatformSignals();
  const runtimeKind = getAppRuntimeKind(signals);
  const win = window as unknown as KovaNativeBridgeWindow;
  const webOrigin = await resolveAvailableAuthOrigin({
    currentOrigin: window.location?.origin,
    configuredOrigin: process.env.NEXT_PUBLIC_KOVA_API_ORIGIN || getApiOrigin(),
  });

  if (runtimeKind === 'desktop_app' && typeof win.kovaDesktop?.startGoogleAuth === 'function') {
    const result = await win.kovaDesktop.startGoogleAuth(webOrigin);
    if (!result?.idToken && !result?.accessToken) {
      throw new Error('Google browser sign-in did not return a valid credential.');
    }
    const credential = GoogleAuthProvider.credential(result.idToken || null, result.accessToken || null);
    return (await signInWithCredential(getFirebaseAuth(), credential)).user;
  }

  const loginUrl = buildExternalGoogleLoginUrl({
    mode: 'android',
    webOrigin,
    scheme: isBetaBuildMode() ? 'kova-beta' : 'kova',
  });
  const pendingPromise = waitForAndroidNativeAuthDeepLink();
  if (typeof win.KovaAndroidAuth?.openExternalAuth === 'function') {
    win.KovaAndroidAuth.openExternalAuth(loginUrl);
  } else {
    window.open(loginUrl, '_system');
  }
  return pendingPromise;
}

async function tryAndroidNativeGoogleSignIn(): Promise<User | 'cancelled' | null> {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as KovaNativeBridgeWindow;
  const serverClientId = firebaseConfig.oAuthClientId || '';
  if (typeof win.KovaAndroidAuth?.startNativeGoogleSignIn !== 'function' || !serverClientId) {
    return null;
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: User | 'cancelled' | null) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('kova-native-google-result', onResult as EventListener);
      window.clearTimeout(timerId);
      resolve(value);
    };

    const onResult = async (ev: Event) => {
      const detail = (ev as CustomEvent<{ idToken?: string; code?: string | number; error?: string }>).detail;
      logBetaEvent(
        'AUTH_SYNC',
        'android_native_google_result',
        {
          hasToken: Boolean(detail?.idToken),
          code: detail?.code ?? null,
          error: detail?.error ?? null,
        },
        'info',
      );
      if (detail?.idToken) {
        try {
          const credential = GoogleAuthProvider.credential(detail.idToken, null);
          const res = await signInWithCredential(getFirebaseAuth(), credential);
          finish(res.user);
        } catch (err) {
          logBetaEvent('AUTH_SYNC', 'android_native_google_credential_failed', { error: err }, 'error');
          finish(null);
        }
        return;
      }
      if (!shouldFallbackToBrowserHandoffOnNativeError(detail?.code ?? detail?.error)) {
        finish('cancelled');
        return;
      }
      finish(null);
    };

    const timerId = window.setTimeout(() => finish(null), 90_000);
    window.addEventListener('kova-native-google-result', onResult as EventListener);
    try {
      if (typeof win.KovaAndroidAuth?.startNativeGoogleSignIn !== 'function') {
        finish(null);
        return;
      }
      win.KovaAndroidAuth.startNativeGoogleSignIn(serverClientId);
    } catch (err) {
      logBetaEvent('AUTH_SYNC', 'android_native_google_start_failed', { error: err }, 'warn');
      finish(null);
    }
  });
}

export async function signInWithGoogleVault(): Promise<User | null> {
  if (typeof window === 'undefined') {
    throw new Error('Google sign-in is only available in the interactive app.');
  }
  assertFirebaseConfigured();

  const signals = readBrowserPlatformSignals();
  const runtimeKind = getAppRuntimeKind(signals);
  logBetaEvent(
    'AUTH_SYNC',
    'google_signin_start',
    {
      runtimeKind,
      canUsePopup: canUseFirebasePopupInRuntime(runtimeKind),
    },
    'action',
  );

  // Never call Firebase signInWithPopup inside Capacitor Android WebView:
  // Android kicks `*.firebaseapp.com/__/auth/handler` into Chrome with no window.opener,
  // which immediately renders "The requested action is invalid."
  if (!canUseFirebasePopupInRuntime(runtimeKind)) {
    const nativeResult = await tryAndroidNativeGoogleSignIn();
    if (nativeResult === 'cancelled') {
      const cancelErr = new Error('Google sign-in was cancelled.') as Error & { code?: string };
      cancelErr.code = 'auth/popup-closed-by-user';
      throw cancelErr;
    }
    if (nativeResult) {
      logBetaEvent('AUTH_SYNC', 'google_signin_native_success', { uid: nativeResult.uid }, 'info');
      return nativeResult;
    }
    logBetaEvent('AUTH_SYNC', 'google_signin_browser_handoff_fallback', undefined, 'info');
    // Seamlessly open KOVA's styled in-app Chrome Custom Tab / handoff flow
    // which returns via kova://auth?idToken=... and signs in inside the app.
    return signInWithGoogleBrowserHandoff();
  }

  const authInstance = getFirebaseAuth();
  const provider = getGoogleProvider();

  try {
    return (await signInWithPopup(authInstance, provider)).user;
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw err;
    }

    if (code === 'auth/unauthorized-domain') {
      const host = window.location?.hostname || 'this domain';
      const domainErr = new Error(
        `Domain "${host}" is not authorized in Firebase Auth. Add it under Firebase Console → Authentication → Settings → Authorized domains, or sign in with Email & Password below.`,
      ) as Error & { code?: string };
      domainErr.code = 'auth/unauthorized-domain';
      throw domainErr;
    }

    if (runtimeKind === 'desktop_app') {
      const desktopErr = new Error(
        'The in-app Google sign-in window could not complete. Try again, sign in with Email & Password directly inside KOVA, or use "Other sign-in options" below.',
      ) as Error & { code?: string };
      desktopErr.code = 'auth/inapp-popup-failed';
      throw desktopErr;
    }

    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      const popupErr = new Error(
        'Your browser blocked the in-app Google sign-in window. Allow popups for this site or sign in with Email & Password directly below.',
      ) as Error & { code?: string };
      popupErr.code = 'auth/popup-blocked';
      throw popupErr;
    }
    throw err;
  }
}

export async function signOutVault(): Promise<void> {
  if (typeof window === 'undefined') return;
  clearPlaybackWriteBackoff();
  try {
    window.sessionStorage.removeItem('kova.analytics.sessionId');
  } catch {
    /* ignore */
  }
  if (!hasFirebaseConfig()) return;
  await signOut(getFirebaseAuth());
}

export async function syncUserProfileToCloud(user: User, theme: ThemeMode, qualityMode: QualityMode): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    await setDoc(
      doc(getFirebaseDb(), 'users', user.uid),
      {
        uid: user.uid,
        displayName: (user.displayName || 'Listener').slice(0, 64),
        email: user.emailVerified ? (user.email || '') : '',
        theme,
        qualityMode,
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }
}

export interface CloudPlaybackState {
  track: Track;
  currentTime: number;
  durationSec: number;
  queue?: Track[];
  userQueue?: Track[];
  queueSource?: { type: string; id?: string; label: string; playlistId?: string };
  shuffle: boolean;
  repeat: 'off' | 'all' | 'one';
  volume: number;
  isPlaying: boolean;
  savedAt: string;
  deviceId: string;
}

export interface CloudUserProfile {
  uid: string;
  displayName?: string;
  theme?: ThemeMode;
  qualityMode?: QualityMode;
  historyClearedAt?: string;
  playbackState?: CloudPlaybackState;
}

function sanitizeFirestoreUrl(raw?: string | null, maxLen = 600): string {
  const s = String(raw || '').trim();
  if (!s || s.length > maxLen) return '';
  if (/\s/.test(s)) return '';
  if (/^https:\/\/[^\s]+$/i.test(s)) return `https://${s.slice(8)}`;
  if (/^\/[^/\\\s][^\s]*$/.test(s)) return s;
  return '';
}

const VALID_CLOUD_CODECS = new Set(['FLAC', 'ALAC', 'WAV', 'AIFF', 'DSD64', 'DSD128', 'MP3', 'AAC', 'OPUS']);
const VALID_CLOUD_SOURCES = new Set(['backend', 'vault', 'local', 'spotify', 'youtube', 'external']);
const VALID_PLAYLIST_PROVIDERS = new Set(['spotify', 'youtube', 'apple_music', 'tidal', 'soundcloud', 'm3u']);

function clampNum(raw: unknown, min: number, max: number, fallback: number, round = false): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.max(min, Math.min(max, n));
  return round ? Math.round(clamped) : clamped;
}

const ISO_DATE_RE =
  /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):([0-5]\d):([0-5]\d)(?:\.\d{1,9})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;

function isValidIsoDateString(s: string): boolean {
  if (s.length < 20 || s.length > 40) return false;
  const m = ISO_DATE_RE.exec(s);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const probe = new Date(0);
  probe.setUTCFullYear(year, month - 1, day);
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

function toSafeIso(raw: unknown, fallback?: string): string {
  const s = String(raw || '').trim();
  if (isValidIsoDateString(s)) {
    return s;
  }
  const fb = typeof fallback === 'string' ? fallback.trim() : '';
  if (fb && isValidIsoDateString(fb)) {
    return fb;
  }
  return new Date().toISOString();
}

function sanitizeTrackForCloudPlayback(track: Track): Record<string, unknown> {
  const safeCover = sanitizeFirestoreUrl(track.coverUrl, 600) || '/pwa-512x512.png';
  const safeCodec = VALID_CLOUD_CODECS.has(String(track.codec || '')) ? track.codec : 'AAC';
  const safeSource = VALID_CLOUD_SOURCES.has(String(track.source || '')) ? track.source : 'external';
  const safe: Record<string, unknown> = {
    id: String(track.id || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128),
    title: String(track.title || 'Untitled').slice(0, 180),
    artist: String(track.artist || 'Unknown').slice(0, 140),
    album: String(track.album || 'Single').slice(0, 160),
    year: clampNum(track.year, 0, 2200, new Date().getFullYear(), true),
    durationSec: clampNum(track.durationSec, 1, 604800, 180, true),
    codec: safeCodec,
    bitDepth: clampNum(track.bitDepth, 0, 128, 16, true),
    sampleRateKhz: clampNum(track.sampleRateKhz, 0, 100000, 44.1),
    bitrateKbps: clampNum(track.bitrateKbps, 0, 100000, 320, true),
    fileSizeBytes: clampNum(track.fileSizeBytes, 0, 100_000_000_000, 0, true),
    coverUrl: safeCover,
    source: safeSource,
    synthPreset: String(track.synthPreset || 'solstice').slice(0, 40),
    liked: Boolean(track.liked),
    offlineCached: false,
    addedAt: toSafeIso(track.addedAt),
  };
  if (track.youtubeVideoId) safe.youtubeVideoId = String(track.youtubeVideoId).slice(0, 40);
  const safeStream = sanitizeFirestoreUrl(track.streamUrl, 900);
  if (safeStream && !isKnownPreviewClipUrl(safeStream)) safe.streamUrl = safeStream;
  const safeDirect = sanitizeFirestoreUrl(track.directFullAudioUrl, 900);
  if (safeDirect && !isKnownPreviewClipUrl(safeDirect)) safe.directFullAudioUrl = safeDirect;
  const safeExternal = sanitizeFirestoreUrl(track.externalUrl, 600);
  if (safeExternal) safe.externalUrl = safeExternal;
  if (track.genre) safe.genre = String(track.genre).slice(0, 80);
  return safe;
}

// Compact 9-key queue item serializer matching firestore.rules isValidQueueTrack:
// 8 required keys + optional youtubeVideoId (trimmed, <= 32 chars) to stay well under CEL limits.
function sanitizeQueueTrackForCloudPlayback(track: Track): Record<string, unknown> {
  const safeCover = sanitizeFirestoreUrl(track.coverUrl, 600) || '/pwa-512x512.png';
  const safeCodec = VALID_CLOUD_CODECS.has(String(track.codec || '')) ? track.codec : 'AAC';
  const safeSource = VALID_CLOUD_SOURCES.has(String(track.source || '')) ? track.source : 'external';
  const safe: Record<string, unknown> = {
    id: String(track.id || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128),
    title: String(track.title || '').trim().slice(0, 180) || 'Untitled',
    artist: String(track.artist || '').trim().slice(0, 140) || 'Unknown',
    album: String(track.album || '').trim().slice(0, 160) || 'Single',
    durationSec: clampNum(track.durationSec, 1, 86400, 180, true),
    codec: safeCodec,
    source: safeSource,
    coverUrl: safeCover,
  };
  const ytId = typeof track.youtubeVideoId === 'string' ? track.youtubeVideoId.trim().slice(0, 32) : '';
  if (ytId) safe.youtubeVideoId = ytId;
  return safe;
}

export async function savePlaybackStateToCloud(uid: string, state: CloudPlaybackState): Promise<void> {
  if (typeof window === 'undefined' || !hasFirebaseConfig() || !uid || !state.track?.id?.trim()) return;
  if (state.track.source === 'local') return;
  const backoffUntil = playbackWriteBackoffUntilByUid.get(uid) ?? 0;
  if (backoffUntil > Date.now()) return;

  let safeTrack: Record<string, unknown> | null = null;
  let safeQueue: Record<string, unknown>[] = [];
  let safeUserQueue: Record<string, unknown>[] = [];
  let safeQueueSource:
    | { type: string; label: string; id?: string; playlistId?: string }
    | undefined;

  try {
    safeQueueSource = state.queueSource?.label
      ? {
          type: String(state.queueSource.type || 'library').slice(0, 40),
          label: String(state.queueSource.label).slice(0, 120),
          ...(state.queueSource.id ? { id: String(state.queueSource.id).slice(0, 128) } : {}),
          ...(state.queueSource.playlistId ? { playlistId: String(state.queueSource.playlistId).slice(0, 128) } : {}),
        }
      : undefined;

    safeTrack = sanitizeTrackForCloudPlayback(state.track);
    safeQueue = Array.isArray(state.queue)
      ? state.queue
          .filter((t) => Boolean(t?.id && String(t.id).trim() && t.title && String(t.title).trim() && t.source !== 'local'))
          .slice(0, 100)
          .map(sanitizeQueueTrackForCloudPlayback)
      : [];
    safeUserQueue = Array.isArray(state.userQueue)
      ? state.userQueue
          .filter((t) => Boolean(t?.id && String(t.id).trim() && t.title && String(t.title).trim() && t.source !== 'local'))
          .slice(0, 25)
          .map(sanitizeQueueTrackForCloudPlayback)
      : [];

    const safeCurrentTime = clampNum(state.currentTime, 0, 604800, 0);
    const safeDurationSec = clampNum(state.durationSec, 0, 604800, 0, true);
    await setDoc(
      doc(getFirebaseDb(), 'users', uid),
      {
        uid,
        playbackState: {
          track: safeTrack,
          currentTime: Math.round(safeCurrentTime * 10) / 10,
          durationSec: safeDurationSec,
          queue: safeQueue,
          userQueue: safeUserQueue,
          ...(safeQueueSource ? { queueSource: safeQueueSource } : {}),
          shuffle: Boolean(state.shuffle),
          repeat: state.repeat === 'off' || state.repeat === 'one' ? state.repeat : 'all',
          volume: Number.isFinite(state.volume) ? Math.max(0, Math.min(1, Number(state.volume.toFixed(3)))) : 1,
          isPlaying: Boolean(state.isPlaying),
          savedAt: toSafeIso(state.savedAt),
          deviceId: String(state.deviceId || 'unknown').slice(0, 64),
        },
        updatedAt: new Date().toISOString(),
      },
      { mergeFields: ['uid', 'playbackState', 'updatedAt'] },
    );
    clearPlaybackWriteBackoff(uid);
  } catch (err) {
    const code = extractFirestoreErrorCode(err);
    const message = err instanceof Error ? err.message : String(err);
    if (
      code === 'permission-denied' ||
      (!code && /missing or insufficient permissions/i.test(message))
    ) {
      playbackWriteBackoffUntilByUid.set(uid, Date.now() + PLAYBACK_PERMISSION_DENIED_COOLDOWN_MS);
      const optCandidates = ['youtubeVideoId', 'streamUrl', 'directFullAudioUrl', 'externalUrl', 'genre'];
      const trackSnapshot = safeTrack;
      const optKeys = trackSnapshot ? optCandidates.filter((k) => k in trackSnapshot) : [];
      logBetaEvent(
        'AUTH_SYNC',
        'playback_state_permission_denied_shape',
        {
          queueLen: safeQueue.length,
          userQueueLen: safeUserQueue.length,
          hasQueueSource: Boolean(safeQueueSource),
          trackKeyCount: trackSnapshot ? Object.keys(trackSnapshot).length : 0,
          optKeys,
          cooldownMs: PLAYBACK_PERMISSION_DENIED_COOLDOWN_MS,
        },
        'warn',
      );
    }
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

export async function saveHistoryClearedAtToCloud(uid: string, isoTimestamp: string): Promise<void> {
  if (typeof window === 'undefined' || !hasFirebaseConfig() || !uid) return;
  try {
    await setDoc(
      doc(getFirebaseDb(), 'users', uid),
      {
        uid,
        historyClearedAt: isoTimestamp,
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

export function subscribeUserProfile(
  uid: string,
  onProfile: (profile: CloudUserProfile | null) => void,
): Unsubscribe {
  if (typeof window === 'undefined' || !hasFirebaseConfig() || !uid) return () => {};
  return onSnapshot(
    doc(getFirebaseDb(), 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onProfile(null);
        return;
      }
      const data = snap.data();
      const rawPs = data.playbackState as Record<string, unknown> | undefined;
      let playbackState: CloudPlaybackState | undefined;
      if (rawPs && typeof rawPs === 'object' && rawPs.track && typeof rawPs.track === 'object') {
        const rawTrack = rawPs.track as Record<string, unknown>;
        const fallbackAddedAt = toSafeIso(rawPs.savedAt);
        const fallbackYear = new Date().getFullYear();
        const hydrateTrack = (item: Record<string, unknown>): Track => {
          const rawCodec = String(item.codec || '');
          const rawSource = String(item.source || '');
          const safeExternal =
            item.externalUrl !== undefined ? sanitizeFirestoreUrl(String(item.externalUrl), 600) : '';
          const safeStream =
            item.streamUrl !== undefined ? sanitizeFirestoreUrl(String(item.streamUrl), 900) : '';
          const safeDirect =
            item.directFullAudioUrl !== undefined ? sanitizeFirestoreUrl(String(item.directFullAudioUrl), 900) : '';
          return {
            ...(item as unknown as Track),
            id: String(item.id),
            title: String(item.title),
            artist: String(item.artist || 'Unknown'),
            album: typeof item.album === 'string' && item.album ? item.album : 'Single',
            year: Number.isFinite(Number(item.year)) ? Math.round(Number(item.year)) : fallbackYear,
            durationSec:
              Number.isFinite(Number(item.durationSec)) && Number(item.durationSec) > 0
                ? Math.round(Number(item.durationSec))
                : 180,
            codec: (VALID_CLOUD_CODECS.has(rawCodec) ? rawCodec : 'AAC') as Track['codec'],
            bitDepth: Number.isFinite(Number(item.bitDepth)) ? Math.round(Number(item.bitDepth)) : 16,
            sampleRateKhz: Number.isFinite(Number(item.sampleRateKhz)) ? Number(item.sampleRateKhz) : 44.1,
            bitrateKbps: Number.isFinite(Number(item.bitrateKbps)) ? Math.round(Number(item.bitrateKbps)) : 320,
            fileSizeBytes: Number.isFinite(Number(item.fileSizeBytes)) ? Math.round(Number(item.fileSizeBytes)) : 0,
            coverUrl:
              typeof item.coverUrl === 'string' && item.coverUrl
                ? sanitizeFirestoreUrl(String(item.coverUrl), 600) || '/pwa-512x512.png'
                : '/pwa-512x512.png',
            ...(item.externalUrl !== undefined ? { externalUrl: safeExternal || undefined } : {}),
            ...(item.streamUrl !== undefined ? { streamUrl: safeStream || undefined } : {}),
            ...(item.directFullAudioUrl !== undefined ? { directFullAudioUrl: safeDirect || undefined } : {}),
            source: (VALID_CLOUD_SOURCES.has(rawSource) ? rawSource : 'external') as Track['source'],
            synthPreset: (
              typeof item.synthPreset === 'string' && item.synthPreset ? item.synthPreset : 'solstice'
            ) as Track['synthPreset'],
            liked: Boolean(item.liked),
            offlineCached: false,
            addedAt: typeof item.addedAt === 'string' && item.addedAt ? item.addedAt : fallbackAddedAt,
          };
        };
        const parseTrackList = (raw: unknown): Track[] | undefined => {
          if (!Array.isArray(raw)) return undefined;
          const items = raw
            .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object' && (item as Record<string, unknown>).id && (item as Record<string, unknown>).title))
            .map(hydrateTrack);
          return items.length > 0 ? items : [];
        };

        if (rawTrack.id && rawTrack.title) {
          playbackState = {
            track: hydrateTrack(rawTrack),
            currentTime: Number.isFinite(Number(rawPs.currentTime)) ? Math.max(0, Number(rawPs.currentTime)) : 0,
            durationSec: Number.isFinite(Number(rawPs.durationSec)) ? Math.max(0, Number(rawPs.durationSec)) : 0,
            queue: parseTrackList(rawPs.queue),
            userQueue: parseTrackList(rawPs.userQueue),
            queueSource:
              rawPs.queueSource && typeof rawPs.queueSource === 'object'
                ? (rawPs.queueSource as CloudPlaybackState['queueSource'])
                : undefined,
            shuffle: Boolean(rawPs.shuffle),
            repeat: rawPs.repeat === 'off' || rawPs.repeat === 'one' ? rawPs.repeat : 'all',
            volume: Number.isFinite(Number(rawPs.volume)) ? Math.max(0, Math.min(1, Number(rawPs.volume))) : 1,
            isPlaying: Boolean(rawPs.isPlaying),
            savedAt: String(rawPs.savedAt || ''),
            deviceId: String(rawPs.deviceId || ''),
          };
        }
      }
      onProfile({
        uid: String(data.uid || uid),
        displayName: data.displayName ? String(data.displayName) : undefined,
        theme: data.theme === 'light' || data.theme === 'dark' ? data.theme : undefined,
        qualityMode:
          data.qualityMode === 'original' ||
          data.qualityMode === 'lossless_16' ||
          data.qualityMode === 'high_320' ||
          data.qualityMode === 'data_saver'
            ? data.qualityMode
            : undefined,
        historyClearedAt: data.historyClearedAt ? String(data.historyClearedAt) : undefined,
        playbackState,
      });
      if (playbackState) {
        logBetaEvent(
          'AUTH_SYNC',
          'cloud_profile_playback_snapshot',
          {
            trackId: playbackState.track.id,
            deviceId: playbackState.deviceId,
            savedAt: playbackState.savedAt,
            isPlaying: playbackState.isPlaying,
            posSec: Math.round(playbackState.currentTime),
            fromCache: snap.metadata.fromCache,
            hasPendingWrites: snap.metadata.hasPendingWrites,
          },
          'info',
        );
      }
    },
    (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`),
  );
}

export async function saveTrackToCloud(uid: string, track: Track): Promise<void> {
  const safeId = String(track.id || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  if (!safeId) return;
  try {
    const safeCover = sanitizeFirestoreUrl(track.coverUrl, 600) || '/pwa-512x512.png';
    const safeCodec = VALID_CLOUD_CODECS.has(String(track.codec || '')) ? track.codec : 'AAC';
    const safeSource = VALID_CLOUD_SOURCES.has(String(track.source || '')) ? track.source : 'external';
    const payload: Record<string, unknown> = {
      id: safeId,
      ownerUid: uid,
      title: String(track.title || 'Untitled').slice(0, 180),
      artist: String(track.artist || 'Unknown').slice(0, 140),
      album: String(track.album || 'Single').slice(0, 160),
      year: clampNum(track.year, 0, 2200, new Date().getFullYear(), true),
      durationSec: clampNum(track.durationSec, 1, 86400, 180, true),
      codec: safeCodec,
      bitDepth: clampNum(track.bitDepth, 0, 128, 16, true),
      sampleRateKhz: clampNum(track.sampleRateKhz, 0, 100000, 44.1),
      bitrateKbps: clampNum(track.bitrateKbps, 0, 100000, 1411, true),
      fileSizeBytes: clampNum(track.fileSizeBytes, 0, 100_000_000_000, 0, true),
      coverUrl: safeCover,
      source: safeSource,
      synthPreset: String(track.synthPreset || 'solstice').slice(0, 40),
      liked: Boolean(track.liked),
      // offlineCached is strictly device-local (IndexedDB); never propagate true across devices.
      offlineCached: false,
      addedAt: toSafeIso(track.addedAt),
    };
    const safeStream = sanitizeFirestoreUrl(track.streamUrl, 900);
    if (safeStream && !isKnownPreviewClipUrl(safeStream)) payload.streamUrl = safeStream;
    if (track.youtubeVideoId) payload.youtubeVideoId = track.youtubeVideoId.slice(0, 40);
    const safeVideoStream = sanitizeFirestoreUrl(track.videoStreamUrl, 900);
    if (safeVideoStream) payload.videoStreamUrl = safeVideoStream;
    const safeVideoThumb = sanitizeFirestoreUrl(track.videoThumbnailUrl, 600);
    if (safeVideoThumb) payload.videoThumbnailUrl = safeVideoThumb;
    if (track.genre) payload.genre = track.genre.slice(0, 80);
    if (typeof track.bpm === 'number' && Number.isFinite(track.bpm)) payload.bpm = clampNum(track.bpm, 0, 500, 0);
    if (typeof track.explicit === 'boolean') payload.explicit = track.explicit;
    const safeExternal = sanitizeFirestoreUrl(track.externalUrl, 600);
    if (safeExternal) payload.externalUrl = safeExternal;
    if (track.lrcText) payload.lrcText = track.lrcText.slice(0, 12000);
    await setDoc(doc(getFirebaseDb(), 'users', uid, 'tracks', safeId), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/tracks/${safeId}`);
  }
}

export async function deleteTrackFromCloud(uid: string, trackId: string): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    await deleteDoc(doc(getFirebaseDb(), 'users', uid, 'tracks', trackId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/tracks/${trackId}`);
  }
}

export async function savePlaylistToCloud(uid: string, playlist: Playlist): Promise<void> {
  if (typeof window === 'undefined') return;
  const safePlaylistId = String(playlist.id || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  if (!safePlaylistId) return;
  try {
    const payload: Record<string, unknown> = {
      id: safePlaylistId,
      ownerUid: uid,
      name: String(playlist.name || 'Playlist').slice(0, 80),
      description: (playlist.description || '').slice(0, 240),
      trackIds: playlist.trackIds.slice(0, 2000),
      createdAt: toSafeIso(playlist.createdAt),
      updatedAt: toSafeIso(playlist.updatedAt),
    };
    const safeCover = sanitizeFirestoreUrl(playlist.coverUrl, 600);
    if (safeCover) payload.coverUrl = safeCover;
    if (playlist.sourceProvider && VALID_PLAYLIST_PROVIDERS.has(playlist.sourceProvider)) {
      payload.sourceProvider = playlist.sourceProvider;
    }
    const safeExternal = sanitizeFirestoreUrl(playlist.externalUrl, 600);
    if (safeExternal) payload.externalUrl = safeExternal;
    if (typeof playlist.autoSync === 'boolean') payload.autoSync = playlist.autoSync;
    if (playlist.lastSyncedAt) payload.lastSyncedAt = playlist.lastSyncedAt;
    if (playlist.aiPrompt) payload.aiPrompt = playlist.aiPrompt.slice(0, 240);
    if (typeof playlist.isDefaultSet === 'boolean') payload.isDefaultSet = playlist.isDefaultSet;
    if (typeof playlist.cacheEnabled === 'boolean') payload.cacheEnabled = playlist.cacheEnabled;
    await setDoc(doc(getFirebaseDb(), 'users', uid, 'playlists', safePlaylistId), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/playlists/${safePlaylistId}`);
  }
}

export function subscribeUserTracks(uid: string, onTracks: (tracks: Track[]) => void): Unsubscribe {
  if (typeof window === 'undefined' || !hasFirebaseConfig() || !uid) return () => {};
  return onSnapshot(
    collection(getFirebaseDb(), 'users', uid, 'tracks'),
    (snap) => {
      logBetaEvent(
        'AUTH_SYNC',
        'cloud_tracks_snapshot',
        {
          count: snap.docs.length,
          fromCache: snap.metadata.fromCache,
          hasPendingWrites: snap.metadata.hasPendingWrites,
        },
        'info',
      );
      onTracks(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            title: String(data.title || 'Untitled'),
            artist: String(data.artist || 'Unknown'),
            album: String(data.album || 'Single'),
            year: Number(data.year || 2025),
            durationSec: Number(data.durationSec || 210),
            codec: data.codec || 'FLAC',
            bitDepth: Number(data.bitDepth || 24),
            sampleRateKhz: Number(data.sampleRateKhz || 96),
            bitrateKbps: Number(data.bitrateKbps || 2400),
            fileSizeBytes: Number(data.fileSizeBytes || 0),
            coverUrl: String(data.coverUrl || '/covers/solstice-drift.jpg'),
            source: data.source || 'vault',
            streamUrl:
              data.streamUrl && !isKnownPreviewClipUrl(String(data.streamUrl))
                ? String(data.streamUrl)
                : undefined,
            youtubeVideoId: data.youtubeVideoId ? String(data.youtubeVideoId) : undefined,
            videoStreamUrl: data.videoStreamUrl ? String(data.videoStreamUrl) : undefined,
            videoThumbnailUrl: data.videoThumbnailUrl ? String(data.videoThumbnailUrl) : undefined,
            genre: data.genre ? String(data.genre) : undefined,
            bpm: typeof data.bpm === 'number' ? data.bpm : undefined,
            explicit: typeof data.explicit === 'boolean' ? data.explicit : undefined,
            externalUrl: data.externalUrl ? String(data.externalUrl) : undefined,
            synthPreset: data.synthPreset || 'solstice',
            liked: Boolean(data.liked),
            // Always hydrate offlineCached as false from cloud; local IndexedDB is the sole source of truth.
            offlineCached: false,
            addedAt: String(data.addedAt || new Date().toISOString()),
            lrcText: data.lrcText ? String(data.lrcText) : undefined,
          };
        }),
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/tracks`),
  );
}

export function subscribeUserPlaylists(uid: string, onPlaylists: (playlists: Playlist[]) => void): Unsubscribe {
  if (typeof window === 'undefined' || !hasFirebaseConfig() || !uid) return () => {};
  return onSnapshot(
    collection(getFirebaseDb(), 'users', uid, 'playlists'),
    (snap) => {
      logBetaEvent(
        'AUTH_SYNC',
        'cloud_playlists_snapshot',
        {
          count: snap.docs.length,
          fromCache: snap.metadata.fromCache,
          hasPendingWrites: snap.metadata.hasPendingWrites,
        },
        'info',
      );
      onPlaylists(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            name: String(data.name || 'Untitled'),
            description: data.description ? String(data.description) : undefined,
            coverUrl: data.coverUrl ? String(data.coverUrl) : undefined,
            trackIds: Array.isArray(data.trackIds) ? data.trackIds.map(String) : [],
            createdAt: String(data.createdAt || new Date().toISOString()),
            updatedAt: String(data.updatedAt || new Date().toISOString()),
            sourceProvider: data.sourceProvider || undefined,
            externalUrl: data.externalUrl ? String(data.externalUrl) : undefined,
            autoSync: typeof data.autoSync === 'boolean' ? data.autoSync : undefined,
            lastSyncedAt: data.lastSyncedAt ? String(data.lastSyncedAt) : undefined,
            aiPrompt: data.aiPrompt ? String(data.aiPrompt) : undefined,
            isDefaultSet: typeof data.isDefaultSet === 'boolean' ? data.isDefaultSet : undefined,
            cacheEnabled: typeof data.cacheEnabled === 'boolean' ? data.cacheEnabled : undefined,
          };
        }),
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/playlists`),
  );
}

export async function saveListeningEventToCloud(uid: string, event: ListeningEvent): Promise<void> {
  const safeId = String(event.id || `ev_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || `ev_${Date.now()}`;
  const rawDuration = Number(event.durationListenedSec);
  const safeDuration = Number.isFinite(rawDuration) ? Math.max(0, Math.min(43200, Math.round(rawDuration))) : 0;
  try {
    const payload: Record<string, unknown> = {
      id: safeId,
      ownerUid: uid,
      trackId: String(event.trackId || '').slice(0, 128),
      title: String(event.title || 'Untitled').slice(0, 180),
      artist: String(event.artist || 'Unknown').slice(0, 140),
      genre: String(event.genre || 'Music').slice(0, 80),
      codec: event.codec || 'AAC',
      qualityMode: event.qualityMode || 'original',
      durationListenedSec: safeDuration,
      playedAt: toSafeIso(event.playedAt),
    };
    if (event.album) payload.album = String(event.album).slice(0, 160);
    const safeCover = sanitizeFirestoreUrl(event.coverUrl, 600);
    if (safeCover) payload.coverUrl = safeCover;
    await setDoc(doc(getFirebaseDb(), 'users', uid, 'listeningEvents', safeId), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/listeningEvents/${safeId}`);
  }
}

export async function deleteListeningEventFromCloud(uid: string, eventId: string): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    await deleteDoc(doc(getFirebaseDb(), 'users', uid, 'listeningEvents', eventId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/listeningEvents/${eventId}`);
  }
}

/**
 * Deletes every listeningEvents document for a user in paginated Firestore batches
 * (not just the last 250 in-memory events) so Analytics Reset is 100% complete.
 */
export async function clearAllListeningEventsFromCloud(uid: string): Promise<number> {
  if (typeof window === 'undefined' || !uid) return 0;
  let totalDeleted = 0;
  const dbInstance = getFirebaseDb();
  const colRef = collection(dbInstance, 'users', uid, 'listeningEvents');
  try {
    for (let pass = 0; pass < 30; pass++) {
      const snap = await getDocs(query(colRef, limit(400)));
      if (snap.empty) break;
      const batch = writeBatch(dbInstance);
      for (const docSnap of snap.docs) {
        batch.delete(docSnap.ref);
      }
      await batch.commit();
      totalDeleted += snap.size;
      if (snap.size < 400) break;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/listeningEvents`);
    throw err;
  }
  return totalDeleted;
}

export function subscribeUserListeningEvents(
  uid: string,
  onEvents: (events: ListeningEvent[]) => void,
): Unsubscribe {
  if (typeof window === 'undefined' || !hasFirebaseConfig() || !uid) return () => {};
  const colRef = collection(getFirebaseDb(), 'users', uid, 'listeningEvents');
  let activeUnsub: Unsubscribe | null = null;
  let fallbackActive = false;

  const mapDocs = (docs: Array<{ id: string; data: () => Record<string, unknown> }>): ListeningEvent[] =>
    docs
      .map((d) => {
        const data = d.data();
        const dur = Number(data.durationListenedSec);
        return {
          id: String(data.id || d.id),
          trackId: String(data.trackId || ''),
          title: String(data.title || 'Untitled'),
          artist: String(data.artist || 'Unknown'),
          album: data.album ? String(data.album) : undefined,
          coverUrl: data.coverUrl ? String(data.coverUrl) : undefined,
          genre: String(data.genre || 'Music'),
          codec: (data.codec as ListeningEvent['codec']) || 'FLAC',
          qualityMode: (data.qualityMode as ListeningEvent['qualityMode']) || 'original',
          durationListenedSec: Number.isFinite(dur) ? Math.max(0, dur) : 0,
          playedAt: String(data.playedAt || new Date().toISOString()),
        };
      })
      .sort((a, b) => (Date.parse(b.playedAt) || 0) - (Date.parse(a.playedAt) || 0))
      .slice(0, 250);

  const orderedQuery = query(colRef, orderBy('playedAt', 'desc'), limit(400));
  const initialUnsub = onSnapshot(
    orderedQuery,
    (snap) => {
      onEvents(mapDocs(snap.docs));
    },
    (err) => {
      if (!fallbackActive) {
        fallbackActive = true;
        activeUnsub?.();
        // Fallback unordered listener ensures cross-device history keeps syncing even if ordered index/field fails
        activeUnsub = onSnapshot(
          query(colRef, limit(400)),
          (snap) => onEvents(mapDocs(snap.docs)),
          (fallbackErr) => handleFirestoreError(fallbackErr, OperationType.LIST, `users/${uid}/listeningEvents`),
        );
      } else {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/listeningEvents`);
      }
    },
  );
  activeUnsub = initialUnsub;

  return () => {
    if (activeUnsub) activeUnsub();
  };
}

export async function submitFeedbackToCloud(entry: {
  id: string;
  rating: number;
  category: string;
  message: string;
  senderAlias: string;
  createdAt: string;
}): Promise<void> {
  if (typeof window === 'undefined' || !hasFirebaseConfig()) return;
  const currentUid = getFirebaseAuth().currentUser?.uid;
  if (!currentUid) return;
  const safeId = entry.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128) || `fb-${Date.now()}`;
  const payload: Record<string, unknown> = {
    id: safeId,
    ownerUid: currentUid,
    rating: Math.max(1, Math.min(5, Math.round(entry.rating))),
    category: entry.category,
    message: entry.message.trim().slice(0, 1500),
    senderAlias: entry.senderAlias.trim().slice(0, 64) || 'Anonymous Listener',
    createdAt: entry.createdAt,
  };
  try {
    await setDoc(doc(getFirebaseDb(), 'feedback', safeId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `feedback/${safeId}`);
  }
}

export interface VerifiedRoleResponse {
  authenticated: boolean;
  uid?: string;
  email?: string;
  displayName?: string;
  avatarUrl?: string | null;
  role: UserRole;
  isAdmin: boolean;
  isVip: boolean;
  isChosen?: boolean;
}

export async function fetchVerifiedUserRole(user: User | null): Promise<VerifiedRoleResponse> {
  if (!user) {
    return { authenticated: false, role: 'user', isAdmin: false, isVip: false, isChosen: false };
  }
  try {
    const idToken = await user.getIdToken();
    const res = await fetch(resolveApiUrl('/api/auth/role'), {
      method: 'GET',
      headers: { Authorization: `Bearer ${idToken}` },
      cache: 'no-store',
    });
    if (!res.ok) {
      return { authenticated: false, role: 'user', isAdmin: false, isVip: false, isChosen: false };
    }
    const parsed = (await res.json()) as VerifiedRoleResponse;
    return {
      ...parsed,
      isChosen: parsed.isChosen ?? parsed.isVip,
    };
  } catch {
    return { authenticated: false, role: 'user', isAdmin: false, isVip: false, isChosen: false };
  }
}

/**
 * Live role subscription combining creator verification + real-time Firestore listeners
 * on `roles/{uid}` and `vipInvites/{emailKey}` so Admin grant/revoke syncs immediately.
 */
export function subscribeMyEffectiveRole(
  user: User,
  onRole: (info: VerifiedRoleResponse) => void,
): Unsubscribe {
  let active = true;
  let uidRole: UserRole | null = null;
  let inviteRole: UserRole | null = null;
  let inviteSnapResolved = false;

  const emit = () => {
    if (!active) return;
    const role = resolveEffectiveRole({
      email: user.email,
      emailVerified: user.emailVerified,
      uidRole,
      inviteRole,
    });
    const isChosen = canAccessChosenSpace(role);
    onRole({
      authenticated: true,
      uid: user.uid,
      email: user.email || undefined,
      displayName: user.displayName || undefined,
      avatarUrl: user.photoURL || null,
      role,
      isAdmin: canAccessAdmin(role),
      isVip: isChosen,
      isChosen,
    });
  };

  // Emit immediate baseline + hydrate from server API for authoritative token check
  emit();
  if (user.emailVerified) {
    void fetchVerifiedUserRole(user).then((serverInfo) => {
      if (!active || !serverInfo.authenticated || inviteSnapResolved) return;
      if (serverInfo.role === 'vip' && !uidRole && !inviteRole) {
        inviteRole = 'vip';
        emit();
      } else if (serverInfo.role === 'user' && inviteRole === 'vip') {
        inviteRole = null;
        emit();
      }
    });
  }

  const unsubs: Unsubscribe[] = [];
  if (typeof window === 'undefined' || !hasFirebaseConfig() || !user.emailVerified) {
    return () => {
      active = false;
    };
  }
  const dbInstance = getFirebaseDb();

  unsubs.push(
    onSnapshot(
      doc(dbInstance, 'roles', user.uid),
      (snap) => {
        const rawRole = snap.exists() ? String(snap.data()?.role || '') : '';
        uidRole = rawRole === 'vip' || rawRole === 'admin' || rawRole === 'user' ? (rawRole as UserRole) : null;
        emit();
      },
      () => {
        uidRole = null;
        emit();
      },
    ),
  );

  const emailKey = user.emailVerified && user.email ? emailToDocKey(user.email) : '';
  if (emailKey) {
    unsubs.push(
      onSnapshot(
        doc(dbInstance, 'vipInvites', emailKey),
        (snap) => {
          inviteSnapResolved = true;
          const rawRole = snap.exists() ? String(snap.data()?.role || '') : '';
          inviteRole = rawRole === 'vip' ? 'vip' : null;
          emit();
        },
        () => {
          inviteSnapResolved = true;
          inviteRole = null;
          emit();
        },
      ),
    );
  }

  return () => {
    active = false;
    for (const u of unsubs) {
      try {
        u();
      } catch {
        /* ignore */
      }
    }
  };
}

export { getOrCreateClientSessionId, getOrCreateVisitorId } from './client-ids';

export async function reportPresenceHeartbeat(params: {
  sessionId: string;
  displayName: string;
  status: 'listening' | 'browsing';
  track?: Track | null;
}): Promise<void> {
  const safeSessionId = params.sessionId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (!safeSessionId) return;
  const now = new Date();
  const iso = now.toISOString();
  const payload: Record<string, unknown> = {
    sessionId: safeSessionId,
    displayName: params.displayName.trim().slice(0, 64) || 'Listener',
    status: params.status,
    dayKey: formatUtcDayKey(now),
    hourUtc: now.getUTCHours(),
    lastSeenAt: iso,
    updatedAt: iso,
  };
  if (typeof window === 'undefined' || !hasFirebaseConfig()) return;
  const currentUid = getFirebaseAuth().currentUser?.uid;
  if (currentUid) {
    payload.uid = currentUid;
  }
  if (params.status === 'listening' && params.track) {
    payload.trackTitle = params.track.title.slice(0, 180);
    payload.trackArtist = params.track.artist.slice(0, 140);
    if (params.track.album) payload.trackAlbum = params.track.album.slice(0, 160);
    const safeCover = sanitizeFirestoreUrl(params.track.coverUrl, 600);
    if (safeCover) payload.trackCoverUrl = safeCover;
    if (params.track.genre) payload.genre = params.track.genre.slice(0, 80);
  }
  try {
    await setDoc(doc(getFirebaseDb(), 'presence', safeSessionId), payload);
  } catch {
    // Non-blocking background telemetry; never disrupt playback
  }
}

export async function recordPlatformActivity(params: {
  type: 'visit' | 'play';
  sessionId: string;
  displayName: string;
  track?: Track | null;
}): Promise<void> {
  if (typeof window === 'undefined' || !hasFirebaseConfig()) return;
  const now = new Date();
  const iso = now.toISOString();
  const logId = buildInvertedEventId(`act_${params.type}`, now.getTime());
  const payload: Record<string, unknown> = {
    id: logId,
    type: params.type,
    sessionId: params.sessionId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || 'ks_anon',
    displayName: params.displayName.trim().slice(0, 64) || 'Listener',
    dayKey: formatUtcDayKey(now),
    hourUtc: now.getUTCHours(),
    createdAt: iso,
  };
  const currentUid = getFirebaseAuth().currentUser?.uid;
  if (currentUid) {
    payload.uid = currentUid;
  }
  if (params.type === 'play' && params.track) {
    payload.trackTitle = params.track.title.slice(0, 180);
    payload.trackArtist = params.track.artist.slice(0, 140);
    if (params.track.genre) payload.genre = params.track.genre.slice(0, 80);
  }
  try {
    await setDoc(doc(getFirebaseDb(), 'activityLogs', logId), payload);
  } catch {
    // Non-blocking analytics write
  }
}

export function subscribeChosenCircle(
  onMembers: (members: ChosenMemberRecord[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  if (typeof window === 'undefined' || !hasFirebaseConfig()) return () => {};
  try {
    const q = query(collection(getFirebaseDb(), 'chosenCircle'), limit(120));
    return onSnapshot(
      q,
    (snap) => {
      const members = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            uid: String(data.uid || d.id),
            displayName: String(data.displayName || 'Chosen One'),
            avatarUrl: data.avatarUrl ? String(data.avatarUrl) : undefined,
            badge: String(data.badge || 'Chosen One'),
            statusText: String(data.statusText || ''),
            currentSection: data.currentSection ? String(data.currentSection) : undefined,
            currentlyPlayingTitle: data.currentlyPlayingTitle ? String(data.currentlyPlayingTitle) : undefined,
            currentlyPlayingArtist: data.currentlyPlayingArtist ? String(data.currentlyPlayingArtist) : undefined,
            currentlyPlayingCover: data.currentlyPlayingCover ? String(data.currentlyPlayingCover) : undefined,
            currentlyPlayingGenre: data.currentlyPlayingGenre ? String(data.currentlyPlayingGenre) : undefined,
            topTrackTitle: data.topTrackTitle ? String(data.topTrackTitle) : undefined,
            topTrackArtist: data.topTrackArtist ? String(data.topTrackArtist) : undefined,
            topGenre: data.topGenre ? String(data.topGenre) : undefined,
            totalMinutes: Number(data.totalMinutes || 0),
            totalPlays: typeof data.totalPlays === 'number' ? Number(data.totalPlays) : undefined,
            isOnline: Boolean(data.isOnline),
            updatedAt: String(data.updatedAt || new Date().toISOString()),
          };
        })
        .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
      onMembers(members);
    },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'chosenCircle');
        onError?.(err);
      },
    );
  } catch (err) {
    onError?.(err);
    return () => {};
  }
}

export async function upsertChosenMemberProfile(member: {
  uid: string;
  displayName: string;
  avatarUrl?: string;
  badge: string;
  statusText?: string;
  currentSection?: string;
  currentlyPlayingTitle?: string;
  currentlyPlayingArtist?: string;
  currentlyPlayingCover?: string;
  currentlyPlayingGenre?: string;
  topTrackTitle?: string;
  topTrackArtist?: string;
  topGenre?: string;
  totalMinutes?: number;
  totalPlays?: number;
  isOnline: boolean;
}): Promise<void> {
  const payload: Record<string, unknown> = {
    uid: member.uid,
    displayName: member.displayName.trim().slice(0, 64) || 'Chosen One',
    badge: member.badge.trim().slice(0, 40) || 'Chosen One',
    statusText: (member.statusText ?? '').trim().slice(0, 140),
    totalMinutes: Math.max(0, Math.min(5_000_000, Math.round(member.totalMinutes ?? 0))),
    isOnline: Boolean(member.isOnline),
    currentlyPlayingTitle: (member.currentlyPlayingTitle ?? '').trim().slice(0, 180),
    currentlyPlayingArtist: (member.currentlyPlayingArtist ?? '').trim().slice(0, 140),
    currentlyPlayingCover: sanitizeFirestoreUrl(member.currentlyPlayingCover, 600),
    currentlyPlayingGenre: (member.currentlyPlayingGenre ?? '').trim().slice(0, 80),
    updatedAt: new Date().toISOString(),
  };
  const safeAvatar = sanitizeFirestoreUrl(member.avatarUrl, 600);
  if (safeAvatar) payload.avatarUrl = safeAvatar;
  if (member.currentSection) payload.currentSection = member.currentSection.trim().slice(0, 60);
  if (member.topTrackTitle) payload.topTrackTitle = member.topTrackTitle.slice(0, 180);
  if (member.topTrackArtist) payload.topTrackArtist = member.topTrackArtist.slice(0, 140);
  if (member.topGenre) payload.topGenre = member.topGenre.slice(0, 80);
  if (typeof member.totalPlays === 'number') {
    payload.totalPlays = Math.max(0, Math.min(5_000_000, Math.round(member.totalPlays)));
  }

  if (typeof window === 'undefined') return;
  try {
    await setDoc(doc(getFirebaseDb(), 'chosenCircle', member.uid), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `chosenCircle/${member.uid}`);
  }
}

export async function markChosenMemberOffline(uid: string): Promise<void> {
  if (typeof window === 'undefined' || !uid) return;
  try {
    await updateDoc(doc(getFirebaseDb(), 'chosenCircle', uid), {
      isOnline: false,
      currentlyPlayingTitle: '',
      currentlyPlayingArtist: '',
      currentlyPlayingCover: '',
      currentlyPlayingGenre: '',
      updatedAt: new Date().toISOString(),
    });
  } catch {
    // Doc may not exist yet or access was revoked — safe to ignore on exit
  }
}

export async function deleteChosenMemberProfile(uid: string): Promise<void> {
  if (typeof window === 'undefined' || !uid) return;
  try {
    await deleteDoc(doc(getFirebaseDb(), 'chosenCircle', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `chosenCircle/${uid}`);
  }
}

export async function reportOnlineDirectoryHeartbeat(params: {
  sessionId: string;
  displayName: string;
  roleBadge: 'Creator' | 'Chosen One' | 'Member' | 'Guest';
  status: 'listening' | 'browsing';
  currentSection?: string;
  track?: Track | null;
}): Promise<void> {
  if (typeof window === 'undefined' || !hasFirebaseConfig()) return;
  const currentUid = getFirebaseAuth().currentUser?.uid;
  if (!currentUid) return;
  const safeSessionId = params.sessionId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (!safeSessionId) return;
  const iso = new Date().toISOString();
  const payload: Record<string, unknown> = {
    sessionId: safeSessionId,
    uid: currentUid,
    displayName: params.displayName.trim().slice(0, 64) || 'Member',
    roleBadge: params.roleBadge === 'Guest' ? 'Member' : params.roleBadge,
    status: params.status,
    lastSeenAt: iso,
    updatedAt: iso,
  };
  if (params.currentSection) {
    payload.currentSection = params.currentSection.trim().slice(0, 60);
  }
  if (params.status === 'listening' && params.track) {
    payload.trackTitle = params.track.title.slice(0, 180);
    payload.trackArtist = params.track.artist.slice(0, 140);
    const safeCover = sanitizeFirestoreUrl(params.track.coverUrl, 600);
    if (safeCover) payload.trackCoverUrl = safeCover;
  }
  try {
    await setDoc(doc(getFirebaseDb(), 'onlineDirectory', safeSessionId), payload);
  } catch {
    // Non-blocking directory heartbeat
  }
}

export function subscribeOnlineDirectory(
  onMembers: (members: OnlineDirectoryRecord[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  if (typeof window === 'undefined' || !hasFirebaseConfig()) return () => {};
  try {
    const q = query(collection(getFirebaseDb(), 'onlineDirectory'), limit(300));
    return onSnapshot(
      q,
    (snap) => {
      const members = snap.docs
        .map((d): OnlineDirectoryRecord => {
          const x = d.data();
          const roleBadge: OnlineDirectoryRecord['roleBadge'] =
            x.roleBadge === 'Creator' || x.roleBadge === 'Chosen One' || x.roleBadge === 'Guest'
              ? x.roleBadge
              : x.uid
                ? 'Member'
                : 'Guest';
          return {
            sessionId: String(x.sessionId || d.id),
            uid: x.uid ? String(x.uid) : undefined,
            displayName: String(x.displayName || (x.uid ? 'Member' : 'Guest Listener')),
            roleBadge,
            status: x.status === 'listening' ? 'listening' : 'browsing',
            currentSection: x.currentSection ? String(x.currentSection) : undefined,
            trackTitle: x.trackTitle ? String(x.trackTitle) : undefined,
            trackArtist: x.trackArtist ? String(x.trackArtist) : undefined,
            trackCoverUrl: x.trackCoverUrl ? String(x.trackCoverUrl) : undefined,
            lastSeenAt: String(x.lastSeenAt || x.updatedAt || new Date().toISOString()),
            updatedAt: String(x.updatedAt || x.lastSeenAt || new Date().toISOString()),
          };
        })
        .sort((a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt));
      onMembers(members);
    },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'onlineDirectory');
        onError?.(err);
      },
    );
  } catch (err) {
    onError?.(err);
    return () => {};
  }
}

export async function recordVercelAnalyticsEvent(
  event: Omit<VercelAnalyticsEventRecord, 'id' | 'createdAt'> & { id?: string; createdAt?: string },
): Promise<void> {
  const nowMs = Date.now();
  const safeId =
    (event.id || buildInvertedEventId('va', nowMs))
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 120);
  const createdAt = event.createdAt || new Date(nowMs).toISOString();
  const payload: Record<string, unknown> = {
    id: safeId,
    kind: event.kind,
    name: event.name.trim().slice(0, 80) || 'pageview',
    route: event.route.trim().slice(0, 200) || '/',
    referrer: event.referrer.trim().slice(0, 100) || 'Direct',
    device: event.device,
    os: event.os.trim().slice(0, 40) || 'Other OS',
    browser: event.browser.trim().slice(0, 40) || 'Other',
    region: event.region.trim().slice(0, 80) || 'Global',
    viewportWidth: Math.max(100, Math.min(12000, Math.round(event.viewportWidth || 1280))),
    sessionId: event.sessionId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || 'ks_anon',
    visitorId: event.visitorId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || 'kv_anon',
    createdAt,
  };
  if (event.utmSource) payload.utmSource = event.utmSource.slice(0, 80);
  if (event.utmMedium) payload.utmMedium = event.utmMedium.slice(0, 80);
  if (event.utmCampaign) payload.utmCampaign = event.utmCampaign.slice(0, 100);
  if (typeof event.durationMs === 'number' && Number.isFinite(event.durationMs)) {
    payload.durationMs = Math.max(0, Math.min(86_400_000, Math.round(event.durationMs)));
  }
  if (event.vitalName) payload.vitalName = event.vitalName;
  if (typeof event.vitalValue === 'number' && Number.isFinite(event.vitalValue)) {
    payload.vitalValue = Math.max(0, Math.min(600_000, Number(event.vitalValue.toFixed(3))));
  }
  if (event.propsSummary) payload.propsSummary = event.propsSummary.slice(0, 300);

  if (typeof window === 'undefined' || !hasFirebaseConfig()) return;
  const authUid = getFirebaseAuth().currentUser?.uid;
  if (!authUid) return;
  payload.uid = authUid;
  try {
    await setDoc(doc(getFirebaseDb(), 'analyticsEvents', safeId), payload);
  } catch {
    // Non-blocking analytics ingestion
  }
}

export function subscribeVercelAnalyticsEvents(
  onEvents: (events: VercelAnalyticsEventRecord[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  if (typeof window === 'undefined' || !hasFirebaseConfig()) return () => {};
  // Inverted-timestamp doc IDs keep newest events first via primary key (__name__) with zero index requirements
  const q = query(collection(getFirebaseDb(), 'analyticsEvents'), limit(1000));
  return onSnapshot(
    q,
    (snap) => {
      const events = snap.docs
        .map((d): VercelAnalyticsEventRecord => {
          const x = d.data();
          const kind =
            x.kind === 'event' || x.kind === 'vital' ? x.kind : 'pageview';
          const device =
            x.device === 'Mobile' || x.device === 'Tablet' ? x.device : 'Desktop';
          return {
            id: String(x.id || d.id),
            kind,
            name: String(x.name || 'pageview'),
            route: String(x.route || '/'),
            referrer: String(x.referrer || 'Direct'),
            utmSource: x.utmSource ? String(x.utmSource) : undefined,
            utmMedium: x.utmMedium ? String(x.utmMedium) : undefined,
            utmCampaign: x.utmCampaign ? String(x.utmCampaign) : undefined,
            device,
            os: String(x.os || 'Other OS'),
            browser: String(x.browser || 'Other'),
            region: String(x.region || 'Global'),
            viewportWidth: Number(x.viewportWidth || 1280),
            sessionId: String(x.sessionId || ''),
            visitorId: String(x.visitorId || ''),
            durationMs: typeof x.durationMs === 'number' ? Number(x.durationMs) : undefined,
            vitalName:
              x.vitalName === 'LCP' ||
              x.vitalName === 'INP' ||
              x.vitalName === 'CLS' ||
              x.vitalName === 'FCP' ||
              x.vitalName === 'TTFB'
                ? x.vitalName
                : undefined,
            vitalValue: typeof x.vitalValue === 'number' ? Number(x.vitalValue) : undefined,
            propsSummary: x.propsSummary ? String(x.propsSummary) : undefined,
            createdAt: String(x.createdAt || new Date().toISOString()),
          };
        })
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      onEvents(events);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'analyticsEvents');
      onError?.(err);
    },
  );
}

export interface AdminRealtimeReceivedFlags {
  presence: boolean;
  activityLogs: boolean;
  roles: boolean;
  invites: boolean;
  users: boolean;
  feedback: boolean;
  chosenCircle: boolean;
  onlineDirectory: boolean;
  analyticsEvents: boolean;
}

export interface AdminRealtimeSnapshot {
  analytics: AdminAnalyticsSummary;
  roles: RoleRecord[];
  invites: VipInviteRecord[];
  users: Array<{
    uid: string;
    displayName: string;
    email: string;
    theme?: string;
    qualityMode?: string;
    updatedAt: string;
  }>;
  feedback: Array<{
    id: string;
    rating: number;
    category: string;
    message: string;
    senderAlias: string;
    createdAt: string;
  }>;
  chosenCircle: ChosenMemberRecord[];
  onlineDirectory: OnlineDirectoryRecord[];
  analyticsEvents: VercelAnalyticsEventRecord[];
  received: AdminRealtimeReceivedFlags;
  updatedAt: string;
}

/**
 * Creator-only real-time Firestore stream bundle keeping Admin Console, Chosen Ones,
 * Online Member Directory, and Live Vercel Analytics synchronized instantaneously.
 * Uses primary-key scans + JS sorting so Firestore Enterprise never rejects unindexed orderBy queries.
 */
export function subscribeAdminRealtimeData(
  onData: (snap: AdminRealtimeSnapshot) => void,
  onError?: (err: unknown, source: string) => void,
): Unsubscribe {
  let presence: PresenceRecord[] = [];
  let activityLogs: ActivityLogRecord[] = [];
  let roles: RoleRecord[] = [];
  let invites: VipInviteRecord[] = [];
  let users: AdminRealtimeSnapshot['users'] = [];
  let feedback: AdminRealtimeSnapshot['feedback'] = [];
  let chosenCircle: ChosenMemberRecord[] = [];
  let onlineDirectory: OnlineDirectoryRecord[] = [];
  let analyticsEvents: VercelAnalyticsEventRecord[] = [];

  const received: AdminRealtimeReceivedFlags = {
    presence: false,
    activityLogs: false,
    roles: false,
    invites: false,
    users: false,
    feedback: false,
    chosenCircle: false,
    onlineDirectory: false,
    analyticsEvents: false,
  };

  let emitTimer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;

  const scheduleEmit = () => {
    if (disposed || emitTimer) return;
    emitTimer = setTimeout(() => {
      emitTimer = null;
      if (disposed) return;
      const analytics = computeAdminAnalytics({
        presence,
        logs: activityLogs,
        nowMs: Date.now(),
      });
      onData({
        analytics,
        roles,
        invites,
        users,
        feedback,
        chosenCircle,
        onlineDirectory,
        analyticsEvents,
        received: { ...received },
        updatedAt: new Date().toISOString(),
      });
    }, 60);
  };

  if (typeof window === 'undefined' || !hasFirebaseConfig()) return () => {};
  const dbInstance = getFirebaseDb();
  const unsubs: Unsubscribe[] = [
    onSnapshot(
      query(collection(dbInstance, 'presence'), limit(300)),
      (snap) => {
        presence = snap.docs
          .map((d): PresenceRecord => {
            const x = d.data();
            return {
              sessionId: String(x.sessionId || d.id),
              uid: x.uid ? String(x.uid) : undefined,
              displayName: String(x.displayName || 'Listener'),
              status: x.status === 'listening' ? 'listening' : 'browsing',
              trackTitle: x.trackTitle ? String(x.trackTitle) : undefined,
              trackArtist: x.trackArtist ? String(x.trackArtist) : undefined,
              trackAlbum: x.trackAlbum ? String(x.trackAlbum) : undefined,
              trackCoverUrl: x.trackCoverUrl ? String(x.trackCoverUrl) : undefined,
              genre: x.genre ? String(x.genre) : undefined,
              dayKey: String(x.dayKey || formatUtcDayKey()),
              hourUtc: Number(x.hourUtc || 0),
              lastSeenAt: String(x.lastSeenAt || x.updatedAt || new Date().toISOString()),
              updatedAt: String(x.updatedAt || x.lastSeenAt || new Date().toISOString()),
            };
          })
          .sort((a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt));
        received.presence = true;
        scheduleEmit();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'presence'),
    ),
    onSnapshot(
      query(collection(dbInstance, 'activityLogs'), limit(600)),
      (snap) => {
        activityLogs = snap.docs
          .map((d): ActivityLogRecord => {
            const x = d.data();
            return {
              id: String(x.id || d.id),
              type: x.type === 'play' ? 'play' : 'visit',
              sessionId: String(x.sessionId || ''),
              uid: x.uid ? String(x.uid) : undefined,
              displayName: String(x.displayName || 'Listener'),
              trackTitle: x.trackTitle ? String(x.trackTitle) : undefined,
              trackArtist: x.trackArtist ? String(x.trackArtist) : undefined,
              genre: x.genre ? String(x.genre) : undefined,
              dayKey: String(x.dayKey || formatUtcDayKey()),
              hourUtc: Number(x.hourUtc || 0),
              createdAt: String(x.createdAt || new Date().toISOString()),
            };
          })
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
        received.activityLogs = true;
        scheduleEmit();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'activityLogs'),
    ),
    onSnapshot(
      query(collection(dbInstance, 'roles'), limit(200)),
      (snap) => {
        const fallbackNow = new Date().toISOString();
        roles = snap.docs
          .map((d): RoleRecord => {
            const x = d.data();
            const r = String(x.role || 'user');
            return {
              uid: String(x.uid || d.id),
              email: String(x.email || ''),
              displayName: String(x.displayName || 'Listener'),
              role: (r === 'admin' || r === 'vip' ? r : 'user') as UserRole,
              grantedByUid: String(x.grantedByUid || x.grantedBy || ''),
              grantedAt: String(x.grantedAt || x.updatedAt || fallbackNow),
              updatedAt: String(x.updatedAt || x.grantedAt || fallbackNow),
            };
          })
          .sort(
            (a, b) =>
              Date.parse(b.updatedAt || b.grantedAt || '') -
              Date.parse(a.updatedAt || a.grantedAt || ''),
          );
        received.roles = true;
        scheduleEmit();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'roles'),
    ),
    onSnapshot(
      query(collection(dbInstance, 'vipInvites'), limit(200)),
      (snap) => {
        const fallbackNow = new Date().toISOString();
        invites = snap.docs
          .map((d): VipInviteRecord => {
            const x = d.data();
            return {
              id: String(x.id || x.emailKey || d.id),
              email: String(x.email || ''),
              note: x.note ? String(x.note) : undefined,
              role: 'vip',
              grantedByUid: String(x.grantedByUid || x.grantedBy || ''),
              createdAt: String(x.createdAt || x.grantedAt || x.updatedAt || fallbackNow),
              updatedAt: String(x.updatedAt || x.createdAt || x.grantedAt || fallbackNow),
            };
          })
          .sort(
            (a, b) =>
              Date.parse(b.updatedAt || b.createdAt || '') -
              Date.parse(a.updatedAt || a.createdAt || ''),
          );
        received.invites = true;
        scheduleEmit();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'vipInvites'),
    ),
    onSnapshot(
      query(collection(dbInstance, 'users'), limit(250)),
      (snap) => {
        users = snap.docs.map((d) => {
          const x = d.data();
          return {
            uid: String(x.uid || d.id),
            displayName: String(x.displayName || 'Listener'),
            email: String(x.email || ''),
            theme: x.theme ? String(x.theme) : undefined,
            qualityMode: x.qualityMode ? String(x.qualityMode) : undefined,
            updatedAt: String(x.updatedAt || ''),
          };
        });
        received.users = true;
        scheduleEmit();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users'),
    ),
    onSnapshot(
      query(collection(dbInstance, 'feedback'), limit(100)),
      (snap) => {
        feedback = snap.docs
          .map((d) => {
            const x = d.data();
            return {
              id: String(x.id || d.id),
              rating: Number(x.rating || 5),
              category: String(x.category || 'general'),
              message: String(x.message || ''),
              senderAlias: String(x.senderAlias || 'Listener'),
              createdAt: String(x.createdAt || new Date().toISOString()),
            };
          })
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
          .slice(0, 60);
        received.feedback = true;
        scheduleEmit();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'feedback'),
    ),
    subscribeChosenCircle((members) => {
      chosenCircle = members;
      received.chosenCircle = true;
      scheduleEmit();
    }),
    subscribeOnlineDirectory((members) => {
      onlineDirectory = members;
      received.onlineDirectory = true;
      scheduleEmit();
    }),
    subscribeVercelAnalyticsEvents(
      (events) => {
        analyticsEvents = events;
        received.analyticsEvents = true;
        scheduleEmit();
      },
      (err) => onError?.(err, 'analyticsEvents'),
    ),
  ];

  return () => {
    disposed = true;
    if (emitTimer) clearTimeout(emitTimer);
    for (const u of unsubs) {
      try {
        u();
      } catch {
        /* ignore */
      }
    }
  };
}

