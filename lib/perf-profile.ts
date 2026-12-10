/**
 * Adaptive performance profile for KOVA.
 *
 * Low-end machines (weak CPUs, <=4GB RAM, data-saver, reduced-motion users) get a
 * cheaper rendering path: no WebGL backdrop, no backdrop-filter compositing, lower
 * canvas frame rates, fewer particles and shorter CSS animations. Everything is
 * expressed as a `data-kova-perf` attribute on <html> so CSS can opt in without JS.
 */

export type PerfTier = 'low' | 'mid' | 'high';

export const PERF_ATTR = 'data-kova-perf';

type NavigatorWithHints = Navigator & {
  deviceMemory?: number;
  hardwareConcurrency?: number;
  connection?: { saveData?: boolean; effectiveType?: string };
};

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Heuristic device tier. Cheap, synchronous, called once before first paint. */
export function detectPerfTier(): PerfTier {
  if (typeof window === 'undefined') return 'high';
  const nav = navigator as NavigatorWithHints;

  if (prefersReducedMotion()) return 'low';

  const conn = nav.connection;
  if (conn?.saveData) return 'low';
  if (conn?.effectiveType === 'slow-2g' || conn?.effectiveType === '2g') return 'low';

  const cores = nav.hardwareConcurrency || 4;
  const memory = nav.deviceMemory || 4;

  let score = 0;
  if (memory <= 2) score += 3;
  else if (memory <= 4) score += 2;
  else if (memory <= 8) score += 1;

  if (cores <= 2) score += 3;
  else if (cores <= 4) score += 2;
  else if (cores <= 6) score += 1;

  // Narrow viewports are usually phones: budget is tighter there.
  if (window.innerWidth <= 480) score += 1;

  if (score >= 4) return 'low';
  if (score >= 2) return 'mid';
  return 'high';
}

export function applyPerfTier(tier: PerfTier = detectPerfTier()): PerfTier {
  if (typeof document === 'undefined') return tier;
  document.documentElement.setAttribute(PERF_ATTR, tier);
  return tier;
}

export function getPerfTier(): PerfTier {
  if (typeof document === 'undefined') return 'high';
  const attr = document.documentElement.getAttribute(PERF_ATTR);
  return attr === 'low' || attr === 'mid' || attr === 'high' ? attr : 'high';
}

export function isLowEnd(): boolean {
  return getPerfTier() === 'low';
}

/**
 * Blocking bootstrap executed in <head>. Runs before first paint so the glass
 * fallback and animation budget are already decided — no flash, no reflow.
 */
export const PERF_BOOTSTRAP_SCRIPT = `(function(){try{
var o=localStorage.getItem('kova_perf');
if(o==='low'||o==='mid'||o==='high'){document.documentElement.setAttribute('${PERF_ATTR}',o);return;}
var n=navigator||{},c=n.connection||{},m=n.deviceMemory||4,h=n.hardwareConcurrency||4,s=0;
if(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches){s=99}
if(c.saveData||c.effectiveType==='slow-2g'||c.effectiveType==='2g'){s+=3}
if(m<=2){s+=3}else if(m<=4){s+=2}else if(m<=8){s+=1}
if(h<=2){s+=3}else if(h<=4){s+=2}else if(h<=6){s+=1}
if(window.innerWidth<=480){s+=1}
var t=s>=4?'low':(s>=2?'mid':'high');
document.documentElement.setAttribute('${PERF_ATTR}',t);
}catch(e){document.documentElement.setAttribute('${PERF_ATTR}','high')}})();`;

export interface FrameLoopHandle {
  stop: () => void;
}

export interface FrameLoopOptions {
  /** Target frames per second cap. Values <= 0 mean "every animation frame". */
  fps?: number;
  /** Element used for off-screen pausing. Falls back to the document. */
  element?: Element | null;
  /** Called with the timestamp and the seconds elapsed since the previous frame. */
  onFrame: (now: number, dt: number) => void;
  /** Skip the off-screen observer entirely (for full-viewport layers). */
  ignoreOffscreen?: boolean;
}

/**
 * A single place that owns requestAnimationFrame for decorative canvases.
 * It stops scheduling when the tab is hidden or the element scrolls out of view,
 * and it caps the frame rate so idle animation costs a fraction of a core.
 */
export function startFrameLoop({
  fps = 60,
  element,
  onFrame,
  ignoreOffscreen = false,
}: FrameLoopOptions): FrameLoopHandle {
  let rafId = 0;
  let last = 0;
  let stopped = false;
  let visible = true;
  let onScreen = true;

  const interval = fps > 0 ? 1000 / fps : 0;

  const tick = (now: number) => {
    if (stopped) return;
    if (!visible || !onScreen) {
      rafId = 0;
      return;
    }
    if (interval > 0 && last && now - last < interval) {
      rafId = window.requestAnimationFrame(tick);
      return;
    }
    const dt = last ? Math.min(0.1, Math.max(0.001, (now - last) / 1000)) : 0.016;
    last = now;
    onFrame(now, dt);
    if (stopped) return;
    rafId = window.requestAnimationFrame(tick);
  };

  const start = () => {
    if (stopped || rafId || !visible || !onScreen) return;
    last = 0;
    rafId = window.requestAnimationFrame(tick);
  };

  const onVisibility = () => {
    visible = !document.hidden;
    if (visible) start();
  };

  document.addEventListener('visibilitychange', onVisibility);

  let observer: IntersectionObserver | null = null;
  if (!ignoreOffscreen && element && typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver(
      (entries) => {
        onScreen = entries.some((e) => e.isIntersecting);
        if (onScreen) start();
      },
      { rootMargin: '120px' },
    );
    observer.observe(element);
  }

  start();

  return {
    stop() {
      stopped = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = 0;
      document.removeEventListener('visibilitychange', onVisibility);
      observer?.disconnect();
    },
  };
}
