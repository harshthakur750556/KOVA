'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Check,
  Headphones,
  KeyRound,
  Loader2,
  Monitor,
  Radio,
  RefreshCw,
  SlidersHorizontal,
  Waves,
  X,
} from 'lucide-react';
import type { AudioSourceConfig, AudioSourceId } from '@/lib/types';

export interface SourceAvailabilityStatus {
  id: AudioSourceId;
  available: boolean;
  backgroundPlay: boolean;
  qualityTag: string;
  detail: string;
}

interface TrackSourceSwitcherProps {
  sources: AudioSourceConfig[];
  activeSourceLabel: string | null;
  switching?: boolean;
  disabled?: boolean;
  placement?: 'top' | 'bottom';
  compact?: boolean;
  usePortal?: boolean;
  availability?: SourceAvailabilityStatus[];
  availabilityLoading?: boolean;
  onProbeAvailability?: () => void;
  onSwitchSource: (target: AudioSourceId | 'next_match') => void;
  onOpenSettings?: () => void;
}

function getShortSourceName(label: string | null): string {
  if (!label) return 'Source';
  if (/saavn edge|mirror/i.test(label)) return 'Saavn Mirror';
  if (/jiosaavn/i.test(label)) return 'JioSaavn';
  if (/audius/i.test(label)) return 'Audius';
  if (/archive\.?org/i.test(label)) return 'Archive.org';
  if (/soundcloud/i.test(label)) return 'SoundCloud';
  if (/invidious/i.test(label)) return 'Invidious';
  if (/piped/i.test(label)) return 'Piped';
  if (/jamendo/i.test(label)) return 'Jamendo';
  if (/yt[\s-]?dlp|native/i.test(label)) return 'YT Native';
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
  if (src.id === 'archive_org') return low.includes('archive');
  if (src.id === 'soundcloud') return low.includes('soundcloud');
  if (src.id === 'invidious') return low.includes('invidious');
  if (src.id === 'piped') return low.includes('piped');
  if (src.id === 'jamendo') return low.includes('jamendo');
  if (src.id === 'youtube_music') return low.includes('youtube') || low.includes('yt-dlp') || low.includes('yt music');
  return false;
}

function isForegroundEmbedLabel(label: string | null): boolean {
  return Boolean(label && /fg only|embed/i.test(label));
}

function getSourceBadgeKind(
  src: AudioSourceConfig,
  status: SourceAvailabilityStatus | undefined,
): 'bg' | 'fg' | 'hls' | 'key' | 'degraded' | null {
  if (!status) {
    if (src.id === 'soundcloud') return 'hls';
    if (src.id === 'jamendo') return 'key';
    if (src.id === 'invidious' || src.id === 'piped') return 'degraded';
    return null;
  }
  const detailLow = (status.detail || '').toLowerCase();
  const qualityLow = (status.qualityTag || '').toLowerCase();
  if (!status.available) {
    if (detailLow.includes('jamendo_client_id') || detailLow.includes('api key')) return 'key';
    if (
      detailLow.includes('rate-limited') ||
      detailLow.includes('rate limited') ||
      detailLow.includes('cooling down') ||
      detailLow.includes('timed out') ||
      detailLow.includes('blocked') ||
      detailLow.includes('mirrors')
    ) {
      return 'degraded';
    }
    if (src.id === 'soundcloud') return 'hls';
    return null;
  }
  if (qualityLow.includes('hls') || detailLow.includes('hls')) return 'hls';
  return status.backgroundPlay ? 'bg' : 'fg';
}

export function SourceAvailabilityPanel({
  sources,
  activeSourceLabel,
  switching = false,
  availability,
  availabilityLoading = false,
  onProbeAvailability,
  onSwitchSource,
}: {
  sources: AudioSourceConfig[];
  activeSourceLabel: string | null;
  switching?: boolean;
  availability?: SourceAvailabilityStatus[];
  availabilityLoading?: boolean;
  onProbeAvailability?: () => void;
  onSwitchSource: (target: AudioSourceId | 'next_match') => void;
}) {
  const availMap = new Map<AudioSourceId, SourceAvailabilityStatus>();
  for (const item of availability || []) availMap.set(item.id, item);
  const availableCount = (availability || []).filter((a) => a.available).length;
  const activeIsEmbed = isForegroundEmbedLabel(activeSourceLabel);

  return (
    <div className="space-y-2.5" data-testid="source-availability-panel">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--kova-muted)]">
            Source Availability
          </div>
          <div className="text-[11px] text-[var(--kova-muted)] mt-0.5">
            {availabilityLoading
              ? 'Checking streams for this song…'
              : availability && availability.length > 0
                ? `${availableCount} of ${sources.length} sources ready`
                : 'Tap check to scan live streams'}
          </div>
        </div>
        {onProbeAvailability && (
          <button
            type="button"
            onClick={onProbeAvailability}
            disabled={availabilityLoading}
            className="h-7 px-2.5 rounded-full border border-white/12 bg-white/[0.05] hover:bg-white/[0.1] text-[10.5px] font-medium text-[#f5f4f0] inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 shrink-0"
          >
            {availabilityLoading ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <RefreshCw className="w-3 h-3" />
            )}
            Check
          </button>
        )}
      </div>

      {activeIsEmbed && (
        <div className="rounded-xl border border-[#e86f3f]/35 bg-[#e86f3f]/10 px-3 py-2 text-[11px] text-[#f5c7b2] leading-snug flex items-start gap-2">
          <Monitor className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#f08b5f]" />
          <span>
            YouTube Embed stops when the app closes. Switch to a <strong className="text-white">BG Play</strong> stream (like JioSaavn, Saavn Mirror, Audius, or Archive.org) for closed-app playback.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-1.5">
        {sources.map((src) => {
          const active = isSourceActive(src, activeSourceLabel);
          const status = availMap.get(src.id);
          const known = Boolean(status);
          const isAvail = known ? Boolean(status?.available) : active || src.enabled;
          const badgeKind = getSourceBadgeKind(src, status);
          const qualityText = status?.qualityTag && status.qualityTag !== '—' ? status.qualityTag : src.badge;

          return (
            <button
              key={src.id}
              type="button"
              data-testid={`avail-source-${src.id}`}
              disabled={switching}
              onClick={() => onSwitchSource(src.id)}
              className={`w-full rounded-xl px-3 py-2.5 border text-left transition flex items-center justify-between gap-2.5 cursor-pointer disabled:opacity-50 ${
                active
                  ? 'border-[#e86f3f]/55 bg-[#e86f3f]/12 text-[#f5f4f0]'
                  : isAvail
                    ? 'border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-[#f5f4f0]'
                    : 'border-white/[0.05] bg-white/[0.015] hover:bg-white/[0.04] text-[#9d9ca3] opacity-80'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <span
                  aria-hidden="true"
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    active
                      ? 'bg-[#e86f3f]'
                      : availabilityLoading && !known
                        ? 'bg-white/30 animate-pulse'
                        : badgeKind === 'key'
                          ? 'bg-amber-400/70'
                          : badgeKind === 'degraded'
                            ? 'bg-rose-400/60'
                            : known
                              ? isAvail
                                ? 'bg-[#f5f4f0]'
                                : 'bg-white/20'
                              : 'bg-white/35'
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[12px] font-semibold truncate">{src.name}</span>
                    {badgeKind === 'bg' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-[1px] rounded-full text-[9px] font-semibold shrink-0 border border-white/20 bg-white/10 text-[#f5f4f0]">
                        <Headphones className="w-2.5 h-2.5" />
                        BG
                      </span>
                    )}
                    {badgeKind === 'fg' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-[1px] rounded-full text-[9px] font-semibold shrink-0 border border-[#e86f3f]/35 bg-[#e86f3f]/12 text-[#f08b5f]">
                        <Monitor className="w-2.5 h-2.5" />
                        FG
                      </span>
                    )}
                    {badgeKind === 'hls' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-[1px] rounded-full text-[9px] font-semibold shrink-0 border border-[#d48b5f]/40 bg-[#1a1513] text-[#f2b38c]">
                        <Waves className="w-2.5 h-2.5" />
                        HLS
                      </span>
                    )}
                    {badgeKind === 'key' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-[1px] rounded-full text-[9px] font-semibold shrink-0 border border-amber-500/40 bg-[#1c1610] text-amber-400">
                        <KeyRound className="w-2.5 h-2.5" />
                        KEY
                      </span>
                    )}
                    {badgeKind === 'degraded' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-[1px] rounded-full text-[9px] font-semibold shrink-0 border border-rose-500/35 bg-[#1b1212] text-rose-400">
                        <AlertTriangle className="w-2.5 h-2.5" />
                        DEGRADED
                      </span>
                    )}
                  </div>
                  <div className="text-[10.5px] text-[#9d9ca3] truncate mt-0.5">
                    {status?.detail || (active ? 'Currently playing' : src.enabled ? 'Tap to try source' : 'Disabled in priority · Tap to try')}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[10px] font-mono text-[#9d9ca3] whitespace-nowrap">
                  {known && !isAvail
                    ? badgeKind === 'key'
                      ? 'KEY'
                      : badgeKind === 'degraded'
                        ? 'DOWN'
                        : 'N/A'
                    : qualityText}
                </span>
                {active && <Check className="w-3.5 h-3.5 text-[#f08b5f]" />}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function TrackSourceSwitcher({
  sources,
  activeSourceLabel,
  switching = false,
  disabled = false,
  placement = 'top',
  compact = false,
  usePortal = false,
  availability,
  availabilityLoading = false,
  onProbeAvailability,
  onSwitchSource,
  onOpenSettings,
}: TrackSourceSwitcherProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const portalRef = useRef<HTMLDivElement | null>(null);

  const handleToggle = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      setOpen((prev) => {
        const next = !prev;
        if (next && onProbeAvailability) onProbeAvailability();
        return next;
      });
    },
    [onProbeAvailability],
  );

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
  const fgOnly = isForegroundEmbedLabel(activeSourceLabel);
  const readyCount = (availability || []).filter((a) => a.available).length;

  const pickerBody = (
    <>
      <div className="px-4 py-3.5 border-b border-white/10 bg-[#18181b] flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[#f5f4f0]">Audio Sources</span>
            <span className="text-[10px] font-mono text-[#f08b5f] truncate max-w-[140px]">
              {activeSourceLabel || 'Auto Select'}
            </span>
          </div>
          <p className="text-[11px] text-[#9d9ca3] mt-0.5 leading-snug">
            <strong className="text-[#f5f4f0]">BG</strong> streams keep playing when closed. Switch anytime.
          </p>
        </div>
        {usePortal && (
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close source switcher"
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#9d9ca3] hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="p-2.5 border-b border-white/10 bg-[#141416]">
        <button
          type="button"
          data-testid="source-switcher-next-match"
          disabled={switching}
          onClick={() => {
            onSwitchSource('next_match');
            setOpen(false);
          }}
          className="w-full h-9 px-3 rounded-full bg-[#e86f3f] text-[#111113] text-xs font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${switching ? 'animate-spin' : ''}`} />
          Try Next Available Match
        </button>
      </div>

      <div className="p-3 max-h-[52vh] sm:max-h-72 overflow-y-auto bg-[#121214]">
        <SourceAvailabilityPanel
          sources={sources}
          activeSourceLabel={activeSourceLabel}
          switching={switching}
          availability={availability}
          availabilityLoading={availabilityLoading}
          onProbeAvailability={onProbeAvailability}
          onSwitchSource={(target) => {
            onSwitchSource(target);
            setOpen(false);
          }}
        />
      </div>

      {onOpenSettings && (
        <div className="p-2 border-t border-white/10 bg-[#18181b]">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOpenSettings();
            }}
            className="w-full px-2.5 py-2 rounded-full text-[11px] font-medium text-[#9d9ca3] hover:text-white hover:bg-white/[0.06] inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Manage Source Priority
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
        title="View source availability & switch stream"
        onClick={handleToggle}
        className={`h-8 rounded-full border transition cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-40 disabled:cursor-default ${
          compact ? 'px-2.5 text-[11px]' : 'px-3 text-xs'
        } ${
          open || switching
            ? 'border-[#e86f3f]/60 bg-[#e86f3f]/15 text-[#f08b5f] font-semibold'
            : fgOnly
              ? 'border-[#e86f3f]/40 bg-[#e86f3f]/10 text-[#f5c7b2]'
              : 'border-white/14 bg-white/[0.07] text-[#f5f4f0] hover:bg-white/[0.12]'
        }`}
      >
        {switching ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#f08b5f] shrink-0" />
        ) : fgOnly ? (
          <Monitor className="w-3.5 h-3.5 text-[#f08b5f] shrink-0" />
        ) : (
          <Radio className="w-3.5 h-3.5 text-[#f08b5f] shrink-0" />
        )}
        <span className="max-w-[84px] truncate font-medium">
          {switching ? 'Switching…' : shortLabel}
        </span>
        {readyCount > 0 && !switching && (
          <span className="px-1.5 py-[1px] rounded-full bg-white/12 text-[9px] font-mono text-[#f5f4f0]">
            {readyCount}
          </span>
        )}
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
                    className="absolute inset-0 bg-black/70 cursor-pointer"
                  />
                  <motion.div
                    ref={portalRef}
                    initial={{ opacity: 0, y: 24, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 18, scale: 0.97 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    data-testid="source-switcher-popover"
                    className="relative z-10 w-full max-w-sm rounded-3xl border border-white/12 bg-[#141416] shadow-[0_28px_72px_rgba(0,0,0,0.65)] overflow-hidden"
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
                className={`absolute right-0 z-50 w-80 rounded-2xl border border-white/12 bg-[#141416] shadow-[0_24px_64px_rgba(0,0,0,0.65)] overflow-hidden ${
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
