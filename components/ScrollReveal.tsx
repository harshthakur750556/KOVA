'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

export function useRevealVisible(
  ref: React.RefObject<HTMLElement | null>,
  immediate = false,
): boolean {
  const prefersReduced = useReducedMotion();
  const [visible, setVisible] = useState(false);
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
  }, [isShown, ref]);

  return isShown;
}

type RevealTag = 'div' | 'section' | 'header' | 'article' | 'li';

const MOTION_TAGS = {
  div: motion.div,
  section: motion.section,
  header: motion.header,
  article: motion.article,
  li: motion.li,
} as const;

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  scale?: number;
  immediate?: boolean;
  as?: RevealTag;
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
  const ref = useRef<HTMLElement | null>(null);
  const isShown = useRevealVisible(ref, immediate);

  if (prefersReduced) {
    const PlainTag = as;
    return (
      <PlainTag className={className} data-testid={testId}>
        {children}
      </PlainTag>
    );
  }

  const Component = MOTION_TAGS[as];

  return (
    <Component
      ref={ref as React.Ref<never>}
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

interface RevealItemProps {
  children: React.ReactNode;
  index?: number;
  delay?: number;
  y?: number;
  scale?: number;
  immediate?: boolean;
  as?: RevealTag;
  className?: string;
  'data-testid'?: string;
}

export function RevealItem({
  children,
  index = 0,
  delay,
  y = 12,
  scale = 0.988,
  immediate = false,
  as = 'div',
  className = '',
  'data-testid': testId,
}: RevealItemProps) {
  const prefersReduced = useReducedMotion();
  const ref = useRef<HTMLElement | null>(null);
  const isShown = useRevealVisible(ref, immediate);
  const computedDelay = delay ?? Math.min(Math.max(index, 0) * 0.03, 0.21);

  if (prefersReduced) {
    const PlainTag = as;
    return (
      <PlainTag className={className} data-testid={testId}>
        {children}
      </PlainTag>
    );
  }

  const MotionTag = MOTION_TAGS[as];

  return (
    <MotionTag
      ref={ref as React.Ref<never>}
      data-testid={testId}
      className={className}
      initial={{ opacity: 0, y, scale }}
      animate={isShown ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y, scale }}
      transition={{
        duration: 0.36,
        delay: computedDelay,
        ease: [0.16, 1, 0.3, 1],
      }}
    >
      {children}
    </MotionTag>
  );
}

interface PageTransitionProps {
  children: React.ReactNode;
  transitionKey: string | number;
  className?: string;
  y?: number;
}

export function PageTransition({
  children,
  transitionKey,
  className = '',
  y = 10,
}: PageTransitionProps) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={transitionKey}
        className={className}
        initial={{ opacity: 0, y }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -Math.min(y, 6) }}
        transition={{
          duration: 0.22,
          ease: [0.16, 1, 0.3, 1],
        }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
