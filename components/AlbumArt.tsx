'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { Disc3 } from 'lucide-react';

interface AlbumArtProps {
  src: string;
  alt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}

export function AlbumArt({ src, alt, sizes, priority = false, className = 'object-cover' }: AlbumArtProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const broken = !src || failedSrc === src;

  if (broken) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[var(--kova-surface-alt)] text-[var(--kova-muted)]">
        <Disc3 className="w-6 h-6 opacity-60" />
      </div>
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      loading={priority ? undefined : 'lazy'}
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(src)}
      className={className}
    />
  );
}
