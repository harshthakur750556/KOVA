'use client';

import { useEffect, useRef, useState } from 'react';
import { Repeat, Repeat1 } from 'lucide-react';
import {
  formatRepeatBadge,
  type RepeatCount,
  type RepeatMode,
} from '@/lib/repeat-logic';

const HOLD_TO_OPEN_MS = 2000;

interface RepeatHoldButtonProps {
  mode: RepeatMode;
  count: RepeatCount;
  popoverOpen: boolean;
  onTapRepeatOnce: () => void;
  onHoldOpenSlider: () => void;
  onFallbackClick?: () => void;
  supportsSlider: boolean;
  sizeClassName?: string;
  iconClassName?: string;
  activeClassName?: string;
  inactiveClassName?: string;
}

/**
 * Shared Repeat control button:
 * - Short tap: repeats the current song 1 time (or toggles off if already set to 1x One).
 * - Press and hold for 2 seconds: fills a subtle matte lavender ring and opens the Repeat Slider popover.
 */
export function RepeatHoldButton({
  mode,
  count,
  popoverOpen,
  onTapRepeatOnce,
  onHoldOpenSlider,
  onFallbackClick,
  supportsSlider,
  sizeClassName = 'w-10 h-10',
  iconClassName = 'w-[18px] h-[18px]',
  activeClassName = 'text-[#7c58e8] bg-[#9c76f7]/14',
  inactiveClassName = 'text-[#9d9ca3] hover:text-white',
}: RepeatHoldButtonProps) {
  const holdTimerRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);
  const pointerDownRef = useRef(false);
  const [holding, setHolding] = useState(false);

  const clearHold = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    pointerDownRef.current = false;
    setHolding(false);
  };

  useEffect(() => clearHold, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!supportsSlider) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    clearHold();
    longPressedRef.current = false;
    pointerDownRef.current = true;
    setHolding(true);
    holdTimerRef.current = window.setTimeout(() => {
      if (!pointerDownRef.current) return;
      longPressedRef.current = true;
      setHolding(false);
      holdTimerRef.current = null;
      try {
        navigator.vibrate?.(18);
      } catch {
        /* ignore unsupported vibrate */
      }
      onHoldOpenSlider();
    }, HOLD_TO_OPEN_MS);
  };

  const handlePointerUp = () => {
    clearHold();
  };

  const handleClick = () => {
    if (longPressedRef.current) {
      longPressedRef.current = false;
      return;
    }
    if (supportsSlider) {
      onTapRepeatOnce();
    } else if (onFallbackClick) {
      onFallbackClick();
    }
  };

  const badge = formatRepeatBadge(mode, count);

  return (
    <button
      type="button"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onContextMenu={(e) => {
        if (supportsSlider) e.preventDefault();
      }}
      onClick={handleClick}
      aria-label={`Repeat mode: ${mode}. Tap to repeat once, hold 2 seconds for slider.`}
      aria-expanded={popoverOpen}
      title="Tap: repeat song 1× · Hold 2s: open repeat slider"
      className={`relative ${sizeClassName} rounded-full flex items-center justify-center transition cursor-pointer select-none touch-none ${
        mode !== 'off' ? activeClassName : inactiveClassName
      }`}
    >
      {/* Subtle 2-second matte lavender hold progress ring */}
      {holding && (
        <svg
          aria-hidden="true"
          viewBox="0 0 36 36"
          className="pointer-events-none absolute inset-0 w-full h-full -rotate-90"
        >
          <circle
            cx="18"
            cy="18"
            r="16"
            fill="none"
            stroke="rgba(156, 118, 247, 0.25)"
            strokeWidth="2.5"
          />
          <circle
            cx="18"
            cy="18"
            r="16"
            fill="none"
            stroke="#9c76f7"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray="100.53"
            className="kova-repeat-hold-ring"
          />
        </svg>
      )}

      {mode === 'one' ? (
        <Repeat1 className={iconClassName} />
      ) : (
        <Repeat className={iconClassName} />
      )}
      {badge && (
        <span className="absolute -top-0.5 -right-0.5 px-1 min-w-[16px] h-[16px] rounded-full bg-[#9c76f7] text-white text-[8.5px] font-bold font-mono flex items-center justify-center leading-none">
          {badge}
        </span>
      )}
    </button>
  );
}
