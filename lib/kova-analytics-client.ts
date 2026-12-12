import { track } from '@vercel/analytics';
import {
  getOrCreateClientSessionId,
  getOrCreateVisitorId,
  recordVercelAnalyticsEvent,
} from '@/lib/firebase';
import {
  deriveRegionFromLocaleAndTimezone,
  normalizeReferrerHost,
  parseUserAgentInfo,
} from '@/lib/vercel-analytics-bridge';

export function collectClientContext(overrideUrl?: string) {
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
