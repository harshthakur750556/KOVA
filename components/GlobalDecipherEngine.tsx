'use client';

import { useEffect } from 'react';

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const TICK_MS = 74;
const MAX_CONCURRENT_JOBS = 42;
const SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'SVG',
  'PATH',
  'CIRCLE',
  'RECT',
  'LINE',
  'POLYGON',
  'POLYLINE',
  'TEXTAREA',
  'INPUT',
  'SELECT',
  'OPTION',
  'CODE',
  'PRE',
]);
// Skip pure numeric clocks, timers, percentages, and counters (e.g. "02:14", "1 / 120", "42%")
const PURE_NUMERIC_RE = /^[\d\s:.,/%×+\-–—·()#|]+$/;
const ALPHA_RE = /[a-zA-Z]/;

interface DecipherJob {
  node: Text;
  target: string;
  chars: string[];
  startAt: number;
  durationMs: number;
  lastWritten: string;
}

function shouldSkipElement(el: Element | null): boolean {
  if (!el) return true;
  if (SKIP_TAGS.has(el.tagName)) return true;
  if (el.closest('[data-no-decipher], [data-decipher-managed], [contenteditable="true"], svg, input, textarea, select, [aria-hidden="true"]')) {
    return true;
  }
  return false;
}

function isDecipherableText(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 2) return false;
  if (PURE_NUMERIC_RE.test(trimmed)) return false;
  if (!ALPHA_RE.test(trimmed)) return false;
  return true;
}

function computeDurationMs(text: string, isBrand: boolean): number {
  if (isBrand) return 1180;
  const len = text.trim().length;
  return Math.max(920, Math.min(1280, 880 + len * 10));
}

function buildScrambled(chars: string[], progress: number, stepSeed: number): string {
  const len = chars.length;
  const resolvedCount = Math.floor(progress * len * 1.04);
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
  return out;
}

/**
 * Lightweight, app-wide scroll-aware decipher engine.
 * - Uses ONE shared IntersectionObserver (triggers when text first appears OR scrolls into view).
 * - Uses ONE childList-only MutationObserver (never fires on its own nodeValue writes).
 * - Mutates text nodes directly via a single 74ms interval — ZERO React re-renders, ZERO idle CPU.
 * - Covers header app name ("Ko va"), headings, cards, playlists, buttons, modals, and newly scrolled content.
 */
export function GlobalDecipherEngine() {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const reduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    if (reduced) return;

    const observedElements = new WeakSet<Element>();
    const decipheredTexts = new WeakMap<Text, string>();
    const activeJobs = new Map<Text, DecipherJob>();
    const pendingRoots = new Set<Element>();
    let intervalId: number | null = null;
    let scanTimer: number | null = null;
    let disposed = false;

    const stopLoopIfIdle = () => {
      if (activeJobs.size === 0 && intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    const resolveJob = (node: Text, job: DecipherJob) => {
      if (node.isConnected && node.nodeValue === job.lastWritten) {
        node.nodeValue = job.target;
      }
      activeJobs.delete(node);
    };

    const tick = () => {
      if (disposed) return;
      if (document.hidden) {
        activeJobs.forEach((job, node) => resolveJob(node, job));
        stopLoopIfIdle();
        return;
      }
      const now = performance.now();
      activeJobs.forEach((job, node) => {
        if (!node.isConnected) {
          activeJobs.delete(node);
          return;
        }
        // If React updated this text node externally while we were scrambling, immediately honor React's text
        if (node.nodeValue !== job.lastWritten) {
          const updated = node.nodeValue ?? '';
          if (isDecipherableText(updated) && decipheredTexts.get(node) !== updated) {
            decipheredTexts.set(node, updated);
            job.target = updated;
            job.chars = Array.from(updated);
            job.startAt = now;
            job.durationMs = computeDurationMs(updated, false);
            job.lastWritten = updated;
          } else {
            activeJobs.delete(node);
            return;
          }
        }
        const elapsed = now - job.startAt;
        const progress = Math.min(1, elapsed / job.durationMs);
        if (progress >= 1) {
          resolveJob(node, job);
          return;
        }
        const stepSeed = Math.floor(elapsed / TICK_MS);
        const scrambled = buildScrambled(job.chars, progress, stepSeed);
        job.lastWritten = scrambled;
        node.nodeValue = scrambled;
      });
      stopLoopIfIdle();
    };

    const ensureLoop = () => {
      if (intervalId !== null || activeJobs.size === 0 || disposed) return;
      intervalId = window.setInterval(tick, TICK_MS);
    };

    const startDecipherForElement = (el: Element) => {
      if (disposed || shouldSkipElement(el)) return;
      const isBrand = Boolean(
        el.closest('[data-testid="mobile-brand-wordmark"], [data-testid="brand-wordmark"]'),
      );
      const now = performance.now();

      for (const child of Array.from(el.childNodes)) {
        if (child.nodeType !== Node.TEXT_NODE) continue;
        const textNode = child as Text;
        const raw = textNode.nodeValue ?? '';
        if (!isDecipherableText(raw)) continue;
        if (decipheredTexts.get(textNode) === raw) continue;
        if (activeJobs.has(textNode)) continue;

        // Soft cap keeps mobile scrolling buttery smooth even when revealing giant lists
        if (activeJobs.size >= MAX_CONCURRENT_JOBS) {
          decipheredTexts.set(textNode, raw);
          continue;
        }

        decipheredTexts.set(textNode, raw);
        const chars = Array.from(raw);
        const durationMs = computeDurationMs(raw, isBrand);
        const firstFrame = buildScrambled(chars, 0.02, 0);
        textNode.nodeValue = firstFrame;
        activeJobs.set(textNode, {
          node: textNode,
          target: raw,
          chars,
          startAt: now,
          durationMs,
          lastWritten: firstFrame,
        });
      }
      ensureLoop();
    };

    const io = new IntersectionObserver(
      (entries) => {
        if (disposed) return;
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target;
          io.unobserve(el);
          startDecipherForElement(el);
        }
      },
      {
        root: null,
        threshold: 0.01,
        rootMargin: '0px 0px -8px 0px',
      },
    );

    const registerTextElement = (el: Element) => {
      if (observedElements.has(el) || shouldSkipElement(el)) return;
      let hasDirectText = false;
      for (const child of Array.from(el.childNodes)) {
        if (child.nodeType === Node.TEXT_NODE && isDecipherableText(child.nodeValue ?? '')) {
          hasDirectText = true;
          break;
        }
      }
      if (!hasDirectText) return;
      observedElements.add(el);

      // Immediately decipher header brand lockup ("Ko" + "va") on initial mount
      if (el.closest('[data-testid="mobile-brand-wordmark"], [data-testid="brand-wordmark"]')) {
        startDecipherForElement(el);
        return;
      }
      io.observe(el);
    };

    const scanSubtree = (root: Element) => {
      if (disposed || shouldSkipElement(root)) return;
      registerTextElement(root);
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          const parent = node.parentElement;
          if (!parent || shouldSkipElement(parent)) return NodeFilter.FILTER_REJECT;
          return isDecipherableText(node.nodeValue ?? '')
            ? NodeFilter.FILTER_ACCEPT
            : NodeFilter.FILTER_SKIP;
        },
      });
      let current = walker.nextNode();
      while (current) {
        if (current.parentElement) {
          registerTextElement(current.parentElement);
        }
        current = walker.nextNode();
      }
    };

    const flushPendingRoots = () => {
      scanTimer = null;
      if (disposed) return;
      const roots = Array.from(pendingRoots);
      pendingRoots.clear();
      for (const r of roots) {
        if (r.isConnected) scanSubtree(r);
      }
    };

    // Initial full scan of currently mounted app
    scanSubtree(document.body);

    // Watch only childList additions (NEVER characterData) so our writes never re-trigger the observer
    const mo = new MutationObserver((mutations) => {
      if (disposed) return;
      for (const m of mutations) {
        if (m.type !== 'childList' || m.addedNodes.length === 0) continue;
        for (const n of Array.from(m.addedNodes)) {
          if (n.nodeType === Node.ELEMENT_NODE) {
            pendingRoots.add(n as Element);
          } else if (n.nodeType === Node.TEXT_NODE && n.parentElement) {
            pendingRoots.add(n.parentElement);
          }
        }
      }
      if (pendingRoots.size > 0 && scanTimer === null) {
        scanTimer = window.setTimeout(flushPendingRoots, 110);
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });

    const onVisibility = () => {
      if (document.hidden) {
        activeJobs.forEach((job, node) => resolveJob(node, job));
        stopLoopIfIdle();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      disposed = true;
      mo.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      if (scanTimer !== null) window.clearTimeout(scanTimer);
      activeJobs.forEach((job, node) => resolveJob(node, job));
      stopLoopIfIdle();
    };
  }, []);

  return null;
}

export default GlobalDecipherEngine;
