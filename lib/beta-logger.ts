import { getApiOrigin } from './api-url';
import { getAppRuntimeKind, readBrowserPlatformSignals } from './platform-env';
import { evaluateFeatureRegistry, formatFeatureRegistryReport } from './feature-registry';

export type BetaLogLevel = 'info' | 'warn' | 'error' | 'action';

export type BetaLogCategory =
  | 'APP'
  | 'AUTH_SYNC'
  | 'AUDIO'
  | 'SOURCE_SWITCH'
  | 'WIDGET'
  | 'OFFLINE'
  | 'UPDATER'
  | 'API'
  | 'USER_ACTION';

export interface BetaLogEntry {
  id: number;
  ts: string;
  level: BetaLogLevel;
  category: BetaLogCategory;
  event: string;
  details?: Record<string, unknown>;
}

export interface BetaNativeStats {
  bytes: number;
  lineCount: number;
  isBetaClone: boolean;
  packageName: string;
}

export interface KovaNativeBetaLoggerBridge {
  getNativeLogs?: () => string;
  clearNativeLogs?: () => void;
  getNativeLogStats?: () => string;
  saveLogToDownloads?: (fileName: string, content: string) => string;
  logAppEvent?: (level: string, category: string, event: string, detailsJson: string) => void;
}

export interface BetaDiagnosticSummary {
  totalAppLogs: number;
  errorCount: number;
  warnCount: number;
  nativeBytes: number;
  nativeLines: number;
  isBetaClone: boolean;
  packageName: string;
  byCategory: Record<string, number>;
}

const MAX_IN_MEMORY_ENTRIES = 2500;
const MAX_LOCALSTORAGE_ENTRIES = 450;
const STORAGE_KEY = 'kova_beta_diag_logs_v1';
const IDB_NAME = 'kova_beta_logs_db';
const IDB_STORE = 'logs';
const IDB_RECORD_KEY = 'timeline';
const PERSIST_DEBOUNCE_MS = 600;

const SENSITIVE_KEY_RE =
  /(?:token|secret|password|passwd|authorization|cookie|credential|apiKey|privateKey|sessionKey)/i;

let logEntries: BetaLogEntry[] = [];
let nextSeqId = 1;
let initialized = false;
let globalHooksInstalled = false;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
const subscribers = new Set<() => void>();

export function isBetaBuildMode(): boolean {
  if (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_KOVA_BETA_BUILD === '1') {
    return true;
  }
  const native = getNativeStatsSafe();
  return Boolean(native?.isBetaClone);
}

/**
 * Diagnostic logging is active in Developer Beta builds (`com.xeno.kova.beta`)
 * and local dev/test environments, and disabled strictly in Stable consumer builds
 * compiled with `NEXT_PUBLIC_KOVA_BETA_BUILD === '0'`.
 */
export function isDiagnosticLoggingEnabled(): boolean {
  const native = getNativeStatsSafe();
  if (native?.isBetaClone) return true;
  if (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_KOVA_BETA_BUILD === '0') {
    return false;
  }
  return true;
}

export function getNativeBetaLoggerBridge(): KovaNativeBetaLoggerBridge | null {
  if (typeof window === 'undefined') return null;
  return (window as unknown as { KovaBetaLogger?: KovaNativeBetaLoggerBridge }).KovaBetaLogger || null;
}

export function getNativeStatsSafe(): BetaNativeStats | null {
  const bridge = getNativeBetaLoggerBridge();
  if (!bridge?.getNativeLogStats) return null;
  try {
    const raw = bridge.getNativeLogStats();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BetaNativeStats>;
    return {
      bytes: Number(parsed.bytes || 0),
      lineCount: Number(parsed.lineCount || 0),
      isBetaClone: Boolean(parsed.isBetaClone),
      packageName: String(parsed.packageName || ''),
    };
  } catch {
    return null;
  }
}

export function redactSensitiveString(raw: string): string {
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
    .replace(/([?&](?:idToken|accessToken|token|key|apiKey|secret)=)[^&#\s]+/gi, '$1[REDACTED]');
}

export function sanitizeLogValue(value: unknown, keyName = '', depth = 0): unknown {
  if (depth > 4) return '[MaxDepth]';
  if (keyName && SENSITIVE_KEY_RE.test(keyName)) {
    return '[REDACTED]';
  }
  if (value === null || value === undefined) return value;
  if (typeof value === 'boolean' || typeof value === 'number') {
    return Number.isNaN(value) ? 'NaN' : value;
  }
  if (typeof value === 'string') {
    const cleaned = redactSensitiveString(value);
    return cleaned.length > 420 ? `${cleaned.slice(0, 417)}...` : cleaned;
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: redactSensitiveString(value.message || String(value)).slice(0, 320),
    };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeLogValue(item, '', depth + 1));
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    let count = 0;
    for (const [k, v] of Object.entries(obj)) {
      if (count >= 24) {
        out.__truncated = true;
        break;
      }
      if (v === undefined) continue;
      out[k] = sanitizeLogValue(v, k, depth + 1);
      count += 1;
    }
    return out;
  }
  return String(value).slice(0, 160);
}

function notifySubscribers(): void {
  for (const fn of subscribers) {
    try {
      fn();
    } catch {
      /* ignore listener errors */
    }
  }
}

function openLogsDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function persistToIndexedDb(entries: BetaLogEntry[]): Promise<void> {
  const db = await openLogsDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(entries.slice(-MAX_IN_MEMORY_ENTRIES), IDB_RECORD_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      try {
        db.close();
      } catch {
        /* ignore */
      }
      resolve();
    }
  });
}

async function loadFromIndexedDb(): Promise<BetaLogEntry[] | null> {
  const db = await openLogsDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_RECORD_KEY);
      req.onsuccess = () => {
        const val = req.result;
        db.close();
        resolve(Array.isArray(val) ? (val as BetaLogEntry[]) : null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      try {
        db.close();
      } catch {
        /* ignore */
      }
      resolve(null);
    }
  });
}

function persistSynchronouslyToLocalStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    const tail = logEntries.slice(-MAX_LOCALSTORAGE_ENTRIES);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tail));
  } catch {
    /* ignore storage quota */
  }
}

function schedulePersist(): void {
  if (typeof window === 'undefined') return;
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistSynchronouslyToLocalStorage();
    void persistToIndexedDb(logEntries);
  }, PERSIST_DEBOUNCE_MS);
}

export function flushBetaLogsToStorage(): void {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  persistSynchronouslyToLocalStorage();
  void persistToIndexedDb(logEntries);
}

export function initBetaLogger(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as BetaLogEntry[];
      if (Array.isArray(parsed)) {
        logEntries = parsed.slice(-MAX_IN_MEMORY_ENTRIES);
        const maxId = logEntries.reduce((m, e) => Math.max(m, Number(e.id || 0)), 0);
        nextSeqId = Math.max(nextSeqId, maxId + 1);
      }
    }
  } catch {
    /* ignore */
  }

  void loadFromIndexedDb().then((idbEntries) => {
    if (!idbEntries || idbEntries.length === 0) return;
    if (logEntries.length === 0) {
      logEntries = idbEntries.slice(-MAX_IN_MEMORY_ENTRIES);
    } else {
      const seen = new Set(logEntries.map((e) => `${e.ts}|${e.category}|${e.event}`));
      const merged = [...idbEntries];
      for (const item of logEntries) {
        const key = `${item.ts}|${item.category}|${item.event}`;
        if (!seen.has(key)) merged.push(item);
      }
      merged.sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
      logEntries = merged.slice(-MAX_IN_MEMORY_ENTRIES);
    }
    const maxId = logEntries.reduce((m, e) => Math.max(m, Number(e.id || 0)), 0);
    nextSeqId = Math.max(nextSeqId, maxId + 1);
    notifySubscribers();
  });
}

export function installGlobalBetaErrorHooks(): void {
  if (typeof window === 'undefined' || globalHooksInstalled) return;
  if (!isDiagnosticLoggingEnabled()) return;
  globalHooksInstalled = true;
  initBetaLogger();

  const runtime = getAppRuntimeKind(readBrowserPlatformSignals());
  const nativeStats = getNativeStatsSafe();
  logBetaEvent('APP', 'boot', {
    runtime,
    origin: window.location?.origin || '',
    apiOrigin: getApiOrigin(),
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    isBetaClone: isBetaBuildMode(),
    nativePackage: nativeStats?.packageName || null,
    ua: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 180) : '',
  });

  window.addEventListener('error', (ev) => {
    logBetaEvent(
      'APP',
      'window_error',
      {
        message: ev.message || 'Unknown script error',
        source: ev.filename ? `${ev.filename}:${ev.lineno}:${ev.colno}` : '',
        error: ev.error,
      },
      'error',
    );
    flushBetaLogsToStorage();
  });

  window.addEventListener('unhandledrejection', (ev) => {
    logBetaEvent(
      'APP',
      'unhandled_rejection',
      {
        reason: ev.reason,
      },
      'error',
    );
    flushBetaLogsToStorage();
  });

  document.addEventListener('visibilitychange', () => {
    logBetaEvent('APP', 'visibility_change', {
      state: document.visibilityState,
      hidden: document.hidden,
    });
    if (document.visibilityState === 'hidden') {
      flushBetaLogsToStorage();
    }
  });

  window.addEventListener('pagehide', () => {
    logBetaEvent('APP', 'page_hide', { persisted: true });
    flushBetaLogsToStorage();
  });

  window.addEventListener('online', () => logBetaEvent('APP', 'network_online'));
  window.addEventListener('offline', () => logBetaEvent('APP', 'network_offline', undefined, 'warn'));

  const origError = console.error.bind(console);
  const origWarn = console.warn.bind(console);

  console.error = (...args: unknown[]) => {
    try {
      const msg = args
        .map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : typeof a === 'string' ? a : JSON.stringify(sanitizeLogValue(a))))
        .join(' ')
        .slice(0, 320);
      if (msg && !msg.includes('[BetaDiag]')) {
        logBetaEvent('APP', 'console_error', { message: msg }, 'error');
      }
    } catch {
      /* ignore logger failures inside console wrapper */
    }
    origError(...args);
  };

  console.warn = (...args: unknown[]) => {
    try {
      const msg = args
        .map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : typeof a === 'string' ? a : JSON.stringify(sanitizeLogValue(a))))
        .join(' ')
        .slice(0, 280);
      if (
        msg &&
        !msg.includes('[BetaDiag]') &&
        !msg.includes('Download the React DevTools')
      ) {
        logBetaEvent('APP', 'console_warn', { message: msg }, 'warn');
      }
    } catch {
      /* ignore */
    }
    origWarn(...args);
  };
}

export function logBetaEvent(
  category: BetaLogCategory,
  event: string,
  details?: Record<string, unknown>,
  level: BetaLogLevel = 'info',
): BetaLogEntry {
  const entry: BetaLogEntry = {
    id: nextSeqId++,
    ts: new Date().toISOString(),
    level,
    category,
    event: event.slice(0, 120),
    ...(details
      ? { details: sanitizeLogValue(details) as Record<string, unknown> }
      : {}),
  };

  if (!isDiagnosticLoggingEnabled()) {
    return entry;
  }

  if (typeof window !== 'undefined' && !initialized) {
    initBetaLogger();
  }

  logEntries.push(entry);
  if (logEntries.length > MAX_IN_MEMORY_ENTRIES) {
    logEntries = logEntries.slice(-MAX_IN_MEMORY_ENTRIES);
  }

  // Forward critical events/errors into native Android log file so crash/termination trails survive WebView death
  if (typeof window !== 'undefined' && (level === 'error' || level === 'warn' || category === 'WIDGET' || category === 'UPDATER' || category === 'SOURCE_SWITCH')) {
    const bridge = getNativeBetaLoggerBridge();
    if (bridge?.logAppEvent) {
      try {
        bridge.logAppEvent(
          level,
          category,
          entry.event,
          entry.details ? JSON.stringify(entry.details) : '{}',
        );
      } catch {
        /* ignore native bridge errors */
      }
    }
  }

  schedulePersist();
  notifySubscribers();
  return entry;
}

export function getBetaLogEntries(): BetaLogEntry[] {
  if (typeof window !== 'undefined' && !initialized) {
    initBetaLogger();
  }
  return [...logEntries];
}

export function subscribeBetaLogs(listener: () => void): () => void {
  subscribers.add(listener);
  return () => {
    subscribers.delete(listener);
  };
}

export function getBetaDiagnosticSummary(): BetaDiagnosticSummary {
  const entries = getBetaLogEntries();
  const byCategory: Record<string, number> = {};
  let errorCount = 0;
  let warnCount = 0;
  for (const e of entries) {
    byCategory[e.category] = (byCategory[e.category] || 0) + 1;
    if (e.level === 'error') errorCount += 1;
    if (e.level === 'warn') warnCount += 1;
  }
  const native = getNativeStatsSafe();
  return {
    totalAppLogs: entries.length,
    errorCount,
    warnCount,
    nativeBytes: native?.bytes || 0,
    nativeLines: native?.lineCount || 0,
    isBetaClone: isBetaBuildMode(),
    packageName: native?.packageName || '',
    byCategory,
  };
}

export async function clearAllBetaDiagnosticLogs(): Promise<void> {
  logEntries = [];
  nextSeqId = 1;
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    const bridge = getNativeBetaLoggerBridge();
    try {
      bridge?.clearNativeLogs?.();
    } catch {
      /* ignore */
    }
    await persistToIndexedDb([]);
  }
  notifySubscribers();
}

export function formatBetaLogLine(entry: BetaLogEntry): string {
  const lvl = entry.level.toUpperCase().padEnd(5, ' ');
  const cat = entry.category.padEnd(13, ' ');
  const detailStr = entry.details ? ` | ${JSON.stringify(entry.details)}` : '';
  return `[${entry.ts}] [${lvl}] [${cat}] ${entry.event}${detailStr}`;
}

export interface BetaDiagnosticReportContext {
  installedVersionName?: string | null;
  installedVersionCode?: number | null;
  cloudUserUid?: string | null;
  cloudUserEmail?: string | null;
  activeNav?: string;
  currentTrackTitle?: string | null;
  currentTrackArtist?: string | null;
  activeSourceLabel?: string | null;
  isPlaying?: boolean;
  offlineCount?: number;
  totalTracks?: number;
}

export function buildBetaDiagnosticReport(context?: BetaDiagnosticReportContext): string {
  const entries = getBetaLogEntries();
  const summary = getBetaDiagnosticSummary();
  const bridge = getNativeBetaLoggerBridge();
  let nativeLogs = '';
  try {
    nativeLogs = bridge?.getNativeLogs?.() || '';
  } catch {
    nativeLogs = '(Error reading native Android log bridge)';
  }

  let installedAndroidMeta = '';
  if (typeof window !== 'undefined') {
    const updater = (window as unknown as {
      KovaAndroidUpdater?: { getInstalledAppVersion?: () => string };
    }).KovaAndroidUpdater;
    if (updater?.getInstalledAppVersion) {
      try {
        installedAndroidMeta = updater.getInstalledAppVersion();
      } catch {
        /* ignore */
      }
    }
  }

  const runtime =
    typeof window !== 'undefined' ? getAppRuntimeKind(readBrowserPlatformSignals()) : 'server';

  const issues = entries.filter((e) => e.level === 'error' || e.level === 'warn').slice(-40);
  const categoryLine = Object.entries(summary.byCategory)
    .map(([k, v]) => `${k}=${v}`)
    .join(' ');

  const featureRegistryReport = formatFeatureRegistryReport(
    evaluateFeatureRegistry({
      isBetaBuild: summary.isBetaClone || isDiagnosticLoggingEnabled(),
      packageName: summary.packageName || undefined,
      offlineCount: context?.offlineCount,
      totalTracks: context?.totalTracks,
      cloudUserUid: context?.cloudUserUid,
    }),
  );

  const lines: string[] = [
    '============================================================',
    'KOVA BETA DIAGNOSTIC REPORT',
    '============================================================',
    `GeneratedAt       : ${new Date().toISOString()}`,
    `BetaClone         : ${summary.isBetaClone ? 'YES' : 'NO'}`,
    `PackageName       : ${summary.packageName || 'web/desktop'}`,
    `InstalledAPKMeta  : ${installedAndroidMeta || (context?.installedVersionName ? `${context.installedVersionName} (${context.installedVersionCode ?? '?'})` : 'N/A')}`,
    `RuntimeKind       : ${runtime}`,
    `Origin            : ${typeof window !== 'undefined' ? window.location?.origin : 'ssr'}`,
    `ApiOrigin         : ${typeof window !== 'undefined' ? getApiOrigin() : 'N/A'}`,
    `Online            : ${typeof navigator !== 'undefined' ? String(navigator.onLine) : 'N/A'}`,
    `Screen            : ${typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'N/A'}`,
    `UserAgent         : ${typeof navigator !== 'undefined' ? navigator.userAgent : 'N/A'}`,
    `CloudUser         : ${context?.cloudUserUid ? `${context.cloudUserUid.slice(0, 8)}... (${context.cloudUserEmail || 'no-email'})` : 'SignedOut'}`,
    `AppState          : nav=${context?.activeNav || '?'} playing=${String(Boolean(context?.isPlaying))} track="${context?.currentTrackTitle || 'None'}" artist="${context?.currentTrackArtist || ''}" source="${context?.activeSourceLabel || 'None'}" offline=${context?.offlineCount ?? '?'}/${context?.totalTracks ?? '?'}`,
    `Counts            : appLogs=${summary.totalAppLogs} errors=${summary.errorCount} warnings=${summary.warnCount} nativeLines=${summary.nativeLines} nativeBytes=${summary.nativeBytes}`,
    `Categories        : ${categoryLine || 'none'}`,
    '',
    '------------------------------------------------------------',
    'FEATURE REGISTRY SNAPSHOT',
    '------------------------------------------------------------',
    featureRegistryReport,
    '',
    '------------------------------------------------------------',
    `HIGHLIGHTED ERRORS & WARNINGS (${issues.length} most recent)`,
    '------------------------------------------------------------',
    ...(issues.length > 0 ? issues.map(formatBetaLogLine) : ['(No warnings or errors recorded)']),
    '',
    '------------------------------------------------------------',
    'NATIVE ANDROID / WIDGET / SERVICE / YT-DLP / UPDATER LOGS',
    '------------------------------------------------------------',
    nativeLogs.trim() || '(No native Android logs — running on web/desktop or no native events yet)',
    '',
    '------------------------------------------------------------',
    `APP / WEBVIEW CHRONOLOGICAL TIMELINE (${entries.length} events)`,
    '------------------------------------------------------------',
    ...(entries.length > 0 ? entries.map(formatBetaLogLine) : ['(No app events recorded yet)']),
    '',
    '=== END OF KOVA BETA DIAGNOSTIC REPORT ===',
  ];

  return lines.join('\n');
}

export async function exportBetaDiagnosticLog(context?: BetaDiagnosticReportContext): Promise<{
  ok: boolean;
  via: 'android' | 'web' | 'error';
  fileName: string;
  location: string;
  bytes: number;
  error?: string;
}> {
  flushBetaLogsToStorage();
  const report = buildBetaDiagnosticReport(context);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const fileName = `kova-beta-diagnostics-${stamp}.txt`;
  const bytes = new Blob([report]).size;

  const bridge = getNativeBetaLoggerBridge();
  if (bridge?.saveLogToDownloads) {
    try {
      const rawRes = bridge.saveLogToDownloads(fileName, report);
      const parsed = JSON.parse(rawRes || '{}') as {
        ok?: boolean;
        path?: string;
        error?: string;
      };
      if (parsed.ok) {
        return {
          ok: true,
          via: 'android',
          fileName,
          location: parsed.path || `Downloads/KOVA/${fileName}`,
          bytes,
        };
      }
      logBetaEvent('APP', 'beta_log_native_save_failed', { error: parsed.error }, 'warn');
    } catch (err) {
      logBetaEvent('APP', 'beta_log_native_save_exception', { err }, 'warn');
    }
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    try {
      const blob = new Blob([report], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      window.setTimeout(() => {
        URL.revokeObjectURL(url);
        a.remove();
      }, 2000);
      return {
        ok: true,
        via: 'web',
        fileName,
        location: `Browser Downloads/${fileName}`,
        bytes,
      };
    } catch (err) {
      return {
        ok: false,
        via: 'error',
        fileName,
        location: '',
        bytes,
        error: err instanceof Error ? err.message : 'Download failed',
      };
    }
  }

  return {
    ok: false,
    via: 'error',
    fileName,
    location: '',
    bytes,
    error: 'Export unavailable outside interactive app',
  };
}

export async function copyBetaDiagnosticLog(context?: BetaDiagnosticReportContext): Promise<{
  ok: boolean;
  chars: number;
}> {
  flushBetaLogsToStorage();
  const report = buildBetaDiagnosticReport(context);
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(report);
      return { ok: true, chars: report.length };
    } catch {
      /* fallback below */
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const ta = document.createElement('textarea');
      ta.value = report;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const copied = document.execCommand('copy');
      ta.remove();
      return { ok: copied, chars: report.length };
    } catch {
      return { ok: false, chars: report.length };
    }
  }
  return { ok: false, chars: report.length };
}
