'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { getPerfTier, prefersReducedMotion, type PerfTier } from '@/lib/perf-profile';
import {
  DEFAULT_SETTINGS,
  applyFlagsToDocument,
  flagsForPreset,
  readSettings,
  resolveFlags,
  writeSettings,
  type PerfFlags,
  type PerfPreset,
  type PerfSettings,
} from '@/lib/perf-settings';

interface PerfState {
  tier: PerfTier;
  /** Effective switches after the preset + device profile are resolved. */
  flags: PerfFlags;
  /** Raw user preference. */
  settings: PerfSettings;
  /** True when Motion animations should be skipped entirely. */
  staticOnly: boolean;
  reducedMotion: boolean;
  setPreset: (preset: PerfPreset) => void;
  toggleFlag: (key: keyof PerfFlags) => void;
  resetPreset: () => void;
}

const PerfContext = createContext<PerfState>({
  tier: 'high',
  flags: flagsForPreset('off', 'high'),
  settings: DEFAULT_SETTINGS,
  staticOnly: false,
  reducedMotion: false,
  setPreset: () => {},
  toggleFlag: () => {},
  resetPreset: () => {},
});

/**
 * Single source of truth for "how expensive may this screen be".
 *
 * The device tier is decided before first paint; the user's power-saving choices
 * live on top of it (Settings → Performance). Both resolve to one `flags` object
 * that components and CSS read, so a switch flip repaints instead of remounting.
 */
export function PerfProvider({ children }: { children: React.ReactNode }) {
  const [tier, setTier] = useState<PerfTier>('high');
  const [settings, setSettings] = useState<PerfSettings>(DEFAULT_SETTINGS);
  const [osReducedMotion, setOsReducedMotion] = useState(false);
  /** False until the stored preferences have been read on the client. */
  const [hydrated, setHydrated] = useState(false);

  // Hydrate from storage after mount so the server markup stays deterministic.
  useEffect(() => {
    setTier(getPerfTier());
    setSettings(readSettings());
    setOsReducedMotion(prefersReducedMotion());
    setHydrated(true);
  }, []);

  useEffect(() => {
    const onTier = () => setTier(getPerfTier());
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const onMotion = () => setOsReducedMotion(prefersReducedMotion());
    mq?.addEventListener?.('change', onMotion);
    window.addEventListener('kova:perf-change', onTier);
    return () => {
      mq?.removeEventListener?.('change', onMotion);
      window.removeEventListener('kova:perf-change', onTier);
    };
  }, []);

  const flags = useMemo(() => resolveFlags(settings, tier), [settings, tier]);

  // A user who asked their OS for less motion never gets decorative motion,
  // even if the app preset says "everything on".
  const effectiveFlags = useMemo<PerfFlags>(
    () => (osReducedMotion ? { ...flags, reduceMotion: true } : flags),
    [flags, osReducedMotion],
  );

  // Wait for the stored preferences before touching <html>: the bootstrap script
  // already painted the right profile, so writing the pre-hydration defaults here
  // would flash "everything on" for a frame on a low-end device.
  useEffect(() => {
    if (!hydrated) return;
    applyFlagsToDocument(effectiveFlags);
  }, [effectiveFlags, hydrated]);

  const commit = useCallback(
    (next: PerfSettings) => {
      setSettings(next);
      writeSettings(next);
      applyFlagsToDocument(resolveFlags(next, tier));
    },
    [tier],
  );

  const setPreset = useCallback(
    (preset: PerfPreset) => {
      commit({ preset, ...flagsForPreset(preset === 'custom' ? 'auto' : preset, tier) });
    },
    [commit, tier],
  );

  const toggleFlag = useCallback(
    (key: keyof PerfFlags) => {
      // Flipping any switch detaches from the preset but keeps the current values,
      // so nothing else on screen changes underneath the user.
      const base = resolveFlags(settings, tier);
      commit({ ...base, ...effectiveFlags, preset: 'custom', [key]: !effectiveFlags[key] });
    },
    [commit, settings, tier, effectiveFlags],
  );

  const resetPreset = useCallback(() => {
    commit({ preset: 'auto', ...flagsForPreset('auto', tier) });
  }, [commit, tier]);

  const value = useMemo<PerfState>(
    () => ({
      tier,
      flags: effectiveFlags,
      settings,
      staticOnly: effectiveFlags.reduceMotion,
      reducedMotion: effectiveFlags.reduceMotion,
      setPreset,
      toggleFlag,
      resetPreset,
    }),
    [tier, effectiveFlags, settings, setPreset, toggleFlag, resetPreset],
  );

  return (
    <PerfContext.Provider value={value}>
      {/* One switch for every Motion animation in the tree: transform/layout
          animations collapse to instant updates when motion is switched off. */}
      <MotionConfig reducedMotion={effectiveFlags.reduceMotion ? 'always' : 'user'}>
        {children}
      </MotionConfig>
    </PerfContext.Provider>
  );
}

export function usePerf(): PerfState {
  return useContext(PerfContext);
}

/** Effective switches only — the common case in leaf components. */
export function usePerfFlags(): PerfFlags {
  return useContext(PerfContext).flags;
}
