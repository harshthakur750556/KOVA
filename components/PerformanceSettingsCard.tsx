'use client';

import React from 'react';
import { Gauge, Sparkles, RotateCcw, Zap, Check } from 'lucide-react';
import { usePerf } from './PerfProvider';
import type { PerfFlags, PerfPreset } from '@/lib/perf-settings';

interface SwitchRow {
  key: keyof PerfFlags;
  label: string;
  hint: string;
}

const ROWS: SwitchRow[] = [
  {
    key: 'reduceMotion',
    label: 'Reduce motion',
    hint: 'Animations, parallax and page transitions play instantly',
  },
  {
    key: 'blur',
    label: 'Glass blur',
    hint: 'Frosted panels. The heaviest effect while scrolling',
  },
  {
    key: 'backgroundFx',
    label: 'Background effects',
    hint: 'Seasonal 3D scene, aurora and drifting particles',
  },
  {
    key: 'visualizers',
    label: 'Audio visualizers',
    hint: 'Live spectrum bars on the player and hero card',
  },
  {
    key: 'shadows',
    label: 'Shadows & glow',
    hint: 'Soft depth under panels and buttons',
  },
  {
    key: 'capFps',
    label: 'Limit frame rate',
    hint: 'Canvas effects run at 30 fps instead of 60',
  },
];

const PRESETS: Array<{ id: PerfPreset; label: string; icon: React.ReactNode }> = [
  { id: 'auto', label: 'Auto', icon: <Gauge className="w-3.5 h-3.5" /> },
  { id: 'on', label: 'Power saving', icon: <Zap className="w-3.5 h-3.5" /> },
  { id: 'off', label: 'Full effects', icon: <Sparkles className="w-3.5 h-3.5" /> },
];

const TIER_LABEL: Record<string, string> = {
  low: 'Low-end device',
  mid: 'Mid-range device',
  high: 'High-end device',
};

/**
 * Settings → Performance.
 *
 * Modelled on Telegram's power-saving sheet: the preset decides the whole batch,
 * and any single switch can be pulled out of the preset without touching the rest.
 * Every change is written to localStorage and applied to <html> on the same tick,
 * so the effect is visible while the finger is still on the switch.
 */
export function PerformanceSettingsCard() {
  const { tier, flags, settings, setPreset, toggleFlag, resetPreset } = usePerf();
  const isCustom = settings.preset === 'custom';

  return (
    <section
      data-testid="settings-performance"
      className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] backdrop-blur-xl p-5 sm:p-6 space-y-5"
    >
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[var(--kova-glass-strong)] border border-[var(--kova-glass-border)] flex items-center justify-center shrink-0">
            <Gauge className="w-5 h-5 text-[var(--kova-signal)]" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[var(--kova-text)]">Performance &amp; Power</h2>
            <p className="text-[11px] text-[var(--kova-muted)] leading-snug max-w-md">
              Turn off the expensive parts of the interface on slower machines or when you are
              saving battery. Changes apply immediately and are remembered on this device.
            </p>
          </div>
        </div>
        <span className="text-[11px] font-medium px-2.5 py-1 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] text-[var(--kova-signal-text)]">
          {isCustom ? 'Custom' : settings.preset === 'auto' ? TIER_LABEL[tier] ?? 'Auto' : PRESETS.find((p) => p.id === settings.preset)?.label}
        </span>
      </div>

      {/* Preset selector */}
      <div
        role="group"
        aria-label="Performance preset"
        className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)]"
      >
        {PRESETS.map((preset) => {
          const active = !isCustom && settings.preset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={active}
              data-testid={`perf-preset-${preset.id}`}
              onClick={() => setPreset(preset.id)}
              className={`inline-flex items-center justify-center gap-1.5 h-9 px-1 rounded-xl text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--kova-signal)] text-white shadow-sm'
                  : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
              }`}
            >
              <span className="hidden sm:inline-flex">{preset.icon}</span>
              <span className="truncate">{preset.label}</span>
            </button>
          );
        })}
      </div>

      {/* Individual switches */}
      <div className="grid sm:grid-cols-2 gap-2">
        {ROWS.map((row) => {
          const on = flags[row.key];
          return (
            <div
              key={row.key}
              className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] px-3 py-2.5 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--kova-text)]">{row.label}</div>
                <div className="text-[11px] text-[var(--kova-muted)] leading-snug">{row.hint}</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={row.label}
                data-testid={`perf-toggle-${row.key}`}
                onClick={() => toggleFlag(row.key)}
                className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer border ${
                  on
                    ? 'bg-[var(--kova-signal)] border-[var(--kova-signal)]'
                    : 'bg-[var(--kova-surface-alt)] border-[var(--kova-line)]'
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-5.5 h-5.5 rounded-full bg-white shadow transition-transform ${
                    on ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-3 pt-1 border-t border-[var(--kova-glass-border)] flex-wrap">
        <span className="text-[11px] text-[var(--kova-muted)] inline-flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
          {isCustom ? 'Custom settings override the preset' : 'Preset follows your device automatically'}
        </span>
        <button
          type="button"
          onClick={resetPreset}
          data-testid="perf-reset"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--kova-text)] hover:text-[var(--kova-signal)] cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset to auto
        </button>
      </div>
    </section>
  );
}
