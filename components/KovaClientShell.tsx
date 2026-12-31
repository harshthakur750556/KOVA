'use client';

import dynamic from 'next/dynamic';
import React, { useState } from 'react';
import { KovaStartupSplash } from './KovaStartupSplash';

const CHUNK_RELOAD_STORAGE_KEY = 'kova_chunk_reload_at';

function isChunkLoadFailure(error: unknown): boolean {
  if (!error) return false;
  const err = error as { name?: string; message?: string };
  const name = String(err.name || '');
  const message = String(err.message || error);
  return (
    name === 'ChunkLoadError' ||
    /Loading chunk .* failed/i.test(message) ||
    /Failed to fetch dynamically imported module/i.test(message)
  );
}

async function loadKovaAppWithRetry() {
  const maxAttempts = 3;
  let lastError: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      const mod = await import('./KovaApp');
      return mod.KovaApp;
    } catch (error) {
      lastError = error;
      if (!isChunkLoadFailure(error) || attempt === maxAttempts - 1) {
        throw error;
      }
      await new Promise((resolve) => {
        window.setTimeout(resolve, 350 * (attempt + 1));
      });
    }
  }
  throw lastError;
}

const KovaApp = dynamic(loadKovaAppWithRetry, {
  ssr: false,
  loading: () => null,
});

interface ChunkBoundaryState {
  error: Error | null;
}

class KovaChunkErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ChunkBoundaryState
> {
  state: ChunkBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ChunkBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error) {
    if (!isChunkLoadFailure(error) || typeof window === 'undefined') return;
    try {
      const lastReload = Number(window.sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY) || '0');
      const now = Date.now();
      if (!Number.isFinite(lastReload) || now - lastReload > 15_000) {
        window.sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now));
        window.location.reload();
      }
    } catch {
      // Fall through to the opaque retry UI if sessionStorage is restricted.
    }
  }

  handleRetry = () => {
    try {
      window.sessionStorage.removeItem(CHUNK_RELOAD_STORAGE_KEY);
    } catch {
      // Ignore storage errors and reload cleanly.
    }
    window.location.reload();
  };

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen w-full bg-[var(--kova-bg)] text-[var(--kova-text)] flex items-center justify-center p-6">
          <div className="max-w-sm w-full rounded-[24px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-6 text-center space-y-4">
            <h1 className="text-lg font-semibold">App update ready</h1>
            <p className="text-sm text-[var(--kova-muted)]">
              A fresh version of KOVA is available. Reload to continue listening.
            </p>
            <button
              type="button"
              onClick={this.handleRetry}
              className="h-10 px-5 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-sm font-semibold cursor-pointer"
            >
              Reload KOVA
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function KovaClientShell() {
  const [splashDone, setSplashDone] = useState(false);

  return (
    <KovaChunkErrorBoundary>
      <KovaApp />
      {!splashDone && <KovaStartupSplash onFinished={() => setSplashDone(true)} />}
    </KovaChunkErrorBoundary>
  );
}
