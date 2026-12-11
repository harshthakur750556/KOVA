'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Smartphone,
  Monitor,
  Terminal,
  Globe,
  Download,
  RefreshCw,
  PictureInPicture2,
  Radio,
  CheckCircle2,
  Clock,
  ExternalLink,
  Copy,
  Check,
} from 'lucide-react';
import type { GitHubReleaseInfo, GitHubReleaseTarget, ReleaseTargetId } from '@/lib/types';
import {
  RELEASE_TARGET_SPECS,
  buildDirectDownloadEndpoint,
  buildGitHubReleasesPageUrl,
  buildGitHubWorkflowUrl,
} from '@/lib/release-links';
import { formatBytes } from '@/lib/audio-utils';
import { RevealItem, ScrollReveal } from './ScrollReveal';

interface DeviceShowcasePanelProps {
  backgroundRunning: boolean;
  onLaunchWidget: () => void;
  onPopOutDocumentPip: () => void;
  onToggleBackgroundRunning: () => void;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
  initialRelease?: GitHubReleaseInfo | null;
}

const DEFAULT_REPO = 'harshthakur750556/KOVA';

const TARGET_ICONS: Record<ReleaseTargetId, React.ComponentType<{ className?: string }>> = {
  windows_exe: Monitor,
  linux_deb: Terminal,
  android_apk: Smartphone,
};

function buildFallbackTargets(): GitHubReleaseTarget[] {
  const releasesUrl = buildGitHubReleasesPageUrl(DEFAULT_REPO);
  const workflowUrl = buildGitHubWorkflowUrl(DEFAULT_REPO);
  return RELEASE_TARGET_SPECS.map((spec) => ({
    id: spec.id,
    platform: spec.platform,
    format: spec.format,
    fileName: spec.defaultFileName,
    downloadUrl: buildDirectDownloadEndpoint(spec.id),
    sizeBytes: null,
    downloadCount: 0,
    available: false,
    source: 'pending_release',
    releasesUrl,
    workflowUrl,
    notes: spec.notes,
  }));
}

export function DeviceShowcasePanel({
  backgroundRunning,
  onLaunchWidget,
  onPopOutDocumentPip,
  onToggleBackgroundRunning,
  canInstallPwa,
  onInstallPwa,
  initialRelease = null,
}: DeviceShowcasePanelProps) {
  const [release, setRelease] = useState<GitHubReleaseInfo | null>(initialRelease);
  const [loading, setLoading] = useState(!initialRelease);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [showPwaGuide, setShowPwaGuide] = useState(false);

  const loadRelease = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/github-release?ts=${Date.now()}`, {
        cache: 'no-store',
      });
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
    fetch(`/api/github-release?ts=${Date.now()}`, { cache: 'no-store' })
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

  const targets = useMemo(
    () => (release?.targets?.length ? release.targets : buildFallbackTargets()),
    [release],
  );

  const publishedDate = release?.publishedAt
    ? new Date(release.publishedAt).toLocaleDateString([], {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : null;

  const repoReleasesUrl = release?.actionsUrl || buildGitHubReleasesPageUrl(DEFAULT_REPO);
  const workflowUrl = buildGitHubWorkflowUrl(DEFAULT_REPO);

  const handleCopyApt = async (fileName: string) => {
    try {
      await navigator.clipboard.writeText(`sudo apt install ./${fileName}`);
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <div className="space-y-7 max-w-6xl" data-testid="apps-releases-view">
      {/* Clean Header */}
      <ScrollReveal
        as="header"
        immediate
        y={10}
        className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--kova-glass-border)] pb-5"
      >
        <div className="space-y-1.5">
          <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--kova-signal-text)]">
            Installers &amp; Releases · {release?.tagName || 'latest'}
            {publishedDate ? ` · ${publishedDate}` : ''}
          </div>
          <h1 className="font-shoulders text-4xl sm:text-5xl uppercase tracking-tight text-[var(--kova-text)] leading-none">
            Download KOVA
          </h1>
          <p className="text-xs sm:text-sm text-[var(--kova-muted)] max-w-2xl">
            Install the standalone app on Windows (.exe), Linux Debian (.deb), and Android (.apk), or launch instant zero-install Web App mode.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href={repoReleasesUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="h-10 px-4 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] hover:border-[var(--kova-signal)]/50 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
            GitHub Releases
          </a>
          <button
            type="button"
            onClick={() => void loadRelease()}
            disabled={loading}
            className="h-10 px-4 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] hover:border-[var(--kova-signal)]/50 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[var(--kova-signal)] ${loading ? 'animate-spin' : ''}`} />
            Refresh Releases
          </button>
        </div>
      </ScrollReveal>

      {/* 4 Dedicated Platform Cards: Windows EXE, Linux Debian DEB, Android APK, and Instant Web App */}
      <ScrollReveal
        as="section"
        immediate
        y={14}
        className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-4"
        data-testid="release-targets-grid"
      >
        {targets.map((target, idx) => {
          const Icon = TARGET_ICONS[target.id] || Monitor;
          const isLinuxDeb = target.id === 'linux_deb';
          const fallbackReleasesUrl = target.releasesUrl || repoReleasesUrl;
          const fallbackWorkflowUrl = target.workflowUrl || workflowUrl;

          return (
            <RevealItem
              key={target.id}
              index={idx}
              immediate
              data-testid={`release-card-${target.id}`}
              className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] hover:border-[var(--kova-glass-border-hover)] backdrop-blur-xl shadow-[0_6px_24px_rgba(15,23,42,0.05)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.24)] p-5 flex flex-col justify-between gap-5 transition"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-[var(--kova-glass-strong)] border border-[var(--kova-glass-border)] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5 text-[var(--kova-signal)]" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-[var(--kova-text)] leading-tight truncate">
                        {target.platform}
                      </h2>
                      <div className="text-xs font-medium text-[var(--kova-signal-text)] mt-0.5">
                        .{target.format.toLowerCase()} · {release?.tagName || 'latest'}
                      </div>
                    </div>
                  </div>
                  {target.available ? (
                    <CheckCircle2
                      className="w-4 h-4 text-emerald-500 shrink-0"
                      aria-label="Direct download ready"
                    />
                  ) : (
                    <Clock
                      className="w-4 h-4 text-amber-500 shrink-0"
                      aria-label="Release binary pending"
                    />
                  )}
                </div>

                <p className="text-xs text-[var(--kova-muted)] leading-relaxed">{target.notes}</p>

                {isLinuxDeb && (
                  <div className="rounded-xl bg-[var(--kova-glass-strong)] border border-[var(--kova-glass-border)] px-3 py-2 flex items-center justify-between gap-2">
                    <code className="font-mono text-[10px] text-[var(--kova-text)] overflow-x-auto no-scrollbar whitespace-nowrap">
                      sudo apt install ./{target.fileName}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopyApt(target.fileName)}
                      aria-label="Copy apt install command"
                      className="text-[var(--kova-muted)] hover:text-[var(--kova-signal)] shrink-0 cursor-pointer"
                    >
                      {copiedCmd ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                )}

                <div className="text-[11px] font-mono text-[var(--kova-muted)] tabular-nums truncate pt-2 border-t border-[var(--kova-glass-border)]">
                  {target.fileName}
                  {target.sizeBytes
                    ? ` · ${formatBytes(target.sizeBytes)}`
                    : target.available
                      ? ' · Direct installer'
                      : ' · GitHub Release'}
                </div>
              </div>

              {target.available ? (
                <a
                  href={buildDirectDownloadEndpoint(
                    target.id,
                    release?.publishedAt || release?.tagName || target.fileName,
                  )}
                  download={target.fileName}
                  data-testid={`download-btn-${target.id}`}
                  className="w-full h-10 px-4 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition whitespace-nowrap shadow-xs"
                >
                  <Download className="w-4 h-4" />
                  Download .{target.format.toLowerCase()}
                </a>
              ) : (
                <div className="space-y-2">
                  <a
                    href={fallbackReleasesUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid={`download-btn-${target.id}`}
                    className="w-full h-10 px-4 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition whitespace-nowrap shadow-xs"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Get .{target.format.toLowerCase()} Release
                  </a>
                  <a
                    href={fallbackWorkflowUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full h-8 px-3 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] hover:border-[var(--kova-signal)]/60 text-[11px] font-medium text-[var(--kova-muted)] hover:text-[var(--kova-text)] inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                  >
                    Build in Actions
                  </a>
                </div>
              )}
            </RevealItem>
          );
        })}

        {/* Card 4: Instant Web App (PWA — Always Functional Across Windows, macOS, Linux, Android & iOS) */}
        <RevealItem
          index={3}
          immediate
          data-testid="release-card-web_pwa"
          className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] hover:border-[var(--kova-glass-border-hover)] backdrop-blur-xl shadow-[0_6px_24px_rgba(15,23,42,0.05)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.24)] p-5 flex flex-col justify-between gap-5 transition"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-[var(--kova-signal)]/14 border border-[var(--kova-signal)]/30 flex items-center justify-center shrink-0">
                  <Globe className="w-5 h-5 text-[var(--kova-signal)]" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-[var(--kova-text)] leading-tight truncate">
                    Web App (PWA)
                  </h2>
                  <div className="text-xs font-medium text-[var(--kova-signal-text)] mt-0.5">
                    Instant · Offline Cache
                  </div>
                </div>
              </div>
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" aria-label="Ready to install" />
            </div>

            <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
              Install KOVA directly from your browser on Windows, Linux, macOS, Android, or iOS with zero installer download.
            </p>

            {showPwaGuide && !canInstallPwa && (
              <div className="rounded-xl bg-[var(--kova-glass-strong)] border border-[var(--kova-glass-border)] p-3 text-[11px] text-[var(--kova-muted)] leading-relaxed space-y-1">
                <div className="font-semibold text-[var(--kova-text)]">Browser Install Steps</div>
                <div>• Chrome / Edge: click the install icon in the address bar or menu → Install KOVA.</div>
                <div>• Android / iOS: open browser Share or Menu → Add to Home Screen.</div>
              </div>
            )}

            <div className="text-[11px] font-mono text-[var(--kova-muted)] tabular-nums truncate pt-2 border-t border-[var(--kova-glass-border)]">
              manifest.webmanifest · Service Worker ready
            </div>
          </div>

          <button
            type="button"
            data-testid="download-btn-web_pwa"
            onClick={() => {
              if (canInstallPwa) {
                onInstallPwa();
              } else {
                setShowPwaGuide((v) => !v);
              }
            }}
            className="w-full h-10 px-4 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition whitespace-nowrap shadow-xs cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {canInstallPwa ? 'Install Web App' : showPwaGuide ? 'Hide Install Steps' : 'Install Web App'}
          </button>
        </RevealItem>
      </ScrollReveal>

      {/* Utility Strip */}
      <ScrollReveal as="section" y={18} delay={0.05} className="grid md:grid-cols-2 gap-4">
        <RevealItem index={0} className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] backdrop-blur-xl shadow-[0_6px_24px_rgba(15,23,42,0.05)] p-5 flex flex-col justify-between gap-4">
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
              className="h-9 px-4 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] hover:border-[var(--kova-signal)] text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              Pop-Out PiP
            </button>
          </div>
        </RevealItem>

        <RevealItem index={1} className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] backdrop-blur-xl shadow-[0_6px_24px_rgba(15,23,42,0.05)] p-5 flex flex-col justify-between gap-4">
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
                  : 'border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] text-[var(--kova-text)]'
              }`}
            >
              {backgroundRunning ? 'Background Mode: Active' : 'Enable Background Mode'}
            </button>
          </div>
        </RevealItem>
      </ScrollReveal>
    </div>
  );
}
