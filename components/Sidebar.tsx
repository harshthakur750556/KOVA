'use client';

import React from 'react';
import {
  Home,
  Disc3,
  Music2,
  ListMusic,
  Upload,
  Radio,
  Cloud,
  MonitorSmartphone,
  Sun,
  Moon,
  HardDrive,
  Download,
} from 'lucide-react';
import type { NavSection, ThemeMode } from '@/lib/types';
import { formatBytes } from '@/lib/audio-utils';
import { KovaLogo } from './KovaLogo';

interface SidebarProps {
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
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

const PRIMARY_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Vault', icon: Home },
  { id: 'albums', label: 'Albums', icon: Disc3 },
  { id: 'songs', label: 'Songs', icon: Music2 },
  { id: 'playlists', label: 'Playlists', icon: ListMusic },
];

const SYSTEM_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'upload', label: 'Upload Master', icon: Upload },
  { id: 'harvest', label: 'Harvest Bridge', icon: Radio },
  { id: 'sync', label: 'Cloud & Export', icon: Cloud },
  { id: 'platforms', label: 'Platforms', icon: MonitorSmartphone },
];

export function Sidebar({
  activeNav,
  onSelectNav,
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
    <aside className="hidden lg:flex lg:flex-col lg:w-[232px] lg:shrink-0 border-r border-[var(--kova-line)] bg-[var(--kova-surface)] h-full select-none">
      {/* Brand header */}
      <div className="px-5 pt-5 pb-4 border-b border-[var(--kova-line)] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onSelectNav('home')}
          className="flex items-center gap-2.5 text-left group cursor-pointer"
        >
          <KovaLogo size={18} className="text-[var(--kova-text)] shrink-0" />
          <div className="leading-none">
            <span className="block font-doto text-base font-bold tracking-[0.22em] text-[var(--kova-text)]">
              KOVA
            </span>
            <span className="block font-mono text-[9px] uppercase tracking-[0.18em] text-[var(--kova-muted)] mt-1 whitespace-nowrap">
              BY XENO
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          data-testid="theme-toggle"
          className="w-8 h-8 flex items-center justify-center border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] text-[var(--kova-text)] hover:border-[#ff5a1f] transition cursor-pointer"
          title={theme === 'dark' ? 'Switch to Braun Light Chassis' : 'Switch to Obsidian Dark Chassis'}
        >
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6" aria-label="Primary Vault Navigation">
        <div className="space-y-1">
          <div className="px-2.5 pb-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--kova-muted)]">
            Library
          </div>
          {PRIMARY_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`nav-${item.id}`}
                onClick={() => onSelectNav(item.id)}
                className={`w-full flex items-center justify-between px-2.5 py-2 text-sm transition cursor-pointer border-l-2 ${
                  active
                    ? 'border-[#ff5a1f] bg-[var(--kova-surface-alt)] text-[var(--kova-text)] font-medium'
                    : 'border-transparent text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)]/50'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 ${active ? 'text-[#ff5a1f]' : ''}`} />
                  <span>{item.label}</span>
                </span>
                {item.id === 'songs' && (
                  <span className="font-mono text-[10px] tabular-nums text-[var(--kova-muted)]">
                    {totalTracks}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="space-y-1">
          <div className="px-2.5 pb-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--kova-muted)]">
            Hardware & Bridge
          </div>
          {SYSTEM_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`nav-${item.id}`}
                onClick={() => onSelectNav(item.id)}
                className={`w-full flex items-center justify-between px-2.5 py-2 text-sm transition cursor-pointer border-l-2 ${
                  active
                    ? 'border-[#ff5a1f] bg-[var(--kova-surface-alt)] text-[var(--kova-text)] font-medium'
                    : 'border-transparent text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)]/50'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 ${active ? 'text-[#ff5a1f]' : ''}`} />
                  <span>{item.label}</span>
                </span>
              </button>
            );
          })}
        </div>

        {canInstallPwa && (
          <div className="px-2">
            <button
              type="button"
              onClick={onInstallPwa}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 border border-[#ff5a1f] text-[var(--kova-signal-text)] font-mono text-[11px] uppercase tracking-[0.12em] hover:bg-[#ff5a1f] hover:text-[#050505] transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Install Desktop PWA
            </button>
          </div>
        )}
      </nav>

      {/* Recessed Storage Meter & Vault Attribution */}
      <div className="p-4 border-t border-[var(--kova-line)] bg-[var(--kova-surface-alt)]/60 space-y-3">
        <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
          <span className="flex items-center gap-1.5">
            <HardDrive className="w-3 h-3 text-[#ff5a1f]" />
            Vault Storage
          </span>
          <span className="tabular-nums text-[var(--kova-text)]">{formatBytes(usedBytes)}</span>
        </div>

        {/* 24-segment LED meter */}
        <div className="grid grid-cols-12 gap-0.5" aria-label="Vault storage segments">
          {Array.from({ length: 24 }, (_, idx) => {
            const lit = idx < Math.max(2, activeSegments);
            return (
              <span
                key={idx}
                className={`h-2 transition-colors ${
                  lit ? 'bg-[#ff5a1f] kova-llseg' : 'bg-[var(--kova-line)]'
                }`}
                style={lit ? { animationDelay: `${idx * 60}ms` } : undefined}
              />
            );
          })}
        </div>

        <div className="flex items-center justify-between font-mono text-[10px] text-[var(--kova-muted)] tabular-nums">
          <span>{offlineCount} Offline Cached</span>
          <span>{formatBytes(quotaBytes)} Cap</span>
        </div>

        <div className="pt-2 border-t border-[var(--kova-line)] flex items-center justify-between font-mono text-[10px] text-[var(--kova-muted)]">
          <span className="truncate max-w-[130px]">
            {cloudUserName ? `SYNC · ${cloudUserName}` : 'LOCAL VAULT'}
          </span>
          <span className="text-[var(--kova-signal-text)] uppercase">XENO</span>
        </div>
      </div>
    </aside>
  );
}
