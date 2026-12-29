'use client';

import { useEffect, useRef } from 'react';
import { Infinity as InfinityIcon, Repeat, Repeat1, X } from 'lucide-react';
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
  /** Optional positioning overrides for desktop vs mobile sheet */
  align?: 'center' | 'right';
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

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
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
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const sliderIdx = repeatCountToSliderIndex(count);
  const remainingFinite =
    mode !== 'off' && count !== 'infinite' ? Math.max(0, count - repeatsDone) : null;

  const statusText = (() => {
    if (mode === 'off') return 'Stops after the queue ends';
    if (mode === 'all') {
      if (count === 'infinite') return 'Loops entire queue infinitely';
      return remainingFinite !== null
        ? `Loops queue ${count}x (${remainingFinite} left)`
        : `Loops entire queue ${count}x`;
    }
    if (count === 'infinite') return 'Repeats this song infinitely';
    return remainingFinite !== null
      ? `Repeats song ${count}x (${remainingFinite} left)`
      : `Repeats this song ${count}x, then advances`;
  })();

  const handleSliderChange = (rawValue: string) => {
    const nextCount = sliderIndexToRepeatCount(Number(rawValue));
    if (mode === 'off') {
      onChangeMode('one');
    }
    onChangeCount(nextCount);
  };

  const alignClass = align === 'center' ? 'left-1/2 -translate-x-1/2' : 'right-0';

  return (
    <div
      ref={boxRef}
      role="dialog"
      aria-label="Repeat mode and count"
      data-testid="repeat-control-popover"
      onClick={(e) => e.stopPropagation()}
      className={`absolute bottom-full mb-3 ${alignClass} z-50 w-[272px] rounded-3xl border border-white/15 bg-[#121318]/95 backdrop-blur-xl p-4 shadow-[0_18px_48px_rgba(0,0,0,0.6)] text-[#f5f4f0]`}
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-full bg-[#e86f3f]/18 text-[#f08b5f] flex items-center justify-center">
            {mode === 'one' ? (
              <Repeat1 className="w-3.5 h-3.5" />
            ) : count === 'infinite' && mode !== 'off' ? (
              <InfinityIcon className="w-3.5 h-3.5" />
            ) : (
              <Repeat className="w-3.5 h-3.5" />
            )}
          </span>
          <div>
            <p className="text-xs font-semibold tracking-wide text-white leading-tight">
              Repeat Mode
            </p>
            <p className="text-[10px] text-[#a2a3aa] leading-tight mt-0.5">
              {statusText}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close repeat controls"
          className="w-7 h-7 rounded-full flex items-center justify-center text-[#a2a3aa] hover:text-white hover:bg-white/10 transition cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Mode Selector Pills */}
      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-full bg-white/[0.06] mb-4">
        {([
          { id: 'off' as const, label: 'Off' },
          { id: 'all' as const, label: 'All ∞' },
          { id: 'one' as const, label: 'One' },
        ]).map((opt) => {
          const active = mode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeMode(opt.id)}
              aria-pressed={active}
              className={`h-8 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                active
                  ? 'bg-[#c7f249] text-[#1f2607] shadow-sm'
                  : 'text-[#d4d4da] hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Repeat Count Slider: 1x, 3x, 5x, 10x, 15x, ∞ */}
      <div className={mode === 'off' ? 'opacity-65 transition-opacity' : 'transition-opacity'}>
        <div className="flex items-center justify-between mb-2 px-0.5">
          <span className="text-[10px] font-medium uppercase tracking-wider text-[#9d9ca3]">
            Repeat Count
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/[0.09] text-[10px] font-mono font-semibold text-[#c7f249]">
            {count === 'infinite' ? (
              <>
                <InfinityIcon className="w-3 h-3" />
                <span>Infinite</span>
              </>
            ) : (
              `${count}x`
            )}
          </span>
        </div>

        <input
          type="range"
          min={0}
          max={REPEAT_COUNT_STEPS.length - 1}
          step={1}
          value={sliderIdx}
          onChange={(e) => handleSliderChange(e.target.value)}
          aria-label="Repeat count slider"
          className="w-full h-2 rounded-full appearance-none bg-white/15 accent-[#c7f249] cursor-pointer"
        />

        <div className="grid grid-cols-6 gap-0.5 mt-2">
          {REPEAT_COUNT_STEPS.map((step) => {
            const active = count === step && mode !== 'off';
            return (
              <button
                key={String(step)}
                type="button"
                onClick={() => handleSliderChange(String(repeatCountToSliderIndex(step)))}
                className={`py-1 rounded-full text-[10px] font-mono font-semibold text-center transition cursor-pointer ${
                  active
                    ? 'bg-[#c7f249]/20 text-[#c7f249]'
                    : 'text-[#a2a3aa] hover:text-white hover:bg-white/[0.07]'
                }`}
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
