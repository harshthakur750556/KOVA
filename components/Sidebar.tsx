'use client';

import React from 'react';
import Link from 'next/link';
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
  Crown,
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
  /** Set when the active skin only exists in one mode. */
  themeLocked?: boolean;
  cloudUserName: string | null;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
  canAccessLounge?: boolean;
  hideAppsNav?: boolean;
}

const EXPLORE_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'discover', label: 'Discover', icon: Compass },
  { id: 'playlists', label: 'Library', icon: ListMusic },
  { id: 'insights', label: 'Listening Stats', icon: BarChart3 },
];

const MORE_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'platforms', label: 'Apps & Downloads', icon: MonitorSmartphone },
  { id: 'harvest', label: 'Services', icon: Radio },
  { id: 'sync', label: 'Cloud Sync', icon: Cloud },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'creator', label: 'About xeno', icon: UserRound },
];

export function Sidebar({
  activeNav,
  onSelectNav,
  playlists,
  activePlaylistId,
  onSelectPlaylist,
  theme,
  onToggleTheme,
  themeLocked = false,
  cloudUserName,
  canInstallPwa,
  onInstallPwa,
  canAccessLounge = false,
  hideAppsNav = false,
}: SidebarProps) {
  const visibleMoreItems = hideAppsNav
    ? MORE_ITEMS.filter((item) => item.id !== 'platforms')
    : MORE_ITEMS;

  return (
    <aside className="kova-nav hidden lg:flex lg:flex-col lg:w-[244px] lg:shrink-0 border-r border-[var(--kova-glass-border)] bg-[var(--kova-glass-panel)] backdrop-blur-2xl h-full select-none">
      {/* Brand Header */}
      <div className="h-14 px-4 border-b border-[var(--kova-glass-border)] flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => onSelectNav('home')}
          className="flex items-center gap-2.5 text-left group cursor-pointer overflow-visible min-w-0"
        >
          <KovaLogo size={24} className="text-[var(--kova-text)] shrink-0" />
          <div className="leading-none min-w-0">
            <span
              data-testid="brand-wordmark"
              className="block font-calligraphy text-[28px] font-normal leading-[0.9] tracking-wide text-[var(--kova-text)] pt-0.5"
            >
              Kova
            </span>
            <span className="block text-[10px] font-medium text-[var(--kova-muted)] mt-0.5 whitespace-nowrap">
              Music · by xeno
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          data-testid="theme-toggle"
          disabled={themeLocked}
          className={`w-8 h-8 rounded-xl flex items-center justify-center border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-[var(--kova-text)] transition ${
            themeLocked
              ? 'opacity-35 cursor-not-allowed'
              : 'hover:bg-[var(--kova-glass-strong)] hover:border-[var(--kova-signal)]/60 cursor-pointer'
          }`}
          title={themeLocked ? 'This skin has a single colour mode' : theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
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
                        src={pl.coverUrl || '/covers/solstice-drift.webp'}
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

        {canAccessLounge && (
          <div className="space-y-1">
            <div className="px-3 pb-0.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--kova-muted)]">
              Members
            </div>
            <Link
              href="/lounge"
              data-testid="nav-vip-lounge"
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] text-[var(--kova-text)] hover:border-[var(--kova-signal)]/50 hover:bg-[var(--kova-glass-strong)] text-[13px] font-medium transition"
            >
              <Crown className="w-4 h-4 text-[var(--kova-signal)] shrink-0" />
              <span>VIP Lounge</span>
            </Link>
          </div>
        )}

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

      {/* Clean Minimal Cloud Status Footer (zero dev cache/quota telemetry clutter) */}
      <div className="p-3 border-t border-[var(--kova-glass-border)] shrink-0">
        <button
          type="button"
          onClick={() => onSelectNav('sync')}
          className="w-full px-3 py-2.5 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] flex items-center gap-2.5 text-left transition cursor-pointer"
        >
          <div className="w-7 h-7 rounded-lg bg-[var(--kova-signal)]/15 flex items-center justify-center shrink-0">
            <Cloud className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-[var(--kova-text)] truncate">
              {cloudUserName || 'Cloud Sync'}
            </div>
            <div className="text-[11px] text-[var(--kova-muted)] truncate">
              {cloudUserName ? 'Library synced' : 'Sign in to sync'}
            </div>
          </div>
        </button>
      </div>
    </aside>
  );
}
