/**
 * Cloudflare Visitor Analytics helper module.
 * - Supports official Cloudflare Web Analytics beacon (`NEXT_PUBLIC_CF_WEB_ANALYTICS_TOKEN`)
 *   so Cloudflare's dashboard displays daily unique visitors, pageviews, and visits.
 * - Provides privacy-preserving UTC daily visitor hashing & aggregation (never stores raw IPs)
 *   for KOVA's companion `/api/analytics/cloudflare-beacon` endpoint and Worker diagnostics.
 */

export const CF_WEB_ANALYTICS_SCRIPT_SRC = 'https://static.cloudflareinsights.com/beacon.min.js';

export interface CloudflareDailySummary {
  day: string;
  uniqueVisitors: number;
  pageviews: number;
  countries: Record<string, number>;
  routes: Record<string, number>;
}

export function getCloudflareBeaconToken(rawEnvToken?: string): string {
  const raw = (
    rawEnvToken ??
    (typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_CF_WEB_ANALYTICS_TOKEN : '') ??
    ''
  ).trim();
  // Cloudflare Web Analytics site tokens are 32-char lowercase hex strings (or safe alphanumeric tokens)
  if (!raw || !/^[a-zA-Z0-9_-]{16,80}$/.test(raw)) {
    return '';
  }
  return raw;
}

export function getUtcDayKey(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

/**
 * Deterministic non-reversible daily visitor fingerprint hash (FNV-1a 64-bit style dual 32-bit mix).
 * Rotates automatically every UTC day via `dayKey` so raw IPs are never stored or correlated across days.
 */
export function hashDailyVisitorKey(params: {
  ip: string;
  userAgent: string;
  dayKey: string;
  salt?: string;
}): string {
  const input = `${params.dayKey}|${params.salt || 'kova_cf_v1'}|${params.ip || 'anon'}|${(params.userAgent || '').slice(0, 120)}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `cfv_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function sanitizeAnalyticsRoute(rawRoute?: string | null): string {
  const cleaned = (rawRoute || '/').split('?')[0].split('#')[0].trim();
  if (!cleaned.startsWith('/')) return '/';
  return cleaned.slice(0, 120);
}

interface DayBucket {
  visitors: Set<string>;
  pageviews: number;
  countries: Map<string, number>;
  routes: Map<string, number>;
}

const MAX_DAYS_RETAINED = 31;
const MAX_UNIQUE_PER_DAY = 50_000;
const dailyBuckets = new Map<string, DayBucket>();

export function resetCloudflareDailyBucketsForTests(): void {
  dailyBuckets.clear();
}

export function recordCloudflareDailyVisit(params: {
  visitorHash: string;
  route?: string;
  country?: string;
  nowMs?: number;
}): CloudflareDailySummary {
  const day = getUtcDayKey(params.nowMs);
  let bucket = dailyBuckets.get(day);
  if (!bucket) {
    bucket = {
      visitors: new Set<string>(),
      pageviews: 0,
      countries: new Map<string, number>(),
      routes: new Map<string, number>(),
    };
    dailyBuckets.set(day, bucket);
    if (dailyBuckets.size > MAX_DAYS_RETAINED) {
      const oldestDay = Array.from(dailyBuckets.keys()).sort()[0];
      if (oldestDay) dailyBuckets.delete(oldestDay);
    }
  }

  bucket.pageviews += 1;
  if (bucket.visitors.size < MAX_UNIQUE_PER_DAY && params.visitorHash) {
    bucket.visitors.add(params.visitorHash);
  }

  const safeCountry = ((params.country || 'XX').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2)) || 'XX';
  bucket.countries.set(safeCountry, (bucket.countries.get(safeCountry) || 0) + 1);

  const safeRoute = sanitizeAnalyticsRoute(params.route);
  bucket.routes.set(safeRoute, (bucket.routes.get(safeRoute) || 0) + 1);

  return serializeBucket(day, bucket);
}

function serializeBucket(day: string, bucket: DayBucket): CloudflareDailySummary {
  return {
    day,
    uniqueVisitors: bucket.visitors.size,
    pageviews: bucket.pageviews,
    countries: Object.fromEntries(
      Array.from(bucket.countries.entries()).sort((a, b) => b[1] - a[1]).slice(0, 20),
    ),
    routes: Object.fromEntries(
      Array.from(bucket.routes.entries()).sort((a, b) => b[1] - a[1]).slice(0, 20),
    ),
  };
}

export function getCloudflareDailySummaries(days: number = 14): CloudflareDailySummary[] {
  const limit = Math.max(1, Math.min(MAX_DAYS_RETAINED, Math.round(days)));
  return Array.from(dailyBuckets.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, limit)
    .map(([day, bucket]) => serializeBucket(day, bucket));
}
