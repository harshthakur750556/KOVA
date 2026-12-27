'use client';

import dynamic from 'next/dynamic';
import React from 'react';
import { KovaLogo } from './KovaLogo';

const AdminConsoleClient = dynamic(() => import('./AdminConsoleClient'), {
  ssr: false,
  loading: () => (
    <div
      data-testid="admin-boot-shell"
      role="status"
      aria-label="Starting Creator Console"
      className="min-h-dvh w-full bg-[var(--kova-bg)] text-[var(--kova-text)] flex flex-col items-center justify-center gap-5 px-6 select-none"
    >
      <KovaLogo size={44} animated bootSequence className="text-[var(--kova-text)]" />
    </div>
  ),
});

export function AdminClientShell() {
  return <AdminConsoleClient />;
}
