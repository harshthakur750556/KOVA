import * as React from 'react';
const MOBILE_BREAKPOINT = 768;
function subscribe(cb: () => void) { const m = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); }
export function useIsMobile() { return React.useSyncExternalStore(subscribe, () => window.innerWidth < MOBILE_BREAKPOINT, () => false); }
