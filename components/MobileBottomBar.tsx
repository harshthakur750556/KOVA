'use client';

import React from 'react';
import { Home, ListMusic, Search, Settings, X } from 'lucide-react';
import type { NavSection, SeasonId } from '@/lib/types';
import { WinterSnowCap } from './WinterSnowCap';

interface MobileBottomBarProps {
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  season?: SeasonId | null;
  hideSearchBar?: boolean;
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

/**
 * Reference-matched mobile bottom dock:
 * Search pill bar replaces the old mini-player directly above the 4-icon capsule tab bar.
 * Includes a subtle zero-JS winter snow cap when season === 'winter'.
 */
export const MobileBottomBar = React.memo(function MobileBottomBar({
  activeNav,
  onSelectNav,
  searchQuery,
  onSearchChange,
  season = null,
  hideSearchBar = false,
}: MobileBottomBarProps) {
  return (
    <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 pointer-events-none">
      <div className="bg-gradient-to-t from-[var(--kova-bg)] via-[var(--kova-bg)]/96 to-transparent pt-3">
        {/* Matte Search Pill Bar replacing the old mini-player above bottom tabs */}
        {!hideSearchBar && (
          <div className="pointer-events-auto relative mx-3.5 mb-2.5">
            <WinterSnowCap season={season} variant="bar" />
            <div className="relative flex items-center rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] shadow-[0_10px_28px_rgba(0,0,0,0.42)] focus-within:border-[var(--kova-signal)]/55 transition-colors">
              <Search className="w-4 h-4 text-[var(--kova-muted)] absolute left-4 pointer-events-none" />
              <input
                type="search"
                data-testid="mobile-bottom-search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search songs, artists, or podcasts"
                aria-label="Search songs, artists, or podcasts"
                className="w-full h-[46px] pl-11 pr-10 rounded-full bg-transparent outline-none text-[13.5px] text-[var(--kova-text)] placeholder:text-[var(--kova-muted)]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search"
                  className="absolute right-3 w-7 h-7 rounded-full flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Minimal 4-Icon Capsule Bottom Navigation Bar */}
        <nav
          data-testid="mobile-bottom-nav"
          aria-label="Mobile Navigation"
          className="pointer-events-auto bg-[var(--kova-bg)]/98 px-5 pt-1 pb-[max(0.55rem,env(safe-area-inset-bottom))]"
        >
          <div className="relative flex items-center justify-between max-w-[388px] mx-auto">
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
                  {active && <WinterSnowCap season={season} variant="button" />}
                  {tab.id === 'home' && <Home className={`w-[20px] h-[20px] ${active ? 'fill-current' : ''}`} />}
                  {tab.id === 'playlists' && <LibraryStackIcon className="w-[20px] h-[20px]" filled={active} />}
                  {tab.id === 'discover' && <SearchListIcon className="w-[20px] h-[20px]" />}
                  {tab.id === 'settings' && (
                    <Settings className={`w-[20px] h-[20px] ${active ? 'stroke-[2.15]' : 'stroke-[1.7]'}`} />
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
