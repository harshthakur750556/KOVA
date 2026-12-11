'use client';

import React, { useState } from 'react';
import { Check, Moon, Palette, RotateCcw, Sun } from 'lucide-react';
import { INTERFACE_SKINS } from '@/lib/interface-skins';
import type { InterfaceSkinId, ThemeMode } from '@/lib/types';

interface InterfaceStyleCardProps {
  uiSkin: InterfaceSkinId;
  activeTheme: ThemeMode;
  onSelectSkin: (skinId: InterfaceSkinId) => void;
  onResetSkin: () => void;
}

export function InterfaceStyleCard({
  uiSkin,
  activeTheme,
  onSelectSkin,
  onResetSkin,
}: InterfaceStyleCardProps) {
  const [previewOverride, setPreviewOverride] = useState<'active' | ThemeMode>('active');
  const effectivePreviewMode: ThemeMode =
    previewOverride === 'active' ? activeTheme : previewOverride;
  const activeSkinDef = INTERFACE_SKINS.find((s) => s.id === uiSkin) || INTERFACE_SKINS[0];

  return (
    <section
      data-testid="interface-style-section"
      className="rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)]/80 backdrop-blur-xl p-6 shadow-sm space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold tracking-tight text-[var(--kova-text)] flex items-center gap-2">
            <Palette className="w-5 h-5 text-[var(--kova-signal)]" />
            Interface style
          </h3>
          <p className="text-xs text-[var(--kova-muted)] mt-0.5">
            Apply a complete palette, glass tint, and corner profile across the player, Lounge, and Admin Console.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Preview light or dark skin cards"
            className="inline-flex items-center rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] p-1 text-[11px] font-semibold"
          >
            <button
              type="button"
              onClick={() => setPreviewOverride('active')}
              className={`px-2.5 py-1 rounded-lg transition-colors ${
                previewOverride === 'active'
                  ? 'bg-[var(--kova-surface)] text-[var(--kova-text)] shadow-sm'
                  : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
              }`}
            >
              Match App
            </button>
            <button
              type="button"
              onClick={() => setPreviewOverride('light')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition-colors ${
                previewOverride === 'light'
                  ? 'bg-[var(--kova-surface)] text-[var(--kova-text)] shadow-sm'
                  : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
              }`}
            >
              <Sun className="w-3 h-3" />
              Light
            </button>
            <button
              type="button"
              onClick={() => setPreviewOverride('dark')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition-colors ${
                previewOverride === 'dark'
                  ? 'bg-[var(--kova-surface)] text-[var(--kova-text)] shadow-sm'
                  : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
              }`}
            >
              <Moon className="w-3 h-3" />
              Dark
            </button>
          </div>

          {uiSkin !== 'xeno' && (
            <button
              type="button"
              data-testid="reset-skin-btn"
              onClick={onResetSkin}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] px-3 py-1.5 text-xs font-semibold text-[var(--kova-text)] hover:border-[var(--kova-glass-border-hover)] transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Back to Xeno
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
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
              className={`group relative text-left rounded-2xl border p-3.5 transition-all ${
                isSelected
                  ? 'border-[var(--kova-signal)] bg-[var(--kova-surface-alt)]/90 ring-2 ring-[var(--kova-signal)]/25 shadow-md'
                  : 'border-[var(--kova-line)] bg-[var(--kova-surface-alt)]/45 hover:bg-[var(--kova-surface-alt)]/80 hover:border-[var(--kova-glass-border-hover)]'
              }`}
            >
              {/* Miniature Studio Shell Preview isolated from active document corner overrides */}
              <div
                data-skin-preview={skin.id}
                className="relative overflow-hidden border p-2.5 transition-transform duration-200 group-hover:scale-[1.01]"
                style={{
                  backgroundColor: palette.bg,
                  borderColor: palette.glassBorderHover,
                  borderRadius: skin.radiusCard,
                  backgroundImage: `radial-gradient(circle at 18% 12%, ${palette.glowA}, transparent 52%), radial-gradient(circle at 86% 85%, ${palette.glowB}, transparent 55%)`,
                }}
              >
                <div className="flex gap-2 h-24">
                  {/* Mini Sidebar */}
                  <div
                    className="w-9 shrink-0 border p-1.5 flex flex-col justify-between"
                    style={{
                      backgroundColor: palette.surface,
                      borderColor: palette.line,
                      borderRadius: skin.radiusPanel,
                    }}
                  >
                    <div
                      className="h-2.5 w-full"
                      style={{
                        backgroundColor: palette.signal,
                        borderRadius: skin.radiusControl,
                      }}
                    />
                    <div className="space-y-1">
                      <div
                        className="h-1.5 w-full opacity-45"
                        style={{ backgroundColor: palette.muted, borderRadius: skin.radiusControl }}
                      />
                      <div
                        className="h-1.5 w-4/5 opacity-35"
                        style={{ backgroundColor: palette.muted, borderRadius: skin.radiusControl }}
                      />
                    </div>
                  </div>

                  {/* Mini Main Workspace + Transport Deck */}
                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-1.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className="text-[10px] font-bold tracking-tight truncate"
                        style={{ color: palette.text }}
                      >
                        KOVA Studio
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

                    {/* Mini Track Tile */}
                    <div
                      className="flex items-center gap-2 border px-2 py-1.5"
                      style={{
                        backgroundColor: palette.surface,
                        borderColor: palette.line,
                        borderRadius: skin.radiusPanel,
                      }}
                    >
                      <div
                        className="w-5 h-5 shrink-0"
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
                        className="w-4 h-4 shrink-0 flex items-center justify-center"
                        style={{
                          backgroundColor: palette.signal,
                          color: palette.onSignal,
                          borderRadius: skin.radiusControl,
                        }}
                      >
                        <span className="text-[8px] font-black leading-none">▶</span>
                      </div>
                    </div>

                    {/* Mini Transport Bar */}
                    <div
                      className="h-4 border px-2 flex items-center justify-between"
                      style={{
                        backgroundColor: palette.glassDeck,
                        borderColor: palette.line,
                        borderRadius: skin.radiusPanel,
                      }}
                    >
                      <div
                        className="h-1 flex-1 mr-2 overflow-hidden"
                        style={{ backgroundColor: palette.surfaceAlt, borderRadius: skin.radiusControl }}
                      >
                        <div
                          className="h-full w-3/5"
                          style={{ backgroundColor: palette.signal, borderRadius: skin.radiusControl }}
                        />
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: palette.muted }} />
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: palette.signal }} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[var(--kova-text)] truncate">{skin.name}</p>
                  <p className="text-[11px] text-[var(--kova-muted)] line-clamp-2 mt-0.5 leading-snug">
                    {skin.subtitle}
                  </p>
                </div>
                {isSelected && (
                  <span
                    className="inline-flex items-center justify-center w-6 h-6 rounded-full shrink-0"
                    style={{
                      backgroundColor: 'var(--kova-signal)',
                      color: 'var(--kova-on-signal)',
                    }}
                    aria-label="Selected interface skin"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--kova-line)] text-xs text-[var(--kova-muted)]">
        <span data-testid="active-skin-label">
          Active skin:{' '}
          <strong className="font-semibold text-[var(--kova-text)]">{activeSkinDef.name}</strong> (
          {activeSkinDef.shapeLabel} corners)
        </span>
        <span>
          Synced globally in <strong className="font-semibold text-[var(--kova-text)]">{activeTheme === 'dark' ? 'Dark' : 'Light'}</strong> mode
        </span>
      </div>
    </section>
  );
}
