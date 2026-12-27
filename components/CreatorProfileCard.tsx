'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { ExternalLink, Github, Layers, Music2, Sparkles } from 'lucide-react';
import { resolveApiUrl } from '@/lib/api-url';
import { RevealItem, ScrollReveal } from './ScrollReveal';

interface CreatorProfileCardProps {
  githubHandle?: string;
  expanded?: boolean;
}

interface CreatorProfileData {
  handle: string;
  displayName: string;
  profileUrl: string;
  avatarUrl: string;
  bio: string;
  followers: number | null;
  publicRepos: number | null;
}

const DEFAULT_HANDLE = 'harshthakur750556';

export function CreatorProfileCard({
  githubHandle = DEFAULT_HANDLE,
  expanded = false,
}: CreatorProfileCardProps) {
  const cleanHandle = githubHandle.trim().replace(/^@/, '') || DEFAULT_HANDLE;
  const [profile, setProfile] = useState<CreatorProfileData>({
    handle: cleanHandle,
    displayName: 'xeno',
    profileUrl: `https://github.com/${cleanHandle}`,
    avatarUrl: resolveApiUrl('/api/creator-avatar'),
    bio: 'Independent creator, systems builder, and interface designer crafting KOVA for effortless music discovery across every screen.',
    followers: null,
    publicRepos: null,
  });
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/github-release?profile=1&user=${encodeURIComponent(cleanHandle)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: ({ ok?: boolean } & Partial<CreatorProfileData>) | null) => {
        if (cancelled || !data?.ok) return;
        setImgError(false);
        setProfile({
          handle: data.handle || cleanHandle,
          displayName: data.displayName || 'xeno',
          profileUrl: data.profileUrl || `https://github.com/${data.handle || cleanHandle}`,
          avatarUrl: resolveApiUrl('/api/creator-avatar'),
          bio:
            data.bio ||
            'Independent creator, systems builder, and interface designer crafting KOVA for effortless music discovery across every screen.',
          followers: typeof data.followers === 'number' ? data.followers : null,
          publicRepos: typeof data.publicRepos === 'number' ? data.publicRepos : null,
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [cleanHandle]);

  return (
    <ScrollReveal
      as="section"
      y={14}
      data-testid="creator-xeno-card"
      className={`rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] overflow-hidden ${
        expanded ? 'p-6 sm:p-8 space-y-6 max-w-4xl' : 'p-5 sm:p-6 space-y-5'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-5">
        {/* Creator Avatar */}
        <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border-2 border-[var(--kova-signal)]/45 bg-[var(--kova-surface-alt)] shrink-0 shadow-lg">
          {!imgError ? (
            <Image
              src={profile.avatarUrl}
              alt={`${profile.handle} GitHub avatar`}
              fill
              sizes="96px"
              priority
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-[var(--kova-disp)] text-[var(--kova-signal)] font-doto text-2xl font-bold">
              XN
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--kova-signal-text)]">
            Creator & Architect
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-editorial text-3xl sm:text-4xl font-normal tracking-[-0.025em] text-[var(--kova-text)] leading-none">
              xeno
            </h2>
            <span className="font-mono text-xs text-[var(--kova-muted)]">@{profile.handle}</span>
            {profile.followers !== null && (
              <span className="font-mono text-[10px] text-[var(--kova-muted)] border border-[var(--kova-line)] bg-[var(--kova-bg)] px-2 py-0.5 rounded-lg tabular-nums">
                {profile.followers} followers
              </span>
            )}
            {profile.publicRepos !== null && (
              <span className="font-mono text-[10px] text-[var(--kova-muted)] border border-[var(--kova-line)] bg-[var(--kova-bg)] px-2 py-0.5 rounded-lg tabular-nums">
                {profile.publicRepos} repos
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-[var(--kova-muted)] leading-relaxed max-w-2xl">
            {profile.bio}
          </p>
        </div>

        {/* Direct Creator GitHub Profile Button */}
        <a
          href={profile.profileUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="creator-github-link"
          className="h-10 px-4 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] font-mono text-xs font-semibold uppercase tracking-[0.08em] inline-flex items-center justify-center gap-2 hover:brightness-110 transition shrink-0 shadow-md"
        >
          <Github className="w-4 h-4" />
          <span>GitHub Profile</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Craft Pillars */}
      <div className="grid sm:grid-cols-3 gap-3 pt-1">
        <RevealItem index={0} className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-bg)]/60 p-3.5 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--kova-text)]">
            <Music2 className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
            <span>Direct Streaming</span>
          </div>
          <p className="text-[11px] text-[var(--kova-muted)] leading-relaxed">
            Built to sync real releases, artist pages, music cover videos, and global charts with full-length source failover.
          </p>
        </RevealItem>

        <RevealItem index={1} className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-bg)]/60 p-3.5 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--kova-text)]">
            <Layers className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
            <span>Multi-Platform</span>
          </div>
          <p className="text-[11px] text-[var(--kova-muted)] leading-relaxed">
            Continuous builds delivering Android APK, iOS, and Windows EXE installers directly.
          </p>
        </RevealItem>

        <RevealItem index={2} className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-bg)]/60 p-3.5 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--kova-text)]">
            <Sparkles className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
            <span>Tactile Design</span>
          </div>
          <p className="text-[11px] text-[var(--kova-muted)] leading-relaxed">
            Engineered with frosted glass clarity, adaptive seasonal studios, and zero interface clutter.
          </p>
        </RevealItem>
      </div>

      {/* Footer Attribution */}
      <div className="pt-3 border-t border-[var(--kova-line)] flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] text-[var(--kova-muted)]">
        <span>Crafted by xeno (@{profile.handle}) · KOVA Studio</span>
        <a
          href={profile.profileUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[10px] uppercase tracking-[0.12em] text-[var(--kova-signal-text)] hover:underline inline-flex items-center gap-1"
        >
          github.com/{profile.handle}
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    </ScrollReveal>
  );
}
