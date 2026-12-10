'use client';

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { getPerfTier, prefersReducedMotion, type PerfTier } from '@/lib/perf-profile';

interface PerfState {
  tier: PerfTier;
  reducedMotion: boolean;
  /** True when decorative motion should be skipped entirely. */
  staticOnly: boolean;
}

const PerfContext = createContext<PerfState>({
  tier: 'high',
  reducedMotion: false,
  staticOnly: false,
});

/**
 * Exposes the device tier decided before first paint. Components read this instead
 * of calling matchMedia themselves, so there is exactly one source of truth and one
 * re-render when a user toggles reduced motion mid-session.
 */
export function PerfProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PerfState>({
    tier: 'high',
    reducedMotion: false,
    staticOnly: false,
  });

  useEffect(() => {
    const sync = () => {
      const tier = getPerfTier();
      const reducedMotion = prefersReducedMotion();
      setState({ tier, reducedMotion, staticOnly: reducedMotion || tier === 'low' });
    };
    sync();

    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    mq?.addEventListener?.('change', sync);
    window.addEventListener('kova:perf-change', sync);
    return () => {
      mq?.removeEventListener?.('change', sync);
      window.removeEventListener('kova:perf-change', sync);
    };
  }, []);

  const value = useMemo(() => state, [state]);
  return (
    <PerfContext.Provider value={value}>
      {/* One switch for every Motion animation in the tree: transform/layout
          animations collapse to instant updates when the OS asks for less motion. */}
      <MotionConfig reducedMotion={state.staticOnly ? 'always' : 'user'}>
        {children}
      </MotionConfig>
    </PerfContext.Provider>
  );
}

export function usePerf(): PerfState {
  return useContext(PerfContext);
}
