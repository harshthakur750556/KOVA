'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Smartphone,
  Monitor,
  Terminal,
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
import { ScrollReveal } from './ScrollReveal';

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
  linux_deb: Terminal,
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
    <div className="space-y-7 max-w-6xl" data-testid="apps-releases-view">
      {/* Clean Consumer Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--kova-glass-border)] pb-5">
        <div className="space-y-1.5">
          <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--kova-signal-text)]">
            Installers & Releases · {release?.tagName || 'v1.0.0'}
            {publishedDate ? ` · ${publishedDate}` : ''}
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--kova-text)] leading-tight">
            Download KOVA
          </h1>
          <p className="text-xs sm:text-sm text-[var(--kova-muted)] max-w-2xl">
            Native installers for Windows, Linux Debian, Android, and iOS — plus instant zero-install Web App (PWA) mode.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canInstallPwa && (
            <button
              type="button"
              onClick={onInstallPwa}
              className="h-10 px-4 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-2 hover:brightness-105 transition cursor-pointer whitespace-nowrap shadow-xs"
            >
              <Download className="w-3.5 h-3.5" />
              Install Web App
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadRelease()}
            disabled={loading}
            className="h-10 px-4 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)]/50 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[var(--kova-signal)] ${loading ? 'animate-spin' : ''}`} />
            Refresh Releases
          </button>
        </div>
      </header>

      {/* Honest CI Status Banner if no GitHub Release tag has been pushed yet */}
      {!loading && !hasAnyLiveBinary && (
        <ScrollReveal
          data-testid="release-ci-guide"
          y={16}
          className="rounded-3xl border border-[var(--kova-signal)]/30 bg-[var(--kova-surface)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_4px_18px_rgba(15,23,42,0.04)]"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--kova-signal-text)]">
              <Wrench className="w-4 h-4" />
              Automated Multi-Platform Release Builder Ready
            </div>
            <p className="text-xs text-[var(--kova-muted)] leading-relaxed max-w-2xl">
              Your GitHub Actions workflow builds and attaches{' '}
              <strong className="text-[var(--kova-text)]">Windows (.exe)</strong>,{' '}
              <strong className="text-[var(--kova-text)]">Linux Debian (.deb)</strong>,{' '}
              <strong className="text-[var(--kova-text)]">Android (.apk)</strong>, and{' '}
              <strong className="text-[var(--kova-text)]">iOS (.ipa)</strong> automatically whenever you push a release tag or run the workflow manually.
            </p>
          </div>
          {release?.actionsUrl && (
            <a
              href={release.actionsUrl}
              target="_blank"
              rel="noreferrer"
              className="h-10 px-4 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 hover:brightness-105 transition whitespace-nowrap"
            >
              Open Build Workflow
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </ScrollReveal>
      )}

      {/* 4 Dedicated Platform Cards: Windows EXE, Linux Debian DEB, Android APK, iOS IPA */}
      <ScrollReveal as="section" y={18} className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4" data-testid="release-targets-grid">
        {(release?.targets || []).map((target) => {
          const Icon = TARGET_ICONS[target.id] || Monitor;
          const isLinuxDeb = target.id === 'linux_deb';
          return (
            <div
              key={target.id}
              data-testid={`release-card-${target.id}`}
              className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:border-[var(--kova-glass-border-hover)] shadow-[0_4px_16px_rgba(15,23,42,0.04)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.22)] p-5 flex flex-col justify-between gap-5 transition"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-[var(--kova-surface-alt)] border border-[var(--kova-glass-border)] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5 text-[var(--kova-signal)]" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-[var(--kova-text)] leading-tight truncate">
                        {target.platform}
                      </h2>
                      <div className="text-xs font-medium text-[var(--kova-signal-text)] mt-0.5">
                        .{target.format.toLowerCase()} · {release?.tagName || 'v1.0.0'}
                      </div>
                    </div>
                  </div>
                  {target.available && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" aria-label="Ready to download" />
                  )}
                </div>

                <p className="text-xs text-[var(--kova-muted)] leading-relaxed">{target.notes}</p>

                {isLinuxDeb && (
                  <div className="rounded-xl bg-[var(--kova-surface-alt)] border border-[var(--kova-glass-border)] px-3 py-2 font-mono text-[10px] text-[var(--kova-text)] overflow-x-auto no-scrollbar">
                    sudo apt install ./{target.fileName}
                  </div>
                )}

                <div className="text-[11px] font-mono text-[var(--kova-muted)] tabular-nums truncate pt-2 border-t border-[var(--kova-glass-border)]">
                  {target.fileName}
                  {target.sizeBytes ? ` · ${formatBytes(target.sizeBytes)}` : ' · Ready for CI tag'}
                </div>
              </div>

              {target.available ? (
                <a
                  href={target.downloadUrl}
                  download={target.fileName}
                  className="w-full h-10 px-4 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition whitespace-nowrap shadow-xs"
                >
                  <Download className="w-4 h-4" />
                  Download .{target.format.toLowerCase()}
                </a>
              ) : (
                <a
                  href={target.downloadUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full h-10 px-4 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)] text-xs font-semibold text-[var(--kova-text)] inline-flex items-center justify-center gap-2 transition whitespace-nowrap"
                >
                  <Wrench className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                  Build .{target.format.toLowerCase()} on GitHub
                </a>
              )}
            </div>
          );
        })}
      </ScrollReveal>

      {/* Utility Strip */}
      <ScrollReveal as="section" y={18} delay={0.05} className="grid md:grid-cols-2 gap-4">
        <div className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] shadow-[0_4px_16px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between gap-4">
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
              className="h-9 px-4 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105 transition cursor-pointer"
            >
              Launch Widget
            </button>
            <button
              type="button"
              onClick={onPopOutDocumentPip}
              className="h-9 px-4 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)] text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              Pop-Out PiP
            </button>
          </div>
        </div>

        <div className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] shadow-[0_4px_16px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between gap-4">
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
                  ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                  : 'border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] text-[var(--kova-text)]'
              }`}
            >
              {backgroundRunning ? 'Background Mode: Active' : 'Enable Background Mode'}
            </button>
          </div>
        </div>
      </ScrollReveal>
    </div>
  );
}
