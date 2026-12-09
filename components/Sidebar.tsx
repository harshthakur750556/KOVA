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
  HardDrive,
  Download,
} from 'lucide-react';
import type { NavSection, Playlist, ThemeMode } from '@/lib/types';
import { formatBytes } from '@/lib/audio-utils';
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
  usedBytes: number;
  quotaBytes: number;
  activeSegments: number;
  offlineCount: number;
  totalTracks: number;
  cloudUserName: string | null;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
}

const STUDIO_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'playlists', label: 'Playlists', icon: ListMusic },
  { id: 'discover', label: 'Discover', icon: Compass },
  { id: 'insights', label: 'Insights', icon: BarChart3 },
];

const SETTINGS_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'platforms', label: 'Apps & Builds', icon: MonitorSmartphone },
  { id: 'harvest', label: 'Music Services', icon: Radio },
  { id: 'sync', label: 'Cloud Sync', icon: Cloud },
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
  usedBytes,
  quotaBytes,
  activeSegments,
  offlineCount,
  totalTracks,
  cloudUserName,
  canInstallPwa,
  onInstallPwa,
}: SidebarProps) {
  return (
    <aside className="hidden lg:flex lg:flex-col lg:w-[248px] lg:shrink-0 border-r border-[var(--kova-line)] bg-[var(--kova-surface)] h-full select-none">
      {/* Brand header with animated morphing KOVA logo */}
      <div className="h-14 px-4 border-b border-[var(--kova-line)] flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => onSelectNav('home')}
          className="flex items-center gap-2.5 text-left group cursor-pointer"
        >
          <KovaLogo size={18} className="text-[var(--kova-text)] shrink-0" />
          <div className="leading-none">
            <span className="block font-doto text-[15px] font-bold tracking-[0.22em] text-[var(--kova-text)]">
              KOVA
            </span>
            <span className="block font-mono text-[9px] uppercase tracking-[0.16em] text-[var(--kova-muted)] mt-0.5 whitespace-nowrap">
              BY XENO
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          data-testid="theme-toggle"
          className="w-8 h-8 rounded-lg flex items-center justify-center border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] text-[var(--kova-text)] hover:border-[var(--kova-signal)] transition cursor-pointer"
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        >
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-3.5 space-y-5" aria-label="Primary Navigation">
        <div className="space-y-0.5">
          <div className="px-2.5 pb-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
            Studio
          </div>
          {STUDIO_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.id === 'playlists'
                ? activeNav === 'playlists' || activeNav === 'albums' || activeNav === 'songs'
                : item.id === 'home'
                  ? activeNav === 'home' || activeNav === 'artist'
                  : activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`nav-${item.id}`}
                onClick={() => onSelectNav(item.id)}
                className={`relative w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[13px] transition cursor-pointer ${
                  active
                    ? 'text-[var(--kova-text)] font-medium'
                    : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)]/50'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="desktop-nav-active"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-[var(--kova-surface-alt)]"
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

        {/* Your Playlists Quick-Jump */}
        {playlists.length > 0 && (
          <div className="space-y-1">
            <div className="px-2.5 pb-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
              Your Playlists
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
                    className={`w-full px-2 py-1.5 rounded-lg flex items-center gap-2.5 text-left transition cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--kova-surface-alt)] text-[var(--kova-text)]'
                        : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)]/50'
                    }`}
                  >
                    <div className="relative w-8 h-8 rounded-md overflow-hidden border border-[var(--kova-line)] shrink-0 bg-[var(--kova-bg)]">
                      <AlbumArt
                        src={pl.coverUrl || '/covers/solstice-drift.jpg'}
                        alt={pl.name}
                        sizes="32px"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium truncate text-[var(--kova-text)]">{pl.name}</div>
                      <div className="font-mono text-[10px] text-[var(--kova-muted)] truncate tabular-nums">
                        {pl.trackIds.length} songs {pl.isDefaultSet ? '· Synced' : ''}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Settings & Library (Renamed from Vault; Upload & Export removed) */}
        <div className="space-y-0.5">
          <div className="px-2.5 pb-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
            Settings
          </div>
          {SETTINGS_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`nav-${item.id}`}
                onClick={() => onSelectNav(item.id)}
                className={`relative w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[13px] transition cursor-pointer ${
                  active
                    ? 'text-[var(--kova-text)] font-medium'
                    : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)]/50'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="desktop-nav-active"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-[var(--kova-surface-alt)]"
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
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-[var(--kova-signal)] text-[var(--kova-signal-text)] font-mono text-[11px] uppercase tracking-[0.1em] hover:bg-[var(--kova-signal)] hover:text-[var(--kova-on-signal)] transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Install Desktop App
            </button>
          </div>
        )}
      </nav>

      {/* Recessed Offline Cache Meter */}
      <div className="p-3.5 border-t border-[var(--kova-line)] bg-[var(--kova-surface-alt)]/45 space-y-2.5 shrink-0">
        <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--kova-muted)]">
          <span className="flex items-center gap-1.5">
            <HardDrive className="w-3 h-3 text-[var(--kova-signal)]" />
            Offline Cache
          </span>
          <span className="tabular-nums text-[var(--kova-text)]">{formatBytes(usedBytes)}</span>
        </div>

        <div className="grid grid-cols-12 gap-0.5" aria-label="Offline cache meter">
          {Array.from({ length: 24 }, (_, idx) => {
            const lit = idx < Math.max(2, activeSegments);
            return (
              <span
                key={idx}
                className={`h-1.5 rounded-[1px] transition-colors ${
                  lit ? 'bg-[var(--kova-signal)] kova-llseg' : 'bg-[var(--kova-line)]'
                }`}
                style={lit ? { animationDelay: `${idx * 55}ms` } : undefined}
              />
            );
          })}
        </div>

        <div className="flex items-center justify-between font-mono text-[10px] text-[var(--kova-muted)] tabular-nums">
          <span>{offlineCount} Offline Ready</span>
          <span className="truncate max-w-[110px]">
            {cloudUserName ? 'xeno Cloud' : `${formatBytes(quotaBytes)} Cap`}
          </span>
        </div>
      </div>
    </aside>
  );
}
