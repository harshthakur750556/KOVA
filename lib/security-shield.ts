/**
 * Edge-safe anti-bot, anti-scraping, and sliding-window rate-limiting shield.
 * Safe on both Cloudflare Workers (workerd) and Node.js runtimes.
 *
 * Explicitly preserves legitimate web browsers, Capacitor Android WebView
 * (`https://localhost`), Electron desktop clients, and internal health probes.
 */

export type BotCheckReason =
  | 'allowed'
  | 'blocked_scraper_ua'
  | 'blocked_empty_api_ua'
  | 'blocked_suspicious_origin'
  | 'rate_limited';

export interface BotCheckResult {
  allowed: boolean;
  reason: BotCheckReason;
  status: number;
  retryAfterSec?: number;
  bucket?: string;
  remaining?: number;
  limit?: number;
}

const SCRAPER_UA_PATTERNS: readonly RegExp[] = [
  /\bscrapy\b/i,
  /\bsqlmap\b/i,
  /\bnikto\b/i,
  /\bnmap\b/i,
  /\bmasscan\b/i,
  /\bdirbuster\b/i,
  /\bgobuster\b/i,
  /\bhttpx\b/i,
  /\bpython-requests\b/i,
  /\bpython-urllib\b/i,
  /\baiohttp\b/i,
  /\bgo-http-client\b/i,
  /\bnode-fetch\b/i,
  /\baxios\/\d/i,
  /\blibwww-perl\b/i,
  /\bmechanize\b/i,
  /\bheadlesschrome\b/i,
  /\bphantomjs\b/i,
  /\bselenium\b/i,
  /\bpuppeteer\b/i,
  /\bplaywright\b/i,
  /\bbytespider\b/i,
  /\bgptbot\b/i,
  /\bccbot\b/i,
  /\bclaudebot\b/i,
  /\banthropic-ai\b/i,
  /\bpetalbot\b/i,
  /\bmj12bot\b/i,
  /\bahrefsbot\b/i,
  /\bsemrushbot\b/i,
  /\bdotbot\b/i,
  /\bcurl\/\d/i,
  /\bwget\/\d/i,
];

// Paths that should remain accessible to uptime monitors or automated legitimate clients
const EXEMPT_PATHS: readonly string[] = [
  '/api/health',
  '/api/analytics/cloudflare-beacon',
  '/robots.txt',
  '/favicon.ico',
  '/manifest.webmanifest',
];

const STRICT_SCRAPE_PREFIXES: readonly string[] = [
  '/api/search',
  '/api/full-audio',
  '/api/ytdlp-audio',
  '/api/artist',
  '/api/album',
  '/api/catalog',
  '/api/harvest',
  '/api/lyrics',
  '/api/recommendations',
];

export interface RateLimitRule {
  bucket: string;
  limit: number;
  windowMs: number;
}

export function resolveRateLimitRule(pathname: string): RateLimitRule {
  if (pathname.startsWith('/api/harvest') || pathname.startsWith('/api/ytdlp-audio')) {
    return { bucket: 'heavy', limit: 30, windowMs: 60_000 };
  }
  if (
    pathname.startsWith('/api/search') ||
    pathname.startsWith('/api/artist') ||
    pathname.startsWith('/api/album') ||
    pathname.startsWith('/api/full-audio') ||
    pathname.startsWith('/api/lyrics')
  ) {
    return { bucket: 'catalog', limit: 90, windowMs: 60_000 };
  }
  if (pathname.startsWith('/api/audio-proxy')) {
    return { bucket: 'media', limit: 180, windowMs: 60_000 };
  }
  if (pathname.startsWith('/api/analytics')) {
    return { bucket: 'analytics', limit: 60, windowMs: 60_000 };
  }
  return { bucket: 'api_default', limit: 120, windowMs: 60_000 };
}

export function isExemptPath(pathname: string): boolean {
  return EXEMPT_PATHS.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function isStrictApiPath(pathname: string): boolean {
  return STRICT_SCRAPE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function isScraperUserAgent(userAgent: string): boolean {
  const ua = (userAgent || '').trim();
  if (!ua) return false;
  return SCRAPER_UA_PATTERNS.some((re) => re.test(ua));
}

export function isAllowedOriginHeader(origin: string | null, requestHost: string | null): boolean {
  if (!origin) return true; // Native apps / direct navigations omit Origin on GET
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    const reqHost = (requestHost || '').split(':')[0].toLowerCase();
    if (reqHost && host === reqHost) return true;
    // Always allow KOVA Capacitor Android WebView, Electron, and official deployments
    if (host === 'localhost' || host === '127.0.0.1') return true;
    if (parsed.protocol === 'capacitor:' || parsed.protocol === 'ionic:' || parsed.protocol === 'app:') return true;
    if (host.endsWith('.workers.dev') || host.endsWith('.pages.dev') || host.endsWith('.vercel.app')) {
      return host.includes('kova') || host.includes('xeno');
    }
    if (host.endsWith('.run.app')) return true;
    if (host === 'kova.app' || host.endsWith('.kova.app')) return true;
    return false;
  } catch {
    return false;
  }
}

interface RateEntry {
  timestamps: number[];
}

const MAX_TRACKED_KEYS = 2500;
const rateBuckets = new Map<string, RateEntry>();

export function resetRateLimiterForTests(): void {
  rateBuckets.clear();
}

export function checkSlidingWindowRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
  nowMs?: number;
}): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const now = params.nowMs ?? Date.now();
  const cutoff = now - params.windowMs;

  if (rateBuckets.size > MAX_TRACKED_KEYS) {
    // Evict oldest entries to prevent unbounded memory growth inside isolates
    let evicted = 0;
    for (const [k, entry] of rateBuckets) {
      if (entry.timestamps.length === 0 || entry.timestamps[entry.timestamps.length - 1] < cutoff) {
        rateBuckets.delete(k);
        evicted += 1;
      }
      if (evicted >= 250) break;
    }
    if (rateBuckets.size > MAX_TRACKED_KEYS) {
      const firstKey = rateBuckets.keys().next().value;
      if (firstKey !== undefined) rateBuckets.delete(firstKey);
    }
  }

  let entry = rateBuckets.get(params.key);
  if (!entry) {
    entry = { timestamps: [] };
    rateBuckets.set(params.key, entry);
  }

  // Prune expired timestamps
  let firstValid = 0;
  while (firstValid < entry.timestamps.length && entry.timestamps[firstValid] <= cutoff) {
    firstValid += 1;
  }
  if (firstValid > 0) {
    entry.timestamps.splice(0, firstValid);
  }

  if (entry.timestamps.length >= params.limit) {
    const oldest = entry.timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + params.windowMs - now) / 1000));
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  entry.timestamps.push(now);
  return {
    allowed: true,
    remaining: Math.max(0, params.limit - entry.timestamps.length),
    retryAfterSec: 0,
  };
}

export function evaluateRequestSecurity(params: {
  pathname: string;
  method: string;
  userAgent: string;
  origin: string | null;
  host: string | null;
  clientIp: string;
  hasAuthHeader?: boolean;
  nowMs?: number;
}): BotCheckResult {
  const method = (params.method || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    return { allowed: true, reason: 'allowed', status: 204 };
  }
  if (isExemptPath(params.pathname)) {
    return { allowed: true, reason: 'allowed', status: 200 };
  }

  const isApi = params.pathname.startsWith('/api/');
  const ua = (params.userAgent || '').trim();

  if (isScraperUserAgent(ua)) {
    return { allowed: false, reason: 'blocked_scraper_ua', status: 403 };
  }

  // Require a non-empty User-Agent on strict scraping-prone API routes (unless carrying Bearer auth)
  if (isApi && isStrictApiPath(params.pathname) && !ua && !params.hasAuthHeader) {
    return { allowed: false, reason: 'blocked_empty_api_ua', status: 403 };
  }

  // Enforce Origin allow-list only on strict API routes when an Origin header is explicitly present
  if (isApi && isStrictApiPath(params.pathname) && !isAllowedOriginHeader(params.origin, params.host)) {
    return { allowed: false, reason: 'blocked_suspicious_origin', status: 403 };
  }

  if (isApi) {
    const rule = resolveRateLimitRule(params.pathname);
    const safeIp = (params.clientIp || 'unknown').slice(0, 64);
    const rl = checkSlidingWindowRateLimit({
      key: `${rule.bucket}:${safeIp}`,
      limit: rule.limit,
      windowMs: rule.windowMs,
      nowMs: params.nowMs,
    });
    if (!rl.allowed) {
      return {
        allowed: false,
        reason: 'rate_limited',
        status: 429,
        retryAfterSec: rl.retryAfterSec,
        bucket: rule.bucket,
        remaining: 0,
        limit: rule.limit,
      };
    }
    return {
      allowed: true,
      reason: 'allowed',
      status: 200,
      bucket: rule.bucket,
      remaining: rl.remaining,
      limit: rule.limit,
    };
  }

  return { allowed: true, reason: 'allowed', status: 200 };
}

export function buildSecurityHeaders(isApi: boolean): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    'X-KOVA-Shield': 'active',
  };
  if (isApi) {
    headers['X-Frame-Options'] = 'DENY';
    headers['X-Robots-Tag'] = 'noindex, nofollow, noarchive, nosnippet';
  } else {
    headers['X-Frame-Options'] = 'SAMEORIGIN';
  }
  return headers;
}
