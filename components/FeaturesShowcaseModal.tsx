'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Cloud,
  Disc3,
  Globe,
  HardDriveDownload,
  Laptop,
  LogIn,
  Music2,
  Palette,
  Radio,
  Search,
  Smartphone,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  FEATURE_CATEGORY_LABELS,
  FEATURE_REGISTRY,
  type FeatureCategory,
} from '@/lib/feature-registry';

interface FeaturesShowcaseModalProps {
  open: boolean;
  onClose: () => void;
  onSignIn: () => void;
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

function CategoryVisualPreview({ category }: { category: FeatureCategory | 'all' }) {
  const [activeSource, setActiveSource] = useState(0);
  const [activeTheme, setActiveTheme] = useState(0);
  const sources = ['JioSaavn HD', 'Audius', 'SoundCloud HLS', 'yt-dlp', 'Invidious', 'Jamendo'];
  const themes = [
    { name: 'Obsidian', bg: '#0e0e11', accent: '#e86f3f' },
    { name: 'Cream Vinyl', bg: '#f5efe1', accent: '#ce3f1f' },
    { name: 'Neon Lime', bg: '#0d0d10', accent: '#defc5d' },
    { name: 'Winter Frost', bg: '#edf5fb', accent: '#0284c7' },
  ];

  if (category === 'sources') {
    return (
      <div className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] p-4 space-y-2.5">
        <div className="text-[10.5px] font-mono uppercase tracking-[0.14em] text-[var(--kova-muted)]">
          Interactive Source Failover Priority — Tap any provider
        </div>
        <div className="flex flex-wrap gap-2">
          {sources.map((src, i) => {
            const on = i === activeSource;
            return (
              <button
                key={src}
                type="button"
                onClick={() => setActiveSource(i)}
                className="px-3 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer active:scale-95"
                style={{
                  backgroundColor: on ? 'var(--kova-signal)' : 'var(--kova-surface)',
                  color: on ? 'var(--kova-on-signal)' : 'var(--kova-text)',
                  borderColor: on ? 'var(--kova-signal)' : 'var(--kova-glass-border)',
                }}
              >
                {i + 1}. {src}
              </button>
            );
          })}
        </div>
        <div className="text-xs text-[var(--kova-muted)]">
          Active route: <span className="text-[var(--kova-text)] font-semibold">{sources[activeSource]}</span> with automatic full-track verification and zero 30s previews.
        </div>
      </div>
    );
  }

  if (category === 'android_native') {
    return (
      <div className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Miniature Turntable Cream Widget Preview */}
        <div className="rounded-[22px] bg-[#f5efe1] text-[#1f1c18] p-3.5 flex items-center gap-3 shadow-md border border-[#1f1c18]/10">
          <div className="w-14 h-14 rounded-full bg-[#181715] flex items-center justify-center shrink-0 animate-[spin_9s_linear_infinite]">
            <div className="w-6 h-6 rounded-full bg-[#ce3f1f]" />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="text-xs font-bold truncate">KOVA Turntable</div>
            <div className="h-1.5 rounded-full bg-[#1f1c18]/15 overflow-hidden">
              <div className="h-full w-3/5 rounded-full bg-[#ce3f1f]" />
            </div>
            <div className="flex items-center gap-1.5 text-[9.5px] font-mono text-[#6e685c]">
              <span className="px-1.5 py-0.5 rounded-full bg-[#ce3f1f] text-white">One ∞</span>
              <span>Playlists</span>
            </div>
          </div>
        </div>

        {/* Miniature Tiles Dark Widget Preview */}
        <div className="rounded-[22px] bg-[#0d0d10] border border-[#2a2a30] p-2.5 space-y-2 shadow-md">
          <div className="grid grid-cols-4 gap-1.5 h-10">
            <div className="rounded-lg bg-gradient-to-br from-[#3b2c66] to-[#e95d74]" />
            <div className="rounded-lg bg-[#defc5d]" />
            <div className="rounded-lg bg-[#c5b6ff] flex items-end justify-center gap-0.5 pb-1.5 px-1">
              <span className="w-1 h-3 rounded-full bg-[#1c144a] animate-pulse" />
              <span className="w-1 h-5 rounded-full bg-[#1c144a] animate-pulse [animation-delay:150ms]" />
              <span className="w-1 h-2.5 rounded-full bg-[#1c144a] animate-pulse [animation-delay:300ms]" />
            </div>
            <div className="rounded-full bg-[#ff754b]" />
          </div>
          <div className="h-1 rounded-full bg-white/15 overflow-hidden">
            <div className="h-full w-2/3 rounded-full bg-[#defc5d]" />
          </div>
          <div className="flex items-center justify-between text-[9px] font-mono text-[#dad8e5] px-1">
            <span>KOVA Tiles</span>
            <span className="text-[#defc5d]">Playlists · Queue</span>
          </div>
        </div>
      </div>
    );
  }

  if (category === 'ui_themes') {
    const selected = themes[activeTheme] ?? themes[0];
    return (
      <div className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="text-[10.5px] font-mono uppercase tracking-[0.14em] text-[var(--kova-muted)]">
            Live Skin & Theme Preview
          </div>
          <div className="text-sm font-semibold text-[var(--kova-text)]">
            {selected.name} · Seasonal 3D Backdrop
          </div>
        </div>
        <div className="flex items-center gap-2">
          {themes.map((t, i) => (
            <button
              key={t.name}
              type="button"
              onClick={() => setActiveTheme(i)}
              aria-label={`Preview ${t.name}`}
              className="w-9 h-9 rounded-full border-2 flex items-center justify-center transition-transform cursor-pointer active:scale-95"
              style={{
                backgroundColor: t.bg,
                borderColor: i === activeTheme ? t.accent : 'rgba(255,255,255,0.2)',
                transform: i === activeTheme ? 'scale(1.1)' : 'scale(1)',
              }}
            >
              <span className="w-3 h-3 rounded-full" style={{ backgroundColor: t.accent }} />
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (category === 'offline') {
    return (
      <div className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[var(--kova-text)] flex items-center gap-2">
            <HardDriveDownload className="w-4 h-4 text-[var(--kova-signal)]" />
            Offline Audio Vault (IndexedDB)
          </span>
          <span className="font-mono text-[11px] text-[var(--kova-signal)]">Verified Full Audio</span>
        </div>
        <div className="h-2.5 rounded-full bg-[var(--kova-surface-alt)] overflow-hidden">
          <div
            className="h-full w-4/5 rounded-full transition-all duration-700"
            style={{ backgroundColor: 'var(--kova-signal)' }}
          />
        </div>
        <div className="text-[11.5px] text-[var(--kova-muted)]">
          Batch-cache playlists with completeness guards (MIME + Content-Length + 256 KB floor) for airplane-mode playback.
        </div>
      </div>
    );
  }

  if (category === 'sync_auth') {
    return (
      <div className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] p-4 flex items-center justify-around gap-3 text-center">
        {[
          { icon: Smartphone, label: 'Android APK' },
          { icon: Globe, label: 'Web / PWA' },
          { icon: Laptop, label: 'Win & Linux' },
        ].map(({ icon: Icon, label }) => (
          <div key={label} className="flex flex-col items-center gap-1.5">
            <div
              className="w-11 h-11 rounded-2xl border flex items-center justify-center"
              style={{
                borderColor: 'color-mix(in srgb, var(--kova-signal) 45%, transparent)',
                backgroundColor: 'color-mix(in srgb, var(--kova-signal) 12%, transparent)',
                color: 'var(--kova-signal)',
              }}
            >
              <Icon className="w-5 h-5" />
            </div>
            <span className="text-[11px] font-medium text-[var(--kova-text)]">{label}</span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] p-4 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <div
          className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--kova-signal) 16%, transparent)',
            color: 'var(--kova-signal)',
          }}
        >
          <Music2 className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-[var(--kova-text)] truncate">
            Studio Audio + Synced Lyrics + Repeat Slider
          </div>
          <div className="text-[11.5px] text-[var(--kova-muted)] truncate">
            Explore every playback, widget, source, offline &amp; cloud capability below.
          </div>
        </div>
      </div>
      <div className="hidden sm:flex items-end gap-1 h-7 shrink-0" aria-hidden="true">
        {[14, 24, 18, 28, 12, 22].map((h, i) => (
          <span
            key={i}
            className="w-1.5 rounded-full animate-pulse"
            style={{
              height: `${h}px`,
              backgroundColor: 'var(--kova-signal)',
              animationDelay: `${i * 110}ms`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

export function FeaturesShowcaseModal({
  open,
  onClose,
  onSignIn,
}: FeaturesShowcaseModalProps) {
  const [selectedCategory, setSelectedCategory] = useState<FeatureCategory | 'all'>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const publicFeatures = useMemo(
    () => FEATURE_REGISTRY.filter((f) => f.category !== 'developer'),
    [],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return publicFeatures.filter((f) => {
      if (selectedCategory !== 'all' && f.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q) ||
        FEATURE_CATEGORY_LABELS[f.category].toLowerCase().includes(q)
      );
    });
  }, [publicFeatures, query, selectedCategory]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Explore KOVA features"
      data-testid="features-showcase-modal"
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-6 bg-black/70 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-3xl max-h-[88dvh] rounded-[28px] border border-[var(--kova-glass-border)] shadow-[0_28px_80px_rgba(0,0,0,0.65)] flex flex-col overflow-hidden text-[var(--kova-text)]"
        style={{ backgroundColor: 'var(--kova-surface)' }}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-[var(--kova-line)] flex items-start justify-between gap-4 shrink-0">
          <div className="space-y-1 min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[10.5px] font-mono uppercase tracking-[0.16em] text-[var(--kova-signal)]">
              <Sparkles className="w-3.5 h-3.5" />
              Interactive Feature Tour · {publicFeatures.length} Features
            </div>
            <h2 className="font-editorial text-2xl sm:text-3xl leading-tight text-[var(--kova-text)]">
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

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-4">
          {/* Interactive Visual Stage */}
          <CategoryVisualPreview category={selectedCategory} />

          {/* Search & Category Pills */}
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--kova-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search features (widgets, offline, lyrics, sources...)"
                className="w-full h-10 pl-10 pr-4 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] outline-none focus:border-[var(--kova-signal)]/70"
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
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className="px-3 h-8 rounded-full text-xs font-medium whitespace-nowrap border inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
                    style={{
                      backgroundColor: active ? 'var(--kova-signal)' : 'var(--kova-bg)',
                      color: active ? 'var(--kova-on-signal)' : 'var(--kova-muted)',
                      borderColor: active ? 'var(--kova-signal)' : 'var(--kova-glass-border)',
                    }}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {FEATURE_CATEGORY_LABELS[cat]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Feature Grid */}
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] p-8 text-center text-sm text-[var(--kova-muted)]">
              No features match &ldquo;{query}&rdquo;. Try clearing your search filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-2">
              {filtered.map((feat) => {
                const Icon = CATEGORY_ICONS[feat.category];
                return (
                  <div
                    key={feat.id}
                    className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-bg)]/90 p-3.5 space-y-2 hover:border-[var(--kova-signal)]/45 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: 'color-mix(in srgb, var(--kova-signal) 14%, transparent)',
                            color: 'var(--kova-signal)',
                          }}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                        <h3 className="text-[13px] font-semibold text-[var(--kova-text)] truncate">
                          {feat.name}
                        </h3>
                      </div>
                      {feat.channel === 'beta_dev' && (
                        <span className="text-[9.5px] font-mono uppercase px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 shrink-0">
                          Beta
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
                      {feat.description}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {feat.platforms.map((p) => (
                        <span
                          key={p}
                          className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase bg-[var(--kova-surface-alt)] text-[var(--kova-muted)]"
                        >
                          {p}
                        </span>
                      ))}
                      {feat.bridgeOrApi && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono text-[var(--kova-signal)] bg-[var(--kova-signal)]/10 truncate max-w-full">
                          {feat.bridgeOrApi}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-[var(--kova-line)] bg-[var(--kova-bg)]/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
          <p className="text-xs text-[var(--kova-muted)]">
            Sign in once to unlock cloud sync, offline vault, playlists &amp; cross-device playback.
          </p>
          <button
            type="button"
            onClick={() => {
              onClose();
              onSignIn();
            }}
            className="h-10 px-5 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
            style={{
              backgroundColor: 'var(--kova-signal)',
              color: 'var(--kova-on-signal)',
            }}
          >
            <LogIn className="w-3.5 h-3.5" />
            Sign in to unlock
          </button>
        </div>
      </div>
    </div>
  );
}
export default FeaturesShowcaseModal;
