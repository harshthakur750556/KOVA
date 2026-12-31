import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getCloudflareBeaconToken,
  getCloudflareDailySummaries,
  getUtcDayKey,
  hashDailyVisitorKey,
  recordCloudflareDailyVisit,
  resetCloudflareDailyBucketsForTests,
  sanitizeAnalyticsRoute,
} from './cloudflare-analytics';

test('getCloudflareBeaconToken validates token format safely', () => {
  assert.equal(getCloudflareBeaconToken('0123456789abcdef0123456789abcdef'), '0123456789abcdef0123456789abcdef');
  assert.equal(getCloudflareBeaconToken('short'), '');
  assert.equal(getCloudflareBeaconToken('<script>alert(1)</script>'), '');
  assert.equal(getCloudflareBeaconToken(''), '');
});

test('hashDailyVisitorKey is deterministic within a UTC day and rotates across days', () => {
  const h1 = hashDailyVisitorKey({ ip: '203.0.113.1', userAgent: 'Mozilla/5.0', dayKey: '2026-12-30' });
  const h2 = hashDailyVisitorKey({ ip: '203.0.113.1', userAgent: 'Mozilla/5.0', dayKey: '2026-12-30' });
  const h3 = hashDailyVisitorKey({ ip: '203.0.113.1', userAgent: 'Mozilla/5.0', dayKey: '2026-12-31' });
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
  assert.ok(!h1.includes('203.0.113.1'));
});

test('recordCloudflareDailyVisit aggregates unique visitors and pageviews per UTC day', () => {
  resetCloudflareDailyBucketsForTests();
  const day1 = Date.parse('2026-12-30T10:00:00Z');
  const day2 = Date.parse('2026-12-31T02:00:00Z');

  assert.equal(getUtcDayKey(day1), '2026-12-30');
  assert.equal(sanitizeAnalyticsRoute('/discover?q=secret#hash'), '/discover');

  recordCloudflareDailyVisit({ visitorHash: 'v1', route: '/', country: 'in', nowMs: day1 });
  recordCloudflareDailyVisit({ visitorHash: 'v1', route: '/discover?foo=bar', country: 'IN', nowMs: day1 + 5000 });
  recordCloudflareDailyVisit({ visitorHash: 'v2', route: '/', country: 'US', nowMs: day1 + 9000 });
  recordCloudflareDailyVisit({ visitorHash: 'v1', route: '/', country: 'IN', nowMs: day2 });

  const summaries = getCloudflareDailySummaries(7);
  assert.equal(summaries.length, 2);
  assert.equal(summaries[0]?.day, '2026-12-31');
  assert.equal(summaries[0]?.uniqueVisitors, 1);
  assert.equal(summaries[0]?.pageviews, 1);

  assert.equal(summaries[1]?.day, '2026-12-30');
  assert.equal(summaries[1]?.uniqueVisitors, 2);
  assert.equal(summaries[1]?.pageviews, 3);
  assert.equal(summaries[1]?.countries.IN, 2);
  assert.equal(summaries[1]?.countries.US, 1);
  assert.equal(summaries[1]?.routes['/discover'], 1);
});
