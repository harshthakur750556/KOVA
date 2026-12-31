'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Track } from '@/lib/types';
import { AlbumArt } from './AlbumArt';
import { DecipherText } from './DecipherText';

export interface GalleryTrackItem<T = Track> {
  key: string;
  track: Track;
  payload: T;
}

interface QueueCoverGallery3DProps<T = Track> {
  items: GalleryTrackItem<T>[];
  activeTrackId?: string | null;
  /** Fixed cover width in px when responsiveWidthPct is not set. */
  size?: number;
  /** Cover height / width ratio (1 = square, 1.34 = tall vertical rectangular poster). */
  aspectRatio?: number;
  /** Responsive cover width as fraction of container width (e.g. 0.66 = ~66% screen width). */
  responsiveWidthPct?: number;
  /** Minimum cover width px when responsiveWidthPct is active. */
  minSize?: number;
  /** Maximum cover width px when responsiveWidthPct is active. */
  maxSize?: number;
  /** Whether to show non-bold deciphering song title & artist directly beneath the centered cover. */
  showCenteredTitle?: boolean;
  /** Enables glossy pure-black obsidian floor reflection + realistic sleeve lighting for hero queue gallery. */
  realisticReflection?: boolean;
  /** Enables subtle live float animation on the currently playing centered sleeve (paused when idle). */
  isPlaying?: boolean;
  /** Set false while hidden/collapsed to skip layout & scroll measurements. */
  isVisible?: boolean;
  ariaLabel?: string;
  testId?: string;
  onSelect: (payload: T) => void;
}

// 2 left + center + 2 right = only 5 mounted GPU texture layers regardless of playlist size (200–2,000+ songs)
const OVERSCAN = 2;

/**
 * Lightweight, virtualized 3D Cover Flow gallery.
 * - Zero song cap: handles full 200–2,000+ track playlists/albums with only 5 DOM nodes mounted.
 * - Mathematically exact horizontal padX positioning (never flex paddingRight collapse or snap-center jump to end).
 * - Opens INSTANTLY with the currently playing song centered at its real index (slide left = earlier, right = upcoming).
 * - Battery-friendly: zero idle rAF loops, zero mix-blend-mode screen, reflections only on nearest 3 covers.
 */
export function QueueCoverGallery3D<T = Track>({
  items,
  activeTrackId = null,
  size = 80,
  aspectRatio = 1,
  responsiveWidthPct,
  minSize = 192,
  maxSize = 286,
  showCenteredTitle = false,
  realisticReflection = false,
  isPlaying = false,
  isVisible = true,
  ariaLabel = 'Queue cover gallery',
  testId = 'queue-cover-gallery-3d',
  onSelect,
}: QueueCoverGallery3DProps<T>) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const sheenRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const shadeRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const rafRef = useRef<number>(0);
  const snapTimerRef = useRef<number | null>(null);
  const lastScrollLeftRef = useRef<number>(0);
  const lastScrollTimeRef = useRef<number>(0);
  const tiltVelocityRef = useRef<number>(0);
  const wasVisibleRef = useRef<boolean>(false);
  const lastTrackIdRef = useRef<string | null>(null);
  const programmaticScrollRef = useRef<boolean>(false);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startScrollLeft: number;
    moved: boolean;
    pointerId: number;
  }>({ active: false, startX: 0, startScrollLeft: 0, moved: false, pointerId: -1 });
  const suppressClickRef = useRef(false);

  const [containerWidth, setContainerWidth] = useState<number>(360);
  const [measuredWidth, setMeasuredWidth] = useState<number>(responsiveWidthPct ? minSize : size);

  useEffect(() => {
    if (!isVisible) return;
    const el = wrapperRef.current;
    if (!el) return;
    const sync = () => {
      const w = el.clientWidth;
      if (w <= 0) return;
      setContainerWidth((prev) => (Math.abs(prev - w) >= 2 ? w : prev));
      if (responsiveWidthPct) {
        const parentH = el.parentElement?.clientHeight || 0;
        const availH =
          parentH > 120
            ? parentH
            : typeof window !== 'undefined'
              ? window.innerHeight * 0.62
              : 460;
        const reservedForTitle = showCenteredTitle ? 98 : 0;
        const reservedForPadding = 32;
        const reflectionMult = realisticReflection ? 1.14 : 1.0;
        const maxCardH = Math.max(120, (availH - reservedForTitle - reservedForPadding - (realisticReflection ? 6 : 0)) / reflectionMult);
        const maxFromHeight = Math.round(maxCardH / Math.max(0.75, Math.min(1.6, aspectRatio)));
        const maxFromWidth = Math.round(Math.min(maxSize, w * responsiveWidthPct));
        const computed = Math.round(Math.max(128, Math.min(maxFromWidth, maxFromHeight)));
        setMeasuredWidth((prev) => (Math.abs(prev - computed) >= 2 ? computed : prev));
      } else {
        setMeasuredWidth(size);
      }
    };
    sync();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    if (el.parentElement) ro.observe(el.parentElement);
    return () => ro.disconnect();
  }, [responsiveWidthPct, minSize, maxSize, size, isVisible, aspectRatio, showCenteredTitle, realisticReflection]);

  const cardWidth = responsiveWidthPct ? measuredWidth : size;
  const cardHeight = Math.round(cardWidth * Math.max(0.75, Math.min(1.6, aspectRatio)));
  const isHeroSize = cardWidth >= 120;
  const useReflection = realisticReflection && isHeroSize;
  const reflectionHeight = useReflection ? Math.round(cardHeight * 0.13) : 0;
  const gap = isHeroSize ? Math.round(cardWidth * 0.06) : Math.round(cardWidth * 0.16);
  const step = cardWidth + gap;
  // Exact explicit padding box inside scroll content so scrollLeft === idx * step ALWAYS centers item idx
  const padX = Math.max(0, Math.round((containerWidth - cardWidth) / 2));

  const activeIdx = useMemo(() => {
    if (!activeTrackId) return 0;
    const found = items.findIndex((item) => item.track.id === activeTrackId);
    return found >= 0 ? found : 0;
  }, [items, activeTrackId]);

  const [windowCenterIdx, setWindowCenterIdx] = useState(activeIdx);
  const [focusedIdx, setFocusedIdx] = useState(activeIdx);

  const windowCenterRef = useRef(activeIdx);
  const focusedRef = useRef(activeIdx);
  const itemCountRef = useRef(items.length);
  itemCountRef.current = items.length;

  const paintTransforms = useCallback((): boolean => {
    const el = scrollerRef.current;
    if (!el) return false;

    const now = performance.now();
    const scrollLeft = el.scrollLeft;
    const dt = Math.max(8, Math.min(64, now - (lastScrollTimeRef.current || now)));
    const dx = scrollLeft - lastScrollLeftRef.current;
    lastScrollLeftRef.current = scrollLeft;
    lastScrollTimeRef.current = now;

    if (Math.abs(dx) > 0.25 && !programmaticScrollRef.current) {
      const instantVel = (dx / dt) * 16;
      tiltVelocityRef.current = tiltVelocityRef.current * 0.5 + instantVel * 0.5;
    } else {
      tiltVelocityRef.current *= 0.72;
      if (Math.abs(tiltVelocityRef.current) < 0.12) {
        tiltVelocityRef.current = 0;
      }
    }

    const sway = isHeroSize ? Math.max(-3.6, Math.min(3.6, -tiltVelocityRef.current * 0.075)) : 0;
    const floatCenter = step > 0 ? scrollLeft / step : 0;
    const maxIdx = Math.max(0, itemCountRef.current - 1);
    const nearest = Math.max(0, Math.min(maxIdx, Math.round(floatCenter)));

    if (nearest !== focusedRef.current) {
      focusedRef.current = nearest;
      setFocusedIdx(nearest);
    }

    if (Math.abs(nearest - windowCenterRef.current) >= 1) {
      windowCenterRef.current = nearest;
      setWindowCenterIdx(nearest);
    }

    const persp = isHeroSize ? 1100 : 720;
    const maxAngle = isHeroSize ? 50 : 44;

    cardRefs.current.forEach((node, idx) => {
      const dist = idx - floatCenter;
      const abs = Math.abs(dist);
      const clamped = Math.max(-2.6, Math.min(2.6, dist));
      const sign = clamped < 0 ? -1 : clamped > 0 ? 1 : 0;

      const rotateY = -sign * Math.min(maxAngle, Math.pow(Math.abs(clamped), 0.78) * (isHeroSize ? 38 : 28));
      const pullX = isHeroSize ? -sign * Math.pow(Math.abs(clamped), 1.12) * (cardWidth * 0.13) : 0;
      const scale = isHeroSize ? 1.0 - Math.min(0.28, abs * 0.13) : 1.08 - Math.min(0.32, abs * 0.14);
      const translateZ = isHeroSize ? 44 - Math.min(180, abs * 78) : 30 - Math.min(90, abs * 34);
      const translateY = isHeroSize ? Math.min(10, abs * 2.6) : Math.min(8, abs * abs * 1.4);
      const rotateZ = sway * Math.max(0.25, 1 - abs * 0.25);
      const opacity = isHeroSize ? Math.max(0.36, 1 - abs * 0.27) : Math.max(0.34, 1 - abs * 0.26);

      node.style.transform = `perspective(${persp}px) translate3d(${pullX.toFixed(1)}px, ${translateY.toFixed(1)}px, ${translateZ.toFixed(1)}px) rotateY(${rotateY.toFixed(1)}deg) rotateZ(${rotateZ.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
      node.style.opacity = opacity.toFixed(3);
      node.style.zIndex = String(Math.round(80 - abs * 14));

      const sheen = sheenRefs.current.get(idx);
      if (sheen) {
        const sheenShift = Math.max(-45, Math.min(45, dist * 38));
        const sheenAlpha = Math.max(0, 0.56 - abs * 0.28);
        sheen.style.transform = `translate3d(${sheenShift.toFixed(1)}%, 0, 0)`;
        sheen.style.opacity = sheenAlpha.toFixed(3);
      }

      const shade = shadeRefs.current.get(idx);
      if (shade) {
        const shadeAlpha = Math.min(0.74, Math.max(0, (abs - 0.16) * 0.36));
        shade.style.opacity = shadeAlpha.toFixed(3);
      }
    });

    return Math.abs(tiltVelocityRef.current) > 0;
  }, [step, isHeroSize, cardWidth]);

  const schedulePaint = useCallback(() => {
    if (rafRef.current) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = 0;
      const stillSettling = paintTransforms();
      if (stillSettling) {
        schedulePaint();
      }
    });
  }, [paintTransforms]);

  // Smooth magnetic snap strictly after user finishes scrolling (never during programmatic opening)
  const handleScroll = useCallback(() => {
    schedulePaint();
    if (programmaticScrollRef.current || dragStateRef.current.active) return;
    if (snapTimerRef.current !== null) window.clearTimeout(snapTimerRef.current);
    snapTimerRef.current = window.setTimeout(() => {
      snapTimerRef.current = null;
      const el = scrollerRef.current;
      if (!el || dragStateRef.current.active || itemCountRef.current === 0) return;
      const maxIdx = Math.max(0, itemCountRef.current - 1);
      const nearest = Math.max(0, Math.min(maxIdx, Math.round(el.scrollLeft / step)));
      const targetLeft = nearest * step;
      if (Math.abs(el.scrollLeft - targetLeft) > 2) {
        el.scrollTo({ left: targetLeft, behavior: 'smooth' });
      }
    }, 120);
  }, [schedulePaint, step]);

  useEffect(() => {
    if (!isVisible) return;
    paintTransforms();
  }, [isVisible, windowCenterIdx, items.length, cardWidth, cardHeight, padX, paintTransforms]);

  // Center on the currently playing song INSTANTLY when opening/switching list, smoothly when song changes while open
  useLayoutEffect(() => {
    if (!isVisible || items.length === 0) {
      wasVisibleRef.current = false;
      return;
    }
    const el = scrollerRef.current;
    if (!el) return;

    const justOpened = !wasVisibleRef.current;
    const clampedActive = Math.max(0, Math.min(items.length - 1, activeIdx));
    const targetLeft = clampedActive * step;
    const trackChangedWhileOpen =
      !justOpened && lastTrackIdRef.current !== null && lastTrackIdRef.current !== (activeTrackId ?? null);

    wasVisibleRef.current = true;
    lastTrackIdRef.current = activeTrackId ?? null;

    windowCenterRef.current = clampedActive;
    focusedRef.current = clampedActive;
    setWindowCenterIdx(clampedActive);
    setFocusedIdx(clampedActive);

    programmaticScrollRef.current = true;
    tiltVelocityRef.current = 0;

    if (trackChangedWhileOpen) {
      el.scrollTo({ left: targetLeft, behavior: 'smooth' });
      const settle = window.setTimeout(() => {
        programmaticScrollRef.current = false;
        lastScrollLeftRef.current = el.scrollLeft;
        paintTransforms();
      }, 320);
      return () => window.clearTimeout(settle);
    }

    // Opening / resizing / switching tab: set scrollLeft directly to exact center index (ZERO jump to end!)
    el.scrollLeft = targetLeft;
    lastScrollLeftRef.current = targetLeft;
    paintTransforms();

    const raf = window.requestAnimationFrame(() => {
      if (scrollerRef.current) {
        scrollerRef.current.scrollLeft = targetLeft;
        lastScrollLeftRef.current = targetLeft;
      }
      paintTransforms();
      programmaticScrollRef.current = false;
    });
    return () => {
      window.cancelAnimationFrame(raf);
      programmaticScrollRef.current = false;
    };
  }, [isVisible, activeIdx, activeTrackId, items.length, step, containerWidth, paintTransforms]);

  useEffect(() => {
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      if (snapTimerRef.current !== null) window.clearTimeout(snapTimerRef.current);
    };
  }, []);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const el = scrollerRef.current;
    if (!el) return;
    if (snapTimerRef.current !== null) {
      window.clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
    }
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
      moved: false,
      pointerId: e.pointerId,
    };
    suppressClickRef.current = false;
  }, []);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const ds = dragStateRef.current;
      if (!ds.active || e.pointerType === 'touch') return;
      const el = scrollerRef.current;
      if (!el) return;
      const dx = e.clientX - ds.startX;
      if (!ds.moved && Math.abs(dx) > 5) {
        ds.moved = true;
        suppressClickRef.current = true;
        try {
          el.setPointerCapture(ds.pointerId);
        } catch {
          /* ignore */
        }
      }
      if (ds.moved) {
        el.scrollLeft = ds.startScrollLeft - dx;
        schedulePaint();
      }
    },
    [schedulePaint],
  );

  const finishDrag = useCallback(() => {
    const ds = dragStateRef.current;
    if (!ds.active) return;
    const el = scrollerRef.current;
    ds.active = false;
    if (ds.moved && el) {
      const maxIdx = Math.max(0, itemCountRef.current - 1);
      const nearest = Math.max(0, Math.min(maxIdx, Math.round(el.scrollLeft / step)));
      el.scrollTo({ left: nearest * step, behavior: 'smooth' });
      schedulePaint();
      try {
        el.releasePointerCapture(ds.pointerId);
      } catch {
        /* ignore */
      }
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 60);
    }
    ds.moved = false;
  }, [step, schedulePaint]);

  const handleCardClick = useCallback(
    (idx: number, payload: T) => {
      if (suppressClickRef.current) return;
      const el = scrollerRef.current;
      if (el) {
        el.scrollTo({ left: idx * step, behavior: 'smooth' });
        schedulePaint();
      }
      onSelect(payload);
    },
    [onSelect, step, schedulePaint],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const el = scrollerRef.current;
      if (!el || items.length === 0) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        const next = Math.min(items.length - 1, focusedRef.current + 1);
        el.scrollTo({ left: next * step, behavior: 'smooth' });
        schedulePaint();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const prev = Math.max(0, focusedRef.current - 1);
        el.scrollTo({ left: prev * step, behavior: 'smooth' });
        schedulePaint();
      } else if (e.key === 'Enter' || e.key === ' ') {
        const current = items[focusedRef.current];
        if (current) {
          e.preventDefault();
          onSelect(current.payload);
        }
      }
    },
    [items, onSelect, step, schedulePaint],
  );

  if (items.length === 0) {
    return (
      <div className="py-10 text-center text-[13px] text-[#7c7c85] font-normal">
        No songs in this list.
      </div>
    );
  }

  const startIdx = Math.max(0, windowCenterIdx - OVERSCAN);
  const endIdx = Math.min(items.length - 1, windowCenterIdx + OVERSCAN);
  const trackWidth = (items.length - 1) * step + cardWidth + padX * 2;
  const reflectionGap = useReflection ? 6 : 0;
  const totalCardHeight = cardHeight + reflectionGap + reflectionHeight;
  const stageHeight = isHeroSize
    ? totalCardHeight + 28
    : Math.round(cardHeight * 1.1) + 28;
  const topOffset = Math.max(12, Math.round((stageHeight - totalCardHeight) / 2));
  const radius = isHeroSize ? 16 : cardWidth >= 100 ? 15 : 14;
  const focusedItem = items[Math.max(0, Math.min(items.length - 1, focusedIdx))] ?? items[0];

  return (
    <div
      ref={wrapperRef}
      className="w-full select-none flex flex-col items-center justify-center shrink-0"
      data-testid={testId}
    >
      <div
        ref={scrollerRef}
        role="list"
        tabIndex={0}
        aria-label={ariaLabel}
        onScroll={handleScroll}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onKeyDown={handleKeyDown}
        className="kp-gallery-3d relative w-full shrink-0 overflow-x-auto overflow-y-hidden cursor-grab active:cursor-grabbing focus:outline-none"
        style={{
          height: `${stageHeight}px`,
          WebkitOverflowScrolling: 'touch',
        }}
      >
        <div
          className="relative"
          style={{
            width: `${trackWidth}px`,
            height: `${stageHeight}px`,
          }}
        >
          {Array.from({ length: endIdx - startIdx + 1 }, (_, offset) => {
            const idx = startIdx + offset;
            const item = items[idx];
            const isPlayingItem = activeTrackId === item.track.id;
            const isNearCenter = Math.abs(idx - windowCenterIdx) <= 1;
            const shouldFloat = isHeroSize && isPlayingItem && isPlaying && isVisible;
            return (
              <div
                key={item.key}
                ref={(node) => {
                  if (node) cardRefs.current.set(idx, node);
                  else cardRefs.current.delete(idx);
                }}
                className="absolute will-change-transform"
                style={{
                  top: `${topOffset}px`,
                  left: `${padX + idx * step}px`,
                  width: `${cardWidth}px`,
                  height: `${totalCardHeight}px`,
                  transformOrigin: `50% ${Math.round(cardHeight * 0.5)}px`,
                }}
              >
                <div
                  className={shouldFloat ? 'kp-cover-playing-float' : undefined}
                  style={{ width: `${cardWidth}px`, height: `${cardHeight}px` }}
                >
                  <button
                    type="button"
                    role="listitem"
                    aria-label={item.track.title}
                    aria-current={isPlayingItem ? 'true' : undefined}
                    onClick={() => handleCardClick(idx, item.payload)}
                    className={`relative block w-full h-full overflow-hidden bg-black cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--kova-signal)] ${
                      isPlayingItem
                        ? 'ring-1 ring-white/35'
                        : 'border border-white/10'
                    }`}
                    style={{
                      borderRadius: `${radius}px`,
                      boxShadow: isHeroSize
                        ? 'inset 0 1px 0 rgba(255,255,255,0.2), inset 0 -1px 0 rgba(0,0,0,0.85)'
                        : undefined,
                    }}
                  >
                    <AlbumArt
                      src={item.track.coverUrl}
                      alt={item.track.title}
                      sizes={`${Math.round(Math.max(cardWidth, cardHeight) * 1.05)}px`}
                    />

                    {/* Lightweight normal-blend glossy specular sheen */}
                    {isHeroSize && isNearCenter && (
                      <div
                        aria-hidden="true"
                        ref={(node) => {
                          if (node) sheenRefs.current.set(idx, node);
                          else sheenRefs.current.delete(idx);
                        }}
                        className="kp-cover-sheen"
                      />
                    )}

                    {/* Pure black studio shadow on turned side posters */}
                    <div
                      aria-hidden="true"
                      ref={(node) => {
                        if (node) shadeRefs.current.set(idx, node);
                        else shadeRefs.current.delete(idx);
                      }}
                      className="kp-cover-shade"
                      style={{ opacity: 0 }}
                    />
                  </button>
                </div>

                {/* Pure-black glass reflection mounted only for nearest 3 posters to halve texture cost */}
                {useReflection && isNearCenter && (
                  <div
                    aria-hidden="true"
                    className="kp-cover-reflection"
                    style={{
                      top: `${cardHeight + reflectionGap}px`,
                      height: `${reflectionHeight}px`,
                      borderRadius: `${radius}px`,
                    }}
                  >
                    <div
                      className="w-full"
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        height: `${cardHeight}px`,
                        transform: 'scaleY(-1)',
                        transformOrigin: '50% 50%',
                      }}
                    >
                      <AlbumArt
                        src={item.track.coverUrl}
                        alt=""
                        sizes={`${Math.round(cardWidth * 0.6)}px`}
                      />
                    </div>
                    <div className="kp-cover-reflection-fade" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {showCenteredTitle && focusedItem && (
        <div
          data-testid="full-gallery-active-title"
          className="w-full shrink-0 mt-2 px-6 pb-2 text-center flex flex-col items-center justify-center gap-0.5"
        >
          <DecipherText
            text={focusedItem.track.title}
            triggerKey={focusedItem.key}
            durationMs={1080}
            enabled={isVisible}
            className="text-[19px] sm:text-[21px] font-normal tracking-[0.01em] text-[#ecebe6] truncate max-w-full leading-snug"
          />
          <DecipherText
            text={focusedItem.track.artist}
            triggerKey={focusedItem.key}
            durationMs={880}
            enabled={isVisible}
            className="text-[13px] sm:text-[13.5px] font-normal text-[#8b8b93] truncate max-w-full"
          />
          <span className="mt-1 text-[11px] font-mono font-normal text-[#6f6f77] tabular-nums">
            {Math.max(1, Math.min(items.length, focusedIdx + 1))} / {items.length}
          </span>
        </div>
      )}
    </div>
  );
}

export default QueueCoverGallery3D;
