'use client';

import React, { useState } from 'react';
import { Check, Moon, RotateCcw, Sun } from 'lucide-react';
import { INTERFACE_SKINS } from '@/lib/interface-skins';
import type { InterfaceSkinId, ThemeMode } from '@/lib/types';

interface InterfaceStyleCardProps {
  uiSkin: InterfaceSkinId;
  activeTheme: ThemeMode;
  onSelectSkin: (skinId: InterfaceSkinId) => void;
  onResetSkin: () => void;
  onToggleTheme?: () => void;
}

export function InterfaceStyleCard({
  uiSkin,
  activeTheme,
  onSelectSkin,
  onResetSkin,
  onToggleTheme,
}: InterfaceStyleCardProps) {
  const [previewOverride, setPreviewOverride] = useState<'active' | ThemeMode>('active');
  const effectivePreviewMode: ThemeMode =
    previewOverride === 'active' ? activeTheme : previewOverride;
  const activeSkinDef = INTERFACE_SKINS.find((s) => s.id === uiSkin) || INTERFACE_SKINS[0];
  const activePalette = activeTheme === 'dark' ? activeSkinDef.dark : activeSkinDef.light;

  const setDesiredTheme = (target: ThemeMode) => {
    if (onToggleTheme && target !== activeTheme) {
      onToggleTheme();
    }
  };

  return (
    <section data-testid="interface-style-section" className="space-y-6">
      {/* Futuristic Active Theme Profile Deck */}
      <div className="relative rounded-[26px] border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] overflow-hidden p-5 sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[1px]"
          style={{
            background: `linear-gradient(90deg, transparent, ${activePalette.signal}, transparent)`,
          }}
        />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            <div
              className="w-14 h-14 rounded-2xl shrink-0 border flex items-center justify-center relative overflow-hidden"
              style={{
                background: `linear-gradient(145deg, ${activePalette.surfaceAlt}, ${activePalette.bg})`,
                borderColor: activePalette.glassBorderHover,
                borderRadius: activeSkinDef.radiusPanel,
              }}
            >
              <span
                aria-hidden="true"
                className="w-5 h-5 rounded-full"
                style={{ backgroundColor: activePalette.signal }}
              />
            </div>
            <div className="min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--kova-signal-text)]">
                Active Studio Profile
              </div>
              <h2 className="font-editorial text-[26px] leading-tight text-[var(--kova-text)] truncate mt-0.5">
                {activeSkinDef.name}
              </h2>
              <p className="text-xs text-[var(--kova-muted)] mt-0.5 leading-relaxed">
                {activeSkinDef.subtitle}
              </p>
              <div className="flex flex-wrap items-center gap-2.5 mt-2.5" data-testid="active-skin-label">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] text-[10.5px] font-mono text-[var(--kova-text)]">
                  <span className="flex items-center -space-x-1">
                    <span className="w-3 h-3 rounded-full border border-white/20" style={{ backgroundColor: activePalette.bg }} />
                    <span className="w-3 h-3 rounded-full border border-white/20" style={{ backgroundColor: activePalette.surface }} />
                    <span className="w-3 h-3 rounded-full border border-white/20" style={{ backgroundColor: activePalette.signal }} />
                  </span>
                  {activeSkinDef.shapeLabel}
                </span>
                <span className="text-[10.5px] font-mono uppercase tracking-[0.12em] text-[var(--kova-muted)]">
                  {activeTheme === 'dark' ? 'DARK' : 'LIGHT'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {uiSkin !== 'xeno' && (
              <button
                type="button"
                data-testid="reset-skin-btn"
                onClick={onResetSkin}
                className="h-9 px-4 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)]/55 text-xs font-medium text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Default
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Mode Picker: Obsidian Dark vs Porcelain Light */}
      {onToggleTheme && (
        <div className="space-y-2.5">
          <div className="px-1 font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[var(--kova-muted)]">
            Display Polarity
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(['dark', 'light'] as ThemeMode[]).map((modeOption) => {
              const selected = activeTheme === modeOption;
              const p = modeOption === 'dark' ? activeSkinDef.dark : activeSkinDef.light;
              return (
                <button
                  key={modeOption}
                  type="button"
                  data-testid={modeOption === 'dark' ? 'settings-theme-dark-btn' : 'settings-theme-light-btn'}
                  aria-pressed={selected}
                  onClick={() => setDesiredTheme(modeOption)}
                  className={`group rounded-[22px] border p-3.5 text-left flex items-center gap-3.5 transition cursor-pointer ${
                    selected
                      ? 'border-[var(--kova-signal)]/65 bg-[var(--kova-surface)]'
                      : 'border-[var(--kova-glass-border)] bg-[var(--kova-surface)]/55 hover:bg-[var(--kova-surface)]'
                  }`}
                >
                  <div
                    className="w-16 h-11 rounded-xl border shrink-0 p-1.5 flex flex-col justify-between overflow-hidden"
                    style={{
                      backgroundColor: p.bg,
                      borderColor: p.glassBorderHover,
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="h-1.5 w-6 rounded-full" style={{ backgroundColor: p.text, opacity: 0.85 }} />
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: p.signal }} />
                    </div>
                    <div className="h-3.5 rounded-md border" style={{ backgroundColor: p.surface, borderColor: p.line }} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[var(--kova-text)]">
                      {modeOption === 'dark' ? (
                        <Moon className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                      ) : (
                        <Sun className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                      )}
                      {modeOption === 'dark' ? 'Obsidian' : 'Porcelain'}
                    </div>
                    <p className="text-[11px] text-[var(--kova-muted)] truncate mt-0.5">
                      {modeOption === 'dark' ? 'Low-glare matte charcoal canvas' : 'Crisp daylight studio surfaces'}
                    </p>
                  </div>

                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border transition ${
                      selected
                        ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                        : 'border-[var(--kova-glass-border)] bg-transparent text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Futuristic Skin Profile Gallery */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div>
            <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[var(--kova-muted)]">
              Studio Skins · {INTERFACE_SKINS.length} Curated
            </h3>
            <p className="text-xs text-[var(--kova-muted)] mt-0.5">
              Changes palette, surface tone, and corner geometry globally.
            </p>
          </div>

          <div
            role="group"
            aria-label="Preview light or dark skin cards"
            className="inline-flex items-center rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-0.5 text-[11px] font-semibold"
          >
            {(['active', 'light', 'dark'] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setPreviewOverride(opt)}
                className={`inline-flex items-center gap-1 px-3 py-1 rounded-full transition cursor-pointer ${
                  previewOverride === opt
                    ? 'bg-[var(--kova-text)] text-[var(--kova-bg)]'
                    : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                }`}
              >
                {opt === 'light' && <Sun className="w-3 h-3" />}
                {opt === 'dark' && <Moon className="w-3 h-3" />}
                {opt === 'active' ? 'Live' : opt === 'light' ? 'Light' : 'Dark'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {INTERFACE_SKINS.map((skin) => {
            const isSelected = uiSkin === skin.id;
            const palette = effectivePreviewMode === 'dark' ? skin.dark : skin.light;

            return (
              <button
                key={skin.id}
                type="button"
                data-testid={`skin-option-${skin.id}`}
                aria-pressed={isSelected}
                onClick={() => onSelectSkin(skin.id)}
                className={`group relative text-left rounded-[24px] border p-3.5 transition-all cursor-pointer ${
                  isSelected
                    ? 'border-[var(--kova-signal)] bg-[var(--kova-surface)] ring-2 ring-[var(--kova-signal)]/20 shadow-sm'
                    : 'border-[var(--kova-line)] bg-[var(--kova-surface)]/55 hover:bg-[var(--kova-surface)] hover:border-[var(--kova-glass-border-hover)]'
                }`}
              >
                {/* Live Miniature App Mock */}
                <div
                  data-skin-preview={skin.id}
                  className="relative overflow-hidden border p-3 transition-transform duration-200 group-hover:scale-[1.008]"
                  style={{
                    backgroundColor: palette.bg,
                    borderColor: palette.glassBorderHover,
                    borderRadius: skin.radiusCard,
                    backgroundImage: `radial-gradient(circle at 18% 12%, ${palette.glowA}, transparent 54%), radial-gradient(circle at 86% 85%, ${palette.glowB}, transparent 58%)`,
                  }}
                >
                  <div className="flex gap-2.5 h-[104px]">
                    {/* Mini Rail */}
                    <div
                      className="w-11 shrink-0 border p-1.5 flex flex-col justify-between"
                      style={{
                        backgroundColor: palette.surface,
                        borderColor: palette.line,
                        borderRadius: skin.radiusPanel,
                      }}
                    >
                      <div
                        className="h-3 w-full"
                        style={{
                          backgroundColor: palette.signal,
                          borderRadius: skin.radiusControl,
                        }}
                      />
                      <div className="space-y-1.5">
                        <div
                          className="h-1.5 w-full opacity-50"
                          style={{ backgroundColor: palette.muted, borderRadius: skin.radiusControl }}
                        />
                        <div
                          className="h-1.5 w-4/5 opacity-35"
                          style={{ backgroundColor: palette.muted, borderRadius: skin.radiusControl }}
                        />
                        <div
                          className="h-1.5 w-3/5 opacity-25"
                          style={{ backgroundColor: palette.muted, borderRadius: skin.radiusControl }}
                        />
                      </div>
                    </div>

                    {/* Mini Workspace */}
                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-[11px] font-bold tracking-tight truncate"
                          style={{ color: palette.text }}
                        >
                          {skin.name}
                        </span>
                        <span
                          className="px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider shrink-0"
                          style={{
                            backgroundColor: palette.signal,
                            color: palette.onSignal,
                            borderRadius: skin.radiusControl,
                          }}
                        >
                          {skin.shapeLabel}
                        </span>
                      </div>

                      <div
                        className="flex items-center gap-2 border px-2 py-2"
                        style={{
                          backgroundColor: palette.surface,
                          borderColor: palette.line,
                          borderRadius: skin.radiusPanel,
                        }}
                      >
                        <div
                          className="w-6 h-6 shrink-0"
                          style={{
                            background: `linear-gradient(135deg, ${palette.signal}, ${palette.surfaceAlt})`,
                            borderRadius: skin.radiusControl,
                          }}
                        />
                        <div className="flex-1 min-w-0 space-y-1">
                          <div
                            className="h-1.5 w-3/4"
                            style={{ backgroundColor: palette.text, opacity: 0.85, borderRadius: skin.radiusControl }}
                          />
                          <div
                            className="h-1.5 w-1/2"
                            style={{ backgroundColor: palette.muted, opacity: 0.55, borderRadius: skin.radiusControl }}
                          />
                        </div>
                        <div
                          className="w-5 h-5 shrink-0 flex items-center justify-center"
                          style={{
                            backgroundColor: palette.signal,
                            color: palette.onSignal,
                            borderRadius: skin.radiusControl,
                          }}
                        >
                          <span className="text-[8px] font-black leading-none">▶</span>
                        </div>
                      </div>

                      <div
                        className="h-4 border px-2 flex items-center gap-2"
                        style={{
                          backgroundColor: palette.glassDeck,
                          borderColor: palette.line,
                          borderRadius: skin.radiusPanel,
                        }}
                      >
                        <div
                          className="h-1 flex-1 overflow-hidden"
                          style={{ backgroundColor: palette.surfaceAlt, borderRadius: skin.radiusControl }}
                        >
                          <div
                            className="h-full w-3/5"
                            style={{ backgroundColor: palette.signal, borderRadius: skin.radiusControl }}
                          />
                        </div>
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: palette.signal }} />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Metadata Footer */}
                <div className="mt-3 px-0.5 flex items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[var(--kova-text)] truncate">{skin.name}</span>
                      <span className="flex items-center -space-x-1 shrink-0">
                        <span className="w-2.5 h-2.5 rounded-full border border-black/20" style={{ backgroundColor: palette.bg }} />
                        <span className="w-2.5 h-2.5 rounded-full border border-black/20" style={{ backgroundColor: palette.surface }} />
                        <span className="w-2.5 h-2.5 rounded-full border border-black/20" style={{ backgroundColor: palette.signal }} />
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--kova-muted)] truncate mt-0.5">
                      {skin.subtitle}
                    </p>
                  </div>

                  <span
                    className={`w-6 h-6 rounded-full shrink-0 flex items-center justify-center border transition ${
                      isSelected
                        ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                        : 'border-[var(--kova-line)] bg-transparent text-transparent group-hover:border-[var(--kova-glass-border-hover)]'
                    }`}
                    aria-label={isSelected ? 'Selected interface skin' : undefined}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
