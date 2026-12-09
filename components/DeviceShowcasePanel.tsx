'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Smartphone,
  Monitor,
  Download,
  RefreshCw,
  PictureInPicture2,
  Radio,
} from 'lucide-react';
import type { GitHubReleaseInfo, ReleaseTargetId } from '@/lib/types';
import { formatBytes } from '@/lib/audio-utils';

interface DeviceShowcasePanelProps {
  backgroundRunning: boolean;
  onLaunchWidget: () => void;
  onPopOutDocumentPip: () => void;
  onToggleBackgroundRunning: () => void;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
}

const TARGET_ICONS: Record<ReleaseTargetId, React.ComponentType<{ className?: string }>> = {
  android_apk: Smartphone,
  ios_ipa: Smartphone,
  windows_exe: Monitor,
};

export function DeviceShowcasePanel({
  backgroundRunning,
  onLaunchWidget,
  onPopOutDocumentPip,
  onToggleBackgroundRunning,
  canInstallPwa,
  onInstallPwa,
}: DeviceShowcasePanelProps) {
  const [release, setRelease] = useState<GitHubReleaseInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const loadRelease = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/github-release');
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; release?: GitHubReleaseInfo };
        if (data.ok && data.release) setRelease(data.release);
      }
    } catch {
      // handled by fallback UI
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/github-release')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; release?: GitHubReleaseInfo } | null) => {
        if (!cancelled && data?.ok && data.release) setRelease(data.release);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const publishedDate = release?.publishedAt
    ? new Date(release.publishedAt).toLocaleDateString([], {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : null;

  return (
    <div className="space-y-7 max-w-5xl" data-testid="apps-releases-view">
      {/* Clean Architectural Header — Zero Repository Links */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--kova-line)] pb-5">
        <div className="space-y-1.5">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--kova-signal-text)]">
            Official App Installers · {release?.tagName || 'Latest'}
            {publishedDate ? ` · ${publishedDate}` : ''}
          </div>
          <h1 className="font-shoulders text-4xl sm:text-5xl uppercase tracking-tight text-[var(--kova-text)] leading-none">
            Download KOVA
          </h1>
          <p className="text-xs sm:text-sm text-[var(--kova-muted)] max-w-xl">
            Direct platform installers for Android APK, iOS, and Windows EXE — updated automatically to the newest release.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canInstallPwa && (
            <button
              type="button"
              onClick={onInstallPwa}
              className="h-10 px-4 rounded-xl bg-[var(--kova-signal)] text-[#050505] font-mono text-xs font-semibold uppercase tracking-[0.08em] inline-flex items-center gap-2 hover:brightness-110 transition cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Install Web App
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadRelease()}
            disabled={loading}
            className="h-10 px-3.5 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)] font-mono text-xs uppercase text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[var(--kova-signal)] ${loading ? 'animate-spin' : ''}`} />
            Check Updates
          </button>
        </div>
      </header>

      {/* 3 Dedicated Platform Build Cards: Android APK, iOS, Windows EXE (Zero Dev Build, Zero Repo Redirects) */}
      <section className="grid sm:grid-cols-3 gap-4" data-testid="release-targets-grid">
        {(release?.targets || []).map((target) => {
          const Icon = TARGET_ICONS[target.id];
          return (
            <div
              key={target.id}
              data-testid={`release-card-${target.id}`}
              className="rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-5 sm:p-6 flex flex-col justify-between gap-5 hover:border-[var(--kova-signal)]/60 transition"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[var(--kova-surface-alt)] border border-[var(--kova-line)] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5 text-[var(--kova-signal)]" />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-[var(--kova-text)] leading-tight">
                      {target.platform}
                    </h2>
                    <div className="font-mono text-[11px] text-[var(--kova-signal-text)] mt-0.5">
                      {target.format} · {release?.tagName || 'latest'}
                    </div>
                  </div>
                </div>

                <p className="text-xs text-[var(--kova-muted)] leading-relaxed">{target.notes}</p>

                <div className="font-mono text-[11px] text-[var(--kova-muted)] tabular-nums truncate pt-1 border-t border-[var(--kova-line)]/70">
                  {target.fileName}
                  {target.sizeBytes ? ` · ${formatBytes(target.sizeBytes)}` : ''}
                </div>
              </div>

              <a
                href={target.downloadUrl}
                download={target.fileName}
                className="w-full h-11 px-4 rounded-xl bg-[var(--kova-signal)] text-[#050505] font-mono text-xs font-semibold uppercase tracking-[0.08em] inline-flex items-center justify-center gap-2 hover:brightness-110 active:scale-[0.98] transition whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                Download {target.format}
              </a>
            </div>
          );
        })}
      </section>

      {/* Compact Desktop Widget & Background Playback Utility Strip */}
      <section className="grid md:grid-cols-2 gap-4">
        <div className="rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-signal-text)]">
              <PictureInPicture2 className="w-3.5 h-3.5" />
              <span>Mini-Player Controls</span>
            </div>
            <h3 className="text-base font-semibold text-[var(--kova-text)]">Floating Desktop Widget</h3>
            <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
              Keep playback and synced lyrics floating above other windows while you work.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onLaunchWidget}
              className="h-9 px-3.5 rounded-xl bg-[var(--kova-signal)] text-[#050505] font-mono text-[11px] font-semibold uppercase tracking-[0.06em] inline-flex items-center gap-1.5 cursor-pointer"
            >
              Launch Widget
            </button>
            <button
              type="button"
              onClick={onPopOutDocumentPip}
              className="h-9 px-3.5 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)] font-mono text-[11px] uppercase text-[var(--kova-text)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              Pop-Out PiP
            </button>
          </div>
        </div>

        <div className="rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em]">
              <span className="flex items-center gap-1.5 text-[var(--kova-signal-text)]">
                <Radio className="w-3.5 h-3.5" />
                Background Playback
              </span>
              <span className="text-[var(--kova-text)]">{backgroundRunning ? 'ON' : 'OFF'}</span>
            </div>
            <h3 className="text-base font-semibold text-[var(--kova-text)]">Uninterrupted Session</h3>
            <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
              Keeps Media Session lockscreen controls and Wake Lock active when switching tabs or minimizing.
            </p>
          </div>
          <div>
            <button
              type="button"
              onClick={onToggleBackgroundRunning}
              className={`h-9 px-4 rounded-xl border font-mono text-[11px] uppercase tracking-[0.06em] transition cursor-pointer ${
                backgroundRunning
                  ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)] text-[#050505] font-semibold'
                  : 'border-[var(--kova-line)] bg-[var(--kova-surface-alt)] text-[var(--kova-text)]'
              }`}
            >
              {backgroundRunning ? 'Background Mode: Active' : 'Enable Background Mode'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
