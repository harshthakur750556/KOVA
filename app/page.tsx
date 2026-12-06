import { ErrorBoundary } from '@/components/ErrorBoundary';
import { KovaApp } from '@/components/KovaApp';

export default function HomePage() {
  return (
    <ErrorBoundary>
      <KovaApp />
    </ErrorBoundary>
  );
}
