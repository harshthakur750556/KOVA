import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeVisitorAnalyticsSummary,
  exportVisitorAnalyticsCsv,
} from './visitor-analytics';

test('computeVisitorAnalyticsSummary categorizes today, yesterday, 7d, 30d, 90d, and all-time accurately', () => {
  const nowMs = Date.parse('2026-12-31T15:00:00Z');
  const summary = computeVisitorAnalyticsSummary({
    nowMs,
    timeframe: '30d',
    hostedSinceOverride: '2026-10-01',
    cloudflareDaily: [
      {
        day: '2026-12-31',
        uniqueVisitors: 12,
        pageviews: 30,
        visits: 15,
        hostingPageVisitors: 9,
        countries: { IN: 20, US: 10 },
        routes: { '/': 22, '/status': 8 },
        devices: { Mobile: 18, Desktop: 12 },
        os: { Android: 16, Windows: 14 },
        browsers: { Chrome: 25, Safari: 5 },
        referrers: { Direct: 20, 'google.com': 10 },
        hourly: new Array<number>(24).fill(0).map((_, h) => (h === 14 ? 12 : h === 15 ? 18 : 0)),
      },
      {
        day: '2026-12-30',
        uniqueVisitors: 8,
        pageviews: 20,
        visits: 10,
        countries: { IN: 15, GB: 5 },
        routes: { '/': 14, '/signin': 6 },
      },
      {
        day: '2026-12-20',
        uniqueVisitors: 5,
        pageviews: 11,
        visits: 6,
        countries: { US: 11 },
        routes: { '/': 7, '/widget': 4 },
      },
      {
        day: '2026-11-15',
        uniqueVisitors: 4,
        pageviews: 9,
        visits: 4,
        countries: { DE: 9 },
        routes: { '/': 9 },
      },
    ],
  });

  assert.equal(summary.hostedSince, '2026-10-01');
  assert.equal(summary.daysLive, 92);

  assert.equal(summary.categories.today.uniqueVisitors, 12);
  assert.equal(summary.categories.today.pageviews, 30);
  assert.equal(summary.categories.today.totalVisits, 15);
  assert.equal(summary.categories.today.hostingPageVisits, 22);
  assert.equal(summary.categories.today.hostingPageVisitors, 9);

  assert.equal(summary.categories.yesterday.uniqueVisitors, 8);
  assert.equal(summary.categories.yesterday.pageviews, 20);

  assert.equal(summary.categories.last7d.uniqueVisitors, 20);
  assert.equal(summary.categories.last7d.pageviews, 50);

  assert.equal(summary.categories.last30d.uniqueVisitors, 25);
  assert.equal(summary.categories.last30d.pageviews, 61);

  assert.equal(summary.categories.last90d.uniqueVisitors, 29);
  assert.equal(summary.categories.allTime.pageviews, 70);
  assert.equal(summary.categories.allTime.hostingPageVisits, 52);

  assert.equal(summary.monthlySeries.length, 2);
  assert.equal(summary.regions[0]?.label, 'IN');
  assert.equal(summary.regions[0]?.visits, 35);
  assert.equal(summary.devices[0]?.label, 'Mobile');
  assert.equal(summary.hourlyUtc[15]?.hits, 18);
  assert.equal(summary.activeSeries.length, 30);
});

test('computeVisitorAnalyticsSummary deduplicates Firestore visitors and tracks returning visitors', () => {
  const nowMs = Date.parse('2026-12-31T15:00:00Z');
  const summary = computeVisitorAnalyticsSummary({
    nowMs,
    firestoreEvents: [
      {
        id: 'va_1',
        kind: 'pageview',
        name: 'pageview',
        route: '/',
        referrer: 'Direct',
        device: 'Desktop',
        os: 'Windows',
        browser: 'Chrome',
        region: 'Delhi, IN',
        viewportWidth: 1440,
        sessionId: 's1',
        visitorId: 'v_repeat',
        createdAt: '2026-12-30T10:00:00Z',
      },
      {
        id: 'va_2',
        kind: 'pageview',
        name: 'pageview',
        route: '/',
        referrer: 'github.com',
        device: 'Desktop',
        os: 'Windows',
        browser: 'Chrome',
        region: 'Delhi, IN',
        viewportWidth: 1440,
        sessionId: 's2',
        visitorId: 'v_repeat',
        createdAt: '2026-12-31T10:00:00Z',
      },
      {
        id: 'va_3',
        kind: 'pageview',
        name: 'pageview',
        route: '/status',
        referrer: 'Direct',
        device: 'Mobile',
        os: 'Android',
        browser: 'Chrome',
        region: 'Mumbai, IN',
        viewportWidth: 390,
        sessionId: 's3',
        visitorId: 'v_new',
        createdAt: '2026-12-31T12:00:00Z',
      },
    ],
  });

  assert.equal(summary.categories.allTime.uniqueVisitors, 2);
  assert.equal(summary.categories.allTime.totalVisits, 3);
  assert.equal(summary.categories.allTime.pageviews, 3);
  assert.equal(summary.categories.allTime.hostingPageVisitors, 1);
  assert.equal(summary.categories.allTime.hostingPageVisits, 2);
  assert.equal(summary.returningKnown, true);
  assert.equal(summary.returningVisitorPct, 50);
  assert.equal(summary.sourceLabel, 'Firestore Events');
});

test('exportVisitorAnalyticsCsv neutralizes spreadsheet formula injection safely', () => {
  const summary = computeVisitorAnalyticsSummary({
    nowMs: Date.parse('2026-12-31T12:00:00Z'),
    cloudflareDaily: [
      {
        day: '2026-12-31',
        uniqueVisitors: 1,
        pageviews: 1,
        countries: { IN: 1 },
        routes: { '/=CMD|calc!A0': 1 },
      },
    ],
  });
  const csv = exportVisitorAnalyticsCsv(summary);
  assert.ok(csv.includes('Section,Label,Unique Visitors'));
  assert.ok(csv.includes('/=CMD|calc!A0'));

  const injected = computeVisitorAnalyticsSummary({
    nowMs: Date.parse('2026-12-31T12:00:00Z'),
    firestoreEvents: [
      {
        id: 'va_x',
        kind: 'pageview',
        name: 'pageview',
        route: '/',
        referrer: '=SUM(1+1)',
        device: 'Desktop',
        os: 'Linux',
        browser: 'Firefox',
        region: '+1234',
        viewportWidth: 1280,
        sessionId: 'sx',
        visitorId: 'vx',
        createdAt: '2026-12-31T08:00:00Z',
      },
    ],
  });
  const csv2 = exportVisitorAnalyticsCsv(injected);
  assert.ok(csv2.includes("'+1234"));
});

test('computeVisitorAnalyticsSummary returns honest zero state when no traffic exists', () => {
  const summary = computeVisitorAnalyticsSummary({ nowMs: Date.parse('2026-12-31T12:00:00Z') });
  assert.equal(summary.categories.allTime.uniqueVisitors, 0);
  assert.equal(summary.categories.allTime.pageviews, 0);
  assert.equal(summary.hostedSince, null);
  assert.equal(summary.daysLive, 0);
  assert.equal(summary.sourceLabel, 'Awaiting live traffic');
});
