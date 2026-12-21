'use client';

import dynamic from 'next/dynamic';
import React from 'react';

const KovaApp = dynamic(
  () => import('./KovaApp').then((mod) => mod.KovaApp),
  {
    ssr: false,
    loading: () => (
      <div
        data-testid="kova-boot-shell"
        className="min-h-dvh w-full bg-[var(--kova-bg)] text-[var(--kova-text)] flex flex-col items-center justify-center gap-3 px-6"
      >
        <div className="w-10 h-10 rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] flex items-center justify-center animate-pulse">
          <span className="font-calligraphy text-xl text-[var(--kova-signal)]">K</span>
        </div>
        <div className="text-xs font-mono uppercase tracking-[0.18em] text-[var(--kova-muted)]">
          Loading KOVA Studio...
        </div>
      </div>
    ),
  },
);

export function KovaClientShell() {
  return <KovaApp />;
}
