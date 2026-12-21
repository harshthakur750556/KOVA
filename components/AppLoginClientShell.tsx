'use client';

import dynamic from 'next/dynamic';
import React from 'react';
import { Loader2 } from 'lucide-react';

const AppLoginClient = dynamic(() => import('./AppLoginClient'), {
  ssr: false,
  loading: () => (
    <div
      data-testid="app-login-boot-shell"
      className="min-h-dvh w-full bg-[var(--kova-bg)] text-[var(--kova-text)] flex items-center justify-center"
    >
      <Loader2 className="w-6 h-6 text-[var(--kova-signal)] animate-spin" />
    </div>
  ),
});

export function AppLoginClientShell() {
  return <AppLoginClient />;
}
