'use client';

import { useEffect } from 'react';
import { getApiOrigin, resolveApiUrl } from '@/lib/api-url';

export function ApiOriginBridge() {
  useEffect(() => {
    const origin = getApiOrigin();
    if (!origin || typeof window === 'undefined' || typeof window.fetch !== 'function') {
      return;
    }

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
      return nativeFetch(input, init);
    };
  }, []);

  return null;
}
