'use client';

import dynamic from 'next/dynamic';
import React, { useState } from 'react';
import { KovaLogo } from './KovaLogo';
import { KovaStartupSplash } from './KovaStartupSplash';

const KovaApp = dynamic(
  () => import('./KovaApp').then((mod) => mod.KovaApp),
  {
    ssr: false,
    loading: () => (
      <div
        data-testid="kova-boot-shell"
        role="status"
        aria-label="Starting KOVA"
        className="min-h-dvh w-full bg-[var(--kova-bg)] text-[var(--kova-text)] flex flex-col items-center justify-center gap-5 px-6 select-none"
      >
        <KovaLogo size={84} animated bootSequence className="text-[var(--kova-text)]" />
      </div>
    ),
  },
);

export function KovaClientShell() {
  const [splashDone, setSplashDone] = useState(false);

  return (
    <>
      <KovaApp />
      {!splashDone && <KovaStartupSplash onFinished={() => setSplashDone(true)} />}
    </>
  );
}
