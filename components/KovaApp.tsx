'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  Play,
  Pause,
  Heart,
  HardDriveDownload,
  Plus,
  Sun,
  Moon,
  Home,
  Disc3,
  Music2,
  ListMusic,
  Radio,
  Cloud,
  MonitorSmartphone,
  Upload,
  Check,
  WifiOff,
  SlidersHorizontal,
  RefreshCw,
  Mic2,
  PictureInPicture2,
  Keyboard,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { INITIAL_PLAYLISTS, INITIAL_TRACKS } from '@/lib/catalog';
import {
  computeStorageStats,
  filterTracks,
  formatBytes,
  formatCodecBadge,
  formatTime,
  groupTracksIntoAlbums,
} from '@/lib/audio-utils';
import { getActiveLyricIndex, getFallbackLrcForTrack, parseLrc } from '@/lib/lyrics-engine';
import { KovaAudioEngine } from '@/lib/audio-engine';
import { KovaBackgroundDaemon } from '@/lib/background-daemon';
import {
  listOfflineTrackIds,
  removeOfflineAudioBlob,
  renderProceduralWavBlob,
  saveOfflineAudioBlob,
} from '@/lib/offline-vault';
import {
  savePlaylistToCloud,
  saveTrackToCloud,
  signInWithGoogleVault,
  signOutVault,
  subscribeAuth,
  subscribeUserPlaylists,
  subscribeUserTracks,
  syncUserProfileToCloud,
  verifyFirestoreConnection,
} from '@/lib/firebase';
import { usePWAInstall } from '@/hooks/use-pwa';
import type {
  ConnectedAccount,
  EqBands,
  LyricLine,
  NavSection,
  Playlist,
  QualityMode,
  SleepTimerMode,
  ThemeMode,
  Track,
} from '@/lib/types';
import { KovaLogo } from './KovaLogo';
import { Sidebar } from './Sidebar';
import { OledTransportDeck } from './OledTransportDeck';
import { MobileNowPlayingSheet } from './MobileNowPlayingSheet';
import { EqQueueDrawer } from './EqQueueDrawer';
import { LyricsDrawer } from './LyricsDrawer';
import { FloatingWidget } from './FloatingWidget';
import { KeyboardShortcutsModal } from './KeyboardShortcutsModal';
import { UploadPanel } from './UploadPanel';
import { HarvestPanel } from './HarvestPanel';
import { CloudSyncPanel } from './CloudSyncPanel';
import { DeviceShowcasePanel } from './DeviceShowcasePanel';

const STORAGE_TRACKS_KEY = 'kova_vault_tracks_v1';
const STORAGE_PLAYLISTS_KEY = 'kova_vault_playlists_v1';
const STORAGE_THEME_KEY = 'kova_vault_theme_v1';
const STORAGE_BG_KEY = 'kova_bg_running_v1';
const STORAGE_QUOTA_BYTES = 100 * 1024 * 1024 * 1024;
const IDLE_SPECTRUM = [0.16, 0.24, 0.18, 0.3, 0.22, 0.36, 0.28, 0.2, 0.32, 0.24, 0.18, 0.26, 0.2, 0.15];

type SourceFilter = 'all' | 'hires' | 'offline' | 'spotify' | 'youtube' | 'local';

interface DocumentPipWindowLike extends Window {
  document: Document;
}

export function KovaApp() {
  const [tracks, setTracks] = useState<Track[]>(INITIAL_TRACKS);
  const [playlists, setPlaylists] = useState<Playlist[]>(INITIAL_PLAYLISTS);
  const [activeNav, setActiveNav] = useState<NavSection>('home');
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Playback & Background Engine state
  const engineRef = useRef<KovaAudioEngine | null>(null);
  const bgDaemonRef = useRef<KovaBackgroundDaemon | null>(null);
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(INITIAL_TRACKS[0]?.id ?? null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [volume, setVolume] = useState(0.78);
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<'off' | 'all' | 'one'>('off');
  const [qualityMode, setQualityMode] = useState<QualityMode>('original');
  const [spectrum, setSpectrum] = useState<number[]>(IDLE_SPECTRUM);
  const [eqEnabled, setEqEnabled] = useState(true);
  const [eqBands, setEqBands] = useState<EqBands>({ sub: 0, low: 0, mid: 0, presence: 0, air: 0 });
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [loudnessNorm, setLoudnessNorm] = useState(false);
  const [backgroundRunning, setBackgroundRunning] = useState(true);
  const [sleepTimerMode, setSleepTimerMode] = useState<SleepTimerMode>('off');
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);

  // Drawers, Widget & Modals
  const [eqOpen, setEqOpen] = useState(false);
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [widgetOpen, setWidgetOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  // Synced Lyrics state
  const [lyricsCache, setLyricsCache] = useState<Record<string, { lines: LyricLine[]; rawLrc: string; source: string }>>({});
  const [lyricsLoading, setLyricsLoading] = useState(false);

  // Playlists & External Sync
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [extSyncUrl, setExtSyncUrl] = useState('');
  const [syncingExtId, setSyncingExtId] = useState<string | null>(null);

  // Accounts & Cloud
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([
    { provider: 'spotify', connected: true, accountName: 'Spotify Hi-Fi Bridge', mode: 'bridge', syncedCount: 2 },
    { provider: 'youtube', connected: true, accountName: 'YouTube Music Bridge', mode: 'bridge', syncedCount: 1 },
  ]);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [cloudConnected, setCloudConnected] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const { canInstall, isOnline, promptInstall } = usePWAInstall();

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // Hydrate persisted state cleanly via queueMicrotask
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const savedTheme = window.localStorage.getItem(STORAGE_THEME_KEY);
      const savedTracksRaw = window.localStorage.getItem(STORAGE_TRACKS_KEY);
      const savedPlaylistsRaw = window.localStorage.getItem(STORAGE_PLAYLISTS_KEY);
      const savedBg = window.localStorage.getItem(STORAGE_BG_KEY);

      queueMicrotask(() => {
        if (savedTheme === 'light' || savedTheme === 'dark') setTheme(savedTheme);
        if (savedBg === 'false') setBackgroundRunning(false);
        if (savedTracksRaw) {
          const parsed = JSON.parse(savedTracksRaw) as Track[];
          if (Array.isArray(parsed) && parsed.length > 0) setTracks(parsed);
        }
        if (savedPlaylistsRaw) {
          const parsed = JSON.parse(savedPlaylistsRaw) as Playlist[];
          if (Array.isArray(parsed) && parsed.length > 0) setPlaylists(parsed);
        }
      });

      void listOfflineTrackIds().then((cachedIds) => {
        if (cachedIds.length === 0) return;
        const set = new Set(cachedIds);
        setTracks((prev) => prev.map((t) => (set.has(t.id) ? { ...t, offlineCached: true } : t)));
      });
    } catch {
      // ignore storage parse error
    }
  }, []);

  // Sync theme class on <html>
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      window.localStorage.setItem(STORAGE_THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    bgDaemonRef.current?.setEnabled(backgroundRunning);
    try {
      window.localStorage.setItem(STORAGE_BG_KEY, String(backgroundRunning));
    } catch {
      // ignore
    }
  }, [backgroundRunning]);

  // Persist tracks & playlists locally
  useEffect(() => {
    try {
      const serializable = tracks.map((t) => ({ ...t, localObjectUrl: undefined }));
      window.localStorage.setItem(STORAGE_TRACKS_KEY, JSON.stringify(serializable));
    } catch {
      // ignore quota errors
    }
  }, [tracks]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_PLAYLISTS_KEY, JSON.stringify(playlists));
    } catch {
      // ignore
    }
  }, [playlists]);

  // Firebase Auth & Firestore Subscriptions
  useEffect(() => {
    void verifyFirestoreConnection().then(setCloudConnected);
    let unsubTracks: (() => void) | null = null;
    let unsubPlaylists: (() => void) | null = null;

    const unsubAuth = subscribeAuth((u) => {
      setCloudUser(u);
      unsubTracks?.();
      unsubPlaylists?.();
      if (u) {
        void syncUserProfileToCloud(u, theme, qualityMode);
        unsubTracks = subscribeUserTracks(u.uid, (cloudTracks) => {
          if (cloudTracks.length > 0) {
            setTracks((prev) => {
              const map = new Map<string, Track>();
              for (const t of prev) map.set(t.id, t);
              for (const ct of cloudTracks) map.set(ct.id, ct);
              return Array.from(map.values());
            });
          }
        });
        unsubPlaylists = subscribeUserPlaylists(u.uid, (cloudPlaylists) => {
          if (cloudPlaylists.length > 0) {
            setPlaylists((prev) => {
              const map = new Map<string, Playlist>();
              for (const p of prev) map.set(p.id, p);
              for (const cp of cloudPlaylists) map.set(cp.id, cp);
              return Array.from(map.values());
            });
          }
        });
      }
    });

    return () => {
      unsubAuth();
      unsubTracks?.();
      unsubPlaylists?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Initialize Web Audio Engine & Background Daemon once
  useEffect(() => {
    const engine = new KovaAudioEngine();
    const daemon = new KovaBackgroundDaemon();
    engineRef.current = engine;
    bgDaemonRef.current = daemon;
    return () => {
      engine.dispose();
      daemon.dispose();
      engineRef.current = null;
      bgDaemonRef.current = null;
    };
  }, []);

  const currentTrack = useMemo(
    () => tracks.find((t) => t.id === currentTrackId) ?? tracks[0] ?? null,
    [tracks, currentTrackId],
  );

  const albums = useMemo(() => groupTracksIntoAlbums(tracks), [tracks]);
  const filteredTracks = useMemo(
    () => filterTracks(tracks, searchQuery, sourceFilter),
    [tracks, searchQuery, sourceFilter],
  );
  const storageStats = useMemo(() => computeStorageStats(tracks, STORAGE_QUOTA_BYTES), [tracks]);
  const offlineCount = useMemo(() => tracks.filter((t) => t.offlineCached).length, [tracks]);
  const activeSpectrum = isPlaying ? spectrum : IDLE_SPECTRUM;

  // Fetch / resolve synced lyrics for active track
  const activeTrackId = currentTrack?.id ?? null;
  const activeTrackTitle = currentTrack?.title ?? '';
  const activeTrackArtist = currentTrack?.artist ?? '';
  const activeTrackDuration = currentTrack?.durationSec ?? 220;
  const activeTrackCustomLrc = currentTrack?.lrcText;

  useEffect(() => {
    if (!activeTrackId || !activeTrackTitle) return;
    if (activeTrackCustomLrc) {
      queueMicrotask(() => {
        setLyricsCache((prev) => ({
          ...prev,
          [activeTrackId]: {
            lines: parseLrc(activeTrackCustomLrc),
            rawLrc: activeTrackCustomLrc,
            source: 'CUSTOM LRC',
          },
        }));
      });
      return;
    }
    if (lyricsCache[activeTrackId]) return;

    let cancelled = false;
    queueMicrotask(() => setLyricsLoading(true));
    const params = new URLSearchParams({
      title: activeTrackTitle,
      artist: activeTrackArtist,
      duration: String(activeTrackDuration),
    });
    fetch(`/api/lyrics?${params.toString()}`)
      .then((r) => r.json())
      .then((data: { lines?: LyricLine[]; lrcText?: string; source?: string }) => {
        if (cancelled) return;
        const fallbackLrc = getFallbackLrcForTrack(activeTrackTitle, activeTrackArtist, activeTrackDuration);
        const lines = Array.isArray(data.lines) && data.lines.length > 0 ? data.lines : parseLrc(fallbackLrc);
        setLyricsCache((prev) => ({
          ...prev,
          [activeTrackId]: {
            lines,
            rawLrc: data.lrcText || fallbackLrc,
            source: data.source === 'lrclib' ? 'LRCLIB LIVE' : 'KOVA STUDIO LRC',
          },
        }));
      })
      .catch(() => {
        if (cancelled) return;
        const fallbackLrc = getFallbackLrcForTrack(activeTrackTitle, activeTrackArtist, activeTrackDuration);
        setLyricsCache((prev) => ({
          ...prev,
          [activeTrackId]: {
            lines: parseLrc(fallbackLrc),
            rawLrc: fallbackLrc,
            source: 'KOVA STUDIO LRC',
          },
        }));
      })
      .finally(() => {
        if (!cancelled) setLyricsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeTrackId, activeTrackTitle, activeTrackArtist, activeTrackDuration, activeTrackCustomLrc, lyricsCache]);

  const currentLyricsEntry = useMemo(() => {
    if (!currentTrack) return { lines: [] as LyricLine[], rawLrc: '', source: 'KOVA STUDIO LRC' };
    const cached = lyricsCache[currentTrack.id];
    if (cached) return cached;
    const fb = getFallbackLrcForTrack(currentTrack.title, currentTrack.artist, currentTrack.durationSec);
    return { lines: parseLrc(fb), rawLrc: fb, source: 'KOVA STUDIO LRC' };
  }, [currentTrack, lyricsCache]);

  const activeLyricIndex = useMemo(
    () => getActiveLyricIndex(currentLyricsEntry.lines, currentTime),
    [currentLyricsEntry.lines, currentTime],
  );
  const activeLyricText = activeLyricIndex >= 0 ? currentLyricsEntry.lines[activeLyricIndex]?.text || '' : '';
  const nextLyricText =
    activeLyricIndex >= 0 && activeLyricIndex + 1 < currentLyricsEntry.lines.length
      ? currentLyricsEntry.lines[activeLyricIndex + 1]?.text || ''
      : '';

  const playTrack = useCallback(async (track: Track) => {
    setCurrentTrackId(track.id);
    setCurrentTime(0);
    if (engineRef.current) {
      await engineRef.current.loadTrack(track, true);
      setIsPlaying(true);
    }
  }, []);

  const handleNext = useCallback(() => {
    if (tracks.length === 0) return;
    if (repeat === 'one' && currentTrack) {
      void playTrack(currentTrack);
      return;
    }
    const idx = tracks.findIndex((t) => t.id === currentTrack?.id);
    const nextIdx = shuffle
      ? Math.floor(Math.random() * tracks.length)
      : idx >= 0
        ? (idx + 1) % tracks.length
        : 0;
    void playTrack(tracks[nextIdx]);
  }, [tracks, repeat, currentTrack, shuffle, playTrack]);

  const handlePrev = useCallback(() => {
    if (tracks.length === 0) return;
    if (currentTime > 4 && engineRef.current) {
      engineRef.current.seek(0);
      setCurrentTime(0);
      return;
    }
    const idx = tracks.findIndex((t) => t.id === currentTrack?.id);
    const prevIdx = idx > 0 ? idx - 1 : tracks.length - 1;
    void playTrack(tracks[prevIdx]);
  }, [tracks, currentTime, currentTrack, playTrack]);

  const handleTogglePlay = useCallback(async () => {
    if (!currentTrack || !engineRef.current) return;
    if (isPlaying) {
      engineRef.current.pause();
      setIsPlaying(false);
    } else {
      if (currentTime === 0) {
        await engineRef.current.loadTrack(currentTrack, true);
      } else {
        await engineRef.current.play();
      }
      setIsPlaying(true);
    }
  }, [currentTrack, isPlaying, currentTime]);

  const handleSeek = useCallback((sec: number) => {
    engineRef.current?.seek(sec);
    setCurrentTime(sec);
  }, []);

  useEffect(() => {
    engineRef.current?.setOnEnded(() => {
      if (sleepTimerMode === 'track_end') {
        setIsPlaying(false);
        setSleepTimerMode('off');
        setSleepRemainingSec(null);
        showToast('Sleep timer paused playback at end of track.');
        return;
      }
      if (repeat === 'off' && !shuffle) {
        const idx = tracks.findIndex((t) => t.id === currentTrack?.id);
        if (idx === tracks.length - 1) {
          setIsPlaying(false);
          return;
        }
      }
      handleNext();
    });
  }, [handleNext, repeat, shuffle, tracks, currentTrack, sleepTimerMode, showToast]);

  // Live FFT spectrum + time polling while playing
  useEffect(() => {
    if (!isPlaying) return;
    const id = setInterval(() => {
      if (!engineRef.current) return;
      setCurrentTime(engineRef.current.getCurrentTime());
      setSpectrum(engineRef.current.getSpectrumLevels(14));
    }, 95);
    return () => clearInterval(id);
  }, [isPlaying]);

  // Sleep Timer countdown
  useEffect(() => {
    if (sleepRemainingSec === null) return;
    if (sleepRemainingSec <= 0) {
      engineRef.current?.fadeOutAndPause(1200);
      queueMicrotask(() => {
        setIsPlaying(false);
        setSleepTimerMode('off');
        setSleepRemainingSec(null);
        showToast('Sleep timer completed — smoothly faded out.');
      });
      return;
    }
    const id = setInterval(() => {
      setSleepRemainingSec((prev) => (prev !== null ? Math.max(0, prev - 1) : null));
    }, 1000);
    return () => clearInterval(id);
  }, [sleepRemainingSec, showToast]);

  // Spotify-style Background Daemon + Full Lockscreen Media Session handlers
  const mediaSyncSec = Math.floor(currentTime / 2) * 2;
  useEffect(() => {
    void bgDaemonRef.current?.onPlaybackStateChange(isPlaying, currentTrack, mediaSyncSec, playbackRate);
  }, [isPlaying, currentTrack, mediaSyncSec, playbackRate]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !currentTrack) return;
    try {
      navigator.mediaSession.setActionHandler('play', () => void handleTogglePlay());
      navigator.mediaSession.setActionHandler('pause', () => void handleTogglePlay());
      navigator.mediaSession.setActionHandler('nexttrack', handleNext);
      navigator.mediaSession.setActionHandler('previoustrack', handlePrev);
      navigator.mediaSession.setActionHandler('seekbackward', () => handleSeek(Math.max(0, currentTime - 10)));
      navigator.mediaSession.setActionHandler('seekforward', () =>
        handleSeek(Math.min(currentTrack.durationSec, currentTime + 10)),
      );
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') handleSeek(details.seekTime);
      });
    } catch {
      // ignore unsupported handlers
    }
  }, [currentTrack, handleTogglePlay, handleNext, handlePrev, handleSeek, currentTime]);

  // Electron System Tray global media events + Global Keyboard Shortcuts
  useEffect(() => {
    const onNextEvt = () => handleNext();
    const onPrevEvt = () => handlePrev();
    window.addEventListener('kova-media-next', onNextEvt);
    window.addEventListener('kova-media-prev', onPrevEvt);

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      if (isInput) return;

      if (e.code === 'Space') {
        e.preventDefault();
        void handleTogglePlay();
      } else if (e.key === 'n' || e.key === 'N') {
        handleNext();
      } else if (e.key === 'p' || e.key === 'P') {
        handlePrev();
      } else if (e.key === 'ArrowRight' && currentTrack) {
        handleSeek(Math.min(currentTrack.durationSec, currentTime + 10));
      } else if (e.key === 'ArrowLeft') {
        handleSeek(Math.max(0, currentTime - 10));
      } else if (e.key === 'l' || e.key === 'L') {
        setLyricsOpen((o) => !o);
      } else if (e.key === 'w' || e.key === 'W') {
        setWidgetOpen((o) => !o);
      } else if (e.key === 'e' || e.key === 'E') {
        setEqOpen((o) => !o);
      } else if (e.key === 'm' || e.key === 'M') {
        setMuted((prev) => {
          const next = !prev;
          engineRef.current?.setVolume(next ? 0 : volume);
          return next;
        });
      } else if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === '?') {
        setShortcutsOpen((o) => !o);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('kova-media-next', onNextEvt);
      window.removeEventListener('kova-media-prev', onPrevEvt);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [handleTogglePlay, handleNext, handlePrev, handleSeek, currentTrack, currentTime, volume]);

  // Native Document Picture-in-Picture OS Mini-Player Widget
  const handlePopOutDocumentPip = async () => {
    const winWithPip = window as unknown as {
      documentPictureInPicture?: {
        requestWindow: (opts: { width: number; height: number }) => Promise<DocumentPipWindowLike>;
      };
    };
    if (!winWithPip.documentPictureInPicture || !currentTrack) {
      setWidgetOpen(true);
      showToast('Floating KOVA Mini-Widget activated (Document PiP requires desktop Chromium).');
      return;
    }
    try {
      const pipWin = await winWithPip.documentPictureInPicture.requestWindow({ width: 340, height: 150 });
      const doc = pipWin.document;
      doc.title = `KOVA · ${currentTrack.title}`;
      doc.body.style.cssText =
        'margin:0;background:#080808;color:#eeede6;font-family:ui-monospace,monospace;display:flex;flex-direction:column;justify-content:space-between;height:100vh;padding:14px;box-sizing:border-box;border:1px solid #222;';
      const header = doc.createElement('div');
      header.style.cssText = 'font-size:10px;letter-spacing:0.16em;color:#ff7a49;text-transform:uppercase;';
      header.textContent = `KOVA MINI · ${formatCodecBadge(currentTrack, qualityMode)}`;
      const titleEl = doc.createElement('div');
      titleEl.style.cssText = 'font-size:14px;font-weight:700;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
      titleEl.textContent = `${currentTrack.title} — ${currentTrack.artist}`;
      const lyricEl = doc.createElement('div');
      lyricEl.style.cssText = 'font-size:11px;color:#9c9a92;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
      lyricEl.textContent = activeLyricText || 'Bit-perfect background playback active';
      const controls = doc.createElement('div');
      controls.style.cssText = 'display:flex;gap:8px;margin-top:10px;';

      const makeBtn = (label: string, primary: boolean, onClick: () => void) => {
        const b = doc.createElement('button');
        b.textContent = label;
        b.style.cssText = primary
          ? 'flex:1;padding:7px 10px;background:#ff5a1f;color:#050505;border:none;font-weight:700;font-family:inherit;cursor:pointer;'
          : 'padding:7px 10px;background:#161616;color:#eeede6;border:1px solid #2d2d2d;font-family:inherit;cursor:pointer;';
        b.onclick = onClick;
        return b;
      };
      controls.append(
        makeBtn('PREV', false, () => handlePrev()),
        makeBtn('PLAY / PAUSE', true, () => void handleTogglePlay()),
        makeBtn('NEXT', false, () => handleNext()),
      );
      doc.body.append(header, titleEl, lyricEl, controls);
      showToast('Popped out always-on-top KOVA OS Mini-Player.');
    } catch {
      setWidgetOpen(true);
      showToast('Floating KOVA Mini-Widget opened inside workspace.');
    }
  };

  const handleVolumeChange = (vol: number) => {
    setVolume(vol);
    setMuted(vol === 0);
    engineRef.current?.setVolume(vol);
  };

  const handleToggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    engineRef.current?.setVolume(nextMuted ? 0 : volume);
  };

  const handleToggleQuality = () => {
    const next: QualityMode = qualityMode === 'original' ? 'data_saver' : 'original';
    setQualityMode(next);
    engineRef.current?.setQualityMode(next);
    if (cloudUser) void syncUserProfileToCloud(cloudUser, theme, next);
    showToast(next === 'original' ? 'Bit-Perfect Original stream engaged.' : 'Data Saver 160 kbps OPUS mode active.');
  };

  const handleChangeEqBand = (band: keyof EqBands, db: number) => {
    const next = { ...eqBands, [band]: db };
    setEqBands(next);
    engineRef.current?.setEq(next, eqEnabled);
  };

  const handleToggleEqEnabled = () => {
    const next = !eqEnabled;
    setEqEnabled(next);
    engineRef.current?.setEq(eqBands, next);
  };

  const handleApplyEqPreset = (bands: EqBands) => {
    setEqBands(bands);
    setEqEnabled(true);
    engineRef.current?.setEq(bands, true);
  };

  const handleSelectSleepTimer = (mode: SleepTimerMode) => {
    setSleepTimerMode(mode);
    if (mode === 'off') {
      setSleepRemainingSec(null);
      showToast('Sleep timer disabled.');
    } else if (mode === 'track_end') {
      setSleepRemainingSec(null);
      showToast('Sleep timer set to pause at end of current track.');
    } else {
      const mins = Number(mode);
      setSleepRemainingSec(mins * 60);
      showToast(`Sleep timer armed for ${mins} minutes.`);
    }
  };

  const handleChangePlaybackRate = (rate: number) => {
    setPlaybackRate(rate);
    engineRef.current?.setPlaybackRate(rate);
    showToast(`Playback speed set to ${rate}x.`);
  };

  const handleToggleLoudnessNorm = () => {
    const next = !loudnessNorm;
    setLoudnessNorm(next);
    engineRef.current?.setLoudnessNorm(next);
    showToast(next ? 'ReplayGain loudness guard enabled.' : 'ReplayGain bypassed (raw dynamics).');
  };

  const handleSaveCustomLrc = (trackId: string, lrcText: string) => {
    setTracks((prev) =>
      prev.map((t) => {
        if (t.id !== trackId) return t;
        const updated = { ...t, lrcText };
        if (cloudUser) void saveTrackToCloud(cloudUser.uid, updated);
        return updated;
      }),
    );
    setLyricsCache((prev) => ({
      ...prev,
      [trackId]: { lines: parseLrc(lrcText), rawLrc: lrcText, source: 'CUSTOM LRC' },
    }));
    showToast('Saved custom synchronized .LRC lyrics.');
  };

  const handleToggleLike = (id: string) => {
    setTracks((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const updated = { ...t, liked: !t.liked };
        if (cloudUser) void saveTrackToCloud(cloudUser.uid, updated);
        return updated;
      }),
    );
  };

  const handleToggleOffline = async (track: Track) => {
    if (track.offlineCached) {
      await removeOfflineAudioBlob(track.id);
      setTracks((prev) => prev.map((t) => (t.id === track.id ? { ...t, offlineCached: false } : t)));
      showToast(`Removed "${track.title}" from Offline Vault.`);
    } else {
      const blob = renderProceduralWavBlob(track.id, 4);
      await saveOfflineAudioBlob(track.id, blob);
      const updated = { ...track, offlineCached: true };
      setTracks((prev) => prev.map((t) => (t.id === track.id ? updated : t)));
      if (cloudUser) void saveTrackToCloud(cloudUser.uid, updated);
      showToast(`Cached "${track.title}" in IndexedDB Offline Vault.`);
    }
  };

  const handleAddTracks = (incoming: Track[]) => {
    setTracks((prev) => [...incoming, ...prev]);
    if (cloudUser) {
      for (const t of incoming) void saveTrackToCloud(cloudUser.uid, t);
    }
    if (incoming[0]) {
      setCurrentTrackId(incoming[0].id);
      showToast(`Added ${incoming.length} lossless master${incoming.length > 1 ? 's' : ''} to vault.`);
    }
  };

  const handleHarvestedTrack = (track: Track, autoPlay: boolean) => {
    setTracks((prev) => {
      if (prev.some((t) => t.id === track.id)) return prev;
      return [track, ...prev];
    });
    if (cloudUser) void saveTrackToCloud(cloudUser.uid, track);
    setAccounts((prev) =>
      prev.map((a) =>
        a.provider === track.source ? { ...a, syncedCount: a.syncedCount + 1, lastSyncedAt: new Date().toISOString() } : a,
      ),
    );
    if (autoPlay) void playTrack(track);
  };

  const handleSyncedExternalPlaylist = useCallback(
    (playlist: Playlist, incomingTracks: Track[]) => {
      setTracks((prev) => {
        const existing = new Set(prev.map((t) => t.id));
        const uniqueNew = incomingTracks.filter((t) => !existing.has(t.id));
        return [...uniqueNew, ...prev];
      });
      setPlaylists((prev) => [playlist, ...prev]);
      setSelectedPlaylistId(playlist.id);
      if (cloudUser) {
        for (const t of incomingTracks) void saveTrackToCloud(cloudUser.uid, t);
        void savePlaylistToCloud(cloudUser.uid, playlist);
      }
      showToast(`Synced external playlist "${playlist.name}" (${incomingTracks.length} tracks).`);
    },
    [cloudUser, showToast],
  );

  const handleQuickExternalPlaylistSync = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = extSyncUrl.trim();
    if (!trimmed) return;
    setSyncingExtId('new');
    try {
      const res = await fetch('/api/playlists/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urlOrText: trimmed, targetCodec: 'FLAC' }),
      });
      const data = (await res.json()) as { playlist?: Playlist; tracks?: Track[]; error?: string };
      if (res.ok && data.playlist && data.tracks) {
        for (const t of data.tracks) {
          await saveOfflineAudioBlob(t.id, renderProceduralWavBlob(t.id, 3));
        }
        handleSyncedExternalPlaylist(data.playlist, data.tracks);
        setExtSyncUrl('');
      } else {
        showToast(data.error || 'Could not sync external playlist.');
      }
    } catch {
      showToast('Network error syncing external playlist.');
    } finally {
      setSyncingExtId(null);
    }
  };

  const handleResyncPlaylist = async (pl: Playlist) => {
    if (!pl.externalUrl) return;
    setSyncingExtId(pl.id);
    try {
      const res = await fetch('/api/playlists/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urlOrText: pl.externalUrl, customName: pl.name, targetCodec: 'FLAC' }),
      });
      const data = (await res.json()) as { tracks?: Track[] };
      if (res.ok && data.tracks) {
        const now = new Date().toISOString();
        setPlaylists((prev) =>
          prev.map((p) => (p.id === pl.id ? { ...p, lastSyncedAt: now, updatedAt: now } : p)),
        );
        showToast(`Re-synced "${pl.name}" from ${pl.sourceProvider?.toUpperCase() || 'EXTERNAL'}.`);
      }
    } catch {
      showToast('Failed to refresh external playlist.');
    } finally {
      setSyncingExtId(null);
    }
  };

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newPlaylistName.trim();
    if (!name) return;
    const now = new Date().toISOString();
    const pl: Playlist = {
      id: `pl-${Date.now().toString(36)}`,
      name,
      description: 'Custom KOVA lossless playlist.',
      trackIds: currentTrack ? [currentTrack.id] : [],
      createdAt: now,
      updatedAt: now,
    };
    setPlaylists((prev) => [pl, ...prev]);
    if (cloudUser) void savePlaylistToCloud(cloudUser.uid, pl);
    setNewPlaylistName('');
    setSelectedPlaylistId(pl.id);
    showToast(`Created playlist "${name}".`);
  };

  const handleAddTrackToPlaylist = (playlistId: string, trackId: string) => {
    setPlaylists((prev) =>
      prev.map((p) => {
        if (p.id !== playlistId) return p;
        if (p.trackIds.includes(trackId)) return p;
        const updated = { ...p, trackIds: [...p.trackIds, trackId], updatedAt: new Date().toISOString() };
        if (cloudUser) void savePlaylistToCloud(cloudUser.uid, updated);
        return updated;
      }),
    );
    showToast('Added master to playlist.');
  };

  const handleCloudSignIn = async () => {
    try {
      const user = await signInWithGoogleVault();
      await syncUserProfileToCloud(user, theme, qualityMode);
      for (const t of tracks.slice(0, 12)) await saveTrackToCloud(user.uid, t);
      for (const p of playlists) await savePlaylistToCloud(user.uid, p);
      showToast(`Signed in as ${user.displayName || user.email}. Cloud vault synced.`);
    } catch {
      showToast('Google sign-in popup was closed or unavailable in this browser.');
    }
  };

  const handleCloudSignOut = async () => {
    await signOutVault();
    showToast('Signed out of Cloud Vault. Local offline vault remains active.');
  };

  const handleForceSync = async () => {
    if (!cloudUser) return;
    await syncUserProfileToCloud(cloudUser, theme, qualityMode);
    for (const t of tracks) await saveTrackToCloud(cloudUser.uid, t);
    for (const p of playlists) await savePlaylistToCloud(cloudUser.uid, p);
    showToast(`Synchronized ${tracks.length} masters & ${playlists.length} playlists to Firestore.`);
  };

  const activeAlbum = selectedAlbumId ? albums.find((a) => a.id === selectedAlbumId) ?? null : null;
  const activePlaylist = selectedPlaylistId ? playlists.find((p) => p.id === selectedPlaylistId) ?? null : null;

  const renderTrackTable = (list: Track[]) => (
    <div className="border border-[var(--kova-line)] bg-[var(--kova-surface)] overflow-x-auto">
      <table className="w-full text-left border-collapse min-w-[540px]">
        <thead>
          <tr className="border-b border-[var(--kova-line)] font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--kova-muted)]">
            <th className="py-2.5 px-3 w-10">#</th>
            <th className="py-2.5 px-3">Master / Artist</th>
            <th className="py-2.5 px-3 hidden sm:table-cell">Codec Spec</th>
            <th className="py-2.5 px-3 hidden md:table-cell">Source</th>
            <th className="py-2.5 px-3 text-right">Time</th>
            <th className="py-2.5 px-3 text-right w-24">Vault</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--kova-line)]">
          {list.map((t, idx) => {
            const active = currentTrack?.id === t.id;
            return (
              <tr
                key={t.id}
                className={`group transition ${
                  active ? 'bg-[var(--kova-surface-alt)]' : 'hover:bg-[var(--kova-surface-alt)]/50'
                }`}
              >
                <td className="py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => (active ? void handleTogglePlay() : void playTrack(t))}
                    aria-label={active && isPlaying ? `Pause ${t.title}` : `Play ${t.title}`}
                    className={`w-7 h-7 flex items-center justify-center font-mono text-[11px] tabular-nums cursor-pointer ${
                      active
                        ? 'bg-[#ff5a1f] text-[#050505]'
                        : 'text-[var(--kova-muted)] group-hover:text-[var(--kova-text)]'
                    }`}
                  >
                    {active && isPlaying ? (
                      <Pause className="w-3 h-3 fill-current" />
                    ) : active ? (
                      <Play className="w-3 h-3 fill-current ml-0.5" />
                    ) : (
                      String(idx + 1).padStart(2, '0')
                    )}
                  </button>
                </td>
                <td className="py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => void playTrack(t)}
                    className="flex items-center gap-3 text-left min-w-0 cursor-pointer"
                  >
                    <span className="relative w-9 h-9 shrink-0 border border-[var(--kova-line)] bg-[#111111] block overflow-hidden">
                      <Image
                        src={t.coverUrl}
                        alt={t.album}
                        fill
                        sizes="36px"
                        referrerPolicy="no-referrer"
                        className="object-cover"
                      />
                    </span>
                    <span className="min-w-0">
                      <span className={`block text-sm truncate ${active ? 'text-[var(--kova-signal-text)] font-medium' : 'text-[var(--kova-text)]'}`}>
                        {t.title}
                      </span>
                      <span className="block font-mono text-[11px] text-[var(--kova-muted)] truncate">
                        {t.artist} · {t.album}
                      </span>
                    </span>
                  </button>
                </td>
                <td className="py-2.5 px-3 hidden sm:table-cell font-mono text-[11px] text-[var(--kova-signal-text)] tabular-nums">
                  {formatCodecBadge(t, qualityMode)}
                </td>
                <td className="py-2.5 px-3 hidden md:table-cell font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--kova-muted)]">
                  {t.source}
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-xs text-[var(--kova-muted)] tabular-nums">
                  {formatTime(t.durationSec)}
                </td>
                <td className="py-2.5 px-3 text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleToggleOffline(t)}
                      aria-label={t.offlineCached ? `Remove ${t.title} from offline cache` : `Cache ${t.title} offline`}
                      title={t.offlineCached ? 'Cached offline in IndexedDB' : 'Save to Offline Vault'}
                      className={`w-7 h-7 inline-flex items-center justify-center border border-[var(--kova-line)] cursor-pointer transition ${
                        t.offlineCached
                          ? 'text-[var(--kova-signal-text)] border-[#ff5a1f]/50'
                          : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                      }`}
                    >
                      <HardDriveDownload className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleLike(t.id)}
                      aria-label={t.liked ? `Unlike ${t.title}` : `Like ${t.title}`}
                      className="w-7 h-7 inline-flex items-center justify-center border border-[var(--kova-line)] text-[var(--kova-muted)] hover:text-[#ff5a1f] cursor-pointer transition"
                    >
                      <Heart className={`w-3.5 h-3.5 ${t.liked ? 'fill-[#ff5a1f] text-[#ff5a1f]' : ''}`} />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {list.length === 0 && (
        <div className="p-8 text-center font-mono text-xs text-[var(--kova-muted)]">
          No tracks match the current filter.
        </div>
      )}
    </div>
  );

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-[var(--kova-bg)] text-[var(--kova-text)] overflow-hidden">
      {/* Main Row: Sidebar + Scrollable Viewport */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <Sidebar
          activeNav={activeNav}
          onSelectNav={(nav) => {
            setActiveNav(nav);
            setSelectedAlbumId(null);
          }}
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          usedBytes={storageStats.usedBytes}
          quotaBytes={storageStats.quotaBytes}
          activeSegments={storageStats.activeSegments}
          offlineCount={offlineCount}
          totalTracks={tracks.length}
          cloudUserName={cloudUser?.displayName || cloudUser?.email || null}
          canInstallPwa={canInstall}
          onInstallPwa={() => void promptInstall()}
        />

        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          {/* Top Utility Header Bar */}
          <header className="shrink-0 h-14 px-4 sm:px-6 border-b border-[var(--kova-line)] bg-[var(--kova-surface)] flex items-center justify-between gap-3">
            {/* Mobile Brand */}
            <div className="flex items-center gap-2 lg:hidden shrink-0">
              <KovaLogo size={16} className="text-[var(--kova-text)]" />
              <span className="font-doto text-sm font-bold tracking-[0.2em]">KOVA</span>
            </div>

            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-[var(--kova-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeNav !== 'home' && activeNav !== 'songs') setActiveNav('songs');
                }}
                placeholder="Search masters, artists, FLAC, DSD... (/)"
                aria-label="Search library"
                className="w-full pl-9 pr-3 py-1.5 bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[#ff5a1f] outline-none text-xs font-mono text-[var(--kova-text)] placeholder:text-[var(--kova-muted)]"
              />
            </div>

            {/* Right Controls */}
            <div className="flex items-center gap-2 shrink-0">
              {!isOnline && (
                <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-[var(--kova-signal-text)]">
                  <WifiOff className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Offline</span>
                </span>
              )}

              <button
                type="button"
                onClick={() => setShortcutsOpen(true)}
                aria-label="Show keyboard shortcuts"
                title="Keyboard Shortcuts (?)"
                className="hidden md:inline-flex w-8 h-8 items-center justify-center border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:border-[#ff5a1f] transition cursor-pointer"
              >
                <Keyboard className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
                aria-label="Toggle theme"
                className="lg:hidden w-8 h-8 flex items-center justify-center border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] text-[var(--kova-text)] cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => setWidgetOpen((w) => !w)}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[#ff5a1f] font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--kova-text)] transition cursor-pointer"
              >
                <PictureInPicture2 className="w-3 h-3 text-[#ff5a1f]" />
                Widget
              </button>

              <button
                type="button"
                onClick={() => (cloudUser ? setActiveNav('sync') : void handleCloudSignIn())}
                className="px-3 py-1.5 bg-[#ff5a1f] text-[#050505] font-mono text-[10px] font-semibold uppercase tracking-[0.12em] hover:brightness-110 transition cursor-pointer"
              >
                {cloudUser ? 'Cloud Live' : 'Sync Vault'}
              </button>
            </div>
          </header>

          {/* Main Scrollable Content Area */}
          <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6 pb-10">
            <AnimatePresence mode="wait">
              <motion.div
                key={`${activeNav}-${selectedAlbumId || 'root'}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="max-w-6xl mx-auto"
              >
                {/* HOME / VAULT OVERVIEW */}
                {activeNav === 'home' && !activeAlbum && (
                  <div className="space-y-9">
                    <section className="space-y-4">
                      <div className="flex flex-wrap items-end justify-between gap-4">
                        <div className="space-y-1.5 kova-rv-focus">
                          <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[var(--kova-signal-text)]">
                            KOVA LOSSLESS HARDWARE VAULT · CREATED BY XENO
                          </div>
                          <h1 className="font-shoulders text-4xl sm:text-6xl uppercase tracking-tight leading-[0.95] text-[var(--kova-text)]">
                            Your Music. Bit-Perfect. Everywhere.
                          </h1>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => currentTrack && void playTrack(currentTrack)}
                            className="px-4 py-2.5 bg-[#ff5a1f] text-[#050505] font-mono text-xs font-semibold uppercase tracking-[0.14em] hover:brightness-110 transition flex items-center gap-2 cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                            Play Reference Master
                          </button>
                          <button
                            type="button"
                            onClick={() => setLyricsOpen(true)}
                            className="px-4 py-2.5 border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[#ff5a1f] font-mono text-xs uppercase tracking-[0.14em] text-[var(--kova-text)] flex items-center gap-2 transition cursor-pointer"
                          >
                            <Mic2 className="w-3.5 h-3.5 text-[#ff5a1f]" />
                            Lyrics Preview
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveNav('upload')}
                            className="px-4 py-2.5 border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[#ff5a1f] font-mono text-xs uppercase tracking-[0.14em] text-[var(--kova-text)] flex items-center gap-2 transition cursor-pointer"
                          >
                            <Upload className="w-3.5 h-3.5 text-[#ff5a1f]" />
                            Import FLAC
                          </button>
                        </div>
                      </div>
                      <div className="h-px w-full bg-[var(--kova-line)] kova-rv-rule" />
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 font-mono text-xs">
                        <div>
                          <span className="block text-[10px] uppercase tracking-[0.16em] text-[var(--kova-muted)]">
                            Catalog Masters
                          </span>
                          <span className="text-lg tabular-nums text-[var(--kova-text)]">{tracks.length}</span>
                        </div>
                        <div>
                          <span className="block text-[10px] uppercase tracking-[0.16em] text-[var(--kova-muted)]">
                            Offline Cached
                          </span>
                          <span className="text-lg tabular-nums text-[var(--kova-signal-text)]">{offlineCount}</span>
                        </div>
                        <div>
                          <span className="block text-[10px] uppercase tracking-[0.16em] text-[var(--kova-muted)]">
                            Background Engine
                          </span>
                          <span className="text-lg tabular-nums text-[var(--kova-text)]">
                            {backgroundRunning ? 'ACTIVE' : 'MANUAL'}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] uppercase tracking-[0.16em] text-[var(--kova-muted)]">
                            Vault Footprint
                          </span>
                          <span className="text-lg tabular-nums text-[var(--kova-text)]">
                            {formatBytes(storageStats.usedBytes)}
                          </span>
                        </div>
                      </div>
                    </section>

                    {/* RECENTLY ADDED Album Grid */}
                    <section className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-[var(--kova-muted)]">
                          Recently Added
                        </h2>
                        <button
                          type="button"
                          onClick={() => setActiveNav('albums')}
                          className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--kova-signal-text)] hover:underline cursor-pointer"
                        >
                          View All ({albums.length})
                        </button>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                        {albums.slice(0, 5).map((alb, idx) => (
                          <div key={alb.id} className="group space-y-2.5">
                            <button
                              type="button"
                              onClick={() => setSelectedAlbumId(alb.id)}
                              className="relative block aspect-square w-full border border-[var(--kova-line)] bg-[#111111] overflow-hidden cursor-pointer"
                            >
                              <Image
                                src={alb.coverUrl}
                                alt={`${alb.album} by ${alb.artist}`}
                                fill
                                priority={idx < 5}
                                sizes="(max-width: 640px) 46vw, (max-width: 1024px) 30vw, 18vw"
                                referrerPolicy="no-referrer"
                                className="object-cover group-hover:scale-[1.03] transition duration-300"
                              />
                              <span className="absolute bottom-2 right-2 w-8 h-8 bg-[#ff5a1f] text-[#050505] flex items-center justify-center opacity-0 group-hover:opacity-100 transition">
                                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                              </span>
                            </button>
                            <div className="space-y-0.5 min-w-0">
                              <button
                                type="button"
                                onClick={() => setSelectedAlbumId(alb.id)}
                                className="block text-sm font-medium text-[var(--kova-text)] truncate hover:text-[var(--kova-signal-text)] transition text-left w-full cursor-pointer"
                              >
                                {alb.album}
                              </button>
                              <div className="font-mono text-[11px] text-[var(--kova-muted)] truncate">
                                {alb.artist}
                              </div>
                              <div className="font-mono text-[10px] text-[var(--kova-signal-text)] tabular-nums">
                                {alb.codec} {alb.bitDepth}/{alb.sampleRateKhz}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>

                    {/* High-Resolution Master Track Table */}
                    <section className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-[var(--kova-muted)]">
                          Master Catalog
                        </h2>
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase">
                          {(['all', 'hires', 'offline', 'spotify', 'youtube', 'local'] as SourceFilter[]).map((f) => (
                            <button
                              key={f}
                              type="button"
                              onClick={() => setSourceFilter(f)}
                              className={`px-2.5 py-1 border transition cursor-pointer ${
                                sourceFilter === f
                                  ? 'border-[#ff5a1f] bg-[#ff5a1f] text-[#050505] font-semibold'
                                  : 'border-[var(--kova-line)] bg-[var(--kova-surface)] text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                              }`}
                            >
                              {f === 'hires' ? 'Hi-Res' : f}
                            </button>
                          ))}
                        </div>
                      </div>
                      {renderTrackTable(filteredTracks)}
                    </section>
                  </div>
                )}

                {/* ALBUM DETAIL VIEW */}
                {activeAlbum && (
                  <div className="space-y-6">
                    <button
                      type="button"
                      onClick={() => setSelectedAlbumId(null)}
                      className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--kova-signal-text)] hover:underline cursor-pointer"
                    >
                      &larr; Back to Vault
                    </button>
                    <div className="flex flex-col sm:flex-row gap-6 items-start border border-[var(--kova-line)] bg-[var(--kova-surface)] p-5">
                      <div className="relative w-44 h-44 shrink-0 border border-[var(--kova-line)] bg-[#111111]">
                        <Image
                          src={activeAlbum.coverUrl}
                          alt={activeAlbum.album}
                          fill
                          sizes="176px"
                          referrerPolicy="no-referrer"
                          className="object-cover"
                        />
                      </div>
                      <div className="space-y-3">
                        <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--kova-signal-text)]">
                          {activeAlbum.codec} {activeAlbum.bitDepth}/{activeAlbum.sampleRateKhz} · {activeAlbum.year}
                        </div>
                        <h1 className="font-shoulders text-4xl sm:text-5xl uppercase tracking-tight">
                          {activeAlbum.album}
                        </h1>
                        <p className="font-mono text-xs text-[var(--kova-muted)]">
                          {activeAlbum.artist} · {activeAlbum.trackCount} tracks · {formatTime(activeAlbum.totalDurationSec)} ·{' '}
                          {formatBytes(activeAlbum.totalSizeBytes)}
                        </p>
                        <button
                          type="button"
                          onClick={() => activeAlbum.tracks[0] && void playTrack(activeAlbum.tracks[0])}
                          className="px-5 py-2.5 bg-[#ff5a1f] text-[#050505] font-mono text-xs font-semibold uppercase tracking-[0.14em] inline-flex items-center gap-2 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          Play Album Bit-Perfect
                        </button>
                      </div>
                    </div>
                    {renderTrackTable(activeAlbum.tracks)}
                  </div>
                )}

                {/* ALBUMS GRID VIEW */}
                {activeNav === 'albums' && !activeAlbum && (
                  <div className="space-y-6">
                    <header className="border-b border-[var(--kova-line)] pb-4 flex items-end justify-between">
                      <div>
                        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--kova-signal-text)]">
                          Lossless Discography
                        </div>
                        <h1 className="font-shoulders text-4xl sm:text-5xl uppercase tracking-tight mt-1">
                          Albums ({albums.length})
                        </h1>
                      </div>
                    </header>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
                      {albums.map((alb) => (
                        <div key={alb.id} className="group space-y-2.5">
                          <button
                            type="button"
                            onClick={() => setSelectedAlbumId(alb.id)}
                            className="relative block aspect-square w-full border border-[var(--kova-line)] bg-[#111111] overflow-hidden cursor-pointer"
                          >
                            <Image
                              src={alb.coverUrl}
                              alt={alb.album}
                              fill
                              sizes="(max-width: 640px) 46vw, 24vw"
                              referrerPolicy="no-referrer"
                              className="object-cover group-hover:scale-[1.03] transition duration-300"
                            />
                          </button>
                          <div>
                            <div className="text-sm font-medium truncate">{alb.album}</div>
                            <div className="font-mono text-[11px] text-[var(--kova-muted)] truncate">
                              {alb.artist} · {alb.year}
                            </div>
                            <div className="font-mono text-[10px] text-[var(--kova-signal-text)] tabular-nums">
                              {alb.codec} {alb.bitDepth}/{alb.sampleRateKhz}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* SONGS VIEW */}
                {activeNav === 'songs' && !activeAlbum && (
                  <div className="space-y-6">
                    <header className="border-b border-[var(--kova-line)] pb-4 flex flex-wrap items-end justify-between gap-3">
                      <div>
                        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--kova-signal-text)]">
                          Bit-Perfect Library Index
                        </div>
                        <h1 className="font-shoulders text-4xl sm:text-5xl uppercase tracking-tight mt-1">
                          All Masters ({filteredTracks.length})
                        </h1>
                      </div>
                      <div className="flex flex-wrap gap-1.5 font-mono text-[10px] uppercase">
                        {(['all', 'hires', 'offline', 'spotify', 'youtube', 'local'] as SourceFilter[]).map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setSourceFilter(f)}
                            className={`px-2.5 py-1 border cursor-pointer ${
                              sourceFilter === f
                                ? 'border-[#ff5a1f] bg-[#ff5a1f] text-[#050505] font-semibold'
                                : 'border-[var(--kova-line)] text-[var(--kova-muted)]'
                            }`}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    </header>
                    {renderTrackTable(filteredTracks)}
                  </div>
                )}

                {/* PLAYLISTS VIEW (with Outside-Source Sync Bar + Re-Sync) */}
                {activeNav === 'playlists' && !activeAlbum && (
                  <div className="space-y-6">
                    <header className="border-b border-[var(--kova-line)] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                      <div>
                        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--kova-signal-text)]">
                          Synced Vault & Outside-Source Collections
                        </div>
                        <h1 className="font-shoulders text-4xl sm:text-5xl uppercase tracking-tight mt-1">
                          Playlists ({playlists.length})
                        </h1>
                      </div>
                      <form onSubmit={handleCreatePlaylist} className="flex gap-2">
                        <input
                          type="text"
                          data-testid="new-playlist-input"
                          value={newPlaylistName}
                          onChange={(e) => setNewPlaylistName(e.target.value)}
                          placeholder="New playlist name..."
                          className="px-3 py-2 bg-[var(--kova-surface)] border border-[var(--kova-line)] focus:border-[#ff5a1f] outline-none font-mono text-xs text-[var(--kova-text)]"
                        />
                        <button
                          type="submit"
                          data-testid="create-playlist-btn"
                          className="px-4 py-2 bg-[#ff5a1f] text-[#050505] font-mono text-xs font-semibold uppercase tracking-[0.12em] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Create
                        </button>
                      </form>
                    </header>

                    {/* Quick Outside-Source Playlist Import Bar */}
                    <form
                      onSubmit={(e) => void handleQuickExternalPlaylistSync(e)}
                      className="border border-[var(--kova-line)] bg-[var(--kova-surface)] p-4 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center"
                    >
                      <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--kova-signal-text)] shrink-0">
                        Sync Outside URL:
                      </span>
                      <input
                        type="text"
                        data-testid="quick-ext-playlist-input"
                        value={extSyncUrl}
                        onChange={(e) => setExtSyncUrl(e.target.value)}
                        placeholder="Paste Spotify, YouTube Music, Apple Music, TIDAL, or SoundCloud playlist link..."
                        className="flex-1 bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[#ff5a1f] outline-none px-3 py-1.5 font-mono text-xs text-[var(--kova-text)]"
                      />
                      <button
                        type="submit"
                        data-testid="quick-ext-playlist-btn"
                        disabled={syncingExtId === 'new' || !extSyncUrl.trim()}
                        className="px-4 py-1.5 bg-[#ff5a1f] text-[#050505] font-mono text-xs font-semibold uppercase tracking-[0.12em] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${syncingExtId === 'new' ? 'animate-spin' : ''}`} />
                        Import & Sync
                      </button>
                    </form>

                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {playlists.map((pl) => {
                        const selected = (activePlaylist?.id || playlists[0]?.id) === pl.id;
                        return (
                          <div
                            key={pl.id}
                            className={`p-4 border transition space-y-2 ${
                              selected
                                ? 'border-[#ff5a1f] bg-[var(--kova-surface-alt)]'
                                : 'border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[var(--kova-muted)]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedPlaylistId(pl.id)}
                              className="w-full text-left space-y-1.5 cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-medium text-sm text-[var(--kova-text)] truncate">{pl.name}</span>
                                <span className="font-mono text-[10px] text-[var(--kova-signal-text)] tabular-nums shrink-0">
                                  {pl.trackIds.length} tracks
                                </span>
                              </div>
                              <p className="text-xs text-[var(--kova-muted)] line-clamp-2">
                                {pl.description || 'Synced KOVA lossless playlist.'}
                              </p>
                            </button>
                            {pl.sourceProvider && (
                              <div className="pt-2 border-t border-[var(--kova-line)] flex items-center justify-between font-mono text-[10px]">
                                <span className="uppercase text-[var(--kova-signal-text)]">
                                  {pl.sourceProvider.replace('_', ' ')} SYNC
                                </span>
                                {pl.externalUrl && (
                                  <button
                                    type="button"
                                    onClick={() => void handleResyncPlaylist(pl)}
                                    className="inline-flex items-center gap-1 text-[var(--kova-muted)] hover:text-[var(--kova-text)] cursor-pointer"
                                  >
                                    <RefreshCw className={`w-3 h-3 ${syncingExtId === pl.id ? 'animate-spin' : ''}`} />
                                    Re-Sync
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {(activePlaylist || playlists[0]) && (() => {
                      const pl = activePlaylist || playlists[0];
                      const plTracks = pl.trackIds
                        .map((id) => tracks.find((t) => t.id === id))
                        .filter((t): t is Track => Boolean(t));
                      return (
                        <div className="space-y-3 pt-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="font-shoulders text-2xl uppercase tracking-wide">{pl.name}</h2>
                            {currentTrack && !pl.trackIds.includes(currentTrack.id) && (
                              <button
                                type="button"
                                onClick={() => handleAddTrackToPlaylist(pl.id, currentTrack.id)}
                                className="px-3 py-1.5 border border-[var(--kova-line)] font-mono text-[10px] uppercase tracking-[0.12em] hover:border-[#ff5a1f] cursor-pointer"
                              >
                                + Add Playing Track
                              </button>
                            )}
                          </div>
                          {renderTrackTable(plTracks)}
                        </div>
                      );
                    })()}
                  </div>
                )}

                {activeNav === 'upload' && <UploadPanel onAddTracks={handleAddTracks} />}

                {activeNav === 'harvest' && (
                  <HarvestPanel
                    accounts={accounts}
                    onAccountLinked={(prov, accountName, mode) =>
                      setAccounts((prev) =>
                        prev.map((a) => (a.provider === prov ? { ...a, connected: true, accountName, mode } : a)),
                      )
                    }
                    onHarvestedTrack={handleHarvestedTrack}
                    onSyncedExternalPlaylist={handleSyncedExternalPlaylist}
                  />
                )}

                {activeNav === 'sync' && (
                  <CloudSyncPanel
                    user={cloudUser}
                    cloudConnected={cloudConnected}
                    tracks={tracks}
                    playlists={playlists}
                    usedBytes={storageStats.usedBytes}
                    quotaBytes={storageStats.quotaBytes}
                    onSignIn={() => void handleCloudSignIn()}
                    onSignOut={() => void handleCloudSignOut()}
                    onForceSync={() => void handleForceSync()}
                  />
                )}

                {activeNav === 'platforms' && (
                  <DeviceShowcasePanel
                    track={currentTrack}
                    isPlaying={isPlaying}
                    currentTime={currentTime}
                    qualityMode={qualityMode}
                    spectrum={activeSpectrum}
                    activeLyric={activeLyricText}
                    backgroundRunning={backgroundRunning}
                    onTogglePlay={() => void handleTogglePlay()}
                    onLaunchWidget={() => setWidgetOpen(true)}
                    onPopOutDocumentPip={() => void handlePopOutDocumentPip()}
                    onToggleBackgroundRunning={() => {
                      const next = !backgroundRunning;
                      setBackgroundRunning(next);
                      showToast(next ? 'Spotify-style background playback enabled.' : 'Background keep-alive disabled.');
                    }}
                    canInstallPwa={canInstall}
                    onInstallPwa={() => void promptInstall()}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>

      {/* Persistent OLED Transport Deck */}
      <OledTransportDeck
        track={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        volume={volume}
        muted={muted}
        shuffle={shuffle}
        repeat={repeat}
        qualityMode={qualityMode}
        spectrum={activeSpectrum}
        eqOpen={eqOpen}
        lyricsOpen={lyricsOpen}
        widgetOpen={widgetOpen}
        activeLyric={activeLyricText}
        sleepRemainingSec={sleepRemainingSec}
        onTogglePlay={() => void handleTogglePlay()}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeek={handleSeek}
        onVolumeChange={handleVolumeChange}
        onToggleMute={handleToggleMute}
        onToggleShuffle={() => setShuffle((s) => !s)}
        onCycleRepeat={() => setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'))}
        onToggleQuality={handleToggleQuality}
        onToggleEq={() => setEqOpen((o) => !o)}
        onToggleLyrics={() => setLyricsOpen((o) => !o)}
        onToggleWidget={() => setWidgetOpen((o) => !o)}
        onToggleLike={handleToggleLike}
        onToggleOffline={(t) => void handleToggleOffline(t)}
        onOpenMobileSheet={() => setMobileSheetOpen(true)}
      />

      {/* Mobile Bottom Navigation Rail */}
      <nav
        className="lg:hidden shrink-0 grid grid-cols-6 border-t border-[var(--kova-line)] bg-[var(--kova-surface)] text-[var(--kova-muted)]"
        aria-label="Mobile Navigation"
      >
        {[
          { id: 'home' as NavSection, label: 'Vault', icon: Home },
          { id: 'albums' as NavSection, label: 'Albums', icon: Disc3 },
          { id: 'songs' as NavSection, label: 'Songs', icon: Music2 },
          { id: 'playlists' as NavSection, label: 'Lists', icon: ListMusic },
          { id: 'harvest' as NavSection, label: 'Harvest', icon: Radio },
          { id: 'platforms' as NavSection, label: 'Apps', icon: MonitorSmartphone },
        ].map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveNav(item.id);
                setSelectedAlbumId(null);
              }}
              className={`py-2 flex flex-col items-center justify-center gap-0.5 font-mono text-[9px] uppercase cursor-pointer ${
                active ? 'text-[var(--kova-signal-text)]' : ''
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Now Playing Sheet */}
      <MobileNowPlayingSheet
        open={mobileSheetOpen}
        track={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        qualityMode={qualityMode}
        spectrum={activeSpectrum}
        activeLyric={activeLyricText}
        nextLyric={nextLyricText}
        onClose={() => setMobileSheetOpen(false)}
        onTogglePlay={() => void handleTogglePlay()}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeek={handleSeek}
        onToggleQuality={handleToggleQuality}
        onToggleLike={handleToggleLike}
        onToggleOffline={(t) => void handleToggleOffline(t)}
        onOpenEq={() => setEqOpen(true)}
        onOpenLyrics={() => setLyricsOpen(true)}
      />

      {/* Slide-Over Synchronized Lyrics Preview Drawer */}
      <LyricsDrawer
        open={lyricsOpen}
        onClose={() => setLyricsOpen(false)}
        track={currentTrack}
        lines={currentLyricsEntry.lines}
        activeIndex={activeLyricIndex}
        sourceLabel={currentLyricsEntry.source}
        loading={lyricsLoading}
        rawLrc={currentLyricsEntry.rawLrc}
        onSeek={handleSeek}
        onSaveCustomLrc={handleSaveCustomLrc}
      />

      {/* Draggable Floating Mini-Player Hardware Widget */}
      <FloatingWidget
        open={widgetOpen}
        track={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        qualityMode={qualityMode}
        spectrum={activeSpectrum}
        activeLyric={activeLyricText}
        onClose={() => setWidgetOpen(false)}
        onTogglePlay={() => void handleTogglePlay()}
        onPrev={handlePrev}
        onNext={handleNext}
        onOpenLyrics={() => setLyricsOpen(true)}
        onPopOutDocumentPip={() => void handlePopOutDocumentPip()}
      />

      {/* Slide-Over DSP EQ, Background Daemon, Sleep Timer & Queue Drawer */}
      <EqQueueDrawer
        open={eqOpen}
        onClose={() => setEqOpen(false)}
        eqEnabled={eqEnabled}
        eqBands={eqBands}
        onToggleEqEnabled={handleToggleEqEnabled}
        onChangeEqBand={handleChangeEqBand}
        onApplyPreset={handleApplyEqPreset}
        backgroundRunning={backgroundRunning}
        onToggleBackgroundRunning={() => {
          const next = !backgroundRunning;
          setBackgroundRunning(next);
          showToast(next ? 'Spotify-style background playback enabled.' : 'Background keep-alive disabled.');
        }}
        sleepTimerMode={sleepTimerMode}
        sleepRemainingSec={sleepRemainingSec}
        onSelectSleepTimer={handleSelectSleepTimer}
        playbackRate={playbackRate}
        onChangePlaybackRate={handleChangePlaybackRate}
        loudnessNorm={loudnessNorm}
        onToggleLoudnessNorm={handleToggleLoudnessNorm}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        queue={tracks}
        currentTrackId={currentTrack?.id ?? null}
        onSelectTrack={(t) => void playTrack(t)}
      />

      {/* Keyboard Shortcuts Overlay */}
      <KeyboardShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      {/* Subtle Hardware Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="fixed bottom-28 right-5 z-50 border border-[#ff5a1f] bg-[#080808] text-[#eeede6] px-4 py-2.5 font-mono text-xs flex items-center gap-2 shadow-xl max-w-sm"
          >
            <Check className="w-3.5 h-3.5 text-[#ff5a1f] shrink-0" />
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Accessibility icon ref */}
      <span className="sr-only">
        <Cloud />
        <SlidersHorizontal />
      </span>
    </div>
  );
}
