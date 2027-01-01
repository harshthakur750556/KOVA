'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import type { User } from 'firebase/auth';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  Play,
  RefreshCw,
  Sun,
  Moon,
  PictureInPicture2,
  Cloud,
  ListMusic,
  Loader2,
  X,
  Disc3,
  UserRound,
  Flame,
  Sparkles,
  Share2,
  Music2,
  History,
  Shuffle,
  Infinity as InfinityIcon,
  Monitor,
  Terminal,
  Smartphone,
  Globe,
  Download,
  ExternalLink,
  LogIn,
  LogOut,
  KeyRound,
  ChevronDown,
  ChevronRight,
  Pause,
  SkipForward,
  BarChart3,
  Settings,
  ShieldCheck,
  Maximize2,
  Activity,
} from 'lucide-react';
import type {
  ArtistPageData,
  ArtistProfile,
  AudioSourceId,
  AudioSourcesState,
  ConnectedAccount,
  DiscoverGenreTab,
  EqBands,
  GitHubReleaseInfo,
  HeadphoneProfile,
  InterfaceSkinId,
  ListeningEvent,
  LiveAlbumCard,
  LyricLine,
  NavSection,
  PersistedPlaybackState,
  Playlist,
  QualityMode,
  QueueSourceInfo,
  RankedArtistEntry,
  ReleaseTargetId,
  RightDockTab,
  SeasonId,
  SleepTimerMode,
  ThemeMode,
  Track,
} from '@/lib/types';
import {
  RELEASE_TARGET_SPECS,
  buildDirectDownloadEndpoint,
  buildGitHubReleasesPageUrl,
} from '@/lib/release-links';
import {
  formatCodecBadge,
} from '@/lib/audio-utils';
import { splitArtistNames } from '@/lib/artist-parser';
import { decodeSharedPlaylist } from '@/lib/playlist-share';
import {
  REPEAT_STORAGE_KEY,
  coerceRepeatForMode,
  loadRepeatPreference,
  nativeToRepeatCount,
  ordinalToRepeatMode,
  repeatCountToNative,
  repeatModeToOrdinal,
  resolveCompletionWithRepeatCount,
  saveRepeatPreference,
  type RepeatCount,
  type RepeatMode,
} from '@/lib/repeat-logic';
import { HEADPHONE_PROFILE_EQ, KovaAudioEngine } from '@/lib/audio-engine';
import { KovaBackgroundDaemon } from '@/lib/background-daemon';
import { AndroidUpdateBanner } from '@/components/AndroidUpdateBanner';
import { FeaturesShowcaseModal } from '@/components/FeaturesShowcaseModal';
import { buildClockSyncedWaveFrame, type AudioWaveFrame } from '@/lib/audio-wave';
import {
  getAppRuntimeKind,
  isInstalledAppEnvironment,
  readBrowserPlatformSignals,
  shouldHideAppsSectionInSettings,
  shouldShowCloudSessionCard,
  type PlatformEnvSignals,
} from '@/lib/platform-env';
import {
  cacheDirectStreamForOffline,
  evictIfOverBudget,
  getOfflineAudioBlob,
  getOfflineVaultStats,
  isCompleteHttpAudioResponse,
  listValidOfflineTrackIds,
  MAX_OFFLINE_AUTO_CACHE_BYTES,
  minValidOfflineAudioBytes,
  normalizeAudioBlobMime,
  pruneUndersizedOfflineBlobs,
  removeOfflineAudioBlob,
  removeOfflineTracksForPlaylist,
  saveOfflineAudioBlob,
  touchOfflineAudioRecord,
} from '@/lib/offline-vault';
import { downloadTrackFileLocally } from '@/lib/download-track';
import { installGlobalBetaErrorHooks, logBetaEvent } from '@/lib/beta-logger';
import { getActiveLyricIndex, parseLrc } from '@/lib/lyrics-engine';
import {
  clearAllListeningEventsFromCloud,
  getOrCreateClientSessionId,
  markChosenMemberOffline,
  pauseFirestoreNetwork,
  processAuthRedirectResult,
  recordPlatformActivity,
  reportOnlineDirectoryHeartbeat,
  reportPresenceHeartbeat,
  resumeFirestoreNetwork,
  saveHistoryClearedAtToCloud,
  saveListeningEventToCloud,
  savePlaybackStateToCloud,
  savePlaylistToCloud,
  saveTrackToCloud,
  signInWithGoogleCredentialToken,
  signInWithGoogleVault,
  signInWithGoogleBrowserHandoff,
  signInWithEmailVault,
  registerWithEmailVault,
  sendPasswordResetVault,
  signOutVault,
  submitFeedbackToCloud,
  subscribeAuth,
  subscribeMyEffectiveRole,
  subscribeUserListeningEvents,
  subscribeUserPlaylists,
  subscribeUserProfile,
  subscribeUserTracks,
  syncUserProfileToCloud,
  upsertChosenMemberProfile,
  verifyFirestoreConnectionDetailed,
} from '@/lib/firebase';
import { canAccessAdmin, canAccessChosenSpace, type UserRole } from '@/lib/rbac';
import { trackKovaAnalyticsEvent } from '@/lib/kova-analytics-client';
import {
  appendUniqueInfiniteTracks,
  buildHomeMixes,
  buildRecentlyPlayedTracks,
  pickNextInfiniteBatchQuery,
  shouldPrefetchInfiniteQueue,
  type HomeMixCard,
} from '@/lib/infinite-mix';
import { HomeCategoryShelf } from './HomeCategoryShelf';
import { Sidebar } from './Sidebar';
import { OledTransportDeck } from './OledTransportDeck';
import { RightStudioDock } from './RightStudioDock';
import { PlaylistDetailView } from './PlaylistDetailView';
import { PlaylistsHubView } from './PlaylistsHubView';
import { MixDetailView } from './MixDetailView';
import { LyricsDrawer } from './LyricsDrawer';
import { MobileNowPlayingSheet } from './MobileNowPlayingSheet';
import { MobileBottomBar } from './MobileBottomBar';
import { TrackCard } from './TrackCard';
import { FloatingWidget } from './FloatingWidget';
import { HeaderMorphPlayer } from './HeaderMorphPlayer';
import { KeyboardShortcutsModal } from './KeyboardShortcutsModal';
import {
  buildWidgetStateSnapshot,
  consumeAndroidPendingResumeSnapshot,
  getAndroidWidgetPlaybackSnapshot,
  getWidgetAndroidBridge,
  getWidgetElectronBridge,
  handoffPlaybackToAndroidWidget,
  isAndroidJioSaavnDirectAvailable,
  parseWidgetDeepLinkExpand,
  prefetchAndroidNativeStream,
  publishWidgetState,
  resolveAndroidJioSaavnDirect,
  shouldApplyWidgetSyncSnapshot,
  stopAndroidHeadlessPlayback,
  subscribeWidgetCommands,
  type AndroidWidgetPlaybackSnapshot,
} from '@/lib/widget-bridge';
import {
  downloadAndroidDirectUrlToCache,
  downloadAndroidYtDlpAudioBlob,
  hasAndroidNativeCachedAudio,
  isAndroidYtDlpAvailable,
  stageOfflineBlobToAndroidNative,
} from '@/lib/android-ytdlp-bridge';
import { KovaLogo } from './KovaLogo';
import { GoogleLogo } from './GoogleLogo';
import { AlbumArt } from './AlbumArt';
import { HomeHeroCard } from './HomeHeroCard';
import { ScrollReveal } from './ScrollReveal';
import { CreatorProfileCard } from './CreatorProfileCard';
import { AddToPlaylistModal } from './AddToPlaylistModal';
import { SharePlaylistModal } from './SharePlaylistModal';
import { DiscoverRankingSection } from './DiscoverRankingSection';
import { DiscoverLiveCharts } from './DiscoverLiveCharts';
import { KovaAmbientBackdrop } from './SeasonalAtmosphere';
import { WinterSnowCap } from './WinterSnowCap';
import { GlobalDecipherEngine } from './GlobalDecipherEngine';
import type { SourceAvailabilityStatus } from './TrackSourceSwitcher';

// One-shot retry helper prevents transient chunk load failures during dev rebuilds / flaky mobile networks
function retryImport<T>(loader: () => Promise<T>, retries = 1): Promise<T> {
  return loader().catch((err) => {
    if (retries <= 0) throw err;
    return new Promise<T>((resolve, reject) => {
      setTimeout(() => {
        retryImport(loader, retries - 1).then(resolve, reject);
      }, 350);
    });
  });
}

const InsightsPanel = dynamic(() => retryImport(() => import('./InsightsPanel')).then((m) => m.InsightsPanel), { ssr: false });
const HarvestPanel = dynamic(() => retryImport(() => import('./HarvestPanel')).then((m) => m.HarvestPanel), { ssr: false });
const CloudSyncPanel = dynamic(() => retryImport(() => import('./CloudSyncPanel')).then((m) => m.CloudSyncPanel), { ssr: false });
const DeviceShowcasePanel = dynamic(() => retryImport(() => import('./DeviceShowcasePanel')).then((m) => m.DeviceShowcasePanel), { ssr: false });
const SearchStudioView = dynamic(() => retryImport(() => import('./SearchStudioView')).then((m) => m.SearchStudioView), { ssr: false });
const SettingsHubView = dynamic(() => retryImport(() => import('./SettingsHubView')).then((m) => m.SettingsHubView), { ssr: false });
const ArtistDetailView = dynamic(() => retryImport(() => import('./ArtistDetailView')).then((m) => m.ArtistDetailView), { ssr: false });
const InAppSignInView = dynamic(() => retryImport(() => import('./InAppSignInView')).then((m) => m.InAppSignInView), { ssr: false });
import {
  KOVA_SEASON_STORAGE_KEY,
  getAutoMoodForSeason,
  resolveActiveSeason,
  resolvePreferredSeasonMode,
} from '@/lib/atmosphere';
import {
  KOVA_SKIN_STORAGE_KEY,
  applyInterfaceAppearanceToDocument,
  resolveInterfaceSkinId,
} from '@/lib/interface-skins';
import { KOVA_THEME_SYNC_EVENT } from '@/hooks/use-kova-theme';
import {
  buildEndlessMixTracks,
  buildPlaylistQueue,
  buildTasteQueue,
  enqueueTrackLater,
  getEarlierFromContext,
  getTrackDedupeKey,
  getUpcomingFromContext,
  mergeUniqueTracks,
  removeTrackFromQueue,
  reorderQueueItem,
  selectTrackInExistingQueue,
} from '@/lib/queue-engine';
import { rankSearchTracks, type SearchMode } from '@/lib/search-engine';
import {
  addAddonServer,
  getDefaultSourcesState,
  isKnownPreviewClipUrl,
  moveSourcePriority,
  normalizeSourcesState,
  removeAddonServer,
  serializeSourcesQueryParams,
  toggleAddonEnabled,
  toggleSourceEnabled,
} from '@/lib/sources-config';
import { resolveApiUrl } from '@/lib/api-url';
import {
  computeRetryBackoffMs,
  readNetworkSignals,
  resolveEffectiveApiQuality,
  shouldAutoCachePlayingTrack,
  shouldPrefetchUpcomingTrack,
} from '@/lib/network-policy';

const STORAGE_TRACKS_KEY = 'kova_platinum_tracks_v2';
const STORAGE_PLAYLISTS_KEY = 'kova_platinum_playlists_v2';
const STORAGE_HOME_HUB_KEY = 'kova_home_hub_v2';
const STORAGE_THEME_KEY = 'kova_theme_v2';
const STORAGE_QUALITY_KEY = 'kova_quality_v2';
const STORAGE_EVENTS_KEY = 'kova_listening_events_v1';
const STORAGE_BG_KEY = 'kova_bg_running_v1';
const STORAGE_BATTERY_SAVER_KEY = 'kova_battery_data_saver_v1';
const STORAGE_WIFI_ONLY_CACHE_KEY = 'kova_wifi_only_cache_v1';
const STORAGE_SOURCES_KEY = 'kova_audio_sources_v1';
const STORAGE_LAST_PLAYBACK_KEY = 'kova_last_playback_v1';
const STORAGE_DEVICE_ID_KEY = 'kova_device_id_v1';
const STORAGE_HISTORY_CLEARED_KEY = 'kova_history_cleared_at_v1';
const STORAGE_DISCOVER_CACHE_KEY = 'kova_discover_cache_v1';
const CLOUD_PLAYBACK_SYNC_INTERVAL_MS = 45_000;
const DEFAULT_CREATOR_HANDLE = 'harshthakur750556';

interface HomeHubState {
  latestReleases: Track[];
  trending: Track[];
  topArtists: ArtistProfile[];
  featuredAlbums: LiveAlbumCard[];
  sources: string[];
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const QUALITY_CYCLE: QualityMode[] = ['original', 'lossless_16', 'high_320', 'data_saver'];

export function KovaApp() {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [trendingTracks, setTrendingTracks] = useState<Track[]>([]);
  const [homeHub, setHomeHub] = useState<HomeHubState>({
    latestReleases: [],
    trending: [],
    topArtists: [],
    featuredAlbums: [],
    sources: ['Spotify', 'YouTube Music'],
  });
  const [homeSyncing, setHomeSyncing] = useState<boolean>(false);
  const [homeInfiniteTracks, setHomeInfiniteTracks] = useState<Track[]>([]);
  const [homeInfiniteOffset, setHomeInfiniteOffset] = useState<number>(0);
  const [homeInfiniteLoading, setHomeInfiniteLoading] = useState<boolean>(false);
  const [homeInfiniteHasMore, setHomeInfiniteHasMore] = useState<boolean>(true);
  const [discoverGenres, setDiscoverGenres] = useState<DiscoverGenreTab[]>([{ id: '0', label: 'Global Top' }]);
  const [discoverGenreId, setDiscoverGenreId] = useState<string>('0');
  const [discoverGenreLabel, setDiscoverGenreLabel] = useState<string>('Global Top');
  const [discoverVibeInput, setDiscoverVibeInput] = useState<string>('');
  const [discoverActiveVibe, setDiscoverActiveVibe] = useState<string>('');
  const [discoverTracks, setDiscoverTracks] = useState<Track[]>([]);
  const [discoverArtists, setDiscoverArtists] = useState<ArtistProfile[]>([]);
  const [discoverAlbums, setDiscoverAlbums] = useState<LiveAlbumCard[]>([]);
  const [discoverOffset, setDiscoverOffset] = useState<number>(0);
  const [discoverHasMore, setDiscoverHasMore] = useState<boolean>(true);
  const [discoverLoading, setDiscoverLoading] = useState<boolean>(false);
  const [discoverLoadingMore, setDiscoverLoadingMore] = useState<boolean>(false);
  const [discoverRankings, setDiscoverRankings] = useState<RankedArtistEntry[]>([]);
  const [discoverRankingsLoading, setDiscoverRankingsLoading] = useState<boolean>(false);
  const [discoverSelectedRank, setDiscoverSelectedRank] = useState<number>(1);
  const [catalogLoading, setCatalogLoading] = useState<boolean>(true);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null);
  const [selectedMixId, setSelectedMixId] = useState<string | null>(null);
  const [mixTracksCache, setMixTracksCache] = useState<Record<string, Track[]>>({});
  const [mixLoadingId, setMixLoadingId] = useState<string | null>(null);
  const [activeNav, setActiveNav] = useState<NavSection>('home');

  // Dedicated Individual Artist Page state
  const [selectedArtist, setSelectedArtist] = useState<{
    name: string;
    id?: string;
    coArtists?: string[];
  } | null>(null);
  const [artistPageData, setArtistPageData] = useState<ArtistPageData | null>(null);
  const [artistPageLoading, setArtistPageLoading] = useState<boolean>(false);
  const [prevNavBeforeArtist, setPrevNavBeforeArtist] = useState<NavSection>('home');

  // Global live search (Mode-aware: All / Songs / Artists / Albums)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMode, setSearchMode] = useState<SearchMode>('all');
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [searchArtists, setSearchArtists] = useState<ArtistProfile[]>([]);
  const [searchAlbums, setSearchAlbums] = useState<LiveAlbumCard[]>([]);
  const [searchingGlobal, setSearchingGlobal] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  // Add to Playlist & Share Playlist modals
  const [addToPlaylistTrack, setAddToPlaylistTrack] = useState<Track | null>(null);
  const [sharePlaylistTarget, setSharePlaylistTarget] = useState<{
    playlist: Playlist;
    tracks: Track[];
  } | null>(null);

  // Playback, Spotify-Grade Priority Queue & Taste-Matched Smart Autoplay
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(null);
  const [activeQueue, setActiveQueue] = useState<Track[]>([]);
  const [userQueue, setUserQueue] = useState<Track[]>([]);
  const [queueScrollTick, setQueueScrollTick] = useState<number>(0);
  const [queueSource, setQueueSource] = useState<QueueSourceInfo>({
    type: 'general',
    label: 'Playback Queue',
  });
  const [autoplayQueue, setAutoplayQueue] = useState<Track[]>([]);
  const [autoplayReasons, setAutoplayReasons] = useState<Record<string, string>>({});
  const [autoplayEnabled, setAutoplayEnabled] = useState<boolean>(true);
  const [autoplayLoading, setAutoplayLoading] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [trackDurationSec, setTrackDurationSec] = useState(0);
  const [volume, setVolume] = useState(0.78);
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('all');
  const [repeatCount, setRepeatCount] = useState<RepeatCount>('infinite');
  const [repeatsDone, setRepeatsDone] = useState<number>(0);
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [uiSkin, setUiSkin] = useState<InterfaceSkinId>('xeno');
  const [userRole, setUserRole] = useState<UserRole>('user');
  const [activeSeason, setActiveSeason] = useState<SeasonId | null>(null);
  const [sourcesState, setSourcesState] = useState<AudioSourcesState>(() => getDefaultSourcesState());
  const [activeSourceLabel, setActiveSourceLabel] = useState<string | null>(null);
  const [switchingSource, setSwitchingSource] = useState<boolean>(false);
  const [downloadingTrackFile, setDownloadingTrackFile] = useState<boolean>(false);
  const [qualityMode, setQualityMode] = useState<QualityMode>('original');
  const [spatialAudio, setSpatialAudio] = useState(false);
  const [headphoneProfile, setHeadphoneProfile] = useState<HeadphoneProfile>('flat');
  const [crossfadeSec, setCrossfadeSec] = useState(3);
  const [autoMix, setAutoMix] = useState(true);
  const [eqEnabled, setEqEnabled] = useState(true);
  const [eqBands, setEqBands] = useState<EqBands>({ sub: 0, low: 0, mid: 0, presence: 0, air: 0 });
  const [spectrum, setSpectrum] = useState<number[]>(() => Array.from({ length: 14 }, () => 0.1));

  // Overlays & Docks
  const [dockOpen, setDockOpen] = useState(true);
  const [dockTab, setDockTab] = useState<RightDockTab>('now_playing');
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [widgetOpen, setWidgetOpen] = useState(false);
  const [widgetPlaylistExpanded, setWidgetPlaylistExpanded] = useState(false);
  const directUrlByTrackIdRef = useRef<Map<string, string>>(new Map());
  const lastWidgetPublishRef = useRef<number>(0);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [featuresShowcaseOpen, setFeaturesShowcaseOpen] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [topNavMenuOpen, setTopNavMenuOpen] = useState(false);
  const [headerPlayerExpanded, setHeaderPlayerExpanded] = useState(false);
  const [morphSlotEl, setMorphSlotEl] = useState<HTMLDivElement | null>(null);
  const [sourceAvailability, setSourceAvailability] = useState<SourceAvailabilityStatus[]>([]);
  const [sourceAvailabilityLoading, setSourceAvailabilityLoading] = useState(false);
  const topNavMenuRef = useRef<HTMLDivElement | null>(null);
  const topNavDrawerRef = useRef<HTMLElement | null>(null);
  const [signInMenuOpen, setSignInMenuOpen] = useState(false);
  const [menuEmail, setMenuEmail] = useState('');
  const [menuPassword, setMenuPassword] = useState('');
  const [menuAuthBusy, setMenuAuthBusy] = useState(false);
  const [menuAuthError, setMenuAuthError] = useState<string | null>(null);

  // Real Lyrics state (LRCLIB / Lyrics.ovh — zero fake proxy lyrics)
  const [lyricLines, setLyricLines] = useState<LyricLine[]>([]);
  const [lyricRawLrc, setLyricRawLrc] = useState('');
  const [lyricSourceLabel, setLyricSourceLabel] = useState('');
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [lyricsRetryTick, setLyricsRetryTick] = useState(0);

  // Background engine, sleep timer, speed, ReplayGain
  const [backgroundRunning, setBackgroundRunning] = useState(true);
  const [batteryDataSaver, setBatteryDataSaver] = useState(false);
  const [wifiOnlyAutoCache, setWifiOnlyAutoCache] = useState(true);
  const [sleepTimerMode, setSleepTimerMode] = useState<SleepTimerMode>('off');
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [loudnessNorm, setLoudnessNorm] = useState(false);

  // Live Spotify Sync + Batch Offline Download state
  const [syncingLive, setSyncingLive] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [batchDownload, setBatchDownload] = useState<{
    active: boolean;
    done: number;
    total: number;
    succeeded?: number;
    failed?: number;
  } | null>(null);
  const [failedBatchTracksByPlaylist, setFailedBatchTracksByPlaylist] = useState<
    Record<string, Track[]>
  >({});
  const batchDownloadActiveRef = useRef<{ playlistId: string | null; cancelled: boolean }>({
    playlistId: null,
    cancelled: false,
  });
  const ytdlpStatusRef = useRef<'unknown' | 'ok' | 'unavailable' | 'bot_blocked'>('unknown');
  const [toast, setToast] = useState<string | null>(null);

  // Firestore Listening Insights
  const [listeningEvents, setListeningEvents] = useState<ListeningEvent[]>([]);

  // Cloud & Harvest
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [firestoreReachable, setFirestoreReachable] = useState<boolean | null>(null);
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([
    { provider: 'spotify', connected: true, accountName: 'XenoSong Live Sync', mode: 'bridge', syncedCount: 176 },
    { provider: 'youtube', connected: true, accountName: 'Full Audio Catalog', mode: 'bridge', syncedCount: 176 },
  ]);
  const [pwaPrompt, setPwaPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [releaseInfo, setReleaseInfo] = useState<GitHubReleaseInfo | null>(null);

  const engineRef = useRef<KovaAudioEngine | null>(null);
  const daemonRef = useRef<KovaBackgroundDaemon | null>(null);
  const lastAppPlaybackActionAtRef = useRef<number>(0);
  const pendingWidgetSyncRef = useRef<AndroidWidgetPlaybackSnapshot | null>(null);
  const historyClearedAtRef = useRef<number>(0);
  const deviceIdRef = useRef<string>('');
  const localPlaybackSavedAtRef = useRef<number>(0);
  const lastCloudPlaybackPushAtRef = useRef<number>(0);
  const lastCloudPlaybackSigRef = useRef<string>('');
  const activeNavRef = useRef<NavSection>(activeNav);
  const tracksRef = useRef<Track[]>(tracks);
  const homeHubRef = useRef<HomeHubState>(homeHub);
  const activeQueueRef = useRef<Track[]>(activeQueue);
  const userQueueRef = useRef<Track[]>(userQueue);
  const basePlaylistQueueRef = useRef<Track[]>([]);
  const queueSourceRef = useRef<QueueSourceInfo>(queueSource);
  const autoplayQueueRef = useRef<Track[]>(autoplayQueue);
  const autoplayEnabledRef = useRef<boolean>(autoplayEnabled);
  const playlistsRef = useRef<Playlist[]>(playlists);
  const listeningEventsRef = useRef<ListeningEvent[]>(listeningEvents);
  const artistCacheRef = useRef<Map<string, ArtistPageData>>(new Map());
  const currentTrackIdRef = useRef<string | null>(currentTrackId);
  const shuffleRef = useRef(shuffle);
  const repeatRef = useRef(repeat);
  const repeatCountRef = useRef<RepeatCount>(repeatCount);
  const repeatsDoneRef = useRef<number>(repeatsDone);
  const repeatHydratedRef = useRef<boolean>(false);
  const lastLocalRepeatChangeAtRef = useRef<number>(0);
  const sleepTimerModeRef = useRef(sleepTimerMode);
  const cloudUserRef = useRef<User | null>(cloudUser);
  const themeRef = useRef<ThemeMode>(theme);
  const themeHydratedRef = useRef<boolean>(false);
  const qualityModeRef = useRef<QualityMode>(qualityMode);
  const batteryDataSaverRef = useRef<boolean>(batteryDataSaver);
  const wifiOnlyAutoCacheRef = useRef<boolean>(wifiOnlyAutoCache);
  const lastBgSyncRef = useRef<number>(0);
  const inFlightVaultCachesRef = useRef<Set<string>>(new Set());
  const attemptedAutoCacheIdsRef = useRef<Set<string>>(new Set());
  const activeListeningSessionRef = useRef<ListeningEvent | null>(null);
  const lastSessionFlushSecRef = useRef<number>(0);
  const discoverRankingsInFlightRef = useRef<boolean>(false);
  const discoverFeedInFlightRef = useRef<boolean>(false);
  const discoverGenresLoadedRef = useRef<boolean>(false);
  const discoverRankingsLoadedRef = useRef<boolean>(false);
  const discoverFeedLoadedRef = useRef<boolean>(false);
  const homeInfiniteInFlightRef = useRef<boolean>(false);
  const homeSentinelRef = useRef<HTMLDivElement | null>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const restoredPlaybackRef = useRef<PersistedPlaybackState | null>(null);
  const currentTimeRef = useRef<number>(0);
  const trackDurationSecRef = useRef<number>(0);
  const volumeRef = useRef<number>(volume);
  const sourcesStateRef = useRef<AudioSourcesState>(sourcesState);
  const isPlayingRef = useRef<boolean>(isPlaying);
  const consecutiveErrorCountRef = useRef<number>(0);
  const loadMoreHomeTracksRef = useRef<() => Promise<void>>(async () => {});
  const loadMoreInfiniteMixBatchRef = useRef<(mode: 'remix' | 'mix') => Promise<Track[]>>(async () => []);
  const userRoleRef = useRef<UserRole>('user');
  const analyticsSessionIdRef = useRef<string>('');
  const remixSeedRef = useRef<string>('trending remix');
  const remixPageRef = useRef<number>(0);
  const infiniteRemixInFlightRef = useRef<boolean>(false);
  const signInMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!signInMenuOpen) return;
    const onPointerDown = (ev: MouseEvent) => {
      if (signInMenuRef.current && !signInMenuRef.current.contains(ev.target as Node)) {
        setSignInMenuOpen(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setSignInMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [signInMenuOpen]);

  useEffect(() => {
    cloudUserRef.current = cloudUser;
  }, [cloudUser]);
  useEffect(() => {
    userRoleRef.current = userRole;
  }, [userRole]);
  useEffect(() => {
    tracksRef.current = tracks;
  }, [tracks]);
  useEffect(() => {
    homeHubRef.current = homeHub;
  }, [homeHub]);
  useEffect(() => {
    activeQueueRef.current = activeQueue;
  }, [activeQueue]);
  useEffect(() => {
    queueSourceRef.current = queueSource;
  }, [queueSource]);
  useEffect(() => {
    autoplayQueueRef.current = autoplayQueue;
  }, [autoplayQueue]);
  useEffect(() => {
    autoplayEnabledRef.current = autoplayEnabled;
  }, [autoplayEnabled]);
  useEffect(() => {
    playlistsRef.current = playlists;
  }, [playlists]);
  useEffect(() => {
    listeningEventsRef.current = listeningEvents;
  }, [listeningEvents]);
  useEffect(() => {
    currentTrackIdRef.current = currentTrackId;
  }, [currentTrackId]);
  useEffect(() => {
    shuffleRef.current = shuffle;
  }, [shuffle]);
  useEffect(() => {
    repeatRef.current = repeat;
  }, [repeat]);
  useEffect(() => {
    repeatCountRef.current = repeatCount;
  }, [repeatCount]);
  useEffect(() => {
    repeatsDoneRef.current = repeatsDone;
  }, [repeatsDone]);
  useEffect(() => {
    if (repeatHydratedRef.current) return;
    repeatHydratedRef.current = true;
    const saved = loadRepeatPreference();
    const coerced = coerceRepeatForMode(saved.mode, saved.count, 1);
    setRepeat(coerced.mode);
    setRepeatCount(coerced.count);
    repeatRef.current = coerced.mode;
    repeatCountRef.current = coerced.count;
  }, []);
  useEffect(() => {
    if (!repeatHydratedRef.current) return;
    saveRepeatPreference({ mode: repeat, count: repeatCount });
  }, [repeat, repeatCount]);
  useEffect(() => {
    repeatsDoneRef.current = 0;
    setRepeatsDone(0);
  }, [currentTrackId, repeat, repeatCount]);
  const updateRepeatPreference = useCallback(
    (nextMode: RepeatMode, nextCount?: RepeatCount, opts?: { syncNative?: boolean }) => {
      const requestedMode: RepeatMode =
        nextMode === 'off' || nextMode === 'all' || nextMode === 'one' ? nextMode : 'all';
      const requestedCount: RepeatCount =
        nextCount !== undefined ? nextCount : repeatCountRef.current;
      const fallbackFinite: Exclude<RepeatCount, 'infinite'> =
        repeatCountRef.current === 'infinite' ? 1 : repeatCountRef.current;
      const { mode: resolvedMode, count: resolvedCount } = coerceRepeatForMode(
        requestedMode,
        requestedCount,
        fallbackFinite,
      );
      const modeChanged = resolvedMode !== repeatRef.current;
      const countChanged = resolvedCount !== repeatCountRef.current;
      repeatRef.current = resolvedMode;
      repeatCountRef.current = resolvedCount;
      if (modeChanged || countChanged) {
        repeatsDoneRef.current = 0;
        setRepeatsDone(0);
      }
      lastLocalRepeatChangeAtRef.current = Date.now();
      setRepeat(resolvedMode);
      setRepeatCount(resolvedCount);
      saveRepeatPreference({ mode: resolvedMode, count: resolvedCount });
      if (opts?.syncNative !== false) {
        try {
          getWidgetAndroidBridge()?.setRepeatPreference?.(
            repeatModeToOrdinal(resolvedMode),
            repeatCountToNative(resolvedCount),
          );
        } catch {
          /* ignore native bridge error */
        }
      }
    },
    [],
  );
  useEffect(() => {
    sleepTimerModeRef.current = sleepTimerMode;
  }, [sleepTimerMode]);
  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);
  useEffect(() => {
    qualityModeRef.current = qualityMode;
  }, [qualityMode]);
  useEffect(() => {
    batteryDataSaverRef.current = batteryDataSaver;
  }, [batteryDataSaver]);
  useEffect(() => {
    wifiOnlyAutoCacheRef.current = wifiOnlyAutoCache;
  }, [wifiOnlyAutoCache]);
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  const toastTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToast((cur) => (cur === msg ? null : cur));
    }, 3400);
  }, []);

  const currentTrack = useMemo(
    () => tracks.find((t) => t.id === currentTrackId) || tracks[0] || null,
    [tracks, currentTrackId],
  );
  const currentTrackKey = currentTrack?.id ?? '';
  const currentTrackTitle = currentTrack?.title ?? '';
  const currentTrackArtist = currentTrack?.artist ?? '';
  const currentTrackAlbum = currentTrack?.album ?? '';
  const currentTrackDuration = currentTrack?.durationSec ?? 210;
  const currentTrackLrc = currentTrack?.lrcText ?? '';

  const defaultPlaylist = useMemo(
    () => playlists.find((p) => p.isDefaultSet) || playlists[0] || null,
    [playlists],
  );
  const selectedPlaylist = useMemo(
    () => (activePlaylistId ? playlists.find((p) => p.id === activePlaylistId) || null : null),
    [playlists, activePlaylistId],
  );
  const curatedDiscoverGenres = useMemo<DiscoverGenreTab[]>(() => {
    const base: DiscoverGenreTab[] = [{ id: '0', label: 'Global Live' }];
    const preferredPatterns = [
      { pattern: /\bpop\b/i, label: 'Pop' },
      { pattern: /hip[\s-]?hop|rap/i, label: 'Hip-Hop' },
      { pattern: /electro|dance|house/i, label: 'Electronic' },
      { pattern: /indie|alternative|rock/i, label: 'Indie & Rock' },
    ];
    const usedIds = new Set<string>(['0']);
    for (const pref of preferredPatterns) {
      const match = discoverGenres.find((g) => !usedIds.has(g.id) && pref.pattern.test(g.label));
      if (match) {
        usedIds.add(match.id);
        base.push({ id: match.id, label: pref.label });
      }
    }
    for (const g of discoverGenres) {
      if (base.length >= 5) break;
      if (!usedIds.has(g.id)) {
        usedIds.add(g.id);
        base.push(g);
      }
    }
    return base.slice(0, 5);
  }, [discoverGenres]);
  const [offlineVaultBytes, setOfflineVaultBytes] = useState<number>(0);
  const [purgingCache, setPurgingCache] = useState<boolean>(false);
  const offlineCount = useMemo(() => tracks.filter((t) => t.offlineCached).length, [tracks]);

  const refreshOfflineVaultStats = useCallback(() => {
    void getOfflineVaultStats()
      .then((stats) => setOfflineVaultBytes(stats.totalBytes))
      .catch(() => {});
  }, []);

  /**
   * Reconciles every track's `offlineCached` flag BOTH WAYS strictly against real IndexedDB
   * blobs on this device (>= MIN_VALID_OFFLINE_AUDIO_BYTES). Never clears flags if IDB is unavailable.
   */
  const reconcileOfflineFlagsFromVault = useCallback(async () => {
    const valid = await listValidOfflineTrackIds().catch(() => null);
    if (!valid) return null;
    const validSet = new Set(valid.ids);
    setOfflineVaultBytes(valid.totalBytes);
    setTracks((prev) => {
      let changed = false;
      const next = prev.map((t) => {
        const actuallyCached = validSet.has(t.id);
        if (Boolean(t.offlineCached) !== actuallyCached) {
          changed = true;
          return { ...t, offlineCached: actuallyCached };
        }
        return t;
      });
      return changed ? next : prev;
    });
    return validSet;
  }, []);

  const activeLyricIndex = useMemo(
    () => getActiveLyricIndex(lyricLines, currentTime),
    [lyricLines, currentTime],
  );
  const activeLyricText = activeLyricIndex >= 0 ? lyricLines[activeLyricIndex]?.text || '' : '';
  const nextLyricText = activeLyricIndex >= 0 ? lyricLines[activeLyricIndex + 1]?.text || '' : '';
  const moodTheme = useMemo(() => getAutoMoodForSeason(activeSeason), [activeSeason]);

  const [isBuffering, setIsBuffering] = useState(false);
  const [platformSignals, setPlatformSignals] = useState<PlatformEnvSignals>({
    viewportWidth: 1280,
    userAgent: '',
    isStandalonePwa: false,
    isCapacitorNative: false,
    isElectronApp: false,
  });

  useEffect(() => {
    const syncPlatform = () => setPlatformSignals(readBrowserPlatformSignals());
    const rafId = window.requestAnimationFrame(syncPlatform);
    window.addEventListener('resize', syncPlatform);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', syncPlatform);
    };
  }, []);

  const appRuntimeKind = useMemo(
    () => getAppRuntimeKind(platformSignals),
    [platformSignals],
  );
  const hideAppsInSettings = useMemo(
    () => shouldHideAppsSectionInSettings(platformSignals),
    [platformSignals],
  );
  const hideAppsInSidebar = useMemo(
    () => isInstalledAppEnvironment(platformSignals),
    [platformSignals],
  );
  const showCloudSessionCard = useMemo(
    () => shouldShowCloudSessionCard(platformSignals),
    [platformSignals],
  );

  useEffect(() => {
    if (hideAppsInSettings) return;
    let cancelled = false;
    fetch(`/api/github-release?ts=${Date.now()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; release?: GitHubReleaseInfo } | null) => {
        if (!cancelled && data?.ok && data.release) {
          setReleaseInfo(data.release);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [hideAppsInSettings]);

  const getSpectrum = useCallback((cols: number): number[] => {
    return engineRef.current?.getSpectrumLevels(cols) ?? [];
  }, []);

  const getWaveFrame = useCallback((barCount = 32): AudioWaveFrame => {
    if (engineRef.current) {
      return engineRef.current.getAudioWaveFrame(barCount);
    }
    return buildClockSyncedWaveFrame({
      isPlaying: isPlayingRef.current,
      songTimeSec: currentTimeRef.current,
      barCount,
      idleClockSec: typeof performance !== 'undefined' ? performance.now() / 1000 : 0,
    });
  }, []);

  useEffect(() => {
    currentTimeRef.current = currentTime;
  }, [currentTime]);
  useEffect(() => {
    trackDurationSecRef.current = trackDurationSec;
  }, [trackDurationSec]);
  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);
  useEffect(() => {
    sourcesStateRef.current = sourcesState;
  }, [sourcesState]);

  const persistLastPlayback = useCallback(
    (override?: {
      track?: Track;
      currentTime?: number;
      durationSec?: number;
      syncCloudNow?: boolean;
      isPlayingOverride?: boolean;
    }) => {
      try {
        const targetTrack =
          override?.track ||
          tracksRef.current.find((t) => t.id === currentTrackIdRef.current) ||
          activeQueueRef.current.find((t) => t.id === currentTrackIdRef.current) ||
          null;
        if (!targetTrack) return;
        const safeQueue = (activeQueueRef.current.length > 0 ? activeQueueRef.current : [targetTrack])
          .slice(0, 500)
          .map((t) => ({ ...t, localObjectUrl: undefined }));
        const savedAtIso = new Date().toISOString();
        const safeCurrentTime = Math.max(
          0,
          Math.round((override?.currentTime ?? engineRef.current?.getCurrentTime() ?? currentTimeRef.current) * 10) / 10,
        );
        const safeDuration = Math.max(
          0,
          Math.round(
            override?.durationSec ??
              engineRef.current?.getDuration() ??
              trackDurationSecRef.current ??
              targetTrack.durationSec,
          ),
        );
        const snapshot: PersistedPlaybackState = {
          track: { ...targetTrack, localObjectUrl: undefined },
          currentTime: safeCurrentTime,
          durationSec: safeDuration,
          queue: safeQueue,
          queueSource: queueSourceRef.current,
          shuffle: shuffleRef.current,
          repeat: repeatRef.current,
          repeatCount: repeatCountRef.current,
          volume: volumeRef.current,
          savedAt: savedAtIso,
        };
        localPlaybackSavedAtRef.current = Date.parse(savedAtIso) || Date.now();
        window.localStorage.setItem(STORAGE_LAST_PLAYBACK_KEY, JSON.stringify(snapshot));

        const uid = cloudUserRef.current?.uid;
        if (uid && targetTrack.source !== 'local') {
          const playingNow = override?.isPlayingOverride ?? isPlayingRef.current;
          const nowMs = Date.now();
          const safeUserQueue = userQueueRef.current
            .filter((t) => Boolean(t?.id && t.source !== 'local'))
            .slice(0, 25);
          const queueSig = safeQueue.map((t) => t.id).join(',');
          const userQueueSig = safeUserQueue.map((t) => t.id).join(',');
          const sig = `${targetTrack.id}|${Math.round(safeCurrentTime)}|${playingNow}|${shuffleRef.current}|${repeatRef.current}|q:${queueSig}|u:${userQueueSig}`;
          const shouldPush =
            override?.syncCloudNow ||
            (sig !== lastCloudPlaybackSigRef.current &&
              nowMs - lastCloudPlaybackPushAtRef.current >= CLOUD_PLAYBACK_SYNC_INTERVAL_MS);
          if (shouldPush && sig !== lastCloudPlaybackSigRef.current) {
            lastCloudPlaybackPushAtRef.current = nowMs;
            lastCloudPlaybackSigRef.current = sig;
            if (!deviceIdRef.current) {
              try {
                const stored = window.localStorage.getItem(STORAGE_DEVICE_ID_KEY);
                deviceIdRef.current =
                  stored && stored.length >= 4
                    ? stored
                    : `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
                window.localStorage.setItem(STORAGE_DEVICE_ID_KEY, deviceIdRef.current);
              } catch {
                deviceIdRef.current = `dev_${Date.now().toString(36)}`;
              }
            }
            void savePlaybackStateToCloud(uid, {
              track: targetTrack,
              currentTime: safeCurrentTime,
              durationSec: safeDuration,
              queue: safeQueue,
              userQueue: safeUserQueue,
              queueSource: queueSourceRef.current,
              shuffle: shuffleRef.current,
              repeat: repeatRef.current,
              volume: volumeRef.current,
              isPlaying: playingNow,
              savedAt: savedAtIso,
              deviceId: deviceIdRef.current,
            });
          }
        }
      } catch {
        /* ignore storage quota */
      }
    },
    [],
  );

  const flushActiveListeningSession = useCallback((elapsedSec?: number) => {
    const cur = activeListeningSessionRef.current;
    if (!cur) return;
    const realSec = Math.max(cur.durationListenedSec, Math.round(elapsedSec ?? engineRef.current?.getCurrentTime() ?? 0));
    if (realSec === cur.durationListenedSec && lastSessionFlushSecRef.current === realSec) return;
    const updated: ListeningEvent = { ...cur, durationListenedSec: realSec };
    activeListeningSessionRef.current = updated;
    lastSessionFlushSecRef.current = realSec;

    setListeningEvents((prev) => {
      const next = prev.map((ev) => (ev.id === updated.id ? updated : ev));
      try {
        window.localStorage.setItem(STORAGE_EVENTS_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
    if (cloudUserRef.current) {
      void saveListeningEventToCloud(cloudUserRef.current.uid, updated);
    }
  }, []);

  const recordListeningEvent = useCallback(
    (track: Track) => {
      // Save real elapsed seconds of the previous song before starting the new session
      flushActiveListeningSession();

      const evt: ListeningEvent = {
        id: `ev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        trackId: track.id,
        title: track.title,
        artist: track.artist,
        album: track.album,
        coverUrl: track.coverUrl,
        genre: track.genre || track.album || 'Music',
        codec: track.codec,
        qualityMode,
        durationListenedSec: 1,
        playedAt: new Date().toISOString(),
      };
      activeListeningSessionRef.current = evt;
      lastSessionFlushSecRef.current = 1;

      setListeningEvents((prev) => {
        const next = [evt, ...prev].slice(0, 250);
        try {
          window.localStorage.setItem(STORAGE_EVENTS_KEY, JSON.stringify(next));
        } catch {
          /* ignore */
        }
        return next;
      });
      if (cloudUserRef.current) {
        void saveListeningEventToCloud(cloudUserRef.current.uid, evt);
      }

      // Non-blocking platform play analytics + Chosen Ones & Online Directory live sync
      const sessionId = analyticsSessionIdRef.current || getOrCreateClientSessionId();
      analyticsSessionIdRef.current = sessionId;
      const isSignedIn = Boolean(cloudUserRef.current?.uid);
      const displayName =
        cloudUserRef.current?.displayName ||
        cloudUserRef.current?.email?.split('@')[0] ||
        'Guest Listener';
      const roleBadge: 'Creator' | 'Chosen One' | 'Member' | 'Guest' = !isSignedIn
        ? 'Guest'
        : userRoleRef.current === 'admin'
          ? 'Creator'
          : canAccessChosenSpace(userRoleRef.current)
            ? 'Chosen One'
            : 'Member';
      const sectionLabel = activeNavRef.current.charAt(0).toUpperCase() + activeNavRef.current.slice(1);

      void recordPlatformActivity({ type: 'play', sessionId, displayName, track });
      void reportPresenceHeartbeat({ sessionId, displayName, status: 'listening', track });
      void reportOnlineDirectoryHeartbeat({
        sessionId,
        displayName,
        roleBadge,
        status: 'listening',
        currentSection: sectionLabel,
        track,
      });
      trackKovaAnalyticsEvent('track_play', {
        title: track.title.slice(0, 60),
        artist: track.artist.slice(0, 50),
        genre: (track.genre || 'Music').slice(0, 40),
      });

      const allEvents = [evt, ...listeningEventsRef.current];
      const totalMinutes = Math.max(
        1,
        Math.round(allEvents.reduce((sum, e) => sum + (e.durationListenedSec || 0), 0) / 60),
      );
      const genreCounts = new Map<string, number>();
      const songCounts = new Map<string, { title: string; artist: string; count: number }>();
      for (const item of allEvents.slice(0, 120)) {
        if (item.genre) genreCounts.set(item.genre, (genreCounts.get(item.genre) || 0) + 1);
        const k = `${item.title.toLowerCase()}::${item.artist.toLowerCase()}`;
        const prev = songCounts.get(k);
        if (prev) prev.count += 1;
        else songCounts.set(k, { title: item.title, artist: item.artist, count: 1 });
      }
      const topGenre = Array.from(genreCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || track.genre || 'Music';
      const topSong = Array.from(songCounts.values()).sort((a, b) => b.count - a.count)[0];

      if (cloudUserRef.current && canAccessChosenSpace(userRoleRef.current)) {
        void upsertChosenMemberProfile({
          uid: cloudUserRef.current.uid,
          displayName,
          avatarUrl: cloudUserRef.current.photoURL || undefined,
          badge: userRoleRef.current === 'admin' ? 'Creator' : 'Chosen One',
          currentSection: sectionLabel,
          currentlyPlayingTitle: track.title,
          currentlyPlayingArtist: track.artist,
          currentlyPlayingCover: track.coverUrl,
          currentlyPlayingGenre: track.genre || topGenre,
          topTrackTitle: topSong?.title || track.title,
          topTrackArtist: topSong?.artist || track.artist,
          topGenre,
          totalMinutes,
          totalPlays: allEvents.length,
          isOnline: true,
        });
      }
    },
    [qualityMode, flushActiveListeningSession],
  );

  const handleClearListeningHistory = useCallback(async () => {
    const uid = cloudUserRef.current?.uid;
    const clearedAtMs = Date.now();
    const clearedAtIso = new Date(clearedAtMs).toISOString();
    historyClearedAtRef.current = clearedAtMs;
    activeListeningSessionRef.current = null;
    lastSessionFlushSecRef.current = 0;
    listeningEventsRef.current = [];
    setListeningEvents([]);
    try {
      window.localStorage.removeItem(STORAGE_EVENTS_KEY);
      window.localStorage.setItem(STORAGE_HISTORY_CLEARED_KEY, clearedAtIso);
    } catch {
      /* ignore */
    }
    if (uid) {
      try {
        await Promise.all([
          clearAllListeningEventsFromCloud(uid),
          saveHistoryClearedAtToCloud(uid, clearedAtIso),
        ]);
      } catch {
        showToast('Cleared local history, but cloud sync encountered an error.');
        return;
      }
      if (canAccessChosenSpace(userRoleRef.current)) {
        const displayName =
          cloudUserRef.current?.displayName ||
          cloudUserRef.current?.email?.split('@')[0] ||
          'Chosen One';
        void upsertChosenMemberProfile({
          uid,
          displayName,
          avatarUrl: cloudUserRef.current?.photoURL || undefined,
          badge: userRoleRef.current === 'admin' ? 'Creator' : 'Chosen One',
          topTrackTitle: '',
          topTrackArtist: '',
          topGenre: '',
          totalMinutes: 0,
          totalPlays: 0,
          isOnline: true,
        });
      }
    }
    trackKovaAnalyticsEvent('insights_reset');
    showToast('All listening history and stats completely reset.');
  }, [showToast]);

  // Download single full-length track audio stream into IndexedDB offline vault (real audio only, works in web, desktop & Android)
  const cacheTrackAudioToVault = useCallback(
    async (
      track: Track,
      options?: { playlistId?: string; pinned?: boolean; signal?: AbortSignal },
    ): Promise<boolean> => {
      if (options?.signal?.aborted) return false;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
      if (inFlightVaultCachesRef.current.has(track.id)) return false;
      inFlightVaultCachesRef.current.add(track.id);
      try {
        const isAndroidNativeApp = Boolean(getWidgetAndroidBridge());
        const resolvedPlaylistId =
          options?.playlistId ??
          (queueSourceRef.current.type === 'playlist'
            ? queueSourceRef.current.playlistId
            : playlistsRef.current.find(
                (p) => p.cacheEnabled && p.trackIds.includes(track.id),
              )?.id);

        const existingBlob = await getOfflineAudioBlob(track.id).catch(() => null);
        const minBytes = minValidOfflineAudioBytes(track.durationSec);
        const hasValidIdb = Boolean(existingBlob && existingBlob.size >= minBytes);
        const hasNativeFile = isAndroidNativeApp && hasAndroidNativeCachedAudio(track.id);
        if (hasValidIdb && existingBlob) {
          if (isAndroidNativeApp && !hasNativeFile) {
            void stageOfflineBlobToAndroidNative(track.id, existingBlob);
          }
          void touchOfflineAudioRecord(track.id, {
            playlistId: resolvedPlaylistId,
            title: track.title,
            artist: track.artist,
          });
          setTracks((prev) =>
            prev.some((t) => t.id === track.id && !t.offlineCached)
              ? prev.map((t) => (t.id === track.id ? { ...t, offlineCached: true } : t))
              : prev,
          );
          return true;
        }

        const candidateUrls: string[] = [];
        let resolvedVideoId: string | null = null;
        const cachedLiveDirect = directUrlByTrackIdRef.current.get(track.id);
        if (cachedLiveDirect && /^https:\/\//i.test(cachedLiveDirect) && !isKnownPreviewClipUrl(cachedLiveDirect)) {
          candidateUrls.push(cachedLiveDirect);
        }
        if (
          track.directFullAudioUrl &&
          !isKnownPreviewClipUrl(track.directFullAudioUrl) &&
          !candidateUrls.includes(track.directFullAudioUrl)
        ) {
          candidateUrls.push(track.directFullAudioUrl);
        }
        if (track.source !== 'local') {
          const effectiveQuality = resolveEffectiveApiQuality(
            qualityModeRef.current,
            readNetworkSignals(),
            { batteryDataSaver: batteryDataSaverRef.current },
          );
          const params = new URLSearchParams(serializeSourcesQueryParams(sourcesStateRef.current));
          params.set('title', track.title);
          params.set('artist', track.artist);
          params.set('duration', String(track.durationSec || 0));
          params.set('quality', effectiveQuality);

          // On Android phone IP, JioSaavn DES direct resolves in ~200ms without US Worker geo-filtering.
          if (candidateUrls.length === 0 && isAndroidNativeApp && isAndroidJioSaavnDirectAvailable()) {
            try {
              const androidJio = await resolveAndroidJioSaavnDirect({
                title: track.title,
                artist: track.artist,
                durationSec: track.durationSec,
                quality: effectiveQuality,
                timeoutMs: 7500,
              });
              if (androidJio?.url && /^https:\/\//i.test(androidJio.url) && !isKnownPreviewClipUrl(androidJio.url)) {
                candidateUrls.push(androidJio.url);
                directUrlByTrackIdRef.current.set(track.id, androidJio.url);
              }
            } catch {
              /* fall through to server /api/full-audio */
            }
          }

          const fetchAudioLookup = async (broadMode: boolean) => {
            const p = new URLSearchParams(params.toString());
            if (broadMode) p.set('broad', '1');
            type FullAudioLookupPayload = {
              directAudioUrl?: string | null;
              directAudioCandidates?: Array<{ url?: string }>;
              primaryVideoId?: string | null;
              videoIds?: string[];
            };
            for (let attempt = 0; attempt <= 2; attempt += 1) {
              if (options?.signal?.aborted) return null;
              const lookupController = new AbortController();
              const lookupTimer = window.setTimeout(() => lookupController.abort(), 18_000);
              const onOuterAbort = () => lookupController.abort();
              options?.signal?.addEventListener('abort', onOuterAbort, { once: true });
              let retryableStatus = false;
              try {
                const res = await fetch(resolveApiUrl(`/api/full-audio?${p.toString()}`), {
                  signal: lookupController.signal,
                });
                if (res.ok) {
                  return (await res.json()) as FullAudioLookupPayload;
                }
                if ((res.status === 503 || res.status === 429) && attempt < 2) {
                  retryableStatus = true;
                  logBetaEvent(
                    'OFFLINE',
                    'full_audio_backoff_retry',
                    { trackId: track.id, status: res.status, attempt },
                    'warn',
                  );
                } else {
                  return null;
                }
              } catch {
                return null;
              } finally {
                window.clearTimeout(lookupTimer);
                options?.signal?.removeEventListener('abort', onOuterAbort);
              }
              if (retryableStatus) {
                const delayMs = computeRetryBackoffMs(attempt);
                await new Promise((r) => window.setTimeout(r, delayMs));
              }
            }
            return null;
          };

          if (candidateUrls.length === 0) {
            let resolved = await fetchAudioLookup(false);
            if (options?.signal?.aborted) return false;
            if (!resolved?.directAudioUrl && !(Array.isArray(resolved?.directAudioCandidates) && resolved.directAudioCandidates.length > 0)) {
              await new Promise((r) => window.setTimeout(r, 250));
              if (options?.signal?.aborted) return false;
              resolved = await fetchAudioLookup(true);
              if (options?.signal?.aborted) return false;
            }

            resolvedVideoId =
              resolved?.primaryVideoId ||
              (Array.isArray(resolved?.videoIds) && resolved.videoIds[0] ? resolved.videoIds[0] : null);

            if (resolved?.directAudioUrl && !candidateUrls.includes(resolved.directAudioUrl)) {
              candidateUrls.push(resolved.directAudioUrl);
            }
            if (Array.isArray(resolved?.directAudioCandidates)) {
              for (const cand of resolved.directAudioCandidates) {
                if (cand?.url && !candidateUrls.includes(cand.url)) candidateUrls.push(cand.url);
              }
            }
          }

          // Direct CORS-enabled JioSaavn fallback if server IP couldn't match a direct stream
          if (candidateUrls.length === 0 && !getWidgetAndroidBridge()) {
            const cleanTitle = (raw: string) =>
              raw
                .replace(/\s*\((?:feat|ft|with|from|remaster|version|radio|edit|mix|official|audio|video|lyrics)[^)]*\)/gi, '')
                .replace(/\s*\[[^\]]*\]/g, '')
                .replace(/\s*[-–—]\s*(?:remaster(?:ed)?|radio edit|single|album|explicit|clean|bonus|deluxe|acoustic|live|version).*$/i, '')
                .replace(/\s+/g, ' ')
                .trim();
            const normText = (raw: string) =>
              cleanTitle(raw)
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, ' ')
                .trim();

            const cleanedTrackTitle = cleanTitle(track.title) || track.title;
            const primaryArtist = track.artist.split(',')[0].trim();
            const normTitle = normText(track.title);
            const normArtist = primaryArtist.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
            const artistToken = normArtist.split(' ').filter((w) => w.length >= 2)[0] || '';

            const saavnQueries = Array.from(
              new Set([
                `${cleanedTrackTitle} ${primaryArtist}`.trim(),
                cleanedTrackTitle.trim(),
              ]),
            ).filter(Boolean);

            const pickFromSaavn = async (query: string, strictArtist: boolean): Promise<string | null> => {
              const mirrors = ['https://saavn.sumit.co'];
              for (const baseUrl of mirrors) {
                const saavnController = new AbortController();
                const saavnTimer = window.setTimeout(() => saavnController.abort(), 5500);
                const onSaavnAbort = () => saavnController.abort();
                options?.signal?.addEventListener('abort', onSaavnAbort, { once: true });
                try {
                  const sRes = await fetch(
                    `${baseUrl}/api/search/songs?query=${encodeURIComponent(query)}&limit=8`,
                    { mode: 'cors', credentials: 'omit', signal: saavnController.signal },
                  ).catch(() => null);
                  if (!sRes?.ok) continue;
                  const sData = (await sRes.json().catch(() => null)) as {
                  data?: {
                    results?: Array<{
                      name?: string;
                      duration?: number | string;
                      language?: string;
                      label?: string;
                      artists?: { primary?: Array<{ name?: string }> };
                      downloadUrl?: Array<{ quality?: string; url?: string; link?: string }>;
                    }>;
                  };
                } | null;
                const expLow = track.title.toLowerCase();
                for (const item of sData?.data?.results || []) {
                  const itemLang = String(item.language || '').toLowerCase();
                  const itemRawTitle = String(item.name || '');
                  const itemLabel = String(item.label || '');
                  const variantHay = `${itemRawTitle} ${itemLabel}`.toLowerCase();
                  if (itemLang === 'instrumental' && !expLow.includes('instrumental')) continue;
                  if (
                    /(karaoke|instrumental|ambient|nightcore|velocity|slowed|reverb|lullaby|music box|zzang|ringtone)/i.test(
                      variantHay,
                    ) &&
                    !/(karaoke|instrumental|ambient|nightcore|velocity|slowed|reverb|lullaby|music box)/i.test(
                      expLow,
                    )
                  ) {
                    continue;
                  }
                  const itemTitle = normText(itemRawTitle);
                  const itemArtist = (item.artists?.primary || [])
                    .map((a) => String(a.name || '').toLowerCase())
                    .join(' ');
                  const dur = Number(item.duration || 0);
                  if (!itemTitle || dur < 65) continue;
                  if (track.durationSec >= 90 && dur < Math.max(65, Math.round(track.durationSec * 0.65))) {
                    continue;
                  }
                  const titleMatches =
                    itemTitle === normTitle ||
                    (normTitle.length >= 3 && (itemTitle.includes(normTitle) || normTitle.includes(itemTitle)));
                  const artistMatches =
                    !normArtist ||
                    itemArtist.includes(normArtist) ||
                    (Boolean(artistToken) && itemArtist.includes(artistToken));
                  if (titleMatches && (strictArtist ? artistMatches : itemTitle === normTitle || artistMatches)) {
                    const dls = Array.isArray(item.downloadUrl) ? item.downloadUrl : [];
                    const pick =
                      dls.find((d) => d.quality === (effectiveQuality === 'data_saver' ? '96kbps' : '320kbps')) ||
                      dls.find((d) => d.quality === '160kbps') ||
                      dls[dls.length - 1];
                    const directUrl = (pick?.url || pick?.link || '').replace(/^http:\/\//i, 'https://');
                    if (directUrl.startsWith('https://') && !isKnownPreviewClipUrl(directUrl)) {
                      return directUrl;
                    }
                  }
                  }
                } finally {
                  window.clearTimeout(saavnTimer);
                  options?.signal?.removeEventListener('abort', onSaavnAbort);
                }
              }
              return null;
            };

            for (let qi = 0; qi < saavnQueries.length; qi++) {
              if (options?.signal?.aborted) return false;
              const matched = await pickFromSaavn(saavnQueries[qi], qi === 0);
              if (matched && !candidateUrls.includes(matched)) {
                candidateUrls.push(matched);
                break;
              }
            }
          }
        }

        const fetchCandidates: string[] = [];
        for (const directUrl of candidateUrls) {
          if (isAndroidNativeApp && /^https:\/\//i.test(directUrl)) {
            // On Android phone IP, try direct HTTPS CDN first instead of bouncing through US proxy
            fetchCandidates.push(directUrl);
          }
          fetchCandidates.push(
            resolveApiUrl(`/api/audio-proxy?url=${encodeURIComponent(directUrl)}`),
          );
          if (!isAndroidNativeApp && /^https:\/\//i.test(directUrl)) {
            fetchCandidates.push(directUrl);
          }
        }

        let blob: Blob | null = null;
        let nativeAlreadyCached = hasNativeFile;
        if (isAndroidNativeApp && !nativeAlreadyCached && candidateUrls.length > 0 && !options?.signal?.aborted) {
          for (const directUrl of candidateUrls) {
            if (!/^https:\/\//i.test(directUrl)) continue;
            const natRes = await downloadAndroidDirectUrlToCache({
              url: directUrl,
              trackId: track.id,
              durationSec: track.durationSec,
              timeoutMs: 40_000,
            });
            if (natRes.ok) {
              nativeAlreadyCached = true;
              const b64 = (window as unknown as { KovaAndroidYtDlp?: { getCachedAudioBase64?: (id: string) => string } })
                .KovaAndroidYtDlp?.getCachedAudioBase64?.(track.id);
              if (b64) {
                try {
                  const bin = window.atob(b64);
                  const bytes = new Uint8Array(bin.length);
                  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                  if (bytes.byteLength >= minValidOfflineAudioBytes(track.durationSec)) {
                    blob = await normalizeAudioBlobMime(
                      new Blob([bytes], { type: natRes.mimeType || 'audio/mp4' }),
                      directUrl,
                    );
                  }
                } catch {
                  /* fall through to JS fetch if base64 decode fails */
                }
              }
              if (blob) break;
            }
          }
        }

        if (!blob) for (const targetUrl of fetchCandidates) {
          if (options?.signal?.aborted) return false;
          const dlController = new AbortController();
          const dlTimer = window.setTimeout(() => dlController.abort(), 45_000);
          const onOuterAbort = () => dlController.abort();
          options?.signal?.addEventListener('abort', onOuterAbort, { once: true });
          try {
            const res = await fetch(targetUrl, {
              credentials: 'omit',
              signal: dlController.signal,
            }).catch(() => null);
            if (!res || res.status !== 200) {
              logBetaEvent(
                'OFFLINE',
                'cache_candidate_http_fail',
                {
                  trackId: track.id,
                  title: track.title,
                  status: res?.status ?? 0,
                  isProxy: targetUrl.includes('/api/audio-proxy'),
                },
                'warn',
              );
              continue;
            }
            const contentType = (res.headers.get('content-type') || '').toLowerCase();
            if (
              contentType.includes('application/json') ||
              contentType.includes('text/html') ||
              contentType.includes('text/plain') ||
              contentType.includes('application/xml')
            ) {
              continue;
            }
            const rawBlob = await res.blob().catch(() => null);
            if (
              rawBlob &&
              isCompleteHttpAudioResponse({
                status: res.status,
                contentType,
                contentLengthHeader: res.headers.get('content-length'),
                actualBytes: rawBlob.size,
                durationSec: track.durationSec,
              })
            ) {
              blob = await normalizeAudioBlobMime(rawBlob, targetUrl);
              break;
            }
            if (rawBlob) {
              logBetaEvent(
                'OFFLINE',
                'cache_candidate_truncated_rejected',
                {
                  trackId: track.id,
                  title: track.title,
                  bytes: rawBlob.size,
                  contentLength: res.headers.get('content-length') || null,
                  minBytes: minValidOfflineAudioBytes(track.durationSec),
                },
                'warn',
              );
            }
          } finally {
            window.clearTimeout(dlTimer);
            options?.signal?.removeEventListener('abort', onOuterAbort);
          }
        }

        // On-device Android yt-dlp + aria2c (runs on phone IP, bypasses datacenter bot checks!)
        if (!blob && !options?.signal?.aborted && track.source !== 'local' && isAndroidYtDlpAvailable()) {
          const androidBlob = await downloadAndroidYtDlpAudioBlob({
            videoId: resolvedVideoId,
            query: `${track.artist} ${track.title}`.trim(),
            title: track.title,
            artist: track.artist,
            durationSec: track.durationSec,
            trackId: track.id,
          });
          if (androidBlob && androidBlob.size >= minValidOfflineAudioBytes(track.durationSec)) {
            ytdlpStatusRef.current = 'ok';
            blob = await normalizeAudioBlobMime(androidBlob, androidBlob.type || 'audio/mp4');
          }
        }

        // Background yt-dlp + aria2c fallback when direct CDNs are missing or unreachable
        if (
          !blob &&
          !options?.signal?.aborted &&
          track.source !== 'local' &&
          ytdlpStatusRef.current !== 'unavailable'
        ) {
          const ytParams = new URLSearchParams();
          if (resolvedVideoId) ytParams.set('videoId', resolvedVideoId);
          ytParams.set('title', track.title);
          ytParams.set('artist', track.artist);
          if (track.durationSec > 0) {
            ytParams.set('duration', String(Math.round(track.durationSec)));
          }
          ytParams.set(
            'quality',
            resolveEffectiveApiQuality(qualityModeRef.current, readNetworkSignals(), {
              batteryDataSaver: batteryDataSaverRef.current,
            }),
          );
          const ytController = new AbortController();
          const ytTimer = window.setTimeout(() => ytController.abort(), 58_000);
          const onYtAbort = () => ytController.abort();
          options?.signal?.addEventListener('abort', onYtAbort, { once: true });
          try {
            const ytRes = await fetch(resolveApiUrl(`/api/ytdlp-audio?${ytParams.toString()}`), {
              credentials: 'omit',
              signal: ytController.signal,
            }).catch(() => null);
            if (ytRes && ytRes.status === 200) {
              const contentType = (ytRes.headers.get('content-type') || '').toLowerCase();
              if (
                !contentType.includes('application/json') &&
                !contentType.includes('text/html') &&
                !contentType.includes('application/xml')
              ) {
                const rawBlob = await ytRes.blob().catch(() => null);
                if (
                  rawBlob &&
                  isCompleteHttpAudioResponse({
                    status: ytRes.status,
                    contentType,
                    contentLengthHeader: ytRes.headers.get('content-length'),
                    actualBytes: rawBlob.size,
                    durationSec: track.durationSec,
                  })
                ) {
                  ytdlpStatusRef.current = 'ok';
                  blob = await normalizeAudioBlobMime(rawBlob, contentType || rawBlob.type || 'audio/mp4');
                }
              }
            } else if (ytRes && ytRes.status === 503) {
              const errJson = (await ytRes.json().catch(() => null)) as { reason?: string } | null;
              if (errJson?.reason === 'ytdlp_unavailable') {
                ytdlpStatusRef.current = 'unavailable';
              } else if (errJson?.reason === 'bot_blocked') {
                ytdlpStatusRef.current = 'bot_blocked';
              }
            }
          } finally {
            window.clearTimeout(ytTimer);
            options?.signal?.removeEventListener('abort', onYtAbort);
          }
        }

        if (!blob || options?.signal?.aborted) {
          logBetaEvent(
            'OFFLINE',
            'cache_track_no_blob',
            {
              trackId: track.id,
              title: track.title,
              candidateCount: fetchCandidates.length,
              resolvedVideoId,
              ytdlpStatus: ytdlpStatusRef.current,
              aborted: Boolean(options?.signal?.aborted),
            },
            'warn',
          );
          return false;
        }
        await evictIfOverBudget(blob.size);
        let saved = await saveOfflineAudioBlob(track.id, blob, {
          title: track.title,
          artist: track.artist,
          playlistId: resolvedPlaylistId,
          pinned: options?.pinned ?? true,
          lastPlayedAt: new Date().toISOString(),
        });
        if (!saved) {
          await evictIfOverBudget(
            Math.max(blob.size, Math.floor(MAX_OFFLINE_AUTO_CACHE_BYTES * 0.35)),
          );
          saved = await saveOfflineAudioBlob(track.id, blob, {
            title: track.title,
            artist: track.artist,
            playlistId: resolvedPlaylistId,
            pinned: options?.pinned ?? true,
            lastPlayedAt: new Date().toISOString(),
          });
        }
        if (saved) {
          refreshOfflineVaultStats();
          if (isAndroidNativeApp && !nativeAlreadyCached && !hasAndroidNativeCachedAudio(track.id)) {
            void stageOfflineBlobToAndroidNative(track.id, blob);
          }
        }
        logBetaEvent(
          'OFFLINE',
          saved ? 'cache_track_saved' : 'cache_track_save_failed',
          {
            trackId: track.id,
            title: track.title,
            bytes: blob.size,
            mime: blob.type || 'unknown',
            playlistId: resolvedPlaylistId || null,
          },
          saved ? 'info' : 'error',
        );
        return saved;
      } catch (err) {
        logBetaEvent('OFFLINE', 'cache_track_exception', { trackId: track.id, error: err }, 'error');
        return false;
      } finally {
        inFlightVaultCachesRef.current.delete(track.id);
      }
    },
    [refreshOfflineVaultStats],
  );

  // Instant local hydration + fast decoupled live backend loading (XenoSong + Trending load independently in parallel!)
  useEffect(() => {
    let cancelled = false;
    let savedTracks: Track[] = [];
    let savedPlaylists: Playlist[] = [];

    let restoredSnapshot: PersistedPlaybackState | null = null;

    try {
      const savedTheme = window.localStorage.getItem(STORAGE_THEME_KEY);
      if (savedTheme === 'light' || savedTheme === 'dark') {
        themeRef.current = savedTheme;
        queueMicrotask(() => setTheme(savedTheme));
      }
      const savedSkin = window.localStorage.getItem(KOVA_SKIN_STORAGE_KEY);
      const resolvedSkin = resolveInterfaceSkinId(savedSkin);
      queueMicrotask(() => setUiSkin(resolvedSkin));
      themeHydratedRef.current = true;
      // Resolve seasonal mode from ?season= or persisted preference so / and /admin stay 100% synced
      const storedSeasonMode = window.localStorage.getItem(KOVA_SEASON_STORAGE_KEY);
      const preferredSeasonMode = resolvePreferredSeasonMode(window.location.search, storedSeasonMode);
      const resolvedSeason = resolveActiveSeason(preferredSeasonMode);
      queueMicrotask(() => setActiveSeason(resolvedSeason));

      const savedSourcesRaw = window.localStorage.getItem(STORAGE_SOURCES_KEY);
      if (savedSourcesRaw) {
        const sanitized = normalizeSourcesState(JSON.parse(savedSourcesRaw));
        sourcesStateRef.current = sanitized;
        queueMicrotask(() => setSourcesState(sanitized));
      }

      const savedQuality = window.localStorage.getItem(STORAGE_QUALITY_KEY) as QualityMode | null;
      if (savedQuality && QUALITY_CYCLE.includes(savedQuality)) {
        queueMicrotask(() => setQualityMode(savedQuality));
      }
      const savedBg = window.localStorage.getItem(STORAGE_BG_KEY);
      if (savedBg === 'false') queueMicrotask(() => setBackgroundRunning(false));
      const savedBatterySaver = window.localStorage.getItem(STORAGE_BATTERY_SAVER_KEY);
      if (savedBatterySaver === 'true') {
        batteryDataSaverRef.current = true;
        queueMicrotask(() => setBatteryDataSaver(true));
      }
      const savedWifiOnly = window.localStorage.getItem(STORAGE_WIFI_ONLY_CACHE_KEY);
      if (savedWifiOnly === 'false') {
        wifiOnlyAutoCacheRef.current = false;
        queueMicrotask(() => setWifiOnlyAutoCache(false));
      }

      const hubRaw = window.localStorage.getItem(STORAGE_HOME_HUB_KEY);
      if (hubRaw) {
        const parsedHub = JSON.parse(hubRaw) as HomeHubState;
        if (parsedHub && Array.isArray(parsedHub.trending)) {
          queueMicrotask(() => {
            setHomeHub(parsedHub);
            if (parsedHub.trending.length > 0) setTrendingTracks(parsedHub.trending);
          });
        }
      }

      const discRaw = window.localStorage.getItem(STORAGE_DISCOVER_CACHE_KEY);
      if (discRaw) {
        const parsedDisc = JSON.parse(discRaw) as {
          savedAt?: number;
          genres?: DiscoverGenreTab[];
          rankings?: RankedArtistEntry[];
          tracks?: Track[];
          artists?: ArtistProfile[];
          albums?: LiveAlbumCard[];
        };
        if (parsedDisc && typeof parsedDisc.savedAt === 'number' && Date.now() - parsedDisc.savedAt < 30 * 60 * 1000) {
          if (Array.isArray(parsedDisc.genres) && parsedDisc.genres.length > 1) {
            discoverGenresLoadedRef.current = true;
            queueMicrotask(() => setDiscoverGenres(parsedDisc.genres!));
          }
          if (Array.isArray(parsedDisc.rankings) && parsedDisc.rankings.length > 0) {
            discoverRankingsLoadedRef.current = true;
            queueMicrotask(() => setDiscoverRankings(parsedDisc.rankings!));
          }
          if (Array.isArray(parsedDisc.tracks) && parsedDisc.tracks.length > 0) {
            discoverFeedLoadedRef.current = true;
            queueMicrotask(() => {
              setDiscoverTracks(parsedDisc.tracks!);
              setDiscoverArtists(parsedDisc.artists || []);
              setDiscoverAlbums(parsedDisc.albums || []);
            });
          }
        }
      }

      const evRaw = window.localStorage.getItem(STORAGE_EVENTS_KEY);
      if (evRaw) {
        const parsedEv = JSON.parse(evRaw) as ListeningEvent[];
        if (Array.isArray(parsedEv)) queueMicrotask(() => setListeningEvents(parsedEv));
      }

      const tRaw = window.localStorage.getItem(STORAGE_TRACKS_KEY);
      if (tRaw) {
        const parsed = JSON.parse(tRaw) as Track[];
        if (Array.isArray(parsed)) savedTracks = parsed;
      }
      const pRaw = window.localStorage.getItem(STORAGE_PLAYLISTS_KEY);
      if (pRaw) {
        const parsedP = JSON.parse(pRaw) as Playlist[];
        if (Array.isArray(parsedP)) savedPlaylists = parsedP;
      }

      const savedDeviceId = window.localStorage.getItem(STORAGE_DEVICE_ID_KEY);
      if (savedDeviceId && savedDeviceId.length >= 4) {
        deviceIdRef.current = savedDeviceId;
      } else {
        deviceIdRef.current = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
        window.localStorage.setItem(STORAGE_DEVICE_ID_KEY, deviceIdRef.current);
      }

      const clearedRaw = window.localStorage.getItem(STORAGE_HISTORY_CLEARED_KEY);
      if (clearedRaw) {
        const parsedCleared = Date.parse(clearedRaw);
        if (Number.isFinite(parsedCleared) && parsedCleared > 0) {
          historyClearedAtRef.current = parsedCleared;
        }
      }

      const lastPlaybackRaw = window.localStorage.getItem(STORAGE_LAST_PLAYBACK_KEY);
      if (lastPlaybackRaw) {
        const parsedLast = JSON.parse(lastPlaybackRaw) as PersistedPlaybackState;
        if (parsedLast?.track?.id && parsedLast.track.title) {
          restoredSnapshot = parsedLast;
          restoredPlaybackRef.current = parsedLast;
          localPlaybackSavedAtRef.current = Date.parse(parsedLast.savedAt || '') || 0;
          if (!savedTracks.some((t) => t.id === parsedLast.track.id)) {
            savedTracks = [parsedLast.track, ...savedTracks];
          }
        }
      }
    } catch {
      /* ignore */
    }

    // 0ms Instant Hydration from localStorage + hold last-played song across app restarts!
    if (savedTracks.length > 0 || restoredSnapshot) {
      queueMicrotask(() => {
        if (cancelled) return;
        if (savedTracks.length > 0) {
          let purgedPreviewCount = 0;
          const sanitizedTracks = savedTracks.map((t) => {
            const badDirect = isKnownPreviewClipUrl(t.directFullAudioUrl);
            const badStream = isKnownPreviewClipUrl(t.streamUrl);
            if (!badDirect && !badStream) return t;
            purgedPreviewCount += 1;
            return {
              ...t,
              ...(badDirect ? { directFullAudioUrl: undefined } : {}),
              ...(badStream ? { streamUrl: undefined } : {}),
            };
          });
          if (purgedPreviewCount > 0) {
            logBetaEvent('AUDIO', 'startup_purged_preview_urls', { count: purgedPreviewCount }, 'warn');
          }
          setTracks(sanitizedTracks);
        }
        if (savedPlaylists.length > 0) setPlaylists(savedPlaylists);
        if (restoredSnapshot) {
          setCurrentTrackId(restoredSnapshot.track.id);
          currentTrackIdRef.current = restoredSnapshot.track.id;
          setCurrentTime(restoredSnapshot.currentTime || 0);
          currentTimeRef.current = restoredSnapshot.currentTime || 0;
          setTrackDurationSec(restoredSnapshot.durationSec || restoredSnapshot.track.durationSec || 0);
          if (Array.isArray(restoredSnapshot.queue) && restoredSnapshot.queue.length > 0) {
            setActiveQueue(restoredSnapshot.queue);
            activeQueueRef.current = restoredSnapshot.queue;
          }
          if (restoredSnapshot.queueSource?.label) {
            setQueueSource(restoredSnapshot.queueSource);
            queueSourceRef.current = restoredSnapshot.queueSource;
          }
          if (typeof restoredSnapshot.shuffle === 'boolean') {
            setShuffle(restoredSnapshot.shuffle);
            shuffleRef.current = restoredSnapshot.shuffle;
          }
          let hasSavedRepeatPref = false;
          try {
            hasSavedRepeatPref = Boolean(window.localStorage.getItem(REPEAT_STORAGE_KEY));
          } catch {
            hasSavedRepeatPref = false;
          }
          if (
            !hasSavedRepeatPref &&
            (restoredSnapshot.repeat === 'off' ||
              restoredSnapshot.repeat === 'all' ||
              restoredSnapshot.repeat === 'one')
          ) {
            setRepeat(restoredSnapshot.repeat);
            repeatRef.current = restoredSnapshot.repeat;
            if (restoredSnapshot.repeatCount !== undefined) {
              const legacyCount = nativeToRepeatCount(restoredSnapshot.repeatCount);
              setRepeatCount(legacyCount);
              repeatCountRef.current = legacyCount;
            }
          }
          if (typeof restoredSnapshot.volume === 'number' && restoredSnapshot.volume >= 0 && restoredSnapshot.volume <= 1) {
            setVolume(restoredSnapshot.volume);
            volumeRef.current = restoredSnapshot.volume;
          }
        } else if (savedTracks.length > 0) {
          setCurrentTrackId((cur) => cur || savedTracks[0].id);
        }
        setCatalogLoading(false);
      });
    }

    // Import shared playlist automatically if URL contains ?sharedPlaylist=...
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const sharedToken = urlParams.get('sharedPlaylist');
      if (sharedToken) {
        const decoded = decodeSharedPlaylist(sharedToken);
        if (decoded && decoded.tracks.length > 0) {
          queueMicrotask(() => {
            if (cancelled) return;
            setTracks((prev) => {
              const seen = new Set(prev.map((t) => t.id));
              const fresh = decoded.tracks.filter((t) => !seen.has(t.id));
              return [...fresh, ...prev];
            });
            setPlaylists((prev) => {
              if (prev.some((p) => p.id === decoded.playlist.id)) return prev;
              return [decoded.playlist, ...prev];
            });
            setActivePlaylistId(decoded.playlist.id);
            setActiveNav('playlists');
            setToast(`Opened shared playlist "${decoded.playlist.name}" (${decoded.tracks.length} songs).`);
          });
          urlParams.delete('sharedPlaylist');
          const cleanUrl = `${window.location.pathname}${urlParams.toString() ? `?${urlParams.toString()}` : ''}`;
          window.history.replaceState({}, '', cleanUrl);
        }
      }
      const playQuery = urlParams.get('play');
      if (playQuery && playQuery.trim()) {
        queueMicrotask(() => {
          if (cancelled) return;
          setSearchQuery(playQuery.trim());
        });
        urlParams.delete('play');
        const cleanUrl = `${window.location.pathname}${urlParams.toString() ? `?${urlParams.toString()}` : ''}`;
        window.history.replaceState({}, '', cleanUrl);
      }
    } catch {
      /* ignore malformed share link */
    }

    async function bootstrapLiveBackend() {
      if (savedTracks.length === 0) setCatalogLoading(true);
      const cachedIds = new Set<string>();
      refreshOfflineVaultStats();
      const durationMap: Record<string, number> = {};
      for (const t of savedTracks) {
        if (t.id && Number.isFinite(t.durationSec) && t.durationSec > 0) {
          durationMap[t.id] = t.durationSec;
        }
      }
      void pruneUndersizedOfflineBlobs(durationMap)
        .then(({ removedIds }) => {
          if (cancelled) return;
          if (removedIds.length > 0) {
            const removedSet = new Set(removedIds);
            logBetaEvent(
              'OFFLINE',
              'startup_pruned_partial_blobs',
              { removedCount: removedIds.length, removedIds: removedIds.slice(0, 12) },
              'warn',
            );
            setTracks((prev) =>
              prev.some((t) => removedSet.has(t.id) && t.offlineCached)
                ? prev.map((t) => (removedSet.has(t.id) ? { ...t, offlineCached: false } : t))
                : prev,
            );
            refreshOfflineVaultStats();
          }
          return reconcileOfflineFlagsFromVault();
        })
        .then((validSet) => {
          if (cancelled || !validSet) return;
          for (const id of validSet) cachedIds.add(id);
        });
      const savedMap = new Map(savedTracks.map((t) => [t.id, t]));

      // Fire XenoSong default playlist AND trending charts in parallel; render each immediately as it arrives!
      const xenoPromise = fetch('/api/playlists/live-default')
        .then((r) => (r.ok ? r.json() : null))
        .then(
          (
            data: {
              ok?: boolean;
              playlist?: Playlist;
              tracks?: Track[];
            } | null,
          ) => {
            if (cancelled || !data?.ok || !data.playlist || !Array.isArray(data.tracks)) return;
            const liveTracks = data.tracks.map((lt) => {
              const prev = savedMap.get(lt.id);
              return prev
                ? {
                    ...lt,
                    liked: prev.liked,
                    offlineCached: cachedIds.has(lt.id),
                    youtubeVideoId: prev.youtubeVideoId || lt.youtubeVideoId,
                    youtubeVideoIds: prev.youtubeVideoIds || lt.youtubeVideoIds,
                    videoStreamUrl: prev.videoStreamUrl || lt.videoStreamUrl,
                    lrcText: prev.lrcText || lt.lrcText,
                  }
                : { ...lt, offlineCached: cachedIds.has(lt.id) };
            });

            setTracks((prev) => {
              const prevMap = new Map(prev.map((t) => [t.id, t]));
              const merged: Track[] = liveTracks.map((lt) => {
                const cur = prevMap.get(lt.id);
                return cur
                  ? {
                      ...lt,
                      liked: cur.liked ?? lt.liked,
                      offlineCached: cachedIds.has(lt.id),
                      youtubeVideoId: cur.youtubeVideoId || lt.youtubeVideoId,
                      youtubeVideoIds: cur.youtubeVideoIds || lt.youtubeVideoIds,
                      videoStreamUrl: cur.videoStreamUrl || lt.videoStreamUrl,
                      lrcText: cur.lrcText || lt.lrcText,
                    }
                  : lt;
              });
              const liveIdSet = new Set(merged.map((t) => t.id));
              for (const existing of [...prev, ...savedTracks]) {
                if (!liveIdSet.has(existing.id)) {
                  liveIdSet.add(existing.id);
                  merged.push({ ...existing, offlineCached: cachedIds.has(existing.id) });
                }
              }
              return merged;
            });

            setPlaylists((prev) => {
              const liveDefault = data.playlist!;
              const prevDefault =
                prev.find((p) => p.isDefaultSet || p.id === liveDefault.id) ||
                savedPlaylists.find((p) => p.isDefaultSet || p.id === liveDefault.id);
              const extraUserIds = (prevDefault?.trackIds || []).filter((id) => !id.startsWith('sp-'));
              const updatedDefault: Playlist = {
                ...liveDefault,
                trackIds: Array.from(new Set([...liveDefault.trackIds, ...extraUserIds])),
                lastSyncedAt: new Date().toISOString(),
                isDefaultSet: true,
                cacheEnabled: prevDefault?.cacheEnabled,
              };
              const othersMap = new Map<string, Playlist>();
              for (const sp of [...savedPlaylists, ...prev]) {
                if (!sp.isDefaultSet && sp.id !== updatedDefault.id) othersMap.set(sp.id, sp);
              }
              return [updatedDefault, ...Array.from(othersMap.values())];
            });

            if (liveTracks[0]) {
              setCurrentTrackId((cur) => cur || liveTracks[0].id);
            }
            lastBgSyncRef.current = Date.now();
            setCatalogLoading(false);
          },
        )
        .catch(() => {});

      const homeHubPromise = fetch('/api/catalog?category=home')
        .then((r) => (r.ok ? r.json() : null))
        .then(
          (
            data: {
              latestReleases?: Track[];
              trending?: Track[];
              topArtists?: ArtistProfile[];
              featuredAlbums?: LiveAlbumCard[];
              sources?: string[];
            } | null,
          ) => {
            if (cancelled || !data) return;
            const latestReleases = (data.latestReleases || []).map((t) => ({
              ...t,
              offlineCached: cachedIds.has(t.id),
            }));
            const liveTrending = (data.trending || []).map((t) => ({
              ...t,
              offlineCached: cachedIds.has(t.id),
            }));
            const nextHub: HomeHubState = {
              latestReleases,
              trending: liveTrending,
              topArtists: Array.isArray(data.topArtists) ? data.topArtists : [],
              featuredAlbums: Array.isArray(data.featuredAlbums) ? data.featuredAlbums : [],
              sources: Array.isArray(data.sources) && data.sources.length > 0 ? data.sources : ['Spotify', 'YouTube Music'],
            };
            setHomeHub(nextHub);
            try {
              window.localStorage.setItem(STORAGE_HOME_HUB_KEY, JSON.stringify(nextHub));
            } catch {
              /* ignore */
            }
            if (liveTrending.length > 0) {
              setTrendingTracks(liveTrending);
              setDiscoverTracks((cur) => (cur.length === 0 ? liveTrending : cur));
            }
            const combined = [...latestReleases, ...liveTrending];
            if (combined.length > 0) {
              setTracks((prev) => {
                if (prev.length === 0) return combined;
                const seen = new Set(prev.map((t) => t.id));
                const additions = combined.filter((t) => !seen.has(t.id));
                return additions.length > 0 ? [...prev, ...additions] : prev;
              });
              setCurrentTrackId((cur) => cur || combined[0].id);
              setCatalogLoading(false);
            }
          },
        )
        .catch(() => {});

      await Promise.allSettled([xenoPromise, homeHubPromise]);
      if (!cancelled) setCatalogLoading(false);
    }

    void bootstrapLiveBackend();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist tracks & playlists locally (debounced to prevent blocking main thread on rapid updates)
  useEffect(() => {
    if (tracks.length === 0) return;
    const flush = () => {
      try {
        const serializable = tracks.map((t) => ({ ...t, localObjectUrl: undefined }));
        window.localStorage.setItem(STORAGE_TRACKS_KEY, JSON.stringify(serializable));
      } catch {
        /* ignore */
      }
    };
    const timer = window.setTimeout(flush, 600);
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        window.clearTimeout(timer);
        flush();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [tracks]);

  useEffect(() => {
    if (playlists.length === 0) return;
    try {
      window.localStorage.setItem(STORAGE_PLAYLISTS_KEY, JSON.stringify(playlists));
    } catch {
      /* ignore */
    }
  }, [playlists]);

  // Apply Dark/Light Mode + Global Interface Skin + Seasonal Mood Palette Tokens on <html>
  useEffect(() => {
    applyInterfaceAppearanceToDocument({
      skinId: uiSkin,
      theme,
      moodTheme,
      activeSeason,
    });
    if (themeHydratedRef.current) {
      try {
        window.localStorage.setItem(STORAGE_THEME_KEY, theme);
        window.localStorage.setItem(KOVA_SKIN_STORAGE_KEY, uiSkin);
        window.dispatchEvent(new Event(KOVA_THEME_SYNC_EVENT));
      } catch {
        /* ignore */
      }
    }
  }, [theme, moodTheme, activeSeason, uiSkin]);

  const handleSelectUiSkin = useCallback((skinId: InterfaceSkinId) => {
    const resolved = resolveInterfaceSkinId(skinId);
    setUiSkin(resolved);
    try {
      window.localStorage.setItem(KOVA_SKIN_STORAGE_KEY, resolved);
      window.dispatchEvent(new Event(KOVA_THEME_SYNC_EVENT));
    } catch {
      /* ignore */
    }
  }, []);

  const handleResetUiSkin = useCallback(() => {
    handleSelectUiSkin('xeno');
  }, [handleSelectUiSkin]);

  // Live Spotify Playlist Auto-Sync (detects added & removed songs on 6YVn50ZF1VGzCdFD6T98eJ!)
  const syncDefaultSpotifyPlaylist = useCallback(
    async (silent = false) => {
      if (!silent) setSyncingLive(true);
      try {
        const res = await fetch('/api/playlists/live-default?fresh=1');
        const data = (await res.json()) as {
          ok?: boolean;
          playlist?: Playlist;
          tracks?: Track[];
          syncedAt?: string;
        };
        if (!res.ok || !data.playlist || !data.tracks) {
          if (!silent) setSyncMessage('Could not reach Spotify playlist endpoint.');
          return;
        }

        const remoteTracks = data.tracks;
        const remoteIds = new Set(remoteTracks.map((t) => t.id));
        const currentDefault = playlistsRef.current.find((p) => p.isDefaultSet);
        const prevSpotifyIds = new Set((currentDefault?.trackIds || []).filter((id) => id.startsWith('sp-')));

        const newlyAdded = remoteTracks.filter((t) => !prevSpotifyIds.has(t.id));
        const removedIds = Array.from(prevSpotifyIds).filter((id) => !remoteIds.has(id));
        const shouldAutoCache =
          Boolean(currentDefault?.cacheEnabled) &&
          shouldPrefetchUpcomingTrack({
            qualityMode: qualityModeRef.current,
            signals: readNetworkSignals(),
            batteryDataSaver: batteryDataSaverRef.current,
          });

        setTracks((prev) => {
          const prevMap = new Map(prev.map((t) => [t.id, t]));
          const updatedRemote = remoteTracks.map((rt) => {
            const existing = prevMap.get(rt.id);
            return existing
              ? {
                  ...rt,
                  liked: existing.liked,
                  offlineCached: Boolean(existing.offlineCached),
                  youtubeVideoId: existing.youtubeVideoId,
                  videoStreamUrl: existing.videoStreamUrl,
                }
              : { ...rt, offlineCached: false };
          });
          const remoteIdSet = new Set(updatedRemote.map((t) => t.id));
          const preservedOthers = prev.filter((t) => !remoteIdSet.has(t.id) && !removedIds.includes(t.id));
          return [...updatedRemote, ...preservedOthers];
        });

        setPlaylists((prev) => {
          const extraUserIds = (currentDefault?.trackIds || []).filter((id) => !id.startsWith('sp-'));
          const updatedPl: Playlist = {
            ...data.playlist!,
            trackIds: Array.from(new Set([...data.playlist!.trackIds, ...extraUserIds])),
            lastSyncedAt: data.syncedAt || new Date().toISOString(),
            isDefaultSet: true,
            cacheEnabled: currentDefault?.cacheEnabled,
          };
          const others = prev.filter((p) => !p.isDefaultSet && p.id !== updatedPl.id);
          return [updatedPl, ...others];
        });

        // Reconcile offline flags strictly with local IndexedDB without blocking sync
        void reconcileOfflineFlagsFromVault();

        // Only cache newly added uncached/unattempted tracks asynchronously in the background when caching is enabled
        if (shouldAutoCache && newlyAdded.length > 0) {
          const cachedIdSet = new Set(
            tracksRef.current.filter((t) => t.offlineCached).map((t) => t.id),
          );
          const pendingAutoCache = newlyAdded
            .filter((t) => !cachedIdSet.has(t.id) && !attemptedAutoCacheIdsRef.current.has(t.id))
            .slice(0, 6);
          if (pendingAutoCache.length > 0) {
            for (const track of pendingAutoCache) {
              attemptedAutoCacheIdsRef.current.add(track.id);
            }
            void (async () => {
              for (const track of pendingAutoCache) {
                const ok = await cacheTrackAudioToVault(track, {
                  playlistId: currentDefault?.id,
                  pinned: false,
                });
                if (ok) {
                  setTracks((prev) =>
                    prev.map((t) => (t.id === track.id ? { ...t, offlineCached: true } : t)),
                  );
                }
              }
              refreshOfflineVaultStats();
            })();
          }
        }

        if (!silent || newlyAdded.length > 0 || removedIds.length > 0) {
          const summary =
            newlyAdded.length === 0 && removedIds.length === 0
              ? `Synced live with Spotify "${data.playlist.name}" · ${remoteTracks.length} songs up to date.`
              : `Live Sync updated "${data.playlist.name}" · +${newlyAdded.length} added, -${removedIds.length} removed.`;
          setSyncMessage(summary);
          if (newlyAdded.length > 0 || removedIds.length > 0) showToast(summary);
        }
      } catch {
        if (!silent) setSyncMessage('Network error during live Spotify sync.');
      } finally {
        if (!silent) setSyncingLive(false);
      }
    },
    [cacheTrackAudioToVault, reconcileOfflineFlagsFromVault, refreshOfflineVaultStats, showToast],
  );

  // Smart background polling every 10m + focus check with 5m cooldown (saves battery & mobile data)
  useEffect(() => {
    const maybeSync = () => {
      if (Date.now() - lastBgSyncRef.current < 300_000) return;
      lastBgSyncRef.current = Date.now();
      void syncDefaultSpotifyPlaylist(true);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') maybeSync();
    };
    document.addEventListener('visibilitychange', onVisibility);
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') maybeSync();
    }, 600_000);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(interval);
    };
  }, [syncDefaultSpotifyPlaylist]);

  useEffect(() => {
    userQueueRef.current = userQueue;
  }, [userQueue]);

  // Mode-aware debounced global search (Songs strictly ranks by song title; Artists by artist; Albums by album)
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      queueMicrotask(() => {
        setSearchResults([]);
        setSearchArtists([]);
        setSearchAlbums([]);
        setSearchingGlobal(false);
      });
      return;
    }

    let cancelled = false;
    // Instant local matches while live catalog responds so search feels snappy
    const localPool = mergeUniqueTracks(tracksRef.current, [
      ...homeHubRef.current.trending,
      ...homeHubRef.current.latestReleases,
    ]);
    const instantLocal = rankSearchTracks(localPool, q, searchMode, 12);
    queueMicrotask(() => {
      setSearchingGlobal(true);
      if (instantLocal.length > 0 && (searchMode === 'all' || searchMode === 'songs')) {
        setSearchResults((prev) => (prev.length === 0 ? instantLocal : prev));
      }
    });

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(q)}&limit=28&mode=${encodeURIComponent(searchMode)}`,
        );
        const data = (await res.json()) as {
          tracks?: Track[];
          artists?: ArtistProfile[];
          albums?: LiveAlbumCard[];
        };
        if (!cancelled) {
          const remoteTracks = data.tracks || [];
          const mergedRanked = rankSearchTracks(
            [...remoteTracks, ...instantLocal],
            q,
            searchMode,
            28,
          );
          setSearchResults(mergedRanked);
          setSearchArtists(data.artists || []);
          setSearchAlbums(data.albums || []);
        }
      } catch {
        if (!cancelled) {
          setSearchResults(instantLocal);
        }
      } finally {
        if (!cancelled) setSearchingGlobal(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, searchMode]);

  // Live Home Scraper Refresh (Zero proxy fallback)
  const refreshHomeHub = useCallback(
    async (forceRefresh = true) => {
      setHomeSyncing(true);
      try {
        const res = await fetch(`/api/catalog?category=home${forceRefresh ? '&fresh=1' : ''}`);
        const data = (await res.json()) as {
          latestReleases?: Track[];
          trending?: Track[];
          topArtists?: ArtistProfile[];
          featuredAlbums?: LiveAlbumCard[];
          sources?: string[];
        };
        const latestReleases = data.latestReleases || [];
        const liveTrending = data.trending || [];
        const nextHub: HomeHubState = {
          latestReleases,
          trending: liveTrending,
          topArtists: Array.isArray(data.topArtists) ? data.topArtists : [],
          featuredAlbums: Array.isArray(data.featuredAlbums) ? data.featuredAlbums : [],
          sources: Array.isArray(data.sources) && data.sources.length > 0 ? data.sources : ['Spotify', 'Apple Music', 'Deezer'],
        };
        setHomeHub(nextHub);
        try {
          window.localStorage.setItem(STORAGE_HOME_HUB_KEY, JSON.stringify(nextHub));
        } catch {
          /* ignore */
        }
        if (liveTrending.length > 0) setTrendingTracks(liveTrending);
        const combined = [...latestReleases, ...liveTrending];
        if (combined.length > 0) {
          setTracks((prev) => {
            const seen = new Set(prev.map((t) => t.id));
            const additions = combined.filter((t) => !seen.has(t.id));
            return additions.length > 0 ? [...prev, ...additions] : prev;
          });
        }
        if (forceRefresh) showToast('Synced latest live music, artists, and albums.');
      } catch {
        if (forceRefresh) showToast('Live home sync temporarily unavailable.');
      } finally {
        setHomeSyncing(false);
      }
    },
    [showToast],
  );

  // Endless Mix: Top Trending FIRST, followed by seamless infinite-scroll additions (strictly deduplicated!)
  const endlessMixTracks = useMemo(
    () =>
      buildEndlessMixTracks(
        homeHub.trending.length > 0 ? homeHub.trending : trendingTracks,
        homeInfiniteTracks,
        homeHub.latestReleases,
      ),
    [homeHub.trending, homeHub.latestReleases, trendingTracks, homeInfiniteTracks],
  );

  const recentlyPlayedTracks = useMemo(
    () => buildRecentlyPlayedTracks(listeningEvents, tracks, 12),
    [listeningEvents, tracks],
  );

  const homeMixCards = useMemo(
    () =>
      buildHomeMixes({
        trending: homeHub.trending.length > 0 ? homeHub.trending : trendingTracks,
        latest: homeHub.latestReleases,
        library: tracks,
        recent: recentlyPlayedTracks,
        events: listeningEvents,
        likedTracks: tracks.filter((t) => t.liked),
        perMixOverrides: mixTracksCache,
      }),
    [
      homeHub.trending,
      homeHub.latestReleases,
      trendingTracks,
      tracks,
      recentlyPlayedTracks,
      listeningEvents,
      mixTracksCache,
    ],
  );

  const selectedMix = useMemo(
    () => (selectedMixId ? homeMixCards.find((m) => m.id === selectedMixId) ?? null : null),
    [selectedMixId, homeMixCards],
  );

  const recommendedHomeTracks = useMemo(() => {
    const primary = autoplayQueue.length > 0 ? autoplayQueue : [];
    const fallbackPool = mergeUniqueTracks(
      [...homeHub.trending.slice(4), ...tracks.filter((t) => t.liked), ...homeHub.latestReleases.slice(4)],
      [],
    );
    return mergeUniqueTracks(primary, fallbackPool).slice(0, 12);
  }, [autoplayQueue, homeHub.trending, homeHub.latestReleases, tracks]);

  // Continuous Infinite Remix & Endless Mix Batch Loader (never exhausts, deduplicates across title+artist)
  const loadMoreInfiniteMixBatch = useCallback(async (mode: 'remix' | 'mix'): Promise<Track[]> => {
    if (infiniteRemixInFlightRef.current) return [];
    infiniteRemixInFlightRef.current = true;
    try {
      const page = remixPageRef.current;
      remixPageRef.current = page + 1;
      const curTrack =
        tracksRef.current.find((t) => t.id === currentTrackIdRef.current) ||
        activeQueueRef.current[0] ||
        null;
      const recentArtists = Array.from(
        new Set(
          [
            curTrack?.artist,
            ...listeningEventsRef.current.slice(0, 8).map((e) => e.artist),
            ...activeQueueRef.current.slice(-6).map((t) => t.artist),
          ].filter((a): a is string => Boolean(a)),
        ),
      );
      const batchPlan = pickNextInfiniteBatchQuery({
        step: page,
        mode,
        recentArtists,
        currentTrack: curTrack,
      });
      const seedQuery = page === 0 && remixSeedRef.current ? remixSeedRef.current : batchPlan.query;

      const existingIds = activeQueueRef.current.map((t) => t.id);
      const existingKeys = activeQueueRef.current.map(
        (t) => `${t.title.toLowerCase()}::${t.artist.toLowerCase()}`,
      );

      let incoming: Track[] = [];
      try {
        const res = await fetch('/api/recommendations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode,
            seedQuery,
            offset: batchPlan.offset,
            playlistTracks: activeQueueRef.current.slice(-20),
            listeningHistory: listeningEventsRef.current.slice(0, 40),
            likedTracks: tracksRef.current.filter((t) => t.liked).slice(0, 20),
            excludeTrackIds: existingIds.slice(-120),
            excludeKeys: existingKeys.slice(-120),
            limit: 16,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { tracks?: Track[] };
          if (Array.isArray(data.tracks)) incoming = data.tracks;
        }
      } catch {
        /* fallback to catalog endpoint below */
      }

      if (incoming.length < 4) {
        try {
          const qs = new URLSearchParams({
            category: 'discover',
            genreId: '0',
            genreLabel: seedQuery,
            vibe: seedQuery,
            offset: String(batchPlan.offset),
            limit: '18',
          });
          const catRes = await fetch(`/api/catalog?${qs.toString()}`);
          if (catRes.ok) {
            const catData = (await catRes.json()) as { tracks?: Track[] };
            if (Array.isArray(catData.tracks)) {
              incoming = [...incoming, ...catData.tracks];
            }
          }
        } catch {
          /* ignore */
        }
      }

      if (incoming.length === 0) return [];

      let addedTracks: Track[] = [];
      setActiveQueue((prev) => {
        const { queue: extended, addedCount } = appendUniqueInfiniteTracks(prev, incoming);
        addedTracks = addedCount > 0 ? extended.slice(-addedCount) : [];
        activeQueueRef.current = extended;
        basePlaylistQueueRef.current = appendUniqueInfiniteTracks(basePlaylistQueueRef.current, incoming).queue;
        return extended;
      });
      setTracks((prev) => {
        const seen = new Set(prev.map((t) => t.id));
        const fresh = incoming.filter((t) => !seen.has(t.id));
        return fresh.length > 0 ? [...prev, ...fresh] : prev;
      });
      if (mode === 'mix') {
        setHomeInfiniteTracks((prev) => appendUniqueInfiniteTracks(prev, incoming).queue);
      }
      return addedTracks;
    } finally {
      infiniteRemixInFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    loadMoreInfiniteMixBatchRef.current = loadMoreInfiniteMixBatch;
  }, [loadMoreInfiniteMixBatch]);

  // Home Infinite Scroll Loader (fetches continuous live tracks on scroll & seamlessly appends to active Endless Mix queue!)
  const loadMoreHomeTracks = useCallback(async () => {
    if (homeInfiniteInFlightRef.current || !homeInfiniteHasMore) return;
    homeInfiniteInFlightRef.current = true;
    setHomeInfiniteLoading(true);
    try {
      const pageIndex = Math.floor(homeInfiniteOffset / 18);
      const batchPlan = pickNextInfiniteBatchQuery({
        step: pageIndex,
        mode: 'mix',
        recentArtists: listeningEventsRef.current.slice(0, 6).map((e) => e.artist),
      });
      const qs = new URLSearchParams({
        category: 'discover',
        genreId: '0',
        genreLabel: batchPlan.query || 'Global Top',
        vibe: pageIndex >= 1 ? batchPlan.query : '',
        offset: String(batchPlan.offset),
        limit: '18',
      });
      const res = await fetch(`/api/catalog?${qs.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as { tracks?: Track[]; hasMore?: boolean };
      const incoming = data.tracks || [];
      if (incoming.length > 0) {
        setHomeInfiniteTracks((prev) => appendUniqueInfiniteTracks(prev, incoming).queue);
        setTracks((prev) => {
          const seen = new Set(prev.map((t) => t.id));
          const additions = incoming.filter((t) => !seen.has(t.id));
          return additions.length > 0 ? [...prev, ...additions] : prev;
        });
        // Non-interrupted playback: seamlessly extend active Endless Mix queue without restarting current track!
        if (queueSourceRef.current.type === 'endless_mix') {
          setActiveQueue((prev) => {
            const extended = appendUniqueInfiniteTracks(prev, incoming).queue;
            activeQueueRef.current = extended;
            basePlaylistQueueRef.current = appendUniqueInfiniteTracks(basePlaylistQueueRef.current, incoming).queue;
            return extended;
          });
        }
        setHomeInfiniteOffset((o) => o + 18);
      } else {
        // Fallback through recommendation engine so endless scroll never stalls
        await loadMoreInfiniteMixBatch('mix');
        setHomeInfiniteOffset((o) => o + 18);
      }
    } catch {
      /* retry on next scroll or automatic pre-fetch */
    } finally {
      homeInfiniteInFlightRef.current = false;
      setHomeInfiniteLoading(false);
    }
  }, [homeInfiniteOffset, homeInfiniteHasMore, loadMoreInfiniteMixBatch]);

  useEffect(() => {
    loadMoreHomeTracksRef.current = loadMoreHomeTracks;
  }, [loadMoreHomeTracks]);

  const homeContentReady = !(catalogLoading && tracks.length === 0 && homeHub.latestReleases.length === 0);

  // IntersectionObserver + scroll-near-bottom listener for seamless Home Infinite Scroll
  useEffect(() => {
    if (activeNav !== 'home' || searchQuery.trim() || !homeContentReady) return;
    const sentinel = homeSentinelRef.current;
    const scroller = mainScrollRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          void loadMoreHomeTracks();
        }
      },
      {
        root: scroller,
        rootMargin: '520px 0px',
        threshold: 0.01,
      },
    );
    observer.observe(sentinel);

    const onScroll = () => {
      if (!scroller) return;
      if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 520) {
        void loadMoreHomeTracks();
      }
    };
    scroller?.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      observer.disconnect();
      scroller?.removeEventListener('scroll', onScroll);
    };
  }, [activeNav, searchQuery, homeContentReady, loadMoreHomeTracks]);

  const saveDiscoverCache = useCallback(
    (patch: Partial<{ genres: DiscoverGenreTab[]; rankings: RankedArtistEntry[]; tracks: Track[]; artists: ArtistProfile[]; albums: LiveAlbumCard[] }>) => {
      try {
        const prevRaw = window.localStorage.getItem(STORAGE_DISCOVER_CACHE_KEY);
        const prev = prevRaw ? (JSON.parse(prevRaw) as Record<string, unknown>) : {};
        window.localStorage.setItem(
          STORAGE_DISCOVER_CACHE_KEY,
          JSON.stringify({ ...prev, ...patch, savedAt: Date.now() }),
        );
      } catch {
        /* ignore */
      }
    },
    [],
  );

  // Unlimited Live Discover Fetch (Dynamic Genres + Vibe Explorer + Pagination)
  const fetchDiscoverPage = useCallback(
    async (opts: { genreId?: string; genreLabel?: string; vibe?: string; offset?: number; append?: boolean }) => {
      const gId = opts.genreId ?? discoverGenreId;
      const gLabel = opts.genreLabel ?? discoverGenreLabel;
      const vibe = opts.vibe ?? discoverActiveVibe;
      const offset = opts.offset ?? 0;
      const append = Boolean(opts.append);

      if (append) setDiscoverLoadingMore(true);
      else setDiscoverLoading(true);

      try {
        const qs = new URLSearchParams({
          category: 'discover',
          genreId: gId,
          genreLabel: gLabel,
          vibe,
          offset: String(offset),
          limit: '24',
        });
        const res = await fetch(`/api/catalog?${qs.toString()}`);
        const data = (await res.json()) as {
          tracks?: Track[];
          artists?: ArtistProfile[];
          albums?: LiveAlbumCard[];
          hasMore?: boolean;
        };
        const incomingTracks = data.tracks || [];
        setDiscoverTracks((prev) => {
          if (!append) return incomingTracks;
          const seen = new Set(prev.map((t) => t.id));
          return [...prev, ...incomingTracks.filter((t) => !seen.has(t.id))];
        });
        if (!append) {
          setDiscoverArtists(data.artists || []);
          setDiscoverAlbums(data.albums || []);
          discoverFeedLoadedRef.current = incomingTracks.length > 0;
          if (gId === '0' && !vibe && incomingTracks.length > 0) {
            saveDiscoverCache({
              tracks: incomingTracks,
              artists: data.artists || [],
              albums: data.albums || [],
            });
          }
        }
        setDiscoverOffset(offset);
        setDiscoverHasMore(Boolean(data.hasMore));
      } catch {
        if (!append && !discoverFeedLoadedRef.current) {
          setDiscoverTracks([]);
          setDiscoverArtists([]);
          setDiscoverAlbums([]);
        }
      } finally {
        setDiscoverLoading(false);
        setDiscoverLoadingMore(false);
      }
    },
    [discoverGenreId, discoverGenreLabel, discoverActiveVibe, saveDiscoverCache],
  );

  const fetchDiscoverRankings = useCallback(
    async (forceFresh = false) => {
      if (discoverRankingsInFlightRef.current) return;
      discoverRankingsInFlightRef.current = true;
      setDiscoverRankingsLoading(true);
      try {
        const res = await fetch(
          `/api/catalog?category=discover_rankings&limit=10${forceFresh ? '&fresh=1' : ''}`,
        );
        const data = res.ok ? ((await res.json()) as { rankings?: RankedArtistEntry[] }) : null;
        if (Array.isArray(data?.rankings) && data.rankings.length > 0) {
          discoverRankingsLoadedRef.current = true;
          setDiscoverRankings(data.rankings);
          saveDiscoverCache({ rankings: data.rankings });
          if (forceFresh) showToast('Refreshed live global artist rankings.');
        }
      } catch {
        if (forceFresh) showToast('Could not refresh global charts right now.');
      } finally {
        discoverRankingsInFlightRef.current = false;
        setDiscoverRankingsLoading(false);
      }
    },
    [saveDiscoverCache, showToast],
  );

  // Hydrate live Discover genres, year top artists rankings, & initial feed cleanly without self-cancelling
  useEffect(() => {
    if (activeNav !== 'discover') return;
    let cancelled = false;

    if (!discoverGenresLoadedRef.current) {
      fetch('/api/catalog?category=discover_genres')
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { genres?: DiscoverGenreTab[] } | null) => {
          if (!cancelled && Array.isArray(data?.genres) && data.genres.length > 0) {
            discoverGenresLoadedRef.current = true;
            setDiscoverGenres(data.genres);
            saveDiscoverCache({ genres: data.genres });
          }
        })
        .catch(() => {});
    }

    if (!discoverRankingsLoadedRef.current && !discoverRankingsInFlightRef.current) {
      void fetchDiscoverRankings(false);
    }

    if (!discoverFeedLoadedRef.current && !discoverFeedInFlightRef.current) {
      discoverFeedInFlightRef.current = true;
      void fetchDiscoverPage({
        genreId: discoverGenreId,
        genreLabel: discoverGenreLabel,
        vibe: discoverActiveVibe,
        offset: 0,
        append: false,
      }).finally(() => {
        discoverFeedInFlightRef.current = false;
      });
    }

    return () => {
      cancelled = true;
    };
  }, [activeNav, discoverGenreId, discoverGenreLabel, discoverActiveVibe, fetchDiscoverPage, fetchDiscoverRankings, saveDiscoverCache]);

  // Spotify-Style Smart Autoplay Recommendation Engine Request
  const requestSmartAutoplay = useCallback(async (seedTracks: Track[], excludeIds: string[]) => {
    if (!autoplayEnabledRef.current || seedTracks.length === 0) return;
    setAutoplayLoading(true);
    try {
      const res = await fetch('/api/recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playlistTracks: seedTracks.slice(0, 45),
          listeningHistory: listeningEventsRef.current.slice(0, 60),
          likedTracks: tracksRef.current.filter((t) => t.liked).slice(0, 30),
          excludeTrackIds: excludeIds,
          limit: 16,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        tracks?: Track[];
        reasons?: Record<string, string>;
      };
      if (data.ok && Array.isArray(data.tracks)) {
        const excludeSet = new Set(excludeIds);
        const filtered = data.tracks.filter((t) => !excludeSet.has(t.id));
        setAutoplayQueue(filtered);
        setAutoplayReasons(data.reasons || {});
      }
    } catch {
      /* ignore */
    } finally {
      setAutoplayLoading(false);
    }
  }, []);

  // Dedicated Individual Artist Page Loader (instant cache hit or parallel live scrape)
  const openArtistPage = useCallback(
    async (artistOrName: ArtistProfile | string, forceRefresh = false) => {
      const rawName = (typeof artistOrName === 'string' ? artistOrName : artistOrName.name).trim();
      const parsedNames = splitArtistNames(rawName);
      const isMulti = parsedNames.length > 1;
      const name = (isMulti ? parsedNames[0] : rawName).trim();
      const id = isMulti ? undefined : typeof artistOrName === 'string' ? undefined : artistOrName.id;
      if (!name) return;

      setSearchQuery('');
      setMobileSearchOpen(false);
      setPrevNavBeforeArtist((cur) => (activeNav !== 'artist' ? activeNav : cur));
      setSelectedArtist((prev) => ({
        name,
        id,
        coArtists: isMulti
          ? parsedNames
          : prev?.coArtists?.some((c) => c.toLowerCase() === name.toLowerCase())
            ? prev.coArtists
            : undefined,
      }));
      setActiveNav('artist');

      const cacheKey = name.toLowerCase();
      const cached = artistCacheRef.current.get(cacheKey);
      if (cached && !forceRefresh) {
        setArtistPageData(cached);
        setArtistPageLoading(false);
        return;
      }

      setArtistPageData(null);
      setArtistPageLoading(true);
      try {
        const qs = new URLSearchParams({ name });
        if (id) qs.set('id', id);
        const res = await fetch(`/api/artist?${qs.toString()}`);
        if (res.ok) {
          const data = (await res.json()) as { ok?: boolean } & ArtistPageData;
          if (data.ok && data.artist) {
            artistCacheRef.current.set(cacheKey, data);
            setArtistPageData(data);
          }
        }
      } catch {
        showToast(`Could not load artist page for ${name}.`);
      } finally {
        setArtistPageLoading(false);
      }
    },
    [activeNav, showToast],
  );

  // PWA Service Worker + Install prompt (skip inside Capacitor Android & Electron desktop shells)
  useEffect(() => {
    const runtimeKind = getAppRuntimeKind(readBrowserPlatformSignals());
    if (runtimeKind !== 'desktop_app' && runtimeKind !== 'mobile_app' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then((reg) => reg.update().catch(() => {}))
        .catch(() => {});
    }
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setPwaPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  const handleCloudSignIn = useCallback(async () => {
    try {
      await signInWithGoogleVault();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      showToast(msg);
      throw err;
    }
  }, [showToast]);

  const handleCloudTokenSignIn = useCallback(
    async (rawToken: string) => {
      try {
        await signInWithGoogleCredentialToken(rawToken);
        showToast('Signed in to Cloud Sync.');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Invalid sign-in token.';
        showToast(msg);
        throw err;
      }
    },
    [showToast],
  );

  const handleEmailSignIn = useCallback(
    async (email: string, password: string) => {
      await signInWithEmailVault(email, password);
      showToast('Signed in to KOVA.');
    },
    [showToast],
  );

  const handleEmailRegister = useCallback(
    async (email: string, password: string, displayName?: string) => {
      await registerWithEmailVault(email, password, displayName);
      showToast('KOVA account created and signed in.');
    },
    [showToast],
  );

  const handlePasswordReset = useCallback(
    async (email: string) => {
      await sendPasswordResetVault(email);
      showToast('Password reset link sent.');
    },
    [showToast],
  );

  const handleGoogleBrowserFallback = useCallback(async () => {
    await signInWithGoogleBrowserHandoff();
  }, []);

  const handleMenuQuickSignIn = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!menuEmail.trim() || !menuPassword) {
        setMenuAuthError('Enter your email and password.');
        return;
      }
      setMenuAuthBusy(true);
      setMenuAuthError(null);
      try {
        await handleEmailSignIn(menuEmail, menuPassword);
        setMenuPassword('');
        setSignInMenuOpen(false);
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        const msg =
          code === 'auth/operation-not-allowed'
            ? 'Enable Email/Password in Firebase Auth Console, or open the Sign-In Page.'
            : err instanceof Error
              ? err.message.replace(/^Firebase:\s*/i, '').replace(/\s*\(auth\/[^)]+\)\.?/i, '').trim()
              : 'Sign in failed.';
        setMenuAuthError(msg || 'Sign in failed.');
      } finally {
        setMenuAuthBusy(false);
      }
    },
    [handleEmailSignIn, menuEmail, menuPassword],
  );

  // Firebase Auth & Real-Time Firestore Sync (Tracks, Playlists, AND Listening Insights!)
  useEffect(() => {
    installGlobalBetaErrorHooks();
    let disposed = false;
    let checkInFlight = false;
    let queuedRecheck: { trigger: 'boot' | 'auth_change' | 'online'; minIntervalMs: number } | null = null;
    let lastCheckAtMs = 0;
    let recheckTimer: number | null = null;
    let lastAuthUid: string | null | undefined = undefined;

    const runFirestoreConnectivityCheck = (
      trigger: 'boot' | 'auth_change' | 'online',
      minIntervalMs = 2500,
    ) => {
      if (disposed) return;
      if (checkInFlight) {
        if (trigger !== 'boot') {
          queuedRecheck = { trigger, minIntervalMs };
        }
        return;
      }
      const now = Date.now();
      if (trigger !== 'boot' && now - lastCheckAtMs < minIntervalMs) {
        if (recheckTimer === null) {
          const waitMs = Math.max(250, minIntervalMs - (now - lastCheckAtMs));
          recheckTimer = window.setTimeout(() => {
            recheckTimer = null;
            runFirestoreConnectivityCheck(trigger, minIntervalMs);
          }, waitMs);
        }
        return;
      }
      checkInFlight = true;
      lastCheckAtMs = now;
      void verifyFirestoreConnectionDetailed()
        .then((res) => {
          if (disposed) return;
          setFirestoreReachable(res.ok);
          logBetaEvent(
            'AUTH_SYNC',
            'firestore_connectivity_check',
            {
              trigger,
              ok: res.ok,
              code: res.code ?? null,
              message: res.message ?? null,
              transport: res.transport ?? null,
              databaseId: res.databaseId ?? null,
              isAndroidWebView: res.isAndroidWebView ?? null,
              permissionDeniedReachable: res.permissionDeniedReachable ?? null,
            },
            res.ok ? 'info' : 'warn',
          );
        })
        .catch((err) => {
          if (disposed) return;
          setFirestoreReachable(false);
          logBetaEvent(
            'AUTH_SYNC',
            'firestore_connectivity_check',
            {
              trigger,
              ok: false,
              code: (err as { code?: string })?.code ?? null,
              message: err instanceof Error ? err.message : String(err),
            },
            'warn',
          );
        })
        .finally(() => {
          checkInFlight = false;
          if (disposed || !queuedRecheck) return;
          const pending = queuedRecheck;
          queuedRecheck = null;
          runFirestoreConnectivityCheck(pending.trigger, pending.minIntervalMs);
        });
    };

    runFirestoreConnectivityCheck('boot', 0);
    const onBrowserOffline = () => {
      void pauseFirestoreNetwork();
    };
    const onBrowserOnline = () => {
      void resumeFirestoreNetwork();
      runFirestoreConnectivityCheck('online', 4000);
    };
    window.addEventListener('offline', onBrowserOffline);
    window.addEventListener('online', onBrowserOnline);
    void processAuthRedirectResult();
    let unsubTracks: (() => void) | null = null;
    let unsubPlaylists: (() => void) | null = null;
    let unsubEvents: (() => void) | null = null;
    let unsubProfile: (() => void) | null = null;
    let unsubRole: (() => void) | null = null;

    const onNativeAuthDeepLink = (ev: Event) => {
      const rawUrl = (ev as CustomEvent<string>).detail;
      if (typeof rawUrl === 'string' && rawUrl) {
        void signInWithGoogleCredentialToken(rawUrl).catch(() => {});
      }
    };
    window.addEventListener('kova-native-auth', onNativeAuthDeepLink as EventListener);

    const onPageHide = () => {
      persistLastPlayback({ syncCloudNow: true });
      if (cloudUserRef.current && canAccessChosenSpace(userRoleRef.current)) {
        void markChosenMemberOffline(cloudUserRef.current.uid);
      }
    };
    const onVisibilitySync = () => {
      if (document.visibilityState === 'hidden') {
        persistLastPlayback({ syncCloudNow: true });
      }
    };
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibilitySync);

    const unsubAuth = subscribeAuth((user) => {
      const nextUid = user?.uid ?? null;
      const prevUid = lastAuthUid;
      lastAuthUid = nextUid;
      if (prevUid !== undefined && prevUid !== nextUid) {
        runFirestoreConnectivityCheck('auth_change', 2500);
      }
      setCloudUser(user);
      if (unsubRole) {
        unsubRole();
        unsubRole = null;
      }
      if (!user) {
        setUserRole('user');
        userRoleRef.current = 'user';
      } else {
        unsubRole = subscribeMyEffectiveRole(user, (info) => {
          setUserRole(info.role);
          userRoleRef.current = info.role;
        });
      }
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }
      if (unsubTracks) {
        unsubTracks();
        unsubTracks = null;
      }
      if (unsubPlaylists) {
        unsubPlaylists();
        unsubPlaylists = null;
      }
      if (unsubEvents) {
        unsubEvents();
        unsubEvents = null;
      }
      if (user) {
        void syncUserProfileToCloud(user, themeRef.current, qualityModeRef.current);

        // Real-time cross-device playback state resume & historyClearedAt sync
        unsubProfile = subscribeUserProfile(user.uid, (profile) => {
          if (!profile) return;
          if (profile.historyClearedAt) {
            const remoteClearedMs = Date.parse(profile.historyClearedAt) || 0;
            if (remoteClearedMs > historyClearedAtRef.current) {
              historyClearedAtRef.current = remoteClearedMs;
              try {
                window.localStorage.setItem(STORAGE_HISTORY_CLEARED_KEY, profile.historyClearedAt);
              } catch {
                /* ignore */
              }
              setListeningEvents((prev) => {
                const kept = prev.filter((ev) => (Date.parse(ev.playedAt || '') || 0) > remoteClearedMs);
                if (kept.length !== prev.length) {
                  try {
                    window.localStorage.setItem(STORAGE_EVENTS_KEY, JSON.stringify(kept));
                  } catch {
                    /* ignore */
                  }
                  return kept;
                }
                return prev;
              });
            }
          }

          const remotePs = profile.playbackState;
          if (!remotePs?.track?.id || !remotePs.savedAt) return;
          const remoteSavedMs = Date.parse(remotePs.savedAt) || 0;
          const isSameDevice = Boolean(remotePs.deviceId && remotePs.deviceId === deviceIdRef.current);
          // Apply remote resume state only when newer, from another device, and local device isn't actively playing
          const willApplyRemote =
            !isSameDevice && remoteSavedMs > localPlaybackSavedAtRef.current && !isPlayingRef.current;
          logBetaEvent(
            'AUTH_SYNC',
            'remote_playback_resume_eval',
            {
              remoteTrackId: remotePs.track.id,
              isSameDevice,
              remoteSavedMs,
              localSavedMs: localPlaybackSavedAtRef.current,
              localIsPlaying: isPlayingRef.current,
              applied: willApplyRemote,
            },
            'info',
          );
          if (willApplyRemote) {
            localPlaybackSavedAtRef.current = remoteSavedMs;
            const restoredQueue =
              Array.isArray(remotePs.queue) && remotePs.queue.length > 0
                ? remotePs.queue.map((qt) => ({ ...qt, offlineCached: false }))
                : activeQueueRef.current.length > 0
                  ? activeQueueRef.current
                  : [remotePs.track];
            const restoredUserQueue = Array.isArray(remotePs.userQueue)
              ? remotePs.userQueue.map((qt) => ({ ...qt, offlineCached: false }))
              : undefined;
            const restored: PersistedPlaybackState = {
              track: { ...remotePs.track, offlineCached: false },
              currentTime: remotePs.currentTime,
              durationSec: remotePs.durationSec || remotePs.track.durationSec || 0,
              queue: restoredQueue,
              queueSource: (remotePs.queueSource as QueueSourceInfo) || queueSourceRef.current,
              shuffle: remotePs.shuffle,
              repeat: remotePs.repeat,
              volume: remotePs.volume,
              savedAt: remotePs.savedAt,
            };
            restoredPlaybackRef.current = restored;
            try {
              window.localStorage.setItem(STORAGE_LAST_PLAYBACK_KEY, JSON.stringify(restored));
            } catch {
              /* ignore */
            }
            setTracks((prev) => {
              const map = new Map(prev.map((t) => [t.id, t]));
              if (!map.has(remotePs.track.id)) {
                map.set(remotePs.track.id, { ...remotePs.track, offlineCached: false });
              }
              for (const qt of restoredQueue) {
                if (qt?.id && !map.has(qt.id)) map.set(qt.id, qt);
              }
              if (restoredUserQueue) {
                for (const uqt of restoredUserQueue) {
                  if (uqt?.id && !map.has(uqt.id)) map.set(uqt.id, uqt);
                }
              }
              return Array.from(map.values());
            });
            setActiveQueue(restoredQueue);
            activeQueueRef.current = restoredQueue;
            if (restoredUserQueue) {
              setUserQueue(restoredUserQueue);
              userQueueRef.current = restoredUserQueue;
            }
            setCurrentTrackId(remotePs.track.id);
            currentTrackIdRef.current = remotePs.track.id;
            setCurrentTime(remotePs.currentTime);
            currentTimeRef.current = remotePs.currentTime;
            setTrackDurationSec(remotePs.durationSec || remotePs.track.durationSec || 0);
            if (remotePs.queueSource?.label) {
              setQueueSource(remotePs.queueSource as QueueSourceInfo);
              queueSourceRef.current = remotePs.queueSource as QueueSourceInfo;
            }
            setShuffle(remotePs.shuffle);
            shuffleRef.current = remotePs.shuffle;
            const hasValidRemoteRepeat =
              remotePs.repeat === 'off' ||
              remotePs.repeat === 'all' ||
              remotePs.repeat === 'one';
            const rawRemoteRepeatCount = (remotePs as { repeatCount?: unknown }).repeatCount;
            const nextRemoteRepeatCount =
              rawRemoteRepeatCount !== undefined
                ? nativeToRepeatCount(rawRemoteRepeatCount as number | string | null | undefined)
                : repeatCountRef.current;
            if (
              hasValidRemoteRepeat &&
              Date.now() - lastLocalRepeatChangeAtRef.current > 10_000
            ) {
              updateRepeatPreference(remotePs.repeat, nextRemoteRepeatCount);
            }
            void reconcileOfflineFlagsFromVault();
          }
        });

        unsubTracks = subscribeUserTracks(user.uid, (cloudTracks) => {
          const cloudIds = new Set(cloudTracks.map((t) => t.id));
          // Gently push unsynced local-only liked tracks up to cloud so likes persist across devices
          for (const localTrack of tracksRef.current) {
            if (localTrack.liked && localTrack.source !== 'local' && !cloudIds.has(localTrack.id)) {
              void saveTrackToCloud(user.uid, localTrack);
            }
          }
          if (cloudTracks.length === 0) return;
          setTracks((prev) => {
            const map = new Map(prev.map((t) => [t.id, t]));
            for (const ct of cloudTracks) {
              const existing = map.get(ct.id);
              // Keep local device offlineCached status — never let cloud overwrite it!
              map.set(ct.id, { ...existing, ...ct, offlineCached: Boolean(existing?.offlineCached) });
            }
            return Array.from(map.values());
          });
          void reconcileOfflineFlagsFromVault();
        });
        unsubPlaylists = subscribeUserPlaylists(user.uid, (cloudPlaylists) => {
          const cloudIds = new Set(cloudPlaylists.map((p) => p.id));
          for (const localPl of playlistsRef.current) {
            if (!localPl.isDefaultSet && !cloudIds.has(localPl.id)) {
              void savePlaylistToCloud(user.uid, localPl);
            }
          }
          if (cloudPlaylists.length === 0) return;
          setPlaylists((prev) => {
            const map = new Map(prev.map((p) => [p.id, p]));
            for (const cp of cloudPlaylists) {
              const existing = map.get(cp.id);
              if (existing?.isDefaultSet) {
                const mergedTrackIds =
                  existing.trackIds.length >= cp.trackIds.length
                    ? Array.from(new Set([...existing.trackIds, ...cp.trackIds]))
                    : Array.from(new Set([...cp.trackIds, ...existing.trackIds]));
                map.set(cp.id, {
                  ...cp,
                  isDefaultSet: true,
                  cacheEnabled: existing.cacheEnabled,
                  trackIds: mergedTrackIds,
                  lastSyncedAt: existing.lastSyncedAt || cp.lastSyncedAt,
                });
              } else {
                map.set(cp.id, cp);
              }
            }
            return Array.from(map.values());
          });
        });
        unsubEvents = subscribeUserListeningEvents(user.uid, (cloudEvents) => {
          const clearedAt = historyClearedAtRef.current;
          const map = new Map<string, ListeningEvent>();
          for (const ce of cloudEvents) {
            if (clearedAt > 0 && (Date.parse(ce.playedAt || '') || 0) <= clearedAt) continue;
            map.set(ce.id, ce);
          }
          const toUpload: ListeningEvent[] = [];
          for (const le of listeningEventsRef.current) {
            if (clearedAt > 0 && (Date.parse(le.playedAt || '') || 0) <= clearedAt) continue;
            if (!map.has(le.id)) {
              map.set(le.id, le);
              toUpload.push(le);
            }
          }
          const merged = Array.from(map.values())
            .sort((a, b) => (Date.parse(b.playedAt) || 0) - (Date.parse(a.playedAt) || 0))
            .slice(0, 250);
          try {
            window.localStorage.setItem(STORAGE_EVENTS_KEY, JSON.stringify(merged));
          } catch {
            /* ignore */
          }
          setListeningEvents(merged);
          // Push missing local events outside the React state updater to avoid duplicate writes in StrictMode
          for (const ev of toUpload) {
            void saveListeningEventToCloud(user.uid, ev);
          }
        });
      }
    });

    return () => {
      disposed = true;
      queuedRecheck = null;
      if (recheckTimer !== null) {
        window.clearTimeout(recheckTimer);
        recheckTimer = null;
      }
      window.removeEventListener('offline', onBrowserOffline);
      window.removeEventListener('online', onBrowserOnline);
      window.removeEventListener('kova-native-auth', onNativeAuthDeepLink as EventListener);
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibilitySync);
      unsubAuth();
      if (unsubProfile) unsubProfile();
      if (unsubRole) unsubRole();
      if (unsubTracks) unsubTracks();
      if (unsubPlaylists) unsubPlaylists();
      if (unsubEvents) unsubEvents();
    };
  }, [persistLastPlayback, reconcileOfflineFlagsFromVault]);

  // Keep activeNavRef synced & broadcast section changes to Online Directory & Chosen Ones
  useEffect(() => {
    activeNavRef.current = activeNav;
    const sessionId = analyticsSessionIdRef.current || getOrCreateClientSessionId();
    analyticsSessionIdRef.current = sessionId;
    const isSignedIn = Boolean(cloudUserRef.current?.uid);
    const displayName =
      cloudUserRef.current?.displayName ||
      cloudUserRef.current?.email?.split('@')[0] ||
      'Guest Listener';
    const roleBadge: 'Creator' | 'Chosen One' | 'Member' | 'Guest' = !isSignedIn
      ? 'Guest'
      : userRoleRef.current === 'admin'
        ? 'Creator'
        : canAccessChosenSpace(userRoleRef.current)
          ? 'Chosen One'
          : 'Member';
    const sectionLabel = activeNav.charAt(0).toUpperCase() + activeNav.slice(1);
    const curTrack = tracksRef.current.find((t) => t.id === currentTrackIdRef.current) || null;
    void reportOnlineDirectoryHeartbeat({
      sessionId,
      displayName,
      roleBadge,
      status: isPlayingRef.current && curTrack ? 'listening' : 'browsing',
      currentSection: sectionLabel,
      track: isPlayingRef.current ? curTrack : null,
    });
    if (cloudUserRef.current && canAccessChosenSpace(userRoleRef.current)) {
      void upsertChosenMemberProfile({
        uid: cloudUserRef.current.uid,
        displayName,
        avatarUrl: cloudUserRef.current.photoURL || undefined,
        badge: userRoleRef.current === 'admin' ? 'Creator' : 'Chosen One',
        currentSection: sectionLabel,
        currentlyPlayingTitle: isPlayingRef.current && curTrack ? curTrack.title : '',
        currentlyPlayingArtist: isPlayingRef.current && curTrack ? curTrack.artist : '',
        currentlyPlayingCover: isPlayingRef.current && curTrack ? curTrack.coverUrl : '',
        currentlyPlayingGenre: isPlayingRef.current && curTrack ? curTrack.genre : '',
        isOnline: true,
      });
    }
  }, [activeNav, cloudUser, userRole]);

  // Platform visit log + lightweight presence & online directory heartbeat
  useEffect(() => {
    const sessionId = getOrCreateClientSessionId();
    analyticsSessionIdRef.current = sessionId;
    const initialSignedIn = Boolean(cloudUserRef.current?.uid);
    const displayName =
      cloudUserRef.current?.displayName ||
      cloudUserRef.current?.email?.split('@')[0] ||
      'Guest Listener';
    const initialRoleBadge: 'Creator' | 'Chosen One' | 'Member' | 'Guest' = !initialSignedIn
      ? 'Guest'
      : userRoleRef.current === 'admin'
        ? 'Creator'
        : canAccessChosenSpace(userRoleRef.current)
          ? 'Chosen One'
          : 'Member';
    const initialSection = activeNavRef.current.charAt(0).toUpperCase() + activeNavRef.current.slice(1);
    void recordPlatformActivity({ type: 'visit', sessionId, displayName });
    void reportPresenceHeartbeat({ sessionId, displayName, status: 'browsing' });
    void reportOnlineDirectoryHeartbeat({
      sessionId,
      displayName,
      roleBadge: initialRoleBadge,
      status: 'browsing',
      currentSection: initialSection,
      track: null,
    });

    let presenceTick = 0;
    const interval = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      presenceTick += 1;
      if (batteryDataSaverRef.current && presenceTick % 2 !== 0) return;
      const curTrack = tracksRef.current.find((t) => t.id === currentTrackIdRef.current) || null;
      const isSignedIn = Boolean(cloudUserRef.current?.uid);
      const name =
        cloudUserRef.current?.displayName ||
        cloudUserRef.current?.email?.split('@')[0] ||
        'Guest Listener';
      const roleBadge: 'Creator' | 'Chosen One' | 'Member' | 'Guest' = !isSignedIn
        ? 'Guest'
        : userRoleRef.current === 'admin'
          ? 'Creator'
          : canAccessChosenSpace(userRoleRef.current)
            ? 'Chosen One'
            : 'Member';
      const sectionLabel = activeNavRef.current.charAt(0).toUpperCase() + activeNavRef.current.slice(1);
      void reportPresenceHeartbeat({
        sessionId,
        displayName: name,
        status: isPlayingRef.current && curTrack ? 'listening' : 'browsing',
        track: isPlayingRef.current ? curTrack : null,
      });
      void reportOnlineDirectoryHeartbeat({
        sessionId,
        displayName: name,
        roleBadge,
        status: isPlayingRef.current && curTrack ? 'listening' : 'browsing',
        currentSection: sectionLabel,
        track: isPlayingRef.current ? curTrack : null,
      });
    }, 120_000);

    return () => window.clearInterval(interval);
  }, []);

  // Real Synchronized Lyrics Loader (LRCLIB + Lyrics.ovh — bounded timeout + auto-retry + zero stuck Syncing)
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    if (!currentTrackKey) {
      queueMicrotask(() => {
        if (!cancelled) setLyricsLoading(false);
      });
      return () => {
        cancelled = true;
      };
    }

    if (currentTrackLrc) {
      queueMicrotask(() => {
        if (cancelled) return;
        setLyricRawLrc(currentTrackLrc);
        setLyricLines(parseLrc(currentTrackLrc));
        setLyricSourceLabel('Custom LRC');
        setLyricsLoading(false);
      });
      return () => {
        cancelled = true;
      };
    }

    queueMicrotask(() => {
      if (cancelled) return;
      setLyricRawLrc('');
      setLyricLines([]);
      setLyricSourceLabel('');
      setLyricsLoading(true);
    });

    const runFetch = async (attempt: number) => {
      const params = new URLSearchParams({
        title: currentTrackTitle,
        artist: currentTrackArtist,
        album: currentTrackAlbum,
        duration: String(Math.round(trackDurationSecRef.current || currentTrackDuration || 0)),
      });
      if (lyricsRetryTick > 0 || attempt > 0) {
        params.set('refresh', '1');
      }

      const timeoutId = window.setTimeout(() => controller.abort(), 7500);
      try {
        const res = await fetch(`/api/lyrics?${params.toString()}`, {
          signal: controller.signal,
          cache: 'no-store',
        });
        window.clearTimeout(timeoutId);
        if (cancelled) return;
        const data = res.ok
          ? ((await res.json()) as {
              found?: boolean;
              synced?: boolean;
              lrcText?: string;
              lines?: LyricLine[];
              source?: string;
            })
          : null;
        if (cancelled) return;

        if (data?.found && Array.isArray(data.lines) && data.lines.length > 0) {
          setLyricRawLrc(data.lrcText || '');
          setLyricLines(data.lines);
          setLyricSourceLabel(
            data.source === 'lrclib'
              ? 'LRCLIB Synced'
              : data.source === 'lrclib_plain'
                ? 'LRCLIB Lyrics'
                : 'Lyrics.ovh',
          );
          setLyricsLoading(false);
          return;
        }

        // Single automatic retry on initial empty/upstream miss so lyrics don't fail silently
        if (attempt === 0 && !cancelled) {
          await new Promise((resolve) => window.setTimeout(resolve, 900));
          if (!cancelled && !controller.signal.aborted) {
            await runFetch(1);
            return;
          }
        }

        if (!cancelled) {
          setLyricRawLrc('');
          setLyricLines([]);
          setLyricSourceLabel('Unavailable');
          setLyricsLoading(false);
        }
      } catch {
        window.clearTimeout(timeoutId);
        if (cancelled) return;
        if (attempt === 0) {
          await new Promise((resolve) => window.setTimeout(resolve, 900));
          if (!cancelled) {
            await runFetch(1);
            return;
          }
        }
        if (!cancelled) {
          setLyricRawLrc('');
          setLyricLines([]);
          setLyricSourceLabel('Unavailable');
          setLyricsLoading(false);
        }
      }
    };

    void runFetch(0);

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [currentTrackKey, currentTrackTitle, currentTrackArtist, currentTrackAlbum, currentTrackLrc, lyricsRetryTick]);

  const clearNativeHandoffAndStopHeadless = useCallback((onlyIfHandedOff = false) => {
    const handedOff = Boolean(
      daemonRef.current?.isHandedOffToNative() || engineRef.current?.isNativeStreamHandedOff(),
    );
    if (onlyIfHandedOff && !handedOff) return;
    daemonRef.current?.clearNativeHandoff();
    stopAndroidHeadlessPlayback();
  }, []);

  const playTrack = useCallback(
    async (track: Track, queueOverride?: Track[], sourceOverride?: QueueSourceInfo) => {
      // Unlock AudioContext, HTMLAudioElement, and sync native background service inside click gesture!
      engineRef.current?.prepareForUserGesture();
      daemonRef.current?.prepareForUserGesture(track);

      // If tapping the currently loaded active track, cleanly toggle pause/resume (never spawn duplicate instance)
      if (
        track.id === currentTrackIdRef.current &&
        engineRef.current?.getCurrentTrackId() === track.id
      ) {
        if (engineRef.current.isTrackResolving()) {
          return;
        }
        clearNativeHandoffAndStopHeadless(true);
        if (isPlayingRef.current) {
          engineRef.current.pause();
          setIsPlaying(false);
        } else {
          setIsPlaying(true);
          await engineRef.current.play();
        }
        return;
      }

      consecutiveErrorCountRef.current = 0;

      const isPlaylistPlayback = sourceOverride?.type === 'playlist';
      if (isPlaylistPlayback) {
        const playlistPool = mergeUniqueTracks(queueOverride && queueOverride.length > 0 ? queueOverride : [track], []);
        basePlaylistQueueRef.current = playlistPool;
        const nextQueue = buildPlaylistQueue({
          currentTrack: track,
          playlistTracks: playlistPool,
          shuffle: shuffleRef.current,
        });
        setActiveQueue(nextQueue);
        activeQueueRef.current = nextQueue;
        const resolvedSource: QueueSourceInfo = {
          ...sourceOverride,
          label: shuffleRef.current
            ? `${sourceOverride.label} · Shuffled`
            : sourceOverride.label,
        };
        setQueueSource(resolvedSource);
        queueSourceRef.current = resolvedSource;
        void requestSmartAutoplay(playlistPool, playlistPool.map((t) => t.id));
      } else if (sourceOverride?.type === 'endless_mix' || sourceOverride?.type === 'remix') {
        const isRemix = sourceOverride.type === 'remix';
        const mixPool = mergeUniqueTracks(queueOverride && queueOverride.length > 0 ? queueOverride : [track], []);
        basePlaylistQueueRef.current = mixPool;
        const nextQueue = buildPlaylistQueue({
          currentTrack: track,
          playlistTracks: mixPool,
          shuffle: shuffleRef.current,
        });
        setActiveQueue(nextQueue);
        activeQueueRef.current = nextQueue;
        const baseLabel = sourceOverride.label || (isRemix ? 'Infinite Remixes' : 'Endless Mix · Top Trending');
        const resolvedSource: QueueSourceInfo = {
          type: sourceOverride.type,
          label: shuffleRef.current ? `${baseLabel} · Shuffled` : baseLabel,
        };
        setQueueSource(resolvedSource);
        queueSourceRef.current = resolvedSource;
        // Pre-load another live batch immediately if pool has <= 12 songs so continuous playback never stalls
        if (mixPool.length <= 12) {
          void loadMoreInfiniteMixBatchRef.current(isRemix ? 'remix' : 'mix');
        }
      } else if (sourceOverride?.type === 'album' && queueOverride && queueOverride.length > 0) {
        const albumPool = mergeUniqueTracks(queueOverride, []);
        basePlaylistQueueRef.current = albumPool;
        const nextQueue = shuffleRef.current
          ? buildPlaylistQueue({ currentTrack: track, playlistTracks: albumPool, shuffle: true })
          : albumPool;
        setActiveQueue(nextQueue);
        activeQueueRef.current = nextQueue;
        setQueueSource(sourceOverride);
        queueSourceRef.current = sourceOverride;
        void requestSmartAutoplay(albumPool, albumPool.map((t) => t.id));
      } else {
        // Playing OUTSIDE a playlist -> build an instant deduplicated user-taste-matched queue!
        basePlaylistQueueRef.current = [];
        const combinedPool = mergeUniqueTracks(
          [
            ...(queueOverride || []),
            ...tracksRef.current,
            ...homeHubRef.current.latestReleases,
            ...homeHubRef.current.trending,
          ],
          [],
        );
        const { queue: tasteQueue, reasons } = buildTasteQueue({
          seedTrack: track,
          candidatePool: combinedPool,
          listeningHistory: listeningEventsRef.current,
          likedTracks: tracksRef.current.filter((t) => t.liked),
          playlistTracks: [],
          shuffle: shuffleRef.current,
          limit: 20,
        });
        const finalQueue =
          queueOverride && queueOverride.length > 1
            ? mergeUniqueTracks([track], queueOverride, tasteQueue)
            : tasteQueue.length > 1
              ? mergeUniqueTracks(tasteQueue, [])
              : mergeUniqueTracks([track], queueOverride || []);
        setActiveQueue(finalQueue);
        activeQueueRef.current = finalQueue;
        setAutoplayReasons((prev) => ({ ...prev, ...reasons }));
        const tasteSource: QueueSourceInfo = {
          type: 'autoplay',
          label: shuffleRef.current ? 'Taste Queue · Shuffled' : 'Matched to Your Taste',
        };
        setQueueSource(tasteSource);
        queueSourceRef.current = tasteSource;
        void requestSmartAutoplay([track], [track.id]);
      }

      setTracks((prev) => (prev.some((t) => t.id === track.id) ? prev : [track, ...prev]));
      setCurrentTrackId(track.id);
      currentTrackIdRef.current = track.id;
      setCurrentTime(0);
      currentTimeRef.current = 0;
      setTrackDurationSec(track.durationSec);
      setActiveSourceLabel(null);
      setIsPlaying(true);
      logBetaEvent(
        'AUDIO',
        'play_track_requested',
        {
          trackId: track.id,
          title: track.title,
          artist: track.artist,
          sourceType: sourceOverride?.type || 'taste',
          offlineCached: Boolean(track.offlineCached),
          queueLength: activeQueueRef.current.length,
        },
        'action',
      );
      recordListeningEvent(track);
      persistLastPlayback({ track, currentTime: 0, durationSec: track.durationSec, syncCloudNow: true, isPlayingOverride: true });
      if (engineRef.current) {
        clearNativeHandoffAndStopHeadless();
        if (!track.offlineCached && !hasAndroidNativeCachedAudio(track.id)) {
          const liveDirect =
            directUrlByTrackIdRef.current.get(track.id) || track.directFullAudioUrl || track.streamUrl;
          prefetchAndroidNativeStream({
            trackId: track.id,
            title: track.title,
            artist: track.artist,
            directUrl: liveDirect && !isKnownPreviewClipUrl(liveDirect) ? liveDirect : undefined,
            durationSec: track.durationSec,
            youtubeVideoId: track.youtubeVideoId,
          });
        }
        await engineRef.current.loadTrack(track, true);
        // Prefetch the next song in queue for instant zero-delay skip and widget handoff
        const qList = activeQueueRef.current;
        const idx = qList.findIndex((t) => t.id === track.id);
        const upcoming = idx >= 0 && qList[idx + 1] ? qList[idx + 1] : null;
        if (upcoming) {
          void engineRef.current.prefetchTrack(upcoming);
          if (!upcoming.offlineCached && !hasAndroidNativeCachedAudio(upcoming.id)) {
            const upDirect =
              directUrlByTrackIdRef.current.get(upcoming.id) || upcoming.directFullAudioUrl || upcoming.streamUrl;
            prefetchAndroidNativeStream({
              trackId: upcoming.id,
              title: upcoming.title,
              artist: upcoming.artist,
              directUrl: upDirect && !isKnownPreviewClipUrl(upDirect) ? upDirect : undefined,
              durationSec: upcoming.durationSec,
              youtubeVideoId: upcoming.youtubeVideoId,
            });
          }
        }
      }
    },
    [clearNativeHandoffAndStopHeadless, recordListeningEvent, requestSmartAutoplay, persistLastPlayback],
  );

  // Toggling Random/Shuffle immediately updates the visible active queue without interrupting playback
  const handleToggleShuffle = useCallback(() => {
    setShuffle((prev) => {
      const next = !prev;
      shuffleRef.current = next;
      const curTrack = tracksRef.current.find((t) => t.id === currentTrackIdRef.current) || activeQueueRef.current[0];
      if (!curTrack) return next;

      if (
        queueSourceRef.current.type === 'playlist' ||
        queueSourceRef.current.type === 'album' ||
        queueSourceRef.current.type === 'endless_mix' ||
        queueSourceRef.current.type === 'remix'
      ) {
        const pool =
          basePlaylistQueueRef.current.length > 0 ? basePlaylistQueueRef.current : activeQueueRef.current;
        if (pool.length > 1) {
          const updatedQ = buildPlaylistQueue({
            currentTrack: curTrack,
            playlistTracks: pool,
            shuffle: next,
          });
          setActiveQueue(updatedQ);
          activeQueueRef.current = updatedQ;
          const baseLabel =
            queueSourceRef.current.type === 'endless_mix'
              ? 'Endless Mix · Top Trending'
              : queueSourceRef.current.label.replace(/\s*·\s*Shuffled$/i, '');
          const nextSource: QueueSourceInfo = {
            ...queueSourceRef.current,
            label: next ? `${baseLabel} · Shuffled` : baseLabel,
          };
          setQueueSource(nextSource);
          queueSourceRef.current = nextSource;
        }
      } else {
        const { queue: updatedTasteQ, reasons } = buildTasteQueue({
          seedTrack: curTrack,
          candidatePool: [
            ...activeQueueRef.current,
            ...tracksRef.current,
            ...homeHubRef.current.latestReleases,
            ...homeHubRef.current.trending,
          ],
          listeningHistory: listeningEventsRef.current,
          likedTracks: tracksRef.current.filter((t) => t.liked),
          playlistTracks: [],
          shuffle: next,
          limit: 20,
        });
        if (updatedTasteQ.length > 1) {
          setActiveQueue(updatedTasteQ);
          activeQueueRef.current = updatedTasteQ;
          setAutoplayReasons((rPrev) => ({ ...rPrev, ...reasons }));
        }
        const nextSource: QueueSourceInfo = {
          type: 'autoplay',
          label: next ? 'Taste Queue · Shuffled' : 'Matched to Your Taste',
        };
        setQueueSource(nextSource);
        queueSourceRef.current = nextSource;
      }
      return next;
    });
  }, []);

  // Live Album Tracklist Resolver & Instant Playback
  const handlePlayLiveAlbum = useCallback(
    async (album: LiveAlbumCard) => {
      showToast(`Loading "${album.title}"...`);
      try {
        const qs = new URLSearchParams({
          id: album.id,
          title: album.title,
          artist: album.artist,
          coverUrl: album.coverUrl,
        });
        const res = await fetch(`/api/album?${qs.toString()}`);
        const data = (await res.json()) as { ok?: boolean; tracks?: Track[] };
        if (data.ok && Array.isArray(data.tracks) && data.tracks.length > 0) {
          void playTrack(data.tracks[0], data.tracks, {
            type: 'album',
            label: `${album.title} · ${album.artist}`,
          });
          return;
        }
      } catch {
        /* fallback */
      }
      setSearchQuery(`${album.artist} ${album.title}`);
    },
    [playTrack, showToast],
  );

  const stepTrack = useCallback(
    (dir: 1 | -1) => {
      engineRef.current?.prepareForUserGesture();
      daemonRef.current?.prepareForUserGesture();
      const list = activeQueueRef.current.length > 0 ? activeQueueRef.current : tracksRef.current;
      if (list.length === 0 && userQueueRef.current.length === 0) return;

      // Spotify-style Priority Queue: play user-queued songs strictly NEXT before returning to the context list
      if (dir === 1 && userQueueRef.current.length > 0) {
        const [nextPriority, ...restPriority] = userQueueRef.current;
        userQueueRef.current = restPriority;
        setUserQueue(restPriority);
        setTracks((prev) => (prev.some((t) => t.id === nextPriority.id) ? prev : [...prev, nextPriority]));
        setCurrentTrackId(nextPriority.id);
        currentTrackIdRef.current = nextPriority.id;
        setCurrentTime(0);
        currentTimeRef.current = 0;
        setTrackDurationSec(nextPriority.durationSec);
        setActiveSourceLabel(null);
        setIsPlaying(true);
        recordListeningEvent(nextPriority);
        persistLastPlayback({ track: nextPriority, currentTime: 0, durationSec: nextPriority.durationSec, syncCloudNow: true, isPlayingOverride: true });
        clearNativeHandoffAndStopHeadless();
        void engineRef.current?.loadTrack(nextPriority, true);
        if (restPriority[0]) {
          void engineRef.current?.prefetchTrack(restPriority[0]);
        }
        return;
      }
      if (list.length === 0) return;
      const curIdx = list.findIndex((t) => t.id === currentTrackIdRef.current);

      // Non-interrupted Infinite Remixes & Endless Mix: pre-fetch next live batch whenever <= 4 songs remain ahead!
      const infiniteMode: 'remix' | 'mix' | null =
        queueSourceRef.current.type === 'remix'
          ? 'remix'
          : queueSourceRef.current.type === 'endless_mix' || queueSourceRef.current.type === 'autoplay'
            ? 'mix'
            : null;

      if (
        dir === 1 &&
        infiniteMode &&
        shouldPrefetchInfiniteQueue({ queueLength: list.length, currentIndex: curIdx, threshold: 4 })
      ) {
        if (curIdx >= list.length - 1) {
          // User reached end of infinite queue: fetch fresh tracks synchronously before advancing so it never stalls!
          void loadMoreInfiniteMixBatchRef.current(infiniteMode).then((added) => {
            const refreshedList = activeQueueRef.current;
            const target = added[0] || refreshedList[(curIdx + 1) % Math.max(1, refreshedList.length)];
            if (!target) return;
            setCurrentTrackId(target.id);
            currentTrackIdRef.current = target.id;
            setCurrentTime(0);
            currentTimeRef.current = 0;
            setTrackDurationSec(target.durationSec);
            setActiveSourceLabel(null);
            setIsPlaying(true);
            recordListeningEvent(target);
            persistLastPlayback({ track: target, currentTime: 0, durationSec: target.durationSec, syncCloudNow: true, isPlayingOverride: true });
            clearNativeHandoffAndStopHeadless();
            void engineRef.current?.loadTrack(target, true);
            if (added[1]) void engineRef.current?.prefetchTrack(added[1]);
          });
          return;
        }
        void loadMoreInfiniteMixBatchRef.current(infiniteMode);
      }

      // If advancing forward past the end of a Playlist and Smart Autoplay has taste matches ready, transition cleanly!
      if (
        dir === 1 &&
        curIdx >= list.length - 1 &&
        repeatRef.current !== 'all' &&
        queueSourceRef.current.type === 'playlist' &&
        autoplayEnabledRef.current &&
        autoplayQueueRef.current.length > 0
      ) {
        const autoTracks = mergeUniqueTracks(autoplayQueueRef.current, []);
        const firstAuto = autoTracks[0];
        setActiveQueue(autoTracks);
        activeQueueRef.current = autoTracks;
        const autoSource: QueueSourceInfo = {
          type: 'autoplay',
          label: 'Smart Autoplay · Matched to Taste',
        };
        setQueueSource(autoSource);
        queueSourceRef.current = autoSource;
        setTracks((prev) => {
          const seen = new Set(prev.map((t) => t.id));
          const fresh = autoTracks.filter((t) => !seen.has(t.id));
          return fresh.length > 0 ? [...prev, ...fresh] : prev;
        });
        setCurrentTrackId(firstAuto.id);
        currentTrackIdRef.current = firstAuto.id;
        setCurrentTime(0);
        setTrackDurationSec(firstAuto.durationSec);
        setActiveSourceLabel(null);
        setIsPlaying(true);
        recordListeningEvent(firstAuto);
        clearNativeHandoffAndStopHeadless();
        void engineRef.current?.loadTrack(firstAuto, true);
        return;
      }

      // Step deterministically along the ordered (or Fisher-Yates randomized) queue!
      const nextIdx = curIdx < 0 ? 0 : (curIdx + dir + list.length) % list.length;
      const nextTrack = list[nextIdx];
      setCurrentTrackId(nextTrack.id);
      currentTrackIdRef.current = nextTrack.id;
      setCurrentTime(0);
      currentTimeRef.current = 0;
      setTrackDurationSec(nextTrack.durationSec);
      setActiveSourceLabel(null);
      setIsPlaying(true);
      recordListeningEvent(nextTrack);
      persistLastPlayback({ track: nextTrack, currentTime: 0, durationSec: nextTrack.durationSec, syncCloudNow: true, isPlayingOverride: true });
      clearNativeHandoffAndStopHeadless();
      void engineRef.current?.loadTrack(nextTrack, true);
      const afterNext = list[(nextIdx + 1) % list.length];
      if (afterNext && afterNext.id !== nextTrack.id) {
        void engineRef.current?.prefetchTrack(afterNext);
      }
    },
    [clearNativeHandoffAndStopHeadless, recordListeningEvent, persistLastPlayback],
  );

  const stepTrackRef = useRef(stepTrack);
  const flushSessionRef = useRef(flushActiveListeningSession);
  const showToastRef = useRef(showToast);
  const refreshOfflineVaultStatsRef = useRef(refreshOfflineVaultStats);
  useEffect(() => {
    stepTrackRef.current = stepTrack;
  }, [stepTrack]);
  useEffect(() => {
    flushSessionRef.current = flushActiveListeningSession;
  }, [flushActiveListeningSession]);
  useEffect(() => {
    showToastRef.current = showToast;
  }, [showToast]);
  useEffect(() => {
    refreshOfflineVaultStatsRef.current = refreshOfflineVaultStats;
  }, [refreshOfflineVaultStats]);

  // Mount Audio Engine ONCE (never disposed mid-song when quality/theme/state changes!)
  useEffect(() => {
    const engine = new KovaAudioEngine();
    engineRef.current = engine;
    engine.setSourceConfig(sourcesStateRef.current);
    engine.setBatteryDataSaver(batteryDataSaverRef.current);
    engine.setOnOfflineCacheInvalidated((invalidatedTrackId) => {
      setTracks((prev) =>
        prev.some((t) => t.id === invalidatedTrackId && t.offlineCached)
          ? prev.map((t) => (t.id === invalidatedTrackId ? { ...t, offlineCached: false } : t))
          : prev,
      );
      refreshOfflineVaultStatsRef.current();
    });
    engine.setOnDuration((dur) => {
      if (dur >= 65) setTrackDurationSec(dur);
    });
    engine.onSourceResolved((sourceLabel, trackId) => {
      if (!trackId || trackId === currentTrackIdRef.current) {
        setActiveSourceLabel(sourceLabel);
        if (sourceLabel) consecutiveErrorCountRef.current = 0;
      }
    });
    engine.setOnDirectStreamResolved((track, proxiedUrl, rawDirectUrl) => {
      if (rawDirectUrl && /^https:\/\//i.test(rawDirectUrl) && !isKnownPreviewClipUrl(rawDirectUrl)) {
        directUrlByTrackIdRef.current.set(track.id, rawDirectUrl);
      }
      let playlistId =
        queueSourceRef.current.type === 'playlist' ? queueSourceRef.current.playlistId : undefined;
      let playlistCacheExplicitlyEnabled = false;
      if (playlistId) {
        const activePl = playlistsRef.current.find((p) => p.id === playlistId);
        // Respect per-playlist caching toggle: if disabled, do not auto-cache its tracks!
        if (activePl && activePl.cacheEnabled === false) return;
        playlistCacheExplicitlyEnabled = Boolean(activePl?.cacheEnabled);
      } else {
        const belongingPlaylists = playlistsRef.current.filter((p) => p.trackIds.includes(track.id));
        if (belongingPlaylists.length > 0 && belongingPlaylists.every((p) => p.cacheEnabled === false)) {
          return;
        }
        const enabledPl = belongingPlaylists.find((p) => p.cacheEnabled === true);
        playlistCacheExplicitlyEnabled = Boolean(enabledPl);
        playlistId = enabledPl?.id;
      }

      // Wait until the active song has genuinely started progressing so caching NEVER competes with initial buffering!
      let attempts = 0;
      const attemptCache = () => {
        if (currentTrackIdRef.current !== track.id) return;
        const pos = engineRef.current?.getCurrentTime() || 0;
        if (pos < 4 && attempts < 4) {
          attempts += 1;
          window.setTimeout(attemptCache, 4000);
          return;
        }
        const allowAutoCache = shouldAutoCachePlayingTrack({
          playlistCacheEnabled: playlistCacheExplicitlyEnabled,
          qualityMode: qualityModeRef.current,
          signals: readNetworkSignals(),
          hasBufferedEnough: pos >= 4,
          alreadyCached: Boolean(tracksRef.current.find((t) => t.id === track.id)?.offlineCached),
          batteryDataSaver: batteryDataSaverRef.current,
          wifiOnlyAutoCache: wifiOnlyAutoCacheRef.current,
        });
        if (!allowAutoCache) return;

        void cacheDirectStreamForOffline({
          trackId: track.id,
          proxiedOrDirectUrl: proxiedUrl,
          fallbackUrls: rawDirectUrl ? [rawDirectUrl] : [],
          title: track.title,
          artist: track.artist,
          playlistId,
          durationSec: track.durationSec,
        }).then((ok) => {
          if (!ok) return;
          setTracks((prev) =>
            prev.some((t) => t.id === track.id && t.offlineCached)
              ? prev
              : prev.map((t) => (t.id === track.id ? { ...t, offlineCached: true } : t)),
          );
          refreshOfflineVaultStatsRef.current();
        });
      };
      window.setTimeout(attemptCache, 8000);
    });
    engine.setOnPlaybackError((message, trackId) => {
      if (trackId && trackId !== currentTrackIdRef.current) return;
      // Never auto-skip when buffering/stalling on a slow connection; keep the user on this song.
      consecutiveErrorCountRef.current += 1;
      showToastRef.current(`${message} Stayed on current song — tap Play to retry or Next to skip.`);
      setIsPlaying(false);
    });
    engine.setOnBuffering((buffering) => {
      setIsBuffering(buffering);
    });
    engine.setOnNativeHandoff((trackId, positionSec) => {
      // Mark handed off BEFORE setIsPlaying(true) so KovaBackgroundDaemon does not send ACTION_UPDATE
      // and kill the native stream that was just started.
      daemonRef.current?.markHandedOffToNative(trackId);
      lastAppPlaybackActionAtRef.current = Date.now();
      consecutiveErrorCountRef.current = 0;
      if (positionSec > 0) {
        setCurrentTime(positionSec);
      }
      setIsPlaying(true);
    });
    engine.setOnPlayState((playing) => {
      setIsPlaying(playing);
      if (playing) {
        consecutiveErrorCountRef.current = 0;
      } else {
        flushSessionRef.current();
        persistLastPlayback({ syncCloudNow: true, isPlayingOverride: false });
        const sessionId = analyticsSessionIdRef.current || getOrCreateClientSessionId();
        const isSignedIn = Boolean(cloudUserRef.current?.uid);
        const displayName =
          cloudUserRef.current?.displayName ||
          cloudUserRef.current?.email?.split('@')[0] ||
          'Guest Listener';
        const roleBadge: 'Creator' | 'Chosen One' | 'Member' | 'Guest' = !isSignedIn
          ? 'Guest'
          : userRoleRef.current === 'admin'
            ? 'Creator'
            : canAccessChosenSpace(userRoleRef.current)
              ? 'Chosen One'
              : 'Member';
        const sectionLabel = activeNavRef.current.charAt(0).toUpperCase() + activeNavRef.current.slice(1);
        void reportOnlineDirectoryHeartbeat({
          sessionId,
          displayName,
          roleBadge,
          status: 'browsing',
          currentSection: sectionLabel,
          track: null,
        });
        if (cloudUserRef.current && canAccessChosenSpace(userRoleRef.current)) {
          void upsertChosenMemberProfile({
            uid: cloudUserRef.current.uid,
            displayName,
            avatarUrl: cloudUserRef.current.photoURL || undefined,
            badge: userRoleRef.current === 'admin' ? 'Creator' : 'Chosen One',
            currentSection: sectionLabel,
            currentlyPlayingTitle: '',
            currentlyPlayingArtist: '',
            currentlyPlayingCover: '',
            currentlyPlayingGenre: '',
            isOnline: true,
          });
        }
      }
    });
    engine.setOnEnded(() => {
      flushSessionRef.current(engine.getDuration());
      if (sleepTimerModeRef.current === 'track_end') {
        setIsPlaying(false);
        setSleepTimerMode('off');
        setSleepRemainingSec(null);
        return;
      }
      const isContinuous =
        queueSourceRef.current.type === 'endless_mix' || queueSourceRef.current.type === 'remix';
      const list = activeQueueRef.current.length > 0 ? activeQueueRef.current : tracksRef.current;
      const idx = list.findIndex((t) => t.id === currentTrackIdRef.current);
      const canAutoplay =
        queueSourceRef.current.type === 'playlist' &&
        autoplayEnabledRef.current &&
        autoplayQueueRef.current.length > 0;
      const decision = resolveCompletionWithRepeatCount({
        index: Math.max(0, idx),
        queueLength: list.length,
        mode: repeatRef.current,
        count: repeatCountRef.current,
        repeatsDone: repeatsDoneRef.current,
      });
      repeatsDoneRef.current = decision.nextRepeatsDone;
      setRepeatsDone(decision.nextRepeatsDone);
      if (decision.action === 'replay_current') {
        const current =
          idx >= 0
            ? list[idx]
            : tracksRef.current.find((t) => t.id === currentTrackIdRef.current) || null;
        if (current) {
          setCurrentTime(0);
          currentTimeRef.current = 0;
          setIsPlaying(true);
          clearNativeHandoffAndStopHeadless();
          void engine.loadTrack(current, true);
          return;
        }
      }
      if (decision.action === 'stop' && !isContinuous && !canAutoplay) {
        setIsPlaying(false);
        return;
      }
      stepTrackRef.current(1);
    });

    // Instantiate persistent background playback daemon (silent WAV focus anchor + unthrottled Web Worker heartbeat + Electron IPC)
    const daemon = new KovaBackgroundDaemon(
      () => {
        const tick = engineRef.current?.recoverPlaybackOnVisibility();
        if (
          tick?.shouldPrefetchNext &&
          shouldPrefetchUpcomingTrack({
            qualityMode: qualityModeRef.current,
            signals: readNetworkSignals(),
            batteryDataSaver: batteryDataSaverRef.current,
          })
        ) {
          const list = activeQueueRef.current.length > 0 ? activeQueueRef.current : tracksRef.current;
          const idx = list.findIndex((t) => t.id === currentTrackIdRef.current);
          const nextTrack =
            userQueueRef.current[0] || (idx >= 0 && idx + 1 < list.length ? list[idx + 1] : null);
          if (nextTrack) {
            void engineRef.current?.prefetchTrack(nextTrack);
          }
        }
      },
      () => {
        engineRef.current?.onForegroundResume();
      },
    );
    daemonRef.current = daemon;

    // Save last-played song & timestamp cleanly when user closes/leaves the tab
    const onLeave = () => {
      flushSessionRef.current();
      persistLastPlayback({ syncCloudNow: true });
    };
    window.addEventListener('pagehide', onLeave);
    window.addEventListener('beforeunload', onLeave);

    return () => {
      window.removeEventListener('pagehide', onLeave);
      window.removeEventListener('beforeunload', onLeave);
      flushSessionRef.current();
      persistLastPlayback({ syncCloudNow: true });
      daemon.dispose();
      daemonRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
  }, [persistLastPlayback]);

  // Sync Audio Sources Priority Configuration to Engine + LocalStorage
  useEffect(() => {
    engineRef.current?.setSourceConfig(sourcesState);
    try {
      window.localStorage.setItem(STORAGE_SOURCES_KEY, JSON.stringify(sourcesState));
    } catch {
      /* ignore */
    }
  }, [sourcesState]);

  const handleToggleSource = useCallback((id: AudioSourceId) => {
    setSourcesState((prev) => toggleSourceEnabled(prev, id));
  }, []);

  const handleMoveSource = useCallback((id: AudioSourceId, direction: 'up' | 'down') => {
    setSourcesState((prev) => moveSourcePriority(prev, id, direction));
  }, []);

  const handleAddAddon = useCallback(
    (name: string, url: string): string | null => {
      const result = addAddonServer(sourcesStateRef.current, name, url);
      if (!result.error) {
        setSourcesState(result.state);
        showToast(`Added source addon "${(name || url).trim()}".`);
      }
      return result.error;
    },
    [showToast],
  );

  const handleToggleAddon = useCallback((id: string) => {
    setSourcesState((prev) => toggleAddonEnabled(prev, id));
  }, []);

  const handleRemoveAddon = useCallback((id: string) => {
    setSourcesState((prev) => removeAddonServer(prev, id));
  }, []);

  const switchReqIdRef = useRef(0);
  const handleSwitchTrackSource = useCallback(
    async (target: AudioSourceId | 'next_match') => {
      if (!engineRef.current || !currentTrackIdRef.current) return;
      const reqId = ++switchReqIdRef.current;
      const trackId = currentTrackIdRef.current;
      logBetaEvent(
        'SOURCE_SWITCH',
        'ui_switch_source_click',
        { target, trackId },
        'action',
      );
      setSwitchingSource(true);
      try {
        const res = await engineRef.current.switchTrackSource(target);
        if (switchReqIdRef.current !== reqId) return;
        if (res.cancelled) return;
        if (res.ok && engineRef.current && !engineRef.current.isNativeStreamHandedOff()) {
          clearNativeHandoffAndStopHeadless(true);
        }
        logBetaEvent(
          'SOURCE_SWITCH',
          'ui_switch_source_result',
          { target, ok: res.ok, sourceLabel: res.sourceLabel },
          res.ok ? 'info' : 'warn',
        );
        if (res.ok && res.sourceLabel) {
          showToast(`Switched audio source to ${res.sourceLabel}.`);
        } else {
          showToast(
            target === 'next_match'
              ? 'No other alternate stream found for this track.'
              : 'Not available on this source — staying on current source.',
          );
        }
      } finally {
        if (switchReqIdRef.current === reqId) {
          setSwitchingSource(false);
        }
      }
    },
    [clearNativeHandoffAndStopHeadless, showToast],
  );

  const handleProbeSourceAvailability = useCallback(async () => {
    const activeId = currentTrackIdRef.current;
    if (!engineRef.current || !activeId) return;
    setSourceAvailabilityLoading(true);
    setSourceAvailability([]);
    try {
      const results = await engineRef.current.probeSourceAvailability();
      if (currentTrackIdRef.current === activeId) {
        setSourceAvailability(results);
      }
    } finally {
      if (currentTrackIdRef.current === activeId) {
        setSourceAvailabilityLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!topNavMenuOpen) return;
    const onPointerDown = (ev: PointerEvent) => {
      if (topNavMenuRef.current?.contains(ev.target as Node)) return;
      if (topNavDrawerRef.current?.contains(ev.target as Node)) return;
      setTopNavMenuOpen(false);
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setTopNavMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [topNavMenuOpen]);

  const handleDownloadTrackFile = useCallback(
    async (track: Track) => {
      if (downloadingTrackFile) return;
      setDownloadingTrackFile(true);
      try {
        const res = await downloadTrackFileLocally({
          track,
          activeStreamUrl:
            engineRef.current?.getCurrentTrackId() === track.id
              ? engineRef.current?.getActiveStreamUrl()
              : null,
          sourcesState: sourcesStateRef.current,
          quality: qualityModeRef.current,
        });
        if (res.ok) {
          showToast(
            res.via === 'android'
              ? `Downloading "${track.title}" to Downloads/KOVA.`
              : `Saved "${res.fileName || track.title}" to your device.`,
          );
        } else {
          showToast(res.reason || 'Could not download this song file right now.');
        }
      } finally {
        setDownloadingTrackFile(false);
      }
    },
    [downloadingTrackFile, showToast],
  );

  // Sync Audio Engine DSP parameters & Background Running
  useEffect(() => {
    engineRef.current?.setVolume(muted ? 0 : volume);
  }, [volume, muted]);
  useEffect(() => {
    engineRef.current?.setBackgroundRunning(backgroundRunning);
    daemonRef.current?.setEnabled(backgroundRunning);
  }, [backgroundRunning]);
  useEffect(() => {
    engineRef.current?.setBatteryDataSaver(batteryDataSaver);
    try {
      window.localStorage.setItem(STORAGE_BATTERY_SAVER_KEY, String(batteryDataSaver));
    } catch {
      /* ignore */
    }
  }, [batteryDataSaver]);
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_WIFI_ONLY_CACHE_KEY, String(wifiOnlyAutoCache));
    } catch {
      /* ignore */
    }
  }, [wifiOnlyAutoCache]);
  useEffect(() => {
    engineRef.current?.setQualityMode(qualityMode);
    try {
      window.localStorage.setItem(STORAGE_QUALITY_KEY, qualityMode);
    } catch {
      /* ignore */
    }
  }, [qualityMode]);
  useEffect(() => {
    engineRef.current?.setEq(eqBands, eqEnabled);
  }, [eqBands, eqEnabled]);
  useEffect(() => {
    engineRef.current?.setPlaybackRate(playbackRate);
  }, [playbackRate]);
  useEffect(() => {
    engineRef.current?.setLoudnessNorm(loudnessNorm);
  }, [loudnessNorm]);
  useEffect(() => {
    engineRef.current?.setSpatialAudio(spatialAudio);
  }, [spatialAudio]);
  useEffect(() => {
    engineRef.current?.setCrossfadeSec(crossfadeSec);
  }, [crossfadeSec]);

  // Live playback ticker, real duration sync & periodic local + Firestore persistence
  useEffect(() => {
    if (!isPlaying) return;
    const isCoarseMobile =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches ||
        /Android|iPhone|iPad|iPod|Mobile|wv|Capacitor/i.test(navigator.userAgent || ''));
    let lastStreamUrlSeen = '';
    let lastPosSyncedSec = 0;
    let lastPosSyncAtMs = 0;
    let lastCheckpointAtMs = Date.now();
    let lastSessionFlushAtMs = Date.now();
    let lastEmittedTimeSec = -1;
    const tickIntervalMs = batteryDataSaver ? 1500 : 1000;
    const timer = setInterval(() => {
      if (!engineRef.current) return;
      const nowMs = Date.now();
      const nowSec = engineRef.current.getCurrentTime();
      const dur = engineRef.current.getDuration();
      const hidden = typeof document !== 'undefined' && document.hidden;
      currentTimeRef.current = nowSec;

      if (!hidden) {
        if (Math.abs(nowSec - lastEmittedTimeSec) >= 0.25) {
          lastEmittedTimeSec = nowSec;
          setCurrentTime(nowSec);
        }
        if (dur > 15) {
          setTrackDurationSec((prev) => (Math.abs(prev - dur) >= 0.5 ? dur : prev));
        }
        // Only push React spectrum updates while actively playing on desktop Home (canvases read live refs directly)
        if (
          isPlayingRef.current &&
          !isCoarseMobile &&
          !batteryDataSaverRef.current &&
          activeNavRef.current === 'home' &&
          window.innerWidth >= 1024
        ) {
          setSpectrum(engineRef.current.getSpectrumLevels(14));
        }
      }

      const activeStreamUrl = engineRef.current.getActiveStreamUrl() || '';
      const streamUrlChanged = Boolean(activeStreamUrl && activeStreamUrl !== lastStreamUrlSeen);
      const firstTickReady = nowSec >= 1 && lastPosSyncedSec < 1;
      if (streamUrlChanged) {
        lastStreamUrlSeen = activeStreamUrl;
        lastPosSyncedSec = nowSec;
        lastPosSyncAtMs = nowMs;
        daemonRef.current?.syncStreamPosition(activeStreamUrl, nowSec, true);
      } else if (firstTickReady || nowMs - lastPosSyncAtMs >= 3_500) {
        lastPosSyncedSec = nowSec;
        lastPosSyncAtMs = nowMs;
        daemonRef.current?.syncStreamPosition(activeStreamUrl, nowSec);
      }
      if (nowMs - lastCheckpointAtMs >= 15_000) {
        lastCheckpointAtMs = nowMs;
        // ~15s lightweight position checkpoint without spamming flash storage or foreground notifications
        persistLastPlayback({ currentTime: nowSec, durationSec: dur });
      }
      if (nowMs - lastSessionFlushAtMs >= 30_000 && nowSec > 2) {
        lastSessionFlushAtMs = nowMs;
        flushActiveListeningSession(nowSec);
      }
    }, tickIntervalMs);
    return () => clearInterval(timer);
  }, [isPlaying, batteryDataSaver, flushActiveListeningSession, persistLastPlayback]);

  // Background Running: Media Session API + Wake Lock + Dynamic Title
  const lastHiddenAtRef = useRef<number>(0);
  useEffect(() => {
    const onVisTrack = () => {
      if (document.visibilityState === 'hidden') {
        lastHiddenAtRef.current = Date.now();
        if (engineRef.current) {
          const liveSec = engineRef.current.getCurrentTime();
          const liveUrl = engineRef.current.getActiveStreamUrl() || '';
          if (Number.isFinite(liveSec) && liveSec >= 0) {
            currentTimeRef.current = liveSec;
          }
          daemonRef.current?.syncStreamPosition(liveUrl, currentTimeRef.current, true);
        }
      }
    };
    document.addEventListener('visibilitychange', onVisTrack);
    return () => document.removeEventListener('visibilitychange', onVisTrack);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_BG_KEY, String(backgroundRunning));
    } catch {
      /* ignore */
    }
    if (isPlaying && currentTrackTitle) {
      document.title = `▶ ${currentTrackTitle} — ${currentTrackArtist} · KOVA`;
    } else {
      document.title = 'KOVA — Studio Music Player by xeno';
    }
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator && currentTrack) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: `${currentTrack.album || 'KOVA Studio'} · ${formatCodecBadge(currentTrack, qualityMode)}`,
        artwork: currentTrack.coverUrl
          ? [{ src: currentTrack.coverUrl, sizes: '512x512', type: 'image/jpeg' }]
          : [],
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      try {
        navigator.mediaSession.setActionHandler('play', () => {
          if (isPlayingRef.current) return;
          engineRef.current?.prepareForUserGesture();
          setIsPlaying(true);
          if (engineRef.current) {
            clearNativeHandoffAndStopHeadless(true);
            if (engineRef.current.getCurrentTrackId() !== currentTrack.id) {
              const resumeAt = currentTimeRef.current > 1 ? currentTimeRef.current : 0;
              void engineRef.current.loadTrack(currentTrack, true, resumeAt);
            } else {
              void engineRef.current.play();
            }
          }
        });
        navigator.mediaSession.setActionHandler('pause', () => {
          if (!isPlayingRef.current) return;
          // Ignore involuntary OS/browser focus-loss pause fired immediately upon leaving the app
          if (
            backgroundRunning &&
            document.visibilityState === 'hidden' &&
            Date.now() - lastHiddenAtRef.current < 750
          ) {
            return;
          }
          clearNativeHandoffAndStopHeadless(true);
          engineRef.current?.pause();
          setIsPlaying(false);
          persistLastPlayback({ syncCloudNow: true, isPlayingOverride: false });
        });
        navigator.mediaSession.setActionHandler('previoustrack', () => stepTrack(-1));
        navigator.mediaSession.setActionHandler('nexttrack', () => stepTrack(1));
        navigator.mediaSession.setActionHandler('seekto', (details) => {
          if (typeof details.seekTime === 'number') {
            engineRef.current?.seek(details.seekTime);
            setCurrentTime(details.seekTime);
          }
        });
      } catch {
        /* ignore */
      }
    }
    const keepDaemonAlive =
      isPlaying || Boolean(backgroundRunning && engineRef.current?.isTrackResolving());
    void daemonRef.current?.onPlaybackStateChange(
      keepDaemonAlive,
      currentTrack,
      currentTimeRef.current,
      playbackRate,
      engineRef.current?.getActiveStreamUrl() ?? null,
    );
  }, [backgroundRunning, clearNativeHandoffAndStopHeadless, isPlaying, currentTrack, currentTrackTitle, currentTrackArtist, qualityMode, playbackRate, stepTrack, persistLastPlayback]);

  // Sleep Timer countdown
  useEffect(() => {
    if (sleepRemainingSec === null || sleepRemainingSec <= 0) return;
    const timer = setInterval(() => {
      setSleepRemainingSec((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          engineRef.current?.fadeOutAndPause(1200);
          setIsPlaying(false);
          setSleepTimerMode('off');
          return null;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [sleepRemainingSec]);

  const handleExplicitPlay = useCallback(async () => {
    if (!currentTrack || isPlayingRef.current) return;
    clearNativeHandoffAndStopHeadless(true);
    engineRef.current?.prepareForUserGesture();
    daemonRef.current?.prepareForUserGesture(currentTrack);
    setIsPlaying(true);
    if (engineRef.current) {
      if (engineRef.current.getCurrentTrackId() !== currentTrack.id) {
        const resumeAt = currentTimeRef.current > 1 ? currentTimeRef.current : 0;
        recordListeningEvent(currentTrack);
        await engineRef.current.loadTrack(currentTrack, true, resumeAt);
      } else {
        await engineRef.current.play();
      }
    }
  }, [clearNativeHandoffAndStopHeadless, currentTrack, recordListeningEvent]);

  const handleExplicitPause = useCallback(() => {
    if (!isPlayingRef.current) return;
    clearNativeHandoffAndStopHeadless(true);
    engineRef.current?.pause();
    setIsPlaying(false);
    persistLastPlayback({ syncCloudNow: true, isPlayingOverride: false });
  }, [clearNativeHandoffAndStopHeadless, persistLastPlayback]);

  const handleTogglePlay = useCallback(async () => {
    if (!currentTrack) return;
    if (isPlayingRef.current) {
      handleExplicitPause();
      return;
    }
    await handleExplicitPlay();
  }, [currentTrack, handleExplicitPause, handleExplicitPlay]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        void handleTogglePlay();
      } else if (e.key === 'l' || e.key === 'L') {
        setLyricsOpen((o) => !o);
      } else if (e.key === 'w' || e.key === 'W') {
        setWidgetOpen((o) => !o);
      } else if (e.key === 'q' || e.key === 'Q') {
        setDockOpen(true);
        setDockTab('now_playing');
        setQueueScrollTick((n) => n + 1);
      } else if (e.key === 'm' || e.key === 'M') {
        setMuted((m) => !m);
      } else if (e.key === 'n' || e.key === 'N') {
        stepTrack(1);
      } else if (e.key === 'p' || e.key === 'P') {
        stepTrack(-1);
      } else if (e.key === '?') {
        setShortcutsOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay, stepTrack]);

  const handleCycleWidgetPlaylist = useCallback(() => {
    const list = playlistsRef.current;
    if (list.length === 0) return;
    const currentPlId =
      queueSourceRef.current.type === 'playlist'
        ? queueSourceRef.current.playlistId
        : defaultPlaylist?.id || list[0]?.id || null;
    const idx = list.findIndex((p) => p.id === currentPlId);
    const nextPl = list[(idx + 1) % list.length];
    if (!nextPl) return;
    setActivePlaylistId(nextPl.id);
    const map = new Map(tracksRef.current.map((t) => [t.id, t]));
    const plTracks = nextPl.trackIds.map((id) => map.get(id)).filter((t): t is Track => Boolean(t));
    if (plTracks[0]) {
      void playTrack(plTracks[0], plTracks, {
        type: 'playlist',
        playlistId: nextPl.id,
        label: nextPl.name,
      });
    } else {
      setQueueSource({ type: 'playlist', playlistId: nextPl.id, label: nextPl.name });
      showToast(`Switched active playlist to ${nextPl.name}.`);
    }
  }, [defaultPlaylist?.id, playTrack, showToast]);

  const applyWidgetSyncSnapshot = useCallback(
    (snap: AndroidWidgetPlaybackSnapshot | null) => {
      if (snap && (snap.repeatMode !== undefined || snap.repeatCount !== undefined)) {
        const snapUpdatedAt = Number(snap.updatedAt || 0);
        const isFresherThanLocalRepeat =
          lastLocalRepeatChangeAtRef.current === 0 ||
          (snapUpdatedAt > 0
            ? snapUpdatedAt >= lastLocalRepeatChangeAtRef.current
            : Date.now() - lastLocalRepeatChangeAtRef.current > 3000);
        if (isFresherThanLocalRepeat) {
          const nextMode: RepeatMode = snap.repeatMode ?? repeatRef.current;
          const nextCount: RepeatCount = snap.repeatCount ?? repeatCountRef.current;
          if (nextMode !== repeatRef.current || nextCount !== repeatCountRef.current) {
            updateRepeatPreference(nextMode, nextCount, { syncNative: false });
          }
        }
      }
      // App is authoritative! First run pure gate to reject inactive/stale/empty snapshots.
      const preDecision = shouldApplyWidgetSyncSnapshot({
        snapshot: snap,
        currentTrackId: currentTrackIdRef.current,
        lastAppPlaybackActionAtMs: lastAppPlaybackActionAtRef.current,
      });
      if (!snap || !preDecision.apply) {
        if (
          snap &&
          (preDecision.reason === 'paused_different_track_ignored' ||
            preDecision.reason === 'stopped_different_track_ignored')
        ) {
          logBetaEvent(
            'WIDGET',
            'ignore_widget_sync_snapshot',
            {
              reason: preDecision.reason,
              snapTrackId: snap.currentTrackId || null,
              snapTitle: snap.title || null,
              snapIsPlaying: snap.isPlaying,
              snapSeekSec: Math.round(snap.positionSec || 0),
              stoppedOnResume: Boolean(snap.stoppedOnResume),
              currentTrackId: currentTrackIdRef.current || null,
            },
            'info',
          );
        }
        return;
      }

      const pl =
        (snap.playlistId && playlistsRef.current.find((p) => p.id === snap.playlistId)) ||
        playlistsRef.current.find((p) => p.isDefaultSet) ||
        playlistsRef.current[0] ||
        null;

      const map = new Map(tracksRef.current.map((t) => [t.id, t]));
      const ordered = pl
        ? pl.trackIds.map((id) => map.get(id)).filter((t): t is Track => Boolean(t))
        : activeQueueRef.current.length > 0
          ? activeQueueRef.current
          : tracksRef.current;

      const canUseIndexFallback =
        !snap.playlistId || playlistsRef.current.some((p) => p.id === snap.playlistId);
      const matched =
        (snap.currentTrackId && tracksRef.current.find((t) => t.id === snap.currentTrackId)) ||
        tracksRef.current.find(
          (t) =>
            snap.title &&
            t.title.toLowerCase() === snap.title.toLowerCase() &&
            (!snap.artist || t.artist.toLowerCase().includes(snap.artist.toLowerCase())),
        ) ||
        (canUseIndexFallback ? ordered[snap.currentIndex] : null) ||
        null;

      // On cold start, tracks/playlists from storage or Firestore may not be ready yet.
      // Preserve the incoming widget snapshot so we replay it as soon as the catalog hydrates.
      if (!matched && (snap.headlessActive || snap.stoppedOnResume) && (snap.currentTrackId || snap.title)) {
        pendingWidgetSyncRef.current = snap;
        return;
      }

      const decision = shouldApplyWidgetSyncSnapshot({
        snapshot: snap,
        currentTrackId: currentTrackIdRef.current,
        lastAppPlaybackActionAtMs: lastAppPlaybackActionAtRef.current,
        matchedTrackId: matched?.id ?? null,
        matchedTrackDurationSec: matched?.durationSec,
      });
      if (!decision.apply || !matched) {
        if (
          decision.reason === 'paused_different_track_ignored' ||
          decision.reason === 'stopped_different_track_ignored'
        ) {
          logBetaEvent(
            'WIDGET',
            'ignore_widget_sync_snapshot',
            {
              reason: decision.reason,
              snapTrackId: snap.currentTrackId || null,
              matchedTrackId: matched?.id ?? null,
              snapIsPlaying: snap.isPlaying,
              snapSeekSec: Math.round(snap.positionSec || 0),
              stoppedOnResume: Boolean(snap.stoppedOnResume),
              currentTrackId: currentTrackIdRef.current || null,
            },
            'info',
          );
        }
        return;
      }

      if (pendingWidgetSyncRef.current) {
        pendingWidgetSyncRef.current = null;
      }

      const seekSec = Math.max(0, snap.positionSec || 0);
      const wantsPlay = Boolean(snap.isPlaying || (snap.stoppedOnResume && snap.playIntent));
      const matchedExplicitPlaylist =
        snap.playlistId ? playlistsRef.current.find((p) => p.id === snap.playlistId) || null : null;
      const currentPlId =
        queueSourceRef.current.type === 'playlist' ? queueSourceRef.current.playlistId : null;
      const playlistNeedsSync = Boolean(
        matchedExplicitPlaylist && matchedExplicitPlaylist.id !== currentPlId,
      );
      if (decision.switchTrack || playlistNeedsSync) {
        const targetPl = matchedExplicitPlaylist || pl;
        if (targetPl) {
          setActivePlaylistId((prev) => (prev === targetPl.id ? prev : targetPl.id));
        }
        if (ordered.length > 0) {
          const plTracks = matchedExplicitPlaylist
            ? matchedExplicitPlaylist.trackIds.map((id) => map.get(id)).filter((t): t is Track => Boolean(t))
            : ordered;
          const nextQueue = plTracks.length > 0 ? plTracks : ordered;
          setActiveQueue(nextQueue);
          activeQueueRef.current = nextQueue;
          if (targetPl) {
            const nextSource: QueueSourceInfo = {
              type: 'playlist',
              playlistId: targetPl.id,
              label: targetPl.name,
            };
            setQueueSource(nextSource);
            queueSourceRef.current = nextSource;
          }
        }
      }
      if (decision.switchTrack) {
        setCurrentTrackId(matched.id);
        currentTrackIdRef.current = matched.id;
      }
      if (decision.applyPlayState) {
        setIsPlaying(wantsPlay);
      }
      if (decision.applySeek) {
        setCurrentTime(seekSec);
        currentTimeRef.current = seekSec;
      }
      if (snap.durationSec > 0 && (decision.switchTrack || matched.id === currentTrackIdRef.current)) {
        setTrackDurationSec(snap.durationSec);
      }
      logBetaEvent(
        'WIDGET',
        'apply_widget_sync_snapshot',
        {
          matchedTrackId: matched.id,
          title: matched.title,
          isPlaying: snap.isPlaying,
          playIntent: Boolean(snap.playIntent),
          wantsPlay,
          seekSec: Math.round(seekSec),
          appliedSeek: decision.applySeek,
          switchedTrack: decision.switchTrack,
          stoppedOnResume: Boolean(snap.stoppedOnResume),
          headlessActive: snap.headlessActive,
          reason: decision.reason,
        },
        'info',
      );

      if (decision.takeoverWebView && engineRef.current) {
        const enginePlaying = engineRef.current.getAudioWaveFrame(1).isPlaying;
        const engineResolving = engineRef.current.isTrackResolving();
        const engineTrackId = engineRef.current.getCurrentTrackId();
        if (!(engineTrackId === matched.id && (enginePlaying || engineResolving))) {
          lastAppPlaybackActionAtRef.current = Date.now();
          daemonRef.current?.clearNativeHandoff();
          if (snap.headlessActive && !snap.stoppedOnResume) {
            stopAndroidHeadlessPlayback();
          }
          void engineRef.current.loadTrack(matched, true, decision.applySeek ? seekSec : 0);
        }
      }
    },
    [updateRepeatPreference],
  );

  // Native Electron Tray / Global Media Keys / Android Lockscreen Notification & Background Recovery Events
  useEffect(() => {
    const onBgRecover = () => {
      engineRef.current?.recoverPlaybackOnVisibility();
    };
    const onBgForeground = (ev: Event) => {
      const detail = (ev as CustomEvent<{ stoppedOnResume?: boolean } | undefined>).detail;
      daemonRef.current?.clearNativeHandoff();
      if (!detail?.stoppedOnResume) {
        engineRef.current?.onForegroundResume();
      }
      applyWidgetSyncSnapshot(consumeAndroidPendingResumeSnapshot() || getAndroidWidgetPlaybackSnapshot());
    };
    const onWidgetStateSync = (ev: Event) => {
      const detail = (ev as CustomEvent<AndroidWidgetPlaybackSnapshot>).detail;
      applyWidgetSyncSnapshot(detail || consumeAndroidPendingResumeSnapshot() || getAndroidWidgetPlaybackSnapshot());
    };
    const onWidgetCyclePlaylistEvent = () => {
      handleCycleWidgetPlaylist();
    };
    const onMediaPlay = () => {
      void handleExplicitPlay();
    };
    const onMediaPause = () => {
      handleExplicitPause();
    };
    const onMediaPlayPause = () => {
      void handleTogglePlay();
    };
    const onMediaNext = () => {
      stepTrack(1);
    };
    const onMediaPrev = () => {
      stepTrack(-1);
    };

    const isNativeOrMobileViewport = () =>
      Boolean(getWidgetAndroidBridge()) || (typeof window !== 'undefined' && window.innerWidth < 768);

    const onWidgetOpen = (ev: Event) => {
      const detail = (ev as CustomEvent<string>).detail || '';
      if (isNativeOrMobileViewport() || /open=library/i.test(detail)) {
        setWidgetOpen(false);
        setWidgetPlaylistExpanded(false);
        setActiveNav('playlists');
        const activePlId = queueSourceRef.current.type === 'playlist' ? queueSourceRef.current.playlistId : null;
        if (activePlId && playlistsRef.current.some((p) => p.id === activePlId)) {
          setActivePlaylistId(activePlId);
        }
        return;
      }
      setWidgetOpen(true);
      if (!detail || parseWidgetDeepLinkExpand(detail)) {
        setWidgetPlaylistExpanded(true);
      }
    };
    const onWidgetPlayIndex = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{ index?: number; trackId?: string; playlistId?: string } | undefined>
      ).detail;
      const idx = detail?.index;
      if (typeof idx !== 'number' || idx < 0) return;
      const explicitPlId = detail?.playlistId || '';
      const explicitTrackId = detail?.trackId || '';
      const activePlId = queueSourceRef.current.type === 'playlist' ? queueSourceRef.current.playlistId : null;
      const pl =
        (explicitPlId && playlistsRef.current.find((p) => p.id === explicitPlId)) ||
        (activePlId && playlistsRef.current.find((p) => p.id === activePlId)) ||
        playlistsRef.current.find((p) => p.isDefaultSet) ||
        playlistsRef.current[0];
      const map = new Map(tracksRef.current.map((t) => [t.id, t]));
      const ordered = pl
        ? pl.trackIds.map((id) => map.get(id)).filter((t): t is Track => Boolean(t))
        : activeQueueRef.current.length > 0
          ? activeQueueRef.current
          : tracksRef.current;
      const target =
        (explicitTrackId && ordered.find((t) => t.id === explicitTrackId)) ||
        (explicitTrackId && tracksRef.current.find((t) => t.id === explicitTrackId)) ||
        ordered[idx];
      if (target) {
        if (pl) {
          setActivePlaylistId(pl.id);
        }
        lastAppPlaybackActionAtRef.current = Date.now();
        void playTrack(
          target,
          ordered,
          pl ? { type: 'playlist', playlistId: pl.id, label: pl.name } : queueSourceRef.current,
        );
      }
    };
    const onWidgetSelectPlaylist = (ev: Event) => {
      const playlistId = (ev as CustomEvent<{ playlistId?: string } | undefined>).detail?.playlistId;
      if (!playlistId) return;
      const pl = playlistsRef.current.find((p) => p.id === playlistId);
      if (!pl) return;
      setActivePlaylistId(pl.id);
      const map = new Map(tracksRef.current.map((t) => [t.id, t]));
      const ordered = pl.trackIds.map((id) => map.get(id)).filter((t): t is Track => Boolean(t));
      if (ordered[0]) {
        lastAppPlaybackActionAtRef.current = Date.now();
        void playTrack(ordered[0], ordered, { type: 'playlist', playlistId: pl.id, label: pl.name });
      }
    };

    const onMediaSeek = (ev: Event) => {
      const rawMs = (ev as CustomEvent<{ positionMs?: number } | undefined>).detail?.positionMs;
      if (typeof rawMs !== 'number' || !Number.isFinite(rawMs) || rawMs < 0) return;
      const posSec = rawMs / 1000;
      engineRef.current?.seek(posSec);
      setCurrentTime(posSec);
      currentTimeRef.current = posSec;
    };
    const onRepeatSync = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{ repeatMode?: number | string; repeatCount?: number | string } | undefined>
      ).detail;
      if (!detail) return;
      const nextMode: RepeatMode =
        typeof detail.repeatMode === 'number'
          ? ordinalToRepeatMode(detail.repeatMode)
          : detail.repeatMode === 'off' || detail.repeatMode === 'all' || detail.repeatMode === 'one'
            ? detail.repeatMode
            : repeatRef.current;
      const nextCount: RepeatCount =
        detail.repeatCount !== undefined ? nativeToRepeatCount(detail.repeatCount) : repeatCountRef.current;
      if (nextMode !== repeatRef.current || nextCount !== repeatCountRef.current) {
        updateRepeatPreference(nextMode, nextCount, { syncNative: false });
      }
    };
    const onBgHandoffStarted = (ev: Event) => {
      const detail = (ev as CustomEvent<{ trackId?: string } | undefined>).detail;
      daemonRef.current?.markHandedOffToNative(detail?.trackId ?? currentTrackIdRef.current ?? null);
      engineRef.current?.pauseForNativeHandoff();
    };
    window.addEventListener('kova-bg-recover', onBgRecover);
    window.addEventListener('kova-bg-foreground', onBgForeground);
    window.addEventListener('kova-bg-handoff-started', onBgHandoffStarted as EventListener);
    window.addEventListener('kova-widget-state-sync', onWidgetStateSync as EventListener);
    window.addEventListener('kova-widget-cycle-playlist', onWidgetCyclePlaylistEvent);
    window.addEventListener('kova-media-play', onMediaPlay);
    window.addEventListener('kova-media-pause', onMediaPause);
    window.addEventListener('kova-media-play-pause', onMediaPlayPause);
    window.addEventListener('kova-media-next', onMediaNext);
    window.addEventListener('kova-media-prev', onMediaPrev);
    window.addEventListener('kova-media-seek', onMediaSeek as EventListener);
    window.addEventListener('kova-repeat-sync', onRepeatSync as EventListener);
    window.addEventListener('kova-widget-open', onWidgetOpen as EventListener);
    window.addEventListener('kova-widget-play-index', onWidgetPlayIndex as EventListener);
    window.addEventListener('kova-widget-select-playlist', onWidgetSelectPlaylist as EventListener);
    const onImmediateForegroundSync = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      applyWidgetSyncSnapshot(consumeAndroidPendingResumeSnapshot() || getAndroidWidgetPlaybackSnapshot());
    };
    window.addEventListener('focus', onImmediateForegroundSync);
    document.addEventListener('visibilitychange', onImmediateForegroundSync);

    queueMicrotask(() => {
      applyWidgetSyncSnapshot(consumeAndroidPendingResumeSnapshot() || getAndroidWidgetPlaybackSnapshot());
    });

    // Handle cold-start Android widget deep link or ?widget=playlist query param
    const pendingWidget = getWidgetAndroidBridge()?.consumePendingWidgetIntent?.() || (window as unknown as { __kovaPendingWidgetIntent?: string }).__kovaPendingWidgetIntent || window.location.search;
    if (pendingWidget && (/open=library/i.test(pendingWidget) || parseWidgetDeepLinkExpand(pendingWidget))) {
      queueMicrotask(() => {
        if (isNativeOrMobileViewport() || /open=library/i.test(pendingWidget)) {
          setWidgetOpen(false);
          setWidgetPlaylistExpanded(false);
          setActiveNav('playlists');
        } else {
          setWidgetOpen(true);
          setWidgetPlaylistExpanded(true);
        }
      });
    }

    const unsubWidgetCmd = subscribeWidgetCommands((cmd) => {
      if (cmd.type === 'play-pause') {
        void handleTogglePlay();
      } else if (cmd.type === 'prev') {
        stepTrack(-1);
      } else if (cmd.type === 'next') {
        stepTrack(1);
      } else if (cmd.type === 'seek') {
        engineRef.current?.seek(cmd.sec);
        setCurrentTime(cmd.sec);
      } else if (cmd.type === 'cycle-playlist') {
        handleCycleWidgetPlaylist();
      } else if (cmd.type === 'toggle-shuffle') {
        handleToggleShuffle();
      } else if (cmd.type === 'toggle-repeat') {
        const nextMode: RepeatMode =
          repeatRef.current === 'off' ? 'all' : repeatRef.current === 'all' ? 'one' : 'off';
        updateRepeatPreference(nextMode);
      } else if (cmd.type === 'set-repeat') {
        updateRepeatPreference(cmd.mode, cmd.count);
      } else if (cmd.type === 'switch-source') {
        void handleSwitchTrackSource(cmd.sourceId || 'next_match');
      } else if (cmd.type === 'select-playlist') {
        const pl = playlistsRef.current.find((p) => p.id === cmd.playlistId);
        if (pl) {
          setActivePlaylistId(pl.id);
          const map = new Map(tracksRef.current.map((t) => [t.id, t]));
          const raw = pl.trackIds.map((id) => map.get(id)).filter((t): t is Track => Boolean(t));
          if (raw[0]) {
            void playTrack(raw[0], raw, { type: 'playlist', playlistId: pl.id, label: pl.name });
          }
        }
      } else if (cmd.type === 'select-track') {
        const found = tracksRef.current.find((t) => t.id === cmd.trackId);
        if (found) {
          const pl = cmd.playlistId ? playlistsRef.current.find((p) => p.id === cmd.playlistId) : null;
          const map = new Map(tracksRef.current.map((t) => [t.id, t]));
          const q = pl
            ? pl.trackIds.map((id) => map.get(id)).filter((t): t is Track => Boolean(t))
            : tracksRef.current;
          void playTrack(found, q, pl ? { type: 'playlist', playlistId: pl.id, label: pl.name } : undefined);
        }
      } else if (cmd.type === 'play-playlist') {
        const pl = playlistsRef.current.find((p) => p.id === cmd.playlistId);
        if (pl) {
          const map = new Map(tracksRef.current.map((t) => [t.id, t]));
          const raw = pl.trackIds.map((id) => map.get(id)).filter((t): t is Track => Boolean(t));
          const list = cmd.shuffle ? [...raw].sort(() => Math.random() - 0.5) : raw;
          if (list[0]) {
            void playTrack(list[0], list, { type: 'playlist', playlistId: pl.id, label: pl.name });
          }
        }
      } else if (cmd.type === 'open-app') {
        setWidgetOpen(true);
        if (cmd.expandPlaylist) setWidgetPlaylistExpanded(true);
      }
    });

    return () => {
      window.removeEventListener('kova-bg-recover', onBgRecover);
      window.removeEventListener('kova-bg-foreground', onBgForeground);
      window.removeEventListener('kova-bg-handoff-started', onBgHandoffStarted as EventListener);
      window.removeEventListener('kova-widget-state-sync', onWidgetStateSync as EventListener);
      window.removeEventListener('kova-widget-cycle-playlist', onWidgetCyclePlaylistEvent);
      window.removeEventListener('kova-media-play', onMediaPlay);
      window.removeEventListener('kova-media-pause', onMediaPause);
      window.removeEventListener('kova-media-play-pause', onMediaPlayPause);
      window.removeEventListener('kova-media-next', onMediaNext);
      window.removeEventListener('kova-media-prev', onMediaPrev);
      window.removeEventListener('kova-media-seek', onMediaSeek as EventListener);
      window.removeEventListener('kova-repeat-sync', onRepeatSync as EventListener);
      window.removeEventListener('kova-widget-open', onWidgetOpen as EventListener);
      window.removeEventListener('kova-widget-play-index', onWidgetPlayIndex as EventListener);
      window.removeEventListener('kova-widget-select-playlist', onWidgetSelectPlaylist as EventListener);
      window.removeEventListener('focus', onImmediateForegroundSync);
      document.removeEventListener('visibilitychange', onImmediateForegroundSync);
      unsubWidgetCmd();
    };
  }, [
    handleExplicitPlay,
    handleExplicitPause,
    handleTogglePlay,
    stepTrack,
    playTrack,
    handleToggleShuffle,
    handleSwitchTrackSource,
    handleCycleWidgetPlaylist,
    applyWidgetSyncSnapshot,
    updateRepeatPreference,
  ]);

  // Install / Add track into a playlist (defaults to XenoSong default set + auto-caches offline!)
  const handleInstallTrackToPlaylist = useCallback(
    async (track: Track, targetPlaylistId?: string) => {
      const targetPl =
        playlistsRef.current.find((p) => p.id === targetPlaylistId) ||
        playlistsRef.current.find((p) => p.isDefaultSet) ||
        playlistsRef.current[0];

      const cached = await cacheTrackAudioToVault(track);
      const addedTimestamp = new Date().toISOString();
      const installedTrack: Track = {
        ...track,
        addedAt: addedTimestamp,
        offlineCached: cached || track.offlineCached,
      };

      setTracks((prev) => {
        const exists = prev.some((t) => t.id === installedTrack.id);
        return exists
          ? prev.map((t) => (t.id === installedTrack.id ? installedTrack : t))
          : [installedTrack, ...prev];
      });

      if (targetPl) {
        const updatedPl: Playlist = {
          ...targetPl,
          trackIds: targetPl.trackIds.includes(installedTrack.id)
            ? targetPl.trackIds
            : [installedTrack.id, ...targetPl.trackIds],
          updatedAt: new Date().toISOString(),
        };
        setPlaylists((prev) => prev.map((p) => (p.id === updatedPl.id ? updatedPl : p)));
        if (cloudUser) {
          void saveTrackToCloud(cloudUser.uid, installedTrack);
          void savePlaylistToCloud(cloudUser.uid, updatedPl);
        }
        showToast(`Installed "${installedTrack.title}" into ${updatedPl.name} & Offline Vault.`);
      } else {
        if (cloudUser) void saveTrackToCloud(cloudUser.uid, installedTrack);
        showToast(`Added "${installedTrack.title}" to Offline Vault.`);
      }
    },
    [cacheTrackAudioToVault, cloudUser, showToast],
  );

  // Batch Download All Offline for XenoSong or any playlist (sequential so playback buffering stays smooth)
  const handleDownloadAllOffline = useCallback(
    async (list: Track[], playlistId?: string) => {
      if (list.length === 0) return;

      // Ensure already-cached tracks are tagged with this playlistId so disabling cache clears accurately
      if (playlistId) {
        const alreadyCached = list.filter((t) => t.offlineCached);
        for (const t of alreadyCached) {
          void touchOfflineAudioRecord(t.id, {
            playlistId,
            title: t.title,
            artist: t.artist,
          });
        }
      }

      const pending = list
        .filter((t) => !t.offlineCached)
        .sort((a, b) => (Date.parse(b.addedAt || '') || 0) - (Date.parse(a.addedAt || '') || 0));
      if (pending.length === 0) {
        showToast(`All ${list.length} songs are already downloaded offline!`);
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        showToast("You're offline — reconnect to download songs.");
        return;
      }
      if (batchDownloadActiveRef.current.playlistId) {
        if (playlistId && batchDownloadActiveRef.current.playlistId === playlistId) {
          return;
        }
        showToast('Another offline download is already running.');
        return;
      }

      ytdlpStatusRef.current = 'unknown';
      batchDownloadActiveRef.current = { playlistId: playlistId ?? '__batch__', cancelled: false };
      logBetaEvent(
        'OFFLINE',
        'batch_download_start',
        {
          playlistId: playlistId || null,
          pendingCount: pending.length,
          totalCount: list.length,
        },
        'action',
      );
      const playlistKey = playlistId ?? '__batch__';
      setFailedBatchTracksByPlaylist((prev) => ({ ...prev, [playlistKey]: [] }));
      setBatchDownload({ active: true, done: 0, total: pending.length, succeeded: 0, failed: 0 });
      let completed = 0;
      let succeeded = 0;
      let failed = 0;
      const remainingFailed: Track[] = [];

      try {
        const failedTracks: Track[] = [];
        const concurrency = Math.min(2, pending.length);
        let cursor = 0;

        const runWorker = async () => {
          while (!batchDownloadActiveRef.current.cancelled) {
            const idx = cursor;
            cursor += 1;
            if (idx >= pending.length) break;
            const track = pending[idx];
            if (idx > 0) await new Promise((r) => window.setTimeout(r, 180));
            if (batchDownloadActiveRef.current.cancelled) break;
            const ok = await cacheTrackAudioToVault(track, { playlistId, pinned: true });
            if (batchDownloadActiveRef.current.cancelled) break;
            if (ok) {
              completed += 1;
              succeeded += 1;
              setTracks((prev) =>
                prev.map((t) => (t.id === track.id ? { ...t, offlineCached: true } : t)),
              );
            } else {
              failedTracks.push(track);
              completed += 1;
              failed += 1;
            }
            setBatchDownload({
              active: true,
              done: completed,
              total: pending.length,
              succeeded,
              failed,
            });
          }
        };

        await Promise.all(Array.from({ length: concurrency }, () => runWorker()));

        // Second-pass retry for transient rate-limit / timeout failures
        if (!batchDownloadActiveRef.current.cancelled && failedTracks.length > 0 && failedTracks.length <= 25) {
          await new Promise((r) => window.setTimeout(r, 650));
          for (const track of failedTracks) {
            if (batchDownloadActiveRef.current.cancelled) {
              remainingFailed.push(track);
              continue;
            }
            const ok = await cacheTrackAudioToVault(track, { playlistId, pinned: true });
            if (ok) {
              succeeded += 1;
              failed = Math.max(0, failed - 1);
              setTracks((prev) =>
                prev.map((t) => (t.id === track.id ? { ...t, offlineCached: true } : t)),
              );
              setBatchDownload({
                active: true,
                done: completed,
                total: pending.length,
                succeeded,
                failed,
              });
            } else {
              remainingFailed.push(track);
            }
            await new Promise((r) => window.setTimeout(r, 300));
          }
        } else {
          remainingFailed.push(...failedTracks);
        }
        setFailedBatchTracksByPlaylist((prev) => ({ ...prev, [playlistKey]: remainingFailed }));
      } finally {
        const wasCancelled = batchDownloadActiveRef.current.cancelled;
        const ytdlpState = ytdlpStatusRef.current as 'unknown' | 'ok' | 'unavailable' | 'bot_blocked';
        batchDownloadActiveRef.current = { playlistId: null, cancelled: false };
        setBatchDownload(null);
        refreshOfflineVaultStats();
        logBetaEvent(
          'OFFLINE',
          'batch_download_complete',
          {
            playlistId: playlistId || null,
            wasCancelled,
            succeeded,
            failed,
            pendingTotal: pending.length,
            ytdlpState,
          },
          failed > 0 ? 'warn' : 'info',
        );
        if (!wasCancelled) {
          const hint =
            ytdlpState === 'unavailable'
              ? ' Install yt-dlp on the host to unlock YouTube-only tracks.'
              : ytdlpState === 'bot_blocked'
                ? ' YouTube requested cookies on this server IP (set YTDLP_COOKIES_PATH).'
                : '';
          if (succeeded === pending.length) {
            showToast(`Downloaded ${succeeded} songs to your Offline Vault!`);
          } else if (succeeded > 0) {
            showToast(
              `Saved ${succeeded} of ${pending.length} songs offline. ${failed} unavailable.${hint}`,
            );
          } else {
            showToast(`No direct downloadable streams were available right now.${hint}`);
          }
        }
      }
    },
    [cacheTrackAudioToVault, refreshOfflineVaultStats, showToast],
  );

  const handleTogglePlaylistCache = useCallback(
    async (playlist: Playlist, enabled: boolean) => {
      const updatedPl: Playlist = {
        ...playlist,
        cacheEnabled: enabled,
        updatedAt: new Date().toISOString(),
      };
      setPlaylists((prev) => prev.map((p) => (p.id === playlist.id ? updatedPl : p)));
      if (cloudUser) void savePlaylistToCloud(cloudUser.uid, updatedPl);

      if (enabled) {
        const trackMap = new Map(tracksRef.current.map((t) => [t.id, t]));
        const playlistTracks = playlist.trackIds
          .map((id) => trackMap.get(id))
          .filter((t): t is Track => Boolean(t));
        const uncachedCount = playlistTracks.filter((t) => !t.offlineCached).length;
        if (uncachedCount === 0) {
          showToast(
            playlistTracks.length > 0
              ? `Offline caching enabled — all ${playlistTracks.length} songs in "${playlist.name}" are already cached.`
              : `Offline caching enabled for "${playlist.name}".`,
          );
          return;
        }
        showToast(
          `Offline caching enabled — downloading ${uncachedCount} ${uncachedCount === 1 ? 'song' : 'songs'} from "${playlist.name}"...`,
        );
        void handleDownloadAllOffline(playlistTracks, playlist.id);
        return;
      }

      if (batchDownloadActiveRef.current.playlistId === playlist.id) {
        batchDownloadActiveRef.current.cancelled = true;
      }

      setPurgingCache(true);
      try {
        const protectedTrackIds = new Set<string>();
        for (const p of playlistsRef.current) {
          if (p.id !== playlist.id && p.cacheEnabled) {
            for (const tid of p.trackIds) protectedTrackIds.add(tid);
          }
        }
        const purged = await removeOfflineTracksForPlaylist(
          playlist.id,
          playlist.trackIds,
          protectedTrackIds,
        );
        await reconcileOfflineFlagsFromVault();
        showToast(
          purged > 0
            ? `Caching disabled for "${playlist.name}" · deleted ${purged} cached ${purged === 1 ? 'file' : 'files'}.`
            : `Caching disabled for "${playlist.name}".`,
        );
      } finally {
        setPurgingCache(false);
      }
    },
    [cloudUser, handleDownloadAllOffline, reconcileOfflineFlagsFromVault, showToast],
  );

  const handleToggleOffline = useCallback(
    async (track: Track) => {
      if (track.offlineCached) {
        await removeOfflineAudioBlob(track.id);
        refreshOfflineVaultStats();
        const updated = { ...track, offlineCached: false };
        setTracks((prev) => prev.map((t) => (t.id === track.id ? updated : t)));
        if (cloudUser) void saveTrackToCloud(cloudUser.uid, updated);
      } else {
        const ok = await cacheTrackAudioToVault(track);
        if (!ok) {
          showToast(`Could not save "${track.title}" offline right now.`);
          return;
        }
        const updated = { ...track, offlineCached: true };
        setTracks((prev) => prev.map((t) => (t.id === track.id ? updated : t)));
        refreshOfflineVaultStats();
        if (cloudUser) void saveTrackToCloud(cloudUser.uid, updated);
        showToast(`Saved "${track.title}" offline.`);
      }
    },
    [cacheTrackAudioToVault, cloudUser, refreshOfflineVaultStats, showToast],
  );

  const handleToggleLike = useCallback(
    (id: string) => {
      setTracks((prev) =>
        prev.map((t) => {
          if (t.id !== id) return t;
          const updated = { ...t, liked: !t.liked };
          if (cloudUser) void saveTrackToCloud(cloudUser.uid, updated);
          return updated;
        }),
      );
    },
    [cloudUser],
  );

  const handleSelectHeadphoneProfile = useCallback((profile: HeadphoneProfile) => {
    setHeadphoneProfile(profile);
    setEqBands(HEADPHONE_PROFILE_EQ[profile]);
    setEqEnabled(true);
  }, []);

  const handleSelectSleepTimer = useCallback((mode: SleepTimerMode) => {
    setSleepTimerMode(mode);
    if (mode === 'off' || mode === 'track_end') setSleepRemainingSec(null);
    else setSleepRemainingSec(Number(mode) * 60);
  }, []);

  const handleSaveCustomLrc = useCallback(
    (trackId: string, lrcText: string) => {
      setTracks((prev) =>
        prev.map((t) => {
          if (t.id !== trackId) return t;
          const updated = { ...t, lrcText };
          if (cloudUser) void saveTrackToCloud(cloudUser.uid, updated);
          return updated;
        }),
      );
      setLyricRawLrc(lrcText);
      setLyricLines(parseLrc(lrcText));
      setLyricSourceLabel('Custom LRC');
    },
    [cloudUser],
  );

  // Replay any widget playback snapshot captured during cold start once tracks/playlists hydrate
  useEffect(() => {
    const pending = pendingWidgetSyncRef.current;
    if (!pending) return;
    if (tracks.length === 0) return;
    applyWidgetSyncSnapshot(pending);
  }, [tracks, playlists, applyWidgetSyncSnapshot]);

  // Publish live cross-platform widget snapshot (Android native layer deduplicates metadata-only changes in widget-bridge)
  const lastWidgetMetaSigRef = useRef<string>('');
  useEffect(() => {
    if (daemonRef.current?.isHandedOffToNative()) {
      return;
    }
    if (pendingWidgetSyncRef.current || catalogLoading) {
      return;
    }
    const liveNativeSnap = getAndroidWidgetPlaybackSnapshot();
    if (liveNativeSnap?.headlessActive) {
      return;
    }
    const activePlId = queueSource.type === 'playlist' ? queueSource.playlistId : defaultPlaylist?.id || null;
    const engineYtId =
      currentTrack && engineRef.current?.getCurrentTrackId() === currentTrack.id
        ? engineRef.current.getActiveYouTubeVideoId()
        : null;
    const activeYtId =
      engineYtId || currentTrack?.youtubeVideoId || currentTrack?.youtubeVideoIds?.[0] || null;
    const actionSig = `${isPlaying ? 1 : 0}|${currentTrack?.id || ''}|${repeat}|${repeatCount}|${shuffle ? 1 : 0}|${activePlId || ''}`;
    const metaSig = `${theme}|${isBuffering ? 1 : 0}|${qualityMode}|${activeSourceLabel || ''}|${activeYtId || ''}|${playlists.length}|${tracks.length}|${activeQueue.length}|${userQueue.length}|${autoplayQueue.length}|${actionSig}|${activeLyricText}`;
    const hadPreviousSig = lastWidgetMetaSigRef.current !== '';
    const actionChanged = hadPreviousSig && !lastWidgetMetaSigRef.current.includes(`|${actionSig}|`);
    const metaChanged = metaSig !== lastWidgetMetaSigRef.current;
    const now = Date.now();
    if (!metaChanged) {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (now - lastWidgetPublishRef.current < 1000) return;
    }
    if (tracks.length === 0 && !currentTrack) {
      return;
    }
    lastWidgetMetaSigRef.current = metaSig;
    lastWidgetPublishRef.current = now;
    if (actionChanged) {
      lastAppPlaybackActionAtRef.current = now;
    }
    const isCollection =
      queueSource.type === 'playlist' || queueSource.type === 'album';
    const matchedPl =
      queueSource.type === 'playlist'
        ? playlists.find((p) => p.id === queueSource.playlistId) || defaultPlaylist
        : null;
    const trkById = new Map(tracks.map((t) => [t.id, t]));
    const fullCollectionTracks = matchedPl
      ? matchedPl.trackIds.map((id) => trkById.get(id)).filter((t): t is Track => Boolean(t))
      : activeQueue;
    const syncedSnapshotTracks = isCollection
      ? Array.from(new Map([...fullCollectionTracks, ...activeQueue, ...tracks].map((t) => [t.id, t])).values())
      : Array.from(
          new Map(
            [
              ...(currentTrack ? [currentTrack] : []),
              ...userQueue,
              ...autoplayQueue,
              ...activeQueue,
              ...tracks,
            ].map((t) => [t.id, t]),
          ).values(),
        );
    publishWidgetState(
      buildWidgetStateSnapshot({
        theme,
        isPlaying,
        isBuffering,
        currentTimeSec: currentTimeRef.current,
        durationSec: trackDurationSec || currentTrack?.durationSec || 0,
        qualityMode,
        activeLyric: activeLyricText,
        currentTrack,
        playlists,
        allTracks: syncedSnapshotTracks,
        activePlaylistId: activePlId ?? null,
        repeatMode: repeat,
        repeatCount,
        shuffle,
        activeSourceLabel,
        directUrlMap: directUrlByTrackIdRef.current,
        currentYouTubeVideoId: activeYtId,
        spectrum: engineRef.current?.getSpectrumLevels(14) || [],
      }),
    );
  }, [
    theme,
    isPlaying,
    isBuffering,
    trackDurationSec,
    qualityMode,
    repeat,
    repeatCount,
    shuffle,
    activeSourceLabel,
    activeLyricText,
    currentTrack,
    playlists,
    tracks,
    activeQueue,
    userQueue,
    autoplayQueue,
    queueSource,
    defaultPlaylist,
    catalogLoading,
  ]);

  const handlePlayInWidgetBackground = useCallback(() => {
    if (!currentTrack) {
      showToast('Select a song first to play it in the widget.');
      return;
    }
    const activePlId = queueSourceRef.current.type === 'playlist' ? queueSourceRef.current.playlistId : defaultPlaylist?.id || null;
    const mergedQueueTracks = Array.from(
      new Map(
        [
          ...(currentTrack ? [currentTrack] : []),
          ...userQueueRef.current,
          ...activeQueueRef.current,
          ...tracksRef.current,
        ].map((t) => [t.id, t]),
      ).values(),
    );
    const engineYtId =
      engineRef.current?.getCurrentTrackId() === currentTrack.id
        ? engineRef.current.getActiveYouTubeVideoId()
        : null;
    const activeYtId =
      engineYtId || currentTrack.youtubeVideoId || currentTrack.youtubeVideoIds?.[0] || null;
    const snap = buildWidgetStateSnapshot({
      theme: themeRef.current,
      isPlaying: true,
      isBuffering: false,
      currentTimeSec: engineRef.current?.getCurrentTime() ?? currentTimeRef.current,
      durationSec: trackDurationSec || currentTrack.durationSec || 0,
      qualityMode: qualityModeRef.current,
      activeLyric: activeLyricText,
      currentTrack,
      playlists: playlistsRef.current,
      allTracks: mergedQueueTracks,
      activePlaylistId: activePlId ?? null,
      repeatMode: repeatRef.current,
      repeatCount: repeatCountRef.current,
      shuffle: shuffleRef.current,
      activeSourceLabel,
      directUrlMap: directUrlByTrackIdRef.current,
      currentYouTubeVideoId: activeYtId,
      spectrum: engineRef.current?.getSpectrumLevels(14) || [],
    });
    lastAppPlaybackActionAtRef.current = Date.now();
    publishWidgetState(snap);

    const handedOffAndroid = handoffPlaybackToAndroidWidget(snap);
    logBetaEvent(
      'WIDGET',
      'play_in_widget_background_trigger',
      {
        trackId: currentTrack.id,
        title: currentTrack.title,
        handedOffAndroid,
        queueLength: snap.tracks.length,
        hasDirectUrl: Boolean(snap.currentTrack?.directUrl),
        hasYoutubeVideoId: Boolean(snap.currentTrack?.youtubeVideoId),
      },
      'action',
    );
    if (handedOffAndroid) {
      // Cancel any pending 3s ACTION_BG_STOP and guard daemon/publish effects BEFORE pausing WebView outputs.
      daemonRef.current?.markHandedOffToNative(currentTrack.id);
      engineRef.current?.pauseForNativeHandoff();
      showToast(`Playing "${currentTrack.title}" & queue in background widget.`);
      return;
    }

    const desktop = getWidgetElectronBridge();
    if (desktop?.openWidgetWindow) {
      void desktop.openWidgetWindow(true).catch(() => {});
      showToast(`Handed "${currentTrack.title}" & queue to desktop widget.`);
      return;
    }

    setWidgetOpen(true);
    setWidgetPlaylistExpanded(true);
    showToast(`Widget opened with "${currentTrack.title}" & active queue.`);
  }, [
    currentTrack,
    defaultPlaylist?.id,
    trackDurationSec,
    activeLyricText,
    activeSourceLabel,
    showToast,
  ]);

  const handlePopOutDocumentPip = useCallback(async () => {
    const desktop = getWidgetElectronBridge();
    if (desktop?.openWidgetWindow) {
      await desktop.openWidgetWindow(widgetPlaylistExpanded).catch(() => {});
      return;
    }

    const docPip = (window as unknown as {
      documentPictureInPicture?: { requestWindow: (opts: { width: number; height: number }) => Promise<Window> };
    }).documentPictureInPicture;
    if (!docPip || !currentTrack) {
      setWidgetOpen(true);
      setWidgetPlaylistExpanded(true);
      showToast('Floating widget ready. On Linux/Windows desktop app or Android APK, pop out onto your home screen.');
      return;
    }
    try {
      const pipWin = await docPip.requestWindow({ width: 360, height: 170 });
      pipWin.document.body.style.cssText =
        'margin:0;background:#111117;color:#eeede6;font-family:system-ui,-apple-system,sans-serif;padding:14px;display:flex;flex-direction:column;justify-content:space-between;height:100vh;box-sizing:border-box;border-radius:20px;';
      const top = pipWin.document.createElement('div');
      top.textContent = `${currentTrack.title} — ${currentTrack.artist}`;
      top.style.cssText = 'font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
      const row = pipWin.document.createElement('div');
      row.style.cssText = 'display:flex;gap:8px;margin-top:10px;';
      const makeBtn = (label: string, onClick: () => void, accent = false) => {
        const b = pipWin.document.createElement('button');
        b.textContent = label;
        b.style.cssText = `flex:1;padding:9px;border:1px solid rgba(255,255,255,0.14);border-radius:12px;background:${accent ? '#ff6200' : 'rgba(255,255,255,0.08)'};color:${accent ? '#050505' : '#eeede6'};font-weight:700;cursor:pointer;`;
        b.onclick = onClick;
        return b;
      };
      row.append(
        makeBtn('Prev', () => stepTrack(-1)),
        makeBtn(isPlaying ? 'Pause' : 'Play', () => void handleTogglePlay(), true),
        makeBtn('Next', () => stepTrack(1)),
      );
      pipWin.document.body.append(top, row);
    } catch {
      /* fallback */
    }
  }, [currentTrack, handleTogglePlay, isPlaying, stepTrack, widgetPlaylistExpanded]);

  const defaultPlaylistTracks = useMemo(() => {
    if (!defaultPlaylist) return tracks;
    const map = new Map(tracks.map((t) => [t.id, t]));
    return defaultPlaylist.trackIds.map((id) => map.get(id)).filter((t): t is Track => Boolean(t));
  }, [defaultPlaylist, tracks]);

  const selectedPlaylistTracks = useMemo(() => {
    if (!selectedPlaylist) return [];
    const map = new Map(tracks.map((t) => [t.id, t]));
    return selectedPlaylist.trackIds.map((id) => map.get(id)).filter((t): t is Track => Boolean(t));
  }, [selectedPlaylist, tracks]);

  // Track IDs currently saved in ANY playlist (so new/playing songs outside playlists offer Add to Playlist)
  const playlistTrackIdSet = useMemo(() => {
    const ids = new Set<string>();
    for (const pl of playlists) {
      for (const tid of pl.trackIds) ids.add(tid);
    }
    return ids;
  }, [playlists]);

  const isCurrentTrackInPlaylist = currentTrack ? playlistTrackIdSet.has(currentTrack.id) : true;

  const effectiveQueue = useMemo(() => {
    const base =
      activeQueue.length > 0
        ? activeQueue
        : defaultPlaylistTracks.length > 0
          ? defaultPlaylistTracks
          : tracks;

    const cleanLabel = (queueSource.label || '').replace(/\s*·\s*Shuffled$/i, '').trim().toLowerCase();
    const sourcePlaylistId =
      queueSource.type === 'playlist' ? queueSource.playlistId : undefined;
    const matchedPlaylist = sourcePlaylistId
      ? playlists.find((pl) => pl.id === sourcePlaylistId)
      : queueSource.type === 'playlist'
        ? playlists.find((pl) => pl.name.trim().toLowerCase() === cleanLabel) ||
          (currentTrackId ? playlists.find((pl) => pl.trackIds.includes(currentTrackId)) : undefined) ||
          defaultPlaylist
        : base.length === 40 && currentTrackId
          ? playlists.find((pl) => pl.trackIds.length > 40 && pl.trackIds.includes(currentTrackId))
          : undefined;

    if (!matchedPlaylist || matchedPlaylist.trackIds.length === 0) return base;
    if (base.length >= matchedPlaylist.trackIds.length) return base;

    // Expand truncated (e.g., previously persisted 40-song) snapshots back to the FULL playlist
    const trackById = new Map(tracks.map((t) => [t.id, t]));
    const fullPlaylist = matchedPlaylist.trackIds
      .map((id) => trackById.get(id))
      .filter((t): t is Track => Boolean(t));
    if (fullPlaylist.length <= base.length) return base;

    const baseIds = new Set(base.map((t) => t.id));
    const missing = fullPlaylist.filter((t) => !baseIds.has(t.id));
    if (missing.length === 0) return base;
    // Preserve full playlist order when not shuffled; otherwise keep current order and append missing
    if (/shuffled/i.test(queueSource.label || '')) {
      return [...base, ...missing];
    }
    return fullPlaylist;
  }, [activeQueue, defaultPlaylistTracks, tracks, queueSource, playlists, defaultPlaylist, currentTrackId]);

  const upcomingContextTracks = useMemo(
    () => getUpcomingFromContext(effectiveQueue, currentTrackId, userQueue),
    [effectiveQueue, currentTrackId, userQueue],
  );

  const earlierContextTracks = useMemo(
    () => getEarlierFromContext(effectiveQueue, currentTrackId, userQueue),
    [effectiveQueue, currentTrackId, userQueue],
  );

  const isCollectionQueueContext =
    queueSource.type === 'playlist' || queueSource.type === 'album';
  const syncedQueueLabel = useMemo(() => {
    if (!isCollectionQueueContext) return 'Matching Songs';
    const clean = (queueSource.label || '').replace(/\s*·\s*Shuffled$/i, '').trim();
    return clean || (queueSource.type === 'album' ? 'Album' : 'Playlist');
  }, [isCollectionQueueContext, queueSource.label, queueSource.type]);

  const syncedQueueTracks = useMemo<Track[]>(() => {
    const out: Track[] = [];
    const seen = new Set<string>();
    const push = (t: Track | null | undefined) => {
      if (!t || seen.has(t.id)) return;
      seen.add(t.id);
      out.push(t);
    };
    if (isCollectionQueueContext) {
      for (const t of earlierContextTracks) push(t);
      push(currentTrack);
      for (const t of userQueue) push(t);
      for (const t of upcomingContextTracks) push(t);
    } else {
      push(currentTrack);
      for (const t of userQueue) push(t);
      for (const t of autoplayQueue) push(t);
      if (out.length <= 1) {
        for (const t of upcomingContextTracks) push(t);
      }
    }
    return out;
  }, [
    isCollectionQueueContext,
    earlierContextTracks,
    currentTrack,
    userQueue,
    upcomingContextTracks,
    autoplayQueue,
  ]);

  const handleAddToUserQueue = useCallback(
    (track: Track) => {
      const next = enqueueTrackLater(userQueueRef.current, track);
      userQueueRef.current = next;
      setUserQueue(next);
      persistLastPlayback({ syncCloudNow: true });
      showToast(`Added "${track.title}" to Queue`);
    },
    [persistLastPlayback, showToast],
  );

  const handlePlayFromUserQueue = useCallback(
    (track: Track) => {
      const nextQueue = removeTrackFromQueue(userQueueRef.current, track.id);
      userQueueRef.current = nextQueue;
      setUserQueue(nextQueue);
      setTracks((prev) => (prev.some((t) => t.id === track.id) ? prev : [...prev, track]));
      setCurrentTrackId(track.id);
      currentTrackIdRef.current = track.id;
      setCurrentTime(0);
      currentTimeRef.current = 0;
      setTrackDurationSec(track.durationSec);
      setActiveSourceLabel(null);
      setIsPlaying(true);
      recordListeningEvent(track);
      persistLastPlayback({ track, currentTime: 0, durationSec: track.durationSec, syncCloudNow: true, isPlayingOverride: true });
      clearNativeHandoffAndStopHeadless();
      void engineRef.current?.loadTrack(track, true);
    },
    [clearNativeHandoffAndStopHeadless, persistLastPlayback, recordListeningEvent],
  );

  const handleRemoveFromUserQueue = useCallback(
    (trackId: string) => {
      const next = removeTrackFromQueue(userQueueRef.current, trackId);
      userQueueRef.current = next;
      setUserQueue(next);
      persistLastPlayback({ syncCloudNow: true });
    },
    [persistLastPlayback],
  );

  const handleReorderUserQueue = useCallback(
    (fromIndex: number, toIndex: number) => {
      const next = reorderQueueItem(userQueueRef.current, fromIndex, toIndex);
      userQueueRef.current = next;
      setUserQueue(next);
      persistLastPlayback({ syncCloudNow: true });
    },
    [persistLastPlayback],
  );

  const handleClearUserQueue = useCallback(() => {
    userQueueRef.current = [];
    setUserQueue([]);
    persistLastPlayback({ syncCloudNow: true });
    showToast('Cleared priority queue');
  }, [persistLastPlayback, showToast]);

  const handleRemoveFromContextQueue = useCallback(
    (trackId: string) => {
      const base = activeQueueRef.current.length > 0 ? activeQueueRef.current : effectiveQueue;
      const next = removeTrackFromQueue(base, trackId);
      activeQueueRef.current = next;
      setActiveQueue(next);
      persistLastPlayback({ syncCloudNow: true });
    },
    [effectiveQueue, persistLastPlayback],
  );

  const handleReorderContextQueue = useCallback(
    (fromUpcomingIdx: number, toUpcomingIdx: number) => {
      const base = activeQueueRef.current.length > 0 ? [...activeQueueRef.current] : [...effectiveQueue];
      const curIdx = currentTrackId ? base.findIndex((t) => t.id === currentTrackId) : -1;
      const prefix = curIdx >= 0 ? base.slice(0, curIdx + 1) : [];
      const rest = curIdx >= 0 ? base.slice(curIdx + 1) : base;
      const reorderedRest = reorderQueueItem(rest, fromUpcomingIdx, toUpcomingIdx);
      const next = [...prefix, ...reorderedRest];
      activeQueueRef.current = next;
      setActiveQueue(next);
      persistLastPlayback({ syncCloudNow: true });
    },
    [currentTrackId, effectiveQueue, persistLastPlayback],
  );

  const handleSelectQueueTrack = useCallback(
    async (track: Track) => {
      const baseQueue = activeQueueRef.current.length > 0 ? activeQueueRef.current : effectiveQueue;
      const existsInCurrentQueue = baseQueue.some((t) => t.id === track.id);
      if (!existsInCurrentQueue) {
        await playTrack(track);
        return;
      }

      const preservedQueue = selectTrackInExistingQueue(baseQueue, track);
      if (activeQueueRef.current.length === 0 || activeQueueRef.current !== preservedQueue) {
        activeQueueRef.current = preservedQueue;
        setActiveQueue(preservedQueue);
      }

      setTracks((prev) => (prev.some((t) => t.id === track.id) ? prev : [track, ...prev]));
      setCurrentTrackId(track.id);
      currentTrackIdRef.current = track.id;
      setCurrentTime(0);
      currentTimeRef.current = 0;
      setTrackDurationSec(track.durationSec);
      setActiveSourceLabel(null);
      setIsPlaying(true);
      recordListeningEvent(track);
      persistLastPlayback({ track, currentTime: 0, durationSec: track.durationSec, syncCloudNow: true, isPlayingOverride: true });

      if (engineRef.current) {
        clearNativeHandoffAndStopHeadless();
        await engineRef.current.loadTrack(track, true);
        const idx = preservedQueue.findIndex((t) => t.id === track.id);
        const upcoming = idx >= 0 && preservedQueue[idx + 1] ? preservedQueue[idx + 1] : null;
        if (upcoming) void engineRef.current.prefetchTrack(upcoming);
      }
    },
    [clearNativeHandoffAndStopHeadless, effectiveQueue, persistLastPlayback, playTrack, recordListeningEvent],
  );

  const handleOpenQueue = useCallback(() => {
    setDockOpen(true);
    setDockTab('now_playing');
    setQueueScrollTick((n) => n + 1);
  }, []);

  const initAutoplayDoneRef = useRef(false);
  useEffect(() => {
    if (initAutoplayDoneRef.current) return;
    if (!defaultPlaylist || defaultPlaylistTracks.length === 0) return;
    initAutoplayDoneRef.current = true;
    if (queueSourceRef.current.type === 'general') {
      const defSource: QueueSourceInfo = {
        type: 'playlist',
        playlistId: defaultPlaylist.id,
        label: `Playing from ${defaultPlaylist.name}`,
      };
      setQueueSource(defSource);
      queueSourceRef.current = defSource;
    }
    void requestSmartAutoplay(
      defaultPlaylistTracks,
      defaultPlaylistTracks.map((t) => t.id),
    );
  }, [defaultPlaylist, defaultPlaylistTracks, requestSmartAutoplay]);

  const handleCreatePlaylist = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const now = new Date().toISOString();
      const pl: Playlist = {
        id: `pl-user-${Date.now().toString(36)}`,
        name: trimmed,
        description: 'Custom KOVA Studio Playlist',
        coverUrl: currentTrack?.coverUrl || defaultPlaylist?.coverUrl,
        trackIds: currentTrack ? [currentTrack.id] : [],
        createdAt: now,
        updatedAt: now,
      };
      setPlaylists((prev) => [...prev, pl]);
      setActivePlaylistId(pl.id);
      setActiveNav('playlists');
      if (cloudUser) void savePlaylistToCloud(cloudUser.uid, pl);
      showToast(`Created playlist "${trimmed}".`);
    },
    [cloudUser, currentTrack, defaultPlaylist?.coverUrl, showToast],
  );

  const handleCreatePlaylistWithTrack = useCallback(
    (name: string, track: Track) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const now = new Date().toISOString();
      const stampedTrack: Track = { ...track, addedAt: now };
      const pl: Playlist = {
        id: `pl-user-${Date.now().toString(36)}`,
        name: trimmed,
        description: 'Custom KOVA Studio Playlist',
        coverUrl: stampedTrack.coverUrl,
        trackIds: [stampedTrack.id],
        createdAt: now,
        updatedAt: now,
      };
      setTracks((prev) => (prev.some((t) => t.id === stampedTrack.id) ? prev : [stampedTrack, ...prev]));
      setPlaylists((prev) => [...prev, pl]);
      if (cloudUser) {
        void saveTrackToCloud(cloudUser.uid, stampedTrack);
        void savePlaylistToCloud(cloudUser.uid, pl);
      }
      showToast(`Created "${trimmed}" and added "${stampedTrack.title}".`);
    },
    [cloudUser, showToast],
  );

  const handlePlayPlaylistById = useCallback(
    (playlistId: string) => {
      const pl = playlistsRef.current.find((p) => p.id === playlistId);
      if (!pl) return;
      const map = new Map(tracksRef.current.map((t) => [t.id, t]));
      const plTracks = pl.trackIds.map((id) => map.get(id)).filter((t): t is Track => Boolean(t));
      if (plTracks.length > 0) {
        void playTrack(plTracks[0], plTracks, {
          type: 'playlist',
          playlistId: pl.id,
          label: `Playing from ${pl.name}`,
        });
      }
    },
    [playTrack],
  );

  const enrichMixTracks = useCallback(
    async (mix: HomeMixCard, options?: { force?: boolean }) => {
      const existing = mixTracksCache[mix.id] || mix.seedTracks;
      if (!options?.force && existing.length >= 16) return;
      setMixLoadingId(mix.id);
      try {
        // Exclude tracks currently belonging to OTHER mixes so refreshed mixes stay genuinely distinct
        const otherKeys = new Set<string>();
        const otherIds: string[] = [];
        for (const card of homeMixCards) {
          if (card.id === mix.id) continue;
          const list = mixTracksCache[card.id] || card.seedTracks;
          for (const t of list) {
            otherIds.push(t.id);
            otherKeys.add(getTrackDedupeKey(t));
          }
        }
        const offset = options?.force ? Math.floor(Math.random() * 24) : 0;
        const res = await fetch('/api/recommendations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            playlistTracks: options?.force ? [] : existing.slice(0, 6),
            listeningHistory: listeningEventsRef.current.slice(0, 30),
            likedTracks: tracksRef.current.filter((t) => t.liked).slice(0, 20),
            excludeTrackIds: otherIds.slice(0, 120),
            excludeKeys: Array.from(otherKeys).slice(0, 120),
            mode: mix.mode,
            seedQuery: mix.seedQuery,
            offset,
            limit: 20,
          }),
        });
        let incoming: Track[] = [];
        if (res.ok) {
          const data = (await res.json()) as { recommendations?: Track[]; tracks?: Track[] };
          incoming = Array.isArray(data.recommendations)
            ? data.recommendations
            : Array.isArray(data.tracks)
              ? data.tracks
              : [];
        }
        if (incoming.length < 6) {
          const fallbackRes = await fetch(
            `/api/catalog?category=discover&vibe=${encodeURIComponent(mix.seedQuery)}&offset=${offset}&limit=24`,
          );
          if (fallbackRes.ok) {
            const fb = (await fallbackRes.json()) as { tracks?: Track[] };
            if (Array.isArray(fb.tracks)) {
              incoming = mergeUniqueTracks(incoming, fb.tracks);
            }
          }
        }
        const distinctIncoming = incoming.filter((t) => !otherKeys.has(getTrackDedupeKey(t)));
        const nextList = options?.force
          ? mergeUniqueTracks(distinctIncoming, incoming, existing).slice(0, 24)
          : mergeUniqueTracks(existing, distinctIncoming, incoming).slice(0, 24);
        if (nextList.length > 0) {
          setMixTracksCache((prev) => ({ ...prev, [mix.id]: nextList }));
        }
      } catch {
        // Keep existing local distinct tracks smoothly if live enrichment is temporarily unreachable
      } finally {
        setMixLoadingId((cur) => (cur === mix.id ? null : cur));
      }
    },
    [homeMixCards, mixTracksCache],
  );

  const handleOpenMix = useCallback(
    (mix: HomeMixCard) => {
      setSelectedMixId(mix.id);
      setActiveNav('home');
      setSearchQuery('');
      setMobileSearchOpen(false);
      void enrichMixTracks(mix, { force: false });
    },
    [enrichMixTracks],
  );

  const handleStartHomeMix = useCallback(
    async (mix: HomeMixCard, tracksOverride?: Track[], shouldShuffle = false) => {
      remixSeedRef.current = mix.seedQuery;
      remixPageRef.current = 0;
      const modeType = mix.mode === 'remix' ? 'remix' : 'endless_mix';
      const baseList =
        tracksOverride && tracksOverride.length > 0
          ? tracksOverride
          : mixTracksCache[mix.id] || mix.seedTracks;
      if (baseList.length > 0) {
        const listToPlay = shouldShuffle
          ? [...baseList].sort(() => Math.random() - 0.5)
          : baseList;
        void playTrack(listToPlay[0], listToPlay, {
          type: modeType,
          label: mix.title,
        });
        void loadMoreInfiniteMixBatch(mix.mode);
        return;
      }
      showToast(`Starting ${mix.title}...`);
      const fetched = await loadMoreInfiniteMixBatch(mix.mode);
      if (fetched[0]) {
        void playTrack(fetched[0], fetched, {
          type: modeType,
          label: mix.title,
        });
      }
    },
    [playTrack, loadMoreInfiniteMixBatch, mixTracksCache, showToast],
  );

  const inPlaylistDetail = activeNav === 'playlists' && Boolean(selectedPlaylist);
  const inMixDetail = activeNav === 'home' && Boolean(selectedMix);

  return (
    <div
      data-skin={uiSkin}
      data-mood={moodTheme}
      data-season={activeSeason ?? 'none'}
      className="relative h-dvh w-full flex flex-col bg-[var(--kova-bg)] text-[var(--kova-text)] overflow-hidden"
    >
      {/* Dynamic Frosted-Glass Seasonal & Skin Ambient Backdrop + Three.js Layer */}
      <KovaAmbientBackdrop
        season={activeSeason}
        theme={theme}
        skinId={uiSkin}
        coverUrl={currentTrack?.coverUrl}
        paused={mobileSheetOpen}
      />

      {/* Lightweight app-wide scroll-aware decipher reveal engine */}
      <GlobalDecipherEngine />

      {/* Main Consumer Frosted-Glass Shell */}
      <div className="relative z-10 flex-1 flex min-h-0 overflow-hidden">
        {/* Left Glass Navigation Rail */}
        <Sidebar
          activeNav={activeNav}
          onSelectNav={(nav) => {
            setActiveNav(nav);
            if (nav === 'playlists') setActivePlaylistId(null);
            if (nav === 'home') setSelectedMixId(null);
            setSearchQuery('');
          }}
          playlists={playlists}
          activePlaylistId={activePlaylistId}
          onSelectPlaylist={(id) => {
            setActivePlaylistId(id);
            setActiveNav('playlists');
            setSearchQuery('');
          }}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          cloudUserName={cloudUser ? cloudUser.displayName || 'Synced' : null}
          hideAppsNav={hideAppsInSidebar}
          logoAnimated={!batteryDataSaver}
          canInstallPwa={Boolean(pwaPrompt)}
          onInstallPwa={() => {
            if (!pwaPrompt) return;
            void pwaPrompt.prompt();
            setPwaPrompt(null);
          }}
        />

        {/* Center Fluid Stage */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Cohesive Matte Obsidian Header (Desktop & Mobile) */}
          <header
            className="relative h-[62px] lg:h-[58px] px-4 sm:px-6 border-b border-black/[0.07] dark:border-white/[0.10] bg-white/60 dark:bg-black/35 backdrop-blur-2xl flex items-center justify-between gap-3 shrink-0 z-30"
          >
            {/* Left Circular Matte Button -> Sleek Animated Menu Box (Login, User Insights, Account, Quick Nav) */}
            <div ref={topNavMenuRef} className="relative flex items-center shrink-0">
              <button
                type="button"
                data-testid="topbar-menu-btn"
                onClick={() => setTopNavMenuOpen((o) => !o)}
                aria-expanded={topNavMenuOpen}
                aria-haspopup="menu"
                aria-label={topNavMenuOpen ? 'Close menu' : 'Open KOVA menu'}
                className={`relative w-10 h-10 rounded-full flex items-center justify-center border transition active:scale-95 cursor-pointer ${
                  topNavMenuOpen
                    ? 'border-[var(--kova-signal)]/60 bg-[var(--kova-signal)]/14 text-[var(--kova-signal)]'
                    : 'border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] text-[var(--kova-text)] hover:border-[var(--kova-glass-border-hover)]'
                }`}
              >
                <WinterSnowCap season={activeSeason} variant="circle" />
                {topNavMenuOpen ? (
                  <X className="w-[18px] h-[18px]" />
                ) : (
                  <svg viewBox="0 0 24 24" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="4" y="6.5" width="16" height="4.2" rx="2.1" />
                    <rect x="4" y="13.3" width="16" height="4.2" rx="2.1" />
                  </svg>
                )}
              </button>
            </div>

            {/* Creative KOVA Brand Lockup: Restored Original Animated KovaLogo (Poseidon Trident / Bird / Infinity Loop) + Editorial Serif Wordmark */}
            <button
              type="button"
              onClick={() => {
                setActiveNav('home');
                setSelectedMixId(null);
                setSearchQuery('');
              }}
              className="lg:hidden flex items-center justify-center gap-2 cursor-pointer min-h-[42px] group shrink-0"
              aria-label="KOVA Home"
            >
              <KovaLogo size={20} animated={!batteryDataSaver} className="text-[var(--kova-text)]" />
              <span
                data-testid="mobile-brand-wordmark"
                className="relative inline-flex items-baseline gap-0.5 leading-none"
              >
                <span className="font-editorial italic text-[26px] sm:text-[28px] tracking-[-0.03em] text-[var(--kova-text)] font-medium">
                  Ko
                </span>
                <span className="font-editorial text-[24px] sm:text-[26px] tracking-[0.06em] uppercase text-[var(--kova-text)] font-normal">
                  va
                </span>
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full bg-[var(--kova-signal)] ml-0.5 -translate-y-3 shrink-0"
                />
              </span>
            </button>

            {/* Desktop Pill Search Bar */}
            <div className="hidden lg:flex items-center gap-3 min-w-0 flex-1 max-w-md mx-2">
              {!inPlaylistDetail && !inMixDetail && (
                <div className="relative flex-1">
                  <WinterSnowCap season={activeSeason} variant="bar" />
                  <Search className="w-4 h-4 text-[var(--kova-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    data-testid="library-search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search songs, artists, or podcasts"
                    aria-label="Search live music catalog"
                    className="w-full h-9 pl-10 pr-8 rounded-full bg-[var(--kova-surface)] border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)]/60 outline-none text-xs text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] transition"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear global search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--kova-muted)] hover:text-[var(--kova-text)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Right Controls: Sync (desktop) + Clean Music2 Button expanding Now Playing Pill Bar */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void syncDefaultSpotifyPlaylist(false)}
                disabled={syncingLive}
                title="Refresh XenoSong playlist"
                className="hidden sm:inline-flex relative h-8.5 px-3.5 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:bg-[var(--kova-surface-alt)] text-xs font-medium text-[var(--kova-text)] items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[var(--kova-signal)] ${syncingLive ? 'animate-spin' : ''}`} />
                Sync
              </button>

              <HeaderMorphPlayer
                open={headerPlayerExpanded}
                onOpenChange={(next) => {
                  setHeaderPlayerExpanded(next);
                  if (next) {
                    mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                }}
                currentTrack={currentTrack}
                isPlaying={isPlaying}
                isBuffering={isBuffering}
                currentTime={currentTime}
                durationSec={trackDurationSec || currentTrack?.durationSec || 0}
                shuffle={shuffle}
                repeat={repeat}
                repeatCount={repeatCount}
                repeatsDone={repeatsDone}
                userQueue={userQueue}
                upcomingContextTracks={upcomingContextTracks}
                earlierContextTracks={earlierContextTracks}
                queueSource={queueSource}
                smartAutoplayTracks={autoplayQueue}
                getWaveFrame={getWaveFrame}
                getSpectrum={getSpectrum}
                onTogglePlay={() => void handleTogglePlay()}
                onStartPlayback={() => {
                  if (defaultPlaylistTracks[0]) {
                    void playTrack(defaultPlaylistTracks[0], defaultPlaylistTracks);
                  } else if (homeHub.latestReleases[0]) {
                    void playTrack(homeHub.latestReleases[0], homeHub.latestReleases);
                  }
                }}
                onPrev={() => stepTrack(-1)}
                onNext={() => stepTrack(1)}
                onSeek={(sec) => {
                  engineRef.current?.seek(sec);
                  setCurrentTime(sec);
                  persistLastPlayback({ currentTime: sec, syncCloudNow: true });
                }}
                onToggleLike={handleToggleLike}
                onToggleShuffle={handleToggleShuffle}
                onSetRepeat={(mode, count) => updateRepeatPreference(mode, count)}
                onSelectQueueTrack={(entry) =>
                  entry.source === 'user'
                    ? handlePlayFromUserQueue(entry.track)
                    : void handleSelectQueueTrack(entry.track)
                }
                onRemoveQueueTrack={(entry) =>
                  entry.source === 'user'
                    ? handleRemoveFromUserQueue(entry.track.id)
                    : handleRemoveFromContextQueue(entry.track.id)
                }
                onExpandFullSheet={() => setMobileSheetOpen(true)}
                dockContainer={morphSlotEl}
              />
            </div>
          </header>

          {/* Mobile Settings Sub-Tab Switcher (Albums & All Songs live under Playlists) */}
          {(['settings', 'signin', 'platforms', 'harvest', 'sync', 'creator'] as NavSection[]).includes(activeNav) && (
            <div className="lg:hidden px-3.5 py-2 border-b border-[var(--kova-line)] bg-[var(--kova-surface)]/80 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
              {(
                [
                  ['settings', 'Settings'],
                  ['signin', 'Sign In'],
                  ...(hideAppsInSettings ? [] : ([['platforms', 'Apps']] as Array<[NavSection, string]>)),
                  ['harvest', 'Services'],
                  ['sync', 'Cloud'],
                  ['creator', 'xeno'],
                ] as Array<[NavSection, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveNav(id)}
                  className={`h-8 px-3 rounded-xl font-mono text-[10px] uppercase whitespace-nowrap transition cursor-pointer shrink-0 ${
                    activeNav === id
                      ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)] font-semibold'
                      : 'bg-[var(--kova-surface-alt)] text-[var(--kova-muted)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {/* Toast Feedback Bar */}
          {toast && (
            <div className="px-4 sm:px-6 py-2 bg-[var(--kova-signal)]/15 border-b border-[var(--kova-signal)]/30 font-mono text-xs text-[var(--kova-signal-text)] flex items-center justify-between gap-2">
              <span className="truncate">{toast}</span>
              <button type="button" onClick={() => setToast(null)} className="text-[10px] uppercase cursor-pointer shrink-0">
                Dismiss
              </button>
            </div>
          )}

          {/* Scrollable Main Content Viewport (with mobile thumb-zone bottom clearance) */}
          <main ref={mainScrollRef} className="flex-1 overflow-y-auto overflow-x-hidden px-4 sm:px-6 lg:px-8 pt-5 pb-40 lg:py-6">
            {/* In-flow non-fixed mini player dock — sits above the hero banner and scrolls naturally with the page */}
            <div ref={setMorphSlotEl} className="w-full" />

            {/* Redesigned Global Search Studio View */}
            {searchQuery.trim() ? (
              <SearchStudioView
                query={searchQuery}
                onChangeQuery={setSearchQuery}
                mode={searchMode}
                onModeChange={setSearchMode}
                loading={searchingGlobal}
                tracks={searchResults}
                artists={searchArtists}
                albums={searchAlbums}
                currentTrackId={currentTrackId}
                isPlaying={isPlaying}
                playlistTrackIdSet={playlistTrackIdSet}
                onPlayTrack={(t, q) => void playTrack(t, q)}
                onAddToQueue={handleAddToUserQueue}
                onOpenAddToPlaylist={(t) => setAddToPlaylistTrack(t)}
                onSelectArtist={(artist) => void openArtistPage(artist)}
                onSelectAlbum={(album) => void handlePlayLiveAlbum(album)}
              />
            ) : activeNav === 'artist' ? (
              /* DEDICATED SYNCED INDIVIDUAL ARTIST PAGE */
              <ArtistDetailView
                artistName={selectedArtist?.name || artistPageData?.artist.name || 'Artist'}
                coArtists={selectedArtist?.coArtists}
                data={artistPageData}
                loading={artistPageLoading}
                currentTrackId={currentTrackId}
                isPlaying={isPlaying}
                qualityMode={qualityMode}
                playlistTrackIdSet={playlistTrackIdSet}
                onBack={() => setActiveNav(prevNavBeforeArtist === 'artist' ? 'home' : prevNavBeforeArtist)}
                onRefreshSync={() => {
                  if (selectedArtist?.name) {
                    void openArtistPage({ name: selectedArtist.name, id: selectedArtist.id } as ArtistProfile, true);
                  }
                }}
                onPlayTrack={(t, q, label) =>
                  void playTrack(t, q, { type: 'artist', label: label || selectedArtist?.name || 'Artist' })
                }
                onPlayAll={(list, shuf) => {
                  if (list.length === 0) return;
                  setShuffle(shuf);
                  const first = shuf ? list[Math.floor(Math.random() * list.length)] : list[0];
                  void playTrack(first, list, {
                    type: 'artist',
                    label: artistPageData?.artist.name || selectedArtist?.name || 'Artist',
                  });
                }}
                onPlayAlbum={(al) => void handlePlayLiveAlbum(al)}
                onOpenArtist={(rel) => void openArtistPage(rel)}
                onAddToPlaylist={(t) => setAddToPlaylistTrack(t)}
                theme={theme}
              />
            ) : activeNav === 'home' && selectedMix ? (
              <MixDetailView
                mix={selectedMix}
                tracks={mixTracksCache[selectedMix.id] || selectedMix.seedTracks}
                loading={mixLoadingId === selectedMix.id}
                currentTrackId={currentTrackId}
                isPlaying={isPlaying}
                onBack={() => setSelectedMixId(null)}
                onPlayTrack={(t, list) =>
                  void playTrack(t, list, {
                    type: selectedMix.mode === 'remix' ? 'remix' : 'endless_mix',
                    label: selectedMix.title,
                  })
                }
                onPlayMix={(m, list, doShuffle) =>
                  void handleStartHomeMix(m, list, doShuffle)
                }
                onRefreshMix={(m) => void enrichMixTracks(m, { force: true })}
                onToggleLike={handleToggleLike}
                onAddToQueue={handleAddToUserQueue}
                onOpenArtist={(name) => void openArtistPage({ name } as ArtistProfile)}
              />
            ) : activeNav === 'home' ? (
              /* REDESIGNED HOME VIEW — Pixel Block Hero Card + Latest Music + Trending + Top Artists + Albums */
              <div className="space-y-7 max-w-6xl mx-auto" data-testid="home-view">
                {/* 1. Preserved Home Hero Banner Card */}
                <HomeHeroCard
                  theme={theme}
                  season={activeSeason}
                  isPlaying={isPlaying && !mobileSheetOpen}
                  isBuffering={isBuffering}
                  spectrum={spectrum}
                  getSpectrum={getSpectrum}
                  getWaveFrame={getWaveFrame}
                  currentTrack={currentTrack}
                  batterySaver={batteryDataSaver || mobileSheetOpen}
                  onQuickPlay={() => {
                    if (currentTrack) {
                      void handleTogglePlay();
                    } else if (defaultPlaylistTracks[0] && defaultPlaylist) {
                      void playTrack(defaultPlaylistTracks[0], defaultPlaylistTracks, {
                        type: 'playlist',
                        playlistId: defaultPlaylist.id,
                        label: `Playing from ${defaultPlaylist.name}`,
                      });
                    } else if (homeHub.latestReleases[0]) {
                      void playTrack(homeHub.latestReleases[0], homeHub.latestReleases, {
                        type: 'general',
                        label: 'Matched to Your Taste',
                      });
                    }
                  }}
                  onOpenPlaylists={() => {
                    if (defaultPlaylist) setActivePlaylistId(defaultPlaylist.id);
                    setActiveNav('playlists');
                  }}
                />



                {catalogLoading && tracks.length === 0 && homeHub.latestReleases.length === 0 ? (
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3 animate-pulse">
                    {Array.from({ length: 8 }, (_, i) => (
                      <div key={i} className="aspect-[3/4] rounded-[16px] bg-[var(--kova-surface)] border border-[var(--kova-glass-border)]" />
                    ))}
                  </div>
                ) : (
                  <>
                    {/* 3. Recommended for You (first featured shelf matching reference layout) */}
                    {recommendedHomeTracks.length > 0 && (
                      <HomeCategoryShelf
                        title="Recommended for You"
                        testId="home-recommended-section"
                        action={
                          <button
                            type="button"
                            onClick={() => setActiveNav('discover')}
                            className="inline-flex items-center gap-0.5 text-xs font-medium text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition cursor-pointer whitespace-nowrap"
                          >
                            See all
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        }
                      >
                        {recommendedHomeTracks.map((track, idx) => (
                          <TrackCard
                            key={`rec-${track.id}`}
                            track={track}
                            index={idx}
                            variant="carousel"
                            season={activeSeason}
                            active={currentTrackId ? track.id === currentTrackId : idx === 0}
                            isPlaying={track.id === currentTrackId ? isPlaying : false}
                            inPlaylist={playlistTrackIdSet.has(track.id)}
                            onPlay={(t) =>
                              void playTrack(t, recommendedHomeTracks, {
                                type: 'autoplay',
                                label: 'Recommended For You',
                              })
                            }
                            onAddToPlaylist={(t) => setAddToPlaylistTrack(t)}
                            onAddToQueue={handleAddToUserQueue}
                            onOpenArtist={(name) => void openArtistPage({ name } as ArtistProfile)}
                          />
                        ))}
                      </HomeCategoryShelf>
                    )}

                    {/* 4. Today's Top Hits (Trending Now) */}
                    {(homeHub.trending.length > 0 || trendingTracks.length > 0) && (
                      <HomeCategoryShelf
                        title="Today's Top Hits"
                        testId="home-trending-section"
                        action={
                          <button
                            type="button"
                            onClick={() => setActiveNav('discover')}
                            className="inline-flex items-center gap-0.5 text-xs font-medium text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition cursor-pointer whitespace-nowrap"
                          >
                            See all
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        }
                      >
                        {(homeHub.trending.length > 0 ? homeHub.trending : trendingTracks)
                          .slice(0, 12)
                          .map((track, idx) => (
                            <TrackCard
                              key={`trend-${track.id}`}
                              track={track}
                              index={idx}
                              variant="carousel"
                              season={activeSeason}
                              active={track.id === currentTrackId}
                              isPlaying={isPlaying}
                              inPlaylist={playlistTrackIdSet.has(track.id)}
                              onPlay={(t) =>
                                void playTrack(
                                  t,
                                  homeHub.trending.length > 0 ? homeHub.trending : trendingTracks,
                                  { type: 'general', label: "Today's Top Hits" },
                                )
                              }
                              onAddToPlaylist={(t) => setAddToPlaylistTrack(t)}
                              onAddToQueue={handleAddToUserQueue}
                              onOpenArtist={(name) => void openArtistPage({ name } as ArtistProfile)}
                            />
                          ))}
                      </HomeCategoryShelf>
                    )}

                    {/* 5. Top Artists — Editorial Matte Portraits with Real Fan Stats */}
                    {homeHub.topArtists.length > 0 && (
                      <section
                        className="space-y-3.5 rounded-[24px] border border-black/[0.07] dark:border-white/[0.10] bg-white/55 dark:bg-white/[0.05] backdrop-blur-2xl p-3.5 sm:p-5 shadow-[0_10px_32px_rgba(15,23,42,0.05)] dark:shadow-[0_16px_42px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.08)]"
                        data-testid="home-artists-section"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-baseline gap-2.5">
                            <h2 className="text-[19px] sm:text-[22px] font-bold tracking-[-0.02em] text-[var(--kova-text)]">
                              Your Favorite Artists
                            </h2>
                            <span className="hidden sm:inline text-[11px] font-mono text-[var(--kova-muted)] uppercase tracking-wider">
                              {homeHub.topArtists.filter((a) => a.name).length} profiles
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setActiveNav('discover')}
                            className="inline-flex items-center gap-0.5 text-xs font-medium text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition cursor-pointer whitespace-nowrap"
                          >
                            See all
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex overflow-x-auto snap-x snap-mandatory gap-4 -mx-4 px-4 pb-2 no-scrollbar sm:grid sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 sm:gap-5 sm:mx-0 sm:px-0 sm:overflow-visible">
                          {homeHub.topArtists
                            .filter((a) => Boolean(a.name && a.name.trim()))
                            .slice(0, 12)
                            .map((artist, idx) => (
                              <button
                                key={artist.id}
                                type="button"
                                onClick={() => void openArtistPage(artist)}
                                className="group w-[110px] sm:w-auto shrink-0 snap-start text-center cursor-pointer flex flex-col items-center"
                              >
                                <div className="relative w-[100px] h-[100px] sm:w-[118px] sm:h-[118px] rounded-full p-[2px] mb-2.5 ring-1 ring-white/[0.1] group-hover:ring-[#e86f3f]/65 transition-all duration-200">
                                  <div className="relative w-full h-full rounded-full overflow-hidden bg-[var(--kova-surface-alt)] shadow-[0_12px_26px_-10px_rgba(0,0,0,0.72)]">
                                    <AlbumArt
                                      src={artist.imageUrl}
                                      alt={artist.name}
                                      sizes="128px"
                                      className="object-cover object-top transition-transform duration-300 ease-out group-hover:scale-[1.06]"
                                    />
                                    <div
                                      aria-hidden="true"
                                      className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/55 to-transparent"
                                    />
                                  </div>
                                  <span
                                    aria-hidden="true"
                                    className="absolute bottom-0.5 right-0.5 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#141416]/90 border border-white/15 text-[#f5f4f0] group-hover:bg-[#e86f3f] group-hover:text-[#111113] group-hover:border-transparent flex items-center justify-center shadow-md transition-colors"
                                  >
                                    <Play className="w-3 h-3 fill-current ml-0.5" />
                                  </span>
                                </div>
                                <div className="w-full text-[12.5px] sm:text-[13.5px] font-semibold tracking-[-0.01em] text-[var(--kova-text)] truncate">
                                  {artist.name}
                                </div>
                                <div className="w-full text-[10.5px] sm:text-[11px] text-[var(--kova-muted)] truncate mt-0.5">
                                  {artist.monthlyLabel || artist.genre || `#${idx + 1} Trending`}
                                </div>
                              </button>
                            ))}
                        </div>
                      </section>
                    )}

                    {/* 6. Recently Played */}
                    {recentlyPlayedTracks.length > 0 && (
                      <HomeCategoryShelf
                        title="Recently Played"
                        testId="home-recently-played-section"
                      >
                        {recentlyPlayedTracks.map((track, idx) => (
                          <TrackCard
                            key={`recent-${track.id}`}
                            track={track}
                            index={idx}
                            variant="carousel"
                            season={activeSeason}
                            active={track.id === currentTrackId}
                            isPlaying={isPlaying}
                            inPlaylist={playlistTrackIdSet.has(track.id)}
                            onPlay={(t) =>
                              void playTrack(t, recentlyPlayedTracks, {
                                type: 'general',
                                label: 'Recently Played',
                              })
                            }
                            onAddToPlaylist={(t) => setAddToPlaylistTrack(t)}
                            onAddToQueue={handleAddToUserQueue}
                            onOpenArtist={(name) => void openArtistPage({ name } as ArtistProfile)}
                          />
                        ))}
                      </HomeCategoryShelf>
                    )}

                    {/* 7. New Releases */}
                    {(homeHub.latestReleases.length > 0 || defaultPlaylistTracks.length > 0) && (
                      <HomeCategoryShelf
                        title="New Releases"
                        testId="home-latest-section"
                        action={
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void refreshHomeHub(true)}
                              disabled={homeSyncing}
                              className="h-7 px-2.5 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:border-[var(--kova-glass-border-hover)] text-[11px] font-medium text-[var(--kova-muted)] hover:text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
                            >
                              <RefreshCw className={`w-3 h-3 ${homeSyncing ? 'animate-spin' : ''}`} />
                              Sync
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveNav('discover')}
                              className="inline-flex items-center gap-0.5 text-xs font-medium text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition cursor-pointer whitespace-nowrap"
                            >
                              See all
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        }
                      >
                        {(homeHub.latestReleases.length > 0
                          ? homeHub.latestReleases
                          : defaultPlaylistTracks
                        )
                          .slice(0, 12)
                          .map((track, idx) => (
                            <TrackCard
                              key={track.id}
                              track={track}
                              index={idx}
                              variant="carousel"
                              season={activeSeason}
                              active={track.id === currentTrackId}
                              isPlaying={isPlaying}
                              inPlaylist={playlistTrackIdSet.has(track.id)}
                              onPlay={(t) =>
                                void playTrack(
                                  t,
                                  homeHub.latestReleases.length > 0
                                    ? homeHub.latestReleases
                                    : defaultPlaylistTracks,
                                  { type: 'general', label: 'New Releases' },
                                )
                              }
                              onAddToPlaylist={(t) => setAddToPlaylistTrack(t)}
                              onAddToQueue={handleAddToUserQueue}
                              onOpenArtist={(name) => void openArtistPage({ name } as ArtistProfile)}
                            />
                          ))}
                      </HomeCategoryShelf>
                    )}

                    {/* 8. Mixes & Infinite Remixes */}
                    {homeMixCards.length > 0 && (
                      <HomeCategoryShelf
                        title="Mixes"
                        testId="home-mixes-section"
                      >
                        {homeMixCards.map((mix) => {
                          const mixTracks = mixTracksCache[mix.id] || mix.seedTracks;
                          return (
                            <div
                              key={mix.id}
                              role="button"
                              tabIndex={0}
                              data-testid={`mix-card-${mix.id}`}
                              onClick={() => handleOpenMix(mix)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  handleOpenMix(mix);
                                }
                              }}
                              className="group relative w-[206px] sm:w-[228px] shrink-0 snap-start rounded-[16px] border border-black/[0.07] dark:border-white/[0.12] bg-white/60 dark:bg-white/[0.07] backdrop-blur-xl hover:border-black/15 dark:hover:border-white/[0.22] p-2.5 text-left transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer flex flex-col gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kova-signal)]"
                            >
                              <div
                                className="relative w-full aspect-[16/10] rounded-[12px] overflow-hidden p-2.5 flex items-end justify-between"
                                style={{
                                  background: `linear-gradient(135deg, ${mix.accentHex}d9, #151518)`,
                                }}
                              >
                                <div className="relative w-14 h-14 rounded-[10px] overflow-hidden border border-white/20 shadow shrink-0">
                                  <AlbumArt src={mixTracks[0]?.coverUrl || mix.coverUrl} alt={mix.title} sizes="56px" />
                                </div>
                                <button
                                  type="button"
                                  data-testid={`mix-play-btn-${mix.id}`}
                                  aria-label={`Play ${mix.title}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleStartHomeMix(mix, mixTracks, false);
                                  }}
                                  className="w-8 h-8 rounded-full bg-[#141418]/80 border border-white/20 text-white shadow flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
                                >
                                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                                </button>
                                <span className="absolute top-2 left-2.5 px-2 py-0.5 rounded-full bg-black/50 text-[9.5px] font-semibold uppercase tracking-wider text-white">
                                  {mix.mode === 'remix' ? '∞ Remix' : 'Mix'}
                                </span>
                              </div>
                              <div className="min-w-0 space-y-0.5 px-0.5">
                                <div className="text-[13px] font-semibold text-[var(--kova-text)] truncate">
                                  {mix.title}
                                </div>
                                <div className="text-[11px] text-[var(--kova-muted)] truncate">
                                  {mixTracks.length} {mixTracks.length === 1 ? 'song' : 'songs'} · {mix.subtitle}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </HomeCategoryShelf>
                    )}

                    {/* 9. Albums */}
                    {homeHub.featuredAlbums.length > 0 && (
                      <section
                        className="space-y-3 rounded-[24px] border border-black/[0.07] dark:border-white/[0.10] bg-white/55 dark:bg-white/[0.05] backdrop-blur-2xl p-3.5 sm:p-5 shadow-[0_10px_32px_rgba(15,23,42,0.05)] dark:shadow-[0_16px_42px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.08)]"
                        data-testid="home-albums-section"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-[18px] sm:text-[21px] font-bold tracking-tight text-[var(--kova-text)]">
                            Albums
                          </h2>
                          <button
                            type="button"
                            onClick={() => setActiveNav('albums')}
                            className="inline-flex items-center gap-0.5 text-xs font-medium text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition cursor-pointer whitespace-nowrap"
                          >
                            See all
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex overflow-x-auto snap-x snap-mandatory gap-2.5 sm:gap-3.5 -mx-4 px-4 pb-2 no-scrollbar sm:grid sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 sm:mx-0 sm:px-0 sm:overflow-visible">
                          {homeHub.featuredAlbums.slice(0, 10).map((al) => (
                            <button
                              key={al.id}
                              type="button"
                              onClick={() => void handlePlayLiveAlbum(al)}
                              className="group w-[124px] sm:w-auto shrink-0 snap-start rounded-[16px] border border-black/[0.07] dark:border-white/[0.12] bg-white/60 dark:bg-white/[0.07] backdrop-blur-xl hover:border-black/15 dark:hover:border-white/[0.22] p-1.5 sm:p-2 text-left transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer"
                            >
                              <div className="relative w-full aspect-square rounded-xl overflow-hidden border border-[var(--kova-line)]/70 bg-[var(--kova-bg)] mb-2.5">
                                <AlbumArt src={al.coverUrl} alt={al.title} sizes="180px" />
                              </div>
                              <div className="text-[13px] font-semibold text-[var(--kova-text)] truncate group-hover:text-[var(--kova-signal)] transition">
                                {al.title}
                              </div>
                              <div className="text-xs text-[var(--kova-muted)] truncate mt-0.5">{al.artist}</div>
                              {al.year > 0 && (
                                <div className="font-mono text-[10px] text-[var(--kova-muted)] mt-1">
                                  {al.year} · {al.source}
                                </div>
                              )}
                            </button>
                          ))}
                        </div>
                      </section>
                    )}

                    {/* 7. Synced Default Playlist Spotlight (XenoSong) */}
                    {defaultPlaylist && (
                      <ScrollReveal
                        as="section"
                        y={20}
                        className="rounded-3xl border border-black/[0.07] dark:border-white/[0.12] bg-white/58 dark:bg-white/[0.06] backdrop-blur-2xl p-5 sm:p-6 flex flex-col sm:flex-row items-center gap-5 shadow-[0_12px_36px_rgba(15,23,42,0.06)] dark:shadow-[0_18px_46px_rgba(0,0,0,0.30),inset_0_1px_0_rgba(255,255,255,0.10)]"
                      >
                        <button
                          type="button"
                          data-testid="home-default-playlist-card"
                          onClick={() => {
                            setActivePlaylistId(defaultPlaylist.id);
                            setActiveNav('playlists');
                          }}
                          className="relative w-32 h-32 sm:w-36 sm:h-36 rounded-2xl overflow-hidden border border-[var(--kova-line)] shadow-lg shrink-0 cursor-pointer"
                          aria-label={`Open ${defaultPlaylist.name} playlist`}
                        >
                          <AlbumArt
                            src={defaultPlaylist.coverUrl || '/covers/solstice-drift.jpg'}
                            alt={`${defaultPlaylist.name} cover`}
                            sizes="144px"
                            priority
                          />
                        </button>
                        <div className="min-w-0 flex-1 text-center sm:text-left space-y-2.5">
                          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--kova-signal-text)]">
                            Synced Playlist · {defaultPlaylistTracks.length} Songs
                          </div>
                          <h2 className="font-editorial text-3xl sm:text-[36px] font-normal tracking-[-0.025em] text-[var(--kova-text)] leading-none">
                            {defaultPlaylist.name}
                          </h2>
                          <p className="text-xs sm:text-sm text-[var(--kova-muted)] max-w-xl">
                            Synced straight from Spotify with verified full-length audio, crisp album artwork, synced lyrics, and smart taste-matched autoplay.
                          </p>
                          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                if (defaultPlaylistTracks[0]) {
                                  void playTrack(defaultPlaylistTracks[0], defaultPlaylistTracks, {
                                    type: 'playlist',
                                    playlistId: defaultPlaylist.id,
                                    label: `Playing from ${defaultPlaylist.name}`,
                                  });
                                }
                              }}
                              className="h-10 px-5 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] font-mono text-xs font-semibold uppercase tracking-[0.08em] inline-flex items-center gap-2 hover:brightness-110 transition cursor-pointer"
                            >
                              <Play className="w-4 h-4 fill-current" />
                              Play Set
                            </button>
                            <button
                              type="button"
                              data-testid="open-xenosong-page-btn"
                              onClick={() => {
                                setActivePlaylistId(defaultPlaylist.id);
                                setActiveNav('playlists');
                              }}
                              className="h-10 px-4 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-bg)] hover:border-[var(--kova-signal)] font-mono text-xs uppercase text-[var(--kova-text)] inline-flex items-center gap-2 transition cursor-pointer"
                            >
                              <ListMusic className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                              Open Playlist
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setSharePlaylistTarget({
                                  playlist: defaultPlaylist,
                                  tracks: defaultPlaylistTracks,
                                })
                              }
                              className="h-10 px-4 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-bg)] hover:border-[var(--kova-signal)] font-mono text-xs uppercase text-[var(--kova-text)] inline-flex items-center gap-2 transition cursor-pointer"
                            >
                              <Share2 className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                              Share
                            </button>
                          </div>
                        </div>
                      </ScrollReveal>
                    )}

                    {/* 7b. KOVA Apps & Installers (Visible across all Web Browsers: Desktop & Mobile) */}
                    {!hideAppsInSettings && (
                      <ScrollReveal
                        as="section"
                        y={18}
                        data-testid="home-apps-section"
                        className="rounded-3xl border border-black/[0.07] dark:border-white/[0.12] bg-white/58 dark:bg-white/[0.06] backdrop-blur-2xl p-5 sm:p-6 space-y-4 shadow-[0_12px_36px_rgba(15,23,42,0.06)] dark:shadow-[0_18px_46px_rgba(0,0,0,0.30),inset_0_1px_0_rgba(255,255,255,0.10)]"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="space-y-1">
                            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--kova-signal-text)]">
                              Multi-Platform Apps · {releaseInfo?.tagName || 'latest'}
                            </div>
                            <h2 className="text-xl font-bold text-[var(--kova-text)] tracking-tight">
                              Get KOVA Apps
                            </h2>
                            <p className="text-xs text-[var(--kova-muted)] max-w-xl">
                              Download standalone installers for Windows, Linux Debian, and Android, or install KOVA directly as a Web App.
                            </p>
                          </div>
                          <button
                            type="button"
                            data-testid="home-apps-open-hub"
                            onClick={() => setActiveNav('platforms')}
                            className="h-9 px-4 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] hover:border-[var(--kova-signal)]/60 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 self-start sm:self-auto whitespace-nowrap"
                          >
                            All Installers &amp; Widget
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-3">
                          {RELEASE_TARGET_SPECS.map((spec) => {
                            const liveTarget = releaseInfo?.targets?.find((t) => t.id === spec.id);
                            const available = Boolean(liveTarget?.available);
                            const releaseCacheKey =
                              releaseInfo?.publishedAt || releaseInfo?.tagName || liveTarget?.fileName;
                            const href = available
                              ? buildDirectDownloadEndpoint(spec.id, releaseCacheKey)
                              : liveTarget?.releasesUrl ||
                                releaseInfo?.actionsUrl ||
                                buildGitHubReleasesPageUrl('harshthakur750556/KOVA');
                            const IconMap: Record<ReleaseTargetId, React.ComponentType<{ className?: string }>> = {
                              windows_exe: Monitor,
                              linux_deb: Terminal,
                              android_apk: Smartphone,
                              android_beta_apk: Smartphone,
                            };
                            const Icon = IconMap[spec.id];

                            return available ? (
                              <a
                                key={spec.id}
                                href={href}
                                download={liveTarget?.fileName || spec.defaultFileName}
                                data-testid={`home-app-link-${spec.id}`}
                                className="group rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] hover:border-[var(--kova-signal)]/60 p-3.5 flex items-center justify-between gap-3 transition"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-10 h-10 rounded-xl bg-[var(--kova-signal)]/12 border border-[var(--kova-signal)]/25 flex items-center justify-center shrink-0">
                                    <Icon className="w-4 h-4 text-[var(--kova-signal)]" />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="text-sm font-semibold text-[var(--kova-text)] truncate">
                                      {spec.platform}
                                    </div>
                                    <div className="text-[11px] font-mono text-[var(--kova-muted)] truncate">
                                      .{spec.format.toLowerCase()} · Direct
                                    </div>
                                  </div>
                                </div>
                                <Download className="w-4 h-4 text-[var(--kova-signal)] shrink-0 group-hover:translate-y-0.5 transition-transform" />
                              </a>
                            ) : (
                              <a
                                key={spec.id}
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                data-testid={`home-app-link-${spec.id}`}
                                className="group rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] hover:border-[var(--kova-signal)]/60 p-3.5 flex items-center justify-between gap-3 transition"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-10 h-10 rounded-xl bg-[var(--kova-glass)] border border-[var(--kova-glass-border)] flex items-center justify-center shrink-0">
                                    <Icon className="w-4 h-4 text-[var(--kova-signal)]" />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="text-sm font-semibold text-[var(--kova-text)] truncate">
                                      {spec.platform}
                                    </div>
                                    <div className="text-[11px] font-mono text-[var(--kova-muted)] truncate">
                                      .{spec.format.toLowerCase()} · Releases
                                    </div>
                                  </div>
                                </div>
                                <ExternalLink className="w-4 h-4 text-[var(--kova-muted)] group-hover:text-[var(--kova-signal)] shrink-0 transition-colors" />
                              </a>
                            );
                          })}

                          <button
                            type="button"
                            data-testid="home-app-link-web_pwa"
                            onClick={() => {
                              if (pwaPrompt) {
                                void pwaPrompt.prompt();
                                setPwaPrompt(null);
                              } else {
                                setActiveNav('platforms');
                              }
                            }}
                            className="group rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] hover:border-[var(--kova-signal)]/60 p-3.5 flex items-center justify-between gap-3 text-left transition cursor-pointer"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-xl bg-[var(--kova-signal)]/12 border border-[var(--kova-signal)]/25 flex items-center justify-center shrink-0">
                                <Globe className="w-4 h-4 text-[var(--kova-signal)]" />
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-[var(--kova-text)] truncate">
                                  Web App (PWA)
                                </div>
                                <div className="text-[11px] font-mono text-[var(--kova-muted)] truncate">
                                  {pwaPrompt ? 'Instant Install' : 'Open Install Guide'}
                                </div>
                              </div>
                            </div>
                            <Download className="w-4 h-4 text-[var(--kova-signal)] shrink-0" />
                          </button>
                        </div>
                      </ScrollReveal>
                    )}

                    {/* 8. Endless Home Mix — Top Trending First + Non-Interrupted Continuous Infinite Playback */}
                    <ScrollReveal as="section" y={20} className="space-y-4 pt-2" data-testid="home-infinite-section">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Music2 className="w-4 h-4 text-[var(--kova-signal)]" />
                          <h2 className="text-lg font-semibold text-[var(--kova-text)]">Endless Mix</h2>
                          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--kova-signal-text)]">
                            · Top Trending First
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--kova-muted)] tabular-nums">
                            {endlessMixTracks.length > 0
                              ? `${endlessMixTracks.length} unique tracks`
                              : 'Loading trending mix...'}
                          </span>
                          {endlessMixTracks.length > 0 && (
                            <button
                              type="button"
                              data-testid="play-endless-mix-btn"
                              onClick={() =>
                                void playTrack(endlessMixTracks[0], endlessMixTracks, {
                                  type: 'endless_mix',
                                  label: 'Endless Mix · Top Trending',
                                })
                              }
                              className="h-8 px-3.5 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] font-mono text-[10px] font-semibold uppercase tracking-[0.08em] inline-flex items-center gap-1.5 hover:brightness-110 transition cursor-pointer"
                            >
                              <Play className="w-3 h-3 fill-current" />
                              Play Non-Stop
                            </button>
                          )}
                        </div>
                      </div>

                      {endlessMixTracks.length > 0 && (
                        <div
                          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-3.5"
                          data-testid="home-infinite-grid"
                        >
                          {endlessMixTracks.map((track, idx) => (
                            <TrackCard
                              key={track.id}
                              track={track}
                              index={idx % 10}
                              season={activeSeason}
                              active={track.id === currentTrackId}
                              isPlaying={isPlaying}
                              inPlaylist={playlistTrackIdSet.has(track.id)}
                              onPlay={(t) =>
                                void playTrack(t, endlessMixTracks, {
                                  type: 'endless_mix',
                                  label: 'Endless Mix · Top Trending',
                                })
                              }
                              onAddToPlaylist={(t) => setAddToPlaylistTrack(t)}
                              onAddToQueue={handleAddToUserQueue}
                              onOpenArtist={(name) => void openArtistPage({ name } as ArtistProfile)}
                            />
                          ))}
                        </div>
                      )}

                      {/* IntersectionObserver Sentinel + Manual Fallback */}
                      <div
                        ref={homeSentinelRef}
                        data-testid="home-infinite-sentinel"
                        className="py-4 flex flex-col items-center justify-center gap-2"
                      >
                        {homeInfiniteLoading ? (
                          <div className="inline-flex items-center gap-2 font-mono text-xs text-[var(--kova-muted)]">
                            <Loader2 className="w-4 h-4 text-[var(--kova-signal)] animate-spin" />
                            <span>Loading more live tracks...</span>
                          </div>
                        ) : homeInfiniteHasMore ? (
                          <button
                            type="button"
                            data-testid="home-load-more-btn"
                            onClick={() => void loadMoreHomeTracks()}
                            className="h-9 px-5 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)] font-mono text-[11px] uppercase tracking-[0.1em] text-[var(--kova-text)] transition cursor-pointer"
                          >
                            Load More Tracks
                          </button>
                        ) : (
                          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--kova-muted)]">
                            Continuous non-stop mix active
                          </span>
                        )}
                      </div>
                    </ScrollReveal>
                  </>
                )}
              </div>
            ) : activeNav === 'playlists' || activeNav === 'albums' || activeNav === 'songs' ? (
              /* PLAYLISTS LIBRARY (Playlists Only — All Songs & Albums Removed) */
              selectedPlaylist ? (
                <PlaylistDetailView
                  playlist={selectedPlaylist}
                  tracks={selectedPlaylistTracks}
                  currentTrackId={currentTrack?.id || null}
                  isPlaying={isPlaying}
                  smartShuffle={shuffle}
                  qualityMode={qualityMode}
                  syncingLive={syncingLive}
                  syncMessage={syncMessage}
                  batchDownload={batchDownload}
                  onBackToPlaylists={() => setActivePlaylistId(null)}
                  onPlayTrack={(t, queue) =>
                    void playTrack(t, queue, {
                      type: 'playlist',
                      playlistId: selectedPlaylist.id,
                      label: `Playing from ${selectedPlaylist.name}`,
                    })
                  }
                  onPlayAll={(list) => {
                    if (list.length === 0) return;
                    if (isPlaying && list.some((t) => t.id === currentTrackId)) {
                      void handleTogglePlay();
                    } else {
                      void playTrack(list[0], list, {
                        type: 'playlist',
                        playlistId: selectedPlaylist.id,
                        label: `Playing from ${selectedPlaylist.name}`,
                      });
                    }
                  }}
                  onToggleSmartShuffle={handleToggleShuffle}
                  onDownloadAllOffline={(list) => void handleDownloadAllOffline(list, selectedPlaylist.id)}
                  failedOfflineTracks={failedBatchTracksByPlaylist[selectedPlaylist.id] || []}
                  onRetryFailedOffline={(list) => void handleDownloadAllOffline(list, selectedPlaylist.id)}
                  onTogglePlaylistCache={(pl, enabled) => void handleTogglePlaylistCache(pl, enabled)}
                  purgingCache={purgingCache}
                  onSyncWithSpotify={() => void syncDefaultSpotifyPlaylist(false)}
                  onSharePlaylist={(pl, list) => setSharePlaylistTarget({ playlist: pl, tracks: list })}
                  onOpenArtist={(name) => void openArtistPage({ name } as ArtistProfile)}
                />
              ) : (
                <PlaylistsHubView
                  playlists={playlists}
                  allTracks={tracks}
                  syncingLive={syncingLive}
                  season={activeSeason}
                  onOpenPlaylist={(id) => setActivePlaylistId(id)}
                  onPlayPlaylist={handlePlayPlaylistById}
                  onCreatePlaylist={handleCreatePlaylist}
                  onSyncDefault={() => void syncDefaultSpotifyPlaylist(false)}
                  onSharePlaylist={(pl, list) => setSharePlaylistTarget({ playlist: pl, tracks: list })}
                />
              )
            ) : activeNav === 'discover' ? (
              /* REDESIGNED LIVE DISCOVER — Live Telemetry Charts, Master-Detail Spotify & Web Artist Stage, Minimal Filters */
              <div className="space-y-8 max-w-6xl" data-testid="discover-view">
                <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 border-b border-[var(--kova-line)] pb-6">
                  <div className="space-y-2">
                    <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--kova-signal-text)]">
                      <span className="w-2 h-2 rounded-full bg-[var(--kova-signal)] animate-pulse" />
                      Global Live Radar · Spotify &amp; Web Charts
                    </div>
                    <h1 className="font-editorial text-[36px] sm:text-[44px] font-normal tracking-[-0.025em] text-[var(--kova-text)] leading-none">
                      Discover
                    </h1>
                    <p className="text-xs sm:text-sm text-[var(--kova-muted)] max-w-xl">
                      Real-time chart momentum, spotlight top artists with their top 5 global tracks, and instant vibe discovery.
                    </p>
                  </div>

                  {/* Clean Single Vibe Search */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const v = discoverVibeInput.trim();
                      setDiscoverActiveVibe(v);
                      void fetchDiscoverPage({ genreId: discoverGenreId, genreLabel: discoverGenreLabel, vibe: v, offset: 0, append: false });
                    }}
                    className="flex items-center gap-2 w-full lg:w-auto"
                  >
                    <div className="relative flex-1 lg:w-72">
                      <Search className="w-4 h-4 text-[var(--kova-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        data-testid="discover-vibe-input"
                        value={discoverVibeInput}
                        onChange={(e) => setDiscoverVibeInput(e.target.value)}
                        placeholder="Search any mood, era, or sound..."
                        aria-label="Explore any genre or vibe"
                        className="w-full h-10 pl-10 pr-3 rounded-xl bg-[var(--kova-surface)] border border-[var(--kova-line)] focus:border-[var(--kova-signal)] outline-none text-xs sm:text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] transition"
                      />
                    </div>
                    <button
                      type="submit"
                      className="h-10 px-4 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] font-mono text-[11px] font-semibold uppercase tracking-[0.08em] hover:brightness-110 transition cursor-pointer whitespace-nowrap"
                    >
                      Explore
                    </button>
                    {discoverActiveVibe && (
                      <button
                        type="button"
                        onClick={() => {
                          setDiscoverVibeInput('');
                          setDiscoverActiveVibe('');
                          void fetchDiscoverPage({ genreId: discoverGenreId, genreLabel: discoverGenreLabel, vibe: '', offset: 0, append: false });
                        }}
                        className="h-10 px-3 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface)] font-mono text-[10px] uppercase text-[var(--kova-muted)] hover:text-[var(--kova-text)] cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </form>
                </header>

                {/* Minimal 5-Tab Segmented Filter Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div
                    className="inline-flex flex-wrap items-center gap-1 p-1 rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)]"
                    data-testid="discover-genre-tabs"
                    role="tablist"
                    aria-label="Discover channels"
                  >
                    {curatedDiscoverGenres.map((ch) => {
                      const selected = !discoverActiveVibe && discoverGenreId === ch.id;
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          role="tab"
                          aria-selected={selected}
                          onClick={() => {
                            setDiscoverGenreId(ch.id);
                            setDiscoverGenreLabel(ch.label);
                            setDiscoverVibeInput('');
                            setDiscoverActiveVibe('');
                            void fetchDiscoverPage({ genreId: ch.id, genreLabel: ch.label, vibe: '', offset: 0, append: false });
                          }}
                          className={`relative h-9 px-4 rounded-xl text-xs font-semibold transition cursor-pointer ${
                            selected
                              ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-sm'
                              : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)]/70'
                          }`}
                        >
                          {ch.label}
                        </button>
                      );
                    })}
                  </div>
                  {discoverActiveVibe && (
                    <span className="font-mono text-[11px] text-[var(--kova-signal-text)]">
                      Active Vibe: &ldquo;{discoverActiveVibe}&rdquo;
                    </span>
                  )}
                </div>

                {/* Live Animated Charts & Master-Detail Spotlight Artist Stage */}
                {!discoverActiveVibe && discoverGenreId === '0' && (
                  <div className="space-y-7">
                    <DiscoverLiveCharts
                      rankings={discoverRankings}
                      tracks={discoverTracks}
                      selectedRank={discoverSelectedRank}
                      onSelectRank={setDiscoverSelectedRank}
                      sourceLabel={discoverRankings[0]?.sourceLabel}
                    />

                    <DiscoverRankingSection
                      rankings={discoverRankings}
                      loading={discoverRankingsLoading}
                      selectedRank={discoverSelectedRank}
                      onSelectRank={setDiscoverSelectedRank}
                      onRefreshRankings={() => void fetchDiscoverRankings(true)}
                      currentTrackId={currentTrackId}
                      isPlaying={isPlaying}
                      onPlayTrack={(t, list) =>
                        void playTrack(t, list, {
                          type: 'general',
                          label: `${new Date().getFullYear()} World Top 5`,
                        })
                      }
                      onOpenArtist={(artistName, hintCover) =>
                        void openArtistPage({
                          id: `art-rank-${artistName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
                          name: artistName,
                          imageUrl: hintCover || '',
                          genre: 'Global Chart',
                          source: 'deezer',
                        })
                      }
                      onAddToPlaylist={(t) => setAddToPlaylistTrack(t)}
                    />
                  </div>
                )}

                {discoverLoading ? (
                  <div className="py-12 flex items-center justify-center gap-2 font-mono text-xs text-[var(--kova-muted)]">
                    <Loader2 className="w-4 h-4 text-[var(--kova-signal)] animate-spin" />
                    Exploring {discoverActiveVibe || discoverGenreLabel}...
                  </div>
                ) : (
                  <div className="space-y-9">
                    {/* Genre/Vibe Featured Artists */}
                    {discoverArtists.length > 0 && (discoverActiveVibe || discoverGenreId !== '0') && (
                      <ScrollReveal className="space-y-3.5">
                        <div className="flex items-center gap-2">
                          <UserRound className="w-4 h-4 text-[var(--kova-signal)]" />
                          <h2 className="text-base font-semibold text-[var(--kova-text)]">
                            Artists in {discoverActiveVibe || discoverGenreLabel}
                          </h2>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 2xl:grid-cols-6 gap-3.5">
                          {discoverArtists.slice(0, 6).map((artist) => (
                            <button
                              key={artist.id}
                              type="button"
                              onClick={() => void openArtistPage(artist)}
                              className="group overflow-hidden rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)]/70 p-3.5 text-center transition cursor-pointer space-y-2.5"
                            >
                              <div className="relative w-full max-w-[80px] aspect-square mx-auto rounded-full overflow-hidden border border-[var(--kova-line)] bg-[var(--kova-bg)]">
                                <AlbumArt src={artist.imageUrl} alt={artist.name} sizes="80px" />
                              </div>
                              <div className="text-xs font-semibold text-[var(--kova-text)] truncate group-hover:text-[var(--kova-signal)]">
                                {artist.name}
                              </div>
                            </button>
                          ))}
                        </div>
                      </ScrollReveal>
                    )}

                    {/* Genre/Vibe Top Albums */}
                    {discoverAlbums.length > 0 && (
                      <ScrollReveal className="space-y-3.5">
                        <div className="flex items-center gap-2">
                          <Disc3 className="w-4 h-4 text-[var(--kova-signal)]" />
                          <h2 className="text-base font-semibold text-[var(--kova-text)]">
                            Featured Releases
                          </h2>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3.5">
                          {discoverAlbums.slice(0, 5).map((al) => (
                            <button
                              key={al.id}
                              type="button"
                              onClick={() => void handlePlayLiveAlbum(al)}
                              className="group rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)]/70 p-3 text-left transition cursor-pointer space-y-2"
                            >
                              <div className="relative aspect-square w-full rounded-xl overflow-hidden border border-[var(--kova-line)]/70 bg-[var(--kova-bg)]">
                                <AlbumArt src={al.coverUrl} alt={al.title} sizes="180px" />
                              </div>
                              <div className="text-xs font-semibold text-[var(--kova-text)] truncate group-hover:text-[var(--kova-signal)]">
                                {al.title}
                              </div>
                              <div className="text-[11px] text-[var(--kova-muted)] truncate">{al.artist}</div>
                            </button>
                          ))}
                        </div>
                      </ScrollReveal>
                    )}

                    {/* Live Tracks Grid + Pagination */}
                    <ScrollReveal className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h2 className="text-base font-semibold text-[var(--kova-text)]">
                          {discoverActiveVibe ? `Tracks for "${discoverActiveVibe}"` : `${discoverGenreLabel} Stream`}
                        </h2>
                        <span className="font-mono text-[11px] text-[var(--kova-muted)] tabular-nums">
                          {discoverTracks.length} live tracks
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-3.5">
                        {discoverTracks.map((track, idx) => (
                          <TrackCard
                            key={track.id}
                            track={track}
                            index={idx}
                            season={activeSeason}
                            active={track.id === currentTrackId}
                            isPlaying={isPlaying}
                            inPlaylist={playlistTrackIdSet.has(track.id)}
                            onPlay={(t) =>
                              void playTrack(t, discoverTracks, {
                                type: 'general',
                                label: discoverActiveVibe || discoverGenreLabel,
                              })
                            }
                            onAddToPlaylist={(t) => setAddToPlaylistTrack(t)}
                            onAddToQueue={handleAddToUserQueue}
                            onOpenArtist={(name) => void openArtistPage({ name } as ArtistProfile)}
                          />
                        ))}
                      </div>

                      {discoverHasMore && (
                        <div className="pt-3 flex justify-center">
                          <button
                            type="button"
                            data-testid="discover-load-more"
                            disabled={discoverLoadingMore}
                            onClick={() =>
                              void fetchDiscoverPage({
                                genreId: discoverGenreId,
                                genreLabel: discoverGenreLabel,
                                vibe: discoverActiveVibe,
                                offset: discoverOffset + 24,
                                append: true,
                              })
                            }
                            className="h-10 px-6 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)] font-mono text-xs uppercase tracking-[0.1em] text-[var(--kova-text)] inline-flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
                          >
                            {discoverLoadingMore ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--kova-signal)]" />
                                Loading More...
                              </>
                            ) : (
                              'Load More Live Tracks'
                            )}
                          </button>
                        </div>
                      )}
                    </ScrollReveal>
                  </div>
                )}
              </div>
            ) : activeNav === 'insights' ? (
              <InsightsPanel
                events={listeningEvents}
                tracks={tracks}
                season={activeSeason}
                qualityMode={qualityMode}
                headphoneProfile={headphoneProfile}
                spatialAudio={spatialAudio}
                cloudUserEmail={cloudUser ? cloudUser.displayName || cloudUser.email || 'Signed In' : null}
                firestoreConnected={firestoreReachable}
                onSignInCloud={() => void handleCloudSignIn().catch(() => {})}
                onPlayTrackById={(id) => {
                  const found = tracks.find((t) => t.id === id);
                  if (found) void playTrack(found);
                }}
                onClearHistory={handleClearListeningHistory}
                currentTrack={currentTrack}
                isPlaying={isPlaying}
                isBuffering={isBuffering}
                currentTime={currentTime}
                durationSec={trackDurationSec || currentTrack?.durationSec || 0}
                playlists={playlists}
                activePlaylistId={queueSource.type === 'playlist' ? queueSource.playlistId : defaultPlaylist?.id || null}
                activePlaylistName={
                  queueSource.type === 'playlist'
                    ? playlists.find((p) => p.id === queueSource.playlistId)?.name || 'Playlist'
                    : defaultPlaylist?.name || 'Library'
                }
                widgetOpen={widgetOpen}
                onTogglePlay={() => void handleTogglePlay()}
                onPrev={() => stepTrack(-1)}
                onNext={() => stepTrack(1)}
                onSeek={(sec) => {
                  engineRef.current?.seek(sec);
                  setCurrentTime(sec);
                }}
                onCyclePlaylist={handleCycleWidgetPlaylist}
                onToggleWidget={() => setWidgetOpen((o) => !o)}
              />
            ) : activeNav === 'harvest' ? (
              <HarvestPanel
                accounts={accounts}
                onAccountLinked={(provider, accountName, mode) => {
                  setAccounts((prev) =>
                    prev.map((a) =>
                      a.provider === provider ? { ...a, connected: true, accountName, mode } : a,
                    ),
                  );
                }}
                onHarvestedTrack={(track, autoPlay) => {
                  void handleInstallTrackToPlaylist(track, defaultPlaylist?.id);
                  if (autoPlay) void playTrack(track);
                }}
                onAddTrackToPlaylist={(track) => setAddToPlaylistTrack(track)}
                onOpenImportedPlaylist={(playlistId) => {
                  setActivePlaylistId(playlistId);
                  setActiveNav('playlists');
                }}
                onSyncedExternalPlaylist={(playlist, syncedTracks) => {
                  setTracks((prev) => {
                    const ids = new Set(prev.map((t) => t.id));
                    return [...syncedTracks.filter((t) => !ids.has(t.id)), ...prev];
                  });
                  setPlaylists((prev) => [playlist, ...prev]);
                  setActivePlaylistId(playlist.id);
                  setActiveNav('playlists');
                  if (cloudUser) void savePlaylistToCloud(cloudUser.uid, playlist);
                }}
              />
            ) : activeNav === 'settings' ? (
              <SettingsHubView
                theme={theme}
                onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                uiSkin={uiSkin}
                onSelectUiSkin={handleSelectUiSkin}
                onResetUiSkin={handleResetUiSkin}
                sourcesState={sourcesState}
                onToggleSource={handleToggleSource}
                onMoveSource={handleMoveSource}
                onAddAddon={handleAddAddon}
                onToggleAddon={handleToggleAddon}
                onRemoveAddon={handleRemoveAddon}
                backgroundRunning={backgroundRunning}
                onToggleBackgroundRunning={() => setBackgroundRunning((b) => !b)}
                batteryDataSaver={batteryDataSaver}
                onToggleBatteryDataSaver={() => setBatteryDataSaver((b) => !b)}
                wifiOnlyAutoCache={wifiOnlyAutoCache}
                onToggleWifiOnlyAutoCache={() => setWifiOnlyAutoCache((w) => !w)}
                widgetOpen={widgetOpen}
                onToggleWidget={() => setWidgetOpen((o) => !o)}
                cloudUserUid={cloudUser?.uid || null}
                cloudUserName={cloudUser ? cloudUser.displayName || 'Synced' : null}
                cloudUserEmail={cloudUser?.email || null}
                cloudUserAvatar={cloudUser?.photoURL || null}
                userRole={userRole}
                chosenStats={{
                  currentTrackTitle: isPlaying && currentTrack ? currentTrack.title : undefined,
                  currentTrackArtist: isPlaying && currentTrack ? currentTrack.artist : undefined,
                  currentTrackCover: isPlaying && currentTrack ? currentTrack.coverUrl : undefined,
                  currentTrackGenre: isPlaying && currentTrack ? currentTrack.genre : undefined,
                  topTrackTitle: listeningEvents[0]?.title,
                  topTrackArtist: listeningEvents[0]?.artist,
                  topGenre: listeningEvents[0]?.genre,
                  totalMinutes: Math.round(
                    listeningEvents.reduce((sum, e) => sum + (e.durationListenedSec || 0), 0) / 60,
                  ),
                  totalPlays: listeningEvents.length,
                }}
                onPlaySharedTrack={(shared) => {
                  const existing = tracks.find(
                    (t) =>
                      t.title.toLowerCase() === shared.title.toLowerCase() &&
                      t.artist.toLowerCase() === shared.artist.toLowerCase(),
                  );
                  if (existing) {
                    void playTrack(existing);
                    return;
                  }
                  const synthetic: Track = {
                    id: `shared-${Date.now().toString(36)}`,
                    title: shared.title,
                    artist: shared.artist || 'Unknown Artist',
                    album: shared.title,
                    year: new Date().getFullYear(),
                    durationSec: 210,
                    codec: 'FLAC',
                    bitDepth: 24,
                    sampleRateKhz: 96,
                    bitrateKbps: 1411,
                    fileSizeBytes: 0,
                    coverUrl: shared.coverUrl || '/covers/solstice-drift.jpg',
                    source: 'backend',
                    genre: shared.genre || 'Music',
                    synthPreset: 'solstice',
                    liked: false,
                    offlineCached: false,
                    addedAt: new Date().toISOString(),
                  };
                  void playTrack(synthetic, [synthetic, ...activeQueue]);
                }}
                hideAppsSection={hideAppsInSettings}
                appRuntimeKind={appRuntimeKind}
                totalTracks={tracks.length}
                offlineCount={offlineCount}
                usedBytes={offlineVaultBytes}
                githubHandle={DEFAULT_CREATOR_HANDLE}
                onNavigate={(nav) => {
                  setActiveNav(nav);
                  if (nav === 'playlists') setActivePlaylistId(null);
                  if (nav === 'home') setSelectedMixId(null);
                }}
                onOpenShortcuts={() => setShortcutsOpen(true)}
                onPersistFeedback={submitFeedbackToCloud}
                diagContext={{
                  cloudUserUid: cloudUser?.uid || null,
                  cloudUserEmail: cloudUser?.email || null,
                  activeNav,
                  currentTrackTitle: currentTrack?.title || null,
                  currentTrackArtist: currentTrack?.artist || null,
                  activeSourceLabel: activeSourceLabel || null,
                  isPlaying,
                  offlineCount,
                  totalTracks: tracks.length,
                  firestoreReachable,
                }}
              />
            ) : activeNav === 'creator' ? (
              <div className="space-y-6 max-w-5xl" data-testid="creator-page-view">
                <header className="space-y-1.5 border-b border-[var(--kova-line)] pb-5">
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--kova-signal-text)]">
                    Creator Profile
                  </div>
                  <h1 className="font-editorial text-[36px] sm:text-[44px] font-normal tracking-[-0.025em] text-[var(--kova-text)] leading-none">
                    About xeno
                  </h1>
                </header>
                <CreatorProfileCard githubHandle={DEFAULT_CREATOR_HANDLE} expanded />
              </div>
            ) : activeNav === 'signin' ? (
              <InAppSignInView
                user={cloudUser}
                appRuntimeKind={appRuntimeKind}
                userRole={userRole}
                cloudConnected={Boolean(firestoreReachable)}
                onEmailSignIn={handleEmailSignIn}
                onEmailRegister={handleEmailRegister}
                onPasswordReset={handlePasswordReset}
                onGoogleSignIn={handleCloudSignIn}
                onGoogleBrowserFallback={handleGoogleBrowserFallback}
                onTokenSignIn={handleCloudTokenSignIn}
                onSignOut={() => {
                  void signOutVault();
                }}
                onForceSync={() => {
                  if (!cloudUser) return;
                  void syncUserProfileToCloud(cloudUser, theme, qualityMode);
                  for (const t of tracks) {
                    if (t.source !== 'local') void saveTrackToCloud(cloudUser.uid, t);
                  }
                  for (const p of playlists) void savePlaylistToCloud(cloudUser.uid, p);
                  for (const ev of listeningEventsRef.current.slice(0, 60)) {
                    void saveListeningEventToCloud(cloudUser.uid, ev);
                  }
                  lastCloudPlaybackSigRef.current = '';
                  persistLastPlayback({ syncCloudNow: true });
                }}
                onOpenSync={() => setActiveNav('sync')}
                onBackToPlayer={() => setActiveNav('home')}
              />
            ) : activeNav === 'sync' ? (
              <CloudSyncPanel
                user={cloudUser}
                cloudConnected={Boolean(firestoreReachable)}
                tracks={tracks}
                playlists={playlists}
                offlineBytes={offlineVaultBytes}
                showSessionCard={showCloudSessionCard}
                appRuntimeKind={appRuntimeKind}
                onOpenInAppSignIn={() => setActiveNav('signin')}
                onSignIn={handleCloudSignIn}
                onSignInWithToken={handleCloudTokenSignIn}
                onSignOut={() => {
                  void signOutVault();
                }}
                onForceSync={() => {
                  if (!cloudUser) return;
                  void syncUserProfileToCloud(cloudUser, theme, qualityMode);
                  for (const t of tracks) {
                    if (t.source !== 'local') void saveTrackToCloud(cloudUser.uid, t);
                  }
                  for (const p of playlists) void savePlaylistToCloud(cloudUser.uid, p);
                  for (const ev of listeningEventsRef.current.slice(0, 60)) {
                    void saveListeningEventToCloud(cloudUser.uid, ev);
                  }
                  lastCloudPlaybackSigRef.current = '';
                  persistLastPlayback({ syncCloudNow: true });
                }}
              />
            ) : (
              <DeviceShowcasePanel
                backgroundRunning={backgroundRunning}
                onLaunchWidget={() => setWidgetOpen(true)}
                onPopOutDocumentPip={() => void handlePopOutDocumentPip()}
                onToggleBackgroundRunning={() => setBackgroundRunning((b) => !b)}
                canInstallPwa={Boolean(pwaPrompt)}
                initialRelease={releaseInfo}
                onInstallPwa={() => {
                  if (!pwaPrompt) return;
                  void pwaPrompt.prompt();
                  setPwaPrompt(null);
                }}
              />
            )}
          </main>
        </div>

        {/* Persistent Frosted-Glass Right Now Playing Panel + Scroll-Up Spotify Queue Directly Below */}
        <RightStudioDock
          open={dockOpen}
          onClose={() => setDockOpen(false)}
          tab={dockTab}
          onTabChange={setDockTab}
          track={currentTrack}
          isPlaying={isPlaying}
          currentTime={currentTime}
          lyrics={lyricLines}
          lyricsLoading={lyricsLoading}
          lyricsSource={lyricSourceLabel}
          onSeek={(sec) => {
            engineRef.current?.seek(sec);
            setCurrentTime(sec);
          }}
          userQueue={userQueue}
          upcomingContextTracks={upcomingContextTracks}
          earlierContextTracks={earlierContextTracks}
          queueSource={queueSource}
          smartAutoplayEnabled={autoplayEnabled}
          smartAutoplayTracks={autoplayQueue}
          smartAutoplayReasons={autoplayReasons}
          onToggleSmartAutoplay={() => setAutoplayEnabled((v) => !v)}
          onSelectTrack={(t) => void handleSelectQueueTrack(t)}
          onPlayFromUserQueue={handlePlayFromUserQueue}
          onRemoveFromUserQueue={handleRemoveFromUserQueue}
          onReorderUserQueue={handleReorderUserQueue}
          onClearUserQueue={handleClearUserQueue}
          onRemoveFromContextQueue={handleRemoveFromContextQueue}
          onReorderContextQueue={handleReorderContextQueue}
          onAddToUserQueue={handleAddToUserQueue}
          onToggleLike={handleToggleLike}
          onDownloadOffline={(t) => void handleToggleOffline(t)}
          onOpenPlaylistPicker={(t) => setAddToPlaylistTrack(t)}
          onOpenArtist={(name) => void openArtistPage({ name } as ArtistProfile)}
          queueScrollTick={queueScrollTick}
          streamSourceLabel={activeSourceLabel}
          theme={theme}
        />
      </div>

      {/* Consumer Frosted-Glass Floating Transport Bar */}
      <OledTransportDeck
        track={currentTrack}
        isPlaying={isPlaying}
        isBuffering={isBuffering}
        currentTime={currentTime}
        duration={trackDurationSec || currentTrack?.durationSec || 0}
        volume={volume}
        muted={muted}
        shuffle={shuffle}
        repeat={repeat}
        lyricsOpen={lyricsOpen}
        dockOpen={dockOpen}
        widgetOpen={widgetOpen}
        queueCount={userQueue.length + upcomingContextTracks.length + earlierContextTracks.length}
        lyrics={lyricLines}
        getAudioBands={getSpectrum}
        getWaveFrame={getWaveFrame}
        onTogglePlay={() => void handleTogglePlay()}
        onPrev={() => stepTrack(-1)}
        onNext={() => stepTrack(1)}
        onSeek={(sec) => {
          engineRef.current?.seek(sec);
          setCurrentTime(sec);
          persistLastPlayback({ currentTime: sec, syncCloudNow: true });
        }}
        onVolumeChange={(vol) => {
          setVolume(vol);
          if (muted && vol > 0) setMuted(false);
        }}
        onToggleMute={() => setMuted((m) => !m)}
        onToggleShuffle={handleToggleShuffle}
        onCycleRepeat={() => {
          const nextMode: RepeatMode =
            repeatRef.current === 'off' ? 'all' : repeatRef.current === 'all' ? 'one' : 'off';
          updateRepeatPreference(nextMode);
        }}
        repeatCount={repeatCount}
        repeatsDone={repeatsDone}
        onSetRepeatMode={(mode) => updateRepeatPreference(mode)}
        onSetRepeatCount={(count) =>
          updateRepeatPreference(count === 'infinite' ? 'one' : repeatRef.current, count)
        }
        onToggleLike={handleToggleLike}
        onToggleLyrics={() => setLyricsOpen((o) => !o)}
        onToggleDock={() => setDockOpen((o) => !o)}
        onOpenQueue={handleOpenQueue}
        onToggleWidget={() => setWidgetOpen((o) => !o)}
        onPlayInWidgetBackground={handlePlayInWidgetBackground}
        onExpandFullPlayer={() => setMobileSheetOpen(true)}
        onOpenPlaylistPicker={(t) => setAddToPlaylistTrack(t)}
        onOpenArtist={(name) => void openArtistPage({ name } as ArtistProfile)}
        audioSources={sourcesState.sources}
        activeSourceLabel={activeSourceLabel}
        switchingSource={switchingSource}
        sourceAvailability={sourceAvailability}
        sourceAvailabilityLoading={sourceAvailabilityLoading}
        onProbeSourceAvailability={() => void handleProbeSourceAvailability()}
        onSwitchSource={(target) => void handleSwitchTrackSource(target)}
        onOpenSourceSettings={() => setActiveNav('settings')}
        onDownloadTrackFile={(t) => void handleDownloadTrackFile(t)}
        downloadingTrackFile={downloadingTrackFile}
      />



      {/* Automatic Android APK In-Place Update Prompt */}
      <AndroidUpdateBanner />

      {/* Reference Mobile Search Pill Bar + 4-Icon Capsule Bottom Navigation */}
      <MobileBottomBar
        activeNav={activeNav}
        onSelectNav={(nav) => {
          setActiveNav(nav);
          if (nav === 'playlists') setActivePlaylistId(null);
          if (nav === 'home') setSelectedMixId(null);
          if (nav !== 'home') setSearchQuery('');
          setMobileSearchOpen(false);
        }}
        searchQuery={searchQuery}
        onSearchChange={(q) => setSearchQuery(q)}
        season={activeSeason}
        hideSearchBar={activeNav === 'signin'}
      />

      {/* Overlays & Drawers (Platinum Audio Studio Removed) */}
      <LyricsDrawer
        open={lyricsOpen}
        onClose={() => setLyricsOpen(false)}
        track={currentTrack}
        lines={lyricLines}
        activeIndex={activeLyricIndex}
        sourceLabel={lyricSourceLabel}
        loading={lyricsLoading}
        rawLrc={lyricRawLrc}
        onSeek={(sec) => {
          engineRef.current?.seek(sec);
          setCurrentTime(sec);
        }}
        onSaveCustomLrc={handleSaveCustomLrc}
        onRetryLyrics={() => setLyricsRetryTick((n) => n + 1)}
      />

      <FloatingWidget
        open={widgetOpen}
        theme={theme}
        track={currentTrack}
        isPlaying={isPlaying}
        isBuffering={isBuffering}
        currentTime={currentTime}
        durationSec={trackDurationSec || currentTrack?.durationSec || 0}
        qualityMode={qualityMode}
        spectrum={spectrum}
        getWaveFrame={getWaveFrame}
        activeLyric={activeLyricText}
        playlists={playlists}
        allTracks={tracks}
        activePlaylistId={queueSource.type === 'playlist' ? queueSource.playlistId : defaultPlaylist?.id || null}
        activePlaylistName={
          queueSource.type === 'playlist'
            ? playlists.find((p) => p.id === queueSource.playlistId)?.name || 'Playlist'
            : queueSource.type === 'album'
              ? syncedQueueLabel
              : defaultPlaylist?.name || 'Library'
        }
        syncedQueueTracks={syncedQueueTracks}
        syncedQueueLabel={syncedQueueLabel}
        isCollectionQueue={isCollectionQueueContext}
        repeatMode={repeat}
        shuffle={shuffle}
        activeSourceLabel={activeSourceLabel}
        expandedPlaylist={widgetPlaylistExpanded}
        onExpandedPlaylistChange={setWidgetPlaylistExpanded}
        onClose={() => setWidgetOpen(false)}
        onTogglePlay={() => void handleTogglePlay()}
        onPrev={() => stepTrack(-1)}
        onNext={() => stepTrack(1)}
        onSeek={(sec) => {
          engineRef.current?.seek(sec);
          setCurrentTime(sec);
        }}
        onSelectTrack={(t, playlistId) => {
          const pl = playlistId ? playlists.find((p) => p.id === playlistId) : null;
          const map = new Map(tracks.map((item) => [item.id, item]));
          const list = pl
            ? pl.trackIds.map((id) => map.get(id)).filter((item): item is Track => Boolean(item))
            : tracks;
          void playTrack(t, list, pl ? { type: 'playlist', playlistId: pl.id, label: pl.name } : undefined);
        }}
        onPlayPlaylist={(playlistId, shufflePl) => {
          const pl = playlists.find((p) => p.id === playlistId);
          if (!pl) return;
          const map = new Map(tracks.map((item) => [item.id, item]));
          const raw = pl.trackIds.map((id) => map.get(id)).filter((item): item is Track => Boolean(item));
          const list = shufflePl ? [...raw].sort(() => Math.random() - 0.5) : raw;
          if (list[0]) {
            void playTrack(list[0], list, { type: 'playlist', playlistId: pl.id, label: pl.name });
          }
        }}
        onCyclePlaylist={handleCycleWidgetPlaylist}
        onToggleShuffle={handleToggleShuffle}
        onCycleRepeat={() =>
          setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'))
        }
        onSwitchSource={(target) => void handleSwitchTrackSource(target)}
        onOpenLyrics={() => setLyricsOpen(true)}
        onPopOutDocumentPip={() => void handlePopOutDocumentPip()}
      />

      <MobileNowPlayingSheet
        open={mobileSheetOpen}
        onClose={() => setMobileSheetOpen(false)}
        track={currentTrack}
        isPlaying={isPlaying}
        isBuffering={isBuffering}
        getWaveFrame={getWaveFrame}
        currentTime={currentTime}
        duration={trackDurationSec || currentTrack?.durationSec || 0}
        shuffle={shuffle}
        repeat={repeat}
        lyrics={lyricLines}
        lyricsLoading={lyricsLoading}
        lyricsSource={lyricSourceLabel}
        userQueue={userQueue}
        upcomingContextTracks={upcomingContextTracks}
        earlierContextTracks={earlierContextTracks}
        queueSource={queueSource}
        smartAutoplayEnabled={autoplayEnabled}
        smartAutoplayTracks={autoplayQueue}
        smartAutoplayReasons={autoplayReasons}
        onToggleSmartAutoplay={() => setAutoplayEnabled((v) => !v)}
        onTogglePlay={() => void handleTogglePlay()}
        onPrev={() => stepTrack(-1)}
        onNext={() => stepTrack(1)}
        onSeek={(sec) => {
          engineRef.current?.seek(sec);
          setCurrentTime(sec);
        }}
        onToggleShuffle={handleToggleShuffle}
        onCycleRepeat={() => {
          const nextMode: RepeatMode =
            repeatRef.current === 'off' ? 'all' : repeatRef.current === 'all' ? 'one' : 'off';
          updateRepeatPreference(nextMode);
        }}
        repeatCount={repeatCount}
        repeatsDone={repeatsDone}
        onSetRepeatMode={(mode) => updateRepeatPreference(mode)}
        onSetRepeatCount={(count) =>
          updateRepeatPreference(count === 'infinite' ? 'one' : repeatRef.current, count)
        }
        onToggleLike={handleToggleLike}
        onDownloadOffline={(t) => void handleToggleOffline(t)}
        onDownloadTrackFile={(t) => void handleDownloadTrackFile(t)}
        downloadingTrackFile={downloadingTrackFile}
        onOpenPlaylistPicker={(t) => setAddToPlaylistTrack(t)}
        onSelectTrack={(t) => void handleSelectQueueTrack(t)}
        onPlayFromUserQueue={handlePlayFromUserQueue}
        onRemoveFromUserQueue={handleRemoveFromUserQueue}
        onReorderUserQueue={handleReorderUserQueue}
        onClearUserQueue={handleClearUserQueue}
        onRemoveFromContextQueue={handleRemoveFromContextQueue}
        onReorderContextQueue={handleReorderContextQueue}
        onAddToUserQueue={handleAddToUserQueue}
        onOpenArtist={(name) => void openArtistPage({ name } as ArtistProfile)}
        onRetryLyrics={() => setLyricsRetryTick((n) => n + 1)}
        streamSourceLabel={activeSourceLabel}
        audioSources={sourcesState.sources}
        switchingSource={switchingSource}
        sourceAvailability={sourceAvailability}
        sourceAvailabilityLoading={sourceAvailabilityLoading}
        onProbeSourceAvailability={() => void handleProbeSourceAvailability()}
        season={activeSeason}
        onSwitchSource={(target) => void handleSwitchTrackSource(target)}
        onOpenSourceSettings={() => {
          setMobileSheetOpen(false);
          setActiveNav('settings');
        }}
        onPlayInWidgetBackground={handlePlayInWidgetBackground}
        theme={theme}
      />

      <AddToPlaylistModal
        track={addToPlaylistTrack}
        playlists={playlists}
        onClose={() => setAddToPlaylistTrack(null)}
        onAddTrackToPlaylist={(track, playlistId) => void handleInstallTrackToPlaylist(track, playlistId)}
        onCreatePlaylistWithTrack={handleCreatePlaylistWithTrack}
      />

      <SharePlaylistModal
        playlist={sharePlaylistTarget?.playlist || null}
        tracks={sharePlaylistTarget?.tracks || []}
        onClose={() => setSharePlaylistTarget(null)}
      />

      <KeyboardShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      <FeaturesShowcaseModal
        open={featuresShowcaseOpen}
        onClose={() => setFeaturesShowcaseOpen(false)}
        onSignIn={() => setActiveNav('signin')}
        totalTracks={tracks.length}
        totalPlaylists={playlists.length}
        offlineCount={offlineCount}
        activeSourceLabel={activeSourceLabel}
        isPlaying={isPlaying}
        firestoreReachable={firestoreReachable}
        isSignedIn={Boolean(cloudUser)}
      />

      <AnimatePresence>
        {topNavMenuOpen && (
          <>
            {/* Backdrop */}
            <motion.button
              type="button"
              aria-label="Close navigation menu"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setTopNavMenuOpen(false)}
              className="fixed inset-0 bg-black/62 backdrop-blur-[2px] z-[80] cursor-pointer"
            />

            {/* Full-Height Slide-In Navigation Drawer */}
            <motion.aside
              ref={topNavDrawerRef}
              initial={{ x: '-100%', opacity: 0.92 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: '-100%', opacity: 0.92 }}
              transition={{ type: 'spring', stiffness: 360, damping: 32 }}
              data-testid="topbar-animated-menu"
              role="dialog"
              aria-modal="true"
              aria-label="KOVA navigation menu"
              className="fixed inset-y-0 left-0 h-dvh w-[min(324px,88vw)] border-r border-[var(--kova-glass-border)] bg-[var(--kova-bg)] shadow-[20px_0_64px_rgba(0,0,0,0.72)] p-4 sm:p-5 z-[81] flex flex-col justify-between overflow-y-auto"
            >
              <div className="space-y-4">
                {/* Drawer Header: Brand + Close (logo icon hidden on desktop to avoid duplicating Sidebar's single animated KovaLogo) */}
                <div className="flex items-center justify-between pb-2 border-b border-[var(--kova-line)]">
                  <div className="flex items-center gap-2">
                    <KovaLogo size={20} animated={!batteryDataSaver} className="lg:hidden text-[var(--kova-text)]" />
                    <span className="font-editorial text-[22px] leading-none text-[var(--kova-text)] tracking-[-0.02em]">
                      <span className="italic font-medium">Ko</span>
                      <span className="uppercase tracking-[0.06em] font-normal">va</span>
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--kova-signal)] -translate-y-2" />
                  </div>
                  <button
                    type="button"
                    onClick={() => setTopNavMenuOpen(false)}
                    aria-label="Close menu"
                    className="w-9 h-9 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:bg-[var(--kova-surface-alt)] flex items-center justify-center text-[var(--kova-text)] cursor-pointer transition"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* User Identity Card */}
                <div className="p-3.5 rounded-[20px] border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] flex items-center gap-3">
                  {cloudUser?.photoURL ? (
                    <img
                      src={cloudUser.photoURL}
                      alt={cloudUser.displayName || 'User'}
                      className="w-11 h-11 rounded-full object-cover border border-white/15 shrink-0"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-full bg-[var(--kova-signal)]/16 text-[var(--kova-signal-text)] font-editorial text-xl flex items-center justify-center shrink-0">
                      {(cloudUser?.displayName || cloudUser?.email || 'K')[0]?.toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-semibold text-[var(--kova-text)] truncate">
                      {cloudUser ? cloudUser.displayName || 'KOVA Listener' : 'Welcome to KOVA'}
                    </div>
                    <div className="text-[11px] text-[var(--kova-muted)] truncate">
                      {cloudUser ? cloudUser.email || 'Cloud synced' : 'Sign in to sync your vault'}
                    </div>
                  </div>
                </div>

                {/* Mini Listening Insights Snapshot (shown when logged in!) */}
                {cloudUser && (() => {
                  const totalPlays = listeningEvents.length;
                  const totalMin = Math.round(
                    listeningEvents.reduce((acc, ev) => acc + Math.max(0, ev.durationListenedSec || 0), 0) / 60,
                  );
                  const artistCounts = new Map<string, number>();
                  for (const ev of listeningEvents) {
                    if (ev.artist) artistCounts.set(ev.artist, (artistCounts.get(ev.artist) || 0) + 1);
                  }
                  const topArtist = Array.from(artistCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || '—';
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        setTopNavMenuOpen(false);
                        setActiveNav('insights');
                      }}
                      className="w-full text-left rounded-[20px] border border-[var(--kova-signal)]/25 bg-[linear-gradient(145deg,rgba(232,111,63,0.10),rgba(20,20,22,0.85))] p-3.5 space-y-2.5 hover:border-[var(--kova-signal)]/50 transition cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[var(--kova-signal-text)]">
                          Your Listening Snapshot
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <div className="font-editorial text-xl text-[var(--kova-text)] leading-none tabular-nums">
                            {totalPlays}
                          </div>
                          <div className="text-[9.5px] font-mono text-[var(--kova-muted)] mt-1">PLAYS</div>
                        </div>
                        <div>
                          <div className="font-editorial text-xl text-[var(--kova-text)] leading-none tabular-nums">
                            {totalMin >= 60 ? `${(totalMin / 60).toFixed(1)}h` : `${totalMin}m`}
                          </div>
                          <div className="text-[9.5px] font-mono text-[var(--kova-muted)] mt-1">TIME</div>
                        </div>
                        <div>
                          <div className="font-editorial text-xl text-[var(--kova-text)] leading-none tabular-nums">
                            {tracks.length}
                          </div>
                          <div className="text-[9.5px] font-mono text-[var(--kova-muted)] mt-1">TRACKS</div>
                        </div>
                      </div>
                      <div className="text-[11px] text-[var(--kova-muted)] truncate border-t border-white/[0.08] pt-2">
                        Top artist: <span className="text-[var(--kova-text)] font-medium">{topArtist}</span>
                      </div>
                    </button>
                  );
                })()}

                {/* Primary Navigation Actions */}
                <div className="space-y-1">
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="menu-item-login"
                    onClick={() => {
                      setTopNavMenuOpen(false);
                      setActiveNav('signin');
                    }}
                    className="w-full h-11 px-4 rounded-full bg-[var(--kova-text)] text-[var(--kova-bg)] hover:brightness-95 text-[13px] font-semibold flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <LogIn className="w-4 h-4 shrink-0" />
                    <span>{cloudUser ? 'Account & Sign-In' : 'Login to KOVA'}</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    data-testid="menu-item-explore-features"
                    onClick={() => {
                      setTopNavMenuOpen(false);
                      setFeaturesShowcaseOpen(true);
                    }}
                    className="w-full h-11 px-4 rounded-2xl border border-[var(--kova-signal)]/30 bg-[var(--kova-signal)]/10 hover:bg-[var(--kova-signal)]/16 text-[13px] font-medium text-[var(--kova-text)] flex items-center justify-between gap-2 transition cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Sparkles className="w-4 h-4 text-[var(--kova-signal)] shrink-0" />
                      <span className="truncate">Features Gallery</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-[var(--kova-signal)] shrink-0" />
                  </button>

                  <Link
                    href="/status"
                    role="menuitem"
                    data-testid="menu-item-status"
                    onClick={() => setTopNavMenuOpen(false)}
                    className="w-full h-11 px-4 rounded-2xl hover:bg-[var(--kova-surface)] text-[13px] font-medium text-[var(--kova-text)] flex items-center justify-between gap-2 transition"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Activity className="w-4 h-4 text-[var(--kova-signal)] shrink-0" />
                      <span className="truncate">System Status</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-[var(--kova-muted)] shrink-0" />
                  </Link>

                  <button
                    type="button"
                    role="menuitem"
                    data-testid="menu-item-insights"
                    onClick={() => {
                      setTopNavMenuOpen(false);
                      setActiveNav('insights');
                    }}
                    className="w-full h-11 px-4 rounded-2xl hover:bg-[var(--kova-surface)] text-[13px] font-medium text-[var(--kova-text)] flex items-center gap-3 transition cursor-pointer"
                  >
                    <BarChart3 className="w-4 h-4 text-[var(--kova-signal)] shrink-0" />
                    <span>User Insights</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    data-testid="menu-item-account"
                    onClick={() => {
                      setTopNavMenuOpen(false);
                      setActiveNav(cloudUser ? 'sync' : 'signin');
                    }}
                    className="w-full h-11 px-4 rounded-2xl hover:bg-[var(--kova-surface)] text-[13px] font-medium text-[var(--kova-text)] flex items-center gap-3 transition cursor-pointer"
                  >
                    <UserRound className="w-4 h-4 text-[var(--kova-signal)] shrink-0" />
                    <span>Account &amp; Cloud Vault</span>
                  </button>

                  <div className="my-2 border-t border-[var(--kova-line)]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setTopNavMenuOpen(false);
                      setActiveNav('playlists');
                    }}
                    className="w-full h-10 px-4 rounded-2xl hover:bg-[var(--kova-surface)] text-[13px] font-medium text-[var(--kova-muted)] hover:text-[var(--kova-text)] flex items-center gap-3 transition cursor-pointer"
                  >
                    <ListMusic className="w-4 h-4 shrink-0" />
                    <span>Your Playlists</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setTopNavMenuOpen(false);
                      setActiveNav('discover');
                    }}
                    className="w-full h-10 px-4 rounded-2xl hover:bg-[var(--kova-surface)] text-[13px] font-medium text-[var(--kova-muted)] hover:text-[var(--kova-text)] flex items-center gap-3 transition cursor-pointer"
                  >
                    <Flame className="w-4 h-4 shrink-0" />
                    <span>Discover Charts</span>
                  </button>

                  {canAccessAdmin(userRole) && (
                    <Link
                      href="/admin"
                      onClick={() => setTopNavMenuOpen(false)}
                      data-testid="menu-item-admin"
                      className="w-full h-10 px-4 rounded-2xl border border-[var(--kova-signal)]/30 bg-[var(--kova-signal)]/10 hover:bg-[var(--kova-signal)]/18 text-[13px] font-semibold text-[var(--kova-signal-text)] flex items-center gap-3 transition"
                    >
                      <ShieldCheck className="w-4 h-4 text-[var(--kova-signal)] shrink-0" />
                      <span>Admin Console</span>
                    </Link>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setTopNavMenuOpen(false);
                      setActiveNav('settings');
                    }}
                    className="w-full h-10 px-4 rounded-2xl hover:bg-[var(--kova-surface)] text-[13px] font-medium text-[var(--kova-muted)] hover:text-[var(--kova-text)] flex items-center gap-3 transition cursor-pointer"
                  >
                    <Settings className="w-4 h-4 shrink-0" />
                    <span>Settings</span>
                  </button>
                </div>
              </div>

              {/* Drawer Footer: Theme Toggle + Sign Out */}
              <div className="pt-4 border-t border-[var(--kova-line)] space-y-1.5">
                <button
                  type="button"
                  onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                  className="w-full h-10 px-4 rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:bg-[var(--kova-surface-alt)] text-xs font-medium text-[var(--kova-text)] flex items-center justify-between transition cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    {theme === 'dark' ? <Sun className="w-4 h-4 text-[var(--kova-signal)]" /> : <Moon className="w-4 h-4 text-[var(--kova-signal)]" />}
                    {theme === 'dark' ? 'Light Mode' : 'Obsidian Mode'}
                  </span>
                  <span className="text-[10px] font-mono text-[var(--kova-muted)]">{theme === 'dark' ? 'DARK' : 'LIGHT'}</span>
                </button>

                {cloudUser && (
                  <button
                    type="button"
                    onClick={() => {
                      void signOutVault();
                      setTopNavMenuOpen(false);
                    }}
                    className="w-full h-10 px-4 rounded-2xl hover:bg-red-500/12 text-xs font-medium text-red-400 flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out
                  </button>
                )}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
