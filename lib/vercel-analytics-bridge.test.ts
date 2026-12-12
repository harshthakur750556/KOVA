import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInvertedEventId,
  computeVercelAnalyticsSummary,
  deriveRegionFromLocaleAndTimezone,
  formatVercelGeoRegion,
  mergeUniqueAnalyticsEvents,
  normalizeReferrerHost,
  parseUserAgentInfo,
  rateWebVital,
  type VercelAnalyticsEventRecord,
} from './vercel-analytics-bridge';

describe('vercel-analytics-bridge', () => {
  it('generates lexicographically newest-first inverted IDs, decodes Vercel Geo headers, and merges unique events safely', () => {
    const olderId = buildInvertedEventId('va', Date.parse('2026-12-10T10:00:00Z'), 'abc123');
    const newerId = buildInvertedEventId('va', Date.parse('2026-12-11T10:00:00Z'), 'abc123');
    assert.ok(newerId < olderId, `Expected newerId (${newerId}) < olderId (${olderId})`);
    assert.ok(newerId.startsWith('va_'));

    assert.equal(
      formatVercelGeoRegion({ city: 'New%20York', region: 'NY', country: 'us' }, 'Global'),
      'New York, US',
    );
    assert.equal(
      formatVercelGeoRegion({ city: null, region: 'MH', country: 'IN' }, 'Global'),
      'MH, IN',
    );
    assert.equal(
      formatVercelGeoRegion({ city: null, region: null, country: null }, 'Kolkata, Asia'),
      'Kolkata, Asia',
    );

    const a: VercelAnalyticsEventRecord = {
      id: olderId,
      kind: 'pageview',
      name: 'pageview',
      route: '/',
      referrer: 'Direct',
      device: 'Desktop',
      os: 'macOS',
      browser: 'Chrome',
      region: 'Mumbai, IN',
      viewportWidth: 1440,
      sessionId: 's1',
      visitorId: 'v1',
      createdAt: '2026-12-10T10:00:00.000Z',
    };
    const b: VercelAnalyticsEventRecord = {
      ...a,
      id: newerId,
      route: '/admin',
      createdAt: '2026-12-11T10:00:00.000Z',
    };
    // Empty primary must never wipe existing secondary events
    const preserved = mergeUniqueAnalyticsEvents([], [a, b]);
    assert.equal(preserved.length, 2);
    assert.equal(preserved[0].id, newerId);
    // Duplicates collapse cleanly by id
    const deduped = mergeUniqueAnalyticsEvents([b, a], [a]);
    assert.equal(deduped.length, 2);
    assert.equal(deduped[0].id, newerId);
  });

  it('parses user agents, referrer hosts, regions, and Core Web Vitals ratings accurately', () => {
    const macChrome = parseUserAgentInfo(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36',
      1440,
    );
    assert.equal(macChrome.device, 'Desktop');
    assert.equal(macChrome.os, 'macOS');
    assert.equal(macChrome.browser, 'Chrome');

    const iphoneSafari = parseUserAgentInfo(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
      390,
    );
    assert.equal(iphoneSafari.device, 'Mobile');
    assert.equal(iphoneSafari.os, 'iOS');
    assert.equal(iphoneSafari.browser, 'Safari');

    assert.equal(normalizeReferrerHost('https://www.google.com/search?q=kova', 'kova.app'), 'google.com');
    assert.equal(normalizeReferrerHost('https://kova.app/admin', 'kova.app'), 'Direct');
    assert.equal(normalizeReferrerHost('', 'kova.app'), 'Direct');

    assert.equal(deriveRegionFromLocaleAndTimezone('Asia/Kolkata', 'en-IN'), 'Kolkata, Asia');
    assert.equal(deriveRegionFromLocaleAndTimezone('', 'en-US'), 'US');

    assert.equal(rateWebVital('LCP', 1900), 'good');
    assert.equal(rateWebVital('LCP', 3200), 'needs-improvement');
    assert.equal(rateWebVital('LCP', 4500), 'poor');
    assert.equal(rateWebVital('CLS', 0.04), 'good');
    assert.equal(rateWebVital('INP', 280), 'needs-improvement');
  });

  it('aggregates live Vercel Analytics Pro KPIs, breakdowns, custom events, and P75 Web Vitals', () => {
    const nowMs = Date.parse('2026-12-10T12:00:00Z');
    const events: VercelAnalyticsEventRecord[] = [
      {
        id: 'e1',
        kind: 'pageview',
        name: 'pageview',
        route: '/',
        referrer: 'google.com',
        utmSource: 'twitter',
        utmMedium: 'social',
        utmCampaign: 'launch',
        device: 'Desktop',
        os: 'macOS',
        browser: 'Chrome',
        region: 'Kolkata, Asia',
        viewportWidth: 1440,
        sessionId: 'sess-1',
        visitorId: 'vis-1',
        createdAt: new Date(nowMs - 60_000).toISOString(),
      },
      {
        id: 'e2',
        kind: 'pageview',
        name: 'pageview',
        route: '/admin',
        referrer: 'Direct',
        device: 'Desktop',
        os: 'macOS',
        browser: 'Chrome',
        region: 'Kolkata, Asia',
        viewportWidth: 1440,
        sessionId: 'sess-1',
        visitorId: 'vis-1',
        durationMs: 42_000,
        createdAt: new Date(nowMs - 18_000).toISOString(),
      },
      {
        id: 'e3',
        kind: 'event',
        name: 'track_play',
        route: '/',
        referrer: 'Direct',
        device: 'Desktop',
        os: 'macOS',
        browser: 'Chrome',
        region: 'Kolkata, Asia',
        viewportWidth: 1440,
        sessionId: 'sess-1',
        visitorId: 'vis-1',
        propsSummary: 'Starboy — The Weeknd',
        createdAt: new Date(nowMs - 12_000).toISOString(),
      },
      {
        id: 'e4',
        kind: 'pageview',
        name: 'pageview',
        route: '/',
        referrer: 'Direct',
        device: 'Mobile',
        os: 'iOS',
        browser: 'Safari',
        region: 'New York, America',
        viewportWidth: 390,
        sessionId: 'sess-2',
        visitorId: 'vis-2',
        createdAt: new Date(nowMs - 120_000).toISOString(),
      },
      {
        id: 'e5',
        kind: 'vital',
        name: 'LCP',
        route: '/',
        referrer: 'Direct',
        device: 'Desktop',
        os: 'macOS',
        browser: 'Chrome',
        region: 'Kolkata, Asia',
        viewportWidth: 1440,
        sessionId: 'sess-1',
        visitorId: 'vis-1',
        vitalName: 'LCP',
        vitalValue: 1420,
        createdAt: new Date(nowMs - 50_000).toISOString(),
      },
    ];

    const summary = computeVercelAnalyticsSummary(events, '24h', nowMs);
    assert.equal(summary.activeVisitorsNow, 2);
    assert.equal(summary.totalPageviews, 3);
    assert.equal(summary.uniqueVisitors, 2);
    assert.equal(summary.totalCustomEvents, 1);
    assert.equal(summary.bounceRatePct, 50); // sess-2 bounced, sess-1 engaged
    assert.equal(summary.pagesPerSession, 1.5);
    assert.equal(summary.topPages[0].label, '/');
    assert.equal(summary.topPages[0].count, 2);
    assert.equal(summary.utmCampaigns[0].label, 'twitter / social / launch');
    assert.equal(summary.customEvents[0].label, 'track_play');
    const lcp = summary.webVitals.find((v) => v.name === 'LCP');
    assert.equal(lcp?.p75, 1420);
    assert.equal(lcp?.rating, 'good');
    assert.equal(summary.series.length, 24);
  });
});
