'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildInitialHostingStatuses,
  detectHostingPlatformFromHost,
  getHostingServicesCatalog,
  probeHostingService,
  summarizeHostingState,
  type HostingServiceId,
  type HostingServiceStatus,
} from '@/lib/hosting';

export function useHostingStatus() {
  const [currentHostId, setCurrentHostId] = useState<HostingServiceId | 'local' | null>(null);
  const [services, setServices] = useState<HostingServiceStatus[]>(() => buildInitialHostingStatuses(null));
  const [checking, setChecking] = useState(true);
  const mountedRef = useRef(true);

  const runProbe = useCallback(async () => {
    if (typeof window === 'undefined') return;
    setChecking(true);

    const detected =
      detectHostingPlatformFromHost(window.location.hostname) ||
      detectHostingPlatformFromHost(process.env.NEXT_PUBLIC_KOVA_HOSTING_TARGET) ||
      null;
    if (mountedRef.current) {
      setCurrentHostId(detected);
    }

    const catalog = getHostingServicesCatalog();
    const currentOrigin = window.location.origin;

    const results = await Promise.all(
      catalog.map((spec) =>
        probeHostingService(spec, {
          isCurrentHost: detected === spec.id,
          currentOrigin,
        }),
      ),
    );

    if (mountedRef.current) {
      setServices(results);
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const timer = window.setTimeout(() => {
      void runProbe();
    }, 0);
    return () => {
      mountedRef.current = false;
      window.clearTimeout(timer);
    };
  }, [runProbe]);

  const summary = useMemo(
    () => summarizeHostingState(services, currentHostId),
    [services, currentHostId],
  );

  return {
    services,
    summary,
    checking,
    currentHostId,
    refresh: runProbe,
  };
}
