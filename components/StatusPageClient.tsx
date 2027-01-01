'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { evaluateFeatureRegistry } from '@/lib/feature-registry';
import {
  buildInitialHostingStatuses,
  detectHostingPlatformFromHost,
  getHostingServicesCatalog,
  probeHostingService,
  type HostingServiceStatus,
} from '@/lib/hosting';
import { resolveApiUrl } from '@/lib/api-url';
import {
  getPublicStatusFeatures,
  type PublicStatusPayload,
} from '@/lib/status-checks';
import { useKovaThemeSync } from '@/hooks/use-kova-theme';
import { StatusPageView } from './StatusPageView';

export function StatusPageClient() {
  const { theme, toggleTheme, activeSeason, moodTheme, uiSkin } = useKovaThemeSync();
  const [statusData, setStatusData] = useState<PublicStatusPayload | null>(null);
  const [hostingStatuses, setHostingStatuses] = useState<HostingServiceStatus[]>(() =>
    buildInitialHostingStatuses(null),
  );
  const [isOnline, setIsOnline] = useState(true);
  const [apiLatencyMs, setApiLatencyMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);

  const runChecks = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    const onlineNow =
      typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
        ? navigator.onLine
        : true;
    setIsOnline(onlineNow);

    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
    const currentHostId = detectHostingPlatformFromHost(hostname);
    setHostingStatuses(buildInitialHostingStatuses(currentHostId));

    // Fetch public backend /api/status with live latency measurement
    const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
    try {
      const res = await fetch(resolveApiUrl('/api/status'), {
        method: 'GET',
        cache: 'no-store',
      });
      const elapsed = Math.max(
        1,
        Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start),
      );
      if (res.ok) {
        const json = (await res.json()) as PublicStatusPayload;
        setStatusData(json);
        setApiLatencyMs(elapsed);
        setFetchError(null);
      } else {
        setFetchError(`Status endpoint returned HTTP ${res.status}.`);
      }
    } catch {
      setFetchError('Unable to reach /api/status right now.');
    }

    // Probe hosting services in parallel
    const catalog = getHostingServicesCatalog();
    void Promise.all(
      catalog.map((spec) =>
        probeHostingService(spec, {
          isCurrentHost: currentHostId === spec.id,
          currentOrigin: origin,
        }),
      ),
    ).then((results) => {
      setHostingStatuses(results);
    });

    setLastCheckedAt(new Date().toISOString());
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    const initTimer = window.setTimeout(() => {
      void runChecks(false);
    }, 0);
    const onOnline = () => void runChecks(false);
    const onOffline = () => {
      setIsOnline(false);
      setLastCheckedAt(new Date().toISOString());
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    const timer = window.setInterval(() => {
      if (!document.hidden) void runChecks(false);
    }, 60_000);
    return () => {
      window.clearTimeout(initTimer);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.clearInterval(timer);
    };
  }, [runChecks]);

  const evaluation = useMemo(
    () =>
      evaluateFeatureRegistry({
        sourceHealth: statusData?.sourceHealth,
        firestoreReachable: statusData ? statusData.ok : null,
      }),
    [statusData],
  );

  const publicFeatures = useMemo(
    () => getPublicStatusFeatures(evaluation),
    [evaluation],
  );

  return (
    <StatusPageView
      statusData={statusData}
      hostingStatuses={hostingStatuses}
      features={publicFeatures}
      clientRuntime={evaluation.runtimeKind}
      isOnline={isOnline}
      apiLatencyMs={apiLatencyMs}
      loading={loading}
      refreshing={refreshing}
      fetchError={fetchError}
      lastCheckedAt={lastCheckedAt}
      onRefresh={() => void runChecks(true)}
      theme={theme}
      onToggleTheme={toggleTheme}
      activeSeason={activeSeason}
      moodTheme={moodTheme}
      uiSkin={uiSkin}
    />
  );
}

export default StatusPageClient;
