'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { inject, pageview, track, type BeforeSendEvent } from '@vercel/analytics';
import { recordVercelAnalyticsEvent } from '@/lib/firebase';
import { collectClientContext } from '@/lib/kova-analytics-client';
import type { WebVitalMetricName } from '@/lib/vercel-analytics-bridge';

export function KovaVercelAnalytics() {
  const pathname = usePathname();
  const injectedRef = useRef(false);
  const lastRecordedRouteRef = useRef<string>('');
  const lastRecordedAtRef = useRef<number>(0);
  const sessionStartedAtRef = useRef<number>(0);
  const vitalsSentRef = useRef<Set<WebVitalMetricName>>(new Set());

  // Initialize @vercel/analytics cleanly on the client using its root inject() API
  // with framework: 'next' so SSR/Webpack never trips on @vercel/analytics/next's nested client boundary.
  useEffect(() => {
    if (typeof window === 'undefined' || injectedRef.current) return;
    injectedRef.current = true;
    if (sessionStartedAtRef.current === 0) {
      sessionStartedAtRef.current = Date.now();
    }

    const handleBeforeSend = (event: BeforeSendEvent): BeforeSendEvent | null => {
      try {
        const ctx = collectClientContext(event.url);
        const now = Date.now();
        if (event.type === 'pageview') {
          if (lastRecordedRouteRef.current !== ctx.route || now - lastRecordedAtRef.current >= 1500) {
            lastRecordedRouteRef.current = ctx.route;
            lastRecordedAtRef.current = now;
            void recordVercelAnalyticsEvent({
              kind: 'pageview',
              name: 'pageview',
              ...ctx,
              durationMs: Math.max(0, now - (sessionStartedAtRef.current || now)),
            });
          }
        }
      } catch {
        // Never drop Vercel Analytics event due to telemetry mirror error
      }
      return event;
    };

    try {
      inject({
        framework: 'next',
        disableAutoTrack: true,
        beforeSend: handleBeforeSend,
      });
    } catch {
      // Non-blocking if script injection is restricted
    }
  }, []);

  // Track every App Router route transition in both @vercel/analytics and real-time Firestore stream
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

    try {
      pageview({ route, path: route });
    } catch {
      // Non-blocking
    }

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

  return null;
}

export default KovaVercelAnalytics;
