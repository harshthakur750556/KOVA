import type { AudioSourceId, Playlist, QualityMode, ThemeMode, Track } from './types';
import { logBetaEvent } from './beta-logger';
import {
  nativeToRepeatCount,
  ordinalToRepeatMode,
  repeatCountToNative,
  repeatModeToOrdinal,
  type RepeatCount,
  type RepeatMode,
} from './repeat-logic';
import { isKnownPreviewClipUrl } from './sources-config';
import { stripTrackTitleMetadataNoise } from './track-matcher';

export const WIDGET_SYNC_CHANNEL = 'kova-widget-sync';
export const WIDGET_STORAGE_KEY = 'kova_widget_snapshot_v1';
export const MAX_WIDGET_PLAYLISTS = 24;
export const MAX_WIDGET_TRACKS_PER_SNAPSHOT = 500;

export function extrapolatePlayingPositionSec(params: {
  positionSec: number;
  durationSec: number;
  isPlaying: boolean;
  updatedAt: number;
  nowMs?: number;
}): number {
  const base = Number.isFinite(params.positionSec) && params.positionSec > 0 ? params.positionSec : 0;
  if (!params.isPlaying || !Number.isFinite(params.updatedAt) || params.updatedAt <= 0) {
    return base;
  }
  const now = params.nowMs ?? Date.now();
  const elapsedSec = Math.max(0, Math.min(15, (now - params.updatedAt) / 1000));
  const next = base + elapsedSec;
  if (Number.isFinite(params.durationSec) && params.durationSec > 0) {
    return Math.min(params.durationSec, next);
  }
  return next;
}

export interface WidgetTrackSnapshot {
  id: string;
  title: string;
  artist: string;
  album: string;
  coverUrl: string;
  durationSec: number;
  directUrl?: string;
  youtubeVideoId?: string;
  offlineCached?: boolean;
}

export interface WidgetPlaylistSnapshot {
  id: string;
  name: string;
  trackCount: number;
  trackIds: string[];
}

export interface WidgetStateSnapshot {
  updatedAt: number;
  theme: ThemeMode;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTimeSec: number;
  durationSec: number;
  qualityMode: QualityMode;
  activeLyric: string;
  activePlaylistId: string | null;
  activePlaylistName: string;
  repeatMode?: RepeatMode;
  repeatCount?: RepeatCount;
  shuffle?: boolean;
  activeSourceLabel?: string | null;
  currentTrack: WidgetTrackSnapshot | null;
  playlists: WidgetPlaylistSnapshot[];
  tracks: WidgetTrackSnapshot[];
  spectrum: number[];
}

export type WidgetCommandAction =
  | { type: 'play-pause' }
  | { type: 'prev' }
  | { type: 'next' }
  | { type: 'seek'; sec: number }
  | { type: 'select-track'; trackId: string; playlistId?: string | null }
  | { type: 'select-playlist'; playlistId: string }
  | { type: 'play-playlist'; playlistId: string; shuffle?: boolean }
  | { type: 'cycle-playlist' }
  | { type: 'toggle-repeat' }
  | { type: 'set-repeat'; mode: RepeatMode; count?: RepeatCount }
  | { type: 'toggle-shuffle' }
  | { type: 'switch-source'; sourceId?: AudioSourceId | 'next_match' }
  | { type: 'toggle-lyrics' }
  | { type: 'open-app'; expandPlaylist?: boolean };

export interface AndroidWidgetPlaybackSnapshot {
  playlistId: string;
  playlistName: string;
  currentIndex: number;
  currentTrackId: string;
  title: string;
  artist: string;
  album: string;
  isPlaying: boolean;
  headlessActive: boolean;
  stoppedOnResume?: boolean;
  playIntent?: boolean;
  repeatMode?: RepeatMode;
  repeatCount?: RepeatCount;
  positionSec: number;
  durationSec: number;
  updatedAt: number;
}

interface WidgetElectronBridge {
  syncWidgetState?: (snapshot: WidgetStateSnapshot) => Promise<boolean>;
  openWidgetWindow?: (expanded?: boolean) => Promise<boolean>;
  closeWidgetWindow?: () => Promise<boolean>;
  resizeWidgetWindow?: (expanded: boolean) => Promise<boolean>;
  sendWidgetCommand?: (cmd: WidgetCommandAction) => Promise<boolean>;
  onWidgetState?: (cb: (snapshot: WidgetStateSnapshot) => void) => () => void;
  onWidgetCommand?: (cb: (cmd: WidgetCommandAction) => void) => () => void;
}

interface WidgetAndroidBridge {
  syncWidgetState?: (jsonPayload: string) => void;
  setRepeatPreference?: (mode: number, count: number) => void;
  consumePendingWidgetIntent?: () => string;
  getWidgetPlaybackSnapshot?: () => string;
  handoffToWidgetAndMinimize?: (
    jsonPayload: string,
    trackId: string,
    title: string,
    artist: string,
    streamUrl: string,
    positionMs: number,
  ) => boolean;
  playNativeStream?: (
    streamUrl: string,
    trackId: string,
    title: string,
    artist: string,
    positionMs: number,
    headersJson: string,
  ) => boolean;
  prefetchNativeStream?: (
    trackId: string,
    title: string,
    artist: string,
    directUrl: string,
    durationSec: number,
    youtubeVideoId: string,
  ) => void;
  stopHeadlessPlayback?: () => boolean | void;
  resolveJioSaavnDirectAsync?: (
    title: string,
    artist: string,
    durationSec: number,
    quality: string,
    requestId: string,
  ) => void;
  consumePendingResumeSnapshot?: () => string;
  isIgnoringBatteryOptimizations?: () => boolean;
  requestBatteryOptimizationExemption?: () => boolean;
}

export function sanitizeDirectHttpsUrl(raw?: string | null): string | undefined {
  const s = (raw || '').trim();
  if (!s || !/^https:\/\//i.test(s)) return undefined;
  if (isKnownPreviewClipUrl(s)) return undefined;
  return s.slice(0, 1024);
}

export function sanitizeYouTubeVideoId(raw?: string | null): string | undefined {
  const s = (raw || '').trim();
  if (!s || !/^[A-Za-z0-9_-]{11}$/.test(s)) return undefined;
  return s;
}

export function toWidgetTrackSnapshot(
  track: Track,
  directUrlOverride?: string | null,
  youtubeVideoIdOverride?: string | null,
): WidgetTrackSnapshot {
  const youtubeVideoId = sanitizeYouTubeVideoId(
    youtubeVideoIdOverride || track.youtubeVideoId || track.youtubeVideoIds?.[0],
  );
  return {
    id: track.id,
    title: (track.title || 'Untitled').slice(0, 120),
    artist: (track.artist || 'Unknown artist').slice(0, 120),
    album: (track.album || 'KOVA Studio').slice(0, 120),
    coverUrl: (track.coverUrl || '').slice(0, 512),
    durationSec: Number.isFinite(track.durationSec) && track.durationSec > 0 ? Math.round(track.durationSec) : 0,
    directUrl: sanitizeDirectHttpsUrl(directUrlOverride || track.directFullAudioUrl || track.streamUrl),
    ...(youtubeVideoId ? { youtubeVideoId } : {}),
    offlineCached: Boolean(track.offlineCached),
  };
}

export function buildWidgetStateSnapshot(params: {
  theme: ThemeMode;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTimeSec: number;
  durationSec: number;
  qualityMode: QualityMode;
  activeLyric: string;
  currentTrack: Track | null;
  playlists: Playlist[];
  allTracks: Track[];
  activePlaylistId: string | null;
  repeatMode?: RepeatMode;
  repeatCount?: RepeatCount;
  shuffle?: boolean;
  activeSourceLabel?: string | null;
  directUrlMap?: Map<string, string>;
  currentYouTubeVideoId?: string | null;
  spectrum: number[];
}): WidgetStateSnapshot {
  const trackMap = new Map(params.allTracks.map((t) => [t.id, t]));
  const activePl =
    (params.activePlaylistId && params.playlists.find((p) => p.id === params.activePlaylistId)) ||
    params.playlists.find((p) => p.isDefaultSet) ||
    params.playlists[0] ||
    null;

  const playlists: WidgetPlaylistSnapshot[] = params.playlists
    .slice(0, MAX_WIDGET_PLAYLISTS)
    .map((p) => ({
      id: p.id,
      name: (p.name || 'Playlist').slice(0, 60),
      trackCount: p.trackIds.length,
      trackIds: p.trackIds.slice(0, MAX_WIDGET_TRACKS_PER_SNAPSHOT),
    }));

  const orderedIds: string[] = [];
  const seen = new Set<string>();
  const pushTrackId = (id: string) => {
    if (!id || seen.has(id) || !trackMap.has(id)) return;
    seen.add(id);
    orderedIds.push(id);
  };

  if (activePl) {
    const validPlIds = activePl.trackIds.filter((id) => Boolean(id && trackMap.has(id)));
    const curPlIdx = params.currentTrack ? validPlIds.indexOf(params.currentTrack.id) : -1;
    let startIdx = 0;
    if (curPlIdx >= MAX_WIDGET_TRACKS_PER_SNAPSHOT) {
      // Slide window to keep the active track and its surrounding neighbors in true playlist order
      const half = Math.floor(MAX_WIDGET_TRACKS_PER_SNAPSHOT / 2);
      startIdx = Math.max(0, Math.min(curPlIdx - half, validPlIds.length - MAX_WIDGET_TRACKS_PER_SNAPSHOT));
    }
    for (let i = startIdx; i < validPlIds.length; i++) {
      if (orderedIds.length >= MAX_WIDGET_TRACKS_PER_SNAPSHOT) break;
      pushTrackId(validPlIds[i]);
    }
  }
  if (params.currentTrack && trackMap.has(params.currentTrack.id) && !seen.has(params.currentTrack.id)) {
    if (orderedIds.length >= MAX_WIDGET_TRACKS_PER_SNAPSHOT) {
      orderedIds.pop();
    }
    orderedIds.push(params.currentTrack.id);
    seen.add(params.currentTrack.id);
  }
  for (const t of params.allTracks) {
    if (orderedIds.length >= MAX_WIDGET_TRACKS_PER_SNAPSHOT) break;
    pushTrackId(t.id);
  }

  const currentYtOverride = sanitizeYouTubeVideoId(params.currentYouTubeVideoId);
  const currentId = params.currentTrack?.id || null;
  const tracks = orderedIds
    .map((id) => trackMap.get(id))
    .filter((t): t is Track => Boolean(t))
    .map((t) =>
      toWidgetTrackSnapshot(
        t,
        params.directUrlMap?.get(t.id),
        t.id === currentId ? currentYtOverride : undefined,
      ),
    );

  const currentTrack = params.currentTrack
    ? toWidgetTrackSnapshot(
        params.currentTrack,
        params.directUrlMap?.get(params.currentTrack.id),
        currentYtOverride,
      )
    : null;

  return {
    updatedAt: Date.now(),
    theme: params.theme,
    isPlaying: params.isPlaying,
    isBuffering: params.isBuffering,
    currentTimeSec: Number.isFinite(params.currentTimeSec) && params.currentTimeSec >= 0 ? params.currentTimeSec : 0,
    durationSec:
      Number.isFinite(params.durationSec) && params.durationSec > 0
        ? params.durationSec
        : currentTrack?.durationSec || 0,
    qualityMode: params.qualityMode,
    activeLyric: (params.activeLyric || '').slice(0, 180),
    activePlaylistId: activePl?.id || null,
    activePlaylistName: (activePl?.name || 'Library').slice(0, 60),
    repeatMode: params.repeatMode ?? 'all',
    repeatCount: params.repeatCount ?? 'infinite',
    shuffle: Boolean(params.shuffle),
    activeSourceLabel: params.activeSourceLabel ?? null,
    currentTrack,
    playlists,
    tracks,
    spectrum: params.spectrum.slice(0, 24).map((v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0))),
  };
}

function sanitizeCoverHttpsUrl(raw?: string | null): string {
  const s = (raw || '').trim();
  if (!s || !/^https:\/\//i.test(s)) return '';
  return s.slice(0, 512);
}

export function buildAndroidWidgetPayloadJson(snapshot: WidgetStateSnapshot, allTracks?: Track[]): string {
  const activeTrackIdx = snapshot.currentTrack
    ? snapshot.tracks.findIndex((t) => t.id === snapshot.currentTrack!.id)
    : -1;
  const trackMap = new Map(snapshot.tracks.map((t) => [t.id, t]));
  if (allTracks && allTracks.length > 0) {
    for (const t of allTracks) {
      if (!trackMap.has(t.id)) {
        trackMap.set(t.id, toWidgetTrackSnapshot(t));
      }
    }
  }
  const playlists = snapshot.playlists.slice(0, MAX_WIDGET_PLAYLISTS).map((pl) => ({
    id: pl.id,
    name: pl.name,
    tracks: pl.trackIds
      .map((id) => trackMap.get(id))
      .filter((t): t is WidgetTrackSnapshot => Boolean(t))
      .slice(0, MAX_WIDGET_TRACKS_PER_SNAPSHOT)
      .map((t) => ({
        id: t.id,
        title: t.title,
        artist: t.artist,
        coverUrl: sanitizeCoverHttpsUrl(t.coverUrl),
        durationSec: t.durationSec,
        directUrl: t.directUrl || '',
        youtubeVideoId: t.youtubeVideoId || '',
      })),
  }));

  const trackId = snapshot.currentTrack?.id || '';
  const repeatMode = snapshot.repeatMode ?? 'all';
  const repeatCount = snapshot.repeatCount ?? 'infinite';
  return JSON.stringify({
    updatedAt: snapshot.updatedAt,
    isPlaying: snapshot.isPlaying,
    playlistId: snapshot.activePlaylistId || '',
    playlistName: snapshot.activePlaylistName || 'Library',
    currentIndex: Math.max(0, activeTrackIdx),
    trackId,
    currentTrackId: trackId,
    title: snapshot.currentTrack?.title || 'KOVA',
    artist: snapshot.currentTrack?.artist || 'Tap to play playlist',
    album: snapshot.currentTrack?.album || 'KOVA Studio',
    coverUrl: sanitizeCoverHttpsUrl(snapshot.currentTrack?.coverUrl),
    currentTimeSec: Math.max(0, Number(snapshot.currentTimeSec || 0)),
    durationSec: Math.round(snapshot.durationSec || 0),
    activeSourceLabel: snapshot.activeSourceLabel || '',
    repeatMode: repeatModeToOrdinal(repeatMode),
    repeatCount: repeatCountToNative(repeatCount),
    youtubeVideoId: snapshot.currentTrack?.youtubeVideoId || '',
    tracks: snapshot.tracks.slice(0, MAX_WIDGET_TRACKS_PER_SNAPSHOT).map((t) => ({
      id: t.id,
      title: t.title,
      artist: t.artist,
      coverUrl: sanitizeCoverHttpsUrl(t.coverUrl),
      durationSec: t.durationSec,
      directUrl: t.directUrl || '',
      youtubeVideoId: t.youtubeVideoId || '',
    })),
    playlists,
  });
}

export function getWidgetElectronBridge(): WidgetElectronBridge | null {
  if (typeof window === 'undefined') return null;
  return (window as unknown as { kovaDesktop?: WidgetElectronBridge }).kovaDesktop || null;
}

export function getWidgetAndroidBridge(): WidgetAndroidBridge | null {
  if (typeof window === 'undefined') return null;
  return (window as unknown as { KovaAndroidBackground?: WidgetAndroidBridge }).KovaAndroidBackground || null;
}

export function handoffNativeStreamPlayback(params: {
  streamUrl: string;
  trackId: string;
  title: string;
  artist: string;
  positionMs: number;
  headers?: Record<string, string>;
}): boolean {
  const android = getWidgetAndroidBridge();
  if (!android?.playNativeStream || !/^https:\/\//i.test(params.streamUrl)) return false;
  try {
    const headersJson = params.headers ? JSON.stringify(params.headers) : '';
    return Boolean(
      android.playNativeStream(
        params.streamUrl,
        params.trackId,
        params.title,
        params.artist,
        Math.max(0, Math.round(params.positionMs)),
        headersJson,
      ),
    );
  } catch {
    return false;
  }
}

export function prefetchAndroidNativeStream(params: {
  trackId: string;
  title: string;
  artist?: string;
  directUrl?: string;
  durationSec?: number;
  youtubeVideoId?: string;
}): void {
  const android = getWidgetAndroidBridge();
  if (!android?.prefetchNativeStream) return;
  const trackId = (params.trackId || '').trim();
  const title = (params.title || '').trim();
  if (!trackId && !title) return;
  try {
    const cleanDirect = sanitizeDirectHttpsUrl(params.directUrl) || '';
    const cleanYtVid = sanitizeYouTubeVideoId(params.youtubeVideoId) || '';
    const durSec =
      typeof params.durationSec === 'number' && Number.isFinite(params.durationSec) && params.durationSec > 0
        ? Math.round(params.durationSec)
        : 0;
    android.prefetchNativeStream(
      trackId,
      title,
      (params.artist || '').trim(),
      cleanDirect,
      durSec,
      cleanYtVid,
    );
  } catch {
    /* best-effort prefetch */
  }
}

export function stopAndroidHeadlessPlayback(): boolean {
  const android = getWidgetAndroidBridge();
  if (!android?.stopHeadlessPlayback) return false;
  try {
    const stopped = android.stopHeadlessPlayback();
    if (stopped !== false) {
      logBetaEvent('WIDGET', 'stop_android_headless_playback', { reason: 'webview_takeover' }, 'info');
    }
    return stopped !== false;
  } catch (err) {
    logBetaEvent('WIDGET', 'stop_android_headless_error', { error: err }, 'warn');
    return false;
  }
}

export interface AndroidJioSaavnDirectHit {
  url: string;
  durationSec: number | null;
  bitrateTag: string;
  title?: string;
  artist?: string;
}

const SAAVN_DIRECT_HIT_TTL_MS = 15 * 60_000;
const SAAVN_DIRECT_MISS_TTL_MS = 90_000;
const SAAVN_DIRECT_CACHE_MAX_ENTRIES = 150;
const androidSaavnDirectCache = new Map<string, { hit: AndroidJioSaavnDirectHit | null; expiresAt: number }>();
const inFlightSaavnDirect = new Map<string, Promise<AndroidJioSaavnDirectHit | null>>();

export function resetAndroidJioSaavnCacheForTests(): void {
  androidSaavnDirectCache.clear();
  inFlightSaavnDirect.clear();
}

function buildAndroidSaavnCacheKey(params: {
  title: string;
  artist: string;
  durationSec?: number;
  quality?: string;
}): string {
  const cleanTitle = stripTrackTitleMetadataNoise(params.title || '').toLowerCase();
  const primaryArtist = ((params.artist || '').split(/,|&|\bfeat\.?\b|\bft\.?\b/i)[0] || params.artist || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  const rawDur =
    typeof params.durationSec === 'number' && Number.isFinite(params.durationSec) && params.durationSec > 0
      ? params.durationSec
      : 0;
  const bucketDur = Math.round(rawDur / 5) * 5;
  const quality = (params.quality || 'original').trim().toLowerCase() || 'original';
  return `${cleanTitle}::${primaryArtist}::${bucketDur}::${quality}`;
}

function setAndroidSaavnCacheEntry(key: string, hit: AndroidJioSaavnDirectHit | null): void {
  if (androidSaavnDirectCache.has(key)) {
    androidSaavnDirectCache.delete(key);
  }
  while (androidSaavnDirectCache.size >= SAAVN_DIRECT_CACHE_MAX_ENTRIES) {
    const oldestKey = androidSaavnDirectCache.keys().next().value;
    if (oldestKey === undefined) break;
    androidSaavnDirectCache.delete(oldestKey);
  }
  const ttlMs = hit ? SAAVN_DIRECT_HIT_TTL_MS : SAAVN_DIRECT_MISS_TTL_MS;
  androidSaavnDirectCache.set(key, { hit, expiresAt: Date.now() + ttlMs });
}

export function isAndroidJioSaavnDirectAvailable(): boolean {
  return Boolean(getWidgetAndroidBridge()?.resolveJioSaavnDirectAsync);
}

export function resolveAndroidJioSaavnDirect(params: {
  title: string;
  artist: string;
  durationSec?: number;
  quality?: string;
  timeoutMs?: number;
  bypassCache?: boolean;
}): Promise<AndroidJioSaavnDirectHit | null> {
  const android = getWidgetAndroidBridge();
  if (!android?.resolveJioSaavnDirectAsync || typeof window === 'undefined') {
    return Promise.resolve(null);
  }

  const bypassCache = Boolean(params.bypassCache);
  const cacheKey = buildAndroidSaavnCacheKey(params);
  if (!bypassCache) {
    const cached = androidSaavnDirectCache.get(cacheKey);
    if (cached) {
      if (cached.expiresAt > Date.now()) {
        return Promise.resolve(cached.hit);
      }
      androidSaavnDirectCache.delete(cacheKey);
    }
    const existing = inFlightSaavnDirect.get(cacheKey);
    if (existing) {
      return existing;
    }
  }

  const requestId = `jio_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const timeoutMs = params.timeoutMs ?? 6000;
  const queryTitle = stripTrackTitleMetadataNoise(params.title || '') || (params.title || '');

  const reqPromise = new Promise<AndroidJioSaavnDirectHit | null>((resolve) => {
    let settled = false;
    const finish = (hit: AndroidJioSaavnDirectHit | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      window.removeEventListener('kova-android-saavn-result', handler as EventListener);
      setAndroidSaavnCacheEntry(cacheKey, hit);
      resolve(hit);
    };

    const handler = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          requestId?: string;
          ok?: boolean;
          url?: string;
          durationSec?: number;
          bitrateTag?: string;
          title?: string;
          artist?: string;
        }>
      ).detail;
      if (!detail || detail.requestId !== requestId) return;
      const url = (detail.url || '').trim();
      if (!detail.ok || !/^https:\/\//i.test(url) || isKnownPreviewClipUrl(url)) {
        finish(null);
        return;
      }
      finish({
        url,
        durationSec:
          typeof detail.durationSec === 'number' && Number.isFinite(detail.durationSec) && detail.durationSec > 0
            ? Math.round(detail.durationSec)
            : null,
        bitrateTag: (detail.bitrateTag || '320K').trim(),
        title: detail.title,
        artist: detail.artist,
      });
    };

    const timer = window.setTimeout(() => finish(null), timeoutMs);
    window.addEventListener('kova-android-saavn-result', handler as EventListener);
    try {
      android.resolveJioSaavnDirectAsync?.(
        queryTitle,
        params.artist || '',
        Math.max(0, Math.round(params.durationSec || 0)),
        params.quality || 'original',
        requestId,
      );
    } catch {
      finish(null);
    }
  });

  if (!bypassCache) {
    inFlightSaavnDirect.set(cacheKey, reqPromise);
    void reqPromise.finally(() => {
      if (inFlightSaavnDirect.get(cacheKey) === reqPromise) {
        inFlightSaavnDirect.delete(cacheKey);
      }
    });
  }

  return reqPromise;
}

export interface WidgetSyncDecision {
  apply: boolean;
  switchTrack: boolean;
  applySeek: boolean;
  applyPlayState: boolean;
  takeoverWebView: boolean;
  reason: string;
}

/**
 * Pure decision helper: determines whether an incoming Android widget/headless snapshot
 * may update WebView playback state. Prevents stale failed/stopped/auto-skipped snapshots
 * (e.g. isPlaying:false with leaked seekSec from a previous failing track) from hijacking
 * the active UI track or seek position.
 */
export function shouldApplyWidgetSyncSnapshot(params: {
  snapshot: AndroidWidgetPlaybackSnapshot | null;
  currentTrackId: string | null;
  lastAppPlaybackActionAtMs: number;
  matchedTrackId?: string | null;
  matchedTrackDurationSec?: number;
}): WidgetSyncDecision {
  const noop = (reason: string): WidgetSyncDecision => ({
    apply: false,
    switchTrack: false,
    applySeek: false,
    applyPlayState: false,
    takeoverWebView: false,
    reason,
  });

  const snap = params.snapshot;
  if (!snap) return noop('missing_snapshot');
  if (!snap.headlessActive && !snap.stoppedOnResume) return noop('headless_inactive');
  const staleCutoffMs = snap.stoppedOnResume
    ? params.lastAppPlaybackActionAtMs
    : params.lastAppPlaybackActionAtMs + 1200;
  if (snap.updatedAt > 0 && (snap.stoppedOnResume ? snap.updatedAt < staleCutoffMs : snap.updatedAt <= staleCutoffMs)) {
    return noop('stale_before_app_action');
  }
  if (!snap.currentTrackId && !snap.title) return noop('missing_track_identity');
  if (params.matchedTrackId === null) return noop('track_not_found');

  const targetTrackId = params.matchedTrackId || snap.currentTrackId || '';
  const isSameTrack = Boolean(params.currentTrackId && targetTrackId && params.currentTrackId === targetTrackId);
  const seekSec = Number.isFinite(snap.positionSec) ? Math.max(0, snap.positionSec) : 0;
  const snapDurationSec =
    Number.isFinite(snap.durationSec) && snap.durationSec > 0 ? snap.durationSec : 0;
  const matchedDurationSec =
    typeof params.matchedTrackDurationSec === 'number' &&
    Number.isFinite(params.matchedTrackDurationSec) &&
    params.matchedTrackDurationSec > 0
      ? params.matchedTrackDurationSec
      : 0;
  const maxDur = Math.max(snapDurationSec, matchedDurationSec);
  const hasValidSeek = seekSec > 0 && (maxDur <= 0 || seekSec < maxDur - 0.5);
  const wantsPlay = Boolean(snap.isPlaying || (snap.stoppedOnResume && snap.playIntent));

  if (wantsPlay) {
    return {
      apply: true,
      switchTrack: !isSameTrack,
      applySeek: hasValidSeek,
      applyPlayState: true,
      takeoverWebView: Boolean(snap.headlessActive || snap.stoppedOnResume),
      reason: snap.headlessActive
        ? 'active_headless_playing'
        : snap.isPlaying
          ? 'stopped_on_resume_playing'
          : 'stopped_on_resume_play_intent',
    };
  }

  // Never hijack track, duration, or seek position from a non-playing snapshot targeting a different track.
  if (!isSameTrack) {
    return noop(snap.stoppedOnResume ? 'stopped_different_track_ignored' : 'paused_different_track_ignored');
  }

  return {
    apply: true,
    switchTrack: false,
    applySeek: hasValidSeek,
    applyPlayState: true,
    takeoverWebView: false,
    reason: snap.stoppedOnResume ? 'stopped_same_track' : 'paused_same_track',
  };
}

export function getAndroidWidgetPlaybackSnapshot(): AndroidWidgetPlaybackSnapshot | null {
  const android = getWidgetAndroidBridge();
  if (!android?.getWidgetPlaybackSnapshot) return null;
  try {
    const raw = android.getWidgetPlaybackSnapshot();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AndroidWidgetPlaybackSnapshot> & {
      trackId?: string;
      positionMs?: number;
    };
    if (!parsed || typeof parsed !== 'object') return null;
    const resolvedTrackId = String(parsed.currentTrackId || parsed.trackId || '');
    const resolvedPosSec =
      typeof parsed.positionSec === 'number' && Number.isFinite(parsed.positionSec)
        ? Math.max(0, parsed.positionSec)
        : typeof parsed.positionMs === 'number' && Number.isFinite(parsed.positionMs)
          ? Math.max(0, parsed.positionMs / 1000)
          : 0;
    const rawDurationSec = Number(parsed.durationSec);
    const resolvedDurationSec =
      Number.isFinite(rawDurationSec) && rawDurationSec > 0 ? rawDurationSec : 0;
    return {
      playlistId: String(parsed.playlistId || ''),
      playlistName: String(parsed.playlistName || 'Library'),
      currentIndex: Number(parsed.currentIndex || 0),
      currentTrackId: resolvedTrackId,
      title: String(parsed.title || ''),
      artist: String(parsed.artist || ''),
      album: String(parsed.album || ''),
      isPlaying: Boolean(parsed.isPlaying),
      headlessActive: Boolean(parsed.headlessActive),
      ...(parsed.stoppedOnResume !== undefined ? { stoppedOnResume: Boolean(parsed.stoppedOnResume) } : {}),
      ...(parsed.playIntent !== undefined ? { playIntent: Boolean(parsed.playIntent) } : {}),
      ...(parsed.repeatMode !== undefined
        ? {
            repeatMode:
              typeof parsed.repeatMode === 'number'
                ? ordinalToRepeatMode(parsed.repeatMode)
                : parsed.repeatMode === 'off' || parsed.repeatMode === 'all' || parsed.repeatMode === 'one'
                  ? parsed.repeatMode
                  : undefined,
          }
        : {}),
      ...(parsed.repeatCount !== undefined ? { repeatCount: nativeToRepeatCount(parsed.repeatCount) } : {}),
      positionSec: extrapolatePlayingPositionSec({
        positionSec: resolvedPosSec,
        durationSec: resolvedDurationSec,
        isPlaying: Boolean(parsed.isPlaying),
        updatedAt: Number(parsed.updatedAt || 0),
      }),
      durationSec: resolvedDurationSec,
      updatedAt: Number(parsed.updatedAt || 0),
    };
  } catch {
    return null;
  }
}

export function handoffPlaybackToAndroidWidget(snapshot: WidgetStateSnapshot): boolean {
  const android = getWidgetAndroidBridge();
  if (!android?.handoffToWidgetAndMinimize) {
    logBetaEvent('WIDGET', 'android_handoff_bridge_unavailable', undefined, 'warn');
    return false;
  }
  try {
    const payload = buildAndroidWidgetPayloadJson(snapshot);
    const cur = snapshot.currentTrack;
    const ok = Boolean(
      android.handoffToWidgetAndMinimize(
        payload,
        cur?.id || '',
        cur?.title || 'KOVA',
        cur?.artist || '',
        cur?.directUrl || '',
        Math.max(0, Math.round((snapshot.currentTimeSec || 0) * 1000)),
      ),
    );
    logBetaEvent(
      'WIDGET',
      'android_handoff_result',
      {
        ok,
        trackId: cur?.id || null,
        title: cur?.title || null,
        hasDirectUrl: Boolean(cur?.directUrl),
        hasYoutubeVideoId: Boolean(cur?.youtubeVideoId),
        queueLength: snapshot.tracks.length,
        posSec: Math.round(snapshot.currentTimeSec || 0),
      },
      ok ? 'action' : 'warn',
    );
    return ok;
  } catch (err) {
    logBetaEvent('WIDGET', 'android_handoff_exception', { error: err }, 'error');
    return false;
  }
}

export function hasNativeDesktopWidgetWindow(): boolean {
  return Boolean(getWidgetElectronBridge()?.openWidgetWindow);
}

let lastAndroidWidgetSig = '';
let cachedWidgetBroadcastChannel: BroadcastChannel | null = null;

function getWidgetBroadcastChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!cachedWidgetBroadcastChannel) {
    try {
      cachedWidgetBroadcastChannel = new BroadcastChannel(WIDGET_SYNC_CHANNEL);
    } catch {
      return null;
    }
  }
  return cachedWidgetBroadcastChannel;
}

function buildAndroidWidgetStateSignature(snapshot: WidgetStateSnapshot): string {
  const allTrackIds = snapshot.tracks
    .slice(0, MAX_WIDGET_TRACKS_PER_SNAPSHOT)
    .map((t) => `${t.id}:${t.directUrl ? '1' : '0'}`)
    .join(',');
  const activeUrl = snapshot.currentTrack?.directUrl || '';
  const activeYtId = snapshot.currentTrack?.youtubeVideoId || '';
  return [
    snapshot.isPlaying ? '1' : '0',
    snapshot.activePlaylistId || '',
    snapshot.activePlaylistName || '',
    snapshot.currentTrack?.id || '',
    snapshot.currentTrack?.title || '',
    snapshot.currentTrack?.artist || '',
    Math.round(snapshot.durationSec || 0),
    snapshot.repeatMode || 'off',
    String(snapshot.repeatCount ?? 'infinite'),
    snapshot.playlists.length,
    allTrackIds,
    activeUrl,
    activeYtId,
  ].join('|');
}

let lastLocalWidgetSig = '';
let lastLocalWidgetPublishedAt = 0;

function buildGeneralWidgetStateSignature(snapshot: WidgetStateSnapshot): string {
  return [
    snapshot.theme,
    snapshot.isPlaying ? '1' : '0',
    snapshot.isBuffering ? '1' : '0',
    snapshot.activePlaylistId || '',
    snapshot.activePlaylistName || '',
    snapshot.repeatMode || '',
    String(snapshot.repeatCount ?? 'infinite'),
    snapshot.shuffle ? '1' : '0',
    snapshot.activeSourceLabel || '',
    snapshot.currentTrack?.id || '',
    snapshot.currentTrack?.title || '',
    snapshot.currentTrack?.artist || '',
    Math.floor(snapshot.currentTimeSec || 0),
    Math.round(snapshot.durationSec || 0),
    snapshot.playlists.length,
    snapshot.tracks.length,
    snapshot.activeLyric || '',
  ].join('|');
}

export function consumeAndroidPendingResumeSnapshot(): AndroidWidgetPlaybackSnapshot | null {
  const android = getWidgetAndroidBridge();
  if (!android?.consumePendingResumeSnapshot) return null;
  try {
    const raw = android.consumePendingResumeSnapshot();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AndroidWidgetPlaybackSnapshot> & {
      trackId?: string;
      positionMs?: number;
    };
    if (!parsed || typeof parsed !== 'object') return null;
    const resolvedTrackId = String(parsed.currentTrackId || parsed.trackId || '');
    const resolvedPosSec =
      typeof parsed.positionSec === 'number' && Number.isFinite(parsed.positionSec)
        ? Math.max(0, parsed.positionSec)
        : typeof parsed.positionMs === 'number' && Number.isFinite(parsed.positionMs)
          ? Math.max(0, parsed.positionMs / 1000)
          : 0;
    const rawDurationSec = Number(parsed.durationSec);
    const resolvedDurationSec = Number.isFinite(rawDurationSec) && rawDurationSec > 0 ? rawDurationSec : 0;
    return {
      playlistId: String(parsed.playlistId || ''),
      playlistName: String(parsed.playlistName || 'Library'),
      currentIndex: Number(parsed.currentIndex || 0),
      currentTrackId: resolvedTrackId,
      title: String(parsed.title || ''),
      artist: String(parsed.artist || ''),
      album: String(parsed.album || ''),
      isPlaying: Boolean(parsed.isPlaying),
      headlessActive: Boolean(parsed.headlessActive),
      ...(parsed.stoppedOnResume !== undefined ? { stoppedOnResume: Boolean(parsed.stoppedOnResume) } : {}),
      ...(parsed.playIntent !== undefined ? { playIntent: Boolean(parsed.playIntent) } : {}),
      ...(parsed.repeatMode !== undefined
        ? {
            repeatMode:
              typeof parsed.repeatMode === 'number'
                ? ordinalToRepeatMode(parsed.repeatMode)
                : parsed.repeatMode === 'off' || parsed.repeatMode === 'all' || parsed.repeatMode === 'one'
                  ? parsed.repeatMode
                  : undefined,
          }
        : {}),
      ...(parsed.repeatCount !== undefined ? { repeatCount: nativeToRepeatCount(parsed.repeatCount) } : {}),
      positionSec: extrapolatePlayingPositionSec({
        positionSec: resolvedPosSec,
        durationSec: resolvedDurationSec,
        isPlaying: Boolean(parsed.isPlaying),
        updatedAt: Number(parsed.updatedAt || 0),
      }),
      durationSec: resolvedDurationSec,
      updatedAt: Number(parsed.updatedAt || 0),
    };
  } catch {
    return null;
  }
}

export function isAndroidIgnoringBatteryOptimizations(): boolean {
  const android = getWidgetAndroidBridge();
  if (!android?.isIgnoringBatteryOptimizations) return true;
  try {
    return Boolean(android.isIgnoringBatteryOptimizations());
  } catch {
    return true;
  }
}

export function requestAndroidBatteryOptimizationExemption(): boolean {
  const android = getWidgetAndroidBridge();
  if (!android?.requestBatteryOptimizationExemption) return false;
  try {
    return Boolean(android.requestBatteryOptimizationExemption());
  } catch {
    return false;
  }
}

export function publishWidgetState(snapshot: WidgetStateSnapshot): void {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  const generalSig = buildGeneralWidgetStateSignature(snapshot);
  const shouldBroadcastLocal =
    generalSig !== lastLocalWidgetSig || now - lastLocalWidgetPublishedAt >= 1000;

  if (shouldBroadcastLocal) {
    lastLocalWidgetSig = generalSig;
    lastLocalWidgetPublishedAt = now;
    try {
      window.localStorage.setItem(WIDGET_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      /* ignore storage quota */
    }

    try {
      const ch = getWidgetBroadcastChannel();
      ch?.postMessage({ kind: 'state', payload: snapshot });
    } catch {
      /* ignore */
    }

    const desktop = getWidgetElectronBridge();
    if (desktop?.syncWidgetState) {
      void desktop.syncWidgetState(snapshot).catch(() => {});
    }
  }

  const android = getWidgetAndroidBridge();
  if (android?.syncWidgetState) {
    if (snapshot.tracks.length === 0 && !snapshot.currentTrack) {
      return;
    }
    const sig = buildAndroidWidgetStateSignature(snapshot);
    if (sig !== lastAndroidWidgetSig) {
      lastAndroidWidgetSig = sig;
      try {
        android.syncWidgetState(buildAndroidWidgetPayloadJson(snapshot));
        logBetaEvent(
          'WIDGET',
          'publish_android_widget_snapshot',
          {
            trackId: snapshot.currentTrack?.id || null,
            title: snapshot.currentTrack?.title || null,
            isPlaying: snapshot.isPlaying,
            playlistId: snapshot.activePlaylistId,
            tracksCount: snapshot.tracks.length,
            hasDirectUrl: Boolean(snapshot.currentTrack?.directUrl),
            sourceLabel: snapshot.activeSourceLabel || null,
          },
          'info',
        );
      } catch (err) {
        logBetaEvent('WIDGET', 'publish_android_widget_error', { error: err }, 'warn');
      }
    }
  }
}

export function readStoredWidgetState(): WidgetStateSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(WIDGET_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WidgetStateSnapshot;
    if (!parsed || !Array.isArray(parsed.tracks) || !Array.isArray(parsed.playlists)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function sendWidgetCommand(cmd: WidgetCommandAction): void {
  if (typeof window === 'undefined') return;
  const desktop = getWidgetElectronBridge();
  if (desktop?.sendWidgetCommand) {
    void desktop.sendWidgetCommand(cmd).catch(() => {});
  }
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(WIDGET_SYNC_CHANNEL);
      ch.postMessage({ kind: 'command', payload: cmd });
      ch.close();
    }
  } catch {
    /* ignore */
  }
}

export function subscribeWidgetCommands(onCommand: (cmd: WidgetCommandAction) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const cleanups: Array<() => void> = [];

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(WIDGET_SYNC_CHANNEL);
      ch.onmessage = (ev) => {
        if (ev?.data?.kind === 'command' && ev.data.payload?.type) {
          onCommand(ev.data.payload as WidgetCommandAction);
        }
      };
      cleanups.push(() => ch.close());
    }
  } catch {
    /* ignore */
  }

  const desktop = getWidgetElectronBridge();
  if (desktop?.onWidgetCommand) {
    cleanups.push(desktop.onWidgetCommand(onCommand));
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}

export function subscribeWidgetState(onState: (snapshot: WidgetStateSnapshot) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const cleanups: Array<() => void> = [];

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(WIDGET_SYNC_CHANNEL);
      ch.onmessage = (ev) => {
        if (ev?.data?.kind === 'state' && ev.data.payload) {
          onState(ev.data.payload as WidgetStateSnapshot);
        }
      };
      cleanups.push(() => ch.close());
    }
  } catch {
    /* ignore */
  }

  const onStorage = (ev: StorageEvent) => {
    if (ev.key === WIDGET_STORAGE_KEY && ev.newValue) {
      try {
        const parsed = JSON.parse(ev.newValue) as WidgetStateSnapshot;
        if (parsed && Array.isArray(parsed.tracks)) onState(parsed);
      } catch {
        /* ignore */
      }
    }
  };
  window.addEventListener('storage', onStorage);
  cleanups.push(() => window.removeEventListener('storage', onStorage));

  const desktop = getWidgetElectronBridge();
  if (desktop?.onWidgetState) {
    cleanups.push(desktop.onWidgetState(onState));
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}

export function parseWidgetDeepLinkExpand(rawUrlOrSearch: string): boolean {
  const s = (rawUrlOrSearch || '').trim();
  if (!s) return false;
  return /kova(?:-beta)?:\/\/widget/i.test(s) || /[?&]widget=(?:1|true|playlist|expand)/i.test(s);
}
