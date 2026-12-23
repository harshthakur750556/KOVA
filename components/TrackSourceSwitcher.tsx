'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Loader2, Radio, RefreshCw, SlidersHorizontal, X } from 'lucide-react';
import type { AudioSourceConfig, AudioSourceId } from '@/lib/types';

interface TrackSourceSwitcherProps {
  sources: AudioSourceConfig[];
  activeSourceLabel: string | null;
  switching?: boolean;
  disabled?: boolean;
  placement?: 'top' | 'bottom';
  compact?: boolean;
  /** Render the picker inside a document.body portal modal so overflow-hidden/y-auto sheets never clip it. */
  usePortal?: boolean;
  onSwitchSource: (target: AudioSourceId | 'next_match') => void;
  onOpenSettings?: () => void;
}

function getShortSourceName(label: string | null): string {
  if (!label) return 'Source';
  if (/saavn edge|mirror/i.test(label)) return 'Saavn Mirror';
  if (/jiosaavn/i.test(label)) return 'JioSaavn';
  if (/audius/i.test(label)) return 'Audius';
  if (/invidious/i.test(label)) return 'Invidious';
  if (/piped/i.test(label)) return 'Piped';
  if (/jamendo/i.test(label)) return 'Jamendo';
  if (/yt[\s-]?dlp/i.test(label)) return 'yt-dlp';
  if (/youtube/i.test(label)) return 'YouTube';
  if (/offline/i.test(label)) return 'Offline';
  if (/local/i.test(label)) return 'Local';
  return label.split('·')[0].trim().slice(0, 12) || 'Source';
}

function isSourceActive(src: AudioSourceConfig, activeLabel: string | null): boolean {
  if (!activeLabel) return false;
  const low = activeLabel.toLowerCase();
  if (src.id === 'saavn_mirror') return low.includes('mirror');
  if (src.id === 'jiosaavn') return low.includes('jiosaavn') && !low.includes('mirror');
  if (src.id === 'audius') return low.includes('audius');
  if (src.id === 'invidious') return low.includes('invidious');
  if (src.id === 'piped') return low.includes('piped');
  if (src.id === 'jamendo') return low.includes('jamendo');
  if (src.id === 'youtube_music') return low.includes('youtube') || low.includes('yt-dlp');
  return false;
}

export function TrackSourceSwitcher({
  sources,
  activeSourceLabel,
  switching = false,
  disabled = false,
  placement = 'top',
  compact = false,
  usePortal = false,
  onSwitchSource,
  onOpenSettings,
}: TrackSourceSwitcherProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const portalRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (rootRef.current?.contains(target)) return;
      if (portalRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const shortLabel = getShortSourceName(activeSourceLabel);

  const pickerBody = (
    <>
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-[var(--kova-line)] bg-[var(--kova-surface-alt)]/55 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[var(--kova-text)]">Audio Source</span>
            <span className="text-[10px] font-mono text-[var(--kova-signal-text)] truncate max-w-[150px]">
              {activeSourceLabel || 'Auto Select'}
            </span>
          </div>
          <p className="text-[11px] text-[var(--kova-muted)] mt-0.5 leading-snug">
            Wrong version or stalled? Try the next match or pick another source.
          </p>
        </div>
        {usePortal && (
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close source switcher"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)] shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Instant Fix Action */}
      <div className="p-2.5 border-b border-[var(--kova-line)]">
        <button
          type="button"
          data-testid="source-switcher-next-match"
          disabled={switching}
          onClick={() => {
            onSwitchSource('next_match');
            setOpen(false);
          }}
          className="w-full px-3 py-2.5 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${switching ? 'animate-spin' : ''}`} />
          Wrong Song? Try Next Match
        </button>
      </div>

      {/* All Audio Sources List */}
      <div className="p-1.5 max-h-[52vh] sm:max-h-64 overflow-y-auto space-y-0.5">
        {sources.map((src) => {
          const active = isSourceActive(src, activeSourceLabel);
          return (
            <button
              key={src.id}
              type="button"
              data-testid={`switch-source-${src.id}`}
              disabled={switching}
              onClick={() => {
                onSwitchSource(src.id);
                setOpen(false);
              }}
              className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 text-left transition cursor-pointer disabled:opacity-50 ${
                active
                  ? 'bg-[var(--kova-signal)]/12 text-[var(--kova-text)]'
                  : 'hover:bg-[var(--kova-surface-alt)] active:bg-[var(--kova-surface-alt)] text-[var(--kova-text)]'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold truncate">{src.name}</span>
                  <span className="text-[10px] font-mono text-[var(--kova-muted)] shrink-0">
                    · {src.badge}
                  </span>
                </div>
                <div className="text-[10px] text-[var(--kova-muted)] truncate">
                  {src.enabled ? 'Enabled · Tap to switch' : 'Off in priority · Tap to try'}
                </div>
              </div>
              {active && <Check className="w-4 h-4 text-[var(--kova-signal)] shrink-0" />}
            </button>
          );
        })}
      </div>

      {/* Footer Manage Link */}
      {onOpenSettings && (
        <div className="p-2 border-t border-[var(--kova-line)] bg-[var(--kova-surface-alt)]/30">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOpenSettings();
            }}
            className="w-full px-2.5 py-2 rounded-lg text-[11px] font-medium text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)] inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Manage Sources &amp; Priority in Settings
          </button>
        </div>
      )}
    </>
  );

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        disabled={disabled}
        data-testid="player-source-switcher"
        aria-label={`Switch audio source (${activeSourceLabel || 'Auto'})`}
        aria-expanded={open}
        title="Wrong song or low quality? Switch audio source"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={`h-8 rounded-xl border transition cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-40 disabled:cursor-default ${
          compact ? 'px-2.5 text-[11px]' : 'px-2.5 text-xs'
        } ${
          open || switching
            ? 'border-[var(--kova-signal)]/50 bg-[var(--kova-signal)]/14 text-[var(--kova-signal)] font-semibold'
            : 'border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)]/70 text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:border-[var(--kova-signal)]/40'
        }`}
      >
        {switching ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--kova-signal)] shrink-0" />
        ) : (
          <Radio className="w-3.5 h-3.5 text-[var(--kova-signal)] shrink-0" />
        )}
        <span className="max-w-[88px] truncate font-medium">
          {switching ? 'Switching…' : shortLabel}
        </span>
      </button>

      {usePortal && typeof document !== 'undefined'
        ? createPortal(
            <AnimatePresence>
              {open && (
                <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-3 sm:p-6">
                  <motion.button
                    type="button"
                    aria-label="Dismiss audio source sheet"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    onClick={() => setOpen(false)}
                    className="absolute inset-0 bg-black/55 backdrop-blur-xs cursor-pointer"
                  />
                  <motion.div
                    ref={portalRef}
                    initial={{ opacity: 0, y: 24, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 18, scale: 0.97 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    data-testid="source-switcher-popover"
                    className="relative z-10 w-full max-w-sm rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] shadow-[0_28px_72px_rgba(0,0,0,0.45)] overflow-hidden"
                  >
                    {pickerBody}
                  </motion.div>
                </div>
              )}
            </AnimatePresence>,
            document.body,
          )
        : (
          <AnimatePresence>
            {open && (
              <motion.div
                initial={{ opacity: 0, y: placement === 'top' ? 8 : -8, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: placement === 'top' ? 6 : -6, scale: 0.97 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                data-testid="source-switcher-popover"
                className={`absolute right-0 z-50 w-72 rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] shadow-[0_20px_56px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.65)] overflow-hidden ${
                  placement === 'top' ? 'bottom-full mb-2.5' : 'top-full mt-2'
                }`}
              >
                {pickerBody}
              </motion.div>
            )}
          </AnimatePresence>
        )}
    </div>
  );
}
