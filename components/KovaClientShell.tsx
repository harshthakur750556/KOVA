'use client';

import dynamic from 'next/dynamic';
import React, { useState } from 'react';
import { KovaStartupSplash } from './KovaStartupSplash';

const CHUNK_RELOAD_STORAGE_KEY = 'kova_chunk_reload_at';
const CHUNK_RELOAD_COUNT_KEY = 'kova_chunk_reload_count';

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

async function clearStaleAppCaches(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((k) => window.caches.delete(k)));
    }
  } catch {
    /* ignore cache clear failures */
  }
  try {
    if (navigator.serviceWorker?.getRegistrations) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.update().catch(() => undefined)));
    }
  } catch {
    /* ignore service worker update failures */
  }
}

async function loadKovaAppWithRetry() {
  const maxAttempts = 3;
  let lastError: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      const mod = await import('./KovaApp');
      try {
        window.sessionStorage.removeItem(CHUNK_RELOAD_COUNT_KEY);
      } catch {
        /* ignore */
      }
      return mod.KovaApp;
    } catch (error) {
      lastError = error;
      if (!isChunkLoadFailure(error) || attempt === maxAttempts - 1) {
        throw error;
      }
      await clearStaleAppCaches();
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
    if (typeof window === 'undefined') return;
    if (!isChunkLoadFailure(error)) {
      console.error('KOVA runtime boundary caught error:', error);
      return;
    }
    try {
      const lastReload = Number(window.sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY) || '0');
      const count = Number(window.sessionStorage.getItem(CHUNK_RELOAD_COUNT_KEY) || '0');
      const now = Date.now();
      if (count < 1 && (!Number.isFinite(lastReload) || now - lastReload > 30_000)) {
        window.sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now));
        window.sessionStorage.setItem(CHUNK_RELOAD_COUNT_KEY, String(count + 1));
        void clearStaleAppCaches().finally(() => {
          window.location.reload();
        });
      }
    } catch {
      // Fall through to the retry UI if sessionStorage is restricted.
    }
  }

  handleHardReload = () => {
    try {
      window.sessionStorage.removeItem(CHUNK_RELOAD_STORAGE_KEY);
      window.sessionStorage.removeItem(CHUNK_RELOAD_COUNT_KEY);
    } catch {
      // Ignore storage errors and reload cleanly.
    }
    void clearStaleAppCaches().finally(() => {
      window.location.reload();
    });
  };

  handleResetBoundary = () => {
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      const isChunk = isChunkLoadFailure(this.state.error);
      const safeDetail = (this.state.error.message || '').slice(0, 140);
      return (
        <div className="min-h-screen w-full bg-[var(--kova-bg)] text-[var(--kova-text)] flex items-center justify-center p-6">
          <div className="max-w-sm w-full rounded-[24px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-6 text-center space-y-4">
            <h1 className="text-lg font-semibold">
              {isChunk ? 'App update ready' : 'Unable to start KOVA'}
            </h1>
            <p className="text-sm text-[var(--kova-muted)]">
              {isChunk
                ? 'A fresh version of KOVA is available. Clear cache and reload to continue listening.'
                : safeDetail || 'An unexpected startup error occurred.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {!isChunk && (
                <button
                  type="button"
                  onClick={this.handleResetBoundary}
                  className="h-10 px-5 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] text-sm font-semibold text-[var(--kova-text)] cursor-pointer"
                >
                  Try again
                </button>
              )}
              <button
                type="button"
                onClick={this.handleHardReload}
                className="h-10 px-5 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-sm font-semibold cursor-pointer"
              >
                Reload KOVA
              </button>
            </div>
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
