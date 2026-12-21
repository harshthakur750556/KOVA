import { ErrorBoundary } from '@/components/ErrorBoundary';
import { AdminClientShell } from '@/components/AdminClientShell';

export default function AdminConsolePage() {
  return (
    <ErrorBoundary>
      <AdminClientShell />
    </ErrorBoundary>
  );
}
