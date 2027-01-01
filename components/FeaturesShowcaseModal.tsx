'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Cloud,
  Disc3,
  Globe,
  HardDriveDownload,
  Laptop,
  LogIn,
  Palette,
  Pause,
  Play,
  Radio,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  evaluateFeatureRegistry,
  FEATURE_CATEGORY_LABELS,
  type EvaluatedFeatureEntry,
  type FeatureCategory,
  type FeatureRuntimeStatus,
} from '@/lib/feature-registry';
import { isPublicFeature } from '@/lib/status-checks';
import { KovaLogo } from './KovaLogo';
import { FeatureUiShowcase } from './FeatureUiShowcase';

interface FeaturesShowcaseModalProps {
  open: boolean;
  onClose: () => void;
  onSignIn: () => void;
  totalTracks?: number;
  totalPlaylists?: number;
  offlineCount?: number;
  activeSourceLabel?: string | null;
  isPlaying?: boolean;
  firestoreReachable?: boolean | null;
  isSignedIn?: boolean;
}

const PUBLIC_CATEGORIES: FeatureCategory[] = [
  'playback',
  'sources',
  'offline',
  'android_native',
  'sync_auth',
  'ui_themes',
  'community',
];

const CATEGORY_ICONS: Record<FeatureCategory, React.ComponentType<{ className?: string }>> = {
  playback: Disc3,
  sources: Radio,
  offline: HardDriveDownload,
  android_native: Smartphone,
  sync_auth: Cloud,
  ui_themes: Palette,
  community: Users,
  developer: Sparkles,
};

const STATUS_META: Record<
  FeatureRuntimeStatus,
  { label: string; dot: string; bg: string; text: string }
> = {
  active: {
    label: 'Live',
    dot: '#34d399',
    bg: 'rgba(16, 185, 129, 0.14)',
    text: '#34d399',
  },
  degraded: {
    label: 'Degraded',
    dot: '#fbbf24',
    bg: 'rgba(245, 158, 11, 0.15)',
    text: '#fbbf24',
  },
  web_only: {
    label: 'Web / Desktop',
    dot: '#38bdf8',
    bg: 'rgba(14, 165, 233, 0.14)',
    text: '#38bdf8',
  },
  beta_only: {
    label: 'Beta',
    dot: '#c084fc',
    bg: 'rgba(168, 85, 247, 0.15)',
    text: '#c084fc',
  },
  inactive: {
    label: 'Idle',
    dot: '#94a3b8',
    bg: 'rgba(148, 163, 184, 0.14)',
    text: '#cbd5e1',
  },
  unavailable: {
    label: 'App Only',
    dot: '#f87171',
    bg: 'rgba(248, 113, 113, 0.14)',
    text: '#fca5a5',
  },
};

function InteractiveCategoryStage({
  category,
  features,
  totalTracks,
  totalPlaylists,
  offlineCount,
  isOnline,
  isPlaying,
  activeSourceLabel,
}: {
  category: FeatureCategory | 'all';
  features: EvaluatedFeatureEntry[];
  totalTracks: number;
  totalPlaylists: number;
  offlineCount: number;
  isOnline: boolean;
  isPlaying: boolean;
  activeSourceLabel?: string | null;
}) {
  const [selectedSrcIdx, setSelectedSrcIdx] = useState(0);
  const [selectedThemeIdx, setSelectedThemeIdx] = useState(0);
  const [demoRepeatIdx, setDemoRepeatIdx] = useState(1);
  const [widgetDemoPlaying, setWidgetDemoPlaying] = useState(true);
  const repeatStops = ['1×', '3×', '5×', '10×', '15×', '∞'];

  const sourceFeatures = useMemo(
    () => features.filter((f) => f.category === 'sources' && f.id.startsWith('source_')),
    [features],
  );

  const themes = [
    { name: 'Obsidian', bg: '#0c0c0f', surface: '#18181c', accent: '#e86f3f', text: '#f5f4f0' },
    { name: 'Cream Vinyl', bg: '#f4eee0', surface: '#fbf8f1', accent: '#ce3f1f', text: '#1f1c18' },
    { name: 'Neon Lime', bg: '#0c0d0f', surface: '#17191d', accent: '#defc5d', text: '#f5f7f0' },
    { name: 'Winter Frost', bg: '#edf5fb', surface: '#ffffff', accent: '#0284c7', text: '#0f172a' },
  ];

  const offlinePct = totalTracks > 0 ? Math.min(100, Math.round((offlineCount / totalTracks) * 100)) : 0;

  if (category === 'sources') {
    const activeEntry = sourceFeatures[selectedSrcIdx] || sourceFeatures[0];
    return (
      <div className="relative overflow-hidden rounded-[24px] border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[10.5px] font-mono uppercase tracking-[0.16em] text-[var(--kova-muted)] flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
            Live Failover Matrix · Tap any provider
          </div>
          {activeSourceLabel && (
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-[var(--kova-signal)]/15 text-[var(--kova-signal)] truncate max-w-[160px]">
              Now: {activeSourceLabel}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {sourceFeatures.map((src, i) => {
            const on = i === selectedSrcIdx;
            const st = STATUS_META[src.status];
            return (
              <button
                key={src.id}
                type="button"
                onClick={() => setSelectedSrcIdx(i)}
                className="px-3 py-1.5 rounded-full text-xs font-medium border inline-flex items-center gap-2 transition-all cursor-pointer active:scale-95"
                style={{
                  backgroundColor: on ? 'var(--kova-signal)' : 'var(--kova-surface)',
                  color: on ? 'var(--kova-on-signal)' : 'var(--kova-text)',
                  borderColor: on ? 'var(--kova-signal)' : 'var(--kova-glass-border)',
                }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: on ? 'var(--kova-on-signal)' : st.dot }}
                />
                {src.name.replace(/ (Provider|Decentralized Audio|Open Audio|Non-DRM HLS|Open Music|Mirrors)$/i, '')}
              </button>
            );
          })}
        </div>
        {activeEntry && (
          <div className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--kova-text)] truncate">{activeEntry.name}</div>
              <div className="text-[11px] text-[var(--kova-muted)] mt-0.5">{activeEntry.detail}</div>
            </div>
            <span
              className="px-2.5 py-1 rounded-full text-[10px] font-mono font-semibold shrink-0"
              style={{
                backgroundColor: STATUS_META[activeEntry.status].bg,
                color: STATUS_META[activeEntry.status].text,
              }}
            >
              {STATUS_META[activeEntry.status].label}
            </span>
          </div>
        )}
      </div>
    );
  }

  if (category === 'android_native') {
    return (
      <div className="rounded-[24px] border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[10.5px] font-mono uppercase tracking-[0.16em] text-[var(--kova-muted)]">
            Interactive Home Widget Studio
          </div>
          <button
            type="button"
            onClick={() => setWidgetDemoPlaying((v) => !v)}
            className="h-7 px-3 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] text-[11px] font-medium text-[var(--kova-text)] inline-flex items-center gap-1.5 cursor-pointer hover:border-[var(--kova-signal)]/50 transition"
          >
            {widgetDemoPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            {widgetDemoPlaying ? 'Pause preview' : 'Play preview'}
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Turntable Cream Widget */}
          <div className="rounded-[24px] bg-[#f5efe1] text-[#1f1c18] p-3.5 flex items-center gap-3 shadow-lg border border-[#1f1c18]/10">
            <div
              className={`w-14 h-14 rounded-full bg-[#181715] flex items-center justify-center shrink-0 shadow-md ${
                widgetDemoPlaying ? 'animate-[spin_8s_linear_infinite]' : ''
              }`}
            >
              <div className="w-6 h-6 rounded-full bg-[#ce3f1f] flex items-center justify-center">
                <span className="w-1.5 h-1.5 rounded-full bg-[#f5efe1]" />
              </div>
            </div>
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="text-xs font-bold truncate">Turntable · Cream</div>
              <div className="h-1.5 rounded-full bg-[#1f1c18]/15 overflow-hidden">
                <div className="h-full w-3/5 rounded-full bg-[#ce3f1f]" />
              </div>
              <div className="flex items-center gap-1.5 text-[9.5px] font-mono text-[#6e685c]">
                <span className="px-1.5 py-0.5 rounded-full bg-[#ce3f1f] text-white">One ∞</span>
                <span>Playlists</span>
                <span>Queue</span>
              </div>
            </div>
          </div>

          {/* Tiles Dark Curved Widget */}
          <div className="rounded-[24px] bg-[#0b0b0e] border border-[#2a2a32] p-3 space-y-2 shadow-lg">
            <div className="grid grid-cols-4 gap-1.5 h-11">
              <div className="rounded-lg bg-gradient-to-br from-[#3b2c66] to-[#e95d74]" />
              <div className="rounded-lg bg-[#defc5d] flex items-center justify-center text-[#121210] font-bold text-[10px]">
                {widgetDemoPlaying ? '❚❚' : '▶'}
              </div>
              <div className="rounded-lg bg-[#c5b6ff] flex items-end justify-center gap-0.5 pb-1.5 px-1">
                {[12, 22, 16].map((h, i) => (
                  <span
                    key={i}
                    className={`w-1 rounded-full bg-[#1c144a] ${widgetDemoPlaying ? 'animate-pulse' : ''}`}
                    style={{
                      height: `${widgetDemoPlaying ? h : 6}px`,
                      animationDelay: `${i * 150}ms`,
                    }}
                  />
                ))}
              </div>
              <div className="rounded-full bg-[#ff754b]" />
            </div>
            <div className="h-1.5 rounded-full bg-white/12 overflow-hidden">
              <div className="h-full w-2/3 rounded-full bg-[#defc5d]" />
            </div>
            <div className="flex items-center justify-between text-[9.5px] font-mono text-[#dad8e5] px-0.5">
              <span>Tiles · Dark</span>
              <span className="text-[#defc5d]">1s live sync</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (category === 'ui_themes') {
    const selected = themes[selectedThemeIdx] ?? themes[0];
    return (
      <div
        className="rounded-[24px] border p-4 sm:p-5 transition-colors duration-300 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        style={{
          backgroundColor: selected.bg,
          borderColor: selected.accent + '55',
          color: selected.text,
        }}
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-sm"
            style={{ backgroundColor: selected.surface, color: selected.accent }}
          >
            <Palette className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-mono uppercase tracking-[0.16em] opacity-65">
              Live Skin Switcher
            </div>
            <div className="text-base font-semibold truncate">{selected.name} Theme</div>
            <div className="text-xs opacity-75">Adapts player, widgets &amp; seasonal backdrop</div>
          </div>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {themes.map((t, i) => (
            <button
              key={t.name}
              type="button"
              onClick={() => setSelectedThemeIdx(i)}
              aria-label={`Preview ${t.name}`}
              className="w-10 h-10 rounded-full border-2 flex items-center justify-center transition-transform cursor-pointer active:scale-95 shadow-sm"
              style={{
                backgroundColor: t.bg,
                borderColor: i === selectedThemeIdx ? t.accent : 'rgba(128,128,128,0.35)',
                transform: i === selectedThemeIdx ? 'scale(1.12)' : 'scale(1)',
              }}
            >
              <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: t.accent }} />
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (category === 'offline') {
    return (
      <div className="rounded-[24px] border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold text-[var(--kova-text)] flex items-center gap-2">
            <HardDriveDownload className="w-4 h-4 text-[var(--kova-signal)]" />
            Offline Audio Vault (IndexedDB)
          </span>
          <span className="font-mono text-xs font-semibold text-[var(--kova-signal)] tabular-nums">
            {offlineCount} / {totalTracks} cached ({offlinePct}%)
          </span>
        </div>
        <div className="h-3 rounded-full bg-[var(--kova-surface-alt)] overflow-hidden p-0.5">
          <div
            className="h-full rounded-full transition-all duration-700"
            style={{
              width: `${Math.max(4, offlinePct)}%`,
              backgroundColor: 'var(--kova-signal)',
            }}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-mono">
          {['MIME Verified', 'Content-Length Guard', '256 KB+ Floor', 'Airplane-Mode Ready'].map((pill) => (
            <span
              key={pill}
              className="px-2.5 py-1 rounded-full bg-[var(--kova-surface)] border border-[var(--kova-line)] text-[var(--kova-muted)] inline-flex items-center gap-1"
            >
              <CheckCircle2 className="w-3 h-3 text-emerald-400" />
              {pill}
            </span>
          ))}
        </div>
      </div>
    );
  }

  if (category === 'sync_auth') {
    return (
      <div className="rounded-[24px] border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[10.5px] font-mono uppercase tracking-[0.16em] text-[var(--kova-muted)]">
            Cross-Device Cloud Sync
          </div>
          <div className="text-sm font-semibold text-[var(--kova-text)]">
            {totalPlaylists} playlists · {totalTracks} tracks synced instantaneously
          </div>
          <div className="text-xs text-[var(--kova-muted)]">
            Sign in once to mirror queues, likes, offline pins &amp; repeat state across every device.
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {[
            { icon: Smartphone, label: 'Android' },
            { icon: Globe, label: 'Web' },
            { icon: Laptop, label: 'Desktop' },
          ].map(({ icon: Icon, label }) => (
            <div key={label} className="flex flex-col items-center gap-1">
              <div
                className="w-10 h-10 rounded-2xl border flex items-center justify-center"
                style={{
                  borderColor: 'color-mix(in srgb, var(--kova-signal) 45%, transparent)',
                  backgroundColor: 'color-mix(in srgb, var(--kova-signal) 12%, transparent)',
                  color: 'var(--kova-signal)',
                }}
              >
                <Icon className="w-4 h-4" />
              </div>
              <span className="text-[10px] font-mono text-[var(--kova-muted)]">{label}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Default / All / Playback / Community hero stage with live interactive mini repeat slider + kinetic logo
  const frac = demoRepeatIdx / (repeatStops.length - 1);
  return (
    <div className="relative overflow-hidden rounded-[24px] border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-10 -top-12 w-48 h-48 rounded-full opacity-20 blur-3xl"
        style={{ backgroundColor: 'var(--kova-signal)' }}
      />
      <div className="relative flex items-center gap-3.5 min-w-0">
        <div className="w-14 h-14 rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] flex items-center justify-center shrink-0">
          <KovaLogo size={24} animated className="text-[var(--kova-text)]" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[10.5px] font-mono uppercase tracking-[0.14em] text-[var(--kova-signal)]">
            <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-emerald-400' : 'bg-amber-400'}`} />
            {isPlaying ? 'Live Playback Active' : isOnline ? 'Studio Ready' : 'Offline Mode'}
          </div>
          <div className="text-sm sm:text-base font-semibold text-[var(--kova-text)] truncate mt-0.5">
            {totalTracks} tracks · {totalPlaylists} playlists · {offlineCount} offline
          </div>
          <div className="text-[11.5px] text-[var(--kova-muted)] truncate">
            Try tapping the repeat capsule stops →
          </div>
        </div>
      </div>

      {/* Mini interactive repeat stop preview */}
      <div className="relative flex flex-col gap-1.5 shrink-0 sm:w-[205px]">
        <div className="h-9 rounded-full bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] p-1 relative flex items-center">
          <div
            className="absolute top-1 bottom-1 left-1 rounded-full transition-all duration-300"
            style={{
              width: `calc(28px + (100% - 36px) * ${frac})`,
              backgroundColor: 'var(--kova-signal)',
            }}
          />
          <div className="relative z-10 w-full grid grid-cols-6">
            {repeatStops.map((stop, i) => (
              <button
                key={stop}
                type="button"
                onClick={() => setDemoRepeatIdx(i)}
                className="h-7 rounded-full text-[9.5px] font-mono font-bold cursor-pointer transition-colors"
                style={{
                  color: i <= demoRepeatIdx ? 'var(--kova-on-signal)' : 'var(--kova-muted)',
                }}
              >
                {stop}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between text-[9.5px] font-mono text-[var(--kova-muted)] px-1">
          <span>Interactive repeat preview</span>
          <span className="text-[var(--kova-signal)]">{repeatStops[demoRepeatIdx]}</span>
        </div>
      </div>
    </div>
  );
}

export function FeaturesShowcaseModal({
  open,
  onClose,
  onSignIn,
  totalTracks = 0,
  totalPlaylists = 0,
  offlineCount = 0,
  activeSourceLabel = null,
  isPlaying = false,
  firestoreReachable = null,
  isSignedIn = false,
}: FeaturesShowcaseModalProps) {
  const [selectedCategory, setSelectedCategory] = useState<FeatureCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [stageTab, setStageTab] = useState<'ui' | 'category'>('ui');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const evaluation = useMemo(
    () =>
      evaluateFeatureRegistry({
        offlineCount,
        totalTracks,
        firestoreReachable,
      }),
    [offlineCount, totalTracks, firestoreReachable],
  );

  const isOnline =
    typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
      ? navigator.onLine
      : true;

  const publicFeatures = useMemo(
    () => evaluation.entries.filter((f) => isPublicFeature(f)),
    [evaluation.entries],
  );

  const activePublicCount = useMemo(
    () => publicFeatures.filter((f) => f.status === 'active').length,
    [publicFeatures],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return publicFeatures.filter((f) => {
      if (selectedCategory !== 'all' && f.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q) ||
        f.detail.toLowerCase().includes(q) ||
        FEATURE_CATEGORY_LABELS[f.category].toLowerCase().includes(q)
      );
    });
  }, [publicFeatures, query, selectedCategory]);

  if (!open) return null;

  const runtimeLabel =
    evaluation.runtimeKind === 'mobile_app'
      ? 'Android App'
      : evaluation.runtimeKind === 'desktop_app'
        ? 'Desktop App'
        : 'Web Studio';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Explore KOVA features"
      data-testid="features-showcase-modal"
      className="fixed inset-0 z-[130] flex items-center justify-center p-2.5 sm:p-6 bg-black/72 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-4xl max-h-[90dvh] rounded-[30px] border border-[var(--kova-glass-border)] shadow-[0_32px_96px_rgba(0,0,0,0.72)] flex flex-col overflow-hidden text-[var(--kova-text)]"
        style={{ backgroundColor: 'var(--kova-surface, #141416)' }}
      >
        {/* Designer Header with Live System Pulse Strip */}
        <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-[var(--kova-line)] shrink-0 space-y-3.5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[10.5px] font-mono uppercase tracking-[0.16em] text-[var(--kova-signal)]">
                <Sparkles className="w-3.5 h-3.5" />
                Live Feature Studio · Real-Time Status
              </div>
              <h2 className="font-editorial text-2xl sm:text-[32px] leading-[1.08] tracking-[-0.02em] text-[var(--kova-text)]">
                Everything inside KOVA
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close features tour"
              className="w-9 h-9 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] hover:brightness-110 flex items-center justify-center text-[var(--kova-text)] cursor-pointer shrink-0 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Live Runtime Status Pills */}
          <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-mono">
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/12 border border-emerald-400/25 text-emerald-400 inline-flex items-center gap-1.5">
              <Activity className="w-3 h-3" />
              {activePublicCount}/{publicFeatures.length} Live
            </span>
            <span className="px-2.5 py-1 rounded-full bg-[var(--kova-bg)] border border-[var(--kova-line)] text-[var(--kova-text)] inline-flex items-center gap-1.5">
              {isOnline ? <Wifi className="w-3 h-3 text-emerald-400" /> : <WifiOff className="w-3 h-3 text-amber-400" />}
              {isOnline ? 'Online' : 'Offline'}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-[var(--kova-bg)] border border-[var(--kova-line)] text-[var(--kova-muted)] inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3 h-3 text-[var(--kova-signal)]" />
              {runtimeLabel}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-[var(--kova-bg)] border border-[var(--kova-line)] text-[var(--kova-muted)]">
              {evaluation.buildChannel === 'beta_dev' ? 'Beta Channel' : 'Stable Channel'}
            </span>
            <Link
              href="/status"
              onClick={onClose}
              className="px-2.5 py-1 rounded-full bg-[var(--kova-surface-alt)] border border-[var(--kova-glass-border)] hover:border-[var(--kova-signal)]/60 text-[var(--kova-text)] inline-flex items-center gap-1 transition"
            >
              <span>Full Status Page</span>
              <ArrowUpRight className="w-3 h-3 text-[var(--kova-signal)]" />
            </Link>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-4">
          {/* Interactive Showcase Switcher */}
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 p-0.5 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-bg)]">
              <button
                type="button"
                data-testid="features-stage-tab-ui"
                onClick={() => setStageTab('ui')}
                className={`h-7 px-3.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                  stageTab === 'ui'
                    ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                    : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                }`}
              >
                UI Examples (Header Box)
              </button>
              <button
                type="button"
                data-testid="features-stage-tab-category"
                onClick={() => setStageTab('category')}
                className={`h-7 px-3.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                  stageTab === 'category'
                    ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                    : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                }`}
              >
                Live System Preview
              </button>
            </div>
            <span className="hidden sm:inline text-[11px] font-mono text-[var(--kova-muted)]">
              Interactive · Click any control
            </span>
          </div>

          {stageTab === 'ui' ? (
            <FeatureUiShowcase />
          ) : (
            <InteractiveCategoryStage
              category={selectedCategory}
              features={publicFeatures}
              totalTracks={totalTracks}
              totalPlaylists={totalPlaylists}
              offlineCount={offlineCount}
              isOnline={isOnline}
              isPlaying={isPlaying}
              activeSourceLabel={activeSourceLabel}
            />
          )}

          {/* Search & Category Pills */}
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--kova-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search capabilities (widgets, offline, soundcloud, lyrics...)"
                className="w-full h-10 pl-10 pr-4 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] outline-none focus:border-[var(--kova-signal)]/75"
              />
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className="px-3.5 h-8 rounded-full text-xs font-semibold whitespace-nowrap border transition cursor-pointer shrink-0"
                style={{
                  backgroundColor: selectedCategory === 'all' ? 'var(--kova-signal)' : 'var(--kova-bg)',
                  color: selectedCategory === 'all' ? 'var(--kova-on-signal)' : 'var(--kova-muted)',
                  borderColor: selectedCategory === 'all' ? 'var(--kova-signal)' : 'var(--kova-glass-border)',
                }}
              >
                All ({publicFeatures.length})
              </button>
              {PUBLIC_CATEGORIES.map((cat) => {
                const active = selectedCategory === cat;
                const Icon = CATEGORY_ICONS[cat];
                const catCount = publicFeatures.filter((f) => f.category === cat).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat);
                      if (cat === 'sources' || cat === 'android_native' || cat === 'offline' || cat === 'sync_auth' || cat === 'ui_themes') {
                        setStageTab('category');
                      }
                    }}
                    className="px-3 h-8 rounded-full text-xs font-medium whitespace-nowrap border inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
                    style={{
                      backgroundColor: active ? 'var(--kova-signal)' : 'var(--kova-bg)',
                      color: active ? 'var(--kova-on-signal)' : 'var(--kova-muted)',
                      borderColor: active ? 'var(--kova-signal)' : 'var(--kova-glass-border)',
                    }}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {FEATURE_CATEGORY_LABELS[cat]}
                    <span className="opacity-65 text-[10px] font-mono">{catCount}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bento Feature Grid with Live Evaluated Status */}
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] p-8 text-center text-sm text-[var(--kova-muted)]">
              No features match &ldquo;{query}&rdquo;. Try clearing your search filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-2">
              {filtered.map((feat) => {
                const Icon = CATEGORY_ICONS[feat.category];
                const st = STATUS_META[feat.status];
                const isExpanded = expandedId === feat.id;
                return (
                  <button
                    key={feat.id}
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : feat.id)}
                    className="text-left rounded-[22px] border p-4 space-y-2.5 transition-all cursor-pointer active:scale-[0.99] bg-[var(--kova-bg)] hover:border-[var(--kova-signal)]/50"
                    style={{
                      borderColor: isExpanded
                        ? 'var(--kova-signal)'
                        : 'var(--kova-glass-border)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: 'color-mix(in srgb, var(--kova-signal) 14%, transparent)',
                            color: 'var(--kova-signal)',
                          }}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-[13.5px] font-semibold text-[var(--kova-text)] truncate">
                            {feat.name}
                          </h3>
                          <div className="text-[10px] font-mono text-[var(--kova-muted)] uppercase tracking-[0.08em]">
                            {FEATURE_CATEGORY_LABELS[feat.category]}
                          </div>
                        </div>
                      </div>
                      <span
                        className="px-2 py-0.5 rounded-full text-[9.5px] font-mono font-semibold inline-flex items-center gap-1.5 shrink-0"
                        style={{ backgroundColor: st.bg, color: st.text }}
                      >
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: st.dot }} />
                        {st.label}
                      </span>
                    </div>

                    <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
                      {feat.description}
                    </p>

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <div className="flex flex-wrap items-center gap-1">
                        {feat.platforms.map((p) => (
                          <span
                            key={p}
                            className="px-2 py-0.5 rounded-full text-[9.5px] font-mono uppercase bg-[var(--kova-surface-alt)] text-[var(--kova-muted)]"
                          >
                            {p}
                          </span>
                        ))}
                      </div>
                      <span className="text-[10px] font-mono text-[var(--kova-muted)] truncate max-w-[160px]">
                        {feat.detail}
                      </span>
                    </div>

                    {isExpanded && feat.bridgeOrApi && (
                      <div className="pt-2 border-t border-[var(--kova-line)] flex items-center justify-between gap-2 text-[10.5px] font-mono">
                        <span className="text-[var(--kova-muted)]">Integration</span>
                        <span className="text-[var(--kova-signal)] truncate">{feat.bridgeOrApi}</span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-[var(--kova-line)] bg-[var(--kova-bg)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
          <p className="text-xs text-[var(--kova-muted)]">
            {isSignedIn
              ? 'All cloud sync, playlists, and library features are active on your account.'
              : 'Sign in once to activate cloud playlists, offline vault & live multi-device sync.'}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/status"
              onClick={onClose}
              className="h-10 px-4 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)]/50 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap"
            >
              <Activity className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
              System Status
            </Link>
            {isSignedIn ? (
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-5 rounded-full text-xs font-semibold inline-flex items-center justify-center transition cursor-pointer active:scale-95 whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--kova-signal)',
                  color: 'var(--kova-on-signal)',
                }}
              >
                Done Exploring
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSignIn();
                }}
                className="h-10 px-5 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer active:scale-95 whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--kova-signal)',
                  color: 'var(--kova-on-signal)',
                }}
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign in to unlock
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
export default FeaturesShowcaseModal;
