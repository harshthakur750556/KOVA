'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  KOVA_SEASON_STORAGE_KEY,
  KOVA_THEME_STORAGE_KEY,
  getAutoMoodForSeason,
  resolveActiveSeason,
  resolvePreferredSeasonMode,
} from '@/lib/atmosphere';
import {
  KOVA_SKIN_STORAGE_KEY,
  applyInterfaceAppearanceToDocument,
  resolveInterfaceSkinId,
} from '@/lib/interface-skins';
import type { InterfaceSkinId, MoodThemeId, SeasonId, SeasonMode, ThemeMode } from '@/lib/types';

export const KOVA_THEME_SYNC_EVENT = 'kova-theme-sync';

export interface KovaThemeSyncState {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
  seasonMode: SeasonMode;
  setSeasonMode: (mode: SeasonMode) => void;
  activeSeason: SeasonId | null;
  moodTheme: MoodThemeId;
  uiSkin: InterfaceSkinId;
  setUiSkin: (skin: InterfaceSkinId) => void;
  resetUiSkin: () => void;
}

export function useKovaThemeSync(): KovaThemeSyncState {
  const [theme, setThemeState] = useState<ThemeMode>('light');
  const [seasonMode, setSeasonModeState] = useState<SeasonMode>('auto');
  const [uiSkin, setUiSkinState] = useState<InterfaceSkinId>('xeno');
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const syncFromStorage = () => {
      if (cancelled) return;
      try {
        const savedTheme = window.localStorage.getItem(KOVA_THEME_STORAGE_KEY);
        if (savedTheme === 'dark' || savedTheme === 'light') {
          setThemeState(savedTheme);
        }
        const savedSeason = window.localStorage.getItem(KOVA_SEASON_STORAGE_KEY);
        setSeasonModeState(resolvePreferredSeasonMode(window.location.search, savedSeason));
        const savedSkin = window.localStorage.getItem(KOVA_SKIN_STORAGE_KEY);
        setUiSkinState(resolveInterfaceSkinId(savedSkin));
      } catch {
        /* ignore */
      }
      setHydrated(true);
    };

    queueMicrotask(syncFromStorage);

    const onStorage = (e: StorageEvent) => {
      if (e.key === KOVA_THEME_STORAGE_KEY && (e.newValue === 'dark' || e.newValue === 'light')) {
        setThemeState(e.newValue);
      }
      if (e.key === KOVA_SEASON_STORAGE_KEY) {
        setSeasonModeState(resolvePreferredSeasonMode(null, e.newValue));
      }
      if (e.key === KOVA_SKIN_STORAGE_KEY) {
        setUiSkinState(resolveInterfaceSkinId(e.newValue));
      }
    };

    const onThemeSync = () => {
      syncFromStorage();
    };

    window.addEventListener('storage', onStorage);
    window.addEventListener(KOVA_THEME_SYNC_EVENT, onThemeSync);
    return () => {
      cancelled = true;
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(KOVA_THEME_SYNC_EVENT, onThemeSync);
    };
  }, []);

  const activeSeason = useMemo(
    () => (hydrated ? resolveActiveSeason(seasonMode) : null),
    [hydrated, seasonMode],
  );
  const moodTheme = useMemo(() => getAutoMoodForSeason(activeSeason), [activeSeason]);

  useEffect(() => {
    applyInterfaceAppearanceToDocument({
      skinId: uiSkin,
      theme,
      moodTheme,
      activeSeason,
    });
    if (hydrated) {
      try {
        window.localStorage.setItem(KOVA_THEME_STORAGE_KEY, theme);
        window.localStorage.setItem(KOVA_SKIN_STORAGE_KEY, uiSkin);
      } catch {
        /* ignore */
      }
    }
  }, [theme, moodTheme, activeSeason, uiSkin, hydrated]);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
    try {
      window.localStorage.setItem(KOVA_THEME_STORAGE_KEY, next);
      window.dispatchEvent(new Event(KOVA_THEME_SYNC_EVENT));
    } catch {
      /* ignore */
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      try {
        window.localStorage.setItem(KOVA_THEME_STORAGE_KEY, next);
        window.dispatchEvent(new Event(KOVA_THEME_SYNC_EVENT));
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
      window.dispatchEvent(new Event(KOVA_THEME_SYNC_EVENT));
    } catch {
      /* ignore */
    }
  }, []);

  const setUiSkin = useCallback((skin: InterfaceSkinId) => {
    const resolved = resolveInterfaceSkinId(skin);
    setUiSkinState(resolved);
    try {
      window.localStorage.setItem(KOVA_SKIN_STORAGE_KEY, resolved);
      window.dispatchEvent(new Event(KOVA_THEME_SYNC_EVENT));
    } catch {
      /* ignore */
    }
  }, []);

  const resetUiSkin = useCallback(() => {
    setUiSkin('xeno');
  }, [setUiSkin]);

  return {
    theme,
    setTheme,
    toggleTheme,
    seasonMode,
    setSeasonMode,
    activeSeason,
    moodTheme,
    uiSkin,
    setUiSkin,
    resetUiSkin,
  };
}
