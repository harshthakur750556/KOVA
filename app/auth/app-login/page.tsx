import { ErrorBoundary } from '@/components/ErrorBoundary';
import { AppLoginClientShell } from '@/components/AppLoginClientShell';

export default function AppLoginPage() {
  return (
    <ErrorBoundary>
      <AppLoginClientShell />
    </ErrorBoundary>
  );
}
