'use client';

import { useEffect } from 'react';
import { getApiOrigin, isPackagedAppRuntime, resolveApiUrl } from '@/lib/api-url';
import { handleClientIndependentApiFallback } from '@/lib/client-music-fallback';
import {
  clearCachedAvailableAuthOrigin,
  resolveAvailableAuthOrigin,
} from '@/lib/hosting';

let lastMirrorOutageAt = 0;
const MIRROR_OUTAGE_COOLDOWN_MS = 45_000;

function extractRelativeApiPath(input: RequestInfo | URL): string | null {
  if (typeof window === 'undefined') return null;
  if (typeof input === 'string' && input.startsWith('/api/')) {
    return input;
  }
  if (input instanceof URL && input.pathname.startsWith('/api/') && input.origin === window.location.origin) {
    return `${input.pathname}${input.search}`;
  }
  if (typeof Request !== 'undefined' && input instanceof Request) {
    try {
      const reqUrl = new URL(input.url);
      if (reqUrl.pathname.startsWith('/api/') && reqUrl.origin === window.location.origin) {
        return `${reqUrl.pathname}${reqUrl.search}`;
      }
    } catch {
      /* ignore */
    }
  }
  return null;
}

async function fetchWithMultiMirrorAndFallback(
  relPath: string,
  init: RequestInit | undefined,
  nativeFetch: typeof fetch,
  packagedMobile: boolean,
): Promise<Response> {
  if (!packagedMobile) {
    // Web browser OR Desktop Electron embedded local Next.js server -> hit local /api/* first!
    try {
      const res = await nativeFetch(relPath, init);
      if (res.ok || (res.status < 500 && res.status !== 402 && res.status !== 404)) {
        return res;
      }
      const fallback = await handleClientIndependentApiFallback(relPath, init, nativeFetch);
      return fallback || res;
    } catch (err) {
      const fallback = await handleClientIndependentApiFallback(relPath, init, nativeFetch);
      if (fallback) return fallback;
      throw err;
    }
  }

  // Packaged mobile shell (Capacitor / static export without local Node server):
  // Skip slow remote outage probes briefly if mirrors just failed and serve client fallback instantly
  const inOutageCooldown = Date.now() - lastMirrorOutageAt < MIRROR_OUTAGE_COOLDOWN_MS;
  if (inOutageCooldown && !relPath.startsWith('/api/audio-proxy')) {
    const fastFallback = await handleClientIndependentApiFallback(relPath, init, nativeFetch);
    if (fastFallback) return fastFallback;
  }

  const origin = getApiOrigin();
  try {
    const res = await nativeFetch(resolveApiUrl(relPath, origin), init);
    if (res.ok || (res.status < 500 && res.status !== 402 && res.status !== 404)) {
      return res;
    }
    clearCachedAvailableAuthOrigin(origin);
    const liveOrigin = await resolveAvailableAuthOrigin({
      currentOrigin: window.location.origin,
      configuredOrigin: process.env.NEXT_PUBLIC_KOVA_API_ORIGIN,
      forceRefresh: true,
    });
    if (liveOrigin && liveOrigin !== origin) {
      const retry = await nativeFetch(resolveApiUrl(relPath, liveOrigin), init);
      if (retry.ok || (retry.status < 500 && retry.status !== 402)) {
        return retry;
      }
    }
    lastMirrorOutageAt = Date.now();
    const fallback = await handleClientIndependentApiFallback(relPath, init, nativeFetch);
    return fallback || res;
  } catch (err) {
    clearCachedAvailableAuthOrigin(origin);
    lastMirrorOutageAt = Date.now();
    const fallback = await handleClientIndependentApiFallback(relPath, init, nativeFetch);
    if (fallback) return fallback;
    throw err;
  }
}

function patchFetchForApiOrigin() {
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') return;

  const w = window as typeof window & { __kovaFetchPatched?: boolean };
  if (w.__kovaFetchPatched) return;
  w.__kovaFetchPatched = true;

  const nativeFetch = window.fetch.bind(window);
  const packagedMobile = isPackagedAppRuntime();

  if (packagedMobile) {
    void resolveAvailableAuthOrigin({
      currentOrigin: window.location.origin,
      configuredOrigin: process.env.NEXT_PUBLIC_KOVA_API_ORIGIN,
    });
  }

  const patchedFetch: typeof fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const relPath = extractRelativeApiPath(input);
    if (!relPath) {
      return nativeFetch(input, init);
    }

    const reqInit: RequestInit | undefined =
      init ||
      (typeof Request !== 'undefined' && input instanceof Request
        ? {
            method: input.method,
            headers: input.headers,
            signal: input.signal,
          }
        : undefined);

    return fetchWithMultiMirrorAndFallback(relPath, reqInit, nativeFetch, packagedMobile);
  };

  try {
    const descriptor = Object.getOwnPropertyDescriptor(window, 'fetch');
    if (!descriptor || descriptor.configurable) {
      Object.defineProperty(window, 'fetch', {
        value: patchedFetch,
        writable: true,
        configurable: true,
        enumerable: true,
      });
    } else if (descriptor.writable || typeof descriptor.set === 'function') {
      window.fetch = patchedFetch;
    }
  } catch {
    // Some preview iframes / browsers expose a read-only getter-only window.fetch; keep native fetch safely
  }
}

// Run immediately at module load so child useEffects (like /admin analytics or Home catalog) never race ahead
if (typeof window !== 'undefined') {
  patchFetchForApiOrigin();
}

export function ApiOriginBridge() {
  useEffect(() => {
    patchFetchForApiOrigin();
  }, []);

  return null;
}
