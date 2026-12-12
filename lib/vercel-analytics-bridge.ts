/**
 * Live Vercel Analytics + Pro Metrics Aggregation & Client Bridge.
 * Harnesses `@vercel/analytics` (`beforeSend` + `track()`) and mirrors real
 * pageviews, custom events, UTM/referrer attribution, device/OS/browser/geo
 * metadata, session bounce/duration, and Core Web Vitals (LCP, INP, CLS, FCP, TTFB)
 * into real-time Firestore analytics streams for `/admin`.
 */

export type VercelAnalyticsRange = '30m' | '24h' | '7d' | '30d';
export type WebVitalMetricName = 'LCP' | 'INP' | 'CLS' | 'FCP' | 'TTFB';

export interface VercelAnalyticsEventRecord {
  id: string;
  kind: 'pageview' | 'event' | 'vital';
  name: string;
  route: string;
  referrer: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  device: 'Desktop' | 'Mobile' | 'Tablet';
  os: string;
  browser: string;
  region: string;
  viewportWidth: number;
  sessionId: string;
  visitorId: string;
  durationMs?: number;
  vitalName?: WebVitalMetricName;
  vitalValue?: number;
  propsSummary?: string;
  createdAt: string;
}

export interface AnalyticsBreakdownRow {
  label: string;
  count: number;
  visitors: number;
  sharePct: number;
}

export interface WebVitalSummaryRow {
  name: WebVitalMetricName;
  p75: number | null;
  samples: number;
  rating: 'good' | 'needs-improvement' | 'poor' | 'no-data';
  unit: string;
}

export interface VercelAnalyticsBucket {
  key: string;
  label: string;
  pageviews: number;
  visitors: number;
  events: number;
}

export interface VercelAnalyticsDashboardSummary {
  range: VercelAnalyticsRange;
  activeVisitorsNow: number;
  totalPageviews: number;
  uniqueVisitors: number;
  totalCustomEvents: number;
  bounceRatePct: number;
  avgSessionDurationSec: number;
  pagesPerSession: number;
  series: VercelAnalyticsBucket[];
  topPages: AnalyticsBreakdownRow[];
  topReferrers: AnalyticsBreakdownRow[];
  utmCampaigns: AnalyticsBreakdownRow[];
  regions: AnalyticsBreakdownRow[];
  devices: AnalyticsBreakdownRow[];
  operatingSystems: AnalyticsBreakdownRow[];
  browsers: AnalyticsBreakdownRow[];
  customEvents: AnalyticsBreakdownRow[];
  webVitals: WebVitalSummaryRow[];
  recentStream: VercelAnalyticsEventRecord[];
}

export function parseUserAgentInfo(uaRaw: string, viewportWidth = 1280): {
  device: 'Desktop' | 'Mobile' | 'Tablet';
  os: string;
  browser: string;
} {
  const ua = uaRaw || '';
  let device: 'Desktop' | 'Mobile' | 'Tablet' = 'Desktop';
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (viewportWidth >= 640 && viewportWidth <= 1024 && /Android/i.test(ua))) {
    device = 'Tablet';
  } else if (/Mobi|Android|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua) || viewportWidth < 640) {
    device = 'Mobile';
  }

  let os = 'Other OS';
  if (/Windows NT/i.test(ua)) os = 'Windows';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/CrOS/i.test(ua)) os = 'ChromeOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Other';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Chrome';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';

  return { device, os, browser };
}

export function normalizeReferrerHost(referrerRaw: string | null | undefined, currentHost?: string): string {
  if (!referrerRaw) return 'Direct';
  try {
    const parsed = new URL(referrerRaw);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    if (!host || (currentHost && host === currentHost.replace(/^www\./i, '').toLowerCase())) {
      return 'Direct';
    }
    return host.slice(0, 80);
  } catch {
    return 'Direct';
  }
}

export function deriveRegionFromLocaleAndTimezone(timezone?: string, language?: string): string {
  const tz = (timezone || '').trim();
  if (tz.includes('/')) {
    const [continent, city] = tz.split('/');
    const cleanCity = (city || '').replace(/_/g, ' ');
    if (cleanCity && continent) return `${cleanCity}, ${continent}`.slice(0, 64);
  }
  const lang = (language || '').trim();
  if (lang.includes('-')) {
    return lang.split('-')[1].toUpperCase();
  }
  return 'Global';
}

const INVERTED_EPOCH_CEILING_MS = 9_999_999_999_999;

/**
 * Produces a lexicographically newest-first document ID (`<prefix>_<invertedMs>_<rand>`).
 * Because Firestore Enterprise Edition lists collections in primary-key (`__name__`) ascending
 * order without requiring secondary indexes, inverted timestamps guarantee `limit(N)` always
 * fetches the most recent analytics events first.
 */
export function buildInvertedEventId(
  prefix: string,
  nowMs: number = Date.now(),
  randomSuffix?: string,
): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'ev';
  const clampedMs = Math.max(0, Math.min(INVERTED_EPOCH_CEILING_MS, Math.floor(nowMs)));
  const inverted = String(INVERTED_EPOCH_CEILING_MS - clampedMs).padStart(13, '0');
  const suffix = (randomSuffix || Math.random().toString(36).slice(2, 8))
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 12) || '000000';
  return `${cleanPrefix}_${inverted}_${suffix}`;
}

export function formatVercelGeoRegion(
  headers: {
    city?: string | null;
    region?: string | null;
    country?: string | null;
  },
  fallbackRegion = 'Global',
): string {
  const safeDecode = (val?: string | null): string => {
    if (!val) return '';
    try {
      return decodeURIComponent(val).trim();
    } catch {
      return val.trim();
    }
  };
  const city = safeDecode(headers.city);
  const country = safeDecode(headers.country).toUpperCase();
  const regionCode = safeDecode(headers.region).toUpperCase();

  if (city && country) {
    return `${city}, ${country}`.slice(0, 64);
  }
  if (regionCode && country) {
    return `${regionCode}, ${country}`.slice(0, 64);
  }
  if (country) {
    return country.slice(0, 64);
  }
  return (fallbackRegion || 'Global').trim().slice(0, 64) || 'Global';
}

export function mergeUniqueAnalyticsEvents(
  primary: VercelAnalyticsEventRecord[],
  secondary: VercelAnalyticsEventRecord[],
  maxCount = 1200,
): VercelAnalyticsEventRecord[] {
  const byId = new Map<string, VercelAnalyticsEventRecord>();
  for (const ev of secondary) {
    if (ev && ev.id) byId.set(ev.id, ev);
  }
  for (const ev of primary) {
    if (ev && ev.id) byId.set(ev.id, ev);
  }
  return Array.from(byId.values())
    .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''))
    .slice(0, maxCount);
}

export function rateWebVital(name: WebVitalMetricName, value: number | null): 'good' | 'needs-improvement' | 'poor' | 'no-data' {
  if (value === null || !Number.isFinite(value)) return 'no-data';
  switch (name) {
    case 'LCP':
      return value <= 2500 ? 'good' : value <= 4000 ? 'needs-improvement' : 'poor';
    case 'INP':
      return value <= 200 ? 'good' : value <= 500 ? 'needs-improvement' : 'poor';
    case 'CLS':
      return value <= 0.1 ? 'good' : value <= 0.25 ? 'needs-improvement' : 'poor';
    case 'FCP':
      return value <= 1800 ? 'good' : value <= 3000 ? 'needs-improvement' : 'poor';
    case 'TTFB':
      return value <= 800 ? 'good' : value <= 1800 ? 'needs-improvement' : 'poor';
  }
}

function computePercentile75(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.75) - 1);
  return Number(sorted[idx].toFixed(sorted[idx] < 2 ? 3 : 0));
}

function buildBreakdown(
  events: VercelAnalyticsEventRecord[],
  keyExtractor: (e: VercelAnalyticsEventRecord) => string | null,
  limitCount = 8,
): AnalyticsBreakdownRow[] {
  const map = new Map<string, { count: number; visitors: Set<string> }>();
  let total = 0;

  for (const e of events) {
    const label = keyExtractor(e)?.trim();
    if (!label) continue;
    total += 1;
    const entry = map.get(label) || { count: 0, visitors: new Set<string>() };
    entry.count += 1;
    entry.visitors.add(e.visitorId || e.sessionId);
    map.set(label, entry);
  }

  return Array.from(map.entries())
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, limitCount)
    .map(([label, stats]) => ({
      label,
      count: stats.count,
      visitors: stats.visitors.size,
      sharePct: total > 0 ? Math.round((stats.count / total) * 100) : 0,
    }));
}

export function computeVercelAnalyticsSummary(
  allEvents: VercelAnalyticsEventRecord[],
  range: VercelAnalyticsRange,
  nowMs: number = Date.now(),
): VercelAnalyticsDashboardSummary {
  const rangeMs =
    range === '30m'
      ? 30 * 60 * 1000
      : range === '24h'
        ? 24 * 60 * 60 * 1000
        : range === '7d'
          ? 7 * 24 * 60 * 60 * 1000
          : 30 * 24 * 60 * 60 * 1000;

  const cutoffMs = nowMs - rangeMs;
  const liveCutoffMs = nowMs - 5 * 60 * 1000;

  const activeVisitorsSet = new Set<string>();
  const filtered: VercelAnalyticsEventRecord[] = [];

  for (const ev of allEvents) {
    const ts = Date.parse(ev.createdAt || '');
    if (!Number.isFinite(ts)) continue;
    if (ts >= liveCutoffMs) {
      activeVisitorsSet.add(ev.visitorId || ev.sessionId);
    }
    if (ts >= cutoffMs && ts <= nowMs + 60_000) {
      filtered.push(ev);
    }
  }

  filtered.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  const pageviews = filtered.filter((e) => e.kind === 'pageview');
  const customEvs = filtered.filter((e) => e.kind === 'event');
  const vitalEvs = filtered.filter((e) => e.kind === 'vital');

  const uniqueVisitorsSet = new Set<string>();
  const sessionStats = new Map<string, { pageviews: number; events: number; minTs: number; maxTs: number; reportedDurMs: number }>();

  for (const ev of filtered) {
    const vKey = ev.visitorId || ev.sessionId;
    uniqueVisitorsSet.add(vKey);
    const sKey = ev.sessionId || vKey;
    const ts = Date.parse(ev.createdAt);
    const cur = sessionStats.get(sKey) || {
      pageviews: 0,
      events: 0,
      minTs: ts,
      maxTs: ts,
      reportedDurMs: 0,
    };
    if (ev.kind === 'pageview') cur.pageviews += 1;
    if (ev.kind === 'event') cur.events += 1;
    if (ts < cur.minTs) cur.minTs = ts;
    if (ts > cur.maxTs) cur.maxTs = ts;
    if (typeof ev.durationMs === 'number' && ev.durationMs > cur.reportedDurMs) {
      cur.reportedDurMs = ev.durationMs;
    }
    sessionStats.set(sKey, cur);
  }

  let bouncedSessions = 0;
  let totalSessionSec = 0;
  for (const s of sessionStats.values()) {
    const durSec = Math.max(Math.round((s.maxTs - s.minTs) / 1000), Math.round(s.reportedDurMs / 1000));
    totalSessionSec += durSec;
    if (s.pageviews <= 1 && s.events === 0 && durSec < 15) {
      bouncedSessions += 1;
    }
  }

  const totalSessions = sessionStats.size;
  const bounceRatePct = totalSessions > 0 ? Math.round((bouncedSessions / totalSessions) * 100) : 0;
  const avgSessionDurationSec = totalSessions > 0 ? Math.round(totalSessionSec / totalSessions) : 0;
  const pagesPerSession =
    totalSessions > 0 ? Number((pageviews.length / totalSessions).toFixed(1)) : 0;

  // Build time-series buckets matching the selected window
  const bucketCount = range === '30m' ? 15 : range === '24h' ? 24 : range === '7d' ? 7 : 15;
  const stepMs = rangeMs / bucketCount;
  const buckets: Array<{
    key: string;
    label: string;
    startMs: number;
    endMs: number;
    pageviews: number;
    events: number;
    visitors: Set<string>;
  }> = [];

  for (let i = 0; i < bucketCount; i++) {
    const startMs = cutoffMs + i * stepMs;
    const endMs = startMs + stepMs;
    const d = new Date(endMs);
    let label = '';
    if (range === '30m') {
      label = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
    } else if (range === '24h') {
      label = `${String(d.getHours()).padStart(2, '0')}:00`;
    } else {
      label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }
    buckets.push({
      key: `${range}-${i}`,
      label,
      startMs,
      endMs,
      pageviews: 0,
      events: 0,
      visitors: new Set<string>(),
    });
  }

  for (const ev of filtered) {
    const ts = Date.parse(ev.createdAt);
    const idx = Math.max(0, Math.min(bucketCount - 1, Math.floor((ts - cutoffMs) / stepMs)));
    const b = buckets[idx];
    if (!b) continue;
    b.visitors.add(ev.visitorId || ev.sessionId);
    if (ev.kind === 'pageview') b.pageviews += 1;
    else if (ev.kind === 'event') b.events += 1;
  }

  const vitalNames: Array<{ name: WebVitalMetricName; unit: string }> = [
    { name: 'LCP', unit: 'ms' },
    { name: 'INP', unit: 'ms' },
    { name: 'CLS', unit: '' },
    { name: 'FCP', unit: 'ms' },
    { name: 'TTFB', unit: 'ms' },
  ];

  const webVitals: WebVitalSummaryRow[] = vitalNames.map(({ name, unit }) => {
    const vals = vitalEvs
      .filter((e) => e.vitalName === name && typeof e.vitalValue === 'number' && Number.isFinite(e.vitalValue))
      .map((e) => e.vitalValue as number);
    const p75 = computePercentile75(vals);
    return {
      name,
      p75,
      samples: vals.length,
      rating: rateWebVital(name, p75),
      unit,
    };
  });

  const pvOrAll = pageviews.length > 0 ? pageviews : filtered;

  return {
    range,
    activeVisitorsNow: activeVisitorsSet.size,
    totalPageviews: pageviews.length,
    uniqueVisitors: uniqueVisitorsSet.size,
    totalCustomEvents: customEvs.length,
    bounceRatePct,
    avgSessionDurationSec,
    pagesPerSession,
    series: buckets.map((b) => ({
      key: b.key,
      label: b.label,
      pageviews: b.pageviews,
      visitors: b.visitors.size,
      events: b.events,
    })),
    topPages: buildBreakdown(pvOrAll, (e) => e.route || '/', 10),
    topReferrers: buildBreakdown(pvOrAll, (e) => e.referrer || 'Direct', 8),
    utmCampaigns: buildBreakdown(
      filtered,
      (e) =>
        e.utmCampaign || e.utmSource
          ? [e.utmSource, e.utmMedium, e.utmCampaign].filter(Boolean).join(' / ')
          : null,
      8,
    ),
    regions: buildBreakdown(pvOrAll, (e) => e.region || 'Global', 8),
    devices: buildBreakdown(pvOrAll, (e) => e.device || 'Desktop', 4),
    operatingSystems: buildBreakdown(pvOrAll, (e) => e.os || 'Other OS', 6),
    browsers: buildBreakdown(pvOrAll, (e) => e.browser || 'Other', 6),
    customEvents: buildBreakdown(customEvs, (e) => e.name, 10),
    webVitals,
    recentStream: filtered.slice(0, 40),
  };
}
