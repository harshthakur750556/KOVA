'use client';

import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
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
import { SquareWaveBackdrop } from './SquareWaveBackdrop';

interface MobileBottomBarProps {
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  durationSec: number;
  spectrum?: number[];
  getSpectrum?: (cols: number) => number[];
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
  {
    id: 'playlists',
    label: 'Playlists',
    icon: ListMusic,
    matchGroup: ['playlists', 'albums', 'songs'],
  },
  { id: 'discover', label: 'Discover', icon: Compass },
  { id: 'insights', label: 'Insights', icon: BarChart3 },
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
  spectrum = [],
  getSpectrum,
  activeLyric = '',
  onTogglePlay,
  onToggleLike,
  onOpenNowPlaying,
}: MobileBottomBarProps) {
  const safeDur = Math.max(1, durationSec || track?.durationSec || 1);
  const progressPct = Math.max(0, Math.min(100, (currentTime / safeDur) * 100));

  return (
    <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 pointer-events-none">
      <div className="bg-gradient-to-t from-[var(--kova-bg)] via-[var(--kova-bg)]/85 to-transparent pt-2">
        {/* Floating Glass Mini-Player with Small-Square Wave Backdrop + Live Lyric Strip */}
        {track && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            data-testid="mobile-mini-player"
            className="relative pointer-events-auto mx-2.5 mb-2 rounded-2xl border border-black/[0.1] dark:border-white/[0.14] bg-white dark:bg-[#0b0b12] text-[var(--kova-text)] shadow-[0_14px_34px_rgba(0,0,0,0.16),inset_0_1px_0_rgba(255,255,255,0.55)] dark:shadow-[0_18px_40px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.09)] overflow-hidden"
          >
            <SquareWaveBackdrop
              spectrum={spectrum}
              getSpectrum={getSpectrum}
              isPlaying={isPlaying}
              cols={28}
              rows={5}
              className="absolute inset-0 px-2.5 py-1 opacity-85"
            />

            <div className="relative z-10 flex items-center gap-2.5 px-2.5 py-2">
              <button
                type="button"
                onClick={onOpenNowPlaying}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                aria-label="Open full-screen now playing sheet"
              >
                <div className="relative w-10 h-10 rounded-xl overflow-hidden border border-black/[0.08] dark:border-white/[0.14] shrink-0 bg-[var(--kova-surface-alt)]">
                  <AlbumArt src={track.coverUrl} alt={track.album} sizes="40px" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-medium text-[var(--kova-text)] truncate leading-tight">
                    {track.title}
                  </div>
                  <div className="text-[11px] text-[var(--kova-muted)] truncate mt-0.5 leading-tight h-4 overflow-hidden">
                    <AnimatePresence mode="wait" initial={false}>
                      {activeLyric && isPlaying ? (
                        <motion.span
                          key={activeLyric}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.2 }}
                          className="block truncate text-[var(--kova-signal-text)] font-medium"
                        >
                          ♪ {activeLyric}
                        </motion.span>
                      ) : (
                        <motion.span
                          key={track.artist}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          className="block truncate"
                        >
                          {track.artist}
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onToggleLike(track.id)}
                aria-label={track.liked ? 'Remove from favorites' : 'Add to favorites'}
                className="w-10 h-10 rounded-xl flex items-center justify-center text-[var(--kova-muted)] active:scale-90 transition cursor-pointer shrink-0"
              >
                <Heart
                  className={`w-4 h-4 ${
                    track.liked ? 'fill-[var(--kova-signal)] text-[var(--kova-signal)]' : ''
                  }`}
                />
              </button>

              <button
                type="button"
                data-testid="mobile-mini-play-btn"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause playback' : 'Play track'}
                className="w-10 h-10 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-[0_6px_16px_rgba(0,0,0,0.22)] flex items-center justify-center active:scale-90 transition cursor-pointer shrink-0"
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                )}
              </button>
            </div>

            <div className="relative z-10 h-[2.5px] w-full bg-black/[0.08] dark:bg-white/[0.1]">
              <div
                className="h-full bg-[var(--kova-signal)] transition-[width] duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </motion.div>
        )}

        {/* Native 5-Tab Bottom Navigation Bar: Home, Playlists, Discover, Insights, Settings */}
        <nav
          data-testid="mobile-bottom-nav"
          aria-label="Mobile Navigation"
          className="pointer-events-auto border-t border-black/[0.08] dark:border-white/[0.12] bg-white dark:bg-[#0b0b12] px-1.5 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom))]"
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
                    active ? 'text-[var(--kova-signal)]' : 'text-[var(--kova-muted)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="mobile-tab-indicator"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-x-2 top-0.5 h-[2px] rounded-full bg-[var(--kova-signal)]"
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
