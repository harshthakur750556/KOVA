'use client';

import dynamic from 'next/dynamic';
import React from 'react';
import { KovaLogo } from './KovaLogo';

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
        <div className="relative flex items-center justify-center">
          <div
            aria-hidden="true"
            className="absolute inset-0 -m-6 rounded-full bg-[var(--kova-signal)]/12 blur-2xl pointer-events-none"
          />
          <KovaLogo
            size={48}
            animated
            bootSequence
            className="relative z-10 text-[var(--kova-text)]"
          />
        </div>
        <div className="inline-flex items-baseline gap-0.5 leading-none opacity-90">
          <span className="font-editorial italic text-[24px] tracking-[-0.03em] text-[var(--kova-text)] font-medium">
            Ko
          </span>
          <span className="font-editorial text-[22px] tracking-[0.06em] uppercase text-[var(--kova-text)] font-normal">
            va
          </span>
          <span
            aria-hidden="true"
            className="w-1.5 h-1.5 rounded-full bg-[var(--kova-signal)] ml-0.5 -translate-y-2.5 shrink-0"
          />
        </div>
      </div>
    ),
  },
);

export function KovaClientShell() {
  return <KovaApp />;
}
