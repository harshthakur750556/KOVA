import { getApiOrigin } from './api-url';
import { getAppRuntimeKind, readBrowserPlatformSignals } from './platform-env';
import { evaluateFeatureRegistry, formatFeatureRegistryReport } from './feature-registry';
import { buildZipArchive, uint8ArrayToBase64 } from './beta-zip';

export type BetaLogLevel = 'info' | 'warn' | 'error' | 'action' | 'anomaly';

export type BetaLogCategory =
  | 'APP'
  | 'AUTH_SYNC'
  | 'AUDIO'
  | 'PLAYER'
  | 'RESOLVER'
  | 'NETWORK'
  | 'DOWNLOAD'
  | 'CACHE'
  | 'SERVICE'
  | 'SOURCE_SWITCH'
  | 'WIDGET'
  | 'OFFLINE'
  | 'UPDATER'
  | 'API'
  | 'CRASH'
  | 'BUG_MARK'
  | 'SELF_TEST'
  | 'USER_ACTION';

export interface BetaLogEntry {
  id: number;
  seq: number;
  ts: string;
  tsMs: number;
  elapsedMs: number;
  level: BetaLogLevel;
  category: BetaLogCategory;
  event: string;
  sessionId: string;
  traceId: string | null;
  jobId: string | null;
  trackId: string | null;
  thread: string;
  process: string;
  source: 'js' | 'native' | 'worker';
  details?: Record<string, unknown>;
  data?: Record<string, unknown>;
  error?: string | null;
  stack?: string | null;
}

export interface BetaNativeStats {
  bytes: number;
  lineCount: number;
  nativeLogLines?: number;
  nativeJsonlLines?: number;
  droppedCount?: number;
  maxBytes?: number;
  isBetaClone: boolean;
  packageName: string;
}

export interface KovaNativeBetaLoggerBridge {
  isBetaBuild?: () => boolean;
  getPackageName?: () => string;
  getNativeLogs?: () => string;
  getNativeJsonl?: () => string;
  clearNativeLogs?: () => void;
  getNativeLogStats?: () => string;
  saveLogToDownloads?: (fileName: string, content: string) => string;
  saveBinaryToDownloads?: (fileName: string, base64Content: string, mimeType: string) => string;
  logAppEvent?: (level: string, category: string, event: string, detailsJson: string) => void;
  logBatchJsonl?: (jsonl: string) => void;
  markBug?: (note: string, snapshotJson: string) => void;
  triggerTestCrash?: () => void;
}

export interface BetaDiagnosticSummary {
  totalAppLogs: number;
  errorCount: number;
  warnCount: number;
  anomalyCount: number;
  droppedCount: number;
  nativeBytes: number;
  nativeLines: number;
  nativeLogLines?: number;
  nativeJsonlLines?: number;
  nativeDroppedCount: number;
  isBetaClone: boolean;
  packageName: string;
  sessionId: string;
  byCategory: Record<string, number>;
}

export interface GroupedErrorSummaryItem {
  key: string;
  level: BetaLogLevel;
  category: BetaLogCategory | 'NATIVE';
  event: string;
  error: string | null;
  count: number;
  firstTs: string;
  lastTs: string;
  sampleTraceId: string | null;
  source?: 'js' | 'native' | 'worker';
}

export interface BetaAnomalyTrackerState {
  resolveTimestampsByTrack: Map<string, number[]>;
  playingSinceMsByTrack: Map<string, { posSec: number; atMs: number }>;
  stateDesyncSinceMs: number | null;
  pendingTaps: Map<string, { label: string; atMs: number; traceId: string }>;
}

const MAX_IN_MEMORY_ENTRIES = 4000;
const MAX_LOCALSTORAGE_ENTRIES = 450;
const STORAGE_KEY = 'kova_beta_diag_logs_v1';
const IDB_NAME = 'kova_beta_logs_db';
const IDB_STORE = 'logs';
const IDB_RECORD_KEY = 'timeline';
const PERSIST_DEBOUNCE_MS = 600;
const NATIVE_BATCH_FLUSH_MS = 350;
const MAX_NATIVE_BATCH_SIZE = 40;

const SENSITIVE_KEY_RE =
  /(?:token|secret|password|passwd|authorization|cookie|credential|api_?key|private_?key|session_?key|^(?:sig|signature|lsig)$)/i;

const EMAIL_RE = /\b([A-Za-z0-9._%+-]{1,64})@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g;

// Query params or space-delimited key=value pairs holding secrets/signed URL credentials
// (explicitly preserves itag, expire/expiry, code, mime, range)
const SENSITIVE_QUERY_PARAM_RE =
  /((?:^|[?&\s"'])(?:idToken|id_token|accessToken|access_token|refreshToken|refresh_token|token|auth|key|apiKey|api_key|secret|password|cookie|sig|signature|lsig|n|s)=)[^&#\s"']+/gi;

const BOOT_AT_MS = Date.now();
const SESSION_ID = `ses_${BOOT_AT_MS.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

let logEntries: BetaLogEntry[] = [];
let nextSeqId = 1;
let droppedCount = 0;
let initialized = false;
let globalHooksInstalled = false;
let lastOfflineAtMs = 0;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let nativeBatchQueue: string[] = [];
let nativeBatchTimer: ReturnType<typeof setTimeout> | null = null;
let activeTraceId: string | null = null;
let activeJobId: string | null = null;
const subscribers = new Set<() => void>();

const anomalyState: BetaAnomalyTrackerState = {
  resolveTimestampsByTrack: new Map(),
  playingSinceMsByTrack: new Map(),
  stateDesyncSinceMs: null,
  pendingTaps: new Map(),
};

export function getBetaSessionId(): string {
  return SESSION_ID;
}

export function createTraceId(prefix = 'tr'): string {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6) || 'tr';
  return `${safePrefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function setActiveTraceId(traceId: string | null): void {
  activeTraceId = traceId;
}

export function getActiveTraceId(): string | null {
  return activeTraceId;
}

export function setActiveJobId(jobId: string | null): void {
  activeJobId = jobId;
}

export function withTraceId<T>(traceId: string, fn: () => T): T {
  const prev = activeTraceId;
  activeTraceId = traceId;
  try {
    return fn();
  } finally {
    activeTraceId = prev;
  }
}

export function buildTraceHeaders(traceId?: string | null): Record<string, string> {
  const id = (traceId || activeTraceId || createTraceId('req')).trim();
  return { 'x-trace-id': id };
}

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
      ...(typeof parsed.nativeLogLines === 'number'
        ? { nativeLogLines: parsed.nativeLogLines }
        : {}),
      ...(typeof parsed.nativeJsonlLines === 'number'
        ? { nativeJsonlLines: parsed.nativeJsonlLines }
        : {}),
      droppedCount: Number(parsed.droppedCount || 0),
      maxBytes: Number(parsed.maxBytes || 0),
      isBetaClone: Boolean(parsed.isBetaClone),
      packageName: String(parsed.packageName || ''),
    };
  } catch {
    return null;
  }
}

export function redactEmailForLog(email: string | null | undefined): string {
  if (!email || typeof email !== 'string') return 'no-email';
  const trimmed = email.trim();
  const at = trimmed.indexOf('@');
  if (at <= 0 || at === trimmed.length - 1) return '[REDACTED_EMAIL]';
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}***@${domain}`;
}

export function redactUidForLog(uid: string | null | undefined): string {
  if (!uid || typeof uid !== 'string') return 'SignedOut';
  const trimmed = uid.trim();
  if (trimmed.length <= 6) return '***';
  return `${trimmed.slice(0, 4)}...${trimmed.slice(-2)}`;
}

/**
 * Redacts emails, bearer tokens, cookies, API keys, and signed URL secrets while
 * preserving host, path, status, itag, expiry, and diagnostic error codes (e.g. code=unavailable).
 */
export function redactSensitiveString(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
    .replace(SENSITIVE_QUERY_PARAM_RE, '$1[REDACTED]')
    .replace(EMAIL_RE, (_m, local: string, domain: string) => {
      const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
      return `${visible}***@${domain}`;
    });
}

export function sanitizeUrlForLog(rawUrl: string | null | undefined): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  try {
    const parsed = new URL(rawUrl);
    const kept: string[] = [];
    const allowList = new Set([
      'itag',
      'expire',
      'expiry',
      'mime',
      'clen',
      'dur',
      'ratebypass',
      'code',
      'quality',
      'broad',
      'preferredSource',
      'strictSource',
      'mode',
      'version',
    ]);
    parsed.searchParams.forEach((value, key) => {
      if (allowList.has(key)) {
        kept.push(`${key}=${value}`);
      } else if (/^(?:idToken|id_token|accessToken|access_token|refreshToken|refresh_token|token|auth|key|apiKey|api_key|secret|sig|signature|lsig|n|s|cookie)$/i.test(key)) {
        kept.push(`${key}=[REDACTED]`);
      } else {
        kept.push(`${key}=${redactSensitiveString(value).slice(0, 40)}`);
      }
    });
    const qs = kept.length > 0 ? `?${kept.join('&')}` : '';
    return `${parsed.protocol}//${parsed.host}${parsed.pathname}${qs}`;
  } catch {
    return redactSensitiveString(rawUrl);
  }
}

export function sanitizeLogValue(value: unknown, keyName = '', depth = 0): unknown {
  if (depth > 4) return '[MaxDepth]';
  if (keyName) {
    if (/^(?:email|userEmail|cloudUserEmail)$/i.test(keyName) && typeof value === 'string') {
      return redactEmailForLog(value);
    }
    if (/^(?:uid|userId|cloudUserUid)$/i.test(keyName) && typeof value === 'string') {
      return redactUidForLog(value);
    }
    if (SENSITIVE_KEY_RE.test(keyName)) {
      if (typeof value === 'boolean' && /^has(?:_[A-Za-z]|[A-Z])/.test(keyName)) {
        return value;
      }
      return '[REDACTED]';
    }
    if (/url$/i.test(keyName) && typeof value === 'string' && /^https?:\/\//i.test(value)) {
      return sanitizeUrlForLog(value);
    }
  }
  if (value === null || value === undefined) return value;
  if (typeof value === 'boolean' || typeof value === 'number') {
    return Number.isNaN(value) ? 'NaN' : value;
  }
  if (typeof value === 'string') {
    const cleaned = redactSensitiveString(value);
    const maxLen = keyName === 'message' || keyName === 'error' ? 900 : 520;
    return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 3)}...` : cleaned;
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: redactSensitiveString(value.message || String(value)).slice(0, 900),
      ...(value.stack ? { stack: redactSensitiveString(value.stack).slice(0, 1200) } : {}),
    };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 24).map((item) => sanitizeLogValue(item, '', depth + 1));
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    let count = 0;
    for (const [k, v] of Object.entries(obj)) {
      if (count >= 32) {
        out.__truncated = true;
        break;
      }
      if (v === undefined) continue;
      out[k] = sanitizeLogValue(v, k, depth + 1);
      count += 1;
    }
    return out;
  }
  return String(value).slice(0, 180);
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

function flushNativeBatch(): void {
  if (nativeBatchTimer) {
    clearTimeout(nativeBatchTimer);
    nativeBatchTimer = null;
  }
  if (typeof window === 'undefined' || nativeBatchQueue.length === 0) return;
  const bridge = getNativeBetaLoggerBridge();
  if (!bridge) {
    nativeBatchQueue = [];
    return;
  }
  const chunk = nativeBatchQueue.splice(0, nativeBatchQueue.length);
  if (bridge.logBatchJsonl) {
    try {
      bridge.logBatchJsonl(`${chunk.join('\n')}\n`);
      return;
    } catch {
      /* fall through to per-line bridge if batch fails */
    }
  }
  if (bridge.logAppEvent) {
    for (const raw of chunk) {
      try {
        const parsed = JSON.parse(raw) as BetaLogEntry;
        if (
          parsed.level === 'error' ||
          parsed.level === 'warn' ||
          parsed.level === 'anomaly' ||
          parsed.category === 'WIDGET' ||
          parsed.category === 'UPDATER' ||
          parsed.category === 'SOURCE_SWITCH' ||
          parsed.category === 'BUG_MARK' ||
          parsed.category === 'CRASH'
        ) {
          bridge.logAppEvent(
            parsed.level,
            parsed.category,
            parsed.event,
            parsed.details ? JSON.stringify(parsed.details) : '{}',
          );
        }
      } catch {
        /* ignore malformed native bridge fallback entry */
      }
    }
  }
}

function enqueueNativeJsonl(entry: BetaLogEntry, immediate = false): void {
  if (typeof window === 'undefined') return;
  const bridge = getNativeBetaLoggerBridge();
  if (!bridge?.logBatchJsonl && !bridge?.logAppEvent) return;
  try {
    nativeBatchQueue.push(JSON.stringify(entry));
  } catch {
    return;
  }
  if (immediate || nativeBatchQueue.length >= MAX_NATIVE_BATCH_SIZE) {
    flushNativeBatch();
    return;
  }
  if (!nativeBatchTimer) {
    nativeBatchTimer = setTimeout(() => {
      flushNativeBatch();
    }, NATIVE_BATCH_FLUSH_MS);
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
  flushNativeBatch();
  persistSynchronouslyToLocalStorage();
  void persistToIndexedDb(logEntries);
}

function normalizeLoadedEntry(raw: Partial<BetaLogEntry>): BetaLogEntry {
  const ts = typeof raw.ts === 'string' && raw.ts ? raw.ts : new Date().toISOString();
  const tsMs = typeof raw.tsMs === 'number' && Number.isFinite(raw.tsMs) ? raw.tsMs : Date.parse(ts) || Date.now();
  const id = Number(raw.id || raw.seq || nextSeqId++);
  return {
    id,
    seq: Number(raw.seq || id),
    ts,
    tsMs,
    elapsedMs: Number(raw.elapsedMs || Math.max(0, tsMs - BOOT_AT_MS)),
    level: raw.level || 'info',
    category: raw.category || 'APP',
    event: String(raw.event || 'unknown').slice(0, 120),
    sessionId: typeof raw.sessionId === 'string' && raw.sessionId ? raw.sessionId : 'prev',
    traceId: typeof raw.traceId === 'string' ? raw.traceId : null,
    jobId: typeof raw.jobId === 'string' ? raw.jobId : null,
    trackId: typeof raw.trackId === 'string' ? raw.trackId : null,
    thread: typeof raw.thread === 'string' ? raw.thread : 'js-main',
    process: typeof raw.process === 'string' ? raw.process : 'webview',
    source: raw.source || 'js',
    ...(raw.details ? { details: raw.details } : {}),
    ...(raw.data ? { data: raw.data } : {}),
    error: typeof raw.error === 'string' ? raw.error : null,
    stack: typeof raw.stack === 'string' ? raw.stack : null,
  };
}

export function initBetaLogger(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<BetaLogEntry>[];
      if (Array.isArray(parsed)) {
        logEntries = parsed.slice(-MAX_IN_MEMORY_ENTRIES).map(normalizeLoadedEntry);
        const maxId = logEntries.reduce((m, e) => Math.max(m, Number(e.id || 0)), 0);
        nextSeqId = Math.max(nextSeqId, maxId + 1);
      }
    }
  } catch {
    /* ignore */
  }

  void loadFromIndexedDb().then((idbEntries) => {
    if (!idbEntries || idbEntries.length === 0) return;
    const normalized = idbEntries.map((item) => normalizeLoadedEntry(item));
    if (logEntries.length === 0) {
      logEntries = normalized.slice(-MAX_IN_MEMORY_ENTRIES);
    } else {
      const seen = new Set(logEntries.map((e) => `${e.ts}|${e.category}|${e.event}`));
      const merged = [...normalized];
      for (const item of logEntries) {
        const key = `${item.ts}|${item.category}|${item.event}`;
        if (!seen.has(key)) merged.push(item);
      }
      merged.sort((a, b) => a.tsMs - b.tsMs);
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
  const conn = (navigator as Navigator & {
    connection?: { effectiveType?: string; type?: string; downlink?: number; saveData?: boolean };
  }).connection;

  logBetaEvent('APP', 'boot', {
    runtime,
    origin: window.location?.origin || '',
    apiOrigin: getApiOrigin(),
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    isBetaClone: isBetaBuildMode(),
    nativePackage: nativeStats?.packageName || null,
    connection: conn
      ? {
          effectiveType: conn.effectiveType,
          type: conn.type,
          downlink: conn.downlink,
          saveData: conn.saveData,
        }
      : null,
    ua: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 180) : '',
  });

  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    void navigator.storage
      .estimate()
      .then((est) => {
        logBetaEvent('APP', 'storage_estimate', {
          usageBytes: est.usage ?? null,
          quotaBytes: est.quota ?? null,
        });
      })
      .catch((err) => {
        logBetaEvent('APP', 'storage_estimate_failed', { error: err }, 'warn');
      });
  }

  window.addEventListener('error', (ev) => {
    logBetaEvent(
      'CRASH',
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
      'CRASH',
      'unhandled_rejection',
      {
        reason: ev.reason,
        error: ev.reason instanceof Error ? ev.reason : String(ev.reason),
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

  window.addEventListener('online', () => {
    lastOfflineAtMs = 0;
    logBetaEvent('NETWORK', 'network_online');
  });
  window.addEventListener('offline', () => {
    lastOfflineAtMs = Date.now();
    logBetaEvent('NETWORK', 'network_offline', undefined, 'warn');
  });

  const origError = console.error.bind(console);
  const origWarn = console.warn.bind(console);

  console.error = (...args: unknown[]) => {
    try {
      const msg = args
        .map((a) =>
          a instanceof Error
            ? `${a.name}: ${a.message}`
            : typeof a === 'string'
              ? a
              : JSON.stringify(sanitizeLogValue(a)),
        )
        .join(' ')
        .slice(0, 900);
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
        .map((a) =>
          a instanceof Error
            ? `${a.name}: ${a.message}`
            : typeof a === 'string'
              ? a
              : JSON.stringify(sanitizeLogValue(a)),
        )
        .join(' ')
        .slice(0, 600);
      if (
        msg &&
        !msg.includes('[BetaDiag]') &&
        !msg.includes('Download the React DevTools')
      ) {
        const isWebChannelTransportErr =
          /@firebase\/firestore:.*WebChannelConnection RPC '(Listen|Write)' stream .* transport errored/i.test(
            msg,
          );
        const isOfflineOrRecent =
          (typeof navigator !== 'undefined' && navigator.onLine === false) ||
          (lastOfflineAtMs > 0 && Date.now() - lastOfflineAtMs < 15_000);
        if (isWebChannelTransportErr && isOfflineOrRecent) {
          logBetaEvent('APP', 'console_warn', { message: msg, offlineTransient: true }, 'info');
        } else {
          logBetaEvent('APP', 'console_warn', { message: msg }, 'warn');
        }
      }
    } catch {
      /* ignore */
    }
    origWarn(...args);
  };
}

export interface LogBetaEventOptions {
  traceId?: string | null;
  jobId?: string | null;
  trackId?: string | null;
  source?: 'js' | 'native' | 'worker';
  thread?: string;
  process?: string;
  error?: string | Error | null;
  stack?: string | null;
  immediateNativeFlush?: boolean;
}

export function logBetaEvent(
  category: BetaLogCategory,
  event: string,
  details?: Record<string, unknown>,
  level: BetaLogLevel = 'info',
  options?: LogBetaEventOptions,
): BetaLogEntry {
  const nowMs = Date.now();
  const seq = nextSeqId++;
  const sanitizedDetails = details
    ? (sanitizeLogValue(details) as Record<string, unknown>)
    : undefined;

  let errorStr: string | null = null;
  let stackStr: string | null = options?.stack ? redactSensitiveString(options.stack).slice(0, 1400) : null;

  const candidateErr = options?.error ?? details?.error ?? details?.err;
  if (candidateErr instanceof Error) {
    errorStr = redactSensitiveString(`${candidateErr.name}: ${candidateErr.message}`).slice(0, 900);
    if (!stackStr && candidateErr.stack) {
      stackStr = redactSensitiveString(candidateErr.stack).slice(0, 1400);
    }
  } else if (typeof candidateErr === 'string' && candidateErr.trim()) {
    errorStr = redactSensitiveString(candidateErr).slice(0, 900);
  } else if (candidateErr && typeof candidateErr === 'object' && 'message' in (candidateErr as Record<string, unknown>)) {
    errorStr = redactSensitiveString(String((candidateErr as Record<string, unknown>).message)).slice(0, 900);
    if (!stackStr && 'stack' in (candidateErr as Record<string, unknown>)) {
      stackStr = redactSensitiveString(String((candidateErr as Record<string, unknown>).stack)).slice(0, 1400);
    }
  }

  const inferredTrackId =
    options?.trackId ??
    (typeof sanitizedDetails?.trackId === 'string' ? sanitizedDetails.trackId : null);
  const inferredTraceId =
    options?.traceId ??
    (typeof sanitizedDetails?.traceId === 'string' ? sanitizedDetails.traceId : activeTraceId);
  const inferredJobId =
    options?.jobId ??
    (typeof sanitizedDetails?.jobId === 'string' ? sanitizedDetails.jobId : activeJobId);

  const entry: BetaLogEntry = {
    id: seq,
    seq,
    ts: new Date(nowMs).toISOString(),
    tsMs: nowMs,
    elapsedMs: Math.max(0, nowMs - BOOT_AT_MS),
    level,
    category,
    event: event.slice(0, 120),
    sessionId: SESSION_ID,
    traceId: inferredTraceId || null,
    jobId: inferredJobId || null,
    trackId: inferredTrackId || null,
    thread: options?.thread || 'js-main',
    process: options?.process || (typeof window !== 'undefined' ? 'webview' : 'node'),
    source: options?.source || 'js',
    ...(sanitizedDetails ? { details: sanitizedDetails, data: sanitizedDetails } : {}),
    error: errorStr,
    stack: stackStr,
  };

  if (!isDiagnosticLoggingEnabled()) {
    return entry;
  }

  if (typeof window !== 'undefined' && !initialized) {
    initBetaLogger();
  }

  logEntries.push(entry);
  if (logEntries.length > MAX_IN_MEMORY_ENTRIES) {
    const excess = logEntries.length - MAX_IN_MEMORY_ENTRIES;
    droppedCount += excess;
    logEntries = logEntries.slice(-MAX_IN_MEMORY_ENTRIES);
  }

  const urgent =
    options?.immediateNativeFlush ||
    level === 'error' ||
    level === 'anomaly' ||
    category === 'CRASH' ||
    category === 'BUG_MARK';
  enqueueNativeJsonl(entry, urgent);

  schedulePersist();
  notifySubscribers();
  return entry;
}

export function logAnomaly(
  event: string,
  details: Record<string, unknown>,
  options?: LogBetaEventOptions,
): BetaLogEntry {
  return logBetaEvent('APP', `anomaly:${event}`, details, 'anomaly', options);
}

/**
 * Phase 3: Automatic bug & anomaly detectors.
 * Every rule emits a structured `ANOMALY` log without changing playback/download behaviour.
 */
export const BetaAnomalyDetector = {
  reset(): void {
    anomalyState.resolveTimestampsByTrack.clear();
    anomalyState.playingSinceMsByTrack.clear();
    anomalyState.stateDesyncSinceMs = null;
    anomalyState.pendingTaps.clear();
  },

  checkDownloadFileSize(params: {
    trackId: string;
    durationSec?: number;
    expectedBytes?: number | null;
    actualBytes: number;
    traceId?: string | null;
  }): boolean {
    const minBytes =
      params.durationSec && params.durationSec > 0
        ? Math.round((0.8 * params.durationSec * 96_000) / 8)
        : 262_144;
    if (params.actualBytes < minBytes) {
      logAnomaly(
        'file_too_small',
        {
          trackId: params.trackId,
          durationSec: params.durationSec ?? null,
          actualBytes: params.actualBytes,
          minExpectedBytes: minBytes,
        },
        { trackId: params.trackId, traceId: params.traceId },
      );
      return true;
    }
    if (
      params.expectedBytes &&
      params.expectedBytes > 0 &&
      params.actualBytes !== params.expectedBytes
    ) {
      logAnomaly(
        'content_length_mismatch',
        {
          trackId: params.trackId,
          expectedBytes: params.expectedBytes,
          actualBytes: params.actualBytes,
        },
        { trackId: params.trackId, traceId: params.traceId },
      );
      return true;
    }
    return false;
  },

  recordResolveAttempt(trackId: string, nowMs = Date.now(), traceId?: string | null): boolean {
    const prev = anomalyState.resolveTimestampsByTrack.get(trackId) || [];
    const recent = prev.filter((ts) => nowMs - ts <= 30_000);
    recent.push(nowMs);
    anomalyState.resolveTimestampsByTrack.set(trackId, recent);
    if (recent.length >= 3) {
      logAnomaly(
        'resolve_loop',
        { trackId, attemptsIn30s: recent.length },
        { trackId, traceId },
      );
      return true;
    }
    return false;
  },

  checkPlaybackStall(params: {
    trackId: string;
    isPlaying: boolean;
    positionSec: number;
    nowMs?: number;
    traceId?: string | null;
  }): boolean {
    const nowMs = params.nowMs ?? Date.now();
    if (!params.isPlaying) {
      anomalyState.playingSinceMsByTrack.delete(params.trackId);
      return false;
    }
    const prev = anomalyState.playingSinceMsByTrack.get(params.trackId);
    if (!prev || Math.abs(params.positionSec - prev.posSec) >= 0.25) {
      anomalyState.playingSinceMsByTrack.set(params.trackId, {
        posSec: params.positionSec,
        atMs: nowMs,
      });
      return false;
    }
    if (nowMs - prev.atMs >= 3000) {
      logAnomaly(
        'playback_stall_3s',
        {
          trackId: params.trackId,
          stuckAtSec: params.positionSec,
          stalledMs: nowMs - prev.atMs,
        },
        { trackId: params.trackId, traceId: params.traceId },
      );
      anomalyState.playingSinceMsByTrack.set(params.trackId, {
        posSec: params.positionSec,
        atMs: nowMs,
      });
      return true;
    }
    return false;
  },

  checkStateDesync(params: {
    uiTrackId?: string | null;
    serviceTrackId?: string | null;
    widgetTrackId?: string | null;
    uiPlaying?: boolean;
    servicePlaying?: boolean;
    nowMs?: number;
  }): boolean {
    const nowMs = params.nowMs ?? Date.now();
    const trackMismatch =
      Boolean(params.uiTrackId && params.serviceTrackId && params.uiTrackId !== params.serviceTrackId) ||
      Boolean(params.uiTrackId && params.widgetTrackId && params.uiTrackId !== params.widgetTrackId);
    const playMismatch =
      typeof params.uiPlaying === 'boolean' &&
      typeof params.servicePlaying === 'boolean' &&
      params.uiPlaying !== params.servicePlaying;
    if (!trackMismatch && !playMismatch) {
      anomalyState.stateDesyncSinceMs = null;
      return false;
    }
    if (anomalyState.stateDesyncSinceMs === null) {
      anomalyState.stateDesyncSinceMs = nowMs;
      return false;
    }
    if (nowMs - anomalyState.stateDesyncSinceMs > 2000) {
      logAnomaly('state_desync', {
        durationMs: nowMs - anomalyState.stateDesyncSinceMs,
        uiTrackId: params.uiTrackId ?? null,
        serviceTrackId: params.serviceTrackId ?? null,
        widgetTrackId: params.widgetTrackId ?? null,
        uiPlaying: params.uiPlaying ?? null,
        servicePlaying: params.servicePlaying ?? null,
      });
      anomalyState.stateDesyncSinceMs = nowMs;
      return true;
    }
    return false;
  },

  checkDualEngine(activeEngines: string[], trackId?: string | null): boolean {
    if (activeEngines.length >= 2) {
      logAnomaly(
        'dual_engine_playing',
        { activeEngines, count: activeEngines.length },
        { trackId: trackId ?? null },
      );
      return true;
    }
    return false;
  },

  checkStaleResult(params: {
    requestedTrackId: string;
    currentTrackId: string | null;
    sourceLabel?: string | null;
    traceId?: string | null;
  }): boolean {
    if (params.currentTrackId && params.requestedTrackId !== params.currentTrackId) {
      logAnomaly(
        'stale_track_result',
        {
          requestedTrackId: params.requestedTrackId,
          currentTrackId: params.currentTrackId,
          sourceLabel: params.sourceLabel ?? null,
        },
        { trackId: params.requestedTrackId, traceId: params.traceId },
      );
      return true;
    }
    return false;
  },

  checkEmptyDownloadTarget(params: {
    trackId: string;
    videoId?: string | null;
    url?: string | null;
    traceId?: string | null;
  }): boolean {
    const emptyId = !params.videoId || !params.videoId.trim();
    const emptyUrl = !params.url || !params.url.trim();
    if (emptyId && emptyUrl) {
      logAnomaly(
        'empty_download_target',
        { trackId: params.trackId, videoId: params.videoId ?? null, url: params.url ?? null },
        { trackId: params.trackId, traceId: params.traceId },
      );
      return true;
    }
    return false;
  },

  recordTap(tapId: string, label: string, traceId: string, nowMs = Date.now()): void {
    anomalyState.pendingTaps.set(tapId, { label, atMs: nowMs, traceId });
  },

  resolveTap(tapId: string): void {
    anomalyState.pendingTaps.delete(tapId);
  },

  checkUnresponsiveTaps(nowMs = Date.now()): number {
    let flagged = 0;
    for (const [tapId, info] of anomalyState.pendingTaps.entries()) {
      if (nowMs - info.atMs > 3000) {
        logAnomaly(
          'unresponsive_tap',
          { tapId, label: info.label, waitedMs: nowMs - info.atMs },
          { traceId: info.traceId },
        );
        anomalyState.pendingTaps.delete(tapId);
        flagged += 1;
      }
    }
    return flagged;
  },
};

export function markBetaBug(
  note: string,
  stateSnapshot?: Record<string, unknown>,
): BetaLogEntry {
  const traceId = createTraceId('bug');
  const safeNote = redactSensitiveString((note || 'Bug marked by developer').trim()).slice(0, 500);
  const entry = logBetaEvent(
    'BUG_MARK',
    'user_marked_bug',
    {
      note: safeNote,
      snapshot: stateSnapshot ? sanitizeLogValue(stateSnapshot) : null,
    },
    'warn',
    { traceId, immediateNativeFlush: true },
  );
  const bridge = getNativeBetaLoggerBridge();
  if (bridge?.markBug) {
    try {
      bridge.markBug(safeNote, JSON.stringify(sanitizeLogValue(stateSnapshot || {})));
    } catch {
      /* ignore native markBug failure */
    }
  }
  flushBetaLogsToStorage();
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
  let anomalyCount = 0;
  for (const e of entries) {
    byCategory[e.category] = (byCategory[e.category] || 0) + 1;
    if (e.level === 'error') errorCount += 1;
    if (e.level === 'warn') warnCount += 1;
    if (e.level === 'anomaly') anomalyCount += 1;
  }
  const native = getNativeStatsSafe();
  return {
    totalAppLogs: entries.length,
    errorCount,
    warnCount,
    anomalyCount,
    droppedCount,
    nativeBytes: native?.bytes || 0,
    nativeLines: native?.lineCount || 0,
    ...(typeof native?.nativeLogLines === 'number'
      ? { nativeLogLines: native.nativeLogLines }
      : {}),
    ...(typeof native?.nativeJsonlLines === 'number'
      ? { nativeJsonlLines: native.nativeJsonlLines }
      : {}),
    nativeDroppedCount: native?.droppedCount || 0,
    isBetaClone: isBetaBuildMode(),
    packageName: native?.packageName || '',
    sessionId: SESSION_ID,
    byCategory,
  };
}

export function normalizeDiagnosticMessageSignature(raw: string): string {
  const cleaned = redactSensitiveString(raw)
    .trim()
    .replace(/^\[\d{4}-\d{2}-\d{2}T[\d:.]+Z\]\s*/i, '')
    .replace(/\b0x[0-9a-f]+\b/gi, '0x<id>')
    .replace(/Connection failed \d+ times/gi, 'Connection failed <n> times')
    .replace(/\belapsedMs=\d+/gi, 'elapsedMs=<ms>')
    .replace(/\bvideoId=[A-Za-z0-9_-]{11}(?=$|[\s,;.)\]])/g, 'videoId=<id>')
    .replace(/\bprocId=\S+/g, 'procId=<id>')
    .replace(/\bafter \d+ms\b/gi, 'after <ms>ms')
    .replace(/\bName:\s*Message:\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > 200 ? `${cleaned.slice(0, 197)}...` : cleaned;
}

const NATIVE_ISSUE_LINE_RE =
  /^\[([^\]]+)\]\s+\[(ERROR|WARN|ANOMALY)\]\s+\[([^\]]+)\](?:\s+\[trace=([^\]]+)\])?\s*(.*)$/i;

export function parseNativeIssueLines(nativeLogs: string): GroupedErrorSummaryItem[] {
  if (!nativeLogs || !nativeLogs.trim()) return [];
  const map = new Map<string, GroupedErrorSummaryItem>();
  for (const rawLine of nativeLogs.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = NATIVE_ISSUE_LINE_RE.exec(line);
    if (!match) continue;
    const ts = match[1];
    const level = match[2].toLowerCase() as BetaLogLevel;
    const tag = match[3].trim();
    const traceId = match[4]?.trim() || null;
    const msg = normalizeDiagnosticMessageSignature(match[5] || '');
    const key = `NATIVE|${level}|${tag}|${msg}`;
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
      existing.lastTs = ts;
      if (!existing.sampleTraceId && traceId) existing.sampleTraceId = traceId;
    } else {
      map.set(key, {
        key,
        level,
        category: 'NATIVE',
        event: tag,
        error: msg || null,
        count: 1,
        firstTs: ts,
        lastTs: ts,
        sampleTraceId: traceId,
        source: 'native',
      });
    }
  }
  return Array.from(map.values());
}

function deriveFirestoreReachableFromEntries(entries: BetaLogEntry[]): boolean | null {
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    const e = entries[i];
    if (e.category === 'AUTH_SYNC' && e.event === 'firestore_connectivity_check') {
      const ok = e.details?.ok ?? e.data?.ok;
      if (typeof ok === 'boolean') return ok;
    }
  }
  return null;
}

function buildGroupedErrorSummaryWithIssues(
  entries: BetaLogEntry[],
  nativeIssues: GroupedErrorSummaryItem[],
): GroupedErrorSummaryItem[] {
  const map = new Map<string, GroupedErrorSummaryItem>();
  for (const e of entries) {
    if (e.level !== 'error' && e.level !== 'warn' && e.level !== 'anomaly') continue;
    const rawDetailMsg =
      typeof e.details?.message === 'string' && e.details.message.trim()
        ? e.details.message
        : typeof e.data?.message === 'string' && e.data.message.trim()
          ? e.data.message
          : '';
    const rawSig = e.error || rawDetailMsg || '';
    const normalizedSig = rawSig ? normalizeDiagnosticMessageSignature(rawSig) : '';
    const key = `${e.category}|${e.level}|${e.event}|${normalizedSig}`;
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
      existing.lastTs = e.ts;
    } else {
      map.set(key, {
        key,
        level: e.level,
        category: e.category,
        event: e.event,
        error: normalizedSig || null,
        count: 1,
        firstTs: e.ts,
        lastTs: e.ts,
        sampleTraceId: e.traceId,
        source: e.source,
      });
    }
  }
  for (const nativeItem of nativeIssues) {
    map.set(nativeItem.key, nativeItem);
  }
  const severityRank = (lvl: BetaLogLevel) =>
    lvl === 'anomaly' ? 3 : lvl === 'error' ? 2 : lvl === 'warn' ? 1 : 0;
  return Array.from(map.values()).sort(
    (a, b) => b.count - a.count || severityRank(b.level) - severityRank(a.level),
  );
}

export function buildGroupedErrorSummary(
  entries = getBetaLogEntries(),
  nativeLogs = '',
): GroupedErrorSummaryItem[] {
  return buildGroupedErrorSummaryWithIssues(entries, parseNativeIssueLines(nativeLogs));
}

export async function clearAllBetaDiagnosticLogs(): Promise<void> {
  logEntries = [];
  nextSeqId = 1;
  droppedCount = 0;
  nativeBatchQueue = [];
  BetaAnomalyDetector.reset();
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  if (nativeBatchTimer) {
    clearTimeout(nativeBatchTimer);
    nativeBatchTimer = null;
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
  const lvl = entry.level.toUpperCase().padEnd(7, ' ');
  const cat = entry.category.padEnd(13, ' ');
  const traceTag = entry.traceId ? ` [trace=${entry.traceId}]` : '';
  const detailStr = entry.details ? ` | ${JSON.stringify(entry.details)}` : '';
  const errStr = entry.error ? ` | error=${entry.error}` : '';
  return `[${entry.ts}] [${lvl}] [${cat}]${traceTag} ${entry.event}${detailStr}${errStr}`;
}

export function buildBetaDiagnosticJsonl(): string {
  flushNativeBatch();
  const entries = getBetaLogEntries();
  const lines = entries.map((e) => JSON.stringify(e));
  const bridge = getNativeBetaLoggerBridge();
  let nativeJsonl = '';
  try {
    nativeJsonl = bridge?.getNativeJsonl?.() || '';
  } catch {
    nativeJsonl = '';
  }
  if (nativeJsonl.trim()) {
    lines.push(...nativeJsonl.trim().split(/\r?\n/));
  }
  return lines.join('\n') + (lines.length > 0 ? '\n' : '');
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
  firestoreReachable?: boolean | null;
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

  const allErrorsAndAnomalies = entries.filter(
    (e) => e.level === 'error' || e.level === 'anomaly',
  );
  const recentWarnings = entries
    .filter((e) => e.level === 'warn')
    .slice(-40);
  const issues = [...allErrorsAndAnomalies, ...recentWarnings].sort((a, b) => a.seq - b.seq);
  const nativeIssues = parseNativeIssueLines(nativeLogs);
  const groupedIssues = buildGroupedErrorSummaryWithIssues(entries, nativeIssues);
  const categoryLine = Object.entries(summary.byCategory)
    .map(([k, v]) => `${k}=${v}`)
    .join(' ');

  const firestoreReachable =
    context?.firestoreReachable !== undefined
      ? context.firestoreReachable
      : deriveFirestoreReachableFromEntries(entries);

  const featureRegistryReport = formatFeatureRegistryReport(
    evaluateFeatureRegistry({
      isBetaBuild: summary.isBetaClone || isDiagnosticLoggingEnabled(),
      packageName: summary.packageName || undefined,
      offlineCount: context?.offlineCount,
      totalTracks: context?.totalTracks,
      cloudUserUid: context?.cloudUserUid,
      firestoreReachable,
    }),
  );

  let nativeAnomalyCount = 0;
  let nativeErrorCount = 0;
  let nativeWarnCount = 0;
  for (const item of nativeIssues) {
    if (item.level === 'anomaly') nativeAnomalyCount += item.count;
    else if (item.level === 'error') nativeErrorCount += item.count;
    else if (item.level === 'warn') nativeWarnCount += item.count;
  }
  const parsedNativeLogLines = nativeLogs.trim()
    ? nativeLogs.trim().split(/\r?\n/).length
    : 0;
  const nativeLogLinesCount = summary.nativeLogLines ?? parsedNativeLogLines;
  const nativeJsonlLinesCount = summary.nativeJsonlLines ?? summary.nativeLines;

  const lines: string[] = [
    '============================================================',
    'KOVA BETA DIAGNOSTIC REPORT',
    '============================================================',
    `GeneratedAt       : ${new Date().toISOString()}`,
    `SessionId         : ${summary.sessionId}`,
    `BetaClone         : ${summary.isBetaClone ? 'YES' : 'NO'}`,
    `PackageName       : ${summary.packageName || 'web/desktop'}`,
    `InstalledAPKMeta  : ${installedAndroidMeta || (context?.installedVersionName ? `${context.installedVersionName} (${context.installedVersionCode ?? '?'})` : 'N/A')}`,
    `RuntimeKind       : ${runtime}`,
    `Origin            : ${typeof window !== 'undefined' ? window.location?.origin : 'ssr'}`,
    `ApiOrigin         : ${typeof window !== 'undefined' ? getApiOrigin() : 'N/A'}`,
    `Online            : ${typeof navigator !== 'undefined' ? String(navigator.onLine) : 'N/A'}`,
    `Screen            : ${typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'N/A'}`,
    `UserAgent         : ${typeof navigator !== 'undefined' ? navigator.userAgent : 'N/A'}`,
    `CloudUser         : ${context?.cloudUserUid ? `${redactUidForLog(context.cloudUserUid)} (${redactEmailForLog(context.cloudUserEmail)})` : 'SignedOut'}`,
    `AppState          : nav=${context?.activeNav || '?'} playing=${String(Boolean(context?.isPlaying))} track="${context?.currentTrackTitle || 'None'}" artist="${context?.currentTrackArtist || ''}" source="${context?.activeSourceLabel || 'None'}" offline=${context?.offlineCount ?? '?'}/${context?.totalTracks ?? '?'}`,
    `Counts            : appLogs=${summary.totalAppLogs} errors=${summary.errorCount} warnings=${summary.warnCount} anomalies=${summary.anomalyCount + nativeAnomalyCount} (app=${summary.anomalyCount}, native=${nativeAnomalyCount}) nativeErrors=${nativeErrorCount} nativeWarnings=${nativeWarnCount} dropped=${summary.droppedCount} nativeLogLines=${nativeLogLinesCount} nativeJsonlLines=${nativeJsonlLinesCount} nativeLines=${summary.nativeLines} nativeBytes=${summary.nativeBytes} nativeDropped=${summary.nativeDroppedCount}`,
    `Categories        : ${categoryLine || 'none'}`,
    '',
    '------------------------------------------------------------',
    `GROUPED ERROR & ANOMALY COUNTS (${groupedIssues.length} groups)`,
    '------------------------------------------------------------',
    ...(groupedIssues.length > 0
      ? groupedIssues.map(
          (g) =>
            `${String(g.count).padStart(4, ' ')}x [${g.level.toUpperCase()}] ${g.category}.${g.event}${g.error ? ` — ${g.error}` : ''} (sampleTrace=${g.sampleTraceId || 'none'})`,
        )
      : ['(No grouped warnings, anomalies, or errors)']),
    '',
    '------------------------------------------------------------',
    'FEATURE REGISTRY SNAPSHOT',
    '------------------------------------------------------------',
    featureRegistryReport,
    '',
    '------------------------------------------------------------',
    `HIGHLIGHTED ERRORS & WARNINGS (${issues.length} entries: ${allErrorsAndAnomalies.length} errors/anomalies, ${recentWarnings.length} recent warnings)`,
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

export function buildBetaDiagnosticBundleFiles(
  context?: BetaDiagnosticReportContext,
): Record<string, string> {
  const entries = getBetaLogEntries();
  const summary = getBetaDiagnosticSummary();
  const bridge = getNativeBetaLoggerBridge();
  let nativeLogs = '';
  try {
    nativeLogs = bridge?.getNativeLogs?.() || '';
  } catch {
    nativeLogs = '';
  }
  const grouped = buildGroupedErrorSummary(entries, nativeLogs);
  const crashes = entries.filter(
    (e) =>
      e.category === 'CRASH' ||
      e.level === 'anomaly' ||
      e.event === 'window_error' ||
      e.event === 'unhandled_rejection',
  );
  const firestoreReachable =
    context?.firestoreReachable !== undefined
      ? context.firestoreReachable
      : deriveFirestoreReachableFromEntries(entries);
  const registry = evaluateFeatureRegistry({
    isBetaBuild: summary.isBetaClone || isDiagnosticLoggingEnabled(),
    packageName: summary.packageName || undefined,
    offlineCount: context?.offlineCount,
    totalTracks: context?.totalTracks,
    cloudUserUid: context?.cloudUserUid,
    firestoreReachable,
  });

  const device = {
    generatedAt: new Date().toISOString(),
    sessionId: summary.sessionId,
    runtime: typeof window !== 'undefined' ? getAppRuntimeKind(readBrowserPlatformSignals()) : 'server',
    packageName: summary.packageName || 'web/desktop',
    isBetaClone: summary.isBetaClone,
    installedVersionName: context?.installedVersionName ?? null,
    installedVersionCode: context?.installedVersionCode ?? null,
    origin: typeof window !== 'undefined' ? window.location?.origin : 'ssr',
    apiOrigin: typeof window !== 'undefined' ? getApiOrigin() : null,
    online: typeof navigator !== 'undefined' ? navigator.onLine : null,
    screen: typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : null,
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
  };

  const stateSnapshot = {
    activeNav: context?.activeNav ?? null,
    isPlaying: Boolean(context?.isPlaying),
    currentTrackTitle: context?.currentTrackTitle ?? null,
    currentTrackArtist: context?.currentTrackArtist ?? null,
    activeSourceLabel: context?.activeSourceLabel ?? null,
    offlineCount: context?.offlineCount ?? null,
    totalTracks: context?.totalTracks ?? null,
    cloudUser: context?.cloudUserUid
      ? {
          uid: redactUidForLog(context.cloudUserUid),
          email: redactEmailForLog(context.cloudUserEmail),
        }
      : null,
    featureRegistrySummary: {
      total: registry.totalFeatures,
      active: registry.activeCount,
    },
  };

  return {
    'events.jsonl': buildBetaDiagnosticJsonl(),
    'summary.json': JSON.stringify({ summary, groupedIssues: grouped }, null, 2),
    'device.json': JSON.stringify(device, null, 2),
    'state-snapshot.json': JSON.stringify(stateSnapshot, null, 2),
    'crashes.json': JSON.stringify(crashes, null, 2),
    'report.txt': buildBetaDiagnosticReport(context),
  };
}

export async function exportBetaDiagnosticZip(context?: BetaDiagnosticReportContext): Promise<{
  ok: boolean;
  via: 'android' | 'web' | 'error';
  fileName: string;
  location: string;
  bytes: number;
  error?: string;
}> {
  flushBetaLogsToStorage();
  const files = buildBetaDiagnosticBundleFiles(context);
  const zipBytes = buildZipArchive(files);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const fileName = `kova-beta-diagnostics-${stamp}.zip`;

  const bridge = getNativeBetaLoggerBridge();
  if (bridge?.saveBinaryToDownloads) {
    try {
      const b64 = uint8ArrayToBase64(zipBytes);
      const rawRes = bridge.saveBinaryToDownloads(fileName, b64, 'application/zip');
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
          bytes: zipBytes.byteLength,
        };
      }
      logBetaEvent('APP', 'beta_zip_native_save_failed', { error: parsed.error }, 'warn');
    } catch (err) {
      logBetaEvent('APP', 'beta_zip_native_save_exception', { error: err }, 'warn');
    }
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    try {
      const copyBuf = new Uint8Array(zipBytes.byteLength);
      copyBuf.set(zipBytes);
      const blob = new Blob([copyBuf], { type: 'application/zip' });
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
        bytes: zipBytes.byteLength,
      };
    } catch (err) {
      return {
        ok: false,
        via: 'error',
        fileName,
        location: '',
        bytes: zipBytes.byteLength,
        error: err instanceof Error ? err.message : 'ZIP download failed',
      };
    }
  }

  return {
    ok: false,
    via: 'error',
    fileName,
    location: '',
    bytes: zipBytes.byteLength,
    error: 'ZIP export unavailable outside interactive app',
  };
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
      logBetaEvent('APP', 'beta_log_native_save_exception', { error: err }, 'warn');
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
