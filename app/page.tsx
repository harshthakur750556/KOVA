import { ErrorBoundary } from '@/components/ErrorBoundary';
import { KovaClientShell } from '@/components/KovaClientShell';

export default function HomePage() {
  return (
    <ErrorBoundary>
      <KovaClientShell />
    </ErrorBoundary>
  );
}
