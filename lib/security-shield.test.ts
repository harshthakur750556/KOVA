import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSecurityHeaders,
  evaluateRequestSecurity,
  isAllowedOriginHeader,
  isScraperUserAgent,
  resetRateLimiterForTests,
} from './security-shield';

test('blocks known scraper and bot user agents while allowing normal browsers and Android WebView', () => {
  assert.equal(isScraperUserAgent('Scrapy/2.11.0 (+https://scrapy.org)'), true);
  assert.equal(isScraperUserAgent('python-requests/2.31.0'), true);
  assert.equal(isScraperUserAgent('GPTBot/1.0'), true);
  assert.equal(isScraperUserAgent('Bytespider'), true);
  assert.equal(isScraperUserAgent('curl/8.5.0'), true);

  assert.equal(
    isScraperUserAgent(
      'Mozilla/5.0 (Linux; Android 16; motorola edge 50 pro; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/159.0.0.0 Mobile Safari/537.36',
    ),
    false,
  );
  assert.equal(
    isScraperUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36'),
    false,
  );
});

test('allows Capacitor Android localhost, Electron, same-origin, and KOVA hosts while blocking foreign origins on strict APIs', () => {
  assert.equal(isAllowedOriginHeader('https://localhost', 'kova.harshthakur750556.workers.dev'), true);
  assert.equal(isAllowedOriginHeader('capacitor://localhost', 'kova.harshthakur750556.workers.dev'), true);
  assert.equal(isAllowedOriginHeader('https://kova.harshthakur750556.workers.dev', 'kova.harshthakur750556.workers.dev'), true);
  assert.equal(isAllowedOriginHeader('https://xeno-kova.vercel.app', 'kova.harshthakur750556.workers.dev'), true);
  assert.equal(isAllowedOriginHeader(null, 'kova.harshthakur750556.workers.dev'), true);
  assert.equal(isAllowedOriginHeader('https://evil-scraper.example.com', 'kova.harshthakur750556.workers.dev'), false);
});

test('evaluateRequestSecurity enforces rate limits, exempt paths, and OPTIONS preflight', () => {
  resetRateLimiterForTests();

  // OPTIONS always allowed
  assert.equal(
    evaluateRequestSecurity({
      pathname: '/api/search',
      method: 'OPTIONS',
      userAgent: 'curl/8.5.0',
      origin: null,
      host: 'kova.harshthakur750556.workers.dev',
      clientIp: '1.2.3.4',
    }).allowed,
    true,
  );

  // /api/health always exempt
  assert.equal(
    evaluateRequestSecurity({
      pathname: '/api/health',
      method: 'GET',
      userAgent: 'curl/8.5.0',
      origin: null,
      host: 'kova.harshthakur750556.workers.dev',
      clientIp: '1.2.3.4',
    }).allowed,
    true,
  );

  // Heavy endpoint allows 30 req/min then blocks with 429
  for (let i = 0; i < 30; i += 1) {
    const r = evaluateRequestSecurity({
      pathname: '/api/ytdlp-audio',
      method: 'GET',
      userAgent: 'Mozilla/5.0 Chrome/131.0',
      origin: 'https://localhost',
      host: 'kova.harshthakur750556.workers.dev',
      clientIp: '9.9.9.9',
      nowMs: 1_000_000 + i,
    });
    assert.equal(r.allowed, true);
  }
  const blocked = evaluateRequestSecurity({
    pathname: '/api/ytdlp-audio',
    method: 'GET',
    userAgent: 'Mozilla/5.0 Chrome/131.0',
    origin: 'https://localhost',
    host: 'kova.harshthakur750556.workers.dev',
    clientIp: '9.9.9.9',
    nowMs: 1_000_100,
  });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.status, 429);
  assert.equal(blocked.reason, 'rate_limited');
  assert.ok((blocked.retryAfterSec || 0) >= 1);
});

test('buildSecurityHeaders applies strict noindex/DENY on API and SAMEORIGIN on HTML', () => {
  const api = buildSecurityHeaders(true);
  assert.equal(api['X-Frame-Options'], 'DENY');
  assert.match(api['X-Robots-Tag'], /noindex/);
  assert.equal(api['X-Content-Type-Options'], 'nosniff');

  const page = buildSecurityHeaders(false);
  assert.equal(page['X-Frame-Options'], 'SAMEORIGIN');
  assert.equal(page['X-Robots-Tag'], undefined);
});
