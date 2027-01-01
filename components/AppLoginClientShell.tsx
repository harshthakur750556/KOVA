'use client';

import dynamic from 'next/dynamic';
import React from 'react';
import { KovaStartupSplash } from './KovaStartupSplash';

const AppLoginClient = dynamic(() => import('./AppLoginClient'), {
  ssr: false,
  loading: () => (
    <div
      data-testid="app-login-boot-shell"
      role="status"
      aria-label="Starting KOVA Auth"
      className="fixed inset-0 w-full h-full overflow-hidden select-none"
    >
      <KovaStartupSplash mode="loading" />
    </div>
  ),
});

export function AppLoginClientShell() {
  return <AppLoginClient />;
}
