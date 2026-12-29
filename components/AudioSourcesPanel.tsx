'use client';

import React, { useEffect, useState } from 'react';
import {
  Archive,
  AudioWaveform,
  ChevronDown,
  ChevronUp,
  Cloud,
  Compass,
  Disc3,
  Globe,
  PlayCircle,
  Plus,
  Puzzle,
  Radio,
  RefreshCw,
  Server,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { AudioSourceId, AudioSourcesState } from '@/lib/types';
import {
  fetchSourceHealthSummary,
  type SourceHealthSummary,
} from '@/lib/client-music-fallback';
import { RevealItem, ScrollReveal } from './ScrollReveal';

interface AudioSourcesPanelProps {
  state: AudioSourcesState;
  onToggleSource: (id: AudioSourceId) => void;
  onMoveSource: (id: AudioSourceId, direction: 'up' | 'down') => void;
  onAddAddon: (name: string, url: string) => string | null;
  onToggleAddon: (id: string) => void;
  onRemoveAddon: (id: string) => void;
}

type HonestPillTone = 'active' | 'direct' | 'hls' | 'key' | 'degraded';

interface SourceStatusPill {
  label: string;
  tone: HonestPillTone;
  note?: string;
}

function getSourceStatusPill(
  id: AudioSourceId,
  health: SourceHealthSummary | null,
  isAndroid: boolean,
): SourceStatusPill {
  if (id === 'jiosaavn') {
    return {
      label: isAndroid ? 'DIRECT / BG' : 'ACTIVE',
      tone: isAndroid ? 'direct' : 'active',
      note: isAndroid ? 'Phone-IP direct DES · BG play' : 'Multi-mirror studio stream',
    };
  }
  if (id === 'saavn_mirror') {
    if (health && health.saavnMirrors === 0) {
      return { label: 'DEGRADED', tone: 'degraded', note: 'Worker mirrors down · client fallback active' };
    }
    return {
      label: 'DIRECT / BG',
      tone: 'direct',
      note:
        health && health.saavnMirrors > 0
          ? `${health.saavnMirrors} mirror${health.saavnMirrors === 1 ? '' : 's'} online · CORS ready`
          : 'Client + Worker CORS mirror',
    };
  }
  if (id === 'audius') {
    if (health && !health.audiusReady) {
      return { label: 'DEGRADED', tone: 'degraded', note: 'Gateway check failed' };
    }
    return {
      label: 'DIRECT / BG',
      tone: 'direct',
      note: 'Verified + open MP3 tiers',
    };
  }
  if (id === 'archive_org') {
    if (health && !health.archiveOrgReady) {
      return { label: 'DEGRADED', tone: 'degraded', note: 'Archive.org unreachable' };
    }
    return {
      label: 'DIRECT / BG',
      tone: 'direct',
      note: 'Open MP3 catalog · filtered',
    };
  }
  if (id === 'soundcloud') {
    if (health && !health.soundcloudReady) {
      return { label: 'DEGRADED', tone: 'degraded', note: 'Resolver unavailable' };
    }
    return {
      label: 'ANDROID / HLS',
      tone: 'hls',
      note: 'Non-DRM HLS only · skips previews',
    };
  }
  if (id === 'invidious') {
    if (health && health.invidiousMirrors > 0) {
      return {
        label: 'ACTIVE',
        tone: 'active',
        note: `${health.invidiousMirrors} mirror${health.invidiousMirrors === 1 ? '' : 's'} live`,
      };
    }
    return {
      label: 'DEGRADED',
      tone: 'degraded',
      note: 'Community mirrors rate-limited',
    };
  }
  if (id === 'piped') {
    if (health && health.pipedMirrors > 0) {
      return {
        label: 'ACTIVE',
        tone: 'active',
        note: `${health.pipedMirrors} mirror${health.pipedMirrors === 1 ? '' : 's'} live`,
      };
    }
    return {
      label: 'DEGRADED',
      tone: 'degraded',
      note: 'Community mirrors rate-limited',
    };
  }
  if (id === 'jamendo') {
    if (health?.jamendoConfigured) {
      return { label: 'ACTIVE', tone: 'active', note: 'Configured via JAMENDO_CLIENT_ID' };
    }
    return { label: 'KEY REQUIRED', tone: 'key', note: 'Requires JAMENDO_CLIENT_ID' };
  }
  return {
    label: 'ACTIVE',
    tone: 'active',
    note: 'Android yt-dlp BG / Web embed FG',
  };
}

function pillClassName(tone: HonestPillTone): string {
  if (tone === 'active') {
    return 'border-emerald-500/35 bg-emerald-500/12 text-emerald-400';
  }
  if (tone === 'direct') {
    return 'border-[#e86f3f]/45 bg-[#e86f3f]/14 text-[#f08b5f]';
  }
  if (tone === 'hls') {
    return 'border-[#d48b5f]/40 bg-[#1a1513] text-[#f2b38c]';
  }
  if (tone === 'key') {
    return 'border-amber-500/40 bg-[#1c1610] text-amber-400';
  }
  return 'border-rose-500/35 bg-[#1b1212] text-rose-400';
}

function SourceIcon({ id }: { id: AudioSourceId }) {
  if (id === 'jiosaavn') return <AudioWaveform className="w-5 h-5" />;
  if (id === 'saavn_mirror') return <Server className="w-5 h-5" />;
  if (id === 'audius') return <Radio className="w-5 h-5" />;
  if (id === 'archive_org') return <Archive className="w-5 h-5" />;
  if (id === 'soundcloud') return <Cloud className="w-5 h-5" />;
  if (id === 'invidious') return <Compass className="w-5 h-5" />;
  if (id === 'piped') return <Globe className="w-5 h-5" />;
  if (id === 'jamendo') return <Disc3 className="w-5 h-5" />;
  return <PlayCircle className="w-5 h-5" />;
}

export function AudioSourcesPanel({
  state,
  onToggleSource,
  onMoveSource,
  onAddAddon,
  onToggleAddon,
  onRemoveAddon,
}: AudioSourcesPanelProps) {
  const [addonFormOpen, setAddonFormOpen] = useState(false);
  const [addonName, setAddonName] = useState('');
  const [addonUrl, setAddonUrl] = useState('');
  const [addonError, setAddonError] = useState<string | null>(null);
  const [sourceHealth, setSourceHealth] = useState<SourceHealthSummary | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);

  useEffect(() => {
    let active = true;
    const hasAndroid = Boolean(
      (window as unknown as { KovaAndroidBackground?: unknown; KovaAndroidYtDlp?: unknown })
        .KovaAndroidBackground,
    );
    if (hasAndroid) setIsAndroid(true);
    void fetchSourceHealthSummary()
      .then((res) => {
        if (active) setSourceHealth(res);
      })
      .catch(() => {
        /* keep null fallback */
      });
    return () => {
      active = false;
    };
  }, []);

  const handleRefreshHealth = () => {
    if (checkingHealth) return;
    setCheckingHealth(true);
    void fetchSourceHealthSummary({ forceRefresh: true })
      .then((res) => {
        setSourceHealth(res);
      })
      .finally(() => {
        setCheckingHealth(false);
      });
  };

  const handleCreateAddon = (e: React.FormEvent) => {
    e.preventDefault();
    const err = onAddAddon(addonName, addonUrl);
    if (err) {
      setAddonError(err);
      return;
    }
    setAddonName('');
    setAddonUrl('');
    setAddonError(null);
    setAddonFormOpen(false);
  };

  return (
    <section data-testid="settings-sources-section" className="space-y-3">
      {/* Header matching clean BitChord Sources architecture with upgraded KOVA precision */}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="space-y-1">
          <h2 className="font-editorial text-3xl sm:text-[36px] font-normal tracking-[-0.025em] text-[var(--kova-text)] leading-none">
            Sources
          </h2>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--kova-muted)]">
            Sources, tried in this order · Live health status
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="sources-health-refresh-btn"
            onClick={handleRefreshHealth}
            disabled={checkingHealth}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[#e86f3f]/50 font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3 h-3 ${checkingHealth ? 'animate-spin' : ''}`} />
            <span>{checkingHealth ? 'Checking' : 'Check Health'}</span>
          </button>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface)] font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--kova-signal-text)]">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
            <span>Auto Full-Track Failover</span>
          </div>
        </div>
      </div>

      {/* Numbered Ordered Sources Stack */}
      <div className="rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] overflow-hidden divide-y divide-[var(--kova-line)] shadow-sm">
        {state.sources.map((src, index) => {
          const isActive = src.enabled;
          const pill = getSourceStatusPill(src.id, sourceHealth, isAndroid);
          return (
            <RevealItem
              key={src.id}
              index={index}
              y={8}
              scale={0.995}
              data-testid={`source-row-${src.id}`}
              className="px-4 sm:px-5 py-4 flex items-center justify-between gap-3 sm:gap-4 transition-colors hover:bg-[var(--kova-surface-alt)]/55"
            >
              {/* Priority Index + Reorder Arrows + Icon + Description */}
              <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="w-5 text-center font-mono text-xs font-semibold tabular-nums text-[var(--kova-muted)]">
                    {index + 1}
                  </span>
                  <div className="flex flex-col">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => onMoveSource(src.id, 'up')}
                      aria-label={`Move ${src.name} up in priority`}
                      className="w-5 h-4 flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-signal)] disabled:opacity-25 cursor-pointer disabled:cursor-default"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={index === state.sources.length - 1}
                      onClick={() => onMoveSource(src.id, 'down')}
                      aria-label={`Move ${src.name} down in priority`}
                      className="w-5 h-4 flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-signal)] disabled:opacity-25 cursor-pointer disabled:cursor-default"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div
                  className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 transition-colors ${
                    isActive
                      ? 'border-[var(--kova-signal)]/35 bg-[var(--kova-signal)]/12 text-[var(--kova-signal)]'
                      : 'border-[var(--kova-line)] bg-[var(--kova-surface-alt)] text-[var(--kova-muted)]'
                  }`}
                >
                  <SourceIcon id={src.id} />
                </div>

                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-sm sm:text-base font-semibold truncate ${
                        isActive ? 'text-[var(--kova-text)]' : 'text-[var(--kova-muted)]'
                      }`}
                    >
                      {src.name}
                    </span>
                    <span
                      data-testid={`source-health-pill-${src.id}`}
                      className={`px-2 py-0.5 rounded-md border font-mono text-[9px] font-semibold uppercase tracking-[0.1em] ${pillClassName(pill.tone)}`}
                    >
                      {pill.label}
                    </span>
                    <span className="px-2 py-0.5 rounded-md border border-[var(--kova-line)] bg-[var(--kova-bg)] font-mono text-[9px] uppercase tracking-[0.1em] text-[var(--kova-signal-text)]">
                      {src.badge}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--kova-muted)] leading-snug">
                    {src.subtitle}
                    {pill.note ? <span className="text-[var(--kova-text)]/65"> · {pill.note}</span> : null}
                  </p>
                </div>
              </div>

              {/* Right: Toggle Switch */}
              <div className="shrink-0">
                <button
                  type="button"
                  role="switch"
                  aria-checked={src.enabled}
                  aria-label={`Toggle ${src.name} source`}
                  data-testid={`source-toggle-${src.id}`}
                  onClick={() => onToggleSource(src.id)}
                  className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer p-0.5 ${
                    src.enabled
                      ? 'bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.35)]'
                      : 'bg-[var(--kova-line)]'
                  }`}
                >
                  <span
                    className={`block w-6 h-6 rounded-full bg-white shadow-md transition-transform ${
                      src.enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </RevealItem>
          );
        })}

        {/* User-Configured Custom Addons */}
        {state.addons.map((addon, aIdx) => (
          <div
            key={addon.id}
            data-testid={`source-addon-${addon.id}`}
            className="px-4 sm:px-5 py-4 flex items-center justify-between gap-3 sm:gap-4 bg-[var(--kova-surface-alt)]/30"
          >
            <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
              <span className="w-11 text-center font-mono text-xs text-[var(--kova-muted)] shrink-0">
                +{aIdx + 1}
              </span>
              <div className="w-10 h-10 rounded-2xl border border-[var(--kova-signal)]/30 bg-[var(--kova-signal)]/10 text-[var(--kova-signal)] flex items-center justify-center shrink-0">
                <Puzzle className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-[var(--kova-text)] truncate">{addon.name}</div>
                <div className="font-mono text-[11px] text-[var(--kova-muted)] truncate">{addon.url}</div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                role="switch"
                aria-checked={addon.enabled}
                aria-label={`Toggle addon ${addon.name}`}
                onClick={() => onToggleAddon(addon.id)}
                className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer p-0.5 ${
                  addon.enabled ? 'bg-emerald-500' : 'bg-[var(--kova-line)]'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    addon.enabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={() => onRemoveAddon(addon.id)}
                aria-label={`Remove addon ${addon.name}`}
                className="w-8 h-8 rounded-xl border border-[var(--kova-line)] text-[var(--kova-muted)] hover:text-red-500 hover:border-red-500/40 flex items-center justify-center transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}

        {/* + Add an addon Row */}
        <div className="px-4 sm:px-5 py-4">
          <button
            type="button"
            data-testid="add-source-addon-btn"
            onClick={() => {
              setAddonFormOpen((v) => !v);
              setAddonError(null);
            }}
            className="w-full flex items-center gap-3 sm:gap-4 text-left group cursor-pointer"
          >
            <span className="w-11 shrink-0" aria-hidden="true" />
            <div className="w-10 h-10 rounded-2xl border border-dashed border-[var(--kova-line)] group-hover:border-[var(--kova-signal)] flex items-center justify-center text-[var(--kova-text)] group-hover:text-[var(--kova-signal)] transition shrink-0">
              <Plus className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm sm:text-base font-semibold text-[var(--kova-text)] group-hover:text-[var(--kova-signal)] transition">
                Add an addon
              </div>
              <p className="text-xs text-[var(--kova-muted)]">
                Point KOVA at a custom HTTPS full-audio resolver server you host or were given a link to.
              </p>
            </div>
          </button>

          {addonFormOpen && (
            <form
              onSubmit={handleCreateAddon}
              data-testid="add-source-addon-form"
              className="mt-4 sm:pl-14 space-y-3"
            >
              <div className="grid sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={addonName}
                  onChange={(e) => setAddonName(e.target.value)}
                  placeholder="Addon Name (e.g. Monochrome Music)"
                  aria-label="Addon name"
                  className="h-10 px-3.5 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-bg)] text-xs text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] outline-none focus:border-[var(--kova-signal)]"
                />
                <input
                  type="url"
                  required
                  value={addonUrl}
                  onChange={(e) => setAddonUrl(e.target.value)}
                  placeholder="https://your-addon.example.com/resolve"
                  aria-label="Addon server HTTPS URL"
                  className="h-10 px-3.5 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-bg)] text-xs font-mono text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] outline-none focus:border-[var(--kova-signal)]"
                />
              </div>
              {addonError && <p className="text-xs text-red-500 font-medium">{addonError}</p>}
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="h-9 px-4 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] font-mono text-[11px] font-semibold uppercase tracking-[0.08em] hover:brightness-110 transition cursor-pointer"
                >
                  Save Addon
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddonFormOpen(false);
                    setAddonError(null);
                  }}
                  className="h-9 px-3.5 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] font-mono text-[11px] uppercase text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Footer Failover Guarantee Note */}
      <p className="text-xs text-[var(--kova-muted)] leading-relaxed px-1">
        If a source does not have the verified full-length track, returns only a short preview clip, or cannot be reached, KOVA automatically skips it and moves to the next enabled source in order.
      </p>
    </section>
  );
}
