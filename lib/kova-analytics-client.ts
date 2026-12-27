import { resolveApiUrl } from '@/lib/api-url';
import { getOrCreateClientSessionId, getOrCreateVisitorId } from '@/lib/client-ids';
import {
  buildInvertedEventId,
  deriveRegionFromLocaleAndTimezone,
  normalizeReferrerHost,
  parseUserAgentInfo,
  type VercelAnalyticsEventRecord,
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
 * Reliable first-party analytics transport:
 * 1. Generates ONE inverted-timestamp document ID so retries/fallbacks are 100% idempotent.
 * 2. Sends to first-party `POST /api/analytics/collect` (`keepalive: true`) so Vercel Edge Geo
 *    headers (`x-vercel-ip-city`, `x-vercel-ip-country`) enrich the record and privacy extensions
 *    that block third-party Google APIs never drop the visit.
 * 3. Falls back to direct Firestore `setDoc` only if the first-party API route fails (e.g. offline).
 */
export async function dispatchKovaAnalyticsEvent(
  event: Omit<VercelAnalyticsEventRecord, 'id' | 'createdAt'> & { id?: string; createdAt?: string },
): Promise<void> {
  if (typeof window === 'undefined') return;

  const nowMs = Date.now();
  const safeId = (event.id || buildInvertedEventId('va', nowMs))
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  const createdAt = event.createdAt || new Date(nowMs).toISOString();
  const fullEvent = {
    ...event,
    id: safeId,
    createdAt,
  };

  let idToken: string | null = null;
  try {
    const { getFirebaseAuth } = await import('@/lib/firebase');
    const user = getFirebaseAuth().currentUser;
    if (user) {
      idToken = await user.getIdToken();
    }
  } catch {
    idToken = null;
  }

  if (!idToken) {
    return;
  }

  try {
    const res = await fetch(resolveApiUrl('/api/analytics/collect'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(fullEvent),
      keepalive: true,
      cache: 'no-store',
    });
    if (res.ok) {
      return;
    }
  } catch {
    // Fall through to direct Firestore client write
  }

  try {
    const { recordVercelAnalyticsEvent } = await import('@/lib/firebase');
    await recordVercelAnalyticsEvent(fullEvent);
  } catch {
    // Non-blocking if Firebase fallback cannot be loaded
  }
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

  const ctx = collectClientContext();
  const propsSummary =
    Object.keys(cleanProps).length > 0
      ? Object.entries(cleanProps)
          .map(([k, v]) => `${k}=${String(v)}`)
          .join(', ')
          .slice(0, 280)
      : undefined;

  void dispatchKovaAnalyticsEvent({
    kind: 'event',
    name: cleanName,
    ...ctx,
    propsSummary,
  });
}
