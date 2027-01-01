import type { Metadata } from 'next';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { StatusPageClient } from '@/components/StatusPageClient';

export const metadata: Metadata = {
  title: 'System Status · KOVA',
  description: 'Live operational status for the KOVA website, streaming APIs, apps, and every public feature.',
};

export default function StatusPage() {
  return (
    <ErrorBoundary>
      <StatusPageClient />
    </ErrorBoundary>
  );
}
