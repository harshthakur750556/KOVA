'use client';

import { useEffect, useRef, useState } from 'react';
import { Infinity as InfinityIcon, Repeat, Repeat1, Sparkles, X } from 'lucide-react';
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

const MODE_OPTIONS: ReadonlyArray<{
  id: RepeatMode;
  label: string;
  sub: string;
}> = [
  { id: 'off', label: 'Off', sub: 'Play once' },
  { id: 'all', label: 'All ∞', sub: 'Loop queue' },
  { id: 'one', label: 'One', sub: 'Loop track' },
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

  useEffect(() => {
    if (!open) setDragging(false);
  }, [open]);

  if (!open) return null;

  const sliderIdx = repeatCountToSliderIndex(count);
  const maxIdx = REPEAT_COUNT_STEPS.length - 1;
  const pct = maxIdx > 0 ? (sliderIdx / maxIdx) * 100 : 100;
  const isInfinite = count === 'infinite';
  const modeIdx = mode === 'off' ? 0 : mode === 'all' ? 1 : 2;
  const remainingFinite =
    mode !== 'off' && count !== 'infinite' ? Math.max(0, count - repeatsDone) : null;

  // Dynamic accent palette reacting to the selected repeat mode
  const accentHex =
    mode === 'off' ? '#9ea3b0' : mode === 'one' ? '#ff784e' : '#c7f249';
  const accentInk = mode === 'one' ? '#2c0b02' : '#181f04';
  const auraColor =
    mode === 'off'
      ? 'rgba(148, 163, 184, 0.16)'
      : mode === 'one'
        ? 'rgba(255, 120, 78, 0.28)'
        : 'rgba(199, 242, 73, 0.25)';

  const statusText = (() => {
    if (mode === 'off') return 'Stops gracefully at end of queue';
    if (mode === 'all') {
      if (isInfinite) return 'Entire queue loops seamlessly forever';
      return remainingFinite !== null
        ? `${remainingFinite} of ${count} queue loops left`
        : `Loops entire queue ${count} times`;
    }
    if (isInfinite) return 'Current track loops endlessly';
    return remainingFinite !== null
      ? `${remainingFinite} of ${count} plays remaining`
      : `Plays this track ${count} times, then advances`;
  })();

  const handleSliderChange = (rawValue: string | number) => {
    const nextCount = sliderIndexToRepeatCount(Number(rawValue));
    if (mode === 'off') {
      onChangeMode('one');
    }
    onChangeCount(nextCount);
  };

  const alignClass = align === 'center' ? 'left-1/2 -translate-x-1/2' : 'right-0';

  const trackGradient =
    mode === 'off'
      ? 'linear-gradient(90deg, rgba(255,255,255,0.28), rgba(255,255,255,0.42))'
      : mode === 'one'
        ? 'linear-gradient(90deg, #ff9966, #ff784e, #ff5370, #ff9966)'
        : 'linear-gradient(90deg, #a7e636, #d4f94d, #84f59f, #a7e636)';

  const dotCount = mode !== 'off' && typeof count === 'number' ? Math.min(count, 10) : 0;
  const filledDots =
    dotCount > 0 && typeof count === 'number'
      ? Math.max(0, Math.min(dotCount, Math.round(((count - (remainingFinite ?? count)) / count) * dotCount)))
      : 0;

  return (
    <div
      ref={boxRef}
      role="dialog"
      aria-label="Repeat mode and count"
      data-testid="repeat-control-popover"
      onClick={(e) => e.stopPropagation()}
      className={`kova-repeat-sheet absolute bottom-full mb-3.5 ${alignClass} z-50 w-[308px] max-w-[calc(100vw-1.5rem)] rounded-[28px] border border-white/15 bg-[#101116]/95 backdrop-blur-xl p-4 shadow-[0_24px_64px_rgba(0,0,0,0.72),0_0_0_1px_rgba(255,255,255,0.04)_inset] text-[#f5f4f0] overflow-hidden`}
    >
      {/* Ambient reactive radial aura */}
      <div
        aria-hidden="true"
        className="kova-repeat-aura pointer-events-none absolute -top-12 -right-8 w-44 h-44 rounded-full blur-3xl transition-colors duration-500"
        style={{ background: auraColor }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 -left-10 w-36 h-36 rounded-full blur-3xl opacity-50 transition-colors duration-500"
        style={{
          background:
            mode === 'one'
              ? 'rgba(194, 178, 255, 0.22)'
              : mode === 'all'
                ? 'rgba(255, 120, 78, 0.16)'
                : 'rgba(100, 116, 139, 0.1)',
        }}
      />

      {/* Header */}
      <div className="relative flex items-center justify-between gap-2 mb-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="w-8 h-8 rounded-2xl flex items-center justify-center shrink-0 transition-all duration-300 shadow-inner"
            style={{
              background: mode === 'off' ? 'rgba(255,255,255,0.08)' : accentHex,
              color: mode === 'off' ? '#d4d4da' : accentInk,
              boxShadow: mode === 'off' ? 'none' : `0 0 18px ${auraColor}`,
            }}
          >
            {mode === 'one' ? (
              <Repeat1 className="w-4 h-4" />
            ) : isInfinite && mode !== 'off' ? (
              <InfinityIcon className="w-4 h-4" />
            ) : (
              <Repeat className="w-4 h-4" />
            )}
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold tracking-tight text-white leading-tight flex items-center gap-1.5">
              Repeat Studio
              {mode !== 'off' && isInfinite && (
                <Sparkles className="w-3 h-3 shrink-0" style={{ color: accentHex }} />
              )}
            </p>
            <p className="text-[10.5px] text-[#a7a8b3] leading-tight mt-0.5 truncate">
              {statusText}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close repeat controls"
          className="w-7 h-7 rounded-full flex items-center justify-center text-[#9e9fa8] hover:text-white hover:bg-white/12 active:scale-90 transition cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Sliding Segmented Mode Selector */}
      <div className="relative grid grid-cols-3 p-1 rounded-full bg-white/[0.06] border border-white/[0.08] mb-4">
        <span
          aria-hidden="true"
          className="absolute top-1 bottom-1 left-1 rounded-full transition-all duration-300"
          style={{
            width: 'calc((100% - 8px) / 3)',
            transform: `translateX(${modeIdx * 100}%)`,
            transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
            background: mode === 'off' ? 'rgba(255,255,255,0.16)' : accentHex,
            boxShadow: mode === 'off' ? 'none' : `0 4px 18px ${auraColor}`,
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
              className="relative z-10 h-9 rounded-full flex items-center justify-center text-[11.5px] font-bold tracking-tight transition-colors duration-200 cursor-pointer"
              style={{
                color: active ? (opt.id === 'off' ? '#ffffff' : accentInk) : '#c8c9d1',
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Sculpted Hero Readout Card */}
      <div
        className={`relative rounded-[20px] border border-white/[0.08] bg-gradient-to-br from-white/[0.07] to-white/[0.02] px-4 py-3 mb-4 transition-opacity duration-300 ${
          mode === 'off' ? 'opacity-50' : 'opacity-100'
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#9b9ca6]">
              Cycle Count
            </p>
            <p className="text-[11px] text-[#cfd0d8] mt-0.5">
              {mode === 'off'
                ? 'Drag slider to activate'
                : isInfinite
                  ? 'Endless loop mode'
                  : count === 1
                    ? 'Repeat once'
                    : `Repeat ${count} times`}
            </p>
          </div>
          <div className="relative flex items-center justify-center min-w-[68px] h-12 rounded-2xl border border-white/10 bg-black/35 px-3 overflow-hidden">
            <span
              aria-hidden="true"
              className="absolute inset-0 opacity-25 transition-colors duration-300"
              style={{
                background: mode === 'off' ? 'transparent' : `radial-gradient(circle at center, ${accentHex}, transparent 72%)`,
              }}
            />
            <span
              key={`${mode}-${count}`}
              className="kova-repeat-hero-num relative font-mono font-extrabold leading-none flex items-center justify-center"
              style={{
                color: mode === 'off' ? '#9fa2ad' : accentHex,
                fontSize: isInfinite ? '28px' : '22px',
              }}
            >
              {isInfinite ? (
                <InfinityIcon className="w-7 h-7 stroke-[2.6]" />
              ) : (
                `${count}×`
              )}
            </span>
          </div>
        </div>

        {/* Finite repeat progress dots */}
        {dotCount > 0 && (
          <div className="flex items-center gap-1 mt-2.5" aria-hidden="true">
            {Array.from({ length: dotCount }).map((_, i) => (
              <span
                key={i}
                className="h-1 flex-1 rounded-full transition-all duration-300"
                style={{
                  background: i < filledDots ? accentHex : 'rgba(255,255,255,0.12)',
                  opacity: i < filledDots ? 1 : 0.7,
                }}
              />
            ))}
          </div>
        )}
      </div>

      {/* Bespoke Magnetic Detent Slider */}
      <div className="relative px-1">
        <div className="relative h-10 flex items-center select-none">
          {/* Outer recessed groove */}
          <div className="absolute inset-x-0 h-3 rounded-full bg-white/[0.08] border border-white/[0.08] shadow-[inset_0_1px_4px_rgba(0,0,0,0.55)] overflow-hidden">
            {/* Active gradient fill */}
            <div
              className={`h-full rounded-full transition-all ${
                dragging ? 'duration-75' : 'duration-300'
              } ${isInfinite && mode !== 'off' ? 'kova-repeat-fill-inf' : ''}`}
              style={{
                width: `${Math.max(4, pct)}%`,
                backgroundImage: trackGradient,
                transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />
          </div>

          {/* Magnetic detent pips along the track */}
          <div className="absolute inset-x-[10px] flex items-center justify-between pointer-events-none">
            {REPEAT_COUNT_STEPS.map((step, i) => {
              const reached = i <= sliderIdx && mode !== 'off';
              return (
                <span
                  key={String(step)}
                  className="w-1.5 h-1.5 rounded-full transition-all duration-200"
                  style={{
                    background: reached ? 'rgba(18,20,10,0.55)' : 'rgba(255,255,255,0.28)',
                    transform: i === sliderIdx ? 'scale(0)' : 'scale(1)',
                  }}
                />
              );
            })}
          </div>

          {/* Sculpted glowing thumb pill */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 flex items-center justify-center rounded-full border-2 border-white/95 transition-all ${
              dragging ? 'duration-75 scale-115' : 'duration-300 scale-100'
            }`}
            style={{
              left: `calc(11px + (100% - 22px) * ${pct / 100})`,
              width: dragging ? '28px' : '24px',
              height: dragging ? '28px' : '24px',
              background: mode === 'off' ? '#d4d6de' : accentHex,
              boxShadow:
                mode === 'off'
                  ? '0 4px 12px rgba(0,0,0,0.45)'
                  : `0 0 ${dragging ? '22px' : '14px'} ${auraColor}, 0 4px 14px rgba(0,0,0,0.5)`,
              transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            {/* Floating live readout tooltip while dragging */}
            {dragging && (
              <span
                className="absolute -top-8 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold shadow-lg whitespace-nowrap"
                style={{ background: accentHex, color: accentInk }}
              >
                {isInfinite ? '∞' : `${count}x`}
              </span>
            )}
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ background: mode === 'off' ? '#2c303a' : accentInk }}
            />
          </div>

          {/* Accessible native range input overlay for silky pointer/touch/keyboard dragging */}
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
            className="relative z-10 w-full h-10 opacity-0 cursor-grab active:cursor-grabbing"
          />
        </div>

        {/* Tappable detent stop pills: 1x, 3x, 5x, 10x, 15x, ∞ */}
        <div className="grid grid-cols-6 gap-1 mt-1">
          {REPEAT_COUNT_STEPS.map((step) => {
            const active = count === step && mode !== 'off';
            return (
              <button
                key={String(step)}
                type="button"
                onClick={() => handleSliderChange(repeatCountToSliderIndex(step))}
                className="h-7 rounded-full text-[10.5px] font-mono font-bold flex items-center justify-center transition-all duration-200 active:scale-90 cursor-pointer border"
                style={{
                  background: active ? `${accentHex}26` : 'rgba(255,255,255,0.03)',
                  borderColor: active ? `${accentHex}88` : 'rgba(255,255,255,0.06)',
                  color: active ? accentHex : '#9f9fa9',
                  transform: active ? 'translateY(-1px)' : 'translateY(0)',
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
