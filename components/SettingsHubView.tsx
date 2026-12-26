'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  BatteryCharging,
  Bug,
  Check,
  ChevronRight,
  Cloud,
  Download,
  ExternalLink,
  HardDrive,
  Headphones,
  Info,
  Keyboard,
  MonitorSmartphone,
  Moon,
  Palette,
  PictureInPicture2,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  UserCircle2,
  Wifi,
  X,
} from 'lucide-react';
import type {
  AndroidReleaseVersionInfo,
  AudioSourceId,
  AudioSourcesState,
  GitHubReleaseInfo,
  InterfaceSkinId,
  NavSection,
  ThemeMode,
} from '@/lib/types';
import { formatBytes } from '@/lib/audio-utils';
import type { FeedbackCategory } from '@/lib/feedback';
import type { AppRuntimeKind } from '@/lib/platform-env';
import { INTERFACE_SKINS } from '@/lib/interface-skins';
import {
  buildGitHubReleasesPageUrl,
  fetchClientLatestReleaseInfo,
  isNewerAndroidRelease,
} from '@/lib/release-links';
import { canAccessAdmin, canAccessChosenSpace, type UserRole } from '@/lib/rbac';
import { isBetaBuildMode, type BetaDiagnosticReportContext } from '@/lib/beta-logger';
import { useHostingStatus } from '@/hooks/use-hosting-status';
import { CreatorProfileCard } from './CreatorProfileCard';
import { FeedbackSectionCard } from './FeedbackSectionCard';
import { AudioSourcesPanel } from './AudioSourcesPanel';
import { InterfaceStyleCard } from './InterfaceStyleCard';
import { ChosenOnesSpaceCard } from './ChosenOnesSpaceCard';
import { OnlineMemberFinderCard } from './OnlineMemberFinderCard';
import { BetaDiagnosticsPanel } from './BetaDiagnosticsPanel';

type SettingsTabId = 'general' | 'appearance' | 'sources' | 'sync' | 'diagnostics' | 'circle' | 'about';

interface SettingsSectionMeta {
  id: SettingsTabId;
  label: string;
  subtitle: string;
  group: 'Studio' | 'Library & Data' | 'Community';
  icon: React.ComponentType<{ className?: string }>;
  keywords: string[];
}

interface InstalledAndroidAppInfo {
  versionName: string;
  versionCode: number;
  packageName?: string;
  isBetaClone?: boolean;
}

interface KovaAndroidUpdaterWindowBridge {
  getInstalledAppVersion?: () => string;
  downloadAndInstallApk?: (url: string, versionName: string) => boolean;
}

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
  batteryDataSaver?: boolean;
  onToggleBatteryDataSaver?: () => void;
  wifiOnlyAutoCache?: boolean;
  onToggleWifiOnlyAutoCache?: () => void;
  widgetOpen?: boolean;
  onToggleWidget?: () => void;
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
  diagContext?: BetaDiagnosticReportContext;
}

function SettingsRow({
  icon: Icon,
  title,
  description,
  right,
  onClick,
  testId,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  right?: React.ReactNode;
  onClick?: () => void;
  testId?: string;
}) {
  const content = (
    <>
      <div className="flex items-center gap-3.5 min-w-0 flex-1">
        <div className="w-10 h-10 rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] flex items-center justify-center shrink-0 text-[var(--kova-signal)]">
          <Icon className="w-4.5 h-4.5" />
        </div>
        <div className="min-w-0 text-left">
          <div className="text-sm font-semibold text-[var(--kova-text)] truncate">{title}</div>
          <div className="text-xs text-[var(--kova-muted)] leading-snug line-clamp-2">{description}</div>
        </div>
      </div>
      <div className="shrink-0 flex items-center gap-2">
        {right ?? (onClick ? <ChevronRight className="w-4 h-4 text-[var(--kova-muted)]" /> : null)}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        data-testid={testId}
        onClick={onClick}
        className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[var(--kova-surface-alt)]/55 transition cursor-pointer"
      >
        {content}
      </button>
    );
  }
  return (
    <div data-testid={testId} className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4">
      {content}
    </div>
  );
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
  batteryDataSaver = false,
  onToggleBatteryDataSaver,
  wifiOnlyAutoCache = true,
  onToggleWifiOnlyAutoCache,
  widgetOpen = false,
  onToggleWidget,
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
  diagContext,
}: SettingsHubViewProps) {
  const showAdminAccess = canAccessAdmin(userRole);
  const showChosenSpace = canAccessChosenSpace(userRole);
  const isMobileApp = appRuntimeKind === 'mobile_app';
  const isDesktopApp = appRuntimeKind === 'desktop_app';

  const [activeTab, setActiveTab] = useState<SettingsTabId>('general');
  const [query, setQuery] = useState('');
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [latestRelease, setLatestRelease] = useState<GitHubReleaseInfo | null>(null);
  const [installedApk, setInstalledApk] = useState<InstalledAndroidAppInfo | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const {
    services: hostingServices,
    summary: hostingSummary,
    checking: checkingHosts,
    refresh: refreshHosts,
  } = useHostingStatus();

  const readInstalledAndroidVersion = useCallback((): InstalledAndroidAppInfo | null => {
    if (typeof window === 'undefined') return null;
    const bridge = (window as unknown as { KovaAndroidUpdater?: KovaAndroidUpdaterWindowBridge })
      .KovaAndroidUpdater;
    if (!bridge?.getInstalledAppVersion) return null;
    try {
      const parsed = JSON.parse(bridge.getInstalledAppVersion()) as Partial<InstalledAndroidAppInfo>;
      return {
        versionName: String(parsed.versionName || '0.0.0'),
        versionCode: Number(parsed.versionCode || 0),
        packageName: parsed.packageName ? String(parsed.packageName) : undefined,
        isBetaClone: Boolean(parsed.isBetaClone),
      };
    } catch {
      return null;
    }
  }, []);

  const checkAppUpdates = useCallback(
    async (manual: boolean) => {
      setCheckingUpdate(true);
      if (manual) setUpdateError(null);
      try {
        const currentApk = readInstalledAndroidVersion();
        setInstalledApk(currentApk);
        const release = await fetchClientLatestReleaseInfo({ bypassCache: manual });
        if (release) {
          setLatestRelease(release);
          setUpdateError(null);
        } else if (manual) {
          setUpdateError('Could not reach release feed right now.');
        }
      } catch {
        if (manual) setUpdateError('Failed to check release status.');
      } finally {
        setCheckingUpdate(false);
      }
    },
    [readInstalledAndroidVersion],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void checkAppUpdates(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [checkAppUpdates]);

  const activeSkinDef = INTERFACE_SKINS.find((s) => s.id === uiSkin) || INTERFACE_SKINS[0];
  const enabledSourcesCount = sourcesState.sources.filter((s) => s.enabled).length;
  const offlinePct =
    totalTracks > 0 ? Math.min(100, Math.round((offlineCount / totalTracks) * 100)) : 0;

  const isInstalledBeta = Boolean(
    installedApk?.isBetaClone || installedApk?.packageName === 'com.xeno.kova.beta',
  );
  const showDeveloperTools = isBetaBuildMode() || isInstalledBeta;

  const androidVersionInfo: AndroidReleaseVersionInfo | null = isInstalledBeta
    ? latestRelease?.androidBetaVersion || null
    : latestRelease?.androidVersion || null;
  const hasNewerAndroidApk = Boolean(
    installedApk &&
      androidVersionInfo?.downloadUrl &&
      isNewerAndroidRelease(installedApk, androidVersionInfo),
  );
  const releasesPageUrl =
    latestRelease?.repoUrl || buildGitHubReleasesPageUrl('harshthakur750556/KOVA');

  const backgroundDesc = isDesktopApp
    ? 'Keep playing in the system tray & control music via floating widget'
    : isMobileApp
      ? 'Use KOVA Widgets cleanly for screen-off playback if Android suspends background tabs'
      : 'Keep playing in background tabs or launch the floating KOVA widget';

  const sections = useMemo<SettingsSectionMeta[]>(() => {
    const list: SettingsSectionMeta[] = [
      {
        id: 'general',
        label: 'General',
        subtitle: backgroundRunning ? 'Background & Widget Ready' : 'Standard playback',
        group: 'Studio',
        icon: SlidersHorizontal,
        keywords: ['playback', 'background', 'widget', 'update', 'version', 'hotkeys', 'shortcuts', 'status', 'server', 'account', 'profile'],
      },
      {
        id: 'appearance',
        label: 'Themes & Profiles',
        subtitle: `${activeSkinDef.name} · ${theme === 'dark' ? 'Dark' : 'Light'}`,
        group: 'Studio',
        icon: Palette,
        keywords: ['theme', 'dark', 'light', 'skin', 'appearance', 'style', 'colors', 'corners', 'glass', 'profile'],
      },
      {
        id: 'sources',
        label: 'Audio Sources',
        subtitle: `${enabledSourcesCount} active in priority`,
        group: 'Studio',
        icon: Radio,
        keywords: ['source', 'jiosaavn', 'youtube', 'ytdlp', 'saavn', 'audius', 'invidious', 'piped', 'jamendo', 'addon', 'priority', 'stream'],
      },
      {
        id: 'sync',
        label: 'Sync & Storage',
        subtitle: `${offlineCount} offline · ${formatBytes(usedBytes)}`,
        group: 'Library & Data',
        icon: Cloud,
        keywords: ['cloud', 'sync', 'storage', 'offline', 'cache', 'import', 'spotify', 'm3u', 'download', 'apps', 'apk'],
      },
    ];

    if (showDeveloperTools) {
      list.push({
        id: 'diagnostics',
        label: 'Developer Tools',
        subtitle: 'Logs, crash traces & feature registry',
        group: 'Library & Data',
        icon: Bug,
        keywords: ['beta', 'developer', 'log', 'logs', 'diagnostics', 'registry', 'features', 'bug', 'debug', 'report', 'export', 'widget', 'trace'],
      });
    }

    if (showChosenSpace || showAdminAccess) {
      list.push({
        id: 'circle',
        label: showChosenSpace ? 'Chosen Circle' : 'Creator Admin',
        subtitle: showAdminAccess ? 'Admin & live presence' : 'Shared space',
        group: 'Community',
        icon: Sparkles,
        keywords: ['chosen', 'circle', 'admin', 'creator', 'online', 'presence', 'members', 'console'],
      });
    }

    list.push({
      id: 'about',
      label: 'About & Feedback',
      subtitle: `@${githubHandle}`,
      group: 'Community',
      icon: Info,
      keywords: ['about', 'xeno', 'github', 'feedback', 'rating', 'bug', 'support'],
    });

    return list;
  }, [
    backgroundRunning,
    activeSkinDef.name,
    theme,
    enabledSourcesCount,
    offlineCount,
    usedBytes,
    showDeveloperTools,
    showChosenSpace,
    showAdminAccess,
    githubHandle,
  ]);

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sections;
    return sections.filter(
      (s) =>
        s.label.toLowerCase().includes(q) ||
        s.subtitle.toLowerCase().includes(q) ||
        s.keywords.some((k) => k.includes(q)),
    );
  }, [query, sections]);

  const effectiveTab: SettingsTabId = useMemo(() => {
    if (sections.some((s) => s.id === activeTab)) return activeTab;
    return 'general';
  }, [sections, activeTab]);

  const groupedDesktopSections = useMemo(() => {
    const groups: Array<{ title: SettingsSectionMeta['group']; items: SettingsSectionMeta[] }> = [
      { title: 'Studio', items: [] },
      { title: 'Library & Data', items: [] },
      { title: 'Community', items: [] },
    ];
    for (const item of filteredSections) {
      groups.find((g) => g.title === item.group)?.items.push(item);
    }
    return groups.filter((g) => g.items.length > 0);
  }, [filteredSections]);

  const currentMeta = sections.find((s) => s.id === effectiveTab) || sections[0];
  const roleLabel =
    userRole === 'admin'
      ? 'Creator'
      : userRole === 'vip'
        ? 'Chosen One'
        : cloudUserName
          ? 'Member'
          : 'Local Guest';

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-8" data-testid="settings-hub-view">
      {/* Editorial Header + Rounded Search Pill */}
      <header className="space-y-5 border-b border-[var(--kova-line)] pb-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="font-mono text-[10.5px] font-medium uppercase tracking-[0.18em] text-[var(--kova-signal-text)]">
              Studio Workspace
            </div>
            <h1 className="font-editorial text-[36px] sm:text-[46px] font-normal tracking-[-0.025em] text-[var(--kova-text)] leading-none">
              Settings
            </h1>
            <p className="text-xs sm:text-sm text-[var(--kova-muted)]">
              Audio sources, appearance, cloud vault, and playback controls.
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[var(--kova-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                const next = e.target.value;
                setQuery(next);
                const q = next.trim().toLowerCase();
                if (q) {
                  const match = sections.find(
                    (s) =>
                      s.label.toLowerCase().includes(q) ||
                      s.keywords.some((k) => k.includes(q)),
                  );
                  if (match) setActiveTab(match.id);
                }
              }}
              placeholder="Search settings…"
              aria-label="Search settings sections"
              className="w-full h-10 pl-10 pr-9 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] text-xs text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] focus:outline-none focus:border-[var(--kova-signal)]/60 transition"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear settings search"
                className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Sleek Account & Theme Summary Card */}
        <div
          data-testid="settings-profile-theme-strip"
          className="rounded-[24px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        >
          <button
            type="button"
            onClick={() => onNavigate('signin')}
            className="flex items-center gap-3.5 text-left min-w-0 group cursor-pointer"
          >
            {cloudUserAvatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={cloudUserAvatar}
                alt={cloudUserName || 'Profile'}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-full object-cover border border-[var(--kova-glass-border)] shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-[var(--kova-surface-alt)] border border-[var(--kova-glass-border)] flex items-center justify-center shrink-0 text-[var(--kova-signal)]">
                <UserCircle2 className="w-6 h-6" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-editorial text-[20px] leading-tight text-[var(--kova-text)] truncate group-hover:text-[var(--kova-signal-text)] transition">
                  {cloudUserName || 'Local Profile'}
                </span>
                <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] text-[var(--kova-muted)] shrink-0">
                  {roleLabel}
                </span>
              </div>
              <div className="text-xs text-[var(--kova-muted)] truncate mt-0.5">
                {cloudUserEmail || 'Tap to sign in and sync your library'}
              </div>
            </div>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {showAdminAccess && (
              <Link
                href="/admin"
                data-testid="settings-header-btn-admin"
                className="h-9 px-4 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105 active:scale-95 transition whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                Admin Console
                <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
              </Link>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} mode`}
              className="h-9 px-3.5 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-glass-border-hover)] text-xs font-medium text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
              )}
              {theme === 'dark' ? 'Obsidian' : 'Light'}
            </button>

            <div className="flex items-center gap-1.5 overflow-x-auto py-0.5 no-scrollbar">
              {INTERFACE_SKINS.map((skin) => {
                const selected = skin.id === uiSkin;
                const p = theme === 'dark' ? skin.dark : skin.light;
                return (
                  <button
                    key={skin.id}
                    type="button"
                    onClick={() => onSelectUiSkin(skin.id)}
                    title={`${skin.name} theme profile`}
                    className={`h-9 px-3 rounded-full border text-xs font-medium inline-flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
                      selected
                        ? 'border-[var(--kova-signal)]/60 bg-[var(--kova-signal)]/12 text-[var(--kova-text)]'
                        : 'border-[var(--kova-glass-border)] bg-transparent text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-white/20 shrink-0"
                      style={{ backgroundColor: p.signal }}
                    />
                    <span className="truncate max-w-[84px]">{skin.name.split(' ')[0]}</span>
                    {selected && <Check className="w-3 h-3 text-[var(--kova-signal)] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile / Tablet Horizontal Pill Tabs */}
      <nav
        aria-label="Settings categories"
        className="lg:hidden flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar"
      >
        {filteredSections.map((sec) => {
          const Icon = sec.icon;
          const active = effectiveTab === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              data-testid={`settings-tab-${sec.id}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => setActiveTab(sec.id)}
              className={`shrink-0 h-9 px-4 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                active
                  ? 'border-transparent bg-[var(--kova-text)] text-[var(--kova-bg)]'
                  : 'border-[var(--kova-glass-border)] bg-[var(--kova-surface)] text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{sec.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Desktop Editorial Master-Detail Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[238px_minmax(0,1fr)] gap-7 items-start">
        <aside className="hidden lg:block sticky top-6 rounded-[24px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-3 space-y-4">
          {groupedDesktopSections.map((group) => (
            <div key={group.title} className="space-y-1">
              <div className="px-3 pb-1 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[var(--kova-muted)]">
                {group.title}
              </div>
              {group.items.map((sec) => {
                const Icon = sec.icon;
                const active = effectiveTab === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    data-testid={`settings-rail-${sec.id}`}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setActiveTab(sec.id)}
                    className={`w-full relative rounded-full px-3.5 py-2.5 flex items-center gap-2.5 text-left transition cursor-pointer ${
                      active
                        ? 'bg-[var(--kova-text)] text-[var(--kova-bg)] font-semibold'
                        : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="text-[12.5px] truncate">{sec.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </aside>

        {/* Active Settings Pane */}
        <div className="min-w-0 space-y-6">
          {/* Active Section Header */}
          <div className="flex items-center justify-between gap-3 px-1">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-[var(--kova-text)]">
                {currentMeta.label}
              </h2>
              <p className="text-xs text-[var(--kova-muted)]">{currentMeta.subtitle}</p>
            </div>
            {effectiveTab !== 'appearance' && (
              <button
                type="button"
                onClick={() => setActiveTab('appearance')}
                className="hidden sm:inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface)] text-[11px] font-medium text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:border-[var(--kova-signal)]/50 transition cursor-pointer"
              >
                <Palette className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                {activeSkinDef.name}
              </button>
            )}
          </div>

          {/* SECTION 1: GENERAL */}
          {effectiveTab === 'general' && (
            <div className="space-y-5">
              {showDeveloperTools && (
                <BetaDiagnosticsPanel
                  compact
                  diagContext={{
                    ...diagContext,
                    installedVersionName: installedApk?.versionName ?? diagContext?.installedVersionName,
                    installedVersionCode: installedApk?.versionCode ?? diagContext?.installedVersionCode,
                  }}
                  onOpenFullTab={() => setActiveTab('diagnostics')}
                />
              )}

              {/* Background Playback & Explicit Widget Guidance Box */}
              <section className="rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] overflow-hidden divide-y divide-[var(--kova-line)]">
                <SettingsRow
                  icon={Headphones}
                  title="Background Playback"
                  description={backgroundDesc}
                  right={
                    <button
                      type="button"
                      role="switch"
                      aria-checked={backgroundRunning}
                      data-testid="settings-bg-running-toggle"
                      onClick={onToggleBackgroundRunning}
                      aria-label={
                        isDesktopApp
                          ? 'Toggle Desktop Background Running'
                          : isMobileApp
                            ? 'Toggle Background Audio'
                            : 'Toggle Web Background Running'
                      }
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
                  }
                />

                {onToggleBatteryDataSaver && (
                  <SettingsRow
                    icon={BatteryCharging}
                    title="Battery & Data Saver"
                    description="Lower streaming bitrate on cellular, pause hero/visual loops, skip prefetching, and slow background ticks."
                    right={
                      <button
                        type="button"
                        role="switch"
                        aria-checked={batteryDataSaver}
                        data-testid="settings-battery-saver-toggle"
                        onClick={onToggleBatteryDataSaver}
                        aria-label="Toggle Battery and Data Saver"
                        className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer border ${
                          batteryDataSaver
                            ? 'bg-emerald-500 border-emerald-400/50'
                            : 'bg-[var(--kova-surface-alt)] border-[var(--kova-line)]'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 left-0.5 w-5.5 h-5.5 rounded-full bg-white shadow transition-transform ${
                            batteryDataSaver ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    }
                  />
                )}

                {onToggleWifiOnlyAutoCache && (
                  <SettingsRow
                    icon={Wifi}
                    title="Wi-Fi Only Auto-Caching"
                    description="Only auto-save songs for offline playback on Wi-Fi or unmetered connections to avoid duplicate cellular downloads."
                    right={
                      <button
                        type="button"
                        role="switch"
                        aria-checked={wifiOnlyAutoCache}
                        data-testid="settings-wifi-only-cache-toggle"
                        onClick={onToggleWifiOnlyAutoCache}
                        aria-label="Toggle Wi-Fi Only Auto-Caching"
                        className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer border ${
                          wifiOnlyAutoCache
                            ? 'bg-emerald-500 border-emerald-400/50'
                            : 'bg-[var(--kova-surface-alt)] border-[var(--kova-line)]'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 left-0.5 w-5.5 h-5.5 rounded-full bg-white shadow transition-transform ${
                            wifiOnlyAutoCache ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    }
                  />
                )}

                {/* Widget Background Playback Box */}
                <div
                  data-testid="settings-bg-widget-box"
                  className="px-4 sm:px-5 py-4 bg-[var(--kova-surface-alt)]/45 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 text-xs font-bold text-[var(--kova-text)]">
                        <PictureInPicture2 className="w-4 h-4 text-[var(--kova-signal)] shrink-0" />
                        <span>Run Music in Background via KOVA Widget</span>
                      </div>
                      <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
                        If the system background daemon sleeps or stalls when minimizing, start playback directly from the KOVA Widget — it streams audio natively in the foreground service and syncs live state back into the app &amp; Insights Deck.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {onToggleWidget && (
                      <button
                        type="button"
                        data-testid="settings-open-widget-btn"
                        onClick={onToggleWidget}
                        className="h-9 px-3.5 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105 transition cursor-pointer"
                      >
                        <PictureInPicture2 className="w-3.5 h-3.5" />
                        {widgetOpen ? 'Hide Floating Widget' : 'Open Floating Widget'}
                      </button>
                    )}
                    <button
                      type="button"
                      data-testid="settings-widget-insights-btn"
                      onClick={() => onNavigate('insights')}
                      className="h-9 px-3.5 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)]/60 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer"
                    >
                      Widget Deck in Insights
                      <ArrowUpRight className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                    </button>
                  </div>
                </div>

                <SettingsRow
                  icon={theme === 'dark' ? Moon : Sun}
                  title="Appearance & Theme"
                  description={`${activeSkinDef.name} · ${theme === 'dark' ? 'Obsidian Dark' : 'Porcelain Light'}`}
                  right={
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-testid="settings-theme-toggle"
                        onClick={onToggleTheme}
                        className="h-9 px-3 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)]/60 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer"
                      >
                        {theme === 'dark' ? (
                          <Sun className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                        ) : (
                          <Moon className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                        )}
                        {theme === 'dark' ? 'Light' : 'Dark'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('appearance')}
                        className="h-9 px-3 rounded-xl border border-[var(--kova-line)] bg-transparent hover:bg-[var(--kova-surface-alt)] text-xs font-semibold text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition cursor-pointer"
                      >
                        Profiles
                      </button>
                    </div>
                  }
                />

                <SettingsRow
                  icon={Radio}
                  title="Full-Track Audio Sources"
                  description={`${enabledSourcesCount} sources enabled with automatic full-song verification & failover`}
                  onClick={() => setActiveTab('sources')}
                />

                <SettingsRow
                  icon={HardDrive}
                  title="Offline Library"
                  description={`${offlineCount} of ${totalTracks} tracks saved locally (${formatBytes(usedBytes)})`}
                  onClick={() => setActiveTab('sync')}
                  right={
                    <div className="flex items-center gap-2.5">
                      <span className="hidden sm:block text-xs font-mono tabular-nums text-[var(--kova-muted)]">
                        {offlinePct}%
                      </span>
                      <ChevronRight className="w-4 h-4 text-[var(--kova-muted)]" />
                    </div>
                  }
                />

                {!isMobileApp && (
                  <SettingsRow
                    icon={Keyboard}
                    title="Keyboard Shortcuts"
                    description="Space play/pause, N/P skip, L lyrics, Q queue, W floating widget"
                    onClick={onOpenShortcuts}
                  />
                )}
              </section>

              {/* App Updates & Version Card */}
              <section
                data-testid="settings-updates-box"
                className="rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--kova-signal-text)]">
                      App Updates &amp; Version
                    </div>
                    <div className="text-sm font-semibold text-[var(--kova-text)] truncate">
                      {hasNewerAndroidApk && androidVersionInfo
                        ? `Update Ready: v${androidVersionInfo.versionName}`
                        : latestRelease
                          ? `Latest Release: ${latestRelease.tagName || latestRelease.releaseName}`
                          : 'Release Feed Ready'}
                    </div>
                    <div className="text-xs text-[var(--kova-muted)] truncate">
                      {installedApk
                        ? `Installed APK v${installedApk.versionName} (build ${installedApk.versionCode})`
                        : 'Web / Desktop runtime'}
                      {updateError ? ` · ${updateError}` : ''}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void checkAppUpdates(true)}
                      disabled={checkingUpdate}
                      className="h-9 px-3 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)]/60 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
                      {checkingUpdate ? 'Checking...' : 'Check Updates'}
                    </button>

                    {hasNewerAndroidApk && androidVersionInfo ? (
                      <button
                        type="button"
                        onClick={() => {
                          const bridge = (
                            window as unknown as {
                              KovaAndroidUpdater?: KovaAndroidUpdaterWindowBridge;
                            }
                          ).KovaAndroidUpdater;
                          bridge?.downloadAndInstallApk?.(
                            androidVersionInfo.downloadUrl,
                            androidVersionInfo.versionName,
                          );
                        }}
                        className="h-9 px-3.5 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105 transition cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Install v{androidVersionInfo.versionName}
                      </button>
                    ) : (
                      <a
                        href={releasesPageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-9 px-3 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)]/60 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition"
                      >
                        Releases
                        <ExternalLink className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                      </a>
                    )}
                  </div>
                </div>
              </section>

              {/* Quick Jump Tiles */}
              <div className={`grid grid-cols-1 ${hideAppsSection ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-3`}>
                <button
                  type="button"
                  data-testid="settings-card-services"
                  onClick={() => onNavigate('harvest')}
                  className="group rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)]/60 p-4 text-left transition cursor-pointer space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <Radio className="w-4.5 h-4.5 text-[var(--kova-signal)]" />
                    <ArrowUpRight className="w-4 h-4 text-[var(--kova-muted)] group-hover:text-[var(--kova-signal)] transition" />
                  </div>
                  <div className="text-sm font-semibold text-[var(--kova-text)]">Services &amp; Import</div>
                  <div className="text-[11px] text-[var(--kova-muted)]">Spotify · YouTube · M3U</div>
                </button>

                <button
                  type="button"
                  data-testid="settings-card-cloud"
                  onClick={() => onNavigate('sync')}
                  className="group rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)]/60 p-4 text-left transition cursor-pointer space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <Cloud className="w-4.5 h-4.5 text-[var(--kova-signal)]" />
                    <ArrowUpRight className="w-4 h-4 text-[var(--kova-muted)] group-hover:text-[var(--kova-signal)] transition" />
                  </div>
                  <div className="text-sm font-semibold text-[var(--kova-text)]">Cloud Sync</div>
                  <div className="text-[11px] text-[var(--kova-muted)] truncate">
                    {cloudUserName ? `Connected · ${cloudUserName}` : 'Ready to connect'}
                  </div>
                </button>

                {!hideAppsSection && (
                  <button
                    type="button"
                    data-testid="settings-card-apps"
                    onClick={() => onNavigate('platforms')}
                    className="group rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)]/60 p-4 text-left transition cursor-pointer space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <MonitorSmartphone className="w-4.5 h-4.5 text-[var(--kova-signal)]" />
                      <ArrowUpRight className="w-4 h-4 text-[var(--kova-muted)] group-hover:text-[var(--kova-signal)] transition" />
                    </div>
                    <div className="text-sm font-semibold text-[var(--kova-text)]">Apps &amp; Downloads</div>
                    <div className="text-[11px] text-[var(--kova-muted)]">Windows · Linux · Android</div>
                  </button>
                )}
              </div>

              {/* Futuristic Active Site & Node Telemetry Console */}
              <div
                data-testid="settings-hosting-notice-box"
                className="relative rounded-[26px] border border-[var(--kova-glass-border)] bg-[var(--kova-bg)] overflow-hidden"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-[var(--kova-signal)]/65 to-transparent"
                />
                <div className="p-4 sm:p-5 bg-[linear-gradient(135deg,rgba(232,111,63,0.06)_0%,transparent_48%)] space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="relative mt-1 flex items-center justify-center w-6 h-6 rounded-full border border-white/12 bg-[var(--kova-surface)] shrink-0">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            hostingSummary.functionalServices.length > 0
                              ? 'bg-[#e86f3f]'
                              : 'bg-white/40'
                          }`}
                        />
                        {hostingSummary.functionalServices.length > 0 && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-0 rounded-full border border-[#e86f3f]/40 animate-ping"
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-[var(--kova-signal-text)]">
                          Active Deployment · Live Nodes
                        </div>
                        <div className="font-editorial text-[21px] leading-tight text-[var(--kova-text)] truncate mt-0.5">
                          {hostingSummary.headline}
                        </div>
                        <div className="text-[11.5px] text-[var(--kova-muted)] leading-snug mt-1">
                          {hostingSummary.noticeText}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void refreshHosts()}
                        disabled={checkingHosts}
                        aria-label="Refresh server status"
                        title="Refresh server status"
                        className="w-9 h-9 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)]/55 flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${checkingHosts ? 'animate-spin' : ''}`} />
                      </button>
                      {!hideAppsSection && (
                        <button
                          type="button"
                          data-testid="settings-hosting-apps-link"
                          onClick={() => onNavigate('platforms')}
                          aria-label="Open apps and downloads"
                          title="Apps & Downloads"
                          className="w-9 h-9 rounded-full bg-[var(--kova-text)] text-[var(--kova-bg)] hover:brightness-95 flex items-center justify-center transition cursor-pointer"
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
                          className="group relative rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)]/50 px-3.5 py-3 flex items-center justify-between gap-2.5 transition overflow-hidden"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                isFunctional
                                  ? 'bg-[#e86f3f]'
                                  : isProgress
                                    ? 'bg-amber-400'
                                    : 'bg-white/30'
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="text-[12.5px] font-semibold text-[var(--kova-text)] truncate">
                                {service.shortLabel}
                              </div>
                              <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--kova-muted)] mt-0.5">
                                {isFunctional ? 'ACTIVE · ONLINE' : isProgress ? 'UPDATING' : 'PROBING'}
                              </div>
                            </div>
                          </div>
                          <ExternalLink className="w-3.5 h-3.5 text-[var(--kova-muted)] group-hover:text-[var(--kova-signal)] transition shrink-0" />
                        </a>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 2: THEMES & STYLE */}
          {effectiveTab === 'appearance' && (
            <InterfaceStyleCard
              uiSkin={uiSkin}
              activeTheme={theme}
              onSelectSkin={onSelectUiSkin}
              onResetSkin={onResetUiSkin}
              onToggleTheme={onToggleTheme}
            />
          )}

          {/* SECTION 3: AUDIO SOURCES */}
          {effectiveTab === 'sources' && (
            <AudioSourcesPanel
              state={sourcesState}
              onToggleSource={onToggleSource}
              onMoveSource={onMoveSource}
              onAddAddon={onAddAddon}
              onToggleAddon={onToggleAddon}
              onRemoveAddon={onRemoveAddon}
            />
          )}

          {/* SECTION 4: SYNC & STORAGE */}
          {effectiveTab === 'sync' && (
            <div className="space-y-4">
              {/* Storage Meter Card */}
              <section className="rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-5 sm:p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] flex items-center justify-center text-[var(--kova-signal)]">
                      <HardDrive className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-[var(--kova-text)]">Offline Library Cache</h3>
                      <p className="text-xs text-[var(--kova-muted)]">
                        {offlineCount} of {totalTracks} tracks stored locally for instant offline playback
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-mono font-semibold tabular-nums text-[var(--kova-text)]">
                      {formatBytes(usedBytes)}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-[var(--kova-muted)]">
                      {offlinePct}% cached
                    </div>
                  </div>
                </div>
                <div className="h-2 rounded-full bg-[var(--kova-surface-alt)] border border-[var(--kova-line)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--kova-signal)] rounded-full transition-all duration-300"
                    style={{ width: `${offlinePct}%` }}
                  />
                </div>
              </section>

              {/* Sync & Import Rows */}
              <section className="rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] overflow-hidden divide-y divide-[var(--kova-line)]">
                <SettingsRow
                  icon={Cloud}
                  title="Cloud Sync & Account"
                  description={
                    cloudUserName
                      ? `Synced as ${cloudUserName}${cloudUserEmail ? ` (${cloudUserEmail})` : ''}`
                      : 'Sign in to keep playlists, queues, likes, and history synced across devices'
                  }
                  onClick={() => onNavigate('sync')}
                />
                <SettingsRow
                  icon={Radio}
                  title="Services & Playlist Import"
                  description="Import Spotify, YouTube Music, or M3U playlists and resolve songs live"
                  onClick={() => onNavigate('harvest')}
                />
                {!hideAppsSection && (
                  <SettingsRow
                    icon={MonitorSmartphone}
                    title="Apps & Downloads"
                    description="Install KOVA for Windows (.exe), Linux (.deb), or Android (.apk)"
                    onClick={() => onNavigate('platforms')}
                  />
                )}
              </section>
            </div>
          )}

          {/* SECTION 4B: DEVELOPER TOOLS (BETA ONLY) */}
          {effectiveTab === 'diagnostics' && showDeveloperTools && (
            <BetaDiagnosticsPanel
              diagContext={{
                ...diagContext,
                installedVersionName: installedApk?.versionName ?? diagContext?.installedVersionName,
                installedVersionCode: installedApk?.versionCode ?? diagContext?.installedVersionCode,
              }}
            />
          )}

          {/* SECTION 5: CHOSEN CIRCLE & CREATOR ADMIN */}
          {effectiveTab === 'circle' && (showChosenSpace || showAdminAccess) && (
            <div className="space-y-5">
              {showAdminAccess && (
                <section
                  data-testid="settings-member-access-section"
                  className="rounded-3xl border border-[var(--kova-signal)]/30 bg-[var(--kova-surface)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--kova-signal-text)]">
                      Creator Operations
                    </div>
                    <h3 className="text-base font-bold text-[var(--kova-text)] truncate">
                      Creator Admin Console &amp; Live Analytics
                    </h3>
                    <p className="text-xs text-[var(--kova-muted)] truncate">
                      Signed in as {cloudUserEmail || cloudUserName || 'Creator'}
                    </p>
                  </div>
                  <Link
                    href="/admin"
                    data-testid="settings-btn-admin"
                    className="h-10 px-4 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-2 hover:brightness-105 active:scale-95 transition whitespace-nowrap shrink-0"
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    Admin Console
                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                  </Link>
                </section>
              )}

              {showChosenSpace && (
                <>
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
                  <OnlineMemberFinderCard
                    userRole={userRole}
                    onPlayTrack={onPlaySharedTrack}
                  />
                </>
              )}
            </div>
          )}

          {/* SECTION 6: ABOUT & FEEDBACK */}
          {effectiveTab === 'about' && (
            <div className="space-y-5">
              <CreatorProfileCard githubHandle={githubHandle} />
              <FeedbackSectionCard onPersistCloud={onPersistFeedback} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
