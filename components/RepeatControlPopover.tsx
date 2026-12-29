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
  const [dragging, setDragging] = useState(false);

  // Delay outside-click registration briefly so releasing a 2-second hold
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
    if (!open) setDragging(false);
  }, [open]);

  if (!open) return null;

  const sliderIdx = repeatCountToSliderIndex(count);
  const maxIdx = REPEAT_COUNT_STEPS.length - 1;
  const fraction = maxIdx > 0 ? sliderIdx / maxIdx : 1;
  const isInfinite = count === 'infinite';
  const modeIdx = mode === 'off' ? 0 : mode === 'all' ? 1 : 2;
  const remainingFinite =
    mode !== 'off' && count !== 'infinite' ? Math.max(0, count - repeatsDone) : null;

  const handleSliderChange = (rawValue: string | number) => {
    const nextCount = sliderIndexToRepeatCount(Number(rawValue));
    if (mode === 'off') {
      onChangeMode('one');
    }
    onChangeCount(nextCount);
  };

  const alignClass = align === 'center' ? 'left-1/2 -translate-x-1/2' : 'right-0';

  const statusText = (() => {
    if (mode === 'off') return 'Off';
    if (mode === 'all') {
      return isInfinite ? 'Queue · ∞' : `Queue · ${remainingFinite ?? count}/${count}`;
    }
    return isInfinite ? 'This song · ∞' : `This song · ${remainingFinite ?? count}/${count}`;
  })();

  return (
    <div
      ref={boxRef}
      role="dialog"
      aria-label="Repeat controls"
      data-testid="repeat-control-popover"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className={`kova-repeat-sheet absolute bottom-full mb-3 ${alignClass} z-50 w-[296px] max-w-[calc(100vw-1.5rem)] rounded-[28px] border border-[#e6e4ec] bg-[#f7f6fa] p-4 text-[#23212c] shadow-[0_18px_48px_rgba(10,10,18,0.28)]`}
    >
      {/* Minimal Header */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-baseline gap-2 min-w-0">
          <span className="text-[13px] font-semibold tracking-tight text-[#23212c]">
            Repeat
          </span>
          <span className="text-[11px] font-medium text-[#7c788a] tabular-nums truncate">
            {statusText}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close repeat controls"
          className="w-7 h-7 rounded-full flex items-center justify-center text-[#7c788a] hover:text-[#23212c] hover:bg-black/[0.06] active:scale-95 transition cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Minimal Flat Mode Switcher */}
      <div className="relative grid grid-cols-3 p-1 rounded-full bg-[#eceaf2] mb-3.5">
        <span
          aria-hidden="true"
          className="absolute top-1 bottom-1 left-1 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.08)] transition-transform duration-250"
          style={{
            width: 'calc((100% - 8px) / 3)',
            transform: `translateX(${modeIdx * 100}%)`,
            transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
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
                    ? '#23212c'
                    : '#6c47d6'
                  : '#6f6b7e',
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Minimal Capsule Slider matching user reference (white pill + matte lavender fill + detent dots + white circle thumb) */}
      <div className="relative select-none">
        <div
          className="relative h-[48px] rounded-full bg-white p-[5px] shadow-[0_2px_10px_rgba(24,20,40,0.08),inset_0_0_0_1px_rgba(28,24,46,0.05)] flex items-center"
        >
          <div className="relative w-full h-full rounded-full overflow-hidden">
            {/* Matte Lavender Fill Pill wrapping from left edge through the white thumb */}
            <div
              className={`absolute top-0 bottom-0 left-0 rounded-full transition-[width,background-color] ${
                dragging ? 'duration-75' : 'duration-200'
              }`}
              style={{
                width: `calc(38px + (100% - 38px) * ${fraction})`,
                backgroundColor: mode === 'off' ? '#d4d1dc' : '#9c76f7',
                transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />

            {/* Subtle Translucent Circular Detent Dots across the pill track */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-[19px] right-[19px] flex items-center justify-between"
            >
              {REPEAT_COUNT_STEPS.map((step, i) => {
                const insideFill = i <= sliderIdx;
                const isSelected = i === sliderIdx;
                return (
                  <span
                    key={String(step)}
                    className="w-2.5 h-2.5 rounded-full transition-opacity duration-150"
                    style={{
                      backgroundColor: insideFill
                        ? 'rgba(255, 255, 255, 0.42)'
                        : 'rgba(124, 118, 140, 0.22)',
                      opacity: isSelected ? 0 : 1,
                    }}
                  />
                );
              })}
            </div>

            {/* Solid White Circular Thumb Knob nestled inside the right end of the fill */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute top-1/2 -translate-y-1/2 w-[30px] h-[30px] rounded-full bg-white shadow-[0_1px_4px_rgba(24,20,40,0.16)] flex items-center justify-center transition-[left,transform] ${
                dragging ? 'duration-75 scale-105' : 'duration-200 scale-100'
              }`}
              style={{
                left: `calc(4px + (100% - 38px) * ${fraction})`,
                transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <span className="text-[9.5px] font-bold font-mono text-[#52496b] leading-none">
                {isInfinite ? <InfinityIcon className="w-3.5 h-3.5 stroke-[2.4]" /> : `${count}x`}
              </span>
            </div>

            {/* Accessible Range Input Overlay */}
            <input
              type="range"
              min={0}
              max={maxIdx}
              step={1}
              value={sliderIdx}
              onChange={(e) => handleSliderChange(e.target.value)}
              onPointerDown={() => setDragging(true)}
              onPointerUp={() => setDragging(false)}
              onPointerCancel={() => setDragging(false)}
              onBlur={() => setDragging(false)}
              onTouchStart={() => setDragging(true)}
              onTouchEnd={() => setDragging(false)}
              aria-label="Repeat count slider"
              className="relative z-10 w-full h-full opacity-0 cursor-grab active:cursor-grabbing"
            />
          </div>
        </div>

        {/* Clean Minimal Stop Labels below the capsule */}
        <div className="grid grid-cols-6 gap-1 mt-2 px-1">
          {REPEAT_COUNT_STEPS.map((step) => {
            const active = count === step && mode !== 'off';
            return (
              <button
                key={String(step)}
                type="button"
                onClick={() => handleSliderChange(repeatCountToSliderIndex(step))}
                className="h-6 rounded-full text-[10.5px] font-mono font-semibold flex items-center justify-center transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? '#ece6fb' : 'transparent',
                  color: active ? '#6c47d6' : '#7c788a',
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
