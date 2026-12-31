'use client';

import React, { useEffect, useRef, useState } from 'react';

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

interface DecipherTextProps {
  text: string;
  /** Change to re-trigger the decipher reveal (defaults to text itself). */
  triggerKey?: string | number;
  /** Total reveal duration in ms (slow, calm, readable left-to-right reveal). */
  durationMs?: number;
  /** When false, renders final text statically with zero timers. */
  enabled?: boolean;
  className?: string;
  as?: 'span' | 'h3' | 'p' | 'div';
}

/**
 * Calm, battery-friendly decipher reveal animation.
 * - Uses a throttled 74ms interval instead of a 60–120fps rAF loop.
 * - Marks itself with data-decipher-managed so GlobalDecipherEngine never double-scrambles it.
 * - Zero idle timers; respects prefers-reduced-motion.
 */
export function DecipherText({
  text,
  triggerKey,
  durationMs = 1050,
  enabled = true,
  className,
  as: Tag = 'span',
}: DecipherTextProps) {
  const [display, setDisplay] = useState(text);
  const timerRef = useRef<number | null>(null);
  const activeKey = triggerKey !== undefined ? `${triggerKey}|${text}` : text;

  useEffect(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }

    if (!text) {
      setDisplay('');
      return;
    }

    const reduced =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    if (!enabled || reduced || durationMs <= 0) {
      setDisplay(text);
      return;
    }

    const chars = Array.from(text);
    const len = chars.length;
    const startTime = performance.now();
    const tickMs = 74;

    const renderStep = () => {
      const elapsed = performance.now() - startTime;
      const progress = Math.min(1, elapsed / durationMs);

      if (progress >= 1) {
        setDisplay(text);
        if (timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        return;
      }

      const resolvedCount = Math.floor(progress * len * 1.04);
      const stepSeed = Math.floor(elapsed / tickMs);
      let out = '';
      for (let i = 0; i < len; i += 1) {
        const ch = chars[i];
        if (i < resolvedCount || !/[a-zA-Z0-9]/.test(ch)) {
          out += ch;
        } else {
          const g = GLYPHS[(i * 7 + stepSeed * 5 + (i % 3)) % GLYPHS.length];
          out += ch === ch.toLowerCase() && /[a-z]/.test(ch) ? g.toLowerCase() : g;
        }
      }
      setDisplay(out);
    };

    renderStep();
    timerRef.current = window.setInterval(renderStep, tickMs);

    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [text, activeKey, durationMs, enabled]);

  return (
    <Tag data-decipher-managed="true" className={className}>
      {display}
    </Tag>
  );
}

export default DecipherText;
