'use client';

import dynamic from 'next/dynamic';
import React from 'react';
import { KovaLogo } from './KovaLogo';

const AppLoginClient = dynamic(() => import('./AppLoginClient'), {
  ssr: false,
  loading: () => (
    <div
      data-testid="app-login-boot-shell"
      role="status"
      aria-label="Starting KOVA Auth"
      className="min-h-dvh w-full bg-[#141413] text-[#f4f3ee] flex flex-col items-center justify-center gap-5 px-6 select-none"
    >
      <KovaLogo size={44} animated bootSequence className="text-[#f4f3ee]" />
    </div>
  ),
});

export function AppLoginClientShell() {
  return <AppLoginClient />;
}
