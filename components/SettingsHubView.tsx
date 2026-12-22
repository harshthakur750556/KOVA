'use client';

import React from 'react';
import Link from 'next/link';
import {
  Sun,
  Moon,
  MonitorSmartphone,
  Cloud,
  Radio,
  Keyboard,
  ArrowUpRight,
  HardDrive,
  Headphones,
  ShieldCheck,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';
import type {
  AudioSourceId,
  AudioSourcesState,
  InterfaceSkinId,
  NavSection,
  ThemeMode,
} from '@/lib/types';
import { formatBytes } from '@/lib/audio-utils';
import type { FeedbackCategory } from '@/lib/feedback';
import type { AppRuntimeKind } from '@/lib/platform-env';
import { canAccessAdmin, canAccessChosenSpace, type UserRole } from '@/lib/rbac';
import { useHostingStatus } from '@/hooks/use-hosting-status';
import { CreatorProfileCard } from './CreatorProfileCard';
import { FeedbackSectionCard } from './FeedbackSectionCard';
import { AudioSourcesPanel } from './AudioSourcesPanel';
import { InterfaceStyleCard } from './InterfaceStyleCard';
import { ChosenOnesSpaceCard } from './ChosenOnesSpaceCard';
import { OnlineMemberFinderCard } from './OnlineMemberFinderCard';
import { ScrollReveal } from './ScrollReveal';

interface SettingsHubViewProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  uiSkin: InterfaceSkinId;
  onSelectUiSkin: (skinId: InterfaceSkinId) => void;
  onResetUiSkin: () => void;
  sourcesState: AudioSourcesState;
  onToggleSource: (id: AudioSourceId) => void;
  onMoveSource: (id: AudioSourceId, direction: 'up' | 'down') => void;
  onAddAddon: (name: string, url: string) => string | null;
  onToggleAddon: (id: string) => void;
  onRemoveAddon: (id: string) => void;
  backgroundRunning: boolean;
  onToggleBackgroundRunning: () => void;
  cloudUserUid?: string | null;
  cloudUserName: string | null;
  cloudUserEmail?: string | null;
  cloudUserAvatar?: string | null;
  userRole?: UserRole;
  chosenStats?: {
    currentTrackTitle?: string;
    currentTrackArtist?: string;
    currentTrackCover?: string;
    currentTrackGenre?: string;
    topTrackTitle?: string;
    topTrackArtist?: string;
    topGenre?: string;
    totalMinutes: number;
    totalPlays: number;
  };
  onPlaySharedTrack?: (track: { title: string; artist: string; coverUrl?: string; genre?: string }) => void;
  /** Hide Apps & Downloads section on mobile viewports or installed native/desktop/PWA apps */
  hideAppsSection?: boolean;
  appRuntimeKind?: AppRuntimeKind;
  totalTracks: number;
  offlineCount: number;
  usedBytes: number;
  githubHandle: string;
  onNavigate: (nav: NavSection) => void;
  onOpenShortcuts: () => void;
  onPersistFeedback?: (entry: {
    id: string;
    rating: number;
    category: FeedbackCategory;
    message: string;
    senderAlias: string;
    createdAt: string;
  }) => Promise<void>;
}

export function SettingsHubView({
  theme,
  onToggleTheme,
  uiSkin,
  onSelectUiSkin,
  onResetUiSkin,
  sourcesState,
  onToggleSource,
  onMoveSource,
  onAddAddon,
  onToggleAddon,
  onRemoveAddon,
  backgroundRunning,
  onToggleBackgroundRunning,
  cloudUserUid = null,
  cloudUserName,
  cloudUserEmail = null,
  cloudUserAvatar = null,
  userRole = 'user',
  chosenStats,
  onPlaySharedTrack,
  hideAppsSection = false,
  appRuntimeKind = 'web',
  totalTracks,
  offlineCount,
  usedBytes,
  githubHandle,
  onNavigate,
  onOpenShortcuts,
  onPersistFeedback,
}: SettingsHubViewProps) {
  const showAdminAccess = canAccessAdmin(userRole);
  const showChosenSpace = canAccessChosenSpace(userRole);
  const isMobileApp = appRuntimeKind === 'mobile_app';
  const isDesktopApp = appRuntimeKind === 'desktop_app';
  const {
    services: hostingServices,
    summary: hostingSummary,
    checking: checkingHosts,
    refresh: refreshHosts,
  } = useHostingStatus();
  const backgroundDesc = isDesktopApp
    ? 'Keep playing in the system tray & resume last song on relaunch'
    : isMobileApp
      ? 'Keep playing with screen off & resume last song on reopen'
      : 'Keep playing in background tabs & resume last song on reload';

  return (
    <div className="space-y-7 max-w-6xl" data-testid="settings-hub-view">
      {/* Settings Header */}
      <header className="space-y-1.5 border-b border-[var(--kova-glass-border)] pb-5">
        <div className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--kova-signal-text)]">
          Preferences &amp; Sources
        </div>
        <h1 className="font-shoulders text-4xl sm:text-5xl uppercase tracking-tight text-[var(--kova-text)] leading-none">
          Settings
        </h1>
        <p className="text-xs sm:text-sm text-[var(--kova-muted)]">
          {hideAppsSection
            ? 'Manage full-track audio sources, background playback, appearance, cloud sync, and feedback.'
            : 'Manage full-track audio sources, background playback, appearance, native apps, and feedback.'}
        </p>
      </header>

      {/* Clean Server Status Box */}
      <div
        data-testid="settings-hosting-notice-box"
        className="max-w-2xl rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] backdrop-blur-2xl p-4 sm:p-5 shadow-[0_8px_28px_rgba(15,23,42,0.06)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.28)] space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  hostingSummary.allFunctional
                    ? 'bg-emerald-500'
                    : hostingSummary.functionalServices.length > 0
                      ? 'bg-emerald-500 animate-pulse'
                      : 'bg-amber-500 animate-pulse'
                }`}
              />
              <h2 className="text-sm font-bold tracking-tight text-[var(--kova-text)] truncate">
                {hostingSummary.headline}
              </h2>
            </div>
            <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
              {hostingSummary.noticeText}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void refreshHosts()}
              disabled={checkingHosts}
              aria-label="Refresh server status"
              title="Refresh server status"
              className="w-9 h-9 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] hover:border-[var(--kova-signal)]/60 flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${checkingHosts ? 'animate-spin' : ''}`} />
            </button>
            {!hideAppsSection && (
              <button
                type="button"
                data-testid="settings-hosting-apps-link"
                onClick={() => onNavigate('platforms')}
                aria-label="Open apps and downloads"
                title="Apps & Downloads"
                className="w-9 h-9 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] hover:border-[var(--kova-signal)]/60 flex items-center justify-center text-[var(--kova-signal-text)] hover:text-[var(--kova-text)] transition cursor-pointer"
              >
                <ArrowUpRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {hostingServices.map((service) => {
            const isFunctional = service.state === 'functional';
            const isProgress = service.state === 'under_progress';
            return (
              <a
                key={service.id}
                href={service.url}
                target="_blank"
                rel="noopener noreferrer"
                data-testid={`settings-hosting-chip-${service.id}`}
                className="group rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)]/80 hover:border-[var(--kova-signal)]/50 px-3.5 py-2.5 flex items-center justify-between gap-2.5 transition"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      isFunctional
                        ? 'bg-emerald-500'
                        : isProgress
                          ? 'bg-amber-500'
                          : 'bg-slate-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--kova-text)] truncate">
                      {service.shortLabel}
                    </div>
                    <div
                      className={`text-[10px] font-medium ${
                        isFunctional
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : isProgress
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-[var(--kova-muted)]'
                      }`}
                    >
                      {isFunctional ? 'Online' : isProgress ? 'Updating' : 'Checking'}
                    </div>
                  </div>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-[var(--kova-muted)] group-hover:text-[var(--kova-text)] shrink-0 transition-colors" />
              </a>
            );
          })}
        </div>
      </div>

      {/* Creator Admin Console Shortcut (Creator Only) */}
      {showAdminAccess && (
        <ScrollReveal
          as="section"
          y={14}
          data-testid="settings-member-access-section"
          className="rounded-3xl border border-[var(--kova-signal)]/25 bg-[var(--kova-glass-strong)] backdrop-blur-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_10px_30px_rgba(15,23,42,0.06)] dark:shadow-[0_14px_36px_rgba(0,0,0,0.28)]"
        >
          <div className="space-y-1 min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--kova-signal-text)]">
              Creator Operations
            </div>
            <h2 className="text-base font-semibold text-[var(--kova-text)] truncate">
              Creator Admin Console &amp; Live Vercel Analytics
            </h2>
            <p className="text-xs text-[var(--kova-muted)] truncate">
              Signed in as {cloudUserEmail || cloudUserName || 'Creator'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              href="/admin"
              data-testid="settings-btn-admin"
              className="h-10 px-4 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-[0_6px_18px_var(--kova-glow-a)] text-xs font-semibold inline-flex items-center gap-2 hover:brightness-105 active:scale-95 transition whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              Admin Console
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
            </Link>
          </div>
        </ScrollReveal>
      )}

      {/* Exclusive Chosen Ones Shared Space — Strictly Visible to Creator & Chosen Ones Only */}
      {showChosenSpace && (
        <ScrollReveal y={14} immediate>
          <ChosenOnesSpaceCard
            currentUid={cloudUserUid}
            currentDisplayName={cloudUserName || 'Chosen One'}
            currentAvatarUrl={cloudUserAvatar}
            userRole={userRole}
            currentSection="Settings"
            currentTrackTitle={chosenStats?.currentTrackTitle}
            currentTrackArtist={chosenStats?.currentTrackArtist}
            currentTrackCover={chosenStats?.currentTrackCover}
            currentTrackGenre={chosenStats?.currentTrackGenre}
            topTrackTitle={chosenStats?.topTrackTitle}
            topTrackArtist={chosenStats?.topTrackArtist}
            topGenre={chosenStats?.topGenre}
            totalMinutes={chosenStats?.totalMinutes ?? 0}
            totalPlays={chosenStats?.totalPlays ?? 0}
            onPlaySharedTrack={onPlaySharedTrack}
          />
        </ScrollReveal>
      )}

      {/* Exclusive Live Online Member Finder — Creator sees all active sessions (including guests), Chosen Ones see Chosen Circle only */}
      {showChosenSpace && (
        <ScrollReveal y={14} immediate>
          <OnlineMemberFinderCard
            userRole={userRole}
            onPlayTrack={onPlaySharedTrack}
          />
        </ScrollReveal>
      )}

      {/* Ordered Full-Track Audio Sources Manager */}
      <ScrollReveal y={16} immediate>
        <AudioSourcesPanel
          state={sourcesState}
          onToggleSource={onToggleSource}
          onMoveSource={onMoveSource}
          onAddAddon={onAddAddon}
          onToggleAddon={onToggleAddon}
          onRemoveAddon={onRemoveAddon}
        />
      </ScrollReveal>

      {/* Global Interface Style / Skins */}
      <ScrollReveal y={14} immediate>
        <InterfaceStyleCard
          uiSkin={uiSkin}
          activeTheme={theme}
          onSelectSkin={onSelectUiSkin}
          onResetSkin={onResetUiSkin}
        />
      </ScrollReveal>

      {/* Frosted Glass Settings Grid */}
      <ScrollReveal as="section" y={18} immediate className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Card 1: Playback & Background Running */}
        <div className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] backdrop-blur-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-2xl bg-[var(--kova-glass-strong)] border border-[var(--kova-glass-border)] flex items-center justify-center">
                <Headphones className="w-5 h-5 text-[var(--kova-signal)]" />
              </div>
              <span className="text-[11px] font-medium text-[var(--kova-signal-text)]">
                {backgroundRunning ? 'Background On' : 'Standard'}
              </span>
            </div>
            <h2 className="text-base font-semibold text-[var(--kova-text)]">Playback &amp; Background</h2>

            <div className="rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] px-3 py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--kova-text)]">Background Running</div>
                <div className="text-[11px] text-[var(--kova-muted)] leading-snug">
                  {backgroundDesc}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={backgroundRunning}
                data-testid="settings-bg-running-toggle"
                onClick={onToggleBackgroundRunning}
                aria-label={isDesktopApp ? 'Toggle Desktop Background Running' : isMobileApp ? 'Toggle Background Audio' : 'Toggle Web Background Running'}
                className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer border ${
                  backgroundRunning
                    ? 'bg-emerald-500 border-emerald-400/50'
                    : 'bg-[var(--kova-surface-alt)] border-[var(--kova-line)]'
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-5.5 h-5.5 rounded-full bg-white shadow transition-transform ${
                    backgroundRunning ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-[var(--kova-glass-border)]">
            <span className="text-[11px] text-[var(--kova-muted)]">Media Session Controls</span>
            {isMobileApp ? (
              <span className="text-[11px] font-medium text-[var(--kova-signal-text)]">Lock-Screen Active</span>
            ) : (
              <button
                type="button"
                onClick={onOpenShortcuts}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--kova-text)] hover:text-[var(--kova-signal)] cursor-pointer"
              >
                <Keyboard className="w-3.5 h-3.5" />
                Hotkeys
              </button>
            )}
          </div>
        </div>

        {/* Card 2: Appearance & Theme */}
        <div className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] backdrop-blur-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-2xl bg-[var(--kova-glass-strong)] border border-[var(--kova-glass-border)] flex items-center justify-center">
                {theme === 'dark' ? (
                  <Moon className="w-5 h-5 text-[var(--kova-signal)]" />
                ) : (
                  <Sun className="w-5 h-5 text-[var(--kova-signal)]" />
                )}
              </div>
              <span className="text-[11px] font-medium text-[var(--kova-muted)]">
                {theme === 'dark' ? 'Obsidian Glass' : 'Porcelain Glass'}
              </span>
            </div>
            <h2 className="text-base font-semibold text-[var(--kova-text)]">Appearance</h2>
            <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
              Frosted glass surfaces adapt smoothly between Dark and Light modes with automatic seasonal ambiance.
            </p>
          </div>

          <button
            type="button"
            data-testid="settings-theme-toggle"
            onClick={onToggleTheme}
            className="w-full h-10 rounded-xl bg-[var(--kova-glass-strong)] border border-[var(--kova-glass-border)] hover:border-[var(--kova-signal)] text-xs font-semibold text-[var(--kova-text)] inline-flex items-center justify-center gap-2 transition cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-[var(--kova-signal)]" /> : <Moon className="w-3.5 h-3.5 text-[var(--kova-signal)]" />}
            Switch to {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
          </button>
        </div>

        {/* Card 3: Native Apps & Installers (Desktop Web Only — Hidden on Mobile & Installed Apps) */}
        {!hideAppsSection && (
          <button
            type="button"
            data-testid="settings-card-apps"
            onClick={() => onNavigate('platforms')}
            className="group rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] hover:border-[var(--kova-signal)]/60 backdrop-blur-xl p-5 text-left transition cursor-pointer flex flex-col justify-between gap-4"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-2xl bg-[var(--kova-signal)]/14 border border-[var(--kova-signal)]/30 flex items-center justify-center">
                  <MonitorSmartphone className="w-5 h-5 text-[var(--kova-signal)]" />
                </div>
                <ArrowUpRight className="w-4 h-4 text-[var(--kova-muted)] group-hover:text-[var(--kova-signal)] transition" />
              </div>
              <h2 className="text-base font-semibold text-[var(--kova-text)]">Apps &amp; Downloads</h2>
              <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
                Get standalone Windows (.exe), Linux Debian (.deb), and Android (.apk) apps, or install the Web App directly.
              </p>
            </div>
            <div className="text-xs font-semibold text-[var(--kova-signal-text)]">
              Windows · Linux .deb · Android
            </div>
          </button>
        )}

        {/* Card 4: Services & Import */}
        <button
          type="button"
          data-testid="settings-card-services"
          onClick={() => onNavigate('harvest')}
          className="group rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] hover:border-[var(--kova-signal)]/60 backdrop-blur-xl p-5 text-left transition cursor-pointer flex flex-col justify-between gap-4"
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-2xl bg-[var(--kova-glass-strong)] border border-[var(--kova-glass-border)] flex items-center justify-center">
                <Radio className="w-5 h-5 text-[var(--kova-signal)]" />
              </div>
              <ArrowUpRight className="w-4 h-4 text-[var(--kova-muted)] group-hover:text-[var(--kova-signal)] transition" />
            </div>
            <h2 className="text-base font-semibold text-[var(--kova-text)]">Services &amp; Import</h2>
            <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
              Connect Spotify &amp; YouTube Music, import public playlists, or resolve any song link live.
            </p>
          </div>
          <div className="text-xs font-semibold text-[var(--kova-signal-text)]">
            Spotify · YouTube · M3U
          </div>
        </button>

        {/* Card 5: Cloud Sync */}
        <button
          type="button"
          data-testid="settings-card-cloud"
          onClick={() => onNavigate('sync')}
          className="group rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] hover:border-[var(--kova-signal)]/60 backdrop-blur-xl p-5 text-left transition cursor-pointer flex flex-col justify-between gap-4"
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-2xl bg-[var(--kova-glass-strong)] border border-[var(--kova-glass-border)] flex items-center justify-center">
                <Cloud className="w-5 h-5 text-[var(--kova-signal)]" />
              </div>
              <ArrowUpRight className="w-4 h-4 text-[var(--kova-muted)] group-hover:text-[var(--kova-signal)] transition" />
            </div>
            <h2 className="text-base font-semibold text-[var(--kova-text)]">Cloud Sync</h2>
            <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
              Keep playlists, listening history, and preferences synced across devices.
            </p>
          </div>
          <div className="text-xs font-semibold text-[var(--kova-signal-text)]">
            {cloudUserName ? `Connected · ${cloudUserName}` : 'Ready to Connect'}
          </div>
        </button>

        {/* Card 6: Offline Storage */}
        <div className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] backdrop-blur-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-2xl bg-[var(--kova-glass-strong)] border border-[var(--kova-glass-border)] flex items-center justify-center">
                <HardDrive className="w-5 h-5 text-[var(--kova-signal)]" />
              </div>
              <span className="text-xs font-mono tabular-nums text-[var(--kova-muted)]">
                {formatBytes(usedBytes)}
              </span>
            </div>
            <h2 className="text-base font-semibold text-[var(--kova-text)]">Offline Library</h2>
            <p className="text-xs text-[var(--kova-muted)] tabular-nums leading-relaxed">
              {offlineCount} of {totalTracks} songs saved locally for instant offline playback.
            </p>
          </div>
          <div className="h-1.5 rounded-full bg-[var(--kova-glass-border)] overflow-hidden">
            <div
              className="h-full bg-[var(--kova-signal)] rounded-full transition-all"
              style={{
                width: `${totalTracks > 0 ? Math.min(100, Math.round((offlineCount / totalTracks) * 100)) : 0}%`,
              }}
            />
          </div>
        </div>
      </ScrollReveal>

      {/* Creator Card ("About xeno" with live GitHub Profile) */}
      <ScrollReveal y={18}>
        <CreatorProfileCard githubHandle={githubHandle} />
      </ScrollReveal>

      {/* Private Star Rating & Feedback Section */}
      <ScrollReveal y={18} delay={0.04}>
        <FeedbackSectionCard onPersistCloud={onPersistFeedback} />
      </ScrollReveal>
    </div>
  );
}
