'use client';

import dynamic from 'next/dynamic';
import React from 'react';
import { Loader2 } from 'lucide-react';

const AdminConsoleClient = dynamic(() => import('./AdminConsoleClient'), {
  ssr: false,
  loading: () => (
    <div
      data-testid="admin-boot-shell"
      className="min-h-dvh w-full bg-[var(--kova-bg)] text-[var(--kova-text)] flex flex-col items-center justify-center gap-3 px-6"
    >
      <Loader2 className="w-6 h-6 text-[var(--kova-signal)] animate-spin" />
      <p className="text-xs text-[var(--kova-muted)]">Loading creator console...</p>
    </div>
  ),
});

export function AdminClientShell() {
  return <AdminConsoleClient />;
}
