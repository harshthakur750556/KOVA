'use client';

import dynamic from 'next/dynamic';
import React from 'react';
import { KovaStartupSplash } from './KovaStartupSplash';

const AdminConsoleClient = dynamic(() => import('./AdminConsoleClient'), {
  ssr: false,
  loading: () => (
    <div
      data-testid="admin-boot-shell"
      role="status"
      aria-label="Starting Creator Console"
      className="fixed inset-0 w-full h-full overflow-hidden select-none"
    >
      <KovaStartupSplash mode="loading" />
    </div>
  ),
});

export function AdminClientShell() {
  return <AdminConsoleClient />;
}
