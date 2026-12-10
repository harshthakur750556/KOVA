'use client';

import React from 'react';
import { Check, Palette } from 'lucide-react';
import { useSkin } from './SkinProvider';
import { SKINS, type SkinDef } from '@/lib/ui-skins';

/** A tiny abstract preview of a skin: background, a card, a pill and a bar. */
function SkinPreview({ skin }: { skin: SkinDef }) {
  const { bg, surface, accent } = skin.swatch;
  const radius = skin.shape === 'sharp' ? 1 : skin.shape === 'square' ? 3 : 7;

  return (
    <div
      aria-hidden="true"
      className="relative w-full h-16 overflow-hidden border border-white/10"
      style={{ background: bg, borderRadius: radius + 3 }}
    >
      {/* sidebar strip */}
      <div
        className="absolute inset-y-0 left-0 w-3"
        style={{ background: skin.id === 'spotify' ? '#000' : surface, opacity: 0.9 }}
      />
      {/* card + lines */}
      <div
        className="absolute left-5 top-2.5 w-11 h-11"
        style={{ background: surface, borderRadius: radius }}
      />
      <div
        className="absolute left-19 top-3 h-1.5 w-14 opacity-70"
        style={{ background: accent, borderRadius: radius }}
      />
      <div
        className="absolute left-19 top-6.5 h-1.5 w-9"
        style={{ background: surface, opacity: 0.65, borderRadius: radius }}
      />
      {/* pill button */}
      <div
        className="absolute left-19 top-10 h-4 w-11"
        style={{
          background: accent,
          borderRadius: skin.shape === 'pill' ? 99 : radius,
        }}
      />
      {/* player bar */}
      <div
        className="absolute inset-x-0 bottom-0 h-3"
        style={{ background: surface, opacity: 0.95 }}
      >
        <div className="h-0.5 w-2/3" style={{ background: accent }} />
      </div>
    </div>
  );
}

/**
 * Settings → Interface style.
 *
 * Skins are applied on <html> immediately, so the whole app repaints the moment a
 * card is picked — no reload, no confirmation step.
 */
export function AppearanceSettingsCard() {
  const { skin, def, setSkin } = useSkin();

  return (
    <section
      data-testid="settings-appearance"
      className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] backdrop-blur-xl p-5 sm:p-6 space-y-5"
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-2xl bg-[var(--kova-glass-strong)] border border-[var(--kova-glass-border)] flex items-center justify-center shrink-0">
          <Palette className="w-5 h-5 text-[var(--kova-signal)]" />
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-[var(--kova-text)]">Interface style</h2>
          <p className="text-[11px] text-[var(--kova-muted)] leading-snug max-w-xl">
            Wear a different player. Each style has its own palette, corner shapes and type —
            Xeno is KOVA’s own look. Switching is instant and remembered on this device.
          </p>
        </div>
      </div>

      <div
        role="radiogroup"
        aria-label="Interface style"
        className="grid grid-cols-2 sm:grid-cols-3 gap-2.5"
      >
        {SKINS.map((item) => {
          const active = item.id === skin;
          return (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={active}
              data-testid={`skin-option-${item.id}`}
              onClick={() => setSkin(item.id)}
              className={`group relative text-left rounded-2xl border p-2.5 transition cursor-pointer ${
                active
                  ? 'border-[var(--kova-signal)] bg-[var(--kova-glass-strong)] ring-2 ring-[var(--kova-signal)]/25'
                  : 'border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] hover:border-[var(--kova-glass-border-hover)]'
              }`}
            >
              <SkinPreview skin={item} />
              <div className="mt-2 flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold text-[var(--kova-text)] truncate">
                  {item.name}
                </span>
                {active && (
                  <span className="w-4 h-4 rounded-full bg-[var(--kova-signal)] flex items-center justify-center shrink-0">
                    <Check className="w-2.5 h-2.5 text-[var(--kova-on-signal)]" strokeWidth={3.5} />
                  </span>
                )}
              </div>
              <p className="text-[10px] text-[var(--kova-muted)] leading-snug mt-0.5 line-clamp-2">
                {item.blurb}
              </p>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-3 pt-1 border-t border-[var(--kova-glass-border)] flex-wrap">
        <span className="text-[11px] text-[var(--kova-muted)]">
          Active: <strong className="text-[var(--kova-text)] font-semibold">{def.name}</strong>
          {def.forceMode ? ` · ${def.forceMode} only` : ' · light & dark'}
        </span>
        <button
          type="button"
          onClick={() => setSkin('xeno')}
          data-testid="skin-reset"
          className="text-xs font-medium text-[var(--kova-text)] hover:text-[var(--kova-signal)] cursor-pointer"
        >
          Back to Xeno
        </button>
      </div>
    </section>
  );
}
