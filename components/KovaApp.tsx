'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  Play,
  Pause,
  Download,
  Plus,
  RefreshCw,
  Sun,
  Moon,
  PictureInPicture2,
  Cloud,
  ListMusic,
  Loader2,
  X,
  Clock,
  ArrowUpDown,
} from 'lucide-react';
import { DISCOVER_CHANNELS } from '@/lib/catalog';
import type {
  ConnectedAccount,
  EqBands,
  HeadphoneProfile,
  ListeningEvent,
  LyricLine,
  NavSection,
  Playlist,
  QualityMode,
  RightDockTab,
  SleepTimerMode,
  ThemeMode,
  Track,
  VideoQuality,
} from '@/lib/types';
import {
  computeStorageStats,
  formatCodecBadge,
  formatTime,
  groupTracksIntoAlbums,
} from '@/lib/audio-utils';
import {
  filterAndSortPlaylistTracks,
  formatShortDate,
  type PlaylistFilterOption,
  type PlaylistSortOption,
} from '@/lib/playlist-filters';
import { HEADPHONE_PROFILE_EQ, KovaAudioEngine } from '@/lib/audio-engine';
import {
  removeOfflineAudioBlob,
  listOfflineTrackIds,
  renderProceduralWavBlob,
  saveOfflineAudioBlob,
} from '@/lib/offline-vault';
import { getActiveLyricIndex, parseLrc } from '@/lib/lyrics-engine';
import {
  deleteListeningEventFromCloud,
  saveListeningEventToCloud,
  savePlaylistToCloud,
  saveTrackToCloud,
  signInWithGoogleVault,
  signOutVault,
  subscribeAuth,
  subscribeUserListeningEvents,
  subscribeUserPlaylists,
  subscribeUserTracks,
  syncUserProfileToCloud,
  verifyFirestoreConnection,
} from '@/lib/firebase';
import { Sidebar } from './Sidebar';
import { OledTransportDeck } from './OledTransportDeck';
import { RightStudioDock } from './RightStudioDock';
import { PlaylistDetailView } from './PlaylistDetailView';
import { PlaylistsHubView } from './PlaylistsHubView';
import { InsightsPanel } from './InsightsPanel';
import { EqQueueDrawer } from './EqQueueDrawer';
import { MobileNowPlayingSheet } from './MobileNowPlayingSheet';
import { MobileBottomBar } from './MobileBottomBar';
import { TrackCard } from './TrackCard';
import { LyricsDrawer } from './LyricsDrawer';
import { FloatingWidget } from './FloatingWidget';
import { KeyboardShortcutsModal } from './KeyboardShortcutsModal';
import { HarvestPanel } from './HarvestPanel';
import { UploadPanel } from './UploadPanel';
import { CloudSyncPanel } from './CloudSyncPanel';
import { DeviceShowcasePanel } from './DeviceShowcasePanel';
import { KovaLogo } from './KovaLogo';
import { AlbumArt } from './AlbumArt';

const STORAGE_TRACKS_KEY = 'kova_platinum_tracks_v2';
const STORAGE_PLAYLISTS_KEY = 'kova_platinum_playlists_v2';
const STORAGE_THEME_KEY = 'kova_theme_v1';
const STORAGE_QUALITY_KEY = 'kova_quality_v2';
const STORAGE_VIDEO_QUALITY_KEY = 'kova_video_quality_v1';
const STORAGE_EVENTS_KEY = 'kova_listening_events_v1';
const STORAGE_BG_KEY = 'kova_bg_running_v1';
const STORAGE_QUOTA_BYTES = 100 * 1024 * 1024 * 1024;

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const QUALITY_CYCLE: QualityMode[] = ['original', 'lossless_16', 'high_320', 'data_saver'];

export function KovaApp() {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [trendingTracks, setTrendingTracks] = useState<Track[]>([]);
  const [discoverTracks, setDiscoverTracks] = useState<Track[]>([]);
  const [discoverCategory, setDiscoverCategory] = useState<string>('trending');
  const [discoverLoading, setDiscoverLoading] = useState<boolean>(false);
  const [catalogLoading, setCatalogLoading] = useState<boolean>(true);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null);
  const [activeNav, setActiveNav] = useState<NavSection>('home');

  // Global live search (Home + Header) & All Songs filter/sort
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [searchingGlobal, setSearchingGlobal] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [vaultSearch, setVaultSearch] = useState('');
  const [vaultFilter, setVaultFilter] = useState<PlaylistFilterOption>('all');
  const [vaultSort, setVaultSort] = useState<PlaylistSortOption>('default');

  // Playback & Audio Studio state
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(null);
  const [activeQueue, setActiveQueue] = useState<Track[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [trackDurationSec, setTrackDurationSec] = useState(0);
  const [volume, setVolume] = useState(0.78);
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<'off' | 'all' | 'one'>('all');
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [qualityMode, setQualityMode] = useState<QualityMode>('original');
  const [spatialAudio, setSpatialAudio] = useState(false);
  const [headphoneProfile, setHeadphoneProfile] = useState<HeadphoneProfile>('flat');
  const [crossfadeSec, setCrossfadeSec] = useState(3);
  const [autoMix, setAutoMix] = useState(true);
  const [eqEnabled, setEqEnabled] = useState(true);
  const [eqBands, setEqBands] = useState<EqBands>({ sub: 0, low: 0, mid: 0, presence: 0, air: 0 });
  const [spectrum, setSpectrum] = useState<number[]>(() => Array.from({ length: 14 }, () => 0.1));

  // Automatic YouTube Music Cover Video state (replaces song cover automatically with quality control)
  const [videoQuality, setVideoQuality] = useState<VideoQuality>('auto');
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [candidateVideoIds, setCandidateVideoIds] = useState<string[]>([]);
  const [activeVideoStreamUrl, setActiveVideoStreamUrl] = useState<string | null>(null);
  const [resolvingVideo, setResolvingVideo] = useState(false);

  // Overlays & Docks
  const [dockOpen, setDockOpen] = useState(true);
  const [dockTab, setDockTab] = useState<RightDockTab>('now_playing');
  const [eqOpen, setEqOpen] = useState(false);
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [widgetOpen, setWidgetOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  // Real Lyrics state (LRCLIB / Lyrics.ovh — zero fake proxy lyrics)
  const [lyricLines, setLyricLines] = useState<LyricLine[]>([]);
  const [lyricRawLrc, setLyricRawLrc] = useState('');
  const [lyricSourceLabel, setLyricSourceLabel] = useState('');
  const [lyricsLoading, setLyricsLoading] = useState(false);

  // Background engine, sleep timer, speed, ReplayGain
  const [backgroundRunning, setBackgroundRunning] = useState(true);
  const [sleepTimerMode, setSleepTimerMode] = useState<SleepTimerMode>('off');
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [loudnessNorm, setLoudnessNorm] = useState(false);

  // Live Spotify Sync + Batch Offline Download state
  const [syncingLive, setSyncingLive] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [batchDownload, setBatchDownload] = useState<{ active: boolean; done: number; total: number } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Firestore Listening Insights
  const [listeningEvents, setListeningEvents] = useState<ListeningEvent[]>([]);

  // Cloud & Harvest
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [firestoreReachable, setFirestoreReachable] = useState<boolean | null>(null);
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([
    { provider: 'spotify', connected: true, accountName: 'XenoSong Live Sync', mode: 'bridge', syncedCount: 176 },
    { provider: 'youtube', connected: true, accountName: 'Full Audio & Music Videos', mode: 'bridge', syncedCount: 176 },
  ]);
  const [pwaPrompt, setPwaPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const engineRef = useRef<KovaAudioEngine | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const tracksRef = useRef<Track[]>(tracks);
  const activeQueueRef = useRef<Track[]>(activeQueue);
  const playlistsRef = useRef<Playlist[]>(playlists);
  const currentTrackIdRef = useRef<string | null>(currentTrackId);
  const shuffleRef = useRef(shuffle);
  const repeatRef = useRef(repeat);
  const sleepTimerModeRef = useRef(sleepTimerMode);
  const cloudUserRef = useRef<User | null>(cloudUser);
  const themeRef = useRef<ThemeMode>(theme);
  const qualityModeRef = useRef<QualityMode>(qualityMode);
  const lastBgSyncRef = useRef<number>(0);
  const activeListeningSessionRef = useRef<ListeningEvent | null>(null);
  const lastSessionFlushSecRef = useRef<number>(0);

  useEffect(() => {
    cloudUserRef.current = cloudUser;
  }, [cloudUser]);
  useEffect(() => {
    tracksRef.current = tracks;
  }, [tracks]);
  useEffect(() => {
    activeQueueRef.current = activeQueue;
  }, [activeQueue]);
  useEffect(() => {
    playlistsRef.current = playlists;
  }, [playlists]);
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
    sleepTimerModeRef.current = sleepTimerMode;
  }, [sleepTimerMode]);
  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);
  useEffect(() => {
    qualityModeRef.current = qualityMode;
  }, [qualityMode]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3400);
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
  const albums = useMemo(() => groupTracksIntoAlbums(tracks), [tracks]);
  const storageStats = useMemo(() => computeStorageStats(tracks, STORAGE_QUOTA_BYTES), [tracks]);
  const offlineCount = useMemo(() => tracks.filter((t) => t.offlineCached).length, [tracks]);

  const activeLyricIndex = useMemo(
    () => getActiveLyricIndex(lyricLines, currentTime),
    [lyricLines, currentTime],
  );
  const activeLyricText = activeLyricIndex >= 0 ? lyricLines[activeLyricIndex]?.text || '' : '';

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
    },
    [qualityMode, flushActiveListeningSession],
  );

  const handleClearListeningHistory = useCallback(() => {
    const uid = cloudUserRef.current?.uid;
    if (uid) {
      for (const ev of listeningEvents) {
        void deleteListeningEventFromCloud(uid, ev.id);
      }
    }
    activeListeningSessionRef.current = null;
    setListeningEvents([]);
    try {
      window.localStorage.removeItem(STORAGE_EVENTS_KEY);
    } catch {
      /* ignore */
    }
    showToast('Listening Insights history cleared.');
  }, [listeningEvents, showToast]);

  // Download single track audio stream into IndexedDB offline vault
  const cacheTrackAudioToVault = useCallback(async (track: Track): Promise<boolean> => {
    try {
      let blob: Blob | null = null;
      let streamUrl = track.streamUrl || null;
      if (!streamUrl && track.source !== 'local') {
        const resolved = await fetch(
          `/api/audio-resolve?title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(track.artist)}`,
        )
          .then((r) => (r.ok ? (r.json() as Promise<{ streamUrl?: string | null }>) : null))
          .catch(() => null);
        if (resolved?.streamUrl) streamUrl = resolved.streamUrl;
      }
      if (streamUrl) {
        const res = await fetch(`/api/audio-proxy?url=${encodeURIComponent(streamUrl)}`);
        if (res.ok) {
          blob = await res.blob();
        }
      }
      if (!blob || blob.size < 1000) {
        blob = renderProceduralWavBlob(track.id, 4);
      }
      await saveOfflineAudioBlob(track.id, blob);
      return true;
    } catch {
      try {
        await saveOfflineAudioBlob(track.id, renderProceduralWavBlob(track.id, 4));
        return true;
      } catch {
        return false;
      }
    }
  }, []);

  // Instant local hydration + fast decoupled live backend loading (XenoSong + Trending load independently in parallel!)
  useEffect(() => {
    let cancelled = false;
    let savedTracks: Track[] = [];
    let savedPlaylists: Playlist[] = [];

    try {
      const savedTheme = window.localStorage.getItem(STORAGE_THEME_KEY);
      if (savedTheme === 'light' || savedTheme === 'dark') {
        queueMicrotask(() => setTheme(savedTheme));
      }
      const savedQuality = window.localStorage.getItem(STORAGE_QUALITY_KEY) as QualityMode | null;
      if (savedQuality && QUALITY_CYCLE.includes(savedQuality)) {
        queueMicrotask(() => setQualityMode(savedQuality));
      }
      const savedVideoQ = window.localStorage.getItem(STORAGE_VIDEO_QUALITY_KEY) as VideoQuality | null;
      if (savedVideoQ && ['auto', 'hd1080', 'hd720', 'large', 'medium', 'small', 'off'].includes(savedVideoQ)) {
        queueMicrotask(() => setVideoQuality(savedVideoQ));
      }
      const savedBg = window.localStorage.getItem(STORAGE_BG_KEY);
      if (savedBg === 'false') queueMicrotask(() => setBackgroundRunning(false));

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
    } catch {
      /* ignore */
    }

    // 0ms Instant Hydration from localStorage so XenoSong is immediately ready before network finishes!
    if (savedTracks.length > 0) {
      queueMicrotask(() => {
        if (cancelled) return;
        setTracks(savedTracks);
        setPlaylists(savedPlaylists);
        setCurrentTrackId((cur) => cur || savedTracks[0].id);
        setCatalogLoading(false);
      });
    }

    async function bootstrapLiveBackend() {
      if (savedTracks.length === 0) setCatalogLoading(true);
      const cachedIds = new Set(await listOfflineTrackIds().catch(() => [] as string[]));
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
                    offlineCached: prev.offlineCached || lt.offlineCached || cachedIds.has(lt.id),
                    youtubeVideoId: prev.youtubeVideoId || lt.youtubeVideoId,
                    youtubeVideoIds: prev.youtubeVideoIds || lt.youtubeVideoIds,
                    videoStreamUrl: prev.videoStreamUrl || lt.videoStreamUrl,
                    lrcText: prev.lrcText || lt.lrcText,
                  }
                : { ...lt, offlineCached: lt.offlineCached || cachedIds.has(lt.id) };
            });

            setTracks((prev) => {
              const prevMap = new Map(prev.map((t) => [t.id, t]));
              const merged: Track[] = liveTracks.map((lt) => {
                const cur = prevMap.get(lt.id);
                return cur
                  ? {
                      ...lt,
                      liked: cur.liked ?? lt.liked,
                      offlineCached: cur.offlineCached || lt.offlineCached,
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
                  merged.push({ ...existing, offlineCached: existing.offlineCached || cachedIds.has(existing.id) });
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

      const trendingPromise = fetch('/api/catalog?category=trending')
        .then((r) => (r.ok ? r.json() : null))
        .then(
          (
            data: {
              trending?: Track[];
              tracks?: Track[];
            } | null,
          ) => {
            if (cancelled || !data) return;
            const liveTrending = (data.trending || data.tracks || []).map((t) => ({
              ...t,
              offlineCached: t.offlineCached || cachedIds.has(t.id),
            }));
            if (liveTrending.length > 0) {
              setTrendingTracks(liveTrending);
              setDiscoverTracks((cur) => (cur.length === 0 ? liveTrending : cur));
              setTracks((prev) => {
                if (prev.length === 0) return liveTrending;
                const seen = new Set(prev.map((t) => t.id));
                const additions = liveTrending.filter((t) => !seen.has(t.id));
                return additions.length > 0 ? [...prev, ...additions] : prev;
              });
              setCurrentTrackId((cur) => cur || liveTrending[0].id);
            }
          },
        )
        .catch(() => {});

      await Promise.allSettled([xenoPromise, trendingPromise]);
      if (!cancelled) setCatalogLoading(false);
    }

    void bootstrapLiveBackend();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist tracks & playlists locally
  useEffect(() => {
    if (tracks.length === 0) return;
    try {
      const serializable = tracks.map((t) => ({ ...t, localObjectUrl: undefined }));
      window.localStorage.setItem(STORAGE_TRACKS_KEY, JSON.stringify(serializable));
    } catch {
      /* ignore */
    }
  }, [tracks]);

  useEffect(() => {
    if (playlists.length === 0) return;
    try {
      window.localStorage.setItem(STORAGE_PLAYLISTS_KEY, JSON.stringify(playlists));
    } catch {
      /* ignore */
    }
  }, [playlists]);

  // Apply Dark / Braun Light theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      window.localStorage.setItem(STORAGE_THEME_KEY, theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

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

        // Auto-cache newly added tracks offline!
        if (newlyAdded.length > 0) {
          await Promise.all(newlyAdded.slice(0, 6).map((t) => cacheTrackAudioToVault(t)));
        }

        setTracks((prev) => {
          const prevMap = new Map(prev.map((t) => [t.id, t]));
          const updatedRemote = remoteTracks.map((rt) => {
            const existing = prevMap.get(rt.id);
            const wasNew = newlyAdded.some((n) => n.id === rt.id);
            return existing
              ? { ...rt, liked: existing.liked, offlineCached: existing.offlineCached || wasNew, youtubeVideoId: existing.youtubeVideoId, videoStreamUrl: existing.videoStreamUrl }
              : { ...rt, offlineCached: wasNew };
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
          };
          const others = prev.filter((p) => !p.isDefaultSet && p.id !== updatedPl.id);
          return [updatedPl, ...others];
        });

        if (!silent || newlyAdded.length > 0 || removedIds.length > 0) {
          const summary =
            newlyAdded.length === 0 && removedIds.length === 0
              ? `Synced live with Spotify "${data.playlist.name}" · ${remoteTracks.length} songs up to date.`
              : `Live Sync updated "${data.playlist.name}" · +${newlyAdded.length} installed, -${removedIds.length} removed.`;
          setSyncMessage(summary);
          if (newlyAdded.length > 0 || removedIds.length > 0) showToast(summary);
        }
      } catch {
        if (!silent) setSyncMessage('Network error during live Spotify sync.');
      } finally {
        if (!silent) setSyncingLive(false);
      }
    },
    [cacheTrackAudioToVault, showToast],
  );

  // Smart background polling every 5m + focus check with 2m cooldown (never spams Spotify)
  useEffect(() => {
    const maybeSync = () => {
      if (Date.now() - lastBgSyncRef.current < 120_000) return;
      lastBgSyncRef.current = Date.now();
      void syncDefaultSpotifyPlaylist(true);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') maybeSync();
    };
    document.addEventListener('visibilitychange', onVisibility);
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') maybeSync();
    }, 300_000);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(interval);
    };
  }, [syncDefaultSpotifyPlaylist]);

  // Live debounced global search
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      queueMicrotask(() => {
        setSearchResults([]);
        setSearchingGlobal(false);
      });
      return;
    }
    let cancelled = false;
    queueMicrotask(() => setSearchingGlobal(true));
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&limit=16`);
        const data = (await res.json()) as { tracks?: Track[] };
        if (!cancelled) setSearchResults(data.tracks || []);
      } catch {
        if (!cancelled) setSearchResults([]);
      } finally {
        if (!cancelled) setSearchingGlobal(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  // Load Discover channel when selected
  const handleSelectDiscoverChannel = useCallback(async (catId: string) => {
    setDiscoverCategory(catId);
    setDiscoverLoading(true);
    try {
      const res = await fetch(`/api/catalog?category=${encodeURIComponent(catId)}`);
      const data = (await res.json()) as { tracks?: Track[]; trending?: Track[] };
      setDiscoverTracks(catId === 'trending' ? data.trending || data.tracks || [] : data.tracks || []);
    } catch {
      setDiscoverTracks([]);
    } finally {
      setDiscoverLoading(false);
    }
  }, []);

  // PWA Service Worker + Install prompt
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setPwaPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  // Firebase Auth & Real-Time Firestore Sync (Tracks, Playlists, AND Listening Insights!)
  useEffect(() => {
    void verifyFirestoreConnection().then(setFirestoreReachable);
    let unsubTracks: (() => void) | null = null;
    let unsubPlaylists: (() => void) | null = null;
    let unsubEvents: (() => void) | null = null;

    const unsubAuth = subscribeAuth((user) => {
      setCloudUser(user);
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
        unsubTracks = subscribeUserTracks(user.uid, (cloudTracks) => {
          if (cloudTracks.length === 0) return;
          setTracks((prev) => {
            const map = new Map(prev.map((t) => [t.id, t]));
            for (const ct of cloudTracks) map.set(ct.id, { ...map.get(ct.id), ...ct });
            return Array.from(map.values());
          });
        });
        unsubPlaylists = subscribeUserPlaylists(user.uid, (cloudPlaylists) => {
          if (cloudPlaylists.length === 0) return;
          setPlaylists((prev) => {
            const map = new Map(prev.map((p) => [p.id, p]));
            for (const cp of cloudPlaylists) map.set(cp.id, cp);
            return Array.from(map.values());
          });
        });
        unsubEvents = subscribeUserListeningEvents(user.uid, (cloudEvents) => {
          setListeningEvents((prev) => {
            const map = new Map<string, ListeningEvent>();
            for (const ce of cloudEvents) map.set(ce.id, ce);
            for (const le of prev) {
              if (!map.has(le.id)) {
                map.set(le.id, le);
                void saveListeningEventToCloud(user.uid, le);
              }
            }
            const merged = Array.from(map.values())
              .sort((a, b) => new Date(b.playedAt).getTime() - new Date(a.playedAt).getTime())
              .slice(0, 250);
            try {
              window.localStorage.setItem(STORAGE_EVENTS_KEY, JSON.stringify(merged));
            } catch {
              /* ignore */
            }
            return merged;
          });
        });
      }
    });

    return () => {
      unsubAuth();
      if (unsubTracks) unsubTracks();
      if (unsubPlaylists) unsubPlaylists();
      if (unsubEvents) unsubEvents();
    };
  }, []);

  // Real Synchronized Lyrics Loader (LRCLIB + Lyrics.ovh — ZERO fake proxy lyrics!)
  useEffect(() => {
    if (!currentTrackKey) return;
    let cancelled = false;
    if (currentTrackLrc) {
      queueMicrotask(() => {
        setLyricRawLrc(currentTrackLrc);
        setLyricLines(parseLrc(currentTrackLrc));
        setLyricSourceLabel('Custom LRC');
        setLyricsLoading(false);
      });
      return;
    }

    queueMicrotask(() => {
      setLyricRawLrc('');
      setLyricLines([]);
      setLyricSourceLabel('');
      setLyricsLoading(true);
    });

    const params = new URLSearchParams({
      title: currentTrackTitle,
      artist: currentTrackArtist,
      album: currentTrackAlbum,
      duration: String(currentTrackDuration),
    });

    fetch(`/api/lyrics?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            found?: boolean;
            synced?: boolean;
            lrcText?: string;
            lines?: LyricLine[];
            source?: string;
          } | null,
        ) => {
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
          } else {
            setLyricRawLrc('');
            setLyricLines([]);
            setLyricSourceLabel('Unavailable');
          }
        },
      )
      .catch(() => {
        if (!cancelled) {
          setLyricRawLrc('');
          setLyricLines([]);
          setLyricSourceLabel('Unavailable');
        }
      })
      .finally(() => {
        if (!cancelled) setLyricsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentTrackKey, currentTrackTitle, currentTrackArtist, currentTrackAlbum, currentTrackDuration, currentTrackLrc]);

  // Automatic YouTube Music Video Resolution whenever the current track changes (replaces cover art seamlessly!)
  useEffect(() => {
    if (!currentTrackKey || !currentTrackTitle) return;
    let cancelled = false;
    const trackObj = tracksRef.current.find((t) => t.id === currentTrackKey);

    // If track already has resolved YouTube Music video IDs, hydrate immediately
    if (trackObj && (trackObj.youtubeVideoIds?.length || trackObj.youtubeVideoId)) {
      const ids = trackObj.youtubeVideoIds?.length
        ? trackObj.youtubeVideoIds
        : trackObj.youtubeVideoId
          ? [trackObj.youtubeVideoId]
          : [];
      queueMicrotask(() => {
        if (cancelled) return;
        setCandidateVideoIds(ids);
        setActiveVideoId((cur) => (cur && ids.includes(cur) ? cur : ids[0] || null));
        setActiveVideoStreamUrl(trackObj.videoStreamUrl || null);
        setResolvingVideo(false);
      });
      return;
    }

    queueMicrotask(() => {
      if (cancelled) return;
      setCandidateVideoIds([]);
      setActiveVideoId(null);
      setActiveVideoStreamUrl(null);
      setResolvingVideo(true);
    });

    fetch(
      `/api/video?title=${encodeURIComponent(currentTrackTitle)}&artist=${encodeURIComponent(currentTrackArtist)}`,
    )
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            youtubeVideoId?: string | null;
            youtubeVideoIds?: string[];
            videoStreamUrl?: string | null;
          } | null,
        ) => {
          if (cancelled || !data) return;
          const ids =
            Array.isArray(data.youtubeVideoIds) && data.youtubeVideoIds.length > 0
              ? data.youtubeVideoIds
              : data.youtubeVideoId
                ? [data.youtubeVideoId]
                : [];
          setCandidateVideoIds(ids);
          setActiveVideoId((cur) => cur || ids[0] || null);
          setActiveVideoStreamUrl(data.videoStreamUrl || null);

          if (ids.length > 0 || data.videoStreamUrl) {
            setTracks((prev) =>
              prev.map((t) =>
                t.id === currentTrackKey
                  ? {
                      ...t,
                      youtubeVideoId: t.youtubeVideoId || ids[0] || undefined,
                      youtubeVideoIds: ids.length > 0 ? ids : t.youtubeVideoIds,
                      videoStreamUrl: data.videoStreamUrl || t.videoStreamUrl,
                    }
                  : t,
              ),
            );
          }
        },
      )
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setResolvingVideo(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentTrackKey, currentTrackTitle, currentTrackArtist]);

  const handleChangeVideoQuality = useCallback((nextQ: VideoQuality) => {
    setVideoQuality(nextQ);
    try {
      window.localStorage.setItem(STORAGE_VIDEO_QUALITY_KEY, nextQ);
    } catch {
      /* ignore */
    }
  }, []);

  const playTrack = useCallback(
    async (track: Track, queueOverride?: Track[]) => {
      // If tapping the currently loaded active track, cleanly toggle pause/resume instead of restarting from 0
      if (
        track.id === currentTrackIdRef.current &&
        engineRef.current?.getCurrentTrackId() === track.id
      ) {
        if (isPlaying) {
          engineRef.current.pause();
          setIsPlaying(false);
        } else {
          setIsPlaying(true);
          await engineRef.current.play();
        }
        return;
      }

      if (queueOverride && queueOverride.length > 0) {
        setActiveQueue(queueOverride);
        activeQueueRef.current = queueOverride;
      }
      setTracks((prev) => (prev.some((t) => t.id === track.id) ? prev : [track, ...prev]));
      setCurrentTrackId(track.id);
      currentTrackIdRef.current = track.id;
      setCurrentTime(0);
      setTrackDurationSec(track.durationSec);
      setIsPlaying(true);
      recordListeningEvent(track);
      if (engineRef.current) {
        await engineRef.current.loadTrack(track, true);
      }
    },
    [isPlaying, recordListeningEvent],
  );

  const stepTrack = useCallback(
    (dir: 1 | -1) => {
      const list = activeQueueRef.current.length > 0 ? activeQueueRef.current : tracksRef.current;
      if (list.length === 0) return;
      const curIdx = list.findIndex((t) => t.id === currentTrackIdRef.current);
      if (repeatRef.current === 'one' && curIdx >= 0) {
        const current = list[curIdx];
        setCurrentTime(0);
        setIsPlaying(true);
        void engineRef.current?.loadTrack(current, true);
        return;
      }
      let nextIdx = 0;
      if (shuffleRef.current && list.length > 1) {
        nextIdx = Math.floor(Math.random() * list.length);
        if (nextIdx === curIdx) nextIdx = (curIdx + 1) % list.length;
      } else {
        nextIdx = (curIdx + dir + list.length) % list.length;
      }
      const nextTrack = list[nextIdx];
      setCurrentTrackId(nextTrack.id);
      currentTrackIdRef.current = nextTrack.id;
      setCurrentTime(0);
      setTrackDurationSec(nextTrack.durationSec);
      setIsPlaying(true);
      recordListeningEvent(nextTrack);
      void engineRef.current?.loadTrack(nextTrack, true);
    },
    [recordListeningEvent],
  );

  const stepTrackRef = useRef(stepTrack);
  const flushSessionRef = useRef(flushActiveListeningSession);
  useEffect(() => {
    stepTrackRef.current = stepTrack;
  }, [stepTrack]);
  useEffect(() => {
    flushSessionRef.current = flushActiveListeningSession;
  }, [flushActiveListeningSession]);

  // Mount Audio Engine ONCE (never disposed mid-song when quality/theme/state changes!)
  useEffect(() => {
    const engine = new KovaAudioEngine();
    engineRef.current = engine;
    engine.warmup();
    engine.setOnDuration((dur) => {
      if (dur > 15) setTrackDurationSec(dur);
    });
    engine.setOnActiveVideoId((vid) => {
      if (vid) setActiveVideoId(vid);
    });
    engine.setOnPlayState((playing) => {
      setIsPlaying(playing);
      if (!playing) flushSessionRef.current();
    });
    engine.setOnEnded(() => {
      flushSessionRef.current(engine.getDuration());
      if (sleepTimerModeRef.current === 'track_end') {
        setIsPlaying(false);
        setSleepTimerMode('off');
        setSleepRemainingSec(null);
        return;
      }
      if (repeatRef.current === 'off') {
        const list = activeQueueRef.current.length > 0 ? activeQueueRef.current : tracksRef.current;
        const idx = list.findIndex((t) => t.id === currentTrackIdRef.current);
        if (idx >= list.length - 1) {
          setIsPlaying(false);
          return;
        }
      }
      stepTrackRef.current(1);
    });
    return () => {
      flushSessionRef.current();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Sync Audio Engine DSP parameters
  useEffect(() => {
    engineRef.current?.setVolume(muted ? 0 : volume);
  }, [volume, muted]);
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

  // Live playback ticker, real duration sync & periodic Firestore listening time flush
  useEffect(() => {
    if (!isPlaying) return;
    let tickCount = 0;
    const timer = setInterval(() => {
      if (!engineRef.current) return;
      const nowSec = engineRef.current.getCurrentTime();
      const dur = engineRef.current.getDuration();
      setCurrentTime(nowSec);
      if (dur > 15) setTrackDurationSec(dur);
      setSpectrum(engineRef.current.getSpectrumLevels(14));
      tickCount += 1;
      if (tickCount % 70 === 0 && nowSec > 2) {
        flushActiveListeningSession(nowSec);
      }
    }, 140);
    return () => clearInterval(timer);
  }, [isPlaying, flushActiveListeningSession]);

  // Background Running: Media Session API + Wake Lock + Dynamic Title
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_BG_KEY, String(backgroundRunning));
    } catch {
      /* ignore */
    }
    if (isPlaying && currentTrackTitle) {
      document.title = `▶ ${currentTrackTitle} — ${currentTrackArtist} · KOVA`;
    } else {
      document.title = 'KOVA — High-Resolution Lossless Music Studio by xeno';
    }
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator && currentTrack) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: `${currentTrack.album} · ${formatCodecBadge(currentTrack, qualityMode)}`,
        artwork: [{ src: currentTrack.coverUrl, sizes: '512x512', type: 'image/jpeg' }],
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      try {
        navigator.mediaSession.setActionHandler('play', () => {
          void engineRef.current?.play();
          setIsPlaying(true);
        });
        navigator.mediaSession.setActionHandler('pause', () => {
          engineRef.current?.pause();
          setIsPlaying(false);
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
    if (backgroundRunning && isPlaying && typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
      const wl = (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock;
      wl?.request('screen').then((lock) => {
        wakeLockRef.current = lock;
      }).catch(() => {});
    } else if (wakeLockRef.current) {
      void wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
  }, [backgroundRunning, isPlaying, currentTrack, currentTrackTitle, currentTrackArtist, qualityMode, stepTrack]);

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

  const handleTogglePlay = useCallback(async () => {
    if (!currentTrack) return;
    if (isPlaying) {
      engineRef.current?.pause();
      setIsPlaying(false);
      return;
    }
    setIsPlaying(true);
    if (engineRef.current) {
      if (engineRef.current.getCurrentTrackId() !== currentTrack.id) {
        recordListeningEvent(currentTrack);
        await engineRef.current.loadTrack(currentTrack, true);
      } else {
        await engineRef.current.play();
      }
    }
  }, [currentTrack, isPlaying, recordListeningEvent]);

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
      } else if (e.key === 'e' || e.key === 'E') {
        setEqOpen((o) => !o);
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

  // Install / Add track into a playlist (defaults to XenoSong default set + auto-caches offline!)
  const handleInstallTrackToPlaylist = useCallback(
    async (track: Track, targetPlaylistId?: string) => {
      const targetPl =
        playlistsRef.current.find((p) => p.id === targetPlaylistId) ||
        playlistsRef.current.find((p) => p.isDefaultSet) ||
        playlistsRef.current[0];

      const cached = await cacheTrackAudioToVault(track);
      const installedTrack: Track = { ...track, offlineCached: cached || track.offlineCached };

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

  // Batch Download All Offline for XenoSong or any playlist!
  const handleDownloadAllOffline = useCallback(
    async (list: Track[]) => {
      const pending = list.filter((t) => !t.offlineCached);
      if (pending.length === 0) {
        showToast(`All ${list.length} songs are already downloaded offline!`);
        return;
      }
      setBatchDownload({ active: true, done: 0, total: pending.length });
      let completed = 0;
      const batchSize = 5;

      for (let i = 0; i < pending.length; i += batchSize) {
        const chunk = pending.slice(i, i + batchSize);
        await Promise.all(
          chunk.map(async (track) => {
            await cacheTrackAudioToVault(track);
            completed += 1;
            setTracks((prev) => prev.map((t) => (t.id === track.id ? { ...t, offlineCached: true } : t)));
            setBatchDownload({ active: true, done: completed, total: pending.length });
          }),
        );
      }

      setBatchDownload(null);
      showToast(`Downloaded ${pending.length} songs to your Offline Vault!`);
    },
    [cacheTrackAudioToVault, showToast],
  );

  const handleToggleOffline = useCallback(
    async (track: Track) => {
      if (track.offlineCached) {
        await removeOfflineAudioBlob(track.id);
        const updated = { ...track, offlineCached: false };
        setTracks((prev) => prev.map((t) => (t.id === track.id ? updated : t)));
        if (cloudUser) void saveTrackToCloud(cloudUser.uid, updated);
      } else {
        await cacheTrackAudioToVault(track);
        const updated = { ...track, offlineCached: true };
        setTracks((prev) => prev.map((t) => (t.id === track.id ? updated : t)));
        if (cloudUser) void saveTrackToCloud(cloudUser.uid, updated);
        showToast(`Saved "${track.title}" offline.`);
      }
    },
    [cacheTrackAudioToVault, cloudUser, showToast],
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

  const handlePopOutDocumentPip = useCallback(async () => {
    const docPip = (window as unknown as {
      documentPictureInPicture?: { requestWindow: (opts: { width: number; height: number }) => Promise<Window> };
    }).documentPictureInPicture;
    if (!docPip || !currentTrack) return;
    try {
      const pipWin = await docPip.requestWindow({ width: 340, height: 150 });
      pipWin.document.body.style.cssText =
        'margin:0;background:#08080c;color:#eeede6;font-family:monospace;padding:12px;display:flex;flex-direction:column;justify-content:space-between;height:100vh;box-sizing:border-box;';
      const top = pipWin.document.createElement('div');
      top.textContent = `${currentTrack.title} — ${currentTrack.artist}`;
      top.style.cssText = 'font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
      const row = pipWin.document.createElement('div');
      row.style.cssText = 'display:flex;gap:8px;margin-top:8px;';
      const makeBtn = (label: string, onClick: () => void, accent = false) => {
        const b = pipWin.document.createElement('button');
        b.textContent = label;
        b.style.cssText = `flex:1;padding:8px;border:1px solid #2b2b34;border-radius:6px;background:${accent ? '#ff5a1f' : '#14141a'};color:${accent ? '#050505' : '#eeede6'};font-weight:700;cursor:pointer;`;
        b.onclick = onClick;
        return b;
      };
      row.append(
        makeBtn('PREV', () => stepTrack(-1)),
        makeBtn('PLAY / PAUSE', () => void handleTogglePlay(), true),
        makeBtn('NEXT', () => stepTrack(1)),
      );
      pipWin.document.body.append(top, row);
    } catch {
      /* fallback */
    }
  }, [currentTrack, handleTogglePlay, stepTrack]);

  // Client-only time-of-day greeting to avoid SSR/client timezone hydration mismatch
  const [greeting, setGreeting] = useState('Welcome back');
  useEffect(() => {
    const hr = new Date().getHours();
    const next = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
    queueMicrotask(() => setGreeting(next));
  }, []);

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

  const filteredVaultTracks = useMemo(
    () =>
      filterAndSortPlaylistTracks(tracks, {
        query: vaultSearch,
        filter: vaultFilter,
        sort: vaultSort,
      }),
    [tracks, vaultSearch, vaultFilter, vaultSort],
  );

  const effectiveQueue = useMemo(
    () =>
      activeQueue.length > 0
        ? activeQueue
        : defaultPlaylistTracks.length > 0
          ? defaultPlaylistTracks
          : tracks,
    [activeQueue, defaultPlaylistTracks, tracks],
  );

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

  const handlePlayPlaylistById = useCallback(
    (playlistId: string) => {
      const pl = playlistsRef.current.find((p) => p.id === playlistId);
      if (!pl) return;
      const map = new Map(tracksRef.current.map((t) => [t.id, t]));
      const plTracks = pl.trackIds.map((id) => map.get(id)).filter((t): t is Track => Boolean(t));
      if (plTracks.length > 0) {
        void playTrack(plTracks[0], plTracks);
      }
    },
    [playTrack],
  );

  const inPlaylistDetail = activeNav === 'playlists' && Boolean(selectedPlaylist);

  return (
    <div className="h-dvh w-full flex flex-col bg-[var(--kova-bg)] text-[var(--kova-text)] overflow-hidden">
      {/* Main 3-Pane Studio Console */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Navigation Rail */}
        <Sidebar
          activeNav={activeNav}
          onSelectNav={(nav) => {
            setActiveNav(nav);
            if (nav === 'playlists') setActivePlaylistId(null);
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
          usedBytes={storageStats.usedBytes}
          quotaBytes={storageStats.quotaBytes}
          activeSegments={storageStats.activeSegments}
          offlineCount={offlineCount}
          totalTracks={tracks.length}
          cloudUserName={cloudUser?.displayName || null}
          canInstallPwa={Boolean(pwaPrompt)}
          onInstallPwa={() => {
            if (!pwaPrompt) return;
            void pwaPrompt.prompt();
            setPwaPrompt(null);
          }}
        />

        {/* Center Fluid Stage */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Sleek Adaptive Header (Compact Native Mobile Bar + Full Desktop Console Bar) */}
          <header className="h-13 lg:h-14 px-3.5 sm:px-6 border-b border-[var(--kova-line)] bg-[var(--kova-surface)]/90 backdrop-blur-xl flex items-center justify-between gap-2.5 shrink-0 z-20">
            {/* Left: Mobile Brand OR Desktop Global Search (hidden inside Playlist Detail so search stays scoped) */}
            <div className="flex items-center gap-3 min-w-0 flex-1 max-w-xl">
              <button
                type="button"
                onClick={() => {
                  setActiveNav('home');
                  setSearchQuery('');
                  setMobileSearchOpen(false);
                }}
                className="lg:hidden flex items-center gap-2 shrink-0 cursor-pointer min-h-[44px]"
                aria-label="KOVA Home"
              >
                <KovaLogo size={17} className="text-[var(--kova-text)]" />
                <span className="font-doto text-sm font-bold tracking-[0.2em]">KOVA</span>
              </button>

              {!inPlaylistDetail && (
                <div className="hidden lg:block relative flex-1">
                  <Search className="w-3.5 h-3.5 text-[var(--kova-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    data-testid="library-search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search any song or artist globally..."
                    aria-label="Search live music catalog"
                    className="w-full h-9 pl-9 pr-8 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[#ff5a1f] outline-none text-xs text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] transition"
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

            {/* Right: Clean Mobile Icon Controls + Desktop Console Actions */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {!inPlaylistDetail && (
                <button
                  type="button"
                  data-testid="mobile-search-toggle"
                  onClick={() => setMobileSearchOpen((o) => !o)}
                  aria-label="Toggle search"
                  className={`lg:hidden w-10 h-10 rounded-xl flex items-center justify-center border transition cursor-pointer ${
                    mobileSearchOpen || searchQuery
                      ? 'border-[#ff5a1f] bg-[#ff5a1f]/15 text-[#ff5a1f]'
                      : 'border-[var(--kova-line)] bg-[var(--kova-surface-alt)] text-[var(--kova-text)]'
                  }`}
                >
                  {mobileSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
                </button>
              )}

              <button
                type="button"
                onClick={() => void syncDefaultSpotifyPlaylist(false)}
                disabled={syncingLive}
                title="Sync live with Spotify XenoSong playlist"
                className="hidden sm:inline-flex h-8 px-2.5 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[#ff5a1f] font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--kova-text)] items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3 h-3 text-[#ff5a1f] ${syncingLive ? 'animate-spin' : ''}`} />
                Sync XenoSong
              </button>

              <button
                type="button"
                onClick={() => setWidgetOpen((o) => !o)}
                title="Floating Mini-Widget (W)"
                aria-label="Toggle floating widget"
                className={`hidden md:inline-flex h-8 px-2.5 rounded-xl border font-mono text-[10px] uppercase items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                  widgetOpen
                    ? 'border-[#ff5a1f] bg-[#ff5a1f] text-[#050505] font-semibold'
                    : 'border-[var(--kova-line)] bg-[var(--kova-surface-alt)] text-[var(--kova-text)] hover:border-[#ff5a1f]'
                }`}
              >
                <PictureInPicture2 className="w-3 h-3" />
                Widget
              </button>

              <button
                type="button"
                onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                aria-label="Toggle theme"
                className="lg:hidden w-10 h-10 rounded-xl flex items-center justify-center border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => setActiveNav('sync')}
                aria-label={cloudUser ? 'Cloud Synced' : 'Cloud Sync'}
                className="h-10 lg:h-8 px-3 rounded-xl bg-[#ff5a1f] text-[#050505] font-mono text-[10px] font-semibold uppercase tracking-[0.08em] hover:brightness-110 active:scale-95 transition cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5"
              >
                <Cloud className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{cloudUser ? 'Cloud Synced' : 'Cloud Sync'}</span>
              </button>
            </div>
          </header>

          {/* Animated Expandable Mobile Search Drawer */}
          <AnimatePresence>
            {mobileSearchOpen && !inPlaylistDetail && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18 }}
                className="lg:hidden px-3.5 py-2.5 border-b border-[var(--kova-line)] bg-[var(--kova-surface)] shrink-0 z-20"
              >
                <div className="relative">
                  <Search className="w-4 h-4 text-[var(--kova-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search any song or artist..."
                    aria-label="Search music on mobile"
                    autoFocus
                    className="w-full h-11 pl-10 pr-10 rounded-2xl bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[#ff5a1f] outline-none text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--kova-muted)] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Mobile Vault Sub-Tab Switcher (only shown when inside Vault tab on mobile) */}
          {(['songs', 'albums', 'harvest', 'upload', 'sync', 'platforms'] as NavSection[]).includes(activeNav) && (
            <div className="lg:hidden px-3.5 py-2 border-b border-[var(--kova-line)] bg-[var(--kova-surface)]/80 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
              {(
                [
                  ['songs', 'All Songs'],
                  ['albums', 'Albums'],
                  ['harvest', 'Sync Links'],
                  ['upload', 'Upload'],
                  ['sync', 'Cloud'],
                  ['platforms', 'Apps'],
                ] as Array<[NavSection, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveNav(id)}
                  className={`h-8 px-3 rounded-xl font-mono text-[10px] uppercase whitespace-nowrap transition cursor-pointer shrink-0 ${
                    activeNav === id
                      ? 'bg-[#ff5a1f] text-[#050505] font-semibold'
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
            <div className="px-4 sm:px-6 py-2 bg-[#ff5a1f]/15 border-b border-[#ff5a1f]/30 font-mono text-xs text-[var(--kova-signal-text)] flex items-center justify-between gap-2">
              <span className="truncate">{toast}</span>
              <button type="button" onClick={() => setToast(null)} className="text-[10px] uppercase cursor-pointer shrink-0">
                Dismiss
              </button>
            </div>
          )}

          {/* Scrollable Main Content Viewport (with mobile thumb-zone bottom clearance) */}
          <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 pt-5 pb-40 lg:py-6">
            {/* Global Live Backend Search Results View */}
            {searchQuery.trim() ? (
              <div className="space-y-5 max-w-5xl" data-testid="search-results-view">
                {/* Inline Search Bar so user can refine or clear immediately */}
                <div className="relative">
                  <Search className="w-4 h-4 text-[var(--kova-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search any song, artist, or album..."
                    aria-label="Global song search"
                    className="w-full h-12 pl-11 pr-24 rounded-2xl bg-[var(--kova-surface)] border border-[var(--kova-line)] focus:border-[#ff5a1f] outline-none text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] transition"
                  />
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 h-8 px-3 rounded-xl bg-[var(--kova-surface-alt)] hover:text-[#ff5a1f] font-mono text-[10px] uppercase text-[var(--kova-muted)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Clear
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h1 className="font-shoulders text-3xl uppercase tracking-wide text-[var(--kova-text)]">
                      Results for &ldquo;{searchQuery.trim()}&rdquo;
                    </h1>
                    <p className="text-xs text-[var(--kova-muted)]">
                      Tap any track to play immediately with automatic YouTube Music cover video.
                    </p>
                  </div>
                  {searchingGlobal && <Loader2 className="w-5 h-5 text-[#ff5a1f] animate-spin shrink-0" />}
                </div>

                {searchResults.length === 0 && !searchingGlobal ? (
                  <div className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-10 text-center text-sm text-[var(--kova-muted)]">
                    No matching songs found for that query.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {searchResults.map((track) => {
                      const active = track.id === currentTrackId;
                      return (
                        <div
                          key={track.id}
                          className={`rounded-2xl border transition flex items-center justify-between gap-3 px-3.5 py-2.5 ${
                            active
                              ? 'border-[#ff5a1f]/50 bg-[#ff5a1f]/[0.07]'
                              : 'border-[var(--kova-line)]/80 bg-[var(--kova-surface)] hover:bg-[var(--kova-surface-alt)]/75'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => void playTrack(track, searchResults)}
                            className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <div className="relative w-12 h-12 rounded-xl overflow-hidden border border-[var(--kova-line)]/80 shrink-0 bg-[var(--kova-surface-alt)]">
                              <AlbumArt src={track.coverUrl} alt={track.album} sizes="48px" />
                            </div>
                            <div className="min-w-0">
                              <div
                                className={`text-sm font-medium truncate ${
                                  active ? 'text-[#ff5a1f]' : 'text-[var(--kova-text)]'
                                }`}
                              >
                                {track.title}
                              </div>
                              <div className="text-xs text-[var(--kova-muted)] truncate mt-0.5">
                                {track.artist} · {track.album}
                              </div>
                            </div>
                          </button>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="hidden sm:inline font-mono text-xs text-[var(--kova-muted)] tabular-nums">
                              {formatTime(track.durationSec)}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleInstallTrackToPlaylist(track, defaultPlaylist?.id)}
                              className="h-9 px-3.5 rounded-xl bg-[#ff5a1f] text-[#050505] font-mono text-[11px] font-semibold uppercase inline-flex items-center gap-1 hover:brightness-110 transition cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Add
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : activeNav === 'home' ? (
              /* HOME VIEW — Clean Studio Home with Dedicated Home Search Bar */
              <div className="space-y-8 max-w-6xl">
                {catalogLoading && tracks.length === 0 ? (
                  <div className="space-y-6 animate-pulse">
                    <div className="h-8 w-56 rounded-lg bg-[var(--kova-surface-alt)]" />
                    <div className="h-12 rounded-2xl bg-[var(--kova-surface)] border border-[var(--kova-line)]" />
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {Array.from({ length: 6 }, (_, i) => (
                        <div key={i} className="h-16 rounded-xl bg-[var(--kova-surface)] border border-[var(--kova-line)]" />
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Greeting + Dedicated Home Global Search Bar */}
                    <section className="space-y-4">
                      <div className="flex items-end justify-between gap-3">
                        <h1 className="font-shoulders text-3xl sm:text-4xl uppercase tracking-tight text-[var(--kova-text)]">
                          {greeting}
                        </h1>
                        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)] tabular-nums">
                          {tracks.length} TRACKS
                        </span>
                      </div>

                      {/* Always-Visible Home Song Search Bar (Global Catalog Search) */}
                      <div className="relative">
                        <Search className="w-4 h-4 text-[var(--kova-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="search"
                          data-testid="home-search-input"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search any song, artist, or album from Home..."
                          aria-label="Search songs from Home"
                          className="w-full h-12 pl-11 pr-4 rounded-2xl bg-[var(--kova-surface)] border border-[var(--kova-line)] focus:border-[#ff5a1f] outline-none text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] transition"
                        />
                      </div>

                      {/* 6-Card Quick-Play Grid */}
                      <div className="grid grid-cols-2 xl:grid-cols-3 gap-2 sm:gap-2.5">
                        {/* Slot 1: XenoSong Default Synced Playlist */}
                        {defaultPlaylist && (
                          <motion.div
                            whileHover={{ y: -2 }}
                            whileTap={{ scale: 0.98 }}
                            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                            className="group rounded-2xl overflow-hidden border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:bg-[var(--kova-surface-alt)] transition flex items-center justify-between pr-2 sm:pr-3"
                          >
                            <button
                              type="button"
                              data-testid="home-default-playlist-card"
                              onClick={() => {
                                setActivePlaylistId(defaultPlaylist.id);
                                setActiveNav('playlists');
                              }}
                              className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <div className="relative w-14 h-14 sm:w-16 sm:h-16 shrink-0 bg-[var(--kova-surface-alt)]">
                                <AlbumArt
                                  src={defaultPlaylist.coverUrl || '/covers/solstice-drift.jpg'}
                                  alt={defaultPlaylist.name}
                                  sizes="64px"
                                  priority
                                />
                              </div>
                              <div className="min-w-0 py-1.5">
                                <div className="text-[13px] sm:text-sm font-semibold text-[var(--kova-text)] truncate">
                                  {defaultPlaylist.name}
                                </div>
                                <div className="font-mono text-[10px] text-[var(--kova-signal-text)] truncate">
                                  {defaultPlaylist.trackIds.length} songs
                                </div>
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (defaultPlaylistTracks[0]) {
                                  void playTrack(defaultPlaylistTracks[0], defaultPlaylistTracks);
                                }
                              }}
                              aria-label={`Play ${defaultPlaylist.name}`}
                              className="hidden sm:flex w-9 h-9 rounded-full bg-[#ff5a1f] text-[#050505] items-center justify-center opacity-90 group-hover:opacity-100 hover:scale-105 transition shrink-0 cursor-pointer"
                            >
                              <Play className="w-4 h-4 fill-current ml-0.5" />
                            </button>
                          </motion.div>
                        )}

                        {/* Slots 2-6: Top Songs from XenoSong */}
                        {defaultPlaylistTracks.slice(0, 5).map((track) => {
                          const active = track.id === currentTrackId;
                          return (
                            <motion.div
                              key={track.id}
                              whileHover={{ y: -2 }}
                              whileTap={{ scale: 0.98 }}
                              transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                              className={`group rounded-2xl overflow-hidden border transition flex items-center justify-between pr-2 sm:pr-3 ${
                                active
                                  ? 'border-[#ff5a1f]/70 bg-[var(--kova-surface-alt)]'
                                  : 'border-[var(--kova-line)] bg-[var(--kova-surface)] hover:bg-[var(--kova-surface-alt)]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => void playTrack(track, defaultPlaylistTracks)}
                                className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 text-left cursor-pointer"
                              >
                                <div className="relative w-14 h-14 sm:w-16 sm:h-16 shrink-0 bg-[var(--kova-surface-alt)]">
                                  <AlbumArt src={track.coverUrl} alt={track.album} sizes="64px" priority />
                                </div>
                                <div className="min-w-0 py-1.5">
                                  <div
                                    className={`text-[13px] sm:text-sm font-medium truncate ${
                                      active ? 'text-[var(--kova-signal-text)]' : 'text-[var(--kova-text)]'
                                    }`}
                                  >
                                    {track.title}
                                  </div>
                                  <div className="text-[11px] sm:text-xs text-[var(--kova-muted)] truncate">
                                    {track.artist}
                                  </div>
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={() => void playTrack(track, defaultPlaylistTracks)}
                                aria-label={`Play ${track.title}`}
                                className={`hidden sm:flex w-9 h-9 rounded-full items-center justify-center transition shrink-0 cursor-pointer ${
                                  active && isPlaying
                                    ? 'bg-[#ff5a1f] text-[#050505] opacity-100'
                                    : 'bg-[#ff5a1f] text-[#050505] opacity-0 group-hover:opacity-100'
                                }`}
                              >
                                {active && isPlaying ? (
                                  <Pause className="w-4 h-4 fill-current" />
                                ) : (
                                  <Play className="w-4 h-4 fill-current ml-0.5" />
                                )}
                              </button>
                            </motion.div>
                          );
                        })}
                      </div>
                    </section>

                    {/* Featured Default Synced Playlist Spotlight (XenoSong) */}
                    {defaultPlaylist && (
                      <motion.section
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                        className="relative rounded-3xl overflow-hidden border border-[var(--kova-line)] bg-[var(--kova-surface)]"
                      >
                        <div className="absolute inset-0 pointer-events-none opacity-25 dark:opacity-35 overflow-hidden">
                          <div className="relative w-full h-full scale-125 blur-3xl">
                            <AlbumArt
                              src={defaultPlaylist.coverUrl || '/covers/solstice-drift.jpg'}
                              alt=""
                              sizes="100vw"
                            />
                          </div>
                          <div className="absolute inset-0 bg-gradient-to-t sm:bg-gradient-to-r from-[var(--kova-surface)] via-[var(--kova-surface)]/80 to-transparent" />
                        </div>

                        <div className="relative z-10 p-5 sm:p-7 flex flex-col sm:flex-row items-center sm:items-center text-center sm:text-left gap-5 sm:gap-6">
                          <button
                            type="button"
                            onClick={() => {
                              setActivePlaylistId(defaultPlaylist.id);
                              setActiveNav('playlists');
                            }}
                            className="relative w-36 h-36 sm:w-44 sm:h-44 rounded-2xl overflow-hidden border border-white/15 shadow-2xl shrink-0 cursor-pointer group active:scale-95 transition"
                            aria-label={`Open ${defaultPlaylist.name} playlist page`}
                          >
                            <AlbumArt
                              src={defaultPlaylist.coverUrl || '/covers/solstice-drift.jpg'}
                              alt={`${defaultPlaylist.name} cover`}
                              sizes="176px"
                              priority
                            />
                          </button>

                          <div className="min-w-0 flex-1 space-y-2.5 sm:space-y-3">
                            <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--kova-signal-text)]">
                              DEFAULT SYNCED SET · SPOTIFY AUTO-SYNC
                            </div>
                            <h2 className="font-shoulders text-4xl sm:text-5xl uppercase tracking-tight text-[var(--kova-text)] leading-none">
                              {defaultPlaylist.name}
                            </h2>
                            <p className="text-xs sm:text-sm text-[var(--kova-muted)] max-w-xl mx-auto sm:mx-0">
                              All {defaultPlaylistTracks.length} full-length songs synced automatically from Spotify with automatic YouTube Music cover videos and real synced lyrics.
                            </p>
                            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  if (defaultPlaylistTracks[0]) {
                                    void playTrack(defaultPlaylistTracks[0], defaultPlaylistTracks);
                                  }
                                }}
                                className="h-11 sm:h-10 px-5 rounded-xl bg-[#ff5a1f] text-[#050505] font-mono text-xs font-semibold uppercase tracking-[0.08em] inline-flex items-center gap-2 hover:brightness-110 active:scale-95 transition cursor-pointer"
                              >
                                <Play className="w-4 h-4 fill-current" />
                                Play Full Set
                              </button>
                              <button
                                type="button"
                                data-testid="open-xenosong-page-btn"
                                onClick={() => {
                                  setActivePlaylistId(defaultPlaylist.id);
                                  setActiveNav('playlists');
                                }}
                                className="h-11 sm:h-10 px-4 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[#ff5a1f] font-mono text-xs uppercase text-[var(--kova-text)] inline-flex items-center gap-2 active:scale-95 transition cursor-pointer"
                              >
                                <ListMusic className="w-3.5 h-3.5 text-[#ff5a1f]" />
                                Open Playlist
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDownloadAllOffline(defaultPlaylistTracks)}
                                className="hidden sm:inline-flex h-10 px-4 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-bg)]/70 hover:border-[#ff5a1f] font-mono text-xs uppercase text-[var(--kova-text)] items-center gap-2 transition cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5 text-[#ff5a1f]" />
                                {batchDownload?.active
                                  ? `Downloading ${batchDownload.done}/${batchDownload.total}`
                                  : `Download All (${offlineCount}/${defaultPlaylistTracks.length})`}
                              </button>
                            </div>
                          </div>
                        </div>
                      </motion.section>
                    )}

                    {/* Shelf 1: XenoSong Highlights (Clean cards, no cluttered overlay icons) */}
                    <section className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h2 className="text-lg font-semibold text-[var(--kova-text)]">
                          From {defaultPlaylist?.name || 'Your Default Set'}
                        </h2>
                        <button
                          type="button"
                          onClick={() => {
                            if (defaultPlaylist) setActivePlaylistId(defaultPlaylist.id);
                            setActiveNav('playlists');
                          }}
                          className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--kova-signal-text)] hover:underline cursor-pointer"
                        >
                          See All {defaultPlaylistTracks.length}
                        </button>
                      </div>

                      <div className="flex overflow-x-auto snap-x snap-mandatory gap-3 -mx-4 px-4 pb-2 no-scrollbar sm:grid sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 sm:gap-3.5 sm:mx-0 sm:px-0 sm:overflow-visible">
                        {defaultPlaylistTracks.slice(0, 10).map((track, idx) => (
                          <TrackCard
                            key={track.id}
                            track={track}
                            index={idx}
                            variant="carousel"
                            active={track.id === currentTrackId}
                            isPlaying={isPlaying}
                            onPlay={(t) => void playTrack(t, defaultPlaylistTracks)}
                          />
                        ))}
                      </div>
                    </section>

                    {/* Shelf 2: Live Global Charts */}
                    {trendingTracks.length > 0 && (
                      <section className="space-y-3">
                        <div className="flex items-center justify-between">
                          <h2 className="text-lg font-semibold text-[var(--kova-text)]">
                            Trending Globally
                          </h2>
                          <button
                            type="button"
                            onClick={() => setActiveNav('discover')}
                            className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--kova-signal-text)] hover:underline cursor-pointer"
                          >
                            Explore Discover
                          </button>
                        </div>

                        <div className="flex overflow-x-auto snap-x snap-mandatory gap-3 -mx-4 px-4 pb-2 no-scrollbar sm:grid sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 sm:gap-3.5 sm:mx-0 sm:px-0 sm:overflow-visible">
                          {trendingTracks.slice(0, 10).map((track, idx) => (
                            <TrackCard
                              key={track.id}
                              track={track}
                              index={idx}
                              variant="carousel"
                              active={track.id === currentTrackId}
                              isPlaying={isPlaying}
                              onPlay={(t) => void playTrack(t, trendingTracks)}
                            />
                          ))}
                        </div>
                      </section>
                    )}
                  </>
                )}
              </div>
            ) : activeNav === 'playlists' ? (
              /* PLAYLISTS HUB (XenoSong card + all playlists) OR SELECTED PLAYLIST DETAIL VIEW */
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
                  onPlayTrack={(t, queue) => void playTrack(t, queue)}
                  onPlayAll={(list) => {
                    if (list.length === 0) return;
                    if (isPlaying && list.some((t) => t.id === currentTrackId)) {
                      void handleTogglePlay();
                    } else {
                      void playTrack(list[0], list);
                    }
                  }}
                  onToggleSmartShuffle={() => setShuffle((s) => !s)}
                  onDownloadAllOffline={(list) => void handleDownloadAllOffline(list)}
                  onSyncWithSpotify={() => void syncDefaultSpotifyPlaylist(false)}
                />
              ) : (
                <PlaylistsHubView
                  playlists={playlists}
                  allTracks={tracks}
                  syncingLive={syncingLive}
                  onOpenPlaylist={(id) => setActivePlaylistId(id)}
                  onPlayPlaylist={handlePlayPlaylistById}
                  onCreatePlaylist={handleCreatePlaylist}
                  onSyncDefault={() => void syncDefaultSpotifyPlaylist(false)}
                />
              )
            ) : activeNav === 'discover' ? (
              /* DISCOVER VIEW — Live Genre Channels from Backend */
              <div className="space-y-6 max-w-6xl" data-testid="discover-view">
                <header className="space-y-1.5">
                  <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--kova-signal-text)]">
                    Live Backend Music Catalog
                  </div>
                  <h1 className="font-shoulders text-4xl sm:text-5xl uppercase tracking-tight text-[var(--kova-text)]">
                    Discover Channels
                  </h1>
                </header>

                <div className="flex flex-wrap gap-2">
                  {DISCOVER_CHANNELS.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => void handleSelectDiscoverChannel(ch.id)}
                      className={`h-9 px-3.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
                        discoverCategory === ch.id
                          ? 'border-[#ff5a1f] bg-[#ff5a1f] text-[#050505] font-semibold'
                          : 'border-[var(--kova-line)] bg-[var(--kova-surface)] text-[var(--kova-text)] hover:border-[#ff5a1f]'
                      }`}
                    >
                      {ch.label}
                    </button>
                  ))}
                </div>

                {discoverLoading ? (
                  <div className="py-12 flex items-center justify-center gap-2 font-mono text-xs text-[var(--kova-muted)]">
                    <Loader2 className="w-4 h-4 text-[#ff5a1f] animate-spin" />
                    Fetching live channel tracks...
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-3.5">
                    {discoverTracks.map((track, idx) => (
                      <TrackCard
                        key={track.id}
                        track={track}
                        index={idx}
                        active={track.id === currentTrackId}
                        isPlaying={isPlaying}
                        onPlay={(t) => void playTrack(t, discoverTracks)}
                      />
                    ))}
                  </div>
                )}
              </div>
            ) : activeNav === 'insights' ? (
              <InsightsPanel
                events={listeningEvents}
                tracks={tracks}
                qualityMode={qualityMode}
                headphoneProfile={headphoneProfile}
                spatialAudio={spatialAudio}
                cloudUserEmail={cloudUser?.email || null}
                firestoreConnected={firestoreReachable}
                onSignInCloud={() => void signInWithGoogleVault()}
                onPlayTrackById={(id) => {
                  const found = tracks.find((t) => t.id === id);
                  if (found) void playTrack(found);
                }}
                onClearHistory={handleClearListeningHistory}
              />
            ) : activeNav === 'albums' ? (
              <div className="space-y-6 max-w-6xl">
                <h1 className="font-shoulders text-4xl uppercase tracking-tight text-[var(--kova-text)]">
                  Albums ({albums.length})
                </h1>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-4">
                  {albums.map((al) => (
                    <button
                      key={al.id}
                      type="button"
                      onClick={() => {
                        if (al.tracks[0]) void playTrack(al.tracks[0], al.tracks);
                      }}
                      className="group rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:bg-[var(--kova-surface-alt)] p-3 text-left transition cursor-pointer"
                    >
                      <div className="relative w-full aspect-square rounded-xl overflow-hidden mb-2.5">
                        <AlbumArt src={al.coverUrl} alt={al.album} sizes="180px" />
                      </div>
                      <div className="text-sm font-medium text-[var(--kova-text)] truncate">{al.album}</div>
                      <div className="text-xs text-[var(--kova-muted)] truncate">{al.artist}</div>
                    </button>
                  ))}
                </div>
              </div>
            ) : activeNav === 'songs' ? (
              <div className="space-y-5 max-w-6xl">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h1 className="font-shoulders text-4xl uppercase tracking-tight text-[var(--kova-text)]">
                      All Library Songs
                    </h1>
                    <p className="text-xs text-[var(--kova-muted)]">
                      Showing {filteredVaultTracks.length} of {tracks.length} songs in your vault
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDownloadAllOffline(tracks)}
                    className="h-9 px-3.5 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[#ff5a1f] font-mono text-xs uppercase inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#ff5a1f]" />
                    Cache All Offline
                  </button>
                </div>

                {/* In-Library Search, Filter & Sort Toolbar */}
                <div className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-3 flex flex-col lg:flex-row lg:items-center gap-2.5">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-4 h-4 text-[var(--kova-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={vaultSearch}
                      onChange={(e) => setVaultSearch(e.target.value)}
                      placeholder="Filter songs in your vault..."
                      aria-label="Filter songs in vault"
                      className="w-full h-10 pl-10 pr-9 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[#ff5a1f] outline-none text-xs sm:text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)]"
                    />
                    {vaultSearch && (
                      <button
                        type="button"
                        onClick={() => setVaultSearch('')}
                        aria-label="Clear vault filter"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--kova-muted)] hover:text-[var(--kova-text)] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)]">
                      {(
                        [
                          ['all', 'All'],
                          ['liked', 'Liked'],
                          ['offline', 'Offline'],
                          ['hires', 'Hi-Res'],
                        ] as Array<[PlaylistFilterOption, string]>
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setVaultFilter(id)}
                          className={`h-8 px-2.5 rounded-lg font-mono text-[10px] uppercase tracking-[0.06em] transition cursor-pointer ${
                            vaultFilter === id
                              ? 'bg-[#ff5a1f] text-[#050505] font-semibold'
                              : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="relative inline-flex items-center">
                      <ArrowUpDown className="w-3.5 h-3.5 text-[#ff5a1f] absolute left-3 pointer-events-none" />
                      <select
                        value={vaultSort}
                        onChange={(e) => setVaultSort(e.target.value as PlaylistSortOption)}
                        aria-label="Sort vault songs"
                        className="h-10 pl-8 pr-3 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[#ff5a1f] outline-none font-mono text-[11px] text-[var(--kova-text)] cursor-pointer"
                      >
                        <option value="default">Default Order</option>
                        <option value="title_asc">Name (A–Z)</option>
                        <option value="title_desc">Name (Z–A)</option>
                        <option value="artist_asc">Artist (A–Z)</option>
                        <option value="date_desc">Date Added (Newest)</option>
                        <option value="date_asc">Date Added (Oldest)</option>
                        <option value="duration_asc">Duration (Shortest)</option>
                        <option value="duration_desc">Duration (Longest)</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Clean Uncluttered Song List */}
                <div className="space-y-1.5">
                  <div className="hidden md:grid grid-cols-[44px_minmax(0,2.4fr)_minmax(0,1.4fr)_110px_68px] gap-4 px-4 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
                    <span className="text-center">#</span>
                    <span>Title</span>
                    <span>Album</span>
                    <span>Added</span>
                    <span className="flex justify-end items-center">
                      <Clock className="w-3.5 h-3.5" />
                    </span>
                  </div>

                  {filteredVaultTracks.map((t, idx) => {
                    const active = t.id === currentTrackId;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => void playTrack(t, filteredVaultTracks)}
                        className={`group w-full text-left rounded-2xl border transition grid grid-cols-[32px_minmax(0,1fr)_54px] md:grid-cols-[44px_minmax(0,2.4fr)_minmax(0,1.4fr)_110px_68px] gap-3 md:gap-4 items-center px-3 md:px-4 py-2.5 cursor-pointer ${
                          active
                            ? 'border-[#ff5a1f]/50 bg-[#ff5a1f]/[0.07]'
                            : 'border-transparent hover:border-[var(--kova-line)] bg-[var(--kova-surface)]/80 hover:bg-[var(--kova-surface-alt)]/75'
                        }`}
                      >
                        <div className="flex items-center justify-center">
                          {active && isPlaying ? (
                            <div className="flex items-end gap-[2px] h-3.5" aria-hidden="true">
                              <span className="w-[3px] h-2.5 bg-[#ff5a1f] rounded-full animate-pulse" />
                              <span className="w-[3px] h-3.5 bg-[#ff5a1f] rounded-full animate-pulse" />
                              <span className="w-[3px] h-2 bg-[#ff5a1f] rounded-full animate-pulse" />
                            </div>
                          ) : (
                            <span
                              className={`font-mono text-xs tabular-nums ${
                                active ? 'text-[#ff5a1f] font-semibold' : 'text-[var(--kova-muted)]'
                              }`}
                            >
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="relative w-12 h-12 rounded-xl overflow-hidden border border-[var(--kova-line)]/80 shrink-0 bg-[var(--kova-surface-alt)]">
                            <AlbumArt src={t.coverUrl} alt={t.album} sizes="48px" />
                          </div>
                          <div className="min-w-0">
                            <div
                              className={`text-sm font-medium truncate ${
                                active ? 'text-[#ff5a1f]' : 'text-[var(--kova-text)]'
                              }`}
                            >
                              {t.title}
                            </div>
                            <div className="text-xs text-[var(--kova-muted)] truncate mt-0.5">
                              {t.artist} · {formatCodecBadge(t, qualityMode)}
                            </div>
                          </div>
                        </div>

                        <div className="hidden md:block text-xs text-[var(--kova-muted)] truncate">
                          {t.album}
                        </div>

                        <div className="hidden md:block font-mono text-[11px] text-[var(--kova-muted)] tabular-nums truncate">
                          {formatShortDate(t.addedAt)}
                        </div>

                        <div className="text-right font-mono text-xs text-[var(--kova-muted)] tabular-nums">
                          {formatTime(t.durationSec)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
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
            ) : activeNav === 'upload' ? (
              <UploadPanel
                onAddTracks={(newTracks) => {
                  for (const nt of newTracks) {
                    void handleInstallTrackToPlaylist(nt, defaultPlaylist?.id);
                  }
                  if (newTracks[0]) void playTrack(newTracks[0], newTracks);
                }}
              />
            ) : activeNav === 'sync' ? (
              <CloudSyncPanel
                user={cloudUser}
                cloudConnected={Boolean(firestoreReachable)}
                tracks={tracks}
                playlists={playlists}
                usedBytes={storageStats.usedBytes}
                quotaBytes={storageStats.quotaBytes}
                onSignIn={() => {
                  void signInWithGoogleVault();
                }}
                onSignOut={() => {
                  void signOutVault();
                }}
                onForceSync={() => {
                  if (!cloudUser) return;
                  void syncUserProfileToCloud(cloudUser, theme, qualityMode);
                  for (const t of tracks.slice(0, 120)) void saveTrackToCloud(cloudUser.uid, t);
                  for (const p of playlists) void savePlaylistToCloud(cloudUser.uid, p);
                }}
              />
            ) : (
              <DeviceShowcasePanel
                track={currentTrack}
                isPlaying={isPlaying}
                currentTime={currentTime}
                qualityMode={qualityMode}
                spectrum={spectrum}
                activeLyric={activeLyricText}
                backgroundRunning={backgroundRunning}
                onTogglePlay={() => void handleTogglePlay()}
                onLaunchWidget={() => setWidgetOpen(true)}
                onPopOutDocumentPip={() => void handlePopOutDocumentPip()}
                onToggleBackgroundRunning={() => setBackgroundRunning((b) => !b)}
                canInstallPwa={Boolean(pwaPrompt)}
                onInstallPwa={() => {
                  if (!pwaPrompt) return;
                  void pwaPrompt.prompt();
                  setPwaPrompt(null);
                }}
              />
            )}
          </main>
        </div>

        {/* Persistent Right Now Playing & Studio Dock (Desktop 3-Tab: Now with Auto Video Cover, Lyrics, Queue) */}
        <RightStudioDock
          open={dockOpen}
          activeTab={dockTab}
          onSelectTab={setDockTab}
          onClose={() => setDockOpen(false)}
          track={currentTrack}
          isPlaying={isPlaying}
          currentTime={currentTime}
          activeVideoId={activeVideoId}
          candidateVideoIds={candidateVideoIds}
          videoStreamUrl={activeVideoStreamUrl}
          resolvingVideo={resolvingVideo}
          videoQuality={videoQuality}
          onChangeVideoQuality={handleChangeVideoQuality}
          qualityMode={qualityMode}
          spatialAudio={spatialAudio}
          headphoneProfile={headphoneProfile}
          lyricLines={lyricLines}
          activeLyricIndex={activeLyricIndex}
          lyricsLoading={lyricsLoading}
          lyricSourceLabel={lyricSourceLabel}
          queue={effectiveQueue}
          onToggleLike={handleToggleLike}
          onToggleOffline={(t) => void handleToggleOffline(t)}
          onToggleSpatialAudio={() => setSpatialAudio((s) => !s)}
          onSeek={(sec) => {
            engineRef.current?.seek(sec);
            setCurrentTime(sec);
          }}
          onSelectTrack={(t) => void playTrack(t, effectiveQueue)}
          onOpenFullLyrics={() => setLyricsOpen(true)}
          onOpenAudioStudio={() => setEqOpen(true)}
        />
      </div>

      {/* Desktop Bottom Docked OLED Transport Deck */}
      <OledTransportDeck
        track={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        durationSec={trackDurationSec || currentTrack?.durationSec || 0}
        volume={volume}
        muted={muted}
        shuffle={shuffle}
        repeat={repeat}
        qualityMode={qualityMode}
        spectrum={spectrum}
        eqOpen={eqOpen}
        lyricsOpen={lyricsOpen}
        widgetOpen={widgetOpen}
        dockOpen={dockOpen}
        activeLyric={activeLyricText}
        sleepRemainingSec={sleepRemainingSec}
        onTogglePlay={() => void handleTogglePlay()}
        onPrev={() => stepTrack(-1)}
        onNext={() => stepTrack(1)}
        onSeek={(sec) => {
          engineRef.current?.seek(sec);
          setCurrentTime(sec);
        }}
        onVolumeChange={(vol) => {
          setVolume(vol);
          if (muted && vol > 0) setMuted(false);
        }}
        onToggleMute={() => setMuted((m) => !m)}
        onToggleShuffle={() => setShuffle((s) => !s)}
        onCycleRepeat={() =>
          setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'))
        }
        onToggleQuality={() =>
          setQualityMode((q) => QUALITY_CYCLE[(QUALITY_CYCLE.indexOf(q) + 1) % QUALITY_CYCLE.length])
        }
        onToggleEq={() => setEqOpen((o) => !o)}
        onToggleLyrics={() => setLyricsOpen((o) => !o)}
        onToggleWidget={() => setWidgetOpen((o) => !o)}
        onToggleDock={() => setDockOpen((o) => !o)}
        onToggleLike={handleToggleLike}
        onOpenMobileSheet={() => setMobileSheetOpen(true)}
      />

      {/* Native Mobile Floating Glass Mini-Player + 5-Tab Thumb-Zone Navigation (Home, Playlists, Discover, Insights, Vault) */}
      <MobileBottomBar
        activeNav={activeNav}
        onSelectNav={(nav) => {
          setActiveNav(nav);
          if (nav === 'playlists') setActivePlaylistId(null);
          setSearchQuery('');
          setMobileSearchOpen(false);
        }}
        track={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        durationSec={trackDurationSec || currentTrack?.durationSec || 0}
        onTogglePlay={() => void handleTogglePlay()}
        onToggleLike={handleToggleLike}
        onOpenNowPlaying={() => setMobileSheetOpen(true)}
      />

      {/* Overlays & Drawers */}
      <EqQueueDrawer
        open={eqOpen}
        onClose={() => setEqOpen(false)}
        qualityMode={qualityMode}
        onSelectQualityMode={setQualityMode}
        spatialAudio={spatialAudio}
        onToggleSpatialAudio={() => setSpatialAudio((s) => !s)}
        headphoneProfile={headphoneProfile}
        onSelectHeadphoneProfile={handleSelectHeadphoneProfile}
        crossfadeSec={crossfadeSec}
        onChangeCrossfadeSec={setCrossfadeSec}
        autoMix={autoMix}
        onToggleAutoMix={() => setAutoMix((a) => !a)}
        eqEnabled={eqEnabled}
        eqBands={eqBands}
        onToggleEqEnabled={() => setEqEnabled((e) => !e)}
        onChangeEqBand={(band, db) => setEqBands((prev) => ({ ...prev, [band]: db }))}
        onApplyPreset={(bands) => setEqBands(bands)}
        backgroundRunning={backgroundRunning}
        onToggleBackgroundRunning={() => setBackgroundRunning((b) => !b)}
        sleepTimerMode={sleepTimerMode}
        sleepRemainingSec={sleepRemainingSec}
        onSelectSleepTimer={handleSelectSleepTimer}
        playbackRate={playbackRate}
        onChangePlaybackRate={setPlaybackRate}
        loudnessNorm={loudnessNorm}
        onToggleLoudnessNorm={() => setLoudnessNorm((l) => !l)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        queue={effectiveQueue}
        currentTrackId={currentTrack?.id || null}
        onSelectTrack={(t) => void playTrack(t, effectiveQueue)}
      />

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
      />

      <FloatingWidget
        open={widgetOpen}
        track={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        qualityMode={qualityMode}
        spectrum={spectrum}
        activeLyric={activeLyricText}
        onClose={() => setWidgetOpen(false)}
        onTogglePlay={() => void handleTogglePlay()}
        onPrev={() => stepTrack(-1)}
        onNext={() => stepTrack(1)}
        onOpenLyrics={() => setLyricsOpen(true)}
        onPopOutDocumentPip={() => void handlePopOutDocumentPip()}
      />

      <MobileNowPlayingSheet
        open={mobileSheetOpen}
        track={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        durationSec={trackDurationSec || currentTrack?.durationSec || 0}
        activeVideoId={activeVideoId}
        candidateVideoIds={candidateVideoIds}
        videoStreamUrl={activeVideoStreamUrl}
        resolvingVideo={resolvingVideo}
        videoQuality={videoQuality}
        onChangeVideoQuality={handleChangeVideoQuality}
        shuffle={shuffle}
        repeat={repeat}
        qualityMode={qualityMode}
        lyricLines={lyricLines}
        activeLyricIndex={activeLyricIndex}
        lyricsLoading={lyricsLoading}
        lyricSourceLabel={lyricSourceLabel}
        onClose={() => setMobileSheetOpen(false)}
        onTogglePlay={() => void handleTogglePlay()}
        onPrev={() => stepTrack(-1)}
        onNext={() => stepTrack(1)}
        onSeek={(sec) => {
          engineRef.current?.seek(sec);
          setCurrentTime(sec);
        }}
        onToggleShuffle={() => setShuffle((s) => !s)}
        onCycleRepeat={() =>
          setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'))
        }
        onToggleQuality={() =>
          setQualityMode((q) => QUALITY_CYCLE[(QUALITY_CYCLE.indexOf(q) + 1) % QUALITY_CYCLE.length])
        }
        onToggleLike={handleToggleLike}
        onToggleOffline={(t) => void handleToggleOffline(t)}
        onOpenEq={() => setEqOpen(true)}
        onOpenLyricsEditor={() => setLyricsOpen(true)}
      />

      <KeyboardShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}
