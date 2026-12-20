'use client';

import { useEffect } from 'react';
import { getApiOrigin, resolveApiUrl } from '@/lib/api-url';

function patchFetchForApiOrigin() {
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') return;
  const origin = getApiOrigin();
  if (!origin) return;

  const w = window as typeof window & { __kovaFetchPatched?: boolean };
  if (w.__kovaFetchPatched) return;
  w.__kovaFetchPatched = true;

  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === 'string' && input.startsWith('/api/')) {
      return nativeFetch(resolveApiUrl(input, origin), init);
    }
    if (input instanceof URL && input.pathname.startsWith('/api/') && input.origin === window.location.origin) {
      return nativeFetch(resolveApiUrl(`${input.pathname}${input.search}`, origin), init);
    }
    if (typeof Request !== 'undefined' && input instanceof Request) {
      try {
        const reqUrl = new URL(input.url);
        if (reqUrl.pathname.startsWith('/api/') && reqUrl.origin === window.location.origin) {
          const rewritten = new Request(resolveApiUrl(`${reqUrl.pathname}${reqUrl.search}`, origin), input);
          return nativeFetch(rewritten, init);
        }
      } catch {
        /* leave request unchanged */
      }
    }
    return nativeFetch(input, init);
  };
}

// Run immediately at module load so child useEffects (like /admin analytics fetches) never race ahead
if (typeof window !== 'undefined') {
  patchFetchForApiOrigin();
}

export function ApiOriginBridge() {
  useEffect(() => {
    patchFetchForApiOrigin();
  }, []);

  return null;
}
