'use client';

import React from 'react';
import { motion } from 'motion/react';
import {
  Home,
  ListMusic,
  Compass,
  BarChart3,
  HardDrive,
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
  { id: 'home', label: 'Home', icon: Home },
  { id: 'playlists', label: 'Playlists', icon: ListMusic },
  { id: 'discover', label: 'Discover', icon: Compass },
  { id: 'insights', label: 'Insights', icon: BarChart3 },
  {
    id: 'songs',
    label: 'Vault',
    icon: HardDrive,
    matchGroup: ['songs', 'albums', 'upload', 'harvest', 'sync', 'platforms'],
  },
];

export function MobileBottomBar({
  activeNav,
  onSelectNav,
  track,
  isPlaying,
  currentTime,
  durationSec,
  onTogglePlay,
  onToggleLike,
  onOpenNowPlaying,
}: MobileBottomBarProps) {
  const safeDur = Math.max(1, durationSec || track?.durationSec || 1);
  const progressPct = Math.max(0, Math.min(100, (currentTime / safeDur) * 100));

  return (
    <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 pointer-events-none">
      {/* Subtle bottom fade gradient behind floating mini-player */}
      <div className="bg-gradient-to-t from-[var(--kova-bg)] via-[var(--kova-bg)]/90 to-transparent pt-2">
        {/* Floating Glass Mini-Player Pill */}
        {track && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            data-testid="mobile-mini-player"
            className="pointer-events-auto mx-2.5 mb-2 rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-disp)]/95 backdrop-blur-xl text-[#eeede6] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-2.5 px-2.5 py-2">
              <button
                type="button"
                onClick={onOpenNowPlaying}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                aria-label="Open full-screen now playing sheet"
              >
                <div className="relative w-10 h-10 rounded-xl overflow-hidden border border-white/10 shrink-0 bg-[#141418]">
                  <AlbumArt src={track.coverUrl} alt={track.album} sizes="40px" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-medium text-[#eeede6] truncate leading-tight">
                    {track.title}
                  </div>
                  <div className="text-[11px] text-[#9b9990] truncate mt-0.5 leading-tight">
                    {track.artist}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onToggleLike(track.id)}
                aria-label={track.liked ? 'Remove from favorites' : 'Add to favorites'}
                className="w-10 h-10 rounded-xl flex items-center justify-center text-[#9b9990] active:scale-90 transition cursor-pointer shrink-0"
              >
                <Heart className={`w-4 h-4 ${track.liked ? 'fill-[#ff5a1f] text-[#ff5a1f]' : ''}`} />
              </button>

              <button
                type="button"
                data-testid="mobile-mini-play-btn"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause playback' : 'Play track'}
                className="w-10 h-10 rounded-xl bg-[#ff5a1f] text-[#050505] flex items-center justify-center active:scale-90 transition cursor-pointer shrink-0"
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                )}
              </button>
            </div>

            {/* Thin Real-Time Progress Bar */}
            <div className="h-[2.5px] w-full bg-white/10">
              <div
                className="h-full bg-[#ff5a1f] transition-[width] duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </motion.div>
        )}

        {/* Native 5-Tab Bottom Navigation Bar (Thumb Zone) */}
        <nav
          data-testid="mobile-bottom-nav"
          aria-label="Mobile Navigation"
          className="pointer-events-auto border-t border-[var(--kova-line)] bg-[var(--kova-surface)]/95 backdrop-blur-xl px-1.5 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom))]"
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
                  className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors cursor-pointer ${
                    active ? 'text-[#ff5a1f]' : 'text-[var(--kova-muted)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="mobile-tab-indicator"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-x-2 top-0.5 h-[2px] rounded-full bg-[#ff5a1f]"
                    />
                  )}
                  <Icon className="w-[20px] h-[20px]" />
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
