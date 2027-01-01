'use client';

import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface HomeCategoryShelfProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  testId?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}

export const HomeCategoryShelf = React.memo(function HomeCategoryShelf({
  title,
  subtitle,
  icon,
  testId,
  action,
  children,
}: HomeCategoryShelfProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  const scrollByAmount = (direction: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const distance = Math.max(260, Math.round(el.clientWidth * 0.72));
    el.scrollBy({ left: direction * distance, behavior: 'smooth' });
  };

  return (
    <section
      data-testid={testId}
      className="space-y-3 min-w-0 rounded-[24px] border border-black/[0.07] dark:border-white/[0.10] bg-white/55 dark:bg-white/[0.05] backdrop-blur-2xl p-3.5 sm:p-5 shadow-[0_10px_32px_rgba(15,23,42,0.05)] dark:shadow-[0_16px_42px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.08)]"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {icon && <span className="text-[var(--kova-muted)] shrink-0">{icon}</span>}
            <h2 className="text-[18px] sm:text-[21px] font-bold tracking-tight text-[var(--kova-text)] truncate">
              {title}
            </h2>
          </div>
          {subtitle && (
            <p className="text-xs text-[var(--kova-muted)] mt-0.5 truncate">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {action}
          <div className="hidden sm:flex items-center gap-1">
            <button
              type="button"
              onClick={() => scrollByAmount(-1)}
              aria-label={`Scroll ${title} left`}
              className="w-7 h-7 rounded-full border border-black/[0.08] dark:border-white/[0.14] bg-white/60 dark:bg-white/[0.07] backdrop-blur-xl hover:bg-white/85 dark:hover:bg-white/[0.14] text-[var(--kova-muted)] hover:text-[var(--kova-text)] flex items-center justify-center transition cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => scrollByAmount(1)}
              aria-label={`Scroll ${title} right`}
              className="w-7 h-7 rounded-full border border-black/[0.08] dark:border-white/[0.14] bg-white/60 dark:bg-white/[0.07] backdrop-blur-xl hover:bg-white/85 dark:hover:bg-white/[0.14] text-[var(--kova-muted)] hover:text-[var(--kova-text)] flex items-center justify-center transition cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div
        ref={scrollerRef}
        className="flex gap-2.5 sm:gap-3.5 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-smooth pb-1 -mx-1 px-1"
      >
        {children}
      </div>
    </section>
  );
});
