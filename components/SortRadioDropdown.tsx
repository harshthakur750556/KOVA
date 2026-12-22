'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowUpDown, ChevronDown } from 'lucide-react';
import type { PlaylistSortOption } from '@/lib/playlist-filters';

export interface SortRadioOption {
  value: PlaylistSortOption;
  label: string;
  hint: string;
}

export const PLAYLIST_SORT_OPTIONS: SortRadioOption[] = [
  { value: 'date_desc', label: 'Newly Added First', hint: 'Latest songs pinned on top' },
  { value: 'default', label: 'Playlist Order', hint: 'Original synced sequence' },
  { value: 'title_asc', label: 'Title (A–Z)', hint: 'Alphabetical by song' },
  { value: 'title_desc', label: 'Title (Z–A)', hint: 'Reverse alphabetical' },
  { value: 'artist_asc', label: 'Artist (A–Z)', hint: 'Grouped by performer' },
  { value: 'date_asc', label: 'Oldest Added First', hint: 'Earliest additions on top' },
  { value: 'duration_asc', label: 'Shortest First', hint: 'Quickest tracks first' },
  { value: 'duration_desc', label: 'Longest First', hint: 'Extended mixes first' },
];

interface SortRadioDropdownProps {
  value: PlaylistSortOption;
  onChange: (value: PlaylistSortOption) => void;
  testId?: string;
  ariaLabel?: string;
}

export function SortRadioDropdown({
  value,
  onChange,
  testId = 'playlist-sort-dropdown',
  ariaLabel = 'Sort tracks',
}: SortRadioDropdownProps) {
  const [open, setOpen] = useState(false);
  const [alignLeft, setAlignLeft] = useState(true);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const toggleOpen = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next && containerRef.current && typeof window !== 'undefined') {
        const rect = containerRef.current.getBoundingClientRect();
        const menuWidth = Math.min(260, window.innerWidth - 24);
        const spaceOnRight = window.innerWidth - rect.left;
        const spaceOnLeft = rect.right;
        // Prefer aligning left edge with button when it fits on screen; only flip right-aligned when near right edge
        if (spaceOnRight >= menuWidth + 12) {
          setAlignLeft(true);
        } else if (spaceOnLeft >= menuWidth + 12) {
          setAlignLeft(false);
        } else {
          setAlignLeft(rect.left <= window.innerWidth - rect.right);
        }
      }
      return next;
    });
  };

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const activeOption = PLAYLIST_SORT_OPTIONS.find((opt) => opt.value === value) || PLAYLIST_SORT_OPTIONS[0];

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        data-testid={testId}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={toggleOpen}
        className={`h-10 px-3 rounded-xl border inline-flex items-center gap-2 font-mono text-[11px] transition cursor-pointer whitespace-nowrap ${
          open
            ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)]/12 text-[var(--kova-text)] shadow-md'
            : 'border-black/[0.1] dark:border-white/[0.12] bg-white/92 dark:bg-[#14141c]/92 text-[var(--kova-text)] hover:border-[var(--kova-signal)]'
        }`}
      >
        <ArrowUpDown className="w-3.5 h-3.5 text-[var(--kova-signal)] shrink-0" />
        <span className="font-medium">{activeOption.label}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[var(--kova-muted)] transition-transform duration-200 ${
            open ? 'rotate-180 text-[var(--kova-signal)]' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            role="radiogroup"
            aria-label={ariaLabel}
            data-testid={`${testId}-menu`}
            className={`absolute ${alignLeft ? 'left-0' : 'right-0'} mt-2 w-[260px] max-w-[calc(100vw-24px)] rounded-2xl border border-black/[0.12] dark:border-white/[0.14] bg-white/96 dark:bg-[#111118]/96 shadow-[0_20px_50px_rgba(0,0,0,0.22)] dark:shadow-[0_24px_60px_rgba(0,0,0,0.65)] p-2 z-40`}
          >
            <div className="px-2.5 pt-1 pb-2 flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.08] mb-1.5">
              <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-[var(--kova-muted)]">
                Sort Order
              </span>
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-[var(--kova-signal-text)]">
                Radio Select
              </span>
            </div>

            <div className="space-y-0.5">
              {PLAYLIST_SORT_OPTIONS.map((opt) => {
                const selected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    data-testid={`sort-radio-${opt.value}`}
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`w-full px-2.5 py-2 rounded-xl flex items-center gap-3 text-left transition cursor-pointer ${
                      selected
                        ? 'bg-[var(--kova-signal)]/12 text-[var(--kova-text)]'
                        : 'text-[var(--kova-muted)] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-[var(--kova-text)]'
                    }`}
                  >
                    {/* Tactile Radio Circle */}
                    <span
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                        selected
                          ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)]/15'
                          : 'border-[var(--kova-muted)]/50'
                      }`}
                    >
                      {selected && (
                        <motion.span
                          layoutId={`${testId}-radio-dot`}
                          transition={{ type: 'spring', stiffness: 500, damping: 28 }}
                          className="w-2 h-2 rounded-full bg-[var(--kova-signal)]"
                        />
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-xs leading-tight truncate ${
                          selected ? 'font-semibold text-[var(--kova-text)]' : 'font-medium'
                        }`}
                      >
                        {opt.label}
                      </div>
                      <div className="text-[10px] text-[var(--kova-muted)] truncate mt-0.5 leading-tight">
                        {opt.hint}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
