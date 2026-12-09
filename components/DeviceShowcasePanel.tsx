'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Smartphone,
  Monitor,
  Download,
  RefreshCw,
  PictureInPicture2,
  Radio,
  ExternalLink,
  CheckCircle2,
  Wrench,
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
  windows_exe: Monitor,
  android_apk: Smartphone,
  ios_ipa: Smartphone,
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
      // handled gracefully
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

  const hasAnyLiveBinary = Boolean(release?.targets.some((t) => t.available));

  return (
    <div className="space-y-7 max-w-5xl" data-testid="apps-releases-view">
      {/* Frosted Glass Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--kova-glass-border)] pb-5">
        <div className="space-y-1.5">
          <div className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--kova-signal-text)]">
            Installers & Releases · {release?.tagName || 'v1.0.0'}
            {publishedDate ? ` · ${publishedDate}` : ''}
          </div>
          <h1 className="font-shoulders text-4xl sm:text-5xl uppercase tracking-tight text-[var(--kova-text)] leading-none">
            Download KOVA
          </h1>
          <p className="text-xs sm:text-sm text-[var(--kova-muted)] max-w-xl">
            Native Windows EXE, Android APK, and iOS installers — plus instant zero-install Web App (PWA) mode.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canInstallPwa && (
            <button
              type="button"
              onClick={onInstallPwa}
              className="h-10 px-4 rounded-full bg-[var(--kova-signal)] text-[#050505] text-xs font-semibold inline-flex items-center gap-2 hover:brightness-105 transition cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Install Web App Now
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadRelease()}
            disabled={loading}
            className="h-10 px-4 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[var(--kova-signal)] ${loading ? 'animate-spin' : ''}`} />
            Refresh Releases
          </button>
        </div>
      </header>

      {/* Honest CI Status Banner if no GitHub Release tag has been pushed yet */}
      {!loading && !hasAnyLiveBinary && (
        <div
          data-testid="release-ci-guide"
          className="rounded-3xl border border-[var(--kova-signal)]/35 bg-[var(--kova-glass)] backdrop-blur-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--kova-signal-text)]">
              <Wrench className="w-4 h-4" />
              Automated EXE & APK Release Builder Ready
            </div>
            <p className="text-xs text-[var(--kova-muted)] leading-relaxed max-w-2xl">
              Your GitHub Actions workflow is configured to build and attach <strong className="text-[var(--kova-text)]">KOVA-Setup-latest.exe</strong> and <strong className="text-[var(--kova-text)]">KOVA-android-latest.apk</strong> automatically whenever you push a release tag (e.g. <code className="font-mono text-[var(--kova-text)]">git tag v1.0.0 && git push --tags</code>) or run the workflow manually.
            </p>
          </div>
          {release?.actionsUrl && (
            <a
              href={release.actionsUrl}
              target="_blank"
              rel="noreferrer"
              className="h-10 px-4 rounded-full bg-[var(--kova-signal)] text-[#050505] text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 hover:brightness-105 transition whitespace-nowrap"
            >
              Open Build Workflow
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      )}

      {/* 3 Dedicated Platform Cards: Windows EXE, Android APK, iOS IPA */}
      <section className="grid sm:grid-cols-3 gap-4" data-testid="release-targets-grid">
        {(release?.targets || []).map((target) => {
          const Icon = TARGET_ICONS[target.id];
          return (
            <div
              key={target.id}
              data-testid={`release-card-${target.id}`}
              className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] backdrop-blur-xl p-5 sm:p-6 flex flex-col justify-between gap-5 transition"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-[var(--kova-glass-strong)] border border-[var(--kova-glass-border)] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5 text-[var(--kova-signal)]" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-[var(--kova-text)] leading-tight">
                        {target.platform}
                      </h2>
                      <div className="text-xs font-medium text-[var(--kova-signal-text)] mt-0.5">
                        {target.format} · {release?.tagName || 'v1.0.0'}
                      </div>
                    </div>
                  </div>
                  {target.available && (
                    <CheckCircle2 className="w-4.5 h-4.5 text-emerald-400 shrink-0" aria-label="Ready to download" />
                  )}
                </div>

                <p className="text-xs text-[var(--kova-muted)] leading-relaxed">{target.notes}</p>

                <div className="text-[11px] font-mono text-[var(--kova-muted)] tabular-nums truncate pt-2 border-t border-[var(--kova-glass-border)]">
                  {target.fileName}
                  {target.sizeBytes ? ` · ${formatBytes(target.sizeBytes)}` : ' · Ready for CI tag'}
                </div>
              </div>

              {target.available ? (
                <a
                  href={target.downloadUrl}
                  download={target.fileName}
                  className="w-full h-11 px-4 rounded-full bg-[var(--kova-signal)] text-[#050505] text-xs font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  Download {target.format}
                </a>
              ) : (
                <a
                  href={target.downloadUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full h-11 px-4 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] hover:border-[var(--kova-signal)] text-xs font-semibold text-[var(--kova-text)] inline-flex items-center justify-center gap-2 transition whitespace-nowrap"
                >
                  <Wrench className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                  Build {target.format} on GitHub
                </a>
              )}
            </div>
          );
        })}
      </section>

      {/* Utility Strip */}
      <section className="grid md:grid-cols-2 gap-4">
        <div className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] backdrop-blur-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--kova-signal-text)]">
              <PictureInPicture2 className="w-4 h-4" />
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
              className="h-9 px-4 rounded-full bg-[var(--kova-signal)] text-[#050505] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              Launch Widget
            </button>
            <button
              type="button"
              onClick={onPopOutDocumentPip}
              className="h-9 px-4 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] hover:border-[var(--kova-signal)] text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              Pop-Out PiP
            </button>
          </div>
        </div>

        <div className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] backdrop-blur-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="flex items-center gap-1.5 text-[var(--kova-signal-text)]">
                <Radio className="w-4 h-4" />
                Background Playback
              </span>
              <span className="text-[var(--kova-text)]">{backgroundRunning ? 'Active' : 'Off'}</span>
            </div>
            <h3 className="text-base font-semibold text-[var(--kova-text)]">Uninterrupted Session</h3>
            <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
              Keeps Media Session lockscreen controls active when switching tabs or minimizing.
            </p>
          </div>
          <div>
            <button
              type="button"
              onClick={onToggleBackgroundRunning}
              className={`h-9 px-4 rounded-full border text-xs font-semibold transition cursor-pointer ${
                backgroundRunning
                  ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)] text-[#050505]'
                  : 'border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] text-[var(--kova-text)]'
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
