'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { track } from '@vercel/analytics';
import { Analytics, type BeforeSendEvent } from '@vercel/analytics/next';
import {
  getOrCreateClientSessionId,
  getOrCreateVisitorId,
  recordVercelAnalyticsEvent,
} from '@/lib/firebase';
import {
  deriveRegionFromLocaleAndTimezone,
  normalizeReferrerHost,
  parseUserAgentInfo,
  type WebVitalMetricName,
} from '@/lib/vercel-analytics-bridge';

function collectClientContext(overrideUrl?: string) {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const viewportWidth = typeof window !== 'undefined' ? Math.max(100, window.innerWidth || 1280) : 1280;
  const { device, os, browser } = parseUserAgentInfo(ua, viewportWidth);

  let route = '/';
  let utmSource: string | undefined;
  let utmMedium: string | undefined;
  let utmCampaign: string | undefined;
  let currentHost: string | undefined;

  if (typeof window !== 'undefined') {
    currentHost = window.location.hostname;
    try {
      const parsed = overrideUrl ? new URL(overrideUrl, window.location.origin) : new URL(window.location.href);
      route = parsed.pathname || '/';
      utmSource = parsed.searchParams.get('utm_source') || undefined;
      utmMedium = parsed.searchParams.get('utm_medium') || undefined;
      utmCampaign = parsed.searchParams.get('utm_campaign') || undefined;
    } catch {
      route = window.location.pathname || '/';
    }
  }

  const referrer = normalizeReferrerHost(
    typeof document !== 'undefined' ? document.referrer : '',
    currentHost,
  );
  const timezone =
    typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : undefined;
  const language = typeof navigator !== 'undefined' ? navigator.language : undefined;
  const region = deriveRegionFromLocaleAndTimezone(timezone, language);

  return {
    route,
    referrer,
    utmSource,
    utmMedium,
    utmCampaign,
    device,
    os,
    browser,
    region,
    viewportWidth,
    sessionId: getOrCreateClientSessionId(),
    visitorId: getOrCreateVisitorId(),
  };
}

/**
 * Emits a real custom event to BOTH `@vercel/analytics` (`track()`) AND
 * KOVA's live real-time Firestore Vercel Analytics stream for `/admin`.
 */
export function trackKovaAnalyticsEvent(
  name: string,
  props?: Record<string, string | number | boolean | null | undefined>,
): void {
  const cleanName = name.trim().slice(0, 80);
  if (!cleanName || typeof window === 'undefined') return;

  const cleanProps: Record<string, string | number | boolean> = {};
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v !== null && v !== undefined && v !== '') {
        cleanProps[k] = v;
      }
    }
  }

  try {
    track(cleanName, Object.keys(cleanProps).length > 0 ? cleanProps : undefined);
  } catch {
    // Non-blocking if Vercel Analytics script is blocked by browser privacy extensions
  }

  const ctx = collectClientContext();
  const propsSummary =
    Object.keys(cleanProps).length > 0
      ? Object.entries(cleanProps)
          .map(([k, v]) => `${k}=${String(v)}`)
          .join(', ')
          .slice(0, 280)
      : undefined;

  void recordVercelAnalyticsEvent({
    kind: 'event',
    name: cleanName,
    ...ctx,
    propsSummary,
  });
}

export function KovaVercelAnalytics() {
  const pathname = usePathname();
  const lastRecordedRouteRef = useRef<string>('');
  const lastRecordedAtRef = useRef<number>(0);
  const sessionStartedAtRef = useRef<number>(0);
  const vitalsSentRef = useRef<Set<WebVitalMetricName>>(new Set());

  // Mirror real route pageviews immediately into Firestore (even on local/preview origins
  // where Vercel's edge beacon script may be deferred or blocked) and deduplicate with beforeSend.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (sessionStartedAtRef.current === 0) {
      sessionStartedAtRef.current = Date.now();
    }
    const route = pathname || window.location.pathname || '/';
    const now = Date.now();
    if (lastRecordedRouteRef.current === route && now - lastRecordedAtRef.current < 1500) {
      return;
    }
    lastRecordedRouteRef.current = route;
    lastRecordedAtRef.current = now;

    const ctx = collectClientContext();
    void recordVercelAnalyticsEvent({
      kind: 'pageview',
      name: 'pageview',
      ...ctx,
      route,
      durationMs: Math.max(0, now - sessionStartedAtRef.current),
    });
  }, [pathname]);

  // Capture real Core Web Vitals (TTFB, FCP, LCP, CLS, INP) using browser PerformanceObserver APIs
  useEffect(() => {
    if (typeof window === 'undefined' || typeof performance === 'undefined') return;

    const emitVital = (vitalName: WebVitalMetricName, value: number) => {
      if (!Number.isFinite(value) || value < 0) return;
      if (vitalsSentRef.current.has(vitalName)) return;
      vitalsSentRef.current.add(vitalName);
      const ctx = collectClientContext();
      const rounded = vitalName === 'CLS' ? Number(value.toFixed(4)) : Math.round(value);
      try {
        track(`vital_${vitalName.toLowerCase()}`, { value: rounded, route: ctx.route });
      } catch {
        // Ignore if blocked
      }
      void recordVercelAnalyticsEvent({
        kind: 'vital',
        name: `vital_${vitalName}`,
        ...ctx,
        vitalName,
        vitalValue: rounded,
        propsSummary: `${vitalName}: ${rounded}${vitalName === 'CLS' ? '' : 'ms'}`,
      });
    };

    // 1. TTFB from Navigation Timing
    try {
      const navEntries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
      if (navEntries && navEntries.length > 0) {
        const nav = navEntries[0];
        if (nav.responseStart > 0 && nav.requestStart >= 0) {
          emitVital('TTFB', Math.max(0, nav.responseStart - nav.requestStart));
        }
      }
    } catch {
      // Unsupported
    }

    // 2. FCP from Paint Timing
    try {
      const paintEntries = performance.getEntriesByType('paint');
      const fcp = paintEntries.find((e) => e.name === 'first-contentful-paint');
      if (fcp && fcp.startTime > 0) {
        emitVital('FCP', fcp.startTime);
      }
    } catch {
      // Unsupported
    }

    const observers: PerformanceObserver[] = [];
    let latestLcp = 0;
    let totalCls = 0;
    let maxInp = 0;

    if (typeof PerformanceObserver !== 'undefined') {
      try {
        const lcpObserver = new PerformanceObserver((list) => {
          const entries = list.getEntries();
          const last = entries[entries.length - 1];
          if (last && last.startTime > 0) {
            latestLcp = last.startTime;
          }
        });
        lcpObserver.observe({ type: 'largest-contentful-paint', buffered: true });
        observers.push(lcpObserver);
      } catch {
        // Unsupported
      }

      try {
        const paintObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (entry.name === 'first-contentful-paint' && entry.startTime > 0) {
              emitVital('FCP', entry.startTime);
            }
          }
        });
        paintObserver.observe({ type: 'paint', buffered: true });
        observers.push(paintObserver);
      } catch {
        // Unsupported
      }

      try {
        const clsObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as Array<
            PerformanceEntry & { value?: number; hadRecentInput?: boolean }
          >) {
            if (!entry.hadRecentInput && typeof entry.value === 'number') {
              totalCls += entry.value;
            }
          }
        });
        clsObserver.observe({ type: 'layout-shift', buffered: true });
        observers.push(clsObserver);
      } catch {
        // Unsupported
      }

      try {
        const inpObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as Array<
            PerformanceEntry & { duration?: number; interactionId?: number }
          >) {
            if (typeof entry.duration === 'number' && entry.duration > maxInp) {
              maxInp = entry.duration;
            }
          }
        });
        inpObserver.observe({ type: 'event', buffered: true } as PerformanceObserverInit);
        observers.push(inpObserver);
      } catch {
        // Unsupported
      }
    }

    const flushVitals = () => {
      if (latestLcp > 0) emitVital('LCP', latestLcp);
      emitVital('CLS', totalCls);
      if (maxInp > 0) emitVital('INP', maxInp);
    };

    const settleTimer = window.setTimeout(flushVitals, 4500);
    const onHidden = () => {
      if (document.visibilityState === 'hidden') {
        flushVitals();
      }
    };
    document.addEventListener('visibilitychange', onHidden);

    return () => {
      window.clearTimeout(settleTimer);
      document.removeEventListener('visibilitychange', onHidden);
      for (const obs of observers) {
        try {
          obs.disconnect();
        } catch {
          // Ignore
        }
      }
    };
  }, []);

  const handleBeforeSend = (event: BeforeSendEvent): BeforeSendEvent | null => {
    try {
      const ctx = collectClientContext(event.url);
      const now = Date.now();
      if (event.type === 'pageview') {
        // Deduplicate if our pathname effect just recorded the exact same route
        if (lastRecordedRouteRef.current !== ctx.route || now - lastRecordedAtRef.current >= 1500) {
          lastRecordedRouteRef.current = ctx.route;
          lastRecordedAtRef.current = now;
          void recordVercelAnalyticsEvent({
            kind: 'pageview',
            name: 'pageview',
            ...ctx,
            durationMs: Math.max(0, now - sessionStartedAtRef.current),
          });
        }
      }
    } catch {
      // Never drop Vercel Analytics event due to telemetry mirror error
    }
    return event;
  };

  return <Analytics beforeSend={handleBeforeSend} />;
}
