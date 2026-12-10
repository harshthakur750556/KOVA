'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  applySkin,
  getSkin,
  readSkin,
  writeSkin,
  type SkinDef,
  type SkinId,
  type SkinMode,
} from '@/lib/ui-skins';

interface SkinState {
  skin: SkinId;
  def: SkinDef;
  /** Set when the skin only exists in one mode; the theme toggle is disabled. */
  forcedMode: SkinMode | undefined;
  setSkin: (id: SkinId) => void;
}

const SkinContext = createContext<SkinState>({
  skin: 'xeno',
  def: getSkin('xeno'),
  forcedMode: undefined,
  setSkin: () => {},
});

export function SkinProvider({ children }: { children: React.ReactNode }) {
  const [skin, setSkinState] = useState<SkinId>('xeno');

  useEffect(() => {
    const initial = readSkin();
    setSkinState(initial);
    applySkin(initial);
  }, []);

  const setSkin = useCallback((id: SkinId) => {
    setSkinState(id);
    writeSkin(id);
    applySkin(id);
  }, []);

  const value = useMemo<SkinState>(
    () => ({ skin, def: getSkin(skin), forcedMode: getSkin(skin).forceMode, setSkin }),
    [skin, setSkin],
  );

  return <SkinContext.Provider value={value}>{children}</SkinContext.Provider>;
}

export function useSkin(): SkinState {
  return useContext(SkinContext);
}
