'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  scale?: number;
  immediate?: boolean;
  as?: 'div' | 'section';
  'data-testid'?: string;
}

export function ScrollReveal({
  children,
  className = '',
  delay = 0,
  y = 18,
  scale = 0.985,
  immediate = false,
  as = 'div',
  'data-testid': testId,
}: ScrollRevealProps) {
  const prefersReduced = useReducedMotion();
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const isShown = immediate || Boolean(prefersReduced) || visible;

  useEffect(() => {
    if (isShown) return;
    const node = ref.current;
    if (!node) return;

    const revealIfInView = () => {
      const rect = node.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      if (rect.top <= vh + 48 && rect.bottom >= -48) {
        setVisible(true);
        return true;
      }
      return false;
    };

    const rafId = window.requestAnimationFrame(() => {
      revealIfInView();
    });

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries, obs) => {
              if (entries.some((entry) => entry.isIntersecting)) {
                setVisible(true);
                obs.disconnect();
              }
            },
            { rootMargin: '60px 0px 60px 0px', threshold: 0.01 },
          )
        : null;

    observer?.observe(node);

    const onScroll = () => {
      if (revealIfInView()) {
        observer?.disconnect();
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('resize', onScroll, { passive: true });

    const safetyTimer = window.setTimeout(() => {
      revealIfInView();
    }, 320);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(safetyTimer);
      observer?.disconnect();
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [isShown]);

  if (prefersReduced) {
    const Plain = as === 'section' ? 'section' : 'div';
    return (
      <Plain className={className} data-testid={testId}>
        {children}
      </Plain>
    );
  }

  const Component = as === 'section' ? motion.section : motion.div;

  return (
    <Component
      ref={ref}
      data-testid={testId}
      className={className}
      initial={{ opacity: 0, y, scale }}
      animate={isShown ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y, scale }}
      transition={{
        duration: 0.42,
        delay,
        ease: [0.16, 1, 0.3, 1],
      }}
    >
      {children}
    </Component>
  );
}
