'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Infinity as InfinityIcon, Repeat, Repeat1, X } from 'lucide-react';
import {
  REPEAT_COUNT_STEPS,
  formatRepeatCountLabel,
  repeatCountToSliderIndex,
  sliderIndexToRepeatCount,
  type RepeatCount,
  type RepeatMode,
} from '@/lib/repeat-logic';
import { InfinityLineCanvas } from './InfinityLineCanvas';

interface RepeatControlPopoverProps {
  open: boolean;
  mode: RepeatMode;
  count: RepeatCount;
  repeatsDone?: number;
  onChangeMode: (mode: RepeatMode) => void;
  onChangeCount: (count: RepeatCount) => void;
  onClose: () => void;
  align?: 'center' | 'right';
  placement?: 'popover' | 'sheet';
  anchorRef?: React.RefObject<HTMLElement | null>;
}

const MODE_OPTIONS: ReadonlyArray<{ id: RepeatMode; label: string; hint: string }> = [
  { id: 'off', label: 'Off', hint: 'Plays each song N×, then stops' },
  { id: 'all', label: 'All', hint: 'Plays each queue song N×, loops' },
  { id: 'one', label: 'One', hint: 'Repeats current track (supports ∞)' },
];

const SMOOTH_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

export function RepeatControlPopover({
  open,
  mode,
  count,
  repeatsDone = 0,
  onChangeMode,
  onChangeCount,
  onClose,
  anchorRef,
}: RepeatControlPopoverProps) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const lastPreviewIdxRef = useRef<number>(-1);
  const lastFiniteCountRef = useRef<Exclude<RepeatCount, 'infinite'>>(
    count === 'infinite' ? 1 : count,
  );
  const [mounted, setMounted] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dragFraction, setDragFraction] = useState<number | null>(null);
  const [infinityAnimKey, setInfinityAnimKey] = useState(0);

  useEffect(() => {
    if (count !== 'infinite') {
      lastFiniteCountRef.current = count;
    }
  }, [count]);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Brief arming delay so releasing the hold doesn't immediately dismiss the centered box
  useEffect(() => {
    if (!open) return;
    let active = false;
    const armTimer = window.setTimeout(() => {
      active = true;
    }, 140);
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (!active) return;
      const node = boxRef.current;
      if (!node) return;
      if (e.target instanceof Node && !node.contains(e.target)) {
        if (anchorRef?.current && anchorRef.current.contains(e.target)) return;
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(armTimer);
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, anchorRef]);

  useEffect(() => {
    if (!open) {
      setDragging(false);
      setDragFraction(null);
      lastPreviewIdxRef.current = -1;
    }
  }, [open]);

  if (!open || !mounted) return null;

  const maxIdx = REPEAT_COUNT_STEPS.length - 1;
  const committedIdx = repeatCountToSliderIndex(count);
  const committedFraction = maxIdx > 0 ? committedIdx / maxIdx : 1;
  const visualFraction = dragFraction ?? committedFraction;
  const previewIdx = Math.round(visualFraction * maxIdx);
  const previewCount = sliderIndexToRepeatCount(previewIdx);
  const isInfinite = previewCount === 'infinite';
  const modeIdx = mode === 'off' ? 0 : mode === 'all' ? 1 : 2;
  const remainingFinite =
    previewCount !== 'infinite' ? Math.max(1, previewCount - repeatsDone) : null;

  const commitStopIndex = (idx: number) => {
    const safeIdx = Math.max(0, Math.min(maxIdx, Math.round(idx)));
    const nextCount = sliderIndexToRepeatCount(safeIdx);
    // Finite counts (1x/3x/5x/10x/15x) stay in the selected mode (Off, All, or One).
    // Dragging/tapping ∞ switches strictly to One (single-track loop forever).
    if (nextCount === 'infinite') {
      const wasForever = mode === 'one' && count === 'infinite';
      onChangeMode('one');
      onChangeCount('infinite');
      if (!wasForever) setInfinityAnimKey((k) => k + 1);
      return;
    }
    lastFiniteCountRef.current = nextCount;
    onChangeCount(nextCount);
  };

  const clientXToFraction = (clientX: number): number => {
    const track = trackRef.current;
    if (!track) return committedFraction;
    const rect = track.getBoundingClientRect();
    const pad = 26; // half thumb width (20) + outer track padding (6)
    const usableWidth = Math.max(1, rect.width - pad * 2);
    return clamp01((clientX - rect.left - pad) / usableWidth);
  };

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }
    const frac = clientXToFraction(e.clientX);
    const idx = Math.round(frac * maxIdx);
    const nextCount = sliderIndexToRepeatCount(idx);
    lastPreviewIdxRef.current = idx;
    setDragging(true);
    setDragFraction(frac);
    if (nextCount === 'infinite') {
      onChangeMode('one');
    }
  };

  const handleTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    e.stopPropagation();
    const frac = clientXToFraction(e.clientX);
    setDragFraction(frac);
    const idx = Math.round(frac * maxIdx);
    if (idx !== lastPreviewIdxRef.current) {
      lastPreviewIdxRef.current = idx;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(6);
        } catch {
          // ignore
        }
      }
      const nextCount = sliderIndexToRepeatCount(idx);
      if (nextCount === 'infinite') {
        const wasForever = mode === 'one' && count === 'infinite';
        onChangeMode('one');
        onChangeCount('infinite');
        if (!wasForever) setInfinityAnimKey((k) => k + 1);
      } else {
        lastFiniteCountRef.current = nextCount;
        onChangeCount(nextCount);
      }
    }
  };

  const finishTrackDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    const finalFrac = dragFraction ?? committedFraction;
    const targetIdx = Math.round(finalFrac * maxIdx);
    setDragging(false);
    setDragFraction(null);
    commitStopIndex(targetIdx);
  };

  const handleTrackKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      commitStopIndex(Math.min(maxIdx, committedIdx + 1));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      commitStopIndex(Math.max(0, committedIdx - 1));
    } else if (e.key === 'Home') {
      e.preventDefault();
      commitStopIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      commitStopIndex(maxIdx);
    }
  };

  const badgeText = (() => {
    if (mode === 'off') {
      return previewCount === 1 || previewCount === 'infinite'
        ? 'Off · plays once'
        : `Off · ${remainingFinite ?? previewCount} of ${previewCount} each`;
    }
    if (mode === 'all') {
      return previewCount === 1 || previewCount === 'infinite'
        ? 'Queue · loops all songs'
        : `Queue · ${remainingFinite ?? previewCount} of ${previewCount} each song`;
    }
    if (isInfinite) return 'Track · loops forever';
    return `Track · ${remainingFinite ?? previewCount} of ${previewCount}`;
  })();

  const panelContent = (
    <div
      ref={boxRef}
      role="dialog"
      aria-label="Repeat controls"
      data-testid="repeat-control-popover"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className="relative overflow-hidden kova-repeat-sheet w-full max-w-[360px] mx-auto rounded-[28px] p-5 bg-[var(--kova-surface)] text-[var(--kova-text)] shadow-[0_28px_72px_rgba(0,0,0,0.78),0_0_0_1px_rgba(255,255,255,0.14)]"
      style={{
        backgroundColor: 'var(--kova-surface, #141416)',
        border: '1px solid var(--kova-glass-border, rgba(255,255,255,0.14))',
      }}
    >
      {/* Minimal white ∞ reveal strictly contained inside the Repeat Controls box */}
      <InfinityLineCanvas triggerKey={infinityAnimKey} />

      {/* Header */}
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
            style={{
              backgroundColor:
                mode === 'off' ? 'var(--kova-surface-alt, #1f1f24)' : 'var(--kova-signal, #e86f3f)',
              color:
                mode === 'off' ? 'var(--kova-muted, #9d9ca3)' : 'var(--kova-on-signal, #111113)',
            }}
          >
            {mode === 'one' ? (
              <Repeat1 className="w-4 h-4 stroke-[2.2]" />
            ) : (
              <Repeat className="w-4 h-4 stroke-[2.2]" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-[14px] font-semibold tracking-tight text-[var(--kova-text)] leading-tight">
              Repeat Controls
            </div>
            <div className="text-[11px] font-mono text-[var(--kova-muted)] tabular-nums truncate mt-0.5">
              {badgeText}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close repeat controls"
          className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] bg-[var(--kova-surface-alt)] active:scale-95 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Mode Switcher with Smooth Gliding Solid Pill */}
      <div
        className="relative grid grid-cols-3 p-1 rounded-full mb-4"
        style={{
          backgroundColor: 'var(--kova-bg, #0b0b0c)',
          border: '1px solid var(--kova-glass-border, rgba(255,255,255,0.1))',
        }}
      >
        <span
          aria-hidden="true"
          className="absolute top-1 bottom-1 left-1 rounded-full shadow-[0_2px_10px_rgba(0,0,0,0.3)]"
          style={{
            width: 'calc((100% - 8px) / 3)',
            transform: `translateX(${modeIdx * 100}%)`,
            backgroundColor:
              mode === 'off'
                ? 'var(--kova-surface-alt, #232328)'
                : 'var(--kova-signal, #e86f3f)',
            transition: `transform 300ms ${SMOOTH_EASE}, background-color 200ms ease`,
          }}
        />
        {MODE_OPTIONS.map((opt) => {
          const active = mode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                onChangeMode(opt.id);
                if (opt.id !== 'one' && count === 'infinite') {
                  onChangeCount(lastFiniteCountRef.current);
                }
              }}
              aria-pressed={active}
              className="relative z-10 h-9 rounded-full text-[12px] font-semibold transition-colors cursor-pointer"
              style={{
                color: active
                  ? opt.id === 'off'
                    ? 'var(--kova-text, #f5f4f0)'
                    : 'var(--kova-on-signal, #111113)'
                  : 'var(--kova-muted, #9d9ca3)',
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Smooth Continuous Capsule Slider — zero clipping, solid contrast */}
      <div className="relative select-none">
        <div
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-label="Repeat count slider"
          aria-valuemin={0}
          aria-valuemax={maxIdx}
          aria-valuenow={previewIdx}
          aria-valuetext={formatRepeatCountLabel(previewCount)}
          onPointerDown={handleTrackPointerDown}
          onPointerMove={handleTrackPointerMove}
          onPointerUp={finishTrackDrag}
          onPointerCancel={finishTrackDrag}
          onKeyDown={handleTrackKeyDown}
          className="relative h-[52px] rounded-full p-[6px] flex items-center touch-none cursor-grab active:cursor-grabbing outline-none focus-visible:ring-2 focus-visible:ring-[var(--kova-signal)]"
          style={{
            backgroundColor: 'var(--kova-bg, #0b0b0c)',
            border: '1px solid var(--kova-glass-border, rgba(255,255,255,0.12))',
            boxShadow: 'inset 0 2px 6px rgba(0, 0, 0, 0.35)',
          }}
        >
          {/* Inner Track Rail */}
          <div className="relative w-full h-full rounded-full">
            {/* Theme Accent Fill Pill */}
            <div
              className="absolute top-0 bottom-0 left-0 rounded-full will-change-[width]"
              style={{
                width: `calc(40px + (100% - 40px) * ${visualFraction})`,
                backgroundColor:
                  mode === 'off'
                    ? 'var(--kova-surface-alt, #2c2c32)'
                    : 'var(--kova-signal, #e86f3f)',
                opacity: mode === 'off' ? 0.85 : 1,
                transition: dragging
                  ? 'background-color 160ms ease'
                  : `width 320ms ${SMOOTH_EASE}, background-color 200ms ease`,
              }}
            />

            {/* Stop Detent Dots */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-[20px] right-[20px] flex items-center justify-between"
            >
              {REPEAT_COUNT_STEPS.map((step, i) => {
                const insideFill = i <= previewIdx;
                const isSelected = i === previewIdx;
                return (
                  <span
                    key={String(step)}
                    className="w-2 h-2 rounded-full"
                    style={{
                      backgroundColor: insideFill
                        ? mode === 'off'
                          ? 'var(--kova-muted, #9d9ca3)'
                          : 'var(--kova-on-signal, #111113)'
                        : 'var(--kova-muted, #9d9ca3)',
                      opacity: isSelected ? 0 : insideFill ? 0.45 : 0.35,
                      transform: isSelected ? 'scale(0.5)' : 'scale(1)',
                      transition: `opacity 160ms ease, transform 200ms ${SMOOTH_EASE}`,
                    }}
                  />
                );
              })}
            </div>

            {/* Crisp Centered Circular Thumb Knob (never clipped!) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-0 w-[40px] h-[40px] rounded-full bg-white text-[#121214] shadow-[0_3px_12px_rgba(0,0,0,0.42)] flex items-center justify-center z-10 will-change-[left,transform]"
              style={{
                left: `calc((100% - 40px) * ${visualFraction})`,
                transform: `scale(${dragging ? 1.07 : 1})`,
                transition: dragging
                  ? `transform 150ms ${SMOOTH_EASE}`
                  : `left 320ms ${SMOOTH_EASE}, transform 240ms ${SMOOTH_EASE}`,
              }}
            >
              <span className="text-[11px] font-bold font-mono text-[#121214] leading-none flex items-center justify-center">
                {isInfinite ? <InfinityIcon className="w-4 h-4 stroke-[2.5]" /> : `${previewCount}×`}
              </span>
            </div>
          </div>
        </div>

        {/* Clean Aligned Stop Labels */}
        <div className="grid grid-cols-6 gap-1 mt-3 px-0.5">
          {REPEAT_COUNT_STEPS.map((step, i) => {
            const active = previewIdx === i;
            const isInfStep = step === 'infinite';
            return (
              <button
                key={String(step)}
                type="button"
                title={
                  isInfStep && mode !== 'one'
                    ? 'Infinity repeats current track only (switches to One)'
                    : `Play each song ${formatRepeatCountLabel(step)}`
                }
                onClick={() => commitStopIndex(i)}
                className="h-7 rounded-full text-[11px] font-mono font-semibold flex items-center justify-center transition-all cursor-pointer active:scale-95"
                style={{
                  backgroundColor: active
                    ? 'var(--kova-signal, #e86f3f)'
                    : 'transparent',
                  color: active
                    ? 'var(--kova-on-signal, #111113)'
                    : isInfStep && mode !== 'one'
                      ? 'var(--kova-muted, #9d9ca3)'
                      : 'var(--kova-muted, #9d9ca3)',
                  opacity: !active && isInfStep && mode !== 'one' ? 0.6 : 1,
                }}
              >
                {formatRepeatCountLabel(step)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Subtle hint line */}
      <div className="mt-3 pt-2.5 border-t border-[var(--kova-line)] flex items-center justify-between text-[10.5px] text-[var(--kova-muted)] gap-2">
        <span className="truncate">{MODE_OPTIONS[modeIdx].hint}</span>
        <span className="font-mono shrink-0">∞ = One only</span>
      </div>
    </div>
  );

  return createPortal(
    <div
      className="fixed inset-0 z-[140] flex items-center justify-center pt-24 px-4 pb-5 bg-black/60"
      onClick={onClose}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {panelContent}
    </div>,
    document.body,
  );
}
