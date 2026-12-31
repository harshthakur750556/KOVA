'use client';

import { useEffect, useRef, useState } from 'react';
import { Infinity as InfinityIcon, X } from 'lucide-react';
import {
  REPEAT_COUNT_STEPS,
  formatRepeatCountLabel,
  repeatCountToSliderIndex,
  sliderIndexToRepeatCount,
  type RepeatCount,
  type RepeatMode,
} from '@/lib/repeat-logic';

interface RepeatControlPopoverProps {
  open: boolean;
  mode: RepeatMode;
  count: RepeatCount;
  repeatsDone?: number;
  onChangeMode: (mode: RepeatMode) => void;
  onChangeCount: (count: RepeatCount) => void;
  onClose: () => void;
  align?: 'center' | 'right';
}

const MODE_OPTIONS: ReadonlyArray<{ id: RepeatMode; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: 'all', label: 'All' },
  { id: 'one', label: 'One' },
];

const SMOOTH_EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';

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
  align = 'right',
}: RepeatControlPopoverProps) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const lastPreviewIdxRef = useRef<number>(-1);
  const [dragging, setDragging] = useState(false);
  const [dragFraction, setDragFraction] = useState<number | null>(null);

  // Delay outside-click registration briefly so releasing a 1-second hold
  // doesn't immediately dismiss the freshly opened slider popover on touch/mouse.
  useEffect(() => {
    if (!open) return;
    let active = false;
    const armTimer = window.setTimeout(() => {
      active = true;
    }, 180);
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (!active) return;
      const node = boxRef.current;
      if (!node) return;
      if (e.target instanceof Node && !node.contains(e.target)) {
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
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      setDragging(false);
      setDragFraction(null);
      lastPreviewIdxRef.current = -1;
    }
  }, [open]);

  if (!open) return null;

  const maxIdx = REPEAT_COUNT_STEPS.length - 1;
  const committedIdx = repeatCountToSliderIndex(count);
  const committedFraction = maxIdx > 0 ? committedIdx / maxIdx : 1;
  const visualFraction = dragFraction ?? committedFraction;
  const previewIdx = Math.round(visualFraction * maxIdx);
  const previewCount = sliderIndexToRepeatCount(previewIdx);
  const isInfinite = previewCount === 'infinite';
  const modeIdx = mode === 'off' ? 0 : mode === 'all' ? 1 : 2;
  const remainingFinite =
    mode !== 'off' && previewCount !== 'infinite' ? Math.max(0, previewCount - repeatsDone) : null;

  const commitStopIndex = (idx: number) => {
    const safeIdx = Math.max(0, Math.min(maxIdx, Math.round(idx)));
    const nextCount = sliderIndexToRepeatCount(safeIdx);
    if (mode === 'off') {
      onChangeMode('one');
    }
    onChangeCount(nextCount);
  };

  const clientXToFraction = (clientX: number): number => {
    const track = trackRef.current;
    if (!track) return committedFraction;
    const rect = track.getBoundingClientRect();
    const usableInset = 19; // half thumb travel padding inside the pill
    const usableWidth = Math.max(1, rect.width - usableInset * 2);
    return clamp01((clientX - rect.left - usableInset) / usableWidth);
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
    lastPreviewIdxRef.current = idx;
    setDragging(true);
    setDragFraction(frac);
    if (mode === 'off') {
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
      onChangeCount(sliderIndexToRepeatCount(idx));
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

  const alignClass = align === 'center' ? 'left-1/2 -translate-x-1/2' : 'right-0';

  const statusText = (() => {
    if (mode === 'off') return 'Off';
    if (mode === 'all') {
      return isInfinite ? 'Queue · ∞' : `Queue · ${remainingFinite ?? previewCount}/${previewCount}`;
    }
    return isInfinite ? 'This song · ∞' : `This song · ${remainingFinite ?? previewCount}/${previewCount}`;
  })();

  return (
    <div
      ref={boxRef}
      role="dialog"
      aria-label="Repeat controls"
      data-testid="repeat-control-popover"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className={`kova-repeat-sheet absolute bottom-full mb-3 ${alignClass} z-50 w-[304px] max-w-[calc(100vw-1.5rem)] rounded-[28px] p-4 text-[var(--kova-text)] shadow-[0_22px_58px_rgba(0,0,0,0.52),0_4px_14px_rgba(0,0,0,0.28)]`}
      style={{
        // Solid opaque frosted surface so the control box is always crisp and readable over any cover artwork
        backgroundColor: 'color-mix(in srgb, var(--kova-surface) 97%, var(--kova-bg))',
        border: '1.5px solid color-mix(in srgb, var(--kova-text) 16%, transparent)',
      }}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-baseline gap-2 min-w-0">
          <span className="text-[13.5px] font-semibold tracking-tight text-[var(--kova-text)]">
            Repeat
          </span>
          <span className="text-[11px] font-medium text-[var(--kova-muted)] tabular-nums truncate">
            {statusText}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close repeat controls"
          className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] active:scale-95 transition cursor-pointer shrink-0"
          style={{ backgroundColor: 'color-mix(in srgb, var(--kova-text) 8%, transparent)' }}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Mode Switcher with Smooth Gliding Pill */}
      <div
        className="relative grid grid-cols-3 p-1 rounded-full mb-3.5"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--kova-text) 9%, var(--kova-surface))',
          border: '1px solid color-mix(in srgb, var(--kova-text) 10%, transparent)',
        }}
      >
        <span
          aria-hidden="true"
          className="absolute top-1 bottom-1 left-1 rounded-full shadow-[0_2px_8px_rgba(0,0,0,0.22)]"
          style={{
            width: 'calc((100% - 8px) / 3)',
            transform: `translateX(${modeIdx * 100}%)`,
            backgroundColor: mode === 'off'
              ? 'color-mix(in srgb, var(--kova-text) 16%, var(--kova-surface))'
              : 'var(--kova-signal)',
            transition: `transform 320ms ${SMOOTH_EASE}, background-color 220ms ease`,
          }}
        />
        {MODE_OPTIONS.map((opt) => {
          const active = mode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeMode(opt.id)}
              aria-pressed={active}
              className="relative z-10 h-8 rounded-full text-[11.5px] font-semibold transition-colors cursor-pointer"
              style={{
                color: active
                  ? opt.id === 'off'
                    ? 'var(--kova-text)'
                    : 'var(--kova-on-signal)'
                  : 'var(--kova-muted)',
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Continuous Smooth Capsule Slider — pixel-exact drag with spring deceleration settle */}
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
          className="relative h-[50px] rounded-full p-[5px] flex items-center touch-none cursor-grab active:cursor-grabbing outline-none focus-visible:ring-2 focus-visible:ring-[var(--kova-signal)]/60"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--kova-text) 11%, var(--kova-surface))',
            border: '1px solid color-mix(in srgb, var(--kova-text) 14%, transparent)',
            boxShadow: 'inset 0 2px 5px rgba(0, 0, 0, 0.18)',
          }}
        >
          <div className="relative w-full h-full rounded-full overflow-hidden">
            {/* Solid theme-accent fill pill smoothly tracking the continuous thumb position */}
            <div
              className="absolute top-0 bottom-0 left-0 rounded-full will-change-[width]"
              style={{
                width: `calc(38px + (100% - 38px) * ${visualFraction})`,
                backgroundColor:
                  mode === 'off'
                    ? 'color-mix(in srgb, var(--kova-muted) 42%, transparent)'
                    : 'var(--kova-signal)',
                transition: dragging
                  ? 'background-color 180ms ease'
                  : `width 360ms ${SMOOTH_EASE}, background-color 220ms ease`,
              }}
            />

            {/* Detent Dots along the slider bar */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-[19px] right-[19px] flex items-center justify-between"
            >
              {REPEAT_COUNT_STEPS.map((step, i) => {
                const insideFill = i <= previewIdx;
                const isSelected = i === previewIdx;
                return (
                  <span
                    key={String(step)}
                    className="w-2.5 h-2.5 rounded-full"
                    style={{
                      backgroundColor: insideFill
                        ? 'color-mix(in srgb, var(--kova-on-signal) 52%, transparent)'
                        : 'color-mix(in srgb, var(--kova-text) 24%, transparent)',
                      opacity: isSelected ? 0 : 1,
                      transform: isSelected ? 'scale(0.6)' : 'scale(1)',
                      transition: `opacity 160ms ease, transform 220ms ${SMOOTH_EASE}`,
                    }}
                  />
                );
              })}
            </div>

            {/* Smooth Circular Thumb Knob */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 -translate-y-1/2 w-[32px] h-[32px] rounded-full bg-white text-[#141413] shadow-[0_2px_10px_rgba(0,0,0,0.3)] flex items-center justify-center will-change-[left,transform]"
              style={{
                left: `calc(3px + (100% - 38px) * ${visualFraction})`,
                transform: `translateY(-50%) scale(${dragging ? 1.1 : 1})`,
                transition: dragging
                  ? `transform 160ms ${SMOOTH_EASE}`
                  : `left 360ms ${SMOOTH_EASE}, transform 280ms ${SMOOTH_EASE}`,
              }}
            >
              <span className="text-[10px] font-bold font-mono text-[#141413] leading-none">
                {isInfinite ? <InfinityIcon className="w-3.5 h-3.5 stroke-[2.5]" /> : `${previewCount}×`}
              </span>
            </div>
          </div>
        </div>

        {/* Crisp Tappable Stop Labels below the capsule */}
        <div className="grid grid-cols-6 gap-1 mt-2.5 px-0.5">
          {REPEAT_COUNT_STEPS.map((step, i) => {
            const active = previewIdx === i && mode !== 'off';
            return (
              <button
                key={String(step)}
                type="button"
                onClick={() => commitStopIndex(i)}
                className="h-6 rounded-full text-[10.5px] font-mono font-semibold flex items-center justify-center transition-all cursor-pointer active:scale-95"
                style={{
                  backgroundColor: active
                    ? 'color-mix(in srgb, var(--kova-signal) 22%, transparent)'
                    : 'transparent',
                  color: active ? 'var(--kova-signal)' : 'var(--kova-muted)',
                }}
              >
                {formatRepeatCountLabel(step)}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
