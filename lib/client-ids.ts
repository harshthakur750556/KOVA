const SESSION_ID_STORAGE_KEY = 'kova.analytics.sessionId';
const VISITOR_ID_STORAGE_KEY = 'kova.analytics.visitorId';
const SAFE_ID_RX = /^[a-zA-Z0-9_-]{8,128}$/;

export function isValidClientId(value: string | null | undefined): value is string {
  return typeof value === 'string' && SAFE_ID_RX.test(value);
}

export function rotateClientSessionId(): string {
  const created = `ks_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  if (typeof window === 'undefined') return created;
  try {
    window.sessionStorage.setItem(SESSION_ID_STORAGE_KEY, created);
  } catch {
    /* ignore storage errors */
  }
  return created;
}

export function getOrCreateClientSessionId(): string {
  if (typeof window === 'undefined') return 'server-session';
  try {
    const existing = window.sessionStorage.getItem(SESSION_ID_STORAGE_KEY);
    if (isValidClientId(existing)) {
      return existing;
    }
    return rotateClientSessionId();
  } catch {
    return `ks_${Date.now().toString(36)}`;
  }
}

export function getOrCreateVisitorId(): string {
  if (typeof window === 'undefined') return 'server-visitor';
  try {
    const existing = window.localStorage.getItem(VISITOR_ID_STORAGE_KEY);
    if (isValidClientId(existing)) {
      return existing;
    }
    const created = `kv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(VISITOR_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return `kv_${Date.now().toString(36)}`;
  }
}
