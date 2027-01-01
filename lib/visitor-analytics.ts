import type { CloudflareDailySummary } from './cloudflare-analytics';
import type { ActivityLogRecord } from './rbac';
import type { VercelAnalyticsEventRecord } from './vercel-analytics-bridge';

export type VisitorTimeframeId = 'today' | '7d' | '30d' | '90d' | 'all';

export interface CloudflareZoneDayMetricInput {
  date: string;
  requests: number;
  pageViews: number;
  uniques: number;
  bytes: number;
}

export interface VisitorCategoryMetrics {
  id: 'today' | 'yesterday' | 'last7d' | 'last30d' | 'last90d' | 'allTime';
  label: string;
  sublabel: string;
  uniqueVisitors: number;
  totalVisits: number;
  pageviews: number;
  hostingPageVisitors: number;
  hostingPageVisits: number;
  requests: number;
  bytes: number;
  activeDays: number;
}

export interface VisitorDailyPoint {
  day: string;
  label: string;
  uniqueVisitors: number;
  totalVisits: number;
  pageviews: number;
  hostingPageVisits: number;
  requests: number;
  bytes: number;
}

export interface VisitorMonthlyPoint {
  month: string;
  label: string;
  uniqueVisitors: number;
  totalVisits: number;
  pageviews: number;
  hostingPageVisits: number;
}

export interface VisitorDimensionRow {
  label: string;
  visits: number;
  visitors: number;
  sharePct: number;
}

export interface VisitorHourlyBucket {
  hour: number;
  label: string;
  hits: number;
}

export interface VisitorAnalyticsSummary {
  generatedAt: string;
  todayKey: string;
  hostedSince: string | null;
  daysLive: number;
  sourceLabel: string;
  contributingSources: string[];
  categories: {
    today: VisitorCategoryMetrics;
    yesterday: VisitorCategoryMetrics;
    last7d: VisitorCategoryMetrics;
    last30d: VisitorCategoryMetrics;
    last90d: VisitorCategoryMetrics;
    allTime: VisitorCategoryMetrics;
  };
  allDays: VisitorDailyPoint[];
  monthlySeries: VisitorMonthlyPoint[];
  regions: VisitorDimensionRow[];
  devices: VisitorDimensionRow[];
  operatingSystems: VisitorDimensionRow[];
  browsers: VisitorDimensionRow[];
  topRoutes: VisitorDimensionRow[];
  referrers: VisitorDimensionRow[];
  utmCampaigns: VisitorDimensionRow[];
  hourlyUtc: VisitorHourlyBucket[];
  hostingPageSharePct: number;
  avgViewsPerVisit: number;
  returningVisitorPct: number;
  returningKnown: boolean;
  totalBytes: number;
  totalRequests: number;
  timeframe: VisitorTimeframeId;
  activeSeries: VisitorDailyPoint[];
}

export interface ComputeVisitorAnalyticsInput {
  cloudflareDaily?: CloudflareDailySummary[];
  cloudflareZoneDays?: CloudflareZoneDayMetricInput[];
  firestoreEvents?: VercelAnalyticsEventRecord[];
  activityLogs?: ActivityLogRecord[];
  hostedSinceOverride?: string | null;
  timeframe?: VisitorTimeframeId;
  nowMs?: number;
}

const DAY_MS = 86_400_000;

function toDayKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function shiftDayKey(baseDayKey: string, deltaDays: number): string {
  const ms = Date.parse(`${baseDayKey}T00:00:00Z`);
  if (!Number.isFinite(ms)) return baseDayKey;
  return toDayKey(ms + deltaDays * DAY_MS);
}

function formatShortDay(dayKey: string): string {
  const ms = Date.parse(`${dayKey}T00:00:00Z`);
  if (!Number.isFinite(ms)) return dayKey;
  return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function formatMonthLabel(monthKey: string): string {
  const ms = Date.parse(`${monthKey}-01T00:00:00Z`);
  if (!Number.isFinite(ms)) return monthKey;
  return new Date(ms).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function isHostingRoute(route: string): boolean {
  const clean = (route || '/').split('?')[0].split('#')[0].trim();
  return clean === '' || clean === '/';
}

function sanitizeRouteLabel(raw?: string | null): string {
  const clean = (raw || '/').split('?')[0].split('#')[0].trim();
  if (!clean.startsWith('/')) return '/';
  return clean.slice(0, 100);
}

function addCount(map: Map<string, number>, key: string, amount: number): void {
  const clean = key.trim();
  if (!clean || amount <= 0) return;
  map.set(clean, (map.get(clean) || 0) + amount);
}

function buildRowsFromCountMap(
  map: Map<string, number>,
  visitorMap?: Map<string, Set<string>>,
  limit = 10,
): VisitorDimensionRow[] {
  const entries = Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((sum, [, count]) => sum + count, 0);
  return entries.slice(0, limit).map(([label, visits]) => ({
    label,
    visits,
    visitors: visitorMap?.get(label)?.size ?? 0,
    sharePct: total > 0 ? Math.round((visits / total) * 100) : 0,
  }));
}

interface DayAccumulator {
  day: string;
  beaconUniques: number;
  beaconPageviews: number;
  beaconVisits: number;
  beaconHostingVisitors: number;
  beaconHostingVisits: number;
  zoneUniques: number;
  zonePageviews: number;
  zoneRequests: number;
  zoneBytes: number;
  eventVisitors: Set<string>;
  eventSessions: Set<string>;
  eventPageviews: number;
  eventHostingVisitors: Set<string>;
  eventHostingVisits: number;
  logVisitors: Set<string>;
  logVisits: number;
}

function getOrCreateDay(map: Map<string, DayAccumulator>, day: string): DayAccumulator {
  let acc = map.get(day);
  if (!acc) {
    acc = {
      day,
      beaconUniques: 0,
      beaconPageviews: 0,
      beaconVisits: 0,
      beaconHostingVisitors: 0,
      beaconHostingVisits: 0,
      zoneUniques: 0,
      zonePageviews: 0,
      zoneRequests: 0,
      zoneBytes: 0,
      eventVisitors: new Set<string>(),
      eventSessions: new Set<string>(),
      eventPageviews: 0,
      eventHostingVisitors: new Set<string>(),
      eventHostingVisits: 0,
      logVisitors: new Set<string>(),
      logVisits: 0,
    };
    map.set(day, acc);
  }
  return acc;
}

function normalizeHostedSince(raw?: string | null): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  const isoDay = trimmed.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoDay) && Number.isFinite(Date.parse(`${isoDay}T00:00:00Z`))) {
    return isoDay;
  }
  const parsed = Date.parse(trimmed);
  if (Number.isFinite(parsed)) {
    return toDayKey(parsed);
  }
  return null;
}

export function computeVisitorAnalyticsSummary(
  input: ComputeVisitorAnalyticsInput,
): VisitorAnalyticsSummary {
  const nowMs = input.nowMs ?? Date.now();
  const todayKey = toDayKey(nowMs);
  const yesterdayKey = shiftDayKey(todayKey, -1);
  const timeframe: VisitorTimeframeId = input.timeframe ?? '30d';

  const cfDaily = input.cloudflareDaily ?? [];
  const cfZone = input.cloudflareZoneDays ?? [];
  const events = input.firestoreEvents ?? [];
  const logs = input.activityLogs ?? [];

  const daysMap = new Map<string, DayAccumulator>();
  const regionCounts = new Map<string, number>();
  const regionVisitors = new Map<string, Set<string>>();
  const deviceCounts = new Map<string, number>();
  const deviceVisitors = new Map<string, Set<string>>();
  const osCounts = new Map<string, number>();
  const osVisitors = new Map<string, Set<string>>();
  const browserCounts = new Map<string, number>();
  const browserVisitors = new Map<string, Set<string>>();
  const routeCounts = new Map<string, number>();
  const routeVisitors = new Map<string, Set<string>>();
  const referrerCounts = new Map<string, number>();
  const referrerVisitors = new Map<string, Set<string>>();
  const utmCounts = new Map<string, number>();
  const utmVisitors = new Map<string, Set<string>>();
  const hourlyHits = new Array<number>(24).fill(0);

  const trackVisitorDim = (
    visitorsMap: Map<string, Set<string>>,
    key: string,
    visitorId?: string,
  ) => {
    if (!key || !visitorId) return;
    let set = visitorsMap.get(key);
    if (!set) {
      set = new Set<string>();
      visitorsMap.set(key, set);
    }
    set.add(visitorId);
  };

  let hasZoneData = false;
  let hasBeaconData = false;
  let hasEventData = false;
  let hasLogData = false;

  // 1. Ingest Cloudflare GraphQL Zone Days (if connected)
  for (const z of cfZone) {
    if (!z || !/^\d{4}-\d{2}-\d{2}$/.test(z.date)) continue;
    const acc = getOrCreateDay(daysMap, z.date);
    acc.zoneUniques = Math.max(acc.zoneUniques, Math.max(0, Number(z.uniques || 0)));
    acc.zonePageviews = Math.max(acc.zonePageviews, Math.max(0, Number(z.pageViews || 0)));
    acc.zoneRequests = Math.max(acc.zoneRequests, Math.max(0, Number(z.requests || 0)));
    acc.zoneBytes = Math.max(acc.zoneBytes, Math.max(0, Number(z.bytes || 0)));
    if (z.uniques > 0 || z.pageViews > 0 || z.requests > 0) hasZoneData = true;
  }

  // 2. Ingest Cloudflare privacy-preserving server beacon daily summaries
  for (const d of cfDaily) {
    if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d.day)) continue;
    const acc = getOrCreateDay(daysMap, d.day);
    acc.beaconUniques += Math.max(0, Number(d.uniqueVisitors || 0));
    acc.beaconPageviews += Math.max(0, Number(d.pageviews || 0));
    acc.beaconVisits += Math.max(0, Number(d.visits ?? d.uniqueVisitors ?? 0));
    const hostingRouteHits = Number(d.routes?.['/'] || 0);
    acc.beaconHostingVisits += Math.max(0, hostingRouteHits);
    acc.beaconHostingVisitors += Math.max(
      0,
      Number(d.hostingPageVisitors ?? (hostingRouteHits > 0 ? Math.min(d.uniqueVisitors, hostingRouteHits) : 0)),
    );
    if (d.pageviews > 0 || d.uniqueVisitors > 0) hasBeaconData = true;

    for (const [country, count] of Object.entries(d.countries || {})) {
      addCount(regionCounts, country === 'XX' ? 'Unknown Region' : country, Number(count || 0));
    }
    for (const [route, count] of Object.entries(d.routes || {})) {
      addCount(routeCounts, sanitizeRouteLabel(route), Number(count || 0));
    }
    for (const [device, count] of Object.entries(d.devices || {})) {
      addCount(deviceCounts, device, Number(count || 0));
    }
    for (const [os, count] of Object.entries(d.os || {})) {
      addCount(osCounts, os, Number(count || 0));
    }
    for (const [browser, count] of Object.entries(d.browsers || {})) {
      addCount(browserCounts, browser, Number(count || 0));
    }
    for (const [ref, count] of Object.entries(d.referrers || {})) {
      addCount(referrerCounts, ref, Number(count || 0));
    }
    if (Array.isArray(d.hourly)) {
      for (let h = 0; h < 24; h += 1) {
        hourlyHits[h] += Math.max(0, Number(d.hourly[h] || 0));
      }
    }
  }

  // 3. Ingest Firestore real-time analyticsEvents (exact timestamps, visitor/session IDs, geo, device, OS, browser, UTM)
  const visitorDaysSeen = new Map<string, Set<string>>();
  for (const ev of events) {
    if (!ev || typeof ev.createdAt !== 'string') continue;
    const ms = Date.parse(ev.createdAt);
    if (!Number.isFinite(ms)) continue;
    const day = toDayKey(ms);
    const acc = getOrCreateDay(daysMap, day);
    const visitorKey = ev.visitorId || ev.sessionId || '';
    const sessionKey = ev.sessionId || visitorKey;
    const route = sanitizeRouteLabel(ev.route);

    if (visitorKey) {
      acc.eventVisitors.add(visitorKey);
      let daysSet = visitorDaysSeen.get(visitorKey);
      if (!daysSet) {
        daysSet = new Set<string>();
        visitorDaysSeen.set(visitorKey, daysSet);
      }
      daysSet.add(day);
    }
    if (sessionKey) {
      acc.eventSessions.add(sessionKey);
    }

    if (ev.kind === 'pageview') {
      acc.eventPageviews += 1;
      hasEventData = true;
      if (isHostingRoute(route)) {
        acc.eventHostingVisits += 1;
        if (visitorKey) acc.eventHostingVisitors.add(visitorKey);
      }

      const region = (ev.region || 'Global').trim() || 'Global';
      const device = ev.device || 'Desktop';
      const os = (ev.os || 'Other OS').trim() || 'Other OS';
      const browser = (ev.browser || 'Other').trim() || 'Other';
      const referrer = (ev.referrer || 'Direct').trim() || 'Direct';

      addCount(regionCounts, region, 1);
      trackVisitorDim(regionVisitors, region, visitorKey);
      addCount(deviceCounts, device, 1);
      trackVisitorDim(deviceVisitors, device, visitorKey);
      addCount(osCounts, os, 1);
      trackVisitorDim(osVisitors, os, visitorKey);
      addCount(browserCounts, browser, 1);
      trackVisitorDim(browserVisitors, browser, visitorKey);
      addCount(routeCounts, route, 1);
      trackVisitorDim(routeVisitors, route, visitorKey);
      addCount(referrerCounts, referrer, 1);
      trackVisitorDim(referrerVisitors, referrer, visitorKey);

      const hourUtc = new Date(ms).getUTCHours();
      if (hourUtc >= 0 && hourUtc < 24) hourlyHits[hourUtc] += 1;
    }

    if (ev.utmSource || ev.utmCampaign) {
      const utmLabel = [ev.utmSource, ev.utmMedium, ev.utmCampaign].filter(Boolean).join(' / ');
      addCount(utmCounts, utmLabel, 1);
      trackVisitorDim(utmVisitors, utmLabel, visitorKey);
    }
  }

  // 4. Ingest ActivityLogs (visits only) to broaden historical footprint
  for (const log of logs) {
    if (!log || log.type !== 'visit') continue;
    const rawDay = log.dayKey && /^\d{4}-\d{2}-\d{2}$/.test(log.dayKey)
      ? log.dayKey
      : typeof log.createdAt === 'string' && /^\d{4}-\d{2}-\d{2}/.test(log.createdAt)
        ? log.createdAt.slice(0, 10)
        : '';
    if (!rawDay) continue;
    const acc = getOrCreateDay(daysMap, rawDay);
    acc.logVisits += 1;
    const vk = log.uid || log.sessionId || '';
    if (vk) acc.logVisitors.add(vk);
    if (typeof log.hourUtc === 'number' && log.hourUtc >= 0 && log.hourUtc < 24) {
      hourlyHits[log.hourUtc] += 1;
    }
    hasLogData = true;
  }

  // Compute daily unified points
  const sortedDayKeys = Array.from(daysMap.keys()).sort();
  const earliestObserved = sortedDayKeys[0] ?? null;
  const overrideDay = normalizeHostedSince(input.hostedSinceOverride);
  const hostedSince =
    overrideDay && earliestObserved
      ? overrideDay < earliestObserved
        ? overrideDay
        : earliestObserved
      : overrideDay || earliestObserved || null;

  const daysLive = hostedSince
    ? Math.max(
        1,
        Math.floor(
          (Date.parse(`${todayKey}T00:00:00Z`) - Date.parse(`${hostedSince}T00:00:00Z`)) / DAY_MS,
        ) + 1,
      )
    : 0;

  const allDays: VisitorDailyPoint[] = sortedDayKeys.map((day) => {
    const acc = daysMap.get(day)!;
    const uniqueVisitors = Math.max(
      acc.zoneUniques,
      acc.beaconUniques,
      acc.eventVisitors.size,
      acc.logVisitors.size,
    );
    const pageviews = Math.max(
      acc.zonePageviews,
      acc.beaconPageviews,
      acc.eventPageviews,
      acc.logVisits,
    );
    const totalVisits = Math.max(
      acc.zoneUniques,
      acc.beaconVisits,
      acc.eventSessions.size,
      acc.logVisits,
      uniqueVisitors,
    );
    const hostingPageVisits = Math.max(acc.beaconHostingVisits, acc.eventHostingVisits);
    const hostingPageVisitors = Math.max(
      acc.beaconHostingVisitors,
      acc.eventHostingVisitors.size,
      hostingPageVisits > 0 ? Math.min(uniqueVisitors, hostingPageVisits) : 0,
    );

    return {
      day,
      label: formatShortDay(day),
      uniqueVisitors,
      totalVisits,
      pageviews,
      hostingPageVisits,
      requests: acc.zoneRequests,
      bytes: acc.zoneBytes,
    };
  });

  const pointByDay = new Map<string, VisitorDailyPoint>();
  for (const p of allDays) pointByDay.set(p.day, p);

  const buildCategory = (
    id: VisitorCategoryMetrics['id'],
    label: string,
    sublabel: string,
    filterFn: (day: string) => boolean,
  ): VisitorCategoryMetrics => {
    let uniqueVisitors = 0;
    let totalVisits = 0;
    let pageviews = 0;
    let hostingPageVisits = 0;
    let requests = 0;
    let bytes = 0;
    let activeDays = 0;

    const dedupEventVisitors = new Set<string>();
    const dedupEventHostingVisitors = new Set<string>();
    const dedupLogVisitors = new Set<string>();

    let hasNonEventUniqueSum = 0;
    let hasNonEventHostingVisitorSum = 0;

    for (const [day, acc] of daysMap.entries()) {
      if (!filterFn(day)) continue;
      const pt = pointByDay.get(day);
      if (!pt) continue;
      if (pt.pageviews > 0 || pt.uniqueVisitors > 0 || pt.totalVisits > 0) {
        activeDays += 1;
      }
      totalVisits += pt.totalVisits;
      pageviews += pt.pageviews;
      hostingPageVisits += pt.hostingPageVisits;
      requests += pt.requests;
      bytes += pt.bytes;

      const edgeDayUniques = Math.max(acc.zoneUniques, acc.beaconUniques);
      hasNonEventUniqueSum += edgeDayUniques;
      hasNonEventHostingVisitorSum += acc.beaconHostingVisitors;

      for (const v of acc.eventVisitors) dedupEventVisitors.add(v);
      for (const v of acc.eventHostingVisitors) dedupEventHostingVisitors.add(v);
      for (const v of acc.logVisitors) dedupLogVisitors.add(v);
    }

    uniqueVisitors = Math.max(
      hasNonEventUniqueSum,
      dedupEventVisitors.size,
      dedupLogVisitors.size,
    );
    const hostingPageVisitors =
      hasNonEventHostingVisitorSum > 0 || dedupEventHostingVisitors.size > 0
        ? Math.max(hasNonEventHostingVisitorSum, dedupEventHostingVisitors.size)
        : 0;

    return {
      id,
      label,
      sublabel,
      uniqueVisitors,
      totalVisits,
      pageviews,
      hostingPageVisitors,
      hostingPageVisits,
      requests,
      bytes,
      activeDays,
    };
  };

  const start7d = shiftDayKey(todayKey, -6);
  const start30d = shiftDayKey(todayKey, -29);
  const start90d = shiftDayKey(todayKey, -89);

  const categories = {
    today: buildCategory('today', 'Today', todayKey, (d) => d === todayKey),
    yesterday: buildCategory('yesterday', 'Yesterday', yesterdayKey, (d) => d === yesterdayKey),
    last7d: buildCategory('last7d', 'Last 7 Days', `${start7d} → ${todayKey}`, (d) => d >= start7d && d <= todayKey),
    last30d: buildCategory('last30d', 'Last 30 Days', 'Rolling 1 month', (d) => d >= start30d && d <= todayKey),
    last90d: buildCategory('last90d', 'Last 90 Days', 'Rolling 3 months', (d) => d >= start90d && d <= todayKey),
    allTime: buildCategory(
      'allTime',
      'All Time (Hosted → Now)',
      hostedSince ? `Since ${hostedSince} (${daysLive}d)` : 'Awaiting first visit',
      () => true,
    ),
  };

  // Monthly aggregation
  const monthlyMap = new Map<string, VisitorMonthlyPoint>();
  for (const pt of allDays) {
    const month = pt.day.slice(0, 7);
    const existing = monthlyMap.get(month) || {
      month,
      label: formatMonthLabel(month),
      uniqueVisitors: 0,
      totalVisits: 0,
      pageviews: 0,
      hostingPageVisits: 0,
    };
    existing.uniqueVisitors += pt.uniqueVisitors;
    existing.totalVisits += pt.totalVisits;
    existing.pageviews += pt.pageviews;
    existing.hostingPageVisits += pt.hostingPageVisits;
    monthlyMap.set(month, existing);
  }
  const monthlySeries = Array.from(monthlyMap.values()).sort((a, b) => a.month.localeCompare(b.month));

  // Build padded chronological series for selected timeframe
  const activeSeries: VisitorDailyPoint[] = [];
  if (timeframe === 'today') {
    const pt = pointByDay.get(todayKey);
    activeSeries.push(
      pt || {
        day: todayKey,
        label: formatShortDay(todayKey),
        uniqueVisitors: 0,
        totalVisits: 0,
        pageviews: 0,
        hostingPageVisits: 0,
        requests: 0,
        bytes: 0,
      },
    );
  } else if (timeframe === 'all') {
    const startKey = hostedSince || shiftDayKey(todayKey, -13);
    const spanDays = Math.min(
      180,
      Math.max(
        1,
        Math.floor(
          (Date.parse(`${todayKey}T00:00:00Z`) - Date.parse(`${startKey}T00:00:00Z`)) / DAY_MS,
        ) + 1,
      ),
    );
    if (allDays.length > 180) {
      activeSeries.push(...allDays.slice(-180));
    } else {
      for (let i = spanDays - 1; i >= 0; i -= 1) {
        const dKey = shiftDayKey(todayKey, -i);
        activeSeries.push(
          pointByDay.get(dKey) || {
            day: dKey,
            label: formatShortDay(dKey),
            uniqueVisitors: 0,
            totalVisits: 0,
            pageviews: 0,
            hostingPageVisits: 0,
            requests: 0,
            bytes: 0,
          },
        );
      }
    }
  } else {
    const windowDays = timeframe === '7d' ? 7 : timeframe === '30d' ? 30 : 90;
    for (let i = windowDays - 1; i >= 0; i -= 1) {
      const dKey = shiftDayKey(todayKey, -i);
      activeSeries.push(
        pointByDay.get(dKey) || {
          day: dKey,
          label: formatShortDay(dKey),
          uniqueVisitors: 0,
          totalVisits: 0,
          pageviews: 0,
          hostingPageVisits: 0,
          requests: 0,
          bytes: 0,
        },
      );
    }
  }

  const returningKnown = visitorDaysSeen.size > 0;
  let returningCount = 0;
  for (const daysSet of visitorDaysSeen.values()) {
    if (daysSet.size > 1) returningCount += 1;
  }
  const returningVisitorPct = returningKnown
    ? Math.round((returningCount / visitorDaysSeen.size) * 100)
    : 0;

  const totalPageviewsAll = categories.allTime.pageviews;
  const totalVisitsAll = categories.allTime.totalVisits;
  const hostingPageSharePct =
    totalPageviewsAll > 0
      ? Math.round((categories.allTime.hostingPageVisits / totalPageviewsAll) * 100)
      : 0;
  const avgViewsPerVisit =
    totalVisitsAll > 0 ? Number((totalPageviewsAll / totalVisitsAll).toFixed(2)) : 0;

  const contributingSources: string[] = [];
  if (hasZoneData) contributingSources.push('Cloudflare GraphQL');
  if (hasBeaconData) contributingSources.push('Server Beacon');
  if (hasEventData) contributingSources.push('Firestore Events');
  if (hasLogData) contributingSources.push('Activity Logs');

  const sourceLabel =
    contributingSources.length === 0
      ? 'Awaiting live traffic'
      : contributingSources.length === 1
        ? contributingSources[0]
        : `Combined (${contributingSources.join(' + ')})`;

  return {
    generatedAt: new Date(nowMs).toISOString(),
    todayKey,
    hostedSince,
    daysLive,
    sourceLabel,
    contributingSources,
    categories,
    allDays,
    monthlySeries,
    regions: buildRowsFromCountMap(regionCounts, regionVisitors, 12),
    devices: buildRowsFromCountMap(deviceCounts, deviceVisitors, 6),
    operatingSystems: buildRowsFromCountMap(osCounts, osVisitors, 8),
    browsers: buildRowsFromCountMap(browserCounts, browserVisitors, 8),
    topRoutes: buildRowsFromCountMap(routeCounts, routeVisitors, 12),
    referrers: buildRowsFromCountMap(referrerCounts, referrerVisitors, 10),
    utmCampaigns: buildRowsFromCountMap(utmCounts, utmVisitors, 8),
    hourlyUtc: hourlyHits.map((hits, hour) => ({
      hour,
      label: `${String(hour).padStart(2, '0')}:00`,
      hits,
    })),
    hostingPageSharePct,
    avgViewsPerVisit,
    returningVisitorPct,
    returningKnown,
    totalBytes: categories.allTime.bytes,
    totalRequests: categories.allTime.requests,
    timeframe,
    activeSeries,
  };
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Neutralize spreadsheet formula injection characters (=, +, -, @, \t, \r)
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportVisitorAnalyticsCsv(summary: VisitorAnalyticsSummary): string {
  const lines: string[] = [];
  lines.push(['Section', 'Label', 'Unique Visitors', 'Total Visits', 'Pageviews', 'Hosting Page Visits', 'Requests', 'Bytes'].map(escapeCsvCell).join(','));

  const cats = Object.values(summary.categories);
  for (const c of cats) {
    lines.push(
      ['Category', c.label, c.uniqueVisitors, c.totalVisits, c.pageviews, c.hostingPageVisits, c.requests, c.bytes]
        .map(escapeCsvCell)
        .join(','),
    );
  }
  for (const d of summary.allDays) {
    lines.push(
      ['Daily', d.day, d.uniqueVisitors, d.totalVisits, d.pageviews, d.hostingPageVisits, d.requests, d.bytes]
        .map(escapeCsvCell)
        .join(','),
    );
  }
  for (const r of summary.regions) {
    lines.push(['Region', r.label, r.visitors, r.visits, '', '', '', ''].map(escapeCsvCell).join(','));
  }
  for (const route of summary.topRoutes) {
    lines.push(['Route', route.label, route.visitors, route.visits, '', '', '', ''].map(escapeCsvCell).join(','));
  }
  return lines.join('\n');
}
