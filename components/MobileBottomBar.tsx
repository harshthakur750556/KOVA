'use client';

import React from 'react';
import {
  Home,
  ListMusic,
  Settings,
  Play,
  Pause,
  Loader2,
  Heart,
  SkipForward,
} from 'lucide-react';
import type { NavSection, Track } from '@/lib/types';
import type { AudioWaveFrame } from '@/lib/audio-wave';
import { AlbumArt } from './AlbumArt';

interface MobileBottomBarProps {
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  track: Track | null;
  isPlaying: boolean;
  isBuffering?: boolean;
  currentTime: number;
  durationSec: number;
  activeLyric?: string;
  getAudioBands?: (bars: number) => number[];
  getWaveFrame?: (bars?: number) => AudioWaveFrame;
  onTogglePlay: () => void;
  onNext?: () => void;
  onToggleLike: (id: string) => void;
  onOpenNowPlaying: () => void;
}

function LibraryStackIcon({ className = '', filled = false }: { className?: string; filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="10" width="16" height="10" rx="2.5" fill={filled ? 'currentColor' : 'none'} />
      <path d="M6.5 6.8h11" />
      <path d="M9 3.8h6" />
    </svg>
  );
}

function SearchListIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 6h8" />
      <path d="M4 11h6" />
      <path d="M4 16h5" />
      <path d="M16 17V7l4-1.2" />
      <circle cx="13.5" cy="17" r="2.5" />
    </svg>
  );
}

const MOBILE_TABS: Array<{
  id: NavSection;
  label: string;
  matchGroup?: NavSection[];
}> = [
  { id: 'home', label: 'Home', matchGroup: ['home', 'artist'] },
  { id: 'playlists', label: 'Library' },
  { id: 'discover', label: 'Discover', matchGroup: ['discover', 'insights'] },
  {
    id: 'settings',
    label: 'Settings',
    matchGroup: ['settings', 'signin', 'harvest', 'sync', 'platforms', 'creator'],
  },
];

export const MobileBottomBar = React.memo(function MobileBottomBar({
  activeNav,
  onSelectNav,
  track,
  isPlaying,
  isBuffering = false,
  currentTime,
  durationSec,
  activeLyric = '',
  onTogglePlay,
  onNext,
  onToggleLike,
  onOpenNowPlaying,
}: MobileBottomBarProps) {
  const safeDur = Math.max(1, durationSec || track?.durationSec || 1);
  const progressRatio = Math.max(0, Math.min(1, currentTime / safeDur));

  return (
    <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 pointer-events-none">
      <div className="bg-gradient-to-t from-[var(--kova-bg)] via-[var(--kova-bg)]/95 to-transparent pt-2">
        {/* Lightweight Matte Obsidian Mini-Player (zero backdrop-blur stacking) */}
        {track && (
          <div
            data-testid="mobile-mini-player"
            className="relative pointer-events-auto mx-3 mb-2 rounded-[18px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] text-[var(--kova-text)] shadow-[0_8px_24px_rgba(0,0,0,0.45)] overflow-hidden"
          >
            <div className="relative z-10 flex items-center gap-2.5 px-2.5 py-2">
              <button
                type="button"
                onClick={onOpenNowPlaying}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                aria-label="Open full-screen now playing and queue"
              >
                <div className="relative w-9 h-9 rounded-[10px] overflow-hidden border border-[var(--kova-glass-border)] shrink-0">
                  <AlbumArt src={track.coverUrl} alt={track.album} sizes="36px" />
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
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--kova-muted)] active:scale-90 transition-transform cursor-pointer shrink-0"
              >
                <Heart
                  className={`w-4 h-4 ${
                    track.liked ? 'fill-rose-500 text-rose-500' : ''
                  }`}
                />
              </button>

              <button
                type="button"
                data-testid="mobile-mini-play-btn"
                onClick={onTogglePlay}
                aria-label={isBuffering && !isPlaying ? 'Loading — tap to stop' : isPlaying ? 'Pause' : 'Play'}
                className="relative w-8 h-8 rounded-full bg-[#232327] border border-white/10 text-white flex items-center justify-center active:scale-90 transition-transform cursor-pointer shrink-0"
              >
                {isBuffering && !isPlaying ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : isPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5 fill-current" />
                    {isBuffering && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 rounded-full border-2 border-white/25 border-t-white animate-spin pointer-events-none"
                      />
                    )}
                  </>
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                )}
              </button>

              {onNext && (
                <button
                  type="button"
                  onClick={onNext}
                  aria-label="Next track"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] active:scale-90 transition-transform cursor-pointer shrink-0"
                >
                  <SkipForward className="w-4 h-4 fill-current" />
                </button>
              )}
            </div>

            <div className="h-[2px] w-full bg-[var(--kova-surface-alt)] overflow-hidden">
              <div
                className="h-full w-full bg-[var(--kova-signal)] origin-left transition-transform duration-200 will-change-transform"
                style={{ transform: `scaleX(${progressRatio})` }}
              />
            </div>
          </div>
        )}

        {/* Minimal 4-Icon Capsule Bottom Navigation Bar matching reference design */}
        <nav
          data-testid="mobile-bottom-nav"
          aria-label="Mobile Navigation"
          className="pointer-events-auto bg-[var(--kova-bg)] px-5 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
        >
          <div className="flex items-center justify-between max-w-[380px] mx-auto">
            {MOBILE_TABS.map((tab) => {
              const active = tab.matchGroup ? tab.matchGroup.includes(activeNav) : activeNav === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`mobile-tab-${tab.id}`}
                  aria-label={tab.label}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => onSelectNav(tab.id)}
                  className={`relative h-[42px] px-5 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--kova-surface-alt)] text-[var(--kova-text)] border border-[var(--kova-glass-border)]'
                      : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                  }`}
                >
                  {tab.id === 'home' && <Home className={`w-[21px] h-[21px] ${active ? 'fill-current' : ''}`} />}
                  {tab.id === 'playlists' && <LibraryStackIcon className="w-[21px] h-[21px]" filled={active} />}
                  {tab.id === 'discover' && <SearchListIcon className="w-[21px] h-[21px]" />}
                  {tab.id === 'settings' && (
                    <Settings className={`w-[21px] h-[21px] ${active ? 'stroke-[2.2]' : 'stroke-[1.7]'}`} />
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
});
