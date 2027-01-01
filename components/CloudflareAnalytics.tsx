'use client';

import { useEffect, useRef } from 'react';
import Script from 'next/script';
import { usePathname } from 'next/navigation';
import {
  CF_WEB_ANALYTICS_SCRIPT_SRC,
  getCloudflareBeaconToken,
  getUtcDayKey,
} from '@/lib/cloudflare-analytics';
import { resolveApiUrl } from '@/lib/api-url';

export function CloudflareAnalytics() {
  const pathname = usePathname();
  const token = getCloudflareBeaconToken();
  const lastPingRef = useRef<string>('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const route = pathname || window.location.pathname || '/';
    const dayKey = getUtcDayKey();
    const dedupeKey = `${dayKey}:${route}`;
    if (lastPingRef.current === dedupeKey) return;
    lastPingRef.current = dedupeKey;

    try {
      const storageKey = 'kova_cf_daily_ping_v1';
      const prev = window.sessionStorage.getItem(storageKey);
      if (prev === dedupeKey) return;
      window.sessionStorage.setItem(storageKey, dedupeKey);
    } catch {
      // sessionStorage unavailable
    }

    const endpoint = resolveApiUrl('/api/analytics/cloudflare-beacon');
    const payload = JSON.stringify({
      route,
      referrer: typeof document !== 'undefined' ? document.referrer : '',
      viewportWidth: window.innerWidth || 1280,
    });
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        const blob = new Blob([payload], { type: 'application/json' });
        if (navigator.sendBeacon(endpoint, blob)) {
          return;
        }
      }
      void fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Best-effort analytics ping
    }
  }, [pathname]);

  if (!token) return null;

  return (
    <Script
      src={CF_WEB_ANALYTICS_SCRIPT_SRC}
      strategy="afterInteractive"
      defer
      data-cf-beacon={JSON.stringify({ token, spa: true })}
    />
  );
}

export default CloudflareAnalytics;
