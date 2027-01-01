'use client';

import React from 'react';
import { motion } from 'motion/react';
import {
  Home,
  Compass,
  BarChart3,
  ListMusic,
  Radio,
  Cloud,
  MonitorSmartphone,
  Settings,
  UserRound,
  Sun,
  Moon,
  Download,
  LogIn,
} from 'lucide-react';
import type { NavSection, Playlist, ThemeMode } from '@/lib/types';
import { KovaLogo } from './KovaLogo';
import { AlbumArt } from './AlbumArt';

interface SidebarProps {
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  playlists: Playlist[];
  activePlaylistId: string | null;
  onSelectPlaylist: (playlistId: string) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  cloudUserName: string | null;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
  hideAppsNav?: boolean;
  logoAnimated?: boolean;
}

const EXPLORE_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'discover', label: 'Discover', icon: Compass },
  { id: 'playlists', label: 'Library', icon: ListMusic },
  { id: 'insights', label: 'Listening Stats', icon: BarChart3 },
];

const MORE_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'signin', label: 'Sign In & Account', icon: LogIn },
  { id: 'platforms', label: 'Apps & Downloads', icon: MonitorSmartphone },
  { id: 'harvest', label: 'Services', icon: Radio },
  { id: 'sync', label: 'Cloud Sync', icon: Cloud },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'creator', label: 'About xeno', icon: UserRound },
];

export const Sidebar = React.memo(function Sidebar({
  activeNav,
  onSelectNav,
  playlists,
  activePlaylistId,
  onSelectPlaylist,
  theme,
  onToggleTheme,
  cloudUserName,
  canInstallPwa,
  onInstallPwa,
  hideAppsNav = false,
  logoAnimated = true,
}: SidebarProps) {
  const visibleMoreItems = hideAppsNav
    ? MORE_ITEMS.filter((item) => item.id !== 'platforms')
    : MORE_ITEMS;

  return (
    <aside className="hidden lg:flex lg:flex-col lg:w-[244px] lg:shrink-0 border-r border-black/[0.07] dark:border-white/[0.10] bg-white/58 dark:bg-black/35 backdrop-blur-2xl h-full select-none">
      {/* Brand Header */}
      <div className="h-14 px-4 border-b border-[var(--kova-glass-border)] flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => onSelectNav('home')}
          className="flex items-center gap-2 text-left group cursor-pointer overflow-visible min-w-0"
          aria-label="KOVA Home"
        >
          <KovaLogo size={20} animated={logoAnimated} className="text-[var(--kova-text)] shrink-0" />
          <span
            data-testid="brand-wordmark"
            className="relative inline-flex items-baseline gap-0.5 leading-none min-w-0"
          >
            <span className="font-editorial italic text-[24px] tracking-[-0.03em] text-[var(--kova-text)] font-medium">
              Ko
            </span>
            <span className="font-editorial text-[22px] tracking-[0.06em] uppercase text-[var(--kova-text)] font-normal">
              va
            </span>
            <span
              aria-hidden="true"
              className="w-1.5 h-1.5 rounded-full bg-[var(--kova-signal)] ml-0.5 -translate-y-2.5 shrink-0"
            />
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          data-testid="theme-toggle"
          className="w-8 h-8 rounded-full flex items-center justify-center border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] text-[var(--kova-text)] hover:border-[var(--kova-glass-border-hover)] transition cursor-pointer"
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        >
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Scrollable Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6" aria-label="Primary Navigation">
        <div className="space-y-0.5">
          {EXPLORE_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.id === 'home'
                ? activeNav === 'home' || activeNav === 'artist'
                : activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`nav-${item.id}`}
                onClick={() => onSelectNav(item.id)}
                className={`relative w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-[13px] transition cursor-pointer ${
                  active
                    ? 'text-[var(--kova-text)] font-semibold'
                    : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-glass)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="desktop-nav-active"
                    transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                    className="absolute inset-0 rounded-xl bg-[var(--kova-glass-strong)] border border-[var(--kova-glass-border)] shadow-xs"
                  />
                )}
                <span className="relative z-10 flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 ${active ? 'text-[var(--kova-signal)]' : ''}`} />
                  <span>{item.label}</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Your Playlists */}
        {playlists.length > 0 && (
          <div className="space-y-1.5">
            <div className="px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--kova-muted)]">
              Playlists
            </div>
            <div className="space-y-0.5">
              {playlists.slice(0, 6).map((pl) => {
                const isSelected = activeNav === 'playlists' && activePlaylistId === pl.id;
                return (
                  <button
                    key={pl.id}
                    type="button"
                    data-testid={`sidebar-playlist-${pl.isDefaultSet ? 'default' : pl.id}`}
                    onClick={() => onSelectPlaylist(pl.id)}
                    className={`w-full px-2.5 py-2 rounded-xl flex items-center gap-2.5 text-left transition cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--kova-glass-strong)] border border-[var(--kova-glass-border)] text-[var(--kova-text)]'
                        : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-glass)]'
                    }`}
                  >
                    <div className="relative w-8 h-8 rounded-lg overflow-hidden border border-[var(--kova-glass-border)] shrink-0">
                      <AlbumArt
                        src={pl.coverUrl || '/covers/solstice-drift.jpg'}
                        alt={pl.name}
                        sizes="32px"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold truncate text-[var(--kova-text)]">{pl.name}</div>
                      <div className="text-[11px] text-[var(--kova-muted)] truncate tabular-nums">
                        {pl.trackIds.length} songs
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Apps & Preferences */}
        <div className="space-y-0.5">
          <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--kova-muted)]">
            Preferences
          </div>
          {visibleMoreItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`nav-${item.id}`}
                onClick={() => onSelectNav(item.id)}
                className={`relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] transition cursor-pointer ${
                  active
                    ? 'text-[var(--kova-text)] font-semibold'
                    : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-glass)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="desktop-nav-active"
                    transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                    className="absolute inset-0 rounded-xl bg-[var(--kova-glass-strong)] border border-[var(--kova-glass-border)] shadow-xs"
                  />
                )}
                <span className="relative z-10 flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 ${active ? 'text-[var(--kova-signal)]' : ''}`} />
                  <span>{item.label}</span>
                </span>
              </button>
            );
          })}
        </div>

        {canInstallPwa && (
          <div className="px-1">
            <button
              type="button"
              onClick={onInstallPwa}
              className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-[var(--kova-signal)]/50 bg-[var(--kova-signal)]/10 text-[var(--kova-signal-text)] text-xs font-semibold hover:bg-[var(--kova-signal)] hover:text-[var(--kova-on-signal)] transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Install KOVA App
            </button>
          </div>
        )}
      </nav>

      {/* Clean Minimal Account & Cloud Status Footer */}
      <div className="p-3 border-t border-[var(--kova-glass-border)] shrink-0">
        <button
          type="button"
          data-testid="sidebar-account-btn"
          onClick={() => onSelectNav(cloudUserName ? 'sync' : 'signin')}
          className="w-full px-3 py-2.5 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] flex items-center gap-2.5 text-left transition cursor-pointer"
        >
          <div className="w-7 h-7 rounded-lg bg-[var(--kova-signal)]/15 flex items-center justify-center shrink-0">
            {cloudUserName ? (
              <Cloud className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
            ) : (
              <LogIn className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-[var(--kova-text)] truncate">
              {cloudUserName || 'Sign In'}
            </div>
            <div className="text-[11px] text-[var(--kova-muted)] truncate">
              {cloudUserName ? 'Library synced' : 'In-app account & sync'}
            </div>
          </div>
        </button>
      </div>
    </aside>
  );
});
