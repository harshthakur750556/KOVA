export interface GoogleHandoffCredentials {
  idToken?: string;
  accessToken?: string;
  email?: string;
  displayName?: string;
  error?: string;
}

const DEFAULT_AUTH_ORIGIN = 'https://kova.harshthakur750556.workers.dev';

/**
 * Firebase signInWithPopup opens `*.firebaseapp.com/__/auth/handler` in an external Chrome tab
 * inside Capacitor Android WebView (no window.opener channel), which triggers Firebase's
 * "The requested action is invalid." page. Only allow popups on web, PWA, and Electron desktop
 * (where Electron opens a real child popup BrowserWindow).
 */
export function canUseFirebasePopupInRuntime(
  runtimeKind: 'web' | 'desktop_app' | 'mobile_app' | 'pwa',
): boolean {
  return runtimeKind !== 'mobile_app';
}

export function shouldFallbackToBrowserHandoffOnNativeError(code?: string | number | null): boolean {
  if (code === 12501 || code === '12501') return false;
  const normalized = String(code ?? '').trim().toUpperCase();
  if (
    normalized === 'CANCELLED' ||
    normalized === 'CANCELED' ||
    normalized === 'AUTH/POPUP-CLOSED-BY-USER' ||
    normalized === 'AUTH/CANCELLED-POPUP-REQUEST'
  ) {
    return false;
  }
  return true;
}

export function buildExternalGoogleLoginUrl(params: {
  mode: 'desktop' | 'android';
  callbackUrl?: string;
  webOrigin?: string;
  scheme?: 'kova' | 'kova-beta';
}): string {
  const origin = (params.webOrigin || '').trim().replace(/\/+$/, '') || DEFAULT_AUTH_ORIGIN;
  const qs = new URLSearchParams({ mode: params.mode });
  if (params.callbackUrl) {
    qs.set('callback', params.callbackUrl);
  }
  if (params.scheme === 'kova-beta') {
    qs.set('scheme', 'kova-beta');
    qs.set('beta', '1');
  }
  return `${origin}/auth/app-login?${qs.toString()}`;
}

function encodeBase64Url(input: string): string {
  const b64 =
    typeof Buffer !== 'undefined'
      ? Buffer.from(input, 'utf8').toString('base64')
      : (() => {
          const bytes = new TextEncoder().encode(input);
          let bin = '';
          for (const b of bytes) bin += String.fromCharCode(b);
          return btoa(bin);
        })();
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function encodeGoogleHandoffToken(creds: GoogleHandoffCredentials): string {
  const payload = {
    ...(creds.idToken ? { idToken: creds.idToken } : {}),
    ...(creds.accessToken ? { accessToken: creds.accessToken } : {}),
    ...(creds.email ? { email: creds.email } : {}),
    ...(creds.displayName ? { displayName: creds.displayName } : {}),
  };
  const json = JSON.stringify(payload);
  return `kova_auth_v1.${encodeBase64Url(json)}`;
}

function decodeBase64Url(input: string): string {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  const padded = normalized + pad;
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(padded, 'base64').toString('utf8');
  }
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function parseGoogleHandoffInput(raw: string): GoogleHandoffCredentials | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;

  if (
    trimmed.startsWith('kova://') ||
    trimmed.startsWith('kova-beta://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://')
  ) {
    try {
      const parsed = new URL(trimmed);
      const idToken = parsed.searchParams.get('idToken') || parsed.searchParams.get('id_token') || undefined;
      const accessToken = parsed.searchParams.get('accessToken') || parsed.searchParams.get('access_token') || undefined;
      const email = parsed.searchParams.get('email') || undefined;
      const displayName = parsed.searchParams.get('displayName') || undefined;
      const error = parsed.searchParams.get('error') || undefined;
      if (error) return { error };
      if (idToken || accessToken) {
        return { idToken, accessToken, email, displayName };
      }
    } catch {
      return null;
    }
  }

  if (trimmed.startsWith('kova_auth_v1.')) {
    try {
      const json = decodeBase64Url(trimmed.slice('kova_auth_v1.'.length));
      const obj = JSON.parse(json) as GoogleHandoffCredentials;
      if (obj && (obj.idToken || obj.accessToken)) {
        return {
          idToken: obj.idToken || undefined,
          accessToken: obj.accessToken || undefined,
          email: obj.email || undefined,
          displayName: obj.displayName || undefined,
        };
      }
    } catch {
      return null;
    }
  }

  if (trimmed.startsWith('{')) {
    try {
      const obj = JSON.parse(trimmed) as GoogleHandoffCredentials;
      if (obj && (obj.idToken || obj.accessToken)) {
        return {
          idToken: obj.idToken || undefined,
          accessToken: obj.accessToken || undefined,
          email: obj.email || undefined,
          displayName: obj.displayName || undefined,
        };
      }
    } catch {
      return null;
    }
  }

  if (/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(trimmed)) {
    return { idToken: trimmed };
  }

  return null;
}

export function buildAndroidDeepLink(
  creds: GoogleHandoffCredentials,
  scheme: 'kova' | 'kova-beta' = 'kova',
): string {
  const qs = new URLSearchParams();
  if (creds.idToken) qs.set('idToken', creds.idToken);
  if (creds.accessToken) qs.set('accessToken', creds.accessToken);
  if (creds.email) qs.set('email', creds.email);
  if (creds.displayName) qs.set('displayName', creds.displayName);
  if (creds.error) qs.set('error', creds.error);
  return `${scheme}://auth?${qs.toString()}`;
}
