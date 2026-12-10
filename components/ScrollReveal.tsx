'use client';

import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  scale?: number;
  as?: 'div' | 'section';
  'data-testid'?: string;
}

export function ScrollReveal({
  children,
  className = '',
  delay = 0,
  y = 18,
  scale = 0.985,
  as = 'div',
  'data-testid': testId,
}: ScrollRevealProps) {
  const prefersReduced = useReducedMotion();
  const Component = as === 'section' ? motion.section : motion.div;

  if (prefersReduced) {
    const Plain = as === 'section' ? 'section' : 'div';
    return (
      <Plain className={className} data-testid={testId}>
        {children}
      </Plain>
    );
  }

  return (
    <Component
      data-testid={testId}
      className={className}
      initial={{ opacity: 0, y, scale }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.03 }}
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
