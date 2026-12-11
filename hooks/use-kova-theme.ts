'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  KOVA_SEASON_STORAGE_KEY,
  KOVA_THEME_STORAGE_KEY,
  getAutoMoodForSeason,
  getMoodCssTokens,
  resolveActiveSeason,
  resolvePreferredSeasonMode,
} from '@/lib/atmosphere';
import type { MoodThemeId, SeasonId, SeasonMode, ThemeMode } from '@/lib/types';

export interface KovaThemeSyncState {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
  seasonMode: SeasonMode;
  setSeasonMode: (mode: SeasonMode) => void;
  activeSeason: SeasonId | null;
  moodTheme: MoodThemeId;
}

export function useKovaThemeSync(): KovaThemeSyncState {
  const [theme, setThemeState] = useState<ThemeMode>('light');
  const [seasonMode, setSeasonModeState] = useState<SeasonMode>('auto');
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const savedTheme = window.localStorage.getItem(KOVA_THEME_STORAGE_KEY);
        if (savedTheme === 'dark' || savedTheme === 'light') {
          setThemeState(savedTheme);
        }
        const savedSeason = window.localStorage.getItem(KOVA_SEASON_STORAGE_KEY);
        setSeasonModeState(resolvePreferredSeasonMode(window.location.search, savedSeason));
      } catch {
        /* ignore */
      }
      setHydrated(true);
    });

    const onStorage = (e: StorageEvent) => {
      if (e.key === KOVA_THEME_STORAGE_KEY && (e.newValue === 'dark' || e.newValue === 'light')) {
        setThemeState(e.newValue);
      }
      if (e.key === KOVA_SEASON_STORAGE_KEY) {
        setSeasonModeState(resolvePreferredSeasonMode(null, e.newValue));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      cancelled = true;
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const activeSeason = useMemo(
    () => (hydrated ? resolveActiveSeason(seasonMode) : null),
    [hydrated, seasonMode],
  );
  const moodTheme = useMemo(() => getAutoMoodForSeason(activeSeason), [activeSeason]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.setAttribute('data-mood', moodTheme);
    root.setAttribute('data-season', activeSeason ?? 'none');
    const tokens = getMoodCssTokens(moodTheme, theme);
    for (const [k, v] of Object.entries(tokens)) {
      root.style.setProperty(k, v);
    }
    if (hydrated) {
      try {
        window.localStorage.setItem(KOVA_THEME_STORAGE_KEY, theme);
      } catch {
        /* ignore */
      }
    }
  }, [theme, moodTheme, activeSeason, hydrated]);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
    try {
      window.localStorage.setItem(KOVA_THEME_STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      try {
        window.localStorage.setItem(KOVA_THEME_STORAGE_KEY, next);
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const setSeasonMode = useCallback((mode: SeasonMode) => {
    setSeasonModeState(mode);
    try {
      window.localStorage.setItem(KOVA_SEASON_STORAGE_KEY, mode);
    } catch {
      /* ignore */
    }
  }, []);

  return {
    theme,
    setTheme,
    toggleTheme,
    seasonMode,
    setSeasonMode,
    activeSeason,
    moodTheme,
  };
}
