'use client';

import React from 'react';
import { motion } from 'motion/react';
import {
  Home,
  ListMusic,
  Compass,
  BarChart3,
  Settings,
  Play,
  Pause,
  Heart,
} from 'lucide-react';
import type { NavSection, Track } from '@/lib/types';
import { AlbumArt } from './AlbumArt';

interface MobileBottomBarProps {
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  durationSec: number;
  activeLyric?: string;
  onTogglePlay: () => void;
  onToggleLike: (id: string) => void;
  onOpenNowPlaying: () => void;
}

const MOBILE_TABS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  matchGroup?: NavSection[];
}> = [
  { id: 'home', label: 'Home', icon: Home, matchGroup: ['home', 'artist'] },
  { id: 'discover', label: 'Discover', icon: Compass },
  {
    id: 'playlists',
    label: 'Library',
    icon: ListMusic,
    matchGroup: ['playlists', 'albums', 'songs'],
  },
  { id: 'insights', label: 'Stats', icon: BarChart3 },
  {
    id: 'settings',
    label: 'Settings',
    icon: Settings,
    matchGroup: ['settings', 'harvest', 'sync', 'platforms', 'creator'],
  },
];

export function MobileBottomBar({
  activeNav,
  onSelectNav,
  track,
  isPlaying,
  currentTime,
  durationSec,
  activeLyric = '',
  onTogglePlay,
  onToggleLike,
  onOpenNowPlaying,
}: MobileBottomBarProps) {
  const safeDur = Math.max(1, durationSec || track?.durationSec || 1);
  const progressPct = Math.max(0, Math.min(100, (currentTime / safeDur) * 100));

  return (
    <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 pointer-events-none">
      <div className="bg-gradient-to-t from-[var(--kova-bg)] via-[var(--kova-bg)]/80 to-transparent pt-1.5">
        {/* Compact Floating Frosted Glass Mini-Player */}
        {track && (
          <div
            data-testid="mobile-mini-player"
            className="relative pointer-events-auto mx-2.5 mb-1.5 rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-deck)] backdrop-blur-2xl text-[var(--kova-text)] shadow-[0_12px_32px_rgba(0,0,0,0.22)] overflow-hidden"
          >
            <div className="flex items-center gap-2.5 px-2.5 py-1.5">
              <button
                type="button"
                onClick={onOpenNowPlaying}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                aria-label="Open full-screen now playing and queue"
              >
                <div className="relative w-10 h-10 rounded-xl overflow-hidden border border-[var(--kova-glass-border)] shrink-0">
                  <AlbumArt src={track.coverUrl} alt={track.album} sizes="40px" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-semibold text-[var(--kova-text)] truncate leading-tight">
                    {track.title}
                  </div>
                  <div className="text-[11px] text-[var(--kova-muted)] truncate mt-0.5 leading-tight">
                    {activeLyric && isPlaying ? activeLyric : track.artist}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onToggleLike(track.id)}
                aria-label={track.liked ? 'Unlike' : 'Like'}
                className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--kova-muted)] active:scale-90 transition cursor-pointer shrink-0"
              >
                <Heart
                  className={`w-4 h-4 ${
                    track.liked ? 'fill-rose-400 text-rose-400' : ''
                  }`}
                />
              </button>

              <button
                type="button"
                data-testid="mobile-mini-play-btn"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="w-9 h-9 rounded-full bg-[var(--kova-signal)] text-[#050505] shadow-md flex items-center justify-center active:scale-90 transition cursor-pointer shrink-0"
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                )}
              </button>
            </div>

            <div className="h-[2px] w-full bg-[var(--kova-glass-border)]">
              <div
                className="h-full bg-[var(--kova-signal)] transition-[width] duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Compact Glass 5-Tab Bottom Bar */}
        <nav
          data-testid="mobile-bottom-nav"
          aria-label="Mobile Navigation"
          className="pointer-events-auto border-t border-[var(--kova-glass-border)] bg-[var(--kova-glass-deck)] backdrop-blur-2xl px-1.5 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom))]"
        >
          <div className="grid grid-cols-5 items-center">
            {MOBILE_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = tab.matchGroup ? tab.matchGroup.includes(activeNav) : activeNav === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`mobile-tab-${tab.id}`}
                  onClick={() => onSelectNav(tab.id)}
                  className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors cursor-pointer ${
                    active ? 'text-[var(--kova-signal)]' : 'text-[var(--kova-muted)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="mobile-tab-indicator"
                      transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                      className="absolute inset-x-3 top-0.5 h-[2px] rounded-full bg-[var(--kova-signal)]"
                    />
                  )}
                  <Icon className="w-[19px] h-[19px]" />
                  <span className="text-[10px] font-medium tracking-tight leading-none">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
