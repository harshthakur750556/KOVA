import type { AudioSourceId, AudioSourcesState, EqBands, HeadphoneProfile, QualityMode, Track } from './types';
import {
  getOfflineAudioBlob,
  minValidOfflineAudioBytes,
  removeOfflineAudioBlob,
} from './offline-vault';
import {
  buildPreferredSourceOrder,
  getDefaultSourcesState,
  isFullLengthDuration,
  serializeSourcesQueryParams,
} from './sources-config';
import { resolveApiUrl } from './api-url';
import { stripTrackTitleMetadataNoise } from './track-matcher';
import {
  buildClockSyncedWaveFrame,
  computeTimeDomainAmplitude,
  resampleBands,
  sampleNormalizedWaveform,
  type AudioWaveFrame,
} from './audio-wave';
import {
  buildInPlaceResumeUrl,
  shouldTriggerMidStreamRecovery,
} from './playback-sync';
import { shouldAutoRecoverBackgroundPause } from './background-daemon';
import {
  cancelAndroidYtDlpResolve,
  hasAndroidNativeCachedAudio,
  isAndroidYtDlpAvailable,
  resolveAndroidYtDlpAudioUrl,
  stageOfflineBlobToAndroidNative,
} from './android-ytdlp-bridge';
import {
  handoffNativeStreamPlayback,
  isAndroidJioSaavnDirectAvailable,
  resolveAndroidJioSaavnDirect,
} from './widget-bridge';
import {
  isConstrainedNetwork,
  readNetworkSignals,
  resolveEffectiveApiQuality,
  shouldPrefetchUpcomingTrack,
} from './network-policy';
import {
  resolveArchiveOrgDirectClient,
  resolveAudiusDirectClient,
  resolveSaavnMirrorDirectClient,
} from './client-music-fallback';
import { logBetaEvent } from './beta-logger';

export interface YTPlayerInstance {
  loadVideoById: (opts: { videoId: string; startSeconds?: number; suggestedQuality?: string } | string) => void;
  cueVideoById: (opts: { videoId: string; startSeconds?: number; suggestedQuality?: string } | string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  mute: () => void;
  unMute: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (vol: number) => void;
  setPlaybackRate: (rate: number) => void;
  setPlaybackQuality?: (quality: string) => void;
  setPlaybackQualityRange?: (min: string, max: string) => void;
  getPlaybackQuality?: () => string;
  getAvailableQualityLevels?: () => string[];
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

export interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    config: {
      height?: string | number;
      width?: string | number;
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
        onError?: (event: { data: number; target: YTPlayerInstance }) => void;
      };
    },
  ) => YTPlayerInstance;
  PlayerState?: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export const HEADPHONE_PROFILE_EQ: Record<HeadphoneProfile, EqBands> = {
  flat: { sub: 0, low: 0, mid: 0, presence: 0, air: 0 },
  planar: { sub: 2.5, low: 1.5, mid: 0, presence: 1, air: 2.5 },
  open_back: { sub: 3.5, low: 1, mid: 0.5, presence: 0.5, air: 1 },
  iem: { sub: 1.5, low: -1, mid: 1.5, presence: 2, air: 2 },
  club_bass: { sub: 6, low: 3.5, mid: -1.5, presence: 1, air: 2 },
  vocal: { sub: -1, low: 0, mid: 3, presence: 3.5, air: 1.5 },
};

// Tiny 44-byte 1-sample silent WAV used ONLY synchronously inside click gestures
// so HTMLAudioElement stays unlocked across async /api/full-audio resolution on Firefox/Safari/Android.
const SILENT_GESTURE_UNLOCK_WAV =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

// Global registry ensuring strictly ONE KovaAudioEngine instance can output sound at any time
// (prevents duplicate audio across React StrictMode mounts, HMR, or stale instances).
const activeEngineRegistry = new Set<KovaAudioEngine>();

let ytApiPromise: Promise<YTNamespace | null> | null = null;

export function loadYouTubeIframeApi(): Promise<YTNamespace | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve) => {
    const finishFail = () => {
      ytApiPromise = null;
      resolve(window.YT?.Player ? window.YT : null);
    };
    const timeout = setTimeout(finishFail, 6500);
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timeout);
      prevReady?.();
      resolve(window.YT || null);
    };
    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    if (!existing) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => {
        clearTimeout(timeout);
        try {
          tag.remove();
        } catch {
          /* ignore */
        }
        finishFail();
      };
      document.head.appendChild(tag);
    }
  });

  return ytApiPromise;
}

export type ActivePlaybackMode = 'idle' | 'youtube_full' | 'webaudio_stream';

interface DirectAudioCandidate {
  url: string;
  sourceId: string;
  sourceLabel: string;
  durationSec: number | null;
}

interface FullAudioApiPayload {
  directAudioUrl?: string | null;
  directAudioCandidates?: DirectAudioCandidate[];
  sourceLabel?: string | null;
  videoIds?: string[];
  durationSec?: number | null;
  diagnostics?: {
    directAttempted?: number;
    directFailed?: number;
    directEmpty?: number;
    directCircuitOpen?: number;
    upstreams?: Array<{
      source: string;
      outcome: string;
      host?: string;
      status?: number;
      error?: string;
    }>;
  } | null;
}

export class KovaAudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private tapAnalyser: AnalyserNode | null = null;
  private tapStreamSource: MediaStreamAudioSourceNode | null = null;
  private tapSilentFrames = 0;
  private tapAttachedTo: HTMLAudioElement | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private clarityShelf: BiquadFilterNode | null = null;
  private saverFilter: BiquadFilterNode | null = null;
  private spatialDelay: DelayNode | null = null;
  private spatialWetGain: GainNode | null = null;
  private eqNodes: BiquadFilterNode[] = [];

  // Single HTMLAudioElement (no redundant fallbackAudio!)
  private htmlAudio: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private gestureUnlocked = false;

  // Single Full-Song YouTube IFrame Audio Engine (only used if direct full streams unavailable)
  private ytHostEl: HTMLDivElement | null = null;
  private ytPlayer: YTPlayerInstance | null = null;
  private ytReady = false;
  private ytInitPromise: Promise<YTPlayerInstance | null> | null = null;
  private ytCandidates: string[] = [];
  private ytCandidateIdx = 0;
  private ytAutoPlayPending = false;
  private ytDurationSec = 0;
  private ytWatchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private htmlWatchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private ytIgnoreEndUntilMs = 0;
  private ytLoadingForTrackId: string | null = null;

  // Atomic state & concurrency guards
  private pendingSeekSec: number | null = null;
  private loadSeq = 0;
  private activeAttemptId = 0;
  private isResolvingTrack = false;
  private pendingSwitchInFlight = false;
  private disposed = false;

  private isPlaying = false;
  private playbackMode: ActivePlaybackMode = 'idle';
  private activeObjectUrl: string | null = null;
  private currentTrack: Track | null = null;
  private currentTimeSec = 0;
  private volume = 0.78;
  private playbackRate = 1.0;
  private loudnessNorm = false;
  private spatialAudio = false;
  private crossfadeSec = 3;
  private qualityMode: QualityMode = 'original';
  private eqEnabled = true;
  private eqBands: EqBands = { sub: 0, low: 0, mid: 0, presence: 0, air: 0 };
  private freqBins = new Uint8Array(128);
  private timeDomainBins = new Uint8Array(256);
  private waveBandsBuf: number[] = new Array<number>(32).fill(0);
  private waveWaveformBuf: number[] = new Array<number>(48).fill(0);
  private zeroBandsBuf: number[] = new Array<number>(32).fill(0);
  private zeroWaveformBuf: number[] = new Array<number>(48).fill(0);
  private cachedWaveFrame: { ts: number; frame: AudioWaveFrame } | null = null;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private stallRecoveryTimer: ReturnType<typeof setTimeout> | null = null;
  private pauseFadeTimer: ReturnType<typeof setTimeout> | null = null;

  private onEndedCallback: (() => void) | null = null;
  private onPlayStateCallback: ((playing: boolean) => void) | null = null;
  private onBufferingCallback: ((buffering: boolean) => void) | null = null;
  private onDurationCallback: ((durationSec: number) => void) | null = null;
  private onSourceResolvedCallback: ((sourceLabel: string | null, trackId: string) => void) | null = null;
  private onDirectStreamResolvedCallback: ((track: Track, proxiedUrl: string, rawDirectUrl?: string) => void) | null = null;
  private onPlaybackErrorCallback: ((message: string, trackId: string) => void) | null = null;
  private onOfflineCacheInvalidatedCallback: ((trackId: string) => void) | null = null;
  private onNativeHandoffCallback: ((trackId: string, positionSec: number) => void) | null = null;

  private sourceConfig: AudioSourcesState = getDefaultSourcesState();
  private backgroundRunning = true;
  private batteryDataSaver = false;
  private wantsPlayback = false;
  private userPaused = false;
  private ytHiddenPausedTicks = 0;
  private bgResumeTimer: ReturnType<typeof setTimeout> | null = null;
  private isBufferingState = false;
  private currentHtmlUrl: string | null = null;
  private currentHtmlEnforceFull = true;
  private inPlaceRetryCount = 0;
  private freshRefetchAttempted = false;
  private ytNudgeAttempted = false;
  private lastProgressSec = 0;
  private lastProgressAtMs = 0;
  private directCandidates: DirectAudioCandidate[] = [];
  private directCandidateIdx = 0;
  private activeSourceLabel: string | null = null;
  private triedDirectProxyFallback = new Set<string>();
  private ytdlpInfoCache: { available: boolean; downloader: string; expiresAt: number } | null = null;
  private ytdlpTriedForSeq = -1;
  private activeYtDlpRequestId: string | null = null;
  private nativeStreamHandedOff = false;
  private inFlightApiFetches = new Map<string, Promise<FullAudioApiPayload | null>>();
  private fullAudioApiCache = new Map<string, { payload: FullAudioApiPayload | null; expiresAt: number }>();
  private probeApiCache = new Map<string, { payload: FullAudioApiPayload | null; expiresAt: number }>();
  private prefetchedAudio = new Map<
    string,
    {
      directAudioCandidates: DirectAudioCandidate[];
      sourceLabel: string | null;
      videoIds: string[];
      durationSec: number | null;
      expiresAt: number;
    }
  >();

  private endedDispatchedForSeq = -1;

  private async checkYtDlpAvailable(): Promise<{ available: boolean; downloader: string }> {
    if (typeof window === 'undefined') return { available: false, downloader: 'none' };
    if (this.ytdlpInfoCache && this.ytdlpInfoCache.expiresAt > Date.now()) {
      return { available: this.ytdlpInfoCache.available, downloader: this.ytdlpInfoCache.downloader };
    }
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 2500);
    try {
      const res = await fetch(resolveApiUrl('/api/ytdlp-audio?mode=info'), {
        credentials: 'omit',
        signal: ctrl.signal,
      }).catch(() => null);
      if (!res?.ok) {
        this.ytdlpInfoCache = { available: false, downloader: 'none', expiresAt: Date.now() + 60_000 };
        return { available: false, downloader: 'none' };
      }
      const data = (await res.json().catch(() => null)) as {
        ytdlpAvailable?: boolean;
        downloader?: string;
      } | null;
      const available = Boolean(data?.ytdlpAvailable);
      const downloader = data?.downloader || 'none';
      this.ytdlpInfoCache = { available, downloader, expiresAt: Date.now() + 5 * 60_000 };
      return { available, downloader };
    } finally {
      window.clearTimeout(timer);
    }
  }

  private buildYtDlpStreamUrl(track: Track, videoId?: string | null): string {
    const params = new URLSearchParams();
    if (videoId) params.set('videoId', videoId);
    params.set('title', track.title);
    params.set('artist', track.artist);
    if (track.durationSec && track.durationSec > 0) {
      params.set('duration', String(Math.round(track.durationSec)));
    }
    params.set(
      'quality',
      resolveEffectiveApiQuality(this.qualityMode, readNetworkSignals(), {
        batteryDataSaver: this.batteryDataSaver,
      }),
    );
    return resolveApiUrl(`/api/ytdlp-audio?${params.toString()}`);
  }

  private applyAudioRateAndPitch(el: HTMLAudioElement): void {
    const safeRate = Number.isFinite(this.playbackRate)
      ? Math.max(0.5, Math.min(2, this.playbackRate))
      : 1.0;
    try {
      el.defaultPlaybackRate = safeRate;
      el.playbackRate = safeRate;
      const pitched = el as HTMLAudioElement & {
        preservesPitch?: boolean;
        mozPreservesPitch?: boolean;
        webkitPreservesPitch?: boolean;
      };
      if ('preservesPitch' in pitched) pitched.preservesPitch = true;
      if ('webkitPreservesPitch' in pitched) pitched.webkitPreservesPitch = true;
      if ('mozPreservesPitch' in pitched) pitched.mozPreservesPitch = true;
    } catch {
      /* ignore */
    }
  }

  private isHlsStreamUrl(url: string | null | undefined): boolean {
    if (!url) return false;
    return /\.m3u8(?:[?#]|$)/i.test(url) || /\/hls\/.*m3u8/i.test(url);
  }

  private canBrowserPlayNativeHls(el?: HTMLAudioElement | null): boolean {
    if (typeof document === 'undefined') return false;
    const probe = el || this.htmlAudio || document.createElement('audio');
    if (!probe || typeof probe.canPlayType !== 'function') return false;
    return (
      probe.canPlayType('application/vnd.apple.mpegurl') !== '' ||
      probe.canPlayType('application/x-mpegURL') !== ''
    );
  }

  private async resolveClientDirectFallback(
    track: Track,
    preferred?: AudioSourceId,
    bypassCache = false,
  ): Promise<DirectAudioCandidate[]> {
    if (typeof window === 'undefined') return [];
    const results: DirectAudioCandidate[] = [];
    const cleanTitle = stripTrackTitleMetadataNoise(track.title) || track.title.trim();
    const quality = resolveEffectiveApiQuality(this.qualityMode, readNetworkSignals(), {
      batteryDataSaver: this.batteryDataSaver,
    });

    // 1. On Android app, query www.jiosaavn.com directly via native Java (phone's own IP, zero CORS,
    // bypasses US Cloudflare Worker geo-filtering that hides licensed English tracks like Espresso/rockstar!).
    if (
      (!preferred || preferred === 'jiosaavn' || preferred === 'saavn_mirror') &&
      isAndroidJioSaavnDirectAvailable()
    ) {
      const nativeHit = await resolveAndroidJioSaavnDirect({
        title: cleanTitle,
        artist: track.artist,
        durationSec: track.durationSec,
        quality,
        timeoutMs: 5500,
        bypassCache,
      }).catch(() => null);
      if (nativeHit?.url) {
        const srcId = preferred === 'saavn_mirror' ? 'saavn_mirror' : 'jiosaavn';
        const srcLabel =
          srcId === 'saavn_mirror'
            ? `Saavn Edge Mirror ${nativeHit.bitrateTag}`
            : `JioSaavn HD ${nativeHit.bitrateTag}`;
        logBetaEvent(
          'API',
          'android_jiosaavn_direct_hit',
          { trackId: track.id, bitrate: nativeHit.bitrateTag, srcId },
          'info',
        );
        results.push({
          url: nativeHit.url,
          durationSec: nativeHit.durationSec || track.durationSec || null,
          sourceId: srcId,
          sourceLabel: srcLabel,
        });
        return results;
      }
    }

    // 2. Targeted direct CORS-verified client resolvers
    if (preferred === 'jiosaavn' || preferred === 'saavn_mirror') {
      return resolveSaavnMirrorDirectClient({
        title: cleanTitle,
        artist: track.artist,
        durationSec: track.durationSec,
        quality,
        asSourceId: preferred === 'jiosaavn' ? 'jiosaavn' : 'saavn_mirror',
      }).catch(() => []);
    }

    if (preferred === 'audius') {
      return resolveAudiusDirectClient({
        title: cleanTitle,
        artist: track.artist,
        durationSec: track.durationSec,
      }).catch(() => []);
    }

    if (preferred === 'archive_org') {
      return resolveArchiveOrgDirectClient({
        title: cleanTitle,
        artist: track.artist,
        durationSec: track.durationSec,
      }).catch(() => []);
    }

    // 3. No direct browser CORS resolver exists for Invidious / Piped / Jamendo / SoundCloud when Worker missed
    if (preferred) {
      return [];
    }

    // 4. Broad automatic fallback: race Saavn multi-mirror, Audius 2-tier, and Archive.org in parallel
    const [saavnHits, audiusHits, archiveHits] = await Promise.all([
      resolveSaavnMirrorDirectClient({
        title: cleanTitle,
        artist: track.artist,
        durationSec: track.durationSec,
        quality,
        asSourceId: 'saavn_mirror',
      }).catch(() => []),
      resolveAudiusDirectClient({
        title: cleanTitle,
        artist: track.artist,
        durationSec: track.durationSec,
      }).catch(() => []),
      resolveArchiveOrgDirectClient({
        title: cleanTitle,
        artist: track.artist,
        durationSec: track.durationSec,
      }).catch(() => []),
    ]);

    const seen = new Set<string>();
    for (const hit of [...saavnHits, ...audiusHits, ...archiveHits]) {
      if (!hit?.url || seen.has(hit.url)) continue;
      seen.add(hit.url);
      results.push(hit);
    }

    return results;
  }

  private shouldPreferNativeHtmlOutput(): boolean {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    const isMobileUa = /Android|iPhone|iPad|iPod|Mobile|wv|Capacitor/i.test(ua);
    const hasNativeAndroid = Boolean(
      (window as unknown as { KovaAndroidBackground?: unknown; KovaAndroidAuth?: unknown })
        .KovaAndroidBackground ||
        (window as unknown as { KovaAndroidAuth?: unknown }).KovaAndroidAuth,
    );
    return isMobileUa || hasNativeAndroid;
  }

  private getPreferredStreamUrl(rawUrl: string): string {
    const clean = (rawUrl || '').trim();
    if (!clean) return clean;
    if (this.isHlsStreamUrl(clean)) return clean;
    const isHttpsCdn = /^https:\/\//i.test(clean);
    if ((this.shouldPreferNativeHtmlOutput() || this.backgroundRunning) && !this.mediaSource && isHttpsCdn && !this.triedDirectProxyFallback.has(clean)) {
      return clean;
    }
    return resolveApiUrl(`/api/audio-proxy?url=${encodeURIComponent(clean)}`);
  }

  private emitBuffering(buffering: boolean): void {
    if (this.isBufferingState === buffering) return;
    this.isBufferingState = buffering;
    this.onBufferingCallback?.(buffering);
  }

  private dispatchEndedOnce(): void {
    if (this.endedDispatchedForSeq === this.loadSeq) return;
    this.endedDispatchedForSeq = this.loadSeq;
    this.isPlaying = false;
    this.wantsPlayback = false;
    this.userPaused = false;
    this.ytHiddenPausedTicks = 0;
    this.emitBuffering(false);
    this.stopProgressTick();
    this.onPlayStateCallback?.(false);
    this.onEndedCallback?.();
  }

  /**
   * Called by the unthrottled Web Worker background daemon (1Hz) and on visibility/focus transitions
   * to keep audio playing while the screen is off or window is hidden, detect missed `ended`
   * events, recover unexpected OS pauses or silent stalls, and signal next-track prefetching.
   */
  public backgroundHeartbeatTick(): {
    currentTime: number;
    duration: number;
    shouldPrefetchNext: boolean;
  } {
    if (this.disposed) {
      return { currentTime: 0, duration: 0, shouldPrefetchNext: false };
    }
    if (this.ctx && this.ctx.state !== 'running' && (this.isPlaying || (this.wantsPlayback && !this.userPaused))) {
      void this.ctx.resume().catch(() => {});
    }

    const nowMs = Date.now();
    const documentHidden = typeof document !== 'undefined' && document.hidden;
    const shouldRecover = shouldAutoRecoverBackgroundPause({
      backgroundRunning: this.backgroundRunning,
      wantsPlayback: this.wantsPlayback,
      userPaused: this.userPaused,
      isResolving: this.isResolvingTrack,
    });

    if (this.playbackMode === 'webaudio_stream' && this.htmlAudio) {
      const el = this.htmlAudio;
      const cur = Number.isFinite(el.currentTime) ? el.currentTime : this.currentTimeSec;
      const dur =
        Number.isFinite(el.duration) && el.duration > 1 ? el.duration : this.getDuration();
      this.currentTimeSec = cur;

      // 1. Detect missed track completion while screen was off / tab suspended
      if (
        (this.isPlaying || this.wantsPlayback) &&
        !this.userPaused &&
        !this.isResolvingTrack &&
        (el.ended || (dur > 10 && cur >= dur - 0.35 && el.paused))
      ) {
        this.dispatchEndedOnce();
        return { currentTime: cur, duration: dur, shouldPrefetchNext: false };
      }

      // 2. Recover unexpected OS/window-hide pause while user expects active playback
      if (
        (this.isPlaying || shouldRecover) &&
        !this.userPaused &&
        !this.isResolvingTrack &&
        el.paused &&
        !el.ended &&
        el.src &&
        el.readyState >= 2
      ) {
        this.isPlaying = true;
        this.lastProgressAtMs = nowMs;
        void el.play().catch(() => {});
        return {
          currentTime: cur,
          duration: dur,
          shouldPrefetchNext: Boolean(this.isPlaying && dur > 30 && dur - cur <= 32),
        };
      }

      // 3. Detect silent mid-stream stall even if main-thread setInterval was throttled.
      // Never nuke audio.src while hidden unless the element explicitly errored or lost source.
      const hasMediaError = Boolean(el.error || el.networkState === 3);
      if (!el.paused && cur > this.lastProgressSec + 0.05) {
        this.lastProgressSec = cur;
        this.lastProgressAtMs = nowMs;
        if (this.inPlaceRetryCount > 0) this.inPlaceRetryCount = 0;
        this.emitBuffering(false);
      } else if (
        shouldTriggerMidStreamRecovery({
          isPlaying: this.isPlaying,
          isResolving: this.isResolvingTrack,
          paused: el.paused,
          currentTimeSec: cur,
          lastProgressSec: this.lastProgressSec,
          lastProgressAtMs: this.lastProgressAtMs,
          nowMs,
          stallThresholdMs: 11000,
          documentHidden,
          hasMediaError,
        })
      ) {
        const resumeAt = Math.max(this.lastProgressSec, cur);
        this.pendingSeekSec = resumeAt;
        this.lastProgressAtMs = nowMs;
        const seq = this.loadSeq;
        this.activeAttemptId += 1;
        if (this.inPlaceRetryCount < 4 && this.currentHtmlUrl && !this.currentHtmlUrl.startsWith('blob:')) {
          void this.attemptInPlaceHtmlReconnect(resumeAt, seq);
        } else {
          void this.failoverNextDirectOrYouTube(true, seq);
        }
      }

      return {
        currentTime: cur,
        duration: dur,
        shouldPrefetchNext: Boolean(this.isPlaying && dur > 30 && dur - cur <= 32),
      };
    }

    if (this.playbackMode === 'youtube_full' && this.ytPlayer && this.ytReady) {
      try {
        const st = this.ytPlayer.getPlayerState();
        const cur = this.ytPlayer.getCurrentTime() || this.currentTimeSec;
        const dur = this.getDuration();
        if (st === 1) {
          this.ytHiddenPausedTicks = 0;
          this.lastProgressSec = cur;
          this.lastProgressAtMs = nowMs;
          this.emitBuffering(false);
        }
        if (st === 0 && (this.isPlaying || this.wantsPlayback) && !this.userPaused && !this.ytAutoPlayPending && nowMs >= this.ytIgnoreEndUntilMs) {
          this.dispatchEndedOnce();
          return { currentTime: cur, duration: dur, shouldPrefetchNext: false };
        }
        // Recover unexpected YouTube IFrame auto-pause when window is closed to tray / app is backgrounded
        if (shouldRecover && (st === 2 || st === 5 || st === -1) && !this.ytAutoPlayPending) {
          this.ytHiddenPausedTicks += 1;
          this.isPlaying = true;
          // If YouTube actively blocks playback while hidden and we have a direct native <audio> stream, hand off right away
          if (
            (documentHidden || this.ytHiddenPausedTicks >= 2) &&
            this.directCandidates.length > 0 &&
            this.currentTrack
          ) {
            this.ytHiddenPausedTicks = 0;
            const fallbackCand = this.directCandidates[0];
            this.pendingSeekSec = cur > 1 ? cur : null;
            this.activeSourceLabel = fallbackCand.sourceLabel;
            this.onSourceResolvedCallback?.(this.activeSourceLabel, this.currentTrack.id);
            void this.loadHtmlAudioUrl(
              this.getPreferredStreamUrl(fallbackCand.url),
              true,
              this.loadSeq,
              true,
            );
          } else if (
            (documentHidden || this.ytHiddenPausedTicks >= 2) &&
            !this.freshRefetchAttempted &&
            !this.activeYtDlpRequestId &&
            !this.pendingSwitchInFlight &&
            this.currentTrack
          ) {
            // Try one non-destructive fresh lookup for a native <audio> stream (which survives backgrounding)
            this.freshRefetchAttempted = true;
            const seq = this.loadSeq;
            const trackToUpgrade = this.currentTrack;
            const resumeAt = cur > 1 ? cur : 0;
            void this.fetchFullAudioFromApi(trackToUpgrade, true, undefined, true)
              .then((freshRes) => {
                if (this.disposed || seq !== this.loadSeq || !this.wantsPlayback || this.userPaused) return;
                const upgraded = this.normalizeDirectCandidates(freshRes);
                if (upgraded.length > 0) {
                  this.directCandidates = upgraded;
                  this.directCandidateIdx = 0;
                  this.pendingSeekSec = resumeAt > 1 ? resumeAt : null;
                  this.activeSourceLabel = upgraded[0].sourceLabel;
                  this.onSourceResolvedCallback?.(this.activeSourceLabel, trackToUpgrade.id);
                  void this.loadHtmlAudioUrl(this.getPreferredStreamUrl(upgraded[0].url), true, seq, true);
                } else if (isAndroidYtDlpAvailable() && this.ytdlpTriedForSeq !== seq) {
                  this.ytdlpTriedForSeq = seq;
                  void this.resolveAndroidYtDlpWithCancel(
                    {
                      videoId: this.ytCandidates[0] || trackToUpgrade.youtubeVideoId,
                      query: `${trackToUpgrade.artist} ${trackToUpgrade.title}`.trim(),
                      title: trackToUpgrade.title,
                      artist: trackToUpgrade.artist,
                      durationSec: trackToUpgrade.durationSec,
                      timeoutMs: 45_000,
                    },
                    seq,
                    () => !this.disposed && seq === this.loadSeq && this.wantsPlayback && !this.userPaused,
                  ).then((nativeUrl) => {
                    if (!nativeUrl || this.disposed || seq !== this.loadSeq || !this.wantsPlayback || this.userPaused) return;
                    this.directCandidates = [
                      {
                        url: nativeUrl,
                        sourceId: 'android_ytdlp',
                        sourceLabel: 'Android yt-dlp',
                        durationSec: this.ytDurationSec || trackToUpgrade.durationSec || null,
                      },
                    ];
                    this.directCandidateIdx = 0;
                    this.pendingSeekSec = resumeAt > 1 ? resumeAt : null;
                    this.activeSourceLabel = 'Android yt-dlp';
                    this.onSourceResolvedCallback?.(this.activeSourceLabel, trackToUpgrade.id);
                    void this.loadHtmlAudioUrl(nativeUrl, true, seq, true);
                  });
                } else {
                  try {
                    this.ytPlayer?.unMute();
                    this.ytPlayer?.playVideo();
                  } catch {
                    /* ignore */
                  }
                }
              })
              .catch(() => {
                try {
                  this.ytPlayer?.unMute();
                  this.ytPlayer?.playVideo();
                } catch {
                  /* ignore */
                }
              });
          } else {
            try {
              this.ytPlayer.unMute();
              this.ytPlayer.playVideo();
            } catch {
              /* ignore */
            }
          }
        }
        return {
          currentTime: cur,
          duration: dur,
          shouldPrefetchNext: Boolean(this.isPlaying && dur > 30 && dur - cur <= 32),
        };
      } catch {
        /* ignore */
      }
    }

    return {
      currentTime: this.currentTimeSec,
      duration: this.getDuration(),
      shouldPrefetchNext: false,
    };
  }

  /**
   * Called when returning to the app/tab from background. Resets the stall clock so throttled
   * background timers never trigger a false reconnect or buffering flash, clears stale spinners
   * if playback is already healthy, and gently resumes only if genuinely paused.
   */
  public onForegroundResume(): void {
    if (this.disposed) return;
    if (this.nativeStreamHandedOff && typeof window !== 'undefined') {
      const bridge = (window as unknown as {
        KovaAndroidBackground?: { getWidgetPlaybackSnapshot?: () => string };
      }).KovaAndroidBackground;
      if (bridge?.getWidgetPlaybackSnapshot) {
        try {
          const raw = bridge.getWidgetPlaybackSnapshot();
          const snap = raw ? (JSON.parse(raw) as { headlessActive?: boolean }) : null;
          if (snap && snap.headlessActive === true) {
            return;
          }
        } catch {
          return;
        }
      }
    }
    this.nativeStreamHandedOff = false;
    const nowMs = Date.now();
    this.lastProgressAtMs = nowMs;
    if (this.ctx && this.ctx.state === 'suspended' && this.wantsPlayback && !this.userPaused) {
      void this.ctx.resume().catch(() => {});
    }

    if (this.playbackMode === 'webaudio_stream' && this.htmlAudio) {
      const el = this.htmlAudio;
      if (Number.isFinite(el.currentTime)) {
        this.currentTimeSec = el.currentTime;
        this.lastProgressSec = el.currentTime;
      }
      if (!el.paused && el.readyState >= 3) {
        this.emitBuffering(false);
        return;
      }
      if (
        el.paused &&
        !el.ended &&
        el.src &&
        el.readyState >= 2 &&
        shouldAutoRecoverBackgroundPause({
          backgroundRunning: this.backgroundRunning,
          wantsPlayback: this.wantsPlayback,
          userPaused: this.userPaused,
          isResolving: this.isResolvingTrack,
        })
      ) {
        this.isPlaying = true;
        this.emitBuffering(false);
        void el.play().catch(() => {});
      }
      return;
    }

    if (this.playbackMode === 'youtube_full' && this.ytPlayer && this.ytReady) {
      try {
        const st = this.ytPlayer.getPlayerState();
        const cur = this.ytPlayer.getCurrentTime();
        if (Number.isFinite(cur) && cur >= 0) {
          this.currentTimeSec = cur;
          this.lastProgressSec = cur;
        }
        if (st === 1) {
          this.ytHiddenPausedTicks = 0;
          this.emitBuffering(false);
        } else if (
          st === 2 &&
          shouldAutoRecoverBackgroundPause({
            backgroundRunning: this.backgroundRunning,
            wantsPlayback: this.wantsPlayback,
            userPaused: this.userPaused,
            isResolving: this.isResolvingTrack,
          })
        ) {
          this.ytPlayer.playVideo();
        }
      } catch {
        /* ignore */
      }
    }
  }

  public recoverPlaybackOnVisibility(): {
    currentTime: number;
    duration: number;
    shouldPrefetchNext: boolean;
  } {
    return this.backgroundHeartbeatTick();
  }

  constructor() {
    activeEngineRegistry.add(this);
  }

  private enforceSingleActiveEngine(): void {
    for (const other of activeEngineRegistry) {
      if (other !== this && !other.disposed) {
        other.pause();
      }
    }
  }

  public setSourceConfig(config: AudioSourcesState): void {
    this.sourceConfig = config;
    this.prefetchedAudio.clear();
  }

  public setBackgroundRunning(enabled: boolean): void {
    this.backgroundRunning = enabled;
  }

  public getActiveStreamUrl(): string | null {
    if (this.currentHtmlUrl && !this.currentHtmlUrl.startsWith('blob:')) {
      return this.currentHtmlUrl;
    }
    return this.directCandidates[this.directCandidateIdx]?.url || null;
  }

  public onSourceResolved(cb: (sourceLabel: string | null, trackId: string) => void): void {
    this.onSourceResolvedCallback = cb;
  }

  public setOnDirectStreamResolved(
    cb: (track: Track, proxiedUrl: string, rawDirectUrl?: string) => void,
  ): void {
    this.onDirectStreamResolvedCallback = cb;
  }

  public setOnPlaybackError(cb: (message: string, trackId: string) => void): void {
    this.onPlaybackErrorCallback = cb;
  }

  public setOnOfflineCacheInvalidated(cb: (trackId: string) => void): void {
    this.onOfflineCacheInvalidatedCallback = cb;
  }

  public setOnNativeHandoff(cb: ((trackId: string, positionSec: number) => void) | null): void {
    this.onNativeHandoffCallback = cb;
  }

  public setOnEnded(cb: () => void): void {
    this.onEndedCallback = cb;
  }

  public setOnPlayState(cb: (playing: boolean) => void): void {
    this.onPlayStateCallback = cb;
  }

  public setOnBuffering(cb: (buffering: boolean) => void): void {
    this.onBufferingCallback = cb;
  }

  public setOnDuration(cb: (durationSec: number) => void): void {
    this.onDurationCallback = cb;
  }

  public getActiveSourceLabel(): string | null {
    return this.activeSourceLabel;
  }

  public getCurrentTrackId(): string | null {
    return this.currentTrack?.id || null;
  }

  public getActiveYouTubeVideoId(): string | null {
    const raw =
      this.ytCandidates[this.ytCandidateIdx] ||
      this.ytCandidates[0] ||
      this.currentTrack?.youtubeVideoId ||
      this.currentTrack?.youtubeVideoIds?.[0] ||
      '';
    const clean = raw.trim();
    return /^[A-Za-z0-9_-]{11}$/.test(clean) ? clean : null;
  }

  public isNativeStreamHandedOff(): boolean {
    return this.nativeStreamHandedOff;
  }

  public getPlaybackMode(): ActivePlaybackMode {
    return this.playbackMode;
  }

  public isTrackResolving(): boolean {
    return this.isResolvingTrack;
  }

  private createYtDlpRequestId(seq: number): string {
    return `wv_${seq}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  private cancelActiveYtDlpResolve(reason?: string): void {
    const reqId = this.activeYtDlpRequestId;
    if (!reqId) return;
    this.activeYtDlpRequestId = null;
    cancelAndroidYtDlpResolve(reqId);
    if (reason) {
      logBetaEvent('AUDIO', 'cancel_android_ytdlp_resolve', { requestId: reqId, reason }, 'info');
    }
  }

  private async resolveAndroidYtDlpWithCancel(
    params: {
      videoId?: string | null;
      query: string;
      title?: string;
      artist?: string;
      durationSec?: number;
      timeoutMs?: number;
    },
    seq: number,
    isStillCurrent: () => boolean,
  ): Promise<string | null> {
    this.cancelActiveYtDlpResolve('superseded_by_new_resolve');
    const requestId = this.createYtDlpRequestId(seq);
    const timeoutMs = params.timeoutMs ?? 45_000;
    const cleanVideoId = params.videoId && /^[A-Za-z0-9_-]{11}$/.test(params.videoId.trim())
      ? params.videoId.trim()
      : undefined;
    this.activeYtDlpRequestId = requestId;
    try {
      const url = await resolveAndroidYtDlpAudioUrl({
        ...params,
        videoId: cleanVideoId,
        timeoutMs,
        requestId,
        owner: 'webview',
      });
      // resolveAndroidYtDlpAudioUrl already cancels on timeout; mid-flight cancels run via cancelActiveYtDlpResolve.
      if (!isStillCurrent()) {
        return null;
      }
      return url;
    } finally {
      if (this.activeYtDlpRequestId === requestId) {
        this.activeYtDlpRequestId = null;
      }
    }
  }

  /**
   * Call synchronously inside click/tap handlers before async fetches so AudioContext
   * and HTMLAudioElement stay unlocked under strict browser autoplay policies.
   */
  public prepareForUserGesture(): void {
    if (typeof window === 'undefined' || this.disposed) return;
    this.ensureContext();
    this.ensureHtmlAudioElement();
    if (!this.gestureUnlocked && this.htmlAudio) {
      this.gestureUnlocked = true;
      try {
        if (!this.htmlAudio.src || this.htmlAudio.paused) {
          this.htmlAudio.src = SILENT_GESTURE_UNLOCK_WAV;
          const p = this.htmlAudio.play();
          if (p && typeof p.then === 'function') {
            p.then(() => {
              if (this.htmlAudio && this.htmlAudio.src === SILENT_GESTURE_UNLOCK_WAV) {
                this.htmlAudio.pause();
              }
            }).catch(() => {});
          }
        }
      } catch {
        /* ignore */
      }
    }
  }

  public async prefetchTrack(track: Track | null | undefined): Promise<void> {
    if (!track || typeof window === 'undefined' || this.disposed || track.localObjectUrl) return;
    if (
      !shouldPrefetchUpcomingTrack({
        qualityMode: this.qualityMode,
        signals: readNetworkSignals(),
        batteryDataSaver: this.batteryDataSaver,
      })
    ) {
      return;
    }
    const effectiveQuality = resolveEffectiveApiQuality(this.qualityMode, readNetworkSignals(), {
      batteryDataSaver: this.batteryDataSaver,
    });
    const key = `${track.id}::${serializeSourcesQueryParams(this.sourceConfig)}::${effectiveQuality}`;
    const existing = this.prefetchedAudio.get(key);
    if (existing && existing.expiresAt > Date.now()) return;
    try {
      const [data, androidDirect] = await Promise.all([
        this.fetchFullAudioFromApi(track, false),
        isAndroidJioSaavnDirectAvailable()
          ? this.resolveClientDirectFallback(track, 'jiosaavn').catch(() => [] as DirectAudioCandidate[])
          : Promise.resolve([] as DirectAudioCandidate[]),
      ]);
      const apiDirect = this.normalizeDirectCandidates(data);
      const seenUrls = new Set<string>();
      const directList: DirectAudioCandidate[] = [];
      for (const cand of [...androidDirect, ...apiDirect]) {
        if (!cand?.url || seenUrls.has(cand.url)) continue;
        seenUrls.add(cand.url);
        directList.push(cand);
      }
      const videoIds = Array.isArray(data?.videoIds) ? Array.from(new Set(data.videoIds)) : [];
      if (directList.length > 0 || videoIds.length > 0) {
        this.prefetchedAudio.set(key, {
          directAudioCandidates: directList,
          sourceLabel: directList[0]?.sourceLabel || (videoIds.length > 0 ? 'YouTube Music Full' : null),
          videoIds,
          durationSec: data?.durationSec || directList[0]?.durationSec || null,
          expiresAt: Date.now() + 1000 * 60 * 15,
        });
      }
    } catch {
      /* ignore background prefetch failures */
    }
  }

  private setFullAudioApiCacheEntry(key: string, payload: FullAudioApiPayload | null): void {
    const hasHit = Boolean(
      payload &&
        (payload.directAudioUrl ||
          (Array.isArray(payload.directAudioCandidates) && payload.directAudioCandidates.length > 0) ||
          (Array.isArray(payload.videoIds) && payload.videoIds.length > 0)),
    );
    const ttlMs = hasHit ? 10 * 60_000 : 90_000;
    if (this.fullAudioApiCache.has(key)) {
      this.fullAudioApiCache.delete(key);
    }
    while (this.fullAudioApiCache.size >= 150) {
      const oldestKey = this.fullAudioApiCache.keys().next().value;
      if (oldestKey === undefined) break;
      this.fullAudioApiCache.delete(oldestKey);
    }
    this.fullAudioApiCache.set(key, { payload, expiresAt: Date.now() + ttlMs });
  }

  private async fetchFullAudioFromApi(
    track: Track,
    broad: boolean,
    preferredSource?: AudioSourceId,
    bypassCache = false,
    strictSource = false,
    probeAll = false,
  ): Promise<FullAudioApiPayload | null> {
    const baseSourceQs = serializeSourcesQueryParams(this.sourceConfig);
    const params = new URLSearchParams(baseSourceQs);
    const effectiveQuality = resolveEffectiveApiQuality(this.qualityMode, readNetworkSignals(), {
      batteryDataSaver: this.batteryDataSaver,
    });
    params.set('title', track.title);
    params.set('artist', track.artist);
    params.set('duration', String(track.durationSec || 0));
    params.set('quality', effectiveQuality);
    if (broad) params.set('broad', '1');
    if (probeAll) params.set('probeAll', '1');
    if (preferredSource) {
      params.set('preferredSource', preferredSource);
      params.set('order', buildPreferredSourceOrder(this.sourceConfig, preferredSource).join(','));
      if (strictSource) params.set('strictSource', '1');
    }
    const cacheKey = params.toString();
    if (bypassCache) params.set('bypassCache', '1');
    const qs = params.toString();

    if (!bypassCache) {
      const cached = this.fullAudioApiCache.get(cacheKey);
      if (cached) {
        if (cached.expiresAt > Date.now()) {
          return cached.payload;
        }
        this.fullAudioApiCache.delete(cacheKey);
      }
      const existing = this.inFlightApiFetches.get(cacheKey);
      if (existing) return existing;
    }

    const reqPromise = (async (): Promise<FullAudioApiPayload | null> => {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = setTimeout(() => controller?.abort(), 9500);
      try {
        const res = await fetch(resolveApiUrl(`/api/full-audio?${qs}`), {
          signal: controller?.signal,
          cache: bypassCache ? 'no-store' : 'default',
        });
        if (!res.ok) {
          logBetaEvent(
            'API',
            'full_audio_http_error',
            {
              trackId: track.id,
              title: track.title,
              status: res.status,
              broad,
              preferredSource: preferredSource || null,
            },
            'warn',
          );
          this.setFullAudioApiCacheEntry(cacheKey, null);
          return null;
        }
        const payload = (await res.json()) as FullAudioApiPayload;
        this.setFullAudioApiCacheEntry(cacheKey, payload);
        logBetaEvent(
          'API',
          'full_audio_resolved',
          {
            trackId: track.id,
            title: track.title,
            broad,
            preferredSource: preferredSource || null,
            strictSource,
            directCount: Array.isArray(payload.directAudioCandidates)
              ? payload.directAudioCandidates.length
              : payload.directAudioUrl
                ? 1
                : 0,
            ytCount: Array.isArray(payload.videoIds) ? payload.videoIds.length : 0,
            sourceLabel: payload.sourceLabel || null,
            durationSec: payload.durationSec || null,
          },
          'info',
        );
        return payload;
      } catch (err) {
        logBetaEvent(
          'API',
          'full_audio_fetch_failed',
          {
            trackId: track.id,
            title: track.title,
            broad,
            preferredSource: preferredSource || null,
            error: err,
          },
          'warn',
        );
        this.setFullAudioApiCacheEntry(cacheKey, null);
        return null;
      } finally {
        clearTimeout(timer);
      }
    })().finally(() => {
      if (!bypassCache && this.inFlightApiFetches.get(cacheKey) === reqPromise) {
        this.inFlightApiFetches.delete(cacheKey);
      }
    });

    if (!bypassCache) {
      this.inFlightApiFetches.set(cacheKey, reqPromise);
    }
    return reqPromise;
  }

  private normalizeDirectCandidates(data: FullAudioApiPayload | null): DirectAudioCandidate[] {
    if (!data) return [];
    if (Array.isArray(data.directAudioCandidates) && data.directAudioCandidates.length > 0) {
      return data.directAudioCandidates.filter((c) => Boolean(c?.url));
    }
    if (data.directAudioUrl) {
      return [
        {
          url: data.directAudioUrl,
          sourceId: 'direct',
          sourceLabel: data.sourceLabel || 'Verified Full Stream',
          durationSec: data.durationSec || null,
        },
      ];
    }
    return [];
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined' || this.disposed) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      const freqs = [60, 230, 910, 3600, 12000];
      const types: BiquadFilterType[] = ['lowshelf', 'peaking', 'peaking', 'peaking', 'highshelf'];
      this.eqNodes = freqs.map((f, idx) => {
        const n = this.ctx!.createBiquadFilter();
        n.type = types[idx];
        n.frequency.value = f;
        n.Q.value = types[idx] === 'peaking' ? 0.95 : 0.72;
        n.gain.value = 0;
        return n;
      });
      this.saverFilter = this.ctx.createBiquadFilter();
      this.saverFilter.type = 'lowpass';
      this.saverFilter.frequency.value = 22000;

      this.clarityShelf = this.ctx.createBiquadFilter();
      this.clarityShelf.type = 'highshelf';
      this.clarityShelf.frequency.value = 10500;
      this.clarityShelf.gain.value = 1.2;

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -8;
      this.compressor.knee.value = 14;
      this.compressor.ratio.value = 3.2;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.16;

      this.spatialDelay = this.ctx.createDelay(0.1);
      this.spatialDelay.delayTime.value = 0.011;
      this.spatialWetGain = this.ctx.createGain();
      this.spatialWetGain.gain.value = 0;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.72;
      this.freqBins = new Uint8Array(this.analyser.frequencyBinCount);
      this.timeDomainBins = new Uint8Array(this.analyser.fftSize);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.effectiveGain();

      for (let i = 0; i < this.eqNodes.length - 1; i++) {
        this.eqNodes[i].connect(this.eqNodes[i + 1]);
      }
      this.eqNodes[this.eqNodes.length - 1].connect(this.saverFilter);
      this.saverFilter.connect(this.clarityShelf);
      this.clarityShelf.connect(this.compressor);
      this.clarityShelf.connect(this.spatialDelay);
      this.spatialDelay.connect(this.spatialWetGain);
      this.spatialWetGain.connect(this.compressor);

      this.compressor.connect(this.analyser);
      this.analyser.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.ctx.onstatechange = () => {
        if (
          !this.disposed &&
          (this.isPlaying || (this.backgroundRunning && this.wantsPlayback && !this.userPaused)) &&
          this.ctx &&
          this.ctx.state !== 'running'
        ) {
          void this.ctx.resume().catch(() => {});
        }
      };
      this.applyEq();
      this.applyQualityMode();
      this.applySpatialAudio();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  private ensureHtmlAudioElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || this.disposed) return null;
    const preferNative = this.shouldPreferNativeHtmlOutput();
    if (!this.htmlAudio) {
      const el = document.createElement('audio');
      if (!preferNative && !this.backgroundRunning) {
        el.crossOrigin = 'anonymous';
      }
      el.preload =
        this.qualityMode === 'data_saver' || isConstrainedNetwork(readNetworkSignals())
          ? 'metadata'
          : 'auto';
      el.setAttribute('playsinline', 'true');
      el.setAttribute('webkit-playsinline', 'true');
      el.setAttribute('x-webkit-airplay', 'allow');
      el.setAttribute('aria-hidden', 'true');
      el.dataset.kovaPrimaryAudio = '1';
      el.style.cssText =
        'position:fixed;left:-9999px;bottom:0;width:1px;height:1px;opacity:0.001;pointer-events:none;';
      if (typeof document !== 'undefined' && document.body) {
        document.body.appendChild(el);
      }
      el.onended = () => {
        if (this.disposed || this.playbackMode !== 'webaudio_stream') return;
        this.dispatchEndedOnce();
      };
      el.onpause = () => {
        if (this.disposed || this.playbackMode !== 'webaudio_stream') return;
        if (
          shouldAutoRecoverBackgroundPause({
            backgroundRunning: this.backgroundRunning,
            wantsPlayback: this.wantsPlayback,
            userPaused: this.userPaused,
            ended: el.ended,
            isResolving: this.isResolvingTrack,
          })
        ) {
          this.isPlaying = true;
          if (this.bgResumeTimer) clearTimeout(this.bgResumeTimer);
          const attemptResume = (delayMs: number) => {
            this.bgResumeTimer = setTimeout(() => {
              this.bgResumeTimer = null;
              if (
                !this.disposed &&
                this.playbackMode === 'webaudio_stream' &&
                this.wantsPlayback &&
                !this.userPaused &&
                this.htmlAudio &&
                this.htmlAudio.paused &&
                !this.htmlAudio.ended
              ) {
                const playRes = this.htmlAudio.play();
                if (delayMs < 1600) {
                  void playRes?.catch(() => {});
                  attemptResume(delayMs + 400);
                } else {
                  void playRes?.catch(() => {
                    if (
                      !this.disposed &&
                      this.playbackMode === 'webaudio_stream' &&
                      this.htmlAudio?.paused &&
                      !this.nativeStreamHandedOff
                    ) {
                      this.isPlaying = false;
                      this.onPlayStateCallback?.(false);
                    }
                  });
                }
              }
            }, delayMs);
          };
          attemptResume(80);
          return;
        }
        this.isPlaying = false;
        this.emitBuffering(false);
        if (!this.nativeStreamHandedOff) {
          this.onPlayStateCallback?.(false);
        }
      };
      this.htmlAudio = el;
      this.applyAudioRateAndPitch(el);
    }
    // Like Spotify Web, play through native DOM <audio> directly through the OS media pipeline whenever
    // background playback is enabled (or on mobile/Capacitor), because browsers suspend AudioContext
    // when tabs/windows are hidden — which silences any <audio> hijacked by createMediaElementSource!
    const useDirectNativeOutput = preferNative || this.backgroundRunning;
    if (!useDirectNativeOutput && !this.mediaSource && this.ctx && this.eqNodes[0]) {
      try {
        this.mediaSource = this.ctx.createMediaElementSource(this.htmlAudio);
        this.mediaSource.connect(this.eqNodes[0]);
      } catch {
        /* already connected */
      }
    }
    if (this.mediaSource && this.ctx && this.ctx.state === 'suspended' && this.wantsPlayback) {
      void this.ctx.resume().catch(() => {});
    }
    if (!this.mediaSource && this.htmlAudio) {
      this.htmlAudio.volume = Math.max(0, Math.min(1, this.effectiveGain()));
      this.tryAttachPassiveAudioTap(this.htmlAudio);
    }
    return this.htmlAudio;
  }

  /**
   * Passively taps the HTMLAudioElement via captureStream() into a read-only AnalyserNode
   * (never connected to ctx.destination). This gives real live FFT song-sync for visualizers
   * while keeping OS <audio> output 100% independent so background playback never stops!
   */
  private tryAttachPassiveAudioTap(el: HTMLAudioElement): void {
    if (typeof window === 'undefined' || !this.ctx) return;
    if (this.tapAttachedTo === el && this.tapAnalyser) return;
    try {
      const capturable = el as HTMLAudioElement & {
        captureStream?: () => MediaStream;
        mozCaptureStream?: () => MediaStream;
      };
      const captureFn = capturable.captureStream || capturable.mozCaptureStream;
      if (typeof captureFn !== 'function') return;
      const stream = captureFn.call(el);
      if (!stream || stream.getAudioTracks().length === 0) return;

      if (!this.tapAnalyser) {
        this.tapAnalyser = this.ctx.createAnalyser();
        this.tapAnalyser.fftSize = 256;
        this.tapAnalyser.smoothingTimeConstant = 0.68;
      }
      if (this.tapStreamSource) {
        try {
          this.tapStreamSource.disconnect();
        } catch {
          /* ignore */
        }
        this.tapStreamSource = null;
      }
      this.tapStreamSource = this.ctx.createMediaStreamSource(stream);
      this.tapStreamSource.connect(this.tapAnalyser);
      this.tapAttachedTo = el;
      this.tapSilentFrames = 0;
    } catch {
      /* CORS-restricted or unsupported browser — falls back to song-clock synced wave */
    }
  }

  private clearAllWatchdogs(): void {
    if (this.ytWatchdogTimer) {
      clearTimeout(this.ytWatchdogTimer);
      this.ytWatchdogTimer = null;
    }
    if (this.htmlWatchdogTimer) {
      clearTimeout(this.htmlWatchdogTimer);
      this.htmlWatchdogTimer = null;
    }
    if (this.stallRecoveryTimer) {
      clearTimeout(this.stallRecoveryTimer);
      this.stallRecoveryTimer = null;
    }
    if (this.pauseFadeTimer) {
      clearTimeout(this.pauseFadeTimer);
      this.pauseFadeTimer = null;
    }
    if (this.bgResumeTimer) {
      clearTimeout(this.bgResumeTimer);
      this.bgResumeTimer = null;
    }
  }

  /**
   * Atomically halts EVERY audio output (HTMLAudioElement + YouTube IFrame) and clears all timers
   * so strictly ZERO overlapping instances can ever play simultaneously.
   */
  private stopAllOutputs(clearHtmlSrc = true): void {
    this.clearAllWatchdogs();
    this.stopProgressTick();
    this.cancelActiveYtDlpResolve('stop_outputs');
    this.ytAutoPlayPending = false;

    if (this.htmlAudio) {
      this.htmlAudio.onloadedmetadata = null;
      this.htmlAudio.ondurationchange = null;
      this.htmlAudio.onplaying = null;
      this.htmlAudio.onwaiting = null;
      this.htmlAudio.onstalled = null;
      this.htmlAudio.oncanplay = null;
      this.htmlAudio.oncanplaythrough = null;
      this.htmlAudio.onerror = null;
      try {
        if (!this.htmlAudio.paused) this.htmlAudio.pause();
        if (clearHtmlSrc && this.htmlAudio.hasAttribute('src')) {
          this.htmlAudio.removeAttribute('src');
          this.htmlAudio.load();
        }
      } catch {
        /* ignore */
      }
    }

    if (this.ytPlayer && this.ytReady) {
      try {
        this.ytPlayer.stopVideo();
        this.ytPlayer.pauseVideo();
      } catch {
        /* ignore */
      }
    }
  }

  private armHtmlWatchdog(seq: number, attemptId: number, autoPlay: boolean): void {
    this.clearAllWatchdogs();
    this.htmlWatchdogTimer = setTimeout(() => {
      if (
        this.disposed ||
        seq !== this.loadSeq ||
        attemptId !== this.activeAttemptId ||
        this.playbackMode !== 'webaudio_stream'
      ) {
        return;
      }
      const el = this.htmlAudio;
      if (!el) return;
      // If audio is advancing or loaded cleanly, keep playing
      if (el.readyState >= 2 && (el.currentTime > 0.1 || !autoPlay)) return;
      // Stream stalled -> atomically advance to next verified full source
      this.activeAttemptId += 1;
      void this.failoverNextDirectOrYouTube(this.isPlaying || autoPlay, seq);
    }, 9000);
  }

  private armYtWatchdog(seq: number, attemptId: number): void {
    this.clearAllWatchdogs();
    this.ytWatchdogTimer = setTimeout(() => {
      if (
        this.disposed ||
        seq !== this.loadSeq ||
        attemptId !== this.activeAttemptId ||
        this.playbackMode !== 'youtube_full' ||
        !this.isPlaying
      ) {
        return;
      }
      try {
        const st = this.ytPlayer?.getPlayerState();
        const t = this.ytPlayer?.getCurrentTime() || 0;
        if (st === 1 && t > 0.1) return;
        this.activeAttemptId += 1;
        this.advanceYouTubeCandidateOrError(seq);
      } catch {
        this.activeAttemptId += 1;
        this.advanceYouTubeCandidateOrError(seq);
      }
    }, 6500);
  }

  private advanceYouTubeCandidateOrError(seq: number): void {
    if (this.disposed || seq !== this.loadSeq) return;
    this.clearAllWatchdogs();
    this.ytCandidateIdx += 1;
    if (this.ytCandidateIdx < this.ytCandidates.length && this.ytPlayer && this.ytReady) {
      const nextId = this.ytCandidates[this.ytCandidateIdx];
      const attemptId = ++this.activeAttemptId;
      this.ytIgnoreEndUntilMs = Date.now() + 1400;
      this.ytLoadingForTrackId = this.currentTrack?.id || null;
      try {
        if (this.ytAutoPlayPending || this.isPlaying) {
          this.ytPlayer.loadVideoById({
            videoId: nextId,
            startSeconds: Math.max(0, Math.floor(this.pendingSeekSec || 0)),
            suggestedQuality: 'small',
          });
          this.armYtWatchdog(seq, attemptId);
        } else {
          this.ytPlayer.cueVideoById({ videoId: nextId, startSeconds: 0, suggestedQuality: 'small' });
        }
        return;
      } catch {
        /* continue to error handler below */
      }
    }
    if (this.activeYtDlpRequestId) {
      // An on-device yt-dlp resolve is already running for this track (e.g. from backgroundHeartbeatTick).
      // Do NOT call handleFullSongUnavailable, which would cancel the active resolve!
      return;
    }
    if (isAndroidYtDlpAvailable() && this.ytdlpTriedForSeq !== seq && this.currentTrack) {
      void this.tryAndroidYtDlpAfterYouTubeFailure(seq);
      return;
    }
    this.handleFullSongUnavailable(seq);
  }

  private async tryAndroidYtDlpAfterYouTubeFailure(seq: number): Promise<void> {
    if (this.disposed || seq !== this.loadSeq || !this.currentTrack) return;
    const track = this.currentTrack;
    this.ytdlpTriedForSeq = seq;
    const shouldPlay = this.ytAutoPlayPending || this.isPlaying;
    const androidDirectUrl = await this.resolveAndroidYtDlpWithCancel(
      {
        videoId: this.ytCandidates[0] || track.youtubeVideoId,
        query: `${track.artist} ${track.title}`.trim(),
        title: track.title,
        artist: track.artist,
        durationSec: track.durationSec,
        timeoutMs: 45_000,
      },
      seq,
      () => seq === this.loadSeq && !this.disposed && this.currentTrack?.id === track.id,
    );
    if (seq !== this.loadSeq || this.disposed || this.currentTrack?.id !== track.id) return;
    if (this.pendingSwitchInFlight) return;
    if (androidDirectUrl) {
      this.directCandidates = [
        {
          url: androidDirectUrl,
          sourceId: 'android_ytdlp',
          sourceLabel: 'Android yt-dlp',
          durationSec: this.ytDurationSec || track.durationSec || null,
        },
      ];
      this.directCandidateIdx = 0;
      this.activeSourceLabel = 'Android yt-dlp';
      this.onSourceResolvedCallback?.(this.activeSourceLabel, track.id);
      await this.loadHtmlAudioUrl(androidDirectUrl, shouldPlay, seq, true);
      return;
    }
    this.handleFullSongUnavailable(seq);
  }

  private handleFullSongUnavailable(seq: number): void {
    if (this.disposed || seq !== this.loadSeq || this.pendingSwitchInFlight) return;
    logBetaEvent(
      'AUDIO',
      'full_song_unavailable',
      {
        trackId: this.currentTrack?.id || null,
        title: this.currentTrack?.title || null,
        artist: this.currentTrack?.artist || null,
        directTried: this.directCandidateIdx + 1,
        directTotal: this.directCandidates.length,
        ytTotal: this.ytCandidates.length,
      },
      'error',
    );
    this.stopAllOutputs(true);
    this.playbackMode = 'idle';
    this.isPlaying = false;
    this.emitBuffering(false);
    this.activeSourceLabel = null;
    this.onPlayStateCallback?.(false);
    if (this.currentTrack) {
      this.onSourceResolvedCallback?.(null, this.currentTrack.id);
      this.onPlaybackErrorCallback?.(
        `No verified full-length audio stream available for "${this.currentTrack.title}".`,
        this.currentTrack.id,
      );
    }
  }

  private async ensureYouTubePlayer(): Promise<YTPlayerInstance | null> {
    if (typeof window === 'undefined' || this.disposed) return null;
    if (this.ytPlayer && this.ytReady) return this.ytPlayer;
    if (this.ytInitPromise) return this.ytInitPromise;

    this.ytInitPromise = (async () => {
      const YT = await loadYouTubeIframeApi();
      if (!YT || !YT.Player || this.disposed) {
        this.ytInitPromise = null;
        return null;
      }

      // Clean up any orphaned host nodes from previous StrictMode / HMR mounts
      if (!this.ytHostEl) {
        document.querySelectorAll('#kova-yt-full-audio-host').forEach((node) => node.remove());
        const host = document.createElement('div');
        host.id = 'kova-yt-full-audio-host';
        host.setAttribute('aria-hidden', 'true');
        host.style.cssText =
          'position:fixed;bottom:0;right:0;width:200px;height:200px;opacity:0.005;pointer-events:none;z-index:-20;overflow:hidden;';
        const inner = document.createElement('div');
        inner.id = 'kova-yt-full-audio-player';
        host.appendChild(inner);
        document.body.appendChild(host);
        this.ytHostEl = host;
      }

      return await new Promise<YTPlayerInstance | null>((resolve) => {
        const target = this.ytHostEl?.firstElementChild as HTMLElement | null;
        if (!target) {
          this.ytInitPromise = null;
          resolve(null);
          return;
        }
        const safety = setTimeout(() => {
          if (!this.ytReady) {
            this.ytInitPromise = null;
            resolve(null);
          } else {
            resolve(this.ytPlayer);
          }
        }, 6000);
        try {
          const player = new YT.Player(target, {
            height: '200',
            width: '200',
            playerVars: {
              autoplay: 0,
              controls: 0,
              disablekb: 1,
              fs: 0,
              iv_load_policy: 3,
              modestbranding: 1,
              playsinline: 1,
              rel: 0,
              origin: window.location.origin,
            },
            events: {
              onReady: (ev) => {
                clearTimeout(safety);
                if (this.disposed) {
                  try {
                    ev.target.destroy();
                  } catch {
                    /* ignore */
                  }
                  resolve(null);
                  return;
                }
                this.ytPlayer = ev.target;
                this.ytReady = true;
                try {
                  ev.target.setVolume(Math.round(this.effectiveGain() * 100));
                } catch {
                  /* ignore */
                }
                resolve(ev.target);
              },
              onStateChange: (ev) => {
                if (this.disposed || this.playbackMode !== 'youtube_full') return;
                if (ev.data === 1) {
                  // PLAYING: enforce strict full-song length check!
                  try {
                    const dur = ev.target.getDuration();
                    if (
                      Number.isFinite(dur) &&
                      dur > 0 &&
                      !isFullLengthDuration(dur, this.currentTrack?.durationSec)
                    ) {
                      logBetaEvent(
                        'AUDIO',
                        'yt_candidate_rejected_short',
                        {
                          trackId: this.currentTrack?.id || null,
                          durSec: Math.round(dur),
                          expectedSec: this.currentTrack?.durationSec || null,
                        },
                        'warn',
                      );
                      ev.target.stopVideo();
                      this.activeAttemptId += 1;
                      this.advanceYouTubeCandidateOrError(this.loadSeq);
                      return;
                    }
                    if (Number.isFinite(dur) && dur >= 65) {
                      this.ytDurationSec = Math.round(dur);
                      this.onDurationCallback?.(this.ytDurationSec);
                    }
                  } catch {
                    /* ignore */
                  }
                  this.clearAllWatchdogs();
                  this.ytAutoPlayPending = false;
                  this.ytIgnoreEndUntilMs = 0;
                  this.ytNudgeAttempted = false;
                  this.lastProgressAtMs = Date.now();
                  this.isPlaying = true;
                  this.emitBuffering(false);
                  this.onPlayStateCallback?.(true);
                  if (this.pendingSeekSec !== null && this.pendingSeekSec > 0) {
                    const targetSec = this.pendingSeekSec;
                    this.pendingSeekSec = null;
                    try {
                      ev.target.seekTo(targetSec, true);
                    } catch {
                      /* ignore */
                    }
                  }
                } else if (ev.data === 3) {
                  // BUFFERING
                  if (this.isPlaying) {
                    this.emitBuffering(true);
                  }
                } else if (ev.data === 5) {
                  // CUED
                  this.emitBuffering(false);
                } else if (ev.data === 2) {
                  if (this.ytAutoPlayPending || Date.now() < this.ytIgnoreEndUntilMs) return;
                  // Counter involuntary YouTube IFrame auto-pause when the window is hidden/closed to background
                  if (
                    shouldAutoRecoverBackgroundPause({
                      backgroundRunning: this.backgroundRunning,
                      wantsPlayback: this.wantsPlayback,
                      userPaused: this.userPaused,
                      isResolving: this.isResolvingTrack,
                    })
                  ) {
                    try {
                      ev.target.playVideo();
                    } catch {
                      /* ignore */
                    }
                    if (this.bgResumeTimer) clearTimeout(this.bgResumeTimer);
                    this.bgResumeTimer = setTimeout(() => {
                      this.bgResumeTimer = null;
                      if (
                        !this.disposed &&
                        this.playbackMode === 'youtube_full' &&
                        this.wantsPlayback &&
                        !this.userPaused &&
                        this.ytPlayer &&
                        this.ytReady
                      ) {
                        try {
                          if (this.ytPlayer.getPlayerState() === 2) {
                            this.ytPlayer.playVideo();
                          }
                        } catch {
                          /* ignore */
                        }
                      }
                    }, 180);
                    return;
                  }
                  this.isPlaying = false;
                  this.emitBuffering(false);
                  if (!this.nativeStreamHandedOff) {
                    this.onPlayStateCallback?.(false);
                  }
                } else if (ev.data === 0) {
                  if (
                    this.ytAutoPlayPending ||
                    Date.now() < this.ytIgnoreEndUntilMs ||
                    (this.ytLoadingForTrackId && this.ytLoadingForTrackId !== this.currentTrack?.id)
                  ) {
                    return;
                  }
                  this.clearAllWatchdogs();
                  this.dispatchEndedOnce();
                }
              },
              onError: (ev) => {
                if (this.disposed || this.playbackMode !== 'youtube_full') return;
                logBetaEvent(
                  'AUDIO',
                  'yt_player_error',
                  {
                    trackId: this.currentTrack?.id || null,
                    ytCode: ev?.data ?? null,
                    candidateIdx: this.ytCandidateIdx,
                  },
                  'warn',
                );
                this.activeAttemptId += 1;
                this.advanceYouTubeCandidateOrError(this.loadSeq);
              },
            },
          });
          this.ytPlayer = player;
        } catch {
          clearTimeout(safety);
          this.ytInitPromise = null;
          resolve(null);
        }
      });
    })();

    return this.ytInitPromise;
  }

  public getDuration(): number {
    if (this.playbackMode === 'youtube_full') {
      try {
        const d = this.ytPlayer?.getDuration();
        if (d && Number.isFinite(d) && d >= 65) return Math.round(d);
      } catch {
        /* ignore */
      }
      if (this.ytDurationSec >= 65) return this.ytDurationSec;
    }
    if (
      this.playbackMode === 'webaudio_stream' &&
      this.htmlAudio &&
      Number.isFinite(this.htmlAudio.duration) &&
      this.htmlAudio.duration > 1
    ) {
      return Math.round(this.htmlAudio.duration);
    }
    return this.currentTrack?.durationSec || 0;
  }

  public async loadTrack(track: Track, autoPlay: boolean, startTimeSec = 0): Promise<void> {
    if (this.disposed) return;
    this.enforceSingleActiveEngine();
    if (autoPlay) {
      this.prepareForUserGesture();
    }

    const seq = ++this.loadSeq;
    this.activeAttemptId += 1;
    // Set resolving flag BEFORE pausing prior output so async onpause never resurrects the old song!
    this.nativeStreamHandedOff = false;
    this.isResolvingTrack = true;
    this.ytdlpTriedForSeq = -1;
    this.stopAllOutputs(!this.backgroundRunning);
    this.emitBuffering(autoPlay);
    this.playbackMode = 'idle';
    this.currentTrack = track;
    this.currentTimeSec = Math.max(0, startTimeSec || 0);
    this.lastProgressSec = this.currentTimeSec;
    this.lastProgressAtMs = Date.now();
    this.inPlaceRetryCount = 0;
    this.freshRefetchAttempted = false;
    this.ytNudgeAttempted = false;
    this.currentHtmlUrl = null;
    this.pendingSeekSec = startTimeSec > 0 ? startTimeSec : null;
    this.ytDurationSec = track.durationSec;
    this.ytCandidates = [];
    this.ytCandidateIdx = 0;
    this.directCandidates = [];
    this.directCandidateIdx = 0;
    this.triedDirectProxyFallback.clear();
    this.activeSourceLabel = null;
    this.ytIgnoreEndUntilMs = Date.now() + 1400;
    this.ytLoadingForTrackId = track.id;
    this.ytAutoPlayPending = autoPlay;
    this.isPlaying = autoPlay;
    this.wantsPlayback = autoPlay;
    this.userPaused = !autoPlay;
    this.ytHiddenPausedTicks = 0;

    if (this.activeObjectUrl && !track.localObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }

    try {
      // 1. Uploaded Local Lossless File -> Direct Web Audio (100% full length + 5-band DSP EQ)
      if (track.localObjectUrl && typeof window !== 'undefined') {
        this.isResolvingTrack = false;
        this.activeSourceLabel = 'Local Master File';
        this.onSourceResolvedCallback?.(this.activeSourceLabel, track.id);
        await this.loadHtmlAudioUrl(track.localObjectUrl, autoPlay, seq, false);
        return;
      }

      // 2. Offline Vault First -> Always play verified local IndexedDB blob instantly (zero buffering offline & in background!)
      //    If the cached blob fails to decode/play, loadHtmlAudioUrl will automatically fall back to live streaming.
      if (typeof window !== 'undefined') {
        const cachedBlob = await getOfflineAudioBlob(track.id).catch(() => null);
        if (seq !== this.loadSeq || this.disposed) return;
        if (cachedBlob) {
          const minBytes = minValidOfflineAudioBytes(track.durationSec);
          if (cachedBlob.size >= minBytes) {
            this.isResolvingTrack = false;
            this.activeObjectUrl = URL.createObjectURL(cachedBlob);
            this.activeSourceLabel = 'Offline Cache';
            logBetaEvent(
              'AUDIO',
              'load_offline_cache_hit',
              {
                trackId: track.id,
                title: track.title,
                bytes: cachedBlob.size,
                mime: cachedBlob.type || 'unknown',
              },
              'info',
            );
            this.onSourceResolvedCallback?.(this.activeSourceLabel, track.id);
            if (typeof window !== 'undefined' && (window as unknown as { KovaAndroidYtDlp?: unknown }).KovaAndroidYtDlp && !hasAndroidNativeCachedAudio(track.id)) {
              void stageOfflineBlobToAndroidNative(track.id, cachedBlob);
            }
            await this.loadHtmlAudioUrl(this.activeObjectUrl, autoPlay, seq, false);
            return;
          }
          logBetaEvent(
            'AUDIO',
            'evict_truncated_offline_blob',
            {
              trackId: track.id,
              title: track.title,
              bytes: cachedBlob.size,
              minBytes,
            },
            'warn',
          );
          void removeOfflineAudioBlob(track.id);
          this.onOfflineCacheInvalidatedCallback?.(track.id);
        }
      }

      // 3. Online Tracks -> Verified full-song multi-source resolution (NEVER 30s previews!)
      if (typeof window !== 'undefined') {
        const sourceQs = serializeSourcesQueryParams(this.sourceConfig);
        const effectiveQuality = resolveEffectiveApiQuality(this.qualityMode, readNetworkSignals(), {
          batteryDataSaver: this.batteryDataSaver,
        });
        const prefetchKey = `${track.id}::${sourceQs}::${effectiveQuality}`;
        const prefetched = this.prefetchedAudio.get(prefetchKey);
        let candidates: string[] = [];
        let directList: DirectAudioCandidate[] = [];
        let resolvedDur: number | null = null;

        if (prefetched && prefetched.expiresAt > Date.now()) {
          directList = [...prefetched.directAudioCandidates];
          candidates = [...prefetched.videoIds];
          resolvedDur = prefetched.durationSec;
        } else {
          if (isAndroidJioSaavnDirectAvailable()) {
            // Fire strict edge API lookup and fast phone-IP JioSaavn direct in parallel.
            // If Android direct hits (~200ms), start playback immediately without waiting on
            // slow/geo-filtered US Worker round-trips; let the edge lookup warm caches and
            // attach fallback videoIds in the background.
            const apiPromise = this.fetchFullAudioFromApi(track, false).catch(() => null);
            const androidDirect = await this.resolveClientDirectFallback(track, 'jiosaavn').catch(
              () => [] as DirectAudioCandidate[],
            );
            if (seq !== this.loadSeq || this.disposed) return;

            if (androidDirect.length > 0) {
              directList = androidDirect;
              resolvedDur = androidDirect[0]?.durationSec || null;
              void apiPromise.then((bgApiRes) => {
                if (!bgApiRes || this.disposed) return;
                const bgDirect = this.normalizeDirectCandidates(bgApiRes);
                const bgYt = Array.isArray(bgApiRes.videoIds) ? Array.from(new Set(bgApiRes.videoIds)) : [];
                const seen = new Set(androidDirect.map((c) => c.url));
                const mergedDirect = [...androidDirect];
                for (const c of bgDirect) {
                  if (c?.url && !seen.has(c.url)) {
                    seen.add(c.url);
                    mergedDirect.push(c);
                  }
                }
                if (mergedDirect.length > 0 || bgYt.length > 0) {
                  this.prefetchedAudio.set(prefetchKey, {
                    directAudioCandidates: mergedDirect,
                    sourceLabel: mergedDirect[0]?.sourceLabel || (bgYt.length > 0 ? 'YouTube Music Full' : null),
                    videoIds: bgYt,
                    durationSec: bgApiRes.durationSec || resolvedDur,
                    expiresAt: Date.now() + 1000 * 60 * 15,
                  });
                }
                if (seq === this.loadSeq && this.currentTrack?.id === track.id) {
                  if (this.ytCandidates.length === 0 && bgYt.length > 0) {
                    this.ytCandidates = bgYt;
                  }
                  const activeSeen = new Set(this.directCandidates.map((c) => c.url));
                  for (const c of bgDirect) {
                    if (c?.url && !activeSeen.has(c.url)) {
                      activeSeen.add(c.url);
                      this.directCandidates.push(c);
                    }
                  }
                }
              });
            } else {
              let audioRes = await apiPromise;
              if (seq !== this.loadSeq || this.disposed) return;
              directList = this.normalizeDirectCandidates(audioRes);
              candidates = Array.isArray(audioRes?.videoIds) ? Array.from(new Set(audioRes.videoIds)) : [];
              resolvedDur = audioRes?.durationSec || null;

              if (directList.length === 0 && candidates.length === 0) {
                audioRes = await this.fetchFullAudioFromApi(track, true);
                if (seq !== this.loadSeq || this.disposed) return;
                directList = this.normalizeDirectCandidates(audioRes);
                candidates = Array.isArray(audioRes?.videoIds) ? Array.from(new Set(audioRes.videoIds)) : [];
                resolvedDur = audioRes?.durationSec || null;
              }
            }
          } else {
            let audioRes = await this.fetchFullAudioFromApi(track, false);
            if (seq !== this.loadSeq || this.disposed) return;

            directList = this.normalizeDirectCandidates(audioRes);
            candidates = Array.isArray(audioRes?.videoIds) ? Array.from(new Set(audioRes.videoIds)) : [];
            resolvedDur = audioRes?.durationSec || null;

            // Automatic 2nd-pass broad search if strict pass yielded zero full sources
            if (directList.length === 0 && candidates.length === 0) {
              audioRes = await this.fetchFullAudioFromApi(track, true);
              if (seq !== this.loadSeq || this.disposed) return;
              directList = this.normalizeDirectCandidates(audioRes);
              candidates = Array.isArray(audioRes?.videoIds) ? Array.from(new Set(audioRes.videoIds)) : [];
              resolvedDur = audioRes?.durationSec || null;
            }

            // Client direct fallback if edge API returned zero direct candidates
            if (directList.length === 0) {
              const clientDirect = await this.resolveClientDirectFallback(track);
              if (seq !== this.loadSeq || this.disposed) return;
              if (clientDirect.length > 0) {
                directList = clientDirect;
                if (!resolvedDur && clientDirect[0]?.durationSec) {
                  resolvedDur = clientDirect[0].durationSec;
                }
              }
            }
          }

          if (directList.length > 0 || candidates.length > 0) {
            this.prefetchedAudio.set(prefetchKey, {
              directAudioCandidates: directList,
              sourceLabel: directList[0]?.sourceLabel || (candidates.length > 0 ? 'YouTube Music Full' : null),
              videoIds: candidates,
              durationSec: resolvedDur,
              expiresAt: Date.now() + 1000 * 60 * 15,
            });
          }
        }

        if (seq !== this.loadSeq || this.disposed) return;
        this.isResolvingTrack = false;

        if (resolvedDur && resolvedDur >= 65) {
          this.ytDurationSec = resolvedDur;
          this.onDurationCallback?.(resolvedDur);
        }

        this.directCandidates = directList;
        this.directCandidateIdx = 0;
        this.ytCandidates = candidates;
        this.ytCandidateIdx = 0;

        const shouldPlayNow = this.ytAutoPlayPending || autoPlay;

        // Priority A: Verified full-length direct streams (direct CDN on native HTML5 -> proxy fallback)
        if (this.directCandidates.length > 0) {
          const firstDirect = this.directCandidates[0];
          const streamUrl = this.getPreferredStreamUrl(firstDirect.url);
          const proxiedUrl = resolveApiUrl(`/api/audio-proxy?url=${encodeURIComponent(firstDirect.url)}`);
          this.activeSourceLabel = firstDirect.sourceLabel;
          logBetaEvent(
            'AUDIO',
            'load_direct_stream',
            {
              trackId: track.id,
              sourceId: firstDirect.sourceId,
              sourceLabel: firstDirect.sourceLabel,
              viaProxy: streamUrl.includes('/api/audio-proxy'),
            },
            'info',
          );
          this.onSourceResolvedCallback?.(this.activeSourceLabel, track.id);
          this.onDirectStreamResolvedCallback?.(track, proxiedUrl, firstDirect.url);
          await this.loadHtmlAudioUrl(streamUrl, shouldPlayNow, seq, true);
          return;
        }

        // Priority B: On-device Android yt-dlp (+ aria2c) or server yt-dlp native <audio> stream.
        // On Android WebView when verified YouTube IFrame candidates already exist, start IFrame immediately
        // instead of stalling startup for 7.5s–35s on Python yt-dlp (which stays free for headless background
        // service playback and serves as a fallback if all YouTube IFrame candidates fail).
        const skipBlockingAndroidYtDlp = isAndroidYtDlpAvailable() && this.ytCandidates.length > 0;
        if (this.ytdlpTriedForSeq !== seq && !skipBlockingAndroidYtDlp) {
          if (isAndroidYtDlpAvailable()) {
            this.ytdlpTriedForSeq = seq;
            const androidDirectUrl = await this.resolveAndroidYtDlpWithCancel(
              {
                videoId: this.ytCandidates[0] || track.youtubeVideoId,
                query: `${track.artist} ${track.title}`.trim(),
                title: track.title,
                artist: track.artist,
                durationSec: track.durationSec,
                timeoutMs: 45_000,
              },
              seq,
              () => seq === this.loadSeq && !this.disposed && this.currentTrack?.id === track.id,
            );
            if (seq !== this.loadSeq || this.disposed) return;
            if (androidDirectUrl) {
              this.directCandidates = [
                {
                  url: androidDirectUrl,
                  sourceId: 'android_ytdlp',
                  sourceLabel: 'Android yt-dlp',
                  durationSec: resolvedDur,
                },
              ];
              this.directCandidateIdx = 0;
              this.activeSourceLabel = 'Android yt-dlp';
              this.onSourceResolvedCallback?.(this.activeSourceLabel, track.id);
              await this.loadHtmlAudioUrl(androidDirectUrl, shouldPlayNow, seq, true);
              return;
            }
          }

          const ytdlpInfo = await this.checkYtDlpAvailable();
          if (seq !== this.loadSeq || this.disposed) return;
          if (ytdlpInfo.available) {
            this.ytdlpTriedForSeq = seq;
            const ytdlpUrl = this.buildYtDlpStreamUrl(track, this.ytCandidates[0]);
            const label = ytdlpInfo.downloader === 'yt-dlp+aria2c' ? 'yt-dlp + aria2c' : 'yt-dlp Stream';
            this.directCandidates = [{ url: ytdlpUrl, sourceId: 'ytdlp', sourceLabel: label, durationSec: resolvedDur }];
            this.directCandidateIdx = 0;
            this.activeSourceLabel = label;
            this.onSourceResolvedCallback?.(this.activeSourceLabel, track.id);
            await this.loadHtmlAudioUrl(ytdlpUrl, shouldPlayNow, seq, true);
            return;
          }
        }

        // Priority C: Verified full-length YouTube Music audio candidates (strictly >=65s)
        if (this.ytCandidates.length > 0) {
          this.activeSourceLabel = 'YouTube Music Full';
          logBetaEvent(
            'AUDIO',
            'load_youtube_iframe',
            {
              trackId: track.id,
              candidates: this.ytCandidates.length,
            },
            'info',
          );
          this.onSourceResolvedCallback?.(this.activeSourceLabel, track.id);
          await this.startYouTubeCandidatesPlayback(track, this.ytCandidates, shouldPlayNow, seq);
          return;
        }
      }

      // 4. Fallback: If online resolution failed (spotty/lost internet), seamlessly play from IndexedDB Offline Cache!
      const cachedFallback = await getOfflineAudioBlob(track.id).catch(() => null);
      if (
        seq === this.loadSeq &&
        !this.disposed &&
        cachedFallback &&
        cachedFallback.size >= minValidOfflineAudioBytes(track.durationSec)
      ) {
        this.isResolvingTrack = false;
        this.activeObjectUrl = URL.createObjectURL(cachedFallback);
        this.activeSourceLabel = 'Offline Cache';
        this.onSourceResolvedCallback?.(this.activeSourceLabel, track.id);
        await this.loadHtmlAudioUrl(this.activeObjectUrl, autoPlay, seq, false);
        return;
      }

      // If no verified full-length source exists anywhere -> NEVER play a 30s preview!
      if (seq === this.loadSeq && !this.disposed) {
        this.isResolvingTrack = false;
        this.handleFullSongUnavailable(seq);
      }
    } catch {
      if (seq === this.loadSeq && !this.disposed) {
        this.isResolvingTrack = false;
        this.handleFullSongUnavailable(seq);
      }
    } finally {
      if (seq === this.loadSeq) {
        this.isResolvingTrack = false;
      }
    }
  }

  private async failoverNextDirectOrYouTube(autoPlay: boolean, seq: number): Promise<void> {
    if (seq !== this.loadSeq || this.disposed || !this.currentTrack) return;

    // 0. If the current direct HTTPS CDN URL failed on native HTML5 output, retry THAT exact track via proxy first!
    // Conversely, if the /api/audio-proxy URL failed (e.g. web proxy server down), fall back directly to the raw HTTPS stream!
    const activeCand = this.directCandidates[this.directCandidateIdx];
    const isYtDlpStream = Boolean(
      activeCand?.sourceId === 'android_ytdlp' || activeCand?.url.includes('/api/ytdlp-audio'),
    );
    const activeProxyUrl = activeCand
      ? resolveApiUrl(`/api/audio-proxy?url=${encodeURIComponent(activeCand.url)}`)
      : '';
    if (
      activeCand &&
      !isYtDlpStream &&
      this.currentHtmlUrl &&
      this.currentHtmlUrl === activeCand.url &&
      !this.triedDirectProxyFallback.has(activeCand.url)
    ) {
      this.triedDirectProxyFallback.add(activeCand.url);
      this.inPlaceRetryCount = 0;
      await this.loadHtmlAudioUrl(activeProxyUrl, autoPlay, seq, true);
      return;
    }
    if (
      activeCand &&
      !isYtDlpStream &&
      !this.mediaSource &&
      this.currentHtmlUrl &&
      this.currentHtmlUrl.includes('/api/audio-proxy') &&
      !this.triedDirectProxyFallback.has(`raw:${activeCand.url}`)
    ) {
      this.triedDirectProxyFallback.add(`raw:${activeCand.url}`);
      this.inPlaceRetryCount = 0;
      await this.loadHtmlAudioUrl(activeCand.url, autoPlay, seq, true);
      return;
    }

    // 1. Try next verified direct full-length source in user priority order
    if (this.directCandidateIdx + 1 < this.directCandidates.length) {
      this.directCandidateIdx += 1;
      this.inPlaceRetryCount = 0;
      const nextCand = this.directCandidates[this.directCandidateIdx];
      const streamUrl = this.getPreferredStreamUrl(nextCand.url);
      const proxiedUrl = resolveApiUrl(`/api/audio-proxy?url=${encodeURIComponent(nextCand.url)}`);
      this.activeSourceLabel = nextCand.sourceLabel;
      logBetaEvent(
        'AUDIO',
        'failover_next_direct',
        {
          trackId: this.currentTrack.id,
          nextIdx: this.directCandidateIdx,
          sourceId: nextCand.sourceId,
          sourceLabel: nextCand.sourceLabel,
        },
        'info',
      );
      this.onSourceResolvedCallback?.(this.activeSourceLabel, this.currentTrack.id);
      this.onDirectStreamResolvedCallback?.(this.currentTrack, proxiedUrl, nextCand.url);
      await this.loadHtmlAudioUrl(streamUrl, autoPlay, seq, true);
      return;
    }

    // 2. If a cached/signed direct URL expired mid-song, attempt one fresh bypassCache resolution
    //    before dropping to YouTube or erroring!
    if (!this.freshRefetchAttempted && typeof window !== 'undefined') {
      this.freshRefetchAttempted = true;
      const fresh = await this.fetchFullAudioFromApi(this.currentTrack, true, undefined, true);
      if (seq !== this.loadSeq || this.disposed || !this.currentTrack) return;
      const freshDirect = this.normalizeDirectCandidates(fresh);
      const freshYt = Array.isArray(fresh?.videoIds) ? Array.from(new Set(fresh.videoIds)) : [];
      if (freshYt.length > 0 && this.ytCandidates.length === 0) {
        this.ytCandidates = freshYt;
      }
      if (freshDirect.length > 0) {
        this.directCandidates = freshDirect;
        this.directCandidateIdx = 0;
        this.inPlaceRetryCount = 0;
        const first = freshDirect[0];
        const streamUrl = this.getPreferredStreamUrl(first.url);
        const proxiedUrl = resolveApiUrl(`/api/audio-proxy?url=${encodeURIComponent(first.url)}`);
        this.activeSourceLabel = first.sourceLabel;
        this.onSourceResolvedCallback?.(this.activeSourceLabel, this.currentTrack.id);
        this.onDirectStreamResolvedCallback?.(this.currentTrack, proxiedUrl, first.url);
        await this.loadHtmlAudioUrl(streamUrl, autoPlay, seq, true);
        return;
      }
    }

      // 3. Try yt-dlp fallback before dropping to YouTube IFrame if not yet attempted for this track load
      //    (On Android WebView with YouTube IFrame candidates, prefer immediate IFrame and keep yt-dlp as fallback on IFrame failure.)
      const skipBlockingAndroidYtDlpFailover = isAndroidYtDlpAvailable() && this.ytCandidates.length > 0;
      if (this.ytdlpTriedForSeq !== seq && !skipBlockingAndroidYtDlpFailover) {
        if (isAndroidYtDlpAvailable()) {
          this.ytdlpTriedForSeq = seq;
          const androidDirectUrl = await this.resolveAndroidYtDlpWithCancel(
            {
              videoId: this.ytCandidates[0] || this.currentTrack.youtubeVideoId,
              query: `${this.currentTrack.artist} ${this.currentTrack.title}`.trim(),
              title: this.currentTrack.title,
              artist: this.currentTrack.artist,
              durationSec: this.currentTrack.durationSec,
            },
            seq,
            () => seq === this.loadSeq && !this.disposed && Boolean(this.currentTrack),
          );
          if (seq !== this.loadSeq || this.disposed || !this.currentTrack) return;
          if (androidDirectUrl) {
            this.directCandidates = [
              {
                url: androidDirectUrl,
                sourceId: 'android_ytdlp',
                sourceLabel: 'Android yt-dlp',
                durationSec: this.currentTrack.durationSec || null,
              },
            ];
            this.directCandidateIdx = 0;
            this.activeSourceLabel = 'Android yt-dlp';
            this.onSourceResolvedCallback?.(this.activeSourceLabel, this.currentTrack.id);
            await this.loadHtmlAudioUrl(androidDirectUrl, autoPlay, seq, true);
            return;
          }
        }

        const ytdlpInfo = await this.checkYtDlpAvailable();
        if (seq !== this.loadSeq || this.disposed || !this.currentTrack) return;
        if (ytdlpInfo.available) {
          this.ytdlpTriedForSeq = seq;
          const ytdlpUrl = this.buildYtDlpStreamUrl(this.currentTrack, this.ytCandidates[0]);
          const label = ytdlpInfo.downloader === 'yt-dlp+aria2c' ? 'yt-dlp + aria2c' : 'yt-dlp Stream';
          this.directCandidates = [
            {
              url: ytdlpUrl,
              sourceId: 'ytdlp',
              sourceLabel: label,
              durationSec: this.currentTrack.durationSec || null,
            },
          ];
          this.directCandidateIdx = 0;
          this.activeSourceLabel = label;
          this.onSourceResolvedCallback?.(this.activeSourceLabel, this.currentTrack.id);
          await this.loadHtmlAudioUrl(ytdlpUrl, autoPlay, seq, true);
          return;
        }
      }

      // 4. Fall over to verified full-length YouTube Music candidates
      if (this.ytCandidates.length > 0) {
        this.activeSourceLabel = 'YouTube Music Full';
        this.onSourceResolvedCallback?.(this.activeSourceLabel, this.currentTrack.id);
        await this.startYouTubeCandidatesPlayback(this.currentTrack, this.ytCandidates, autoPlay, seq);
        return;
      }

      // 5. Final safety net: play from IndexedDB Offline Cache if this song was previously cached
      //    (skip if the attempt that just failed was already playing a cached blob URL)!
      if (!this.currentHtmlUrl?.startsWith('blob:')) {
        const cachedFallback = await getOfflineAudioBlob(this.currentTrack.id);
        if (
          seq === this.loadSeq &&
          !this.disposed &&
          cachedFallback &&
          cachedFallback.size >= minValidOfflineAudioBytes(this.currentTrack.durationSec)
        ) {
          this.activeObjectUrl = URL.createObjectURL(cachedFallback);
          this.activeSourceLabel = 'Offline Cache';
          this.onSourceResolvedCallback?.(this.activeSourceLabel, this.currentTrack.id);
          await this.loadHtmlAudioUrl(this.activeObjectUrl, autoPlay, seq, false);
          return;
        }
      }

      // 6. No verified full-length sources remain -> cleanly notify instead of playing 30s clips
      this.handleFullSongUnavailable(seq);
    }

  private async attemptInPlaceHtmlReconnect(resumeAtSec: number, seq: number): Promise<void> {
    if (seq !== this.loadSeq || this.disposed || !this.currentHtmlUrl) return;
    this.inPlaceRetryCount += 1;
    this.pendingSeekSec = Math.max(0, resumeAtSec);
    // Preserve browser HTTP range buffer on first retry; only bust cache after repeated stalls.
    const retryUrl =
      this.inPlaceRetryCount <= 1
        ? this.currentHtmlUrl
        : buildInPlaceResumeUrl(this.currentHtmlUrl, this.inPlaceRetryCount - 1);
    await this.loadHtmlAudioUrl(retryUrl, true, seq, this.currentHtmlEnforceFull, true);
  }

  /**
   * Immediately switch the active audio source for the current track (e.g. if a source played
   * the wrong version/remix or stalled). Supports targeting a specific source ID or cycling to
   * the next available verified match ('next_match').
   */
  public async switchTrackSource(
    target: AudioSourceId | 'next_match',
  ): Promise<{ ok: boolean; sourceLabel: string | null; cancelled?: boolean; error?: string }> {
    const track = this.currentTrack;
    if (!track || this.disposed || typeof window === 'undefined') {
      return { ok: false, sourceLabel: this.activeSourceLabel };
    }

    this.prepareForUserGesture();
    const resumeAt = this.getCurrentTime();
    const shouldPlay = true;
    logBetaEvent(
      'SOURCE_SWITCH',
      'switch_track_source_start',
      {
        trackId: track.id,
        title: track.title,
        target,
        currentSource: this.activeSourceLabel,
        playbackMode: this.playbackMode,
        directCount: this.directCandidates.length,
        directIdx: this.directCandidateIdx,
        ytCount: this.ytCandidates.length,
        resumeAtSec: Math.round(resumeAt),
      },
      'action',
    );

    // Fast path: cycle to next already-resolved candidate without extra network latency
    if (target === 'next_match') {
      if (this.playbackMode === 'webaudio_stream' && this.directCandidateIdx + 1 < this.directCandidates.length) {
        const seq = ++this.loadSeq;
        this.activeAttemptId += 1;
        this.nativeStreamHandedOff = false;
        this.stopAllOutputs(true);
        this.pendingSeekSec = resumeAt > 5 ? resumeAt : 0;
        this.directCandidateIdx += 1;
        const nextCand = this.directCandidates[this.directCandidateIdx];
        const streamUrl = this.getPreferredStreamUrl(nextCand.url);
        this.activeSourceLabel = nextCand.sourceLabel;
        this.onSourceResolvedCallback?.(this.activeSourceLabel, track.id);
        this.onDirectStreamResolvedCallback?.(track, streamUrl, nextCand.url);
        await this.loadHtmlAudioUrl(streamUrl, shouldPlay, seq, true);
        return { ok: true, sourceLabel: this.activeSourceLabel };
      }

      if (this.playbackMode === 'webaudio_stream' && this.ytCandidates.length > 0) {
        const seq = ++this.loadSeq;
        this.activeAttemptId += 1;
        this.nativeStreamHandedOff = false;
        this.pendingSeekSec = resumeAt > 5 ? resumeAt : 0;
        this.activeSourceLabel = 'YouTube Music · Match #1';
        this.onSourceResolvedCallback?.(this.activeSourceLabel, track.id);
        await this.startYouTubeCandidatesPlayback(track, this.ytCandidates, shouldPlay, seq);
        return { ok: true, sourceLabel: this.activeSourceLabel };
      }

      if (this.playbackMode === 'youtube_full' && this.ytCandidates.length > 1) {
        const nextIdx = (this.ytCandidateIdx + 1) % this.ytCandidates.length;
        const rotated = [...this.ytCandidates.slice(nextIdx), ...this.ytCandidates.slice(0, nextIdx)];
        const seq = ++this.loadSeq;
        this.activeAttemptId += 1;
        this.nativeStreamHandedOff = false;
        this.pendingSeekSec = resumeAt > 5 ? resumeAt : 0;
        this.activeSourceLabel = `YouTube Music · Match #${nextIdx + 1}`;
        this.onSourceResolvedCallback?.(this.activeSourceLabel, track.id);
        await this.startYouTubeCandidatesPlayback(track, rotated, shouldPlay, seq);
        return { ok: true, sourceLabel: this.activeSourceLabel };
      }
    }

    // Specific source requested (or broad re-fetch needed)
    // Do NOT stop the currently playing audio until we have verified the new source actually exists!
    const prevSourceLabel = this.activeSourceLabel;
    const prevDirectUrl = this.directCandidates[this.directCandidateIdx]?.url || null;
    const prevYtId = this.ytCandidates[this.ytCandidateIdx] || null;
    const prevPlaybackMode = this.playbackMode;
    const preferred = target === 'next_match' ? undefined : target;
    let startLoadSeq = this.loadSeq;
    const seq = startLoadSeq + 1;
    // If nothing is currently playing and a prior loadTrack is still resolving, supersede it immediately
    // so cancelling its yt-dlp request won't trigger handleFullSongUnavailable against this switch!
    if (prevPlaybackMode === 'idle' && this.isResolvingTrack) {
      this.loadSeq = seq;
      startLoadSeq = seq;
    }
    const switchTrackId = track.id;
    this.isResolvingTrack = true;
    this.pendingSwitchInFlight = true;

    const matchesSource = (c: DirectAudioCandidate, src: AudioSourceId): boolean => {
      const sid = (c.sourceId || '').toLowerCase();
      const lbl = (c.sourceLabel || '').toLowerCase();
      if (src === 'saavn_mirror') return sid === 'saavn_mirror' || lbl.includes('mirror');
      if (src === 'jiosaavn') return sid === 'jiosaavn' || (lbl.includes('jiosaavn') && !lbl.includes('mirror'));
      if (src === 'audius') return sid === 'audius' || lbl.includes('audius');
      if (src === 'archive_org') return sid === 'archive_org' || lbl.includes('archive');
      if (src === 'soundcloud') return sid === 'soundcloud' || lbl.includes('soundcloud');
      if (src === 'invidious') return sid === 'invidious' || lbl.includes('invidious');
      if (src === 'piped') return sid === 'piped' || lbl.includes('piped');
      if (src === 'jamendo') return sid === 'jamendo' || lbl.includes('jamendo');
      if (src === 'youtube_music') {
        return sid === 'android_ytdlp' || sid === 'ytdlp' || lbl.includes('yt-dlp') || lbl.includes('youtube');
      }
      return sid === src;
    };

    try {
      // Query broadly with probeAll=true so the preferred-source race never aborts early on another source hit
      const audioRes = await this.fetchFullAudioFromApi(
        track,
        true,
        preferred,
        true,
        false,
        true,
      );
      if (this.disposed || this.currentTrack?.id !== switchTrackId || this.loadSeq !== startLoadSeq) {
        return { ok: false, sourceLabel: this.activeSourceLabel, cancelled: true };
      }

      const directList = this.normalizeDirectCandidates(audioRes);
      const ytList = Array.isArray(audioRes?.videoIds) ? Array.from(new Set(audioRes.videoIds)) : [];
      if (ytList.length > 0) this.ytCandidates = ytList;
      this.isResolvingTrack = false;

      if (preferred === 'youtube_music') {
        // 1. Prefer NATIVE background-capable direct streams FIRST (Android yt-dlp -> server yt-dlp -> Piped/Invidious)
        //    so closing the app keeps playing just like JioSaavn instead of dying inside a YouTube WebView iframe!
        if (isAndroidYtDlpAvailable()) {
          const targetVid = ytList[0] || this.ytCandidates[0] || track.youtubeVideoId;
          const androidDirectUrl = await this.resolveAndroidYtDlpWithCancel(
            {
              videoId: targetVid,
              query: `${track.artist} ${track.title}`.trim(),
              title: track.title,
              artist: track.artist,
              durationSec: track.durationSec,
              timeoutMs: targetVid ? 35_000 : 15_000,
            },
            seq,
            () => !this.disposed && this.currentTrack?.id === switchTrackId && this.loadSeq === startLoadSeq,
          );
          if (this.disposed || this.currentTrack?.id !== switchTrackId || this.loadSeq !== startLoadSeq) {
            return { ok: false, sourceLabel: prevSourceLabel, cancelled: true };
          }
          if (androidDirectUrl) {
            this.loadSeq = seq;
            this.activeAttemptId += 1;
            this.nativeStreamHandedOff = false;
            this.stopAllOutputs(true);
            this.pendingSeekSec = resumeAt > 5 ? resumeAt : 0;
            this.directCandidates = [
              {
                url: androidDirectUrl,
                sourceId: 'android_ytdlp',
                sourceLabel: 'YT Music Native (BG)',
                durationSec: track.durationSec || null,
              },
            ];
            this.directCandidateIdx = 0;
            this.activeSourceLabel = 'YT Music Native (BG)';
            this.onSourceResolvedCallback?.(this.activeSourceLabel, track.id);
            this.onDirectStreamResolvedCallback?.(track, androidDirectUrl, androidDirectUrl);
            await this.loadHtmlAudioUrl(androidDirectUrl, shouldPlay, seq, true);
            return { ok: true, sourceLabel: this.activeSourceLabel };
          }
        }

        const ytdlpInfo = await this.checkYtDlpAvailable();
        if (this.disposed || this.currentTrack?.id !== switchTrackId || this.loadSeq !== startLoadSeq) {
          return { ok: false, sourceLabel: prevSourceLabel };
        }
        if (ytdlpInfo.available) {
          this.loadSeq = seq;
          this.activeAttemptId += 1;
          this.nativeStreamHandedOff = false;
          this.stopAllOutputs(true);
          this.pendingSeekSec = resumeAt > 5 ? resumeAt : 0;
          const ytdlpUrl = this.buildYtDlpStreamUrl(track, ytList[0] || this.getActiveYouTubeVideoId());
          const label = ytdlpInfo.downloader === 'yt-dlp+aria2c' ? 'YT Music · yt-dlp + aria2c' : 'YT Music Native (BG)';
          this.directCandidates = [
            { url: ytdlpUrl, sourceId: 'ytdlp', sourceLabel: label, durationSec: track.durationSec || null },
          ];
          this.directCandidateIdx = 0;
          this.activeSourceLabel = label;
          this.onSourceResolvedCallback?.(this.activeSourceLabel, track.id);
          await this.loadHtmlAudioUrl(ytdlpUrl, shouldPlay, seq, true);
          return { ok: true, sourceLabel: this.activeSourceLabel };
        }

        // Check direct YT-proxy streams (Piped / Invidious) that DO support background audio
        const ytDirectProxy = directList.find(
          (c) => matchesSource(c, 'piped') || matchesSource(c, 'invidious') || matchesSource(c, 'youtube_music'),
        );
        if (ytDirectProxy) {
          this.loadSeq = seq;
          this.activeAttemptId += 1;
          this.nativeStreamHandedOff = false;
          this.stopAllOutputs(true);
          this.pendingSeekSec = resumeAt > 5 ? resumeAt : 0;
          this.directCandidates = [ytDirectProxy, ...directList.filter((c) => c.url !== ytDirectProxy.url)];
          this.directCandidateIdx = 0;
          this.activeSourceLabel = `${ytDirectProxy.sourceLabel} (BG)`;
          this.onSourceResolvedCallback?.(this.activeSourceLabel, track.id);
          const streamUrl = this.getPreferredStreamUrl(ytDirectProxy.url);
          this.onDirectStreamResolvedCallback?.(track, streamUrl, ytDirectProxy.url);
          await this.loadHtmlAudioUrl(streamUrl, shouldPlay, seq, true);
          return { ok: true, sourceLabel: this.activeSourceLabel };
        }

        // Last resort: YouTube iframe embed (foreground only — Android WebView suspends iframes on close)
        if (ytList.length > 0) {
          const rotatedYt =
            prevPlaybackMode === 'youtube_full' && prevYtId && ytList.length > 1 && ytList[0] === prevYtId
              ? [...ytList.slice(1), ytList[0]]
              : ytList;
          this.loadSeq = seq;
          this.activeAttemptId += 1;
          this.nativeStreamHandedOff = false;
          this.pendingSeekSec = resumeAt > 5 ? resumeAt : 0;
          this.ytCandidates = rotatedYt;
          this.ytCandidateIdx = 0;
          this.activeSourceLabel = 'YouTube Embed (FG only)';
          this.onSourceResolvedCallback?.(this.activeSourceLabel, track.id);
          await this.startYouTubeCandidatesPlayback(track, rotatedYt, shouldPlay, seq);
          return { ok: true, sourceLabel: this.activeSourceLabel };
        }
        logBetaEvent(
          'SOURCE_SWITCH',
          'switch_track_source_no_match',
          {
            trackId: track.id,
            target: 'youtube_music',
            keptSource: prevSourceLabel,
          },
          'warn',
        );
        return { ok: false, sourceLabel: prevSourceLabel };
      }

      if (preferred) {
        let exactMatch =
          directList.find((c) => matchesSource(c, preferred)) ||
          this.directCandidates.find((c) => matchesSource(c, preferred));

        // Direct client-side fallback for ALL direct-capable sources when Worker missed them
        const isDirectCapable =
          preferred === 'jiosaavn' ||
          preferred === 'saavn_mirror' ||
          preferred === 'audius' ||
          preferred === 'archive_org' ||
          preferred === 'invidious' ||
          preferred === 'piped';
        if (!exactMatch && isDirectCapable) {
          const fallbackHits = await this.resolveClientDirectFallback(track, preferred);
          exactMatch = fallbackHits[0];
        }
        // Cross-fallback between JioSaavn and Saavn Edge Mirror if the user explicitly picked either
        if (!exactMatch && preferred === 'jiosaavn') {
          exactMatch = directList.find((c) => matchesSource(c, 'saavn_mirror'));
        } else if (!exactMatch && preferred === 'saavn_mirror') {
          exactMatch = directList.find((c) => matchesSource(c, 'jiosaavn'));
        }

        if (this.disposed || this.currentTrack?.id !== switchTrackId || this.loadSeq !== startLoadSeq) {
          return { ok: false, sourceLabel: prevSourceLabel, cancelled: true };
        }
        if (exactMatch) {
          const isHls = this.isHlsStreamUrl(exactMatch.url) || preferred === 'soundcloud' && /\.m3u8/i.test(exactMatch.url);
          if (isHls && !this.canBrowserPlayNativeHls()) {
            const handedOff = handoffNativeStreamPlayback({
              streamUrl: exactMatch.url,
              trackId: track.id,
              title: track.title,
              artist: track.artist,
              positionMs: Math.max(0, resumeAt) * 1000,
            });
            if (handedOff) {
              this.loadSeq = seq;
              this.activeAttemptId += 1;
              this.stopAllOutputs(true);
              this.clearAllWatchdogs();
              this.stopProgressTick();
              this.nativeStreamHandedOff = true;
              this.playbackMode = 'idle';
              this.isPlaying = false;
              this.wantsPlayback = false;
              this.userPaused = false;
              this.currentTimeSec = resumeAt > 5 ? resumeAt : 0;
              this.directCandidates = [exactMatch, ...directList.filter((c) => c.url !== exactMatch.url)];
              this.directCandidateIdx = 0;
              this.activeSourceLabel = exactMatch.sourceLabel || 'SoundCloud HLS (Android)';
              this.onSourceResolvedCallback?.(this.activeSourceLabel, track.id);
              this.onNativeHandoffCallback?.(track.id, this.currentTimeSec);
              return { ok: true, sourceLabel: this.activeSourceLabel };
            }
            const msg = 'SoundCloud HLS requires Android or Safari native HLS playback.';
            logBetaEvent(
              'SOURCE_SWITCH',
              'switch_track_source_hls_unsupported',
              { trackId: track.id, target: preferred, url: exactMatch.url },
              'warn',
            );
            this.onPlaybackErrorCallback?.(msg, track.id);
            return { ok: false, sourceLabel: prevSourceLabel, error: msg };
          }

          this.loadSeq = seq;
          this.activeAttemptId += 1;
          this.nativeStreamHandedOff = false;
          this.stopAllOutputs(true);
          this.pendingSeekSec = resumeAt > 5 ? resumeAt : 0;
          this.directCandidates = [exactMatch, ...directList.filter((c) => c.url !== exactMatch.url)];
          this.directCandidateIdx = 0;
          this.activeSourceLabel = exactMatch.sourceLabel;
          this.onSourceResolvedCallback?.(this.activeSourceLabel, track.id);
          const streamUrl = isHls ? exactMatch.url : this.getPreferredStreamUrl(exactMatch.url);
          this.onDirectStreamResolvedCallback?.(track, streamUrl, exactMatch.url);
          await this.loadHtmlAudioUrl(streamUrl, shouldPlay, seq, true);
          return { ok: true, sourceLabel: this.activeSourceLabel };
        }
        // Strictly stay on the current source when the user's chosen source has no verified official match!
        return { ok: false, sourceLabel: prevSourceLabel };
      }

      // next_match broad re-fetch: prefer a genuinely different candidate than what is already playing
      const alternateDirect = directList.find((c) => c.url !== prevDirectUrl);
      if (alternateDirect) {
        this.loadSeq = seq;
        this.activeAttemptId += 1;
        this.nativeStreamHandedOff = false;
        this.stopAllOutputs(true);
        this.pendingSeekSec = resumeAt > 5 ? resumeAt : 0;
        this.directCandidates = [alternateDirect, ...directList.filter((c) => c.url !== alternateDirect.url)];
        this.directCandidateIdx = 0;
        this.ytCandidates = ytList;
        this.ytCandidateIdx = 0;
        this.activeSourceLabel = alternateDirect.sourceLabel;
        this.onSourceResolvedCallback?.(this.activeSourceLabel, track.id);
        const streamUrl = this.getPreferredStreamUrl(alternateDirect.url);
        this.onDirectStreamResolvedCallback?.(track, streamUrl, alternateDirect.url);
        await this.loadHtmlAudioUrl(streamUrl, shouldPlay, seq, true);
        return { ok: true, sourceLabel: this.activeSourceLabel };
      }

      if (ytList.length > 0) {
        const nextYtList =
          prevPlaybackMode === 'youtube_full' && prevYtId && ytList.length > 1
            ? [...ytList.filter((id) => id !== prevYtId), prevYtId]
            : ytList;
        if (prevPlaybackMode !== 'youtube_full' || nextYtList[0] !== prevYtId) {
          this.loadSeq = seq;
          this.activeAttemptId += 1;
          this.nativeStreamHandedOff = false;
          this.pendingSeekSec = resumeAt > 5 ? resumeAt : 0;
          this.ytCandidates = nextYtList;
          this.ytCandidateIdx = 0;
          this.activeSourceLabel = 'YouTube Embed (FG only)';
          this.onSourceResolvedCallback?.(this.activeSourceLabel, track.id);
          await this.startYouTubeCandidatesPlayback(track, nextYtList, shouldPlay, seq);
          return { ok: true, sourceLabel: this.activeSourceLabel };
        }
      }

      logBetaEvent(
        'SOURCE_SWITCH',
        'switch_track_source_no_match',
        {
          trackId: track.id,
          target,
          keptSource: prevSourceLabel,
        },
        'warn',
      );
      return { ok: false, sourceLabel: prevSourceLabel };
    } catch (err) {
      logBetaEvent(
        'SOURCE_SWITCH',
        'switch_track_source_error',
        {
          trackId: track.id,
          target,
          error: err,
        },
        'error',
      );
      return { ok: false, sourceLabel: prevSourceLabel };
    } finally {
      this.pendingSwitchInFlight = false;
      if (this.loadSeq === startLoadSeq) {
        this.isResolvingTrack = false;
      }
    }
  }

  /**
   * Probes live availability across all configured audio sources for the current (or given) track,
   * reporting whether each source supports true background playback when the app is closed.
   */
  public async probeSourceAvailability(
    targetTrack?: Track | null,
    options?: { bypassCache?: boolean },
  ): Promise<
    Array<{
      id: AudioSourceId;
      available: boolean;
      backgroundPlay: boolean;
      qualityTag: string;
      detail: string;
    }>
  > {
    const track = targetTrack || this.currentTrack;
    if (!track) return [];

    const bypassCache = Boolean(options?.bypassCache);
    const probeKey = `${track.id}::${serializeSourcesQueryParams(this.sourceConfig)}`;
    const cachedProbe = !bypassCache ? this.probeApiCache.get(probeKey) : undefined;
    const useCachedProbe = Boolean(cachedProbe && cachedProbe.expiresAt > Date.now());

    const activeJioCandidate =
      !bypassCache && this.currentTrack?.id === track.id
        ? this.directCandidates.find((c) => {
            const sid = (c.sourceId || '').toLowerCase();
            const lbl = (c.sourceLabel || '').toLowerCase();
            return sid === 'jiosaavn' || (lbl.includes('jiosaavn') && !lbl.includes('mirror'));
          })
        : undefined;

    const apiPromise = useCachedProbe
      ? Promise.resolve(cachedProbe!.payload)
      : this.fetchFullAudioFromApi(track, true, undefined, bypassCache, false, true)
          .then((res) => {
            if (this.probeApiCache.size >= 40) {
              const oldest = this.probeApiCache.keys().next().value;
              if (oldest !== undefined) this.probeApiCache.delete(oldest);
            }
            this.probeApiCache.set(probeKey, { payload: res, expiresAt: Date.now() + 10_000 });
            return res;
          })
          .catch(() => null);

    const [audioRes, ytdlpInfo, jioDirectHits, saavnMirrorHits, audiusDirectHits, archiveDirectHits] =
      await Promise.all([
        apiPromise,
        this.checkYtDlpAvailable().catch(() => ({ available: false, downloader: 'yt-dlp' as const })),
        activeJioCandidate
          ? Promise.resolve([activeJioCandidate])
          : isAndroidJioSaavnDirectAvailable()
            ? this.resolveClientDirectFallback(track, 'jiosaavn', bypassCache).catch(
                () => [] as DirectAudioCandidate[],
              )
            : Promise.resolve([] as DirectAudioCandidate[]),
        this.resolveClientDirectFallback(track, 'saavn_mirror', bypassCache).catch(
          () => [] as DirectAudioCandidate[],
        ),
        this.resolveClientDirectFallback(track, 'audius', bypassCache).catch(
          () => [] as DirectAudioCandidate[],
        ),
        this.resolveClientDirectFallback(track, 'archive_org', bypassCache).catch(
          () => [] as DirectAudioCandidate[],
        ),
      ]);

    const diagBySource = new Map<string, { outcome: string; status?: number; error?: string }>();
    const upstreamList = Array.isArray(audioRes?.diagnostics?.upstreams)
      ? audioRes.diagnostics.upstreams
      : [];
    for (const d of upstreamList) {
      const key = String(d.source || '').toLowerCase();
      if (!key) continue;
      if (!diagBySource.has(key) || d.outcome === 'hit') {
        diagBySource.set(key, d);
      }
    }

    const formatUnavailableReason = (id: string, defaultMsg: string): string => {
      const d = diagBySource.get(id);
      if (!d) return defaultMsg;
      if (d.error === 'jamendo_key_not_configured' || d.error === 'api_suspended') {
        return 'Requires JAMENDO_CLIENT_ID';
      }
      if (d.error === 'invalid_client_id') return 'Invalid provider API key';
      if (d.error === 'non_json' && id.includes('saavn')) return 'Mirror quota limit (1027)';
      if (id === 'invidious' || id === 'piped') {
        if (
          d.outcome === 'timeout' ||
          d.outcome === 'circuit_open' ||
          d.status === 403 ||
          d.status === 429 ||
          (d.status && d.status >= 500)
        ) {
          return 'Community mirrors rate-limited';
        }
      }
      if (d.outcome === 'timeout' || d.error === 'AbortError') return 'Upstream timed out';
      if (d.status === 403) return 'Blocked by host (403)';
      if (d.status === 429) return 'Rate limited (429)';
      if (d.status && d.status >= 500) return `Upstream error (${d.status})`;
      if (d.outcome === 'circuit_open') {
        return id === 'jamendo' ? 'Requires JAMENDO_CLIENT_ID' : 'Temporarily cooling down';
      }
      if (d.outcome === 'network_error') return 'Network unreachable';
      if (d.outcome === 'unverified') return 'Stream check failed';
      return defaultMsg;
    };

    const allDirect = [
      ...jioDirectHits,
      ...saavnMirrorHits,
      ...audiusDirectHits,
      ...archiveDirectHits,
      ...this.normalizeDirectCandidates(audioRes),
      ...(this.currentTrack?.id === track.id ? this.directCandidates : []),
    ];
    const hasYtIds =
      (Array.isArray(audioRes?.videoIds) && audioRes.videoIds.length > 0) ||
      (this.currentTrack?.id === track.id && this.ytCandidates.length > 0) ||
      Boolean(track.youtubeVideoId);

    const findFor = (id: AudioSourceId): DirectAudioCandidate | undefined =>
      allDirect.find((c) => {
        const sid = (c.sourceId || '').toLowerCase();
        const lbl = (c.sourceLabel || '').toLowerCase();
        if (id === 'saavn_mirror') return sid === 'saavn_mirror' || lbl.includes('mirror');
        if (id === 'jiosaavn') return sid === 'jiosaavn' || (lbl.includes('jiosaavn') && !lbl.includes('mirror'));
        if (id === 'audius') return sid === 'audius' || lbl.includes('audius');
        if (id === 'archive_org') return sid === 'archive_org' || lbl.includes('archive');
        if (id === 'soundcloud') return sid === 'soundcloud' || lbl.includes('soundcloud');
        if (id === 'invidious') return sid === 'invidious' || lbl.includes('invidious');
        if (id === 'piped') return sid === 'piped' || lbl.includes('piped');
        if (id === 'jamendo') return sid === 'jamendo' || lbl.includes('jamendo');
        return false;
      });

    const extractQuality = (label?: string, fallback = 'HD') => {
      if (!label) return fallback;
      const m = label.match(/(320|256|192|160|128|96)\s*k/i);
      return m ? `${m[1]} kbps` : fallback;
    };

    const nativeYtReady = isAndroidYtDlpAvailable() || ytdlpInfo.available;
    const hlsCapable = this.canBrowserPlayNativeHls() || isAndroidYtDlpAvailable();
    const pipedHit = findFor('piped');
    const invHit = findFor('invidious');
    const jioHit = findFor('jiosaavn');
    const mirrorHit = findFor('saavn_mirror');
    const audiusHit = findFor('audius');
    const archiveHit = findFor('archive_org');
    const soundcloudHit = findFor('soundcloud');
    const jamendoHit = findFor('jamendo');
    const soundcloudIsHls = Boolean(soundcloudHit && this.isHlsStreamUrl(soundcloudHit.url));

    return [
      {
        id: 'jiosaavn',
        available: Boolean(jioHit),
        backgroundPlay: true,
        qualityTag: jioHit ? extractQuality(jioHit.sourceLabel, '320 kbps') : '—',
        detail: jioHit
          ? `Verified ${extractQuality(jioHit.sourceLabel, '320K').replace(' kbps', 'K')} · BG play`
          : formatUnavailableReason('jiosaavn', 'Not matched on JioSaavn'),
      },
      {
        id: 'saavn_mirror',
        available: Boolean(mirrorHit),
        backgroundPlay: true,
        qualityTag: mirrorHit ? extractQuality(mirrorHit.sourceLabel, '320 kbps') : '—',
        detail: mirrorHit
          ? `Verified ${extractQuality(mirrorHit.sourceLabel, '320K').replace(' kbps', 'K')} mirror · BG play`
          : formatUnavailableReason('saavn_mirror', 'Not matched on mirror'),
      },
      {
        id: 'audius',
        available: Boolean(audiusHit),
        backgroundPlay: true,
        qualityTag: audiusHit ? extractQuality(audiusHit.sourceLabel, '320 kbps') : '—',
        detail: audiusHit
          ? /verified/i.test(audiusHit.sourceLabel || '')
            ? 'Audius Verified MP3 · BG'
            : 'Audius Open MP3 · BG'
          : formatUnavailableReason('audius', 'Not uploaded on Audius'),
      },
      {
        id: 'archive_org',
        available: Boolean(archiveHit),
        backgroundPlay: true,
        qualityTag: archiveHit ? 'MP3' : '—',
        detail: archiveHit
          ? 'Archive.org MP3 · BG'
          : formatUnavailableReason('archive_org', 'No verified Archive.org match'),
      },
      {
        id: 'soundcloud',
        available: Boolean(soundcloudHit),
        backgroundPlay: Boolean(soundcloudHit && (!soundcloudIsHls || hlsCapable)),
        qualityTag: soundcloudHit ? (soundcloudIsHls ? 'HLS' : 'MP3') : '—',
        detail: soundcloudHit
          ? soundcloudIsHls
            ? hlsCapable
              ? 'SoundCloud HLS (Android)'
              : 'SoundCloud HLS (Android/Safari only)'
            : 'SoundCloud MP3 · BG'
          : formatUnavailableReason('soundcloud', 'No non-DRM SoundCloud stream'),
      },
      {
        id: 'invidious',
        available: Boolean(invHit),
        backgroundPlay: true,
        qualityTag: invHit ? extractQuality(invHit.sourceLabel, '160 kbps') : '—',
        detail: invHit
          ? 'Proxied audio · BG play'
          : formatUnavailableReason('invidious', 'Community mirrors rate-limited'),
      },
      {
        id: 'piped',
        available: Boolean(pipedHit),
        backgroundPlay: true,
        qualityTag: pipedHit ? extractQuality(pipedHit.sourceLabel, '160 kbps') : '—',
        detail: pipedHit
          ? 'Proxied audio · BG play'
          : formatUnavailableReason('piped', 'Community mirrors rate-limited'),
      },
      {
        id: 'jamendo',
        available: Boolean(jamendoHit),
        backgroundPlay: true,
        qualityTag: jamendoHit ? extractQuality(jamendoHit.sourceLabel, '192 kbps') : '—',
        detail: jamendoHit
          ? 'Direct MP3 · BG play'
          : formatUnavailableReason('jamendo', 'Requires JAMENDO_CLIENT_ID'),
      },
      {
        id: 'youtube_music',
        available: Boolean(nativeYtReady || pipedHit || invHit || hasYtIds),
        backgroundPlay: Boolean(nativeYtReady || pipedHit || invHit),
        qualityTag: nativeYtReady ? 'Native Opus' : pipedHit || invHit ? '160 kbps' : hasYtIds ? 'Embed' : '—',
        detail: nativeYtReady
          ? 'yt-dlp native stream · Background play ready'
          : pipedHit || invHit
            ? 'Direct stream proxy · Background play ready'
            : hasYtIds
              ? 'YouTube iframe embed · Stops when app closes'
              : 'No YouTube Music match',
      },
    ];
  }

  private async startYouTubeCandidatesPlayback(
    track: Track,
    candidates: string[],
    autoPlay: boolean,
    seq: number,
  ): Promise<void> {
    if (seq !== this.loadSeq || this.disposed || candidates.length === 0) return;

    // Atomically stop HTML5 audio BEFORE starting YouTube IFrame audio!
    this.stopAllOutputs(true);
    const attemptId = ++this.activeAttemptId;

    const player = await this.ensureYouTubePlayer();
    if (seq !== this.loadSeq || attemptId !== this.activeAttemptId || this.disposed) return;

    if (player && this.ytReady) {
      this.playbackMode = 'youtube_full';
      this.ytCandidates = candidates;
      this.ytCandidateIdx = 0;
      this.ytIgnoreEndUntilMs = Date.now() + 1400;
      this.ytLoadingForTrackId = track.id;
      this.ytAutoPlayPending = autoPlay;
      const startAt = Math.max(0, Math.floor(this.pendingSeekSec || 0));
      try {
        player.unMute();
        player.setVolume(Math.round(this.effectiveGain() * 100));
        player.setPlaybackRate(this.playbackRate);
        if (autoPlay && this.ytAutoPlayPending) {
          this.isPlaying = true;
          player.loadVideoById({ videoId: candidates[0], startSeconds: startAt, suggestedQuality: 'small' });
          this.pendingSeekSec = null;
          this.startProgressTick();
          this.armYtWatchdog(seq, attemptId);
        } else {
          this.isPlaying = false;
          player.cueVideoById({ videoId: candidates[0], startSeconds: startAt, suggestedQuality: 'small' });
          this.pendingSeekSec = null;
        }
        return;
      } catch {
        /* fall through */
      }
    }

    this.handleFullSongUnavailable(seq);
  }

  private async loadHtmlAudioUrl(
    url: string,
    autoPlay: boolean,
    seq: number,
    enforceFullLength: boolean,
    isReconnect = false,
  ): Promise<void> {
    if (seq !== this.loadSeq || this.disposed) return;

    // Atomically stop YouTube IFrame & any prior stream BEFORE attaching the new full-song URL!
    this.stopAllOutputs(false);
    const attemptId = ++this.activeAttemptId;
    if (!isReconnect) {
      this.currentHtmlUrl = url;
      this.currentHtmlEnforceFull = enforceFullLength;
      this.inPlaceRetryCount = 0;
    }
    this.lastProgressSec = this.pendingSeekSec ?? 0;
    this.lastProgressAtMs = Date.now();

    this.ensureContext();
    const audio = this.ensureHtmlAudioElement();
    if (!audio) return;

    if (this.isHlsStreamUrl(url) && !this.canBrowserPlayNativeHls(audio)) {
      const resumeAt = Math.max(0, this.pendingSeekSec ?? this.currentTimeSec ?? 0);
      if (this.currentTrack && /^https:\/\//i.test(url)) {
        const handedOff = handoffNativeStreamPlayback({
          streamUrl: url,
          trackId: this.currentTrack.id,
          title: this.currentTrack.title,
          artist: this.currentTrack.artist,
          positionMs: resumeAt * 1000,
        });
        if (handedOff) {
          this.activeAttemptId += 1;
          this.clearAllWatchdogs();
          this.stopProgressTick();
          this.nativeStreamHandedOff = true;
          this.playbackMode = 'idle';
          this.isPlaying = false;
          this.wantsPlayback = false;
          this.userPaused = false;
          this.currentTimeSec = resumeAt;
          this.emitBuffering(false);
          this.onNativeHandoffCallback?.(this.currentTrack.id, resumeAt);
          return;
        }
      }
      logBetaEvent(
        'AUDIO',
        'html_audio_hls_unsupported',
        { trackId: this.currentTrack?.id || null, sourceLabel: this.activeSourceLabel },
        'warn',
      );
      this.activeAttemptId += 1;
      if (enforceFullLength) {
        void this.failoverNextDirectOrYouTube(this.isPlaying || autoPlay, seq);
      } else if (this.currentTrack) {
        this.onPlaybackErrorCallback?.(
          'HLS stream requires Android or Safari native HLS playback.',
          this.currentTrack.id,
        );
      }
      return;
    }

    const verifyDurationAndApplySeek = () => {
      if (
        seq !== this.loadSeq ||
        attemptId !== this.activeAttemptId ||
        this.disposed ||
        this.playbackMode !== 'webaudio_stream'
      ) {
        return;
      }
      const actualDur = audio.duration;
      // Strict full-song check: reject any <65s preview or truncated fragment and fail over!
      if (
        enforceFullLength &&
        Number.isFinite(actualDur) &&
        actualDur > 0 &&
        !isFullLengthDuration(actualDur, this.currentTrack?.durationSec)
      ) {
        logBetaEvent(
          'AUDIO',
          'html_audio_rejected_short_duration',
          {
            trackId: this.currentTrack?.id || null,
            actualDur: Math.round(actualDur),
            expectedDur: this.currentTrack?.durationSec || null,
            sourceLabel: this.activeSourceLabel,
          },
          'warn',
        );
        this.activeAttemptId += 1;
        this.stopAllOutputs(true);
        void this.failoverNextDirectOrYouTube(this.isPlaying || autoPlay, seq);
        return;
      }

      this.applyAudioRateAndPitch(audio);
      if (Number.isFinite(actualDur) && actualDur > 1) {
        this.onDurationCallback?.(Math.round(actualDur));
        if (this.pendingSeekSec !== null && this.pendingSeekSec > 0) {
          audio.currentTime = Math.min(this.pendingSeekSec, Math.max(0, actualDur - 1));
          this.pendingSeekSec = null;
        }
      }
    };

    audio.onloadedmetadata = verifyDurationAndApplySeek;
    audio.ondurationchange = verifyDurationAndApplySeek;
    const clearStallAndBuffering = () => {
      if (seq !== this.loadSeq || attemptId !== this.activeAttemptId || this.disposed) return;
      if (this.stallRecoveryTimer) {
        clearTimeout(this.stallRecoveryTimer);
        this.stallRecoveryTimer = null;
      }
      this.emitBuffering(false);
    };

    audio.oncanplay = clearStallAndBuffering;
    audio.oncanplaythrough = clearStallAndBuffering;
    audio.onplaying = () => {
      if (seq !== this.loadSeq || attemptId !== this.activeAttemptId || this.disposed) return;
      this.clearAllWatchdogs();
      this.isPlaying = true;
      this.lastProgressSec = Number.isFinite(audio.currentTime) ? audio.currentTime : this.currentTimeSec;
      this.lastProgressAtMs = Date.now();
      this.emitBuffering(false);
      this.onPlayStateCallback?.(true);
    };

    const scheduleMidStreamRecovery = () => {
      if (
        seq !== this.loadSeq ||
        attemptId !== this.activeAttemptId ||
        this.disposed ||
        this.playbackMode !== 'webaudio_stream' ||
        !this.isPlaying
      ) {
        return;
      }
      // Only show buffering if visible and the audio element truly has no future frame ready
      const isHiddenNow = typeof document !== 'undefined' && document.hidden;
      if (!isHiddenNow && audio.readyState < 3) {
        this.emitBuffering(true);
      }
      if (this.stallRecoveryTimer) return;
      const stalledAt = Number.isFinite(audio.currentTime) ? audio.currentTime : this.currentTimeSec;
      const stallWaitMs = this.qualityMode === 'data_saver' ? 12_000 : 10_000;
      this.stallRecoveryTimer = setTimeout(() => {
        this.stallRecoveryTimer = null;
        if (
          seq !== this.loadSeq ||
          attemptId !== this.activeAttemptId ||
          this.disposed ||
          this.playbackMode !== 'webaudio_stream' ||
          !this.isPlaying
        ) {
          return;
        }
        // While backgrounded, don't tear down audio.src unless the media element actually errored
        if (
          typeof document !== 'undefined' &&
          document.hidden &&
          !audio.error &&
          audio.networkState !== 3
        ) {
          return;
        }
        // Only recover if playback truly stopped advancing
        if (audio.currentTime > stalledAt + 0.15 && !audio.paused) {
          this.emitBuffering(false);
          return;
        }
        // Preserve exact timestamp so mid-song recovery never jumps back to 0:00!
        const resumeAt = Math.max(stalledAt, this.currentTimeSec);
        this.pendingSeekSec = resumeAt;
        this.activeAttemptId += 1;
        // Try up to 4 patient in-place reconnects at the exact timestamp before failing over
        if (this.inPlaceRetryCount < 4 && this.currentHtmlUrl && !this.currentHtmlUrl.startsWith('blob:')) {
          void this.attemptInPlaceHtmlReconnect(resumeAt, seq);
          return;
        }
        // Stay on the current song while buffering on slow connections — never auto-skip!
        if (typeof navigator !== 'undefined' && navigator.onLine) {
          this.emitBuffering(true);
          if (enforceFullLength) {
            void this.failoverNextDirectOrYouTube(true, seq);
          } else {
            // Re-arm gentle retry timer instead of killing/skipping the track
            this.inPlaceRetryCount = 0;
            this.emitBuffering(true);
          }
          return;
        }
        this.handleFullSongUnavailable(seq);
      }, stallWaitMs);
    };

    audio.onwaiting = scheduleMidStreamRecovery;
    audio.onstalled = scheduleMidStreamRecovery;

    audio.onerror = () => {
      if (
        seq !== this.loadSeq ||
        attemptId !== this.activeAttemptId ||
        this.disposed ||
        this.playbackMode !== 'webaudio_stream'
      ) {
        return;
      }
      logBetaEvent(
        'AUDIO',
        'html_audio_onerror',
        {
          trackId: this.currentTrack?.id || null,
          sourceLabel: this.activeSourceLabel,
          isBlob: url.startsWith('blob:'),
          mediaErrorCode: audio.error?.code ?? null,
          mediaErrorMsg: audio.error?.message || null,
          networkState: audio.networkState,
          readyState: audio.readyState,
        },
        'warn',
      );
      const resumeAt = Number.isFinite(audio.currentTime) && audio.currentTime > 1.5 ? audio.currentTime : this.pendingSeekSec;
      if (resumeAt && resumeAt > 1.5) {
        this.pendingSeekSec = resumeAt;
      }
      // Media error 4 (SRC_NOT_SUPPORTED / 403) on HTTPS yt-dlp stream inside WebView -> try native Android player with headers
      if (
        audio.error?.code === 4 &&
        /^https:\/\//i.test(url) &&
        this.currentTrack &&
        /yt-dlp|youtube|googlevideo/i.test(`${this.activeSourceLabel || ''} ${url}`)
      ) {
        const handedOff = handoffNativeStreamPlayback({
          streamUrl: url,
          trackId: this.currentTrack.id,
          title: this.currentTrack.title,
          artist: this.currentTrack.artist,
          positionMs: (resumeAt || 0) * 1000,
          headers: {
            Referer: 'https://www.youtube.com/',
            Origin: 'https://www.youtube.com',
            'User-Agent':
              'Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
          },
        });
        if (handedOff) {
          logBetaEvent(
            'AUDIO',
            'html_audio_error4_native_handoff',
            {
              trackId: this.currentTrack.id,
              sourceLabel: this.activeSourceLabel,
              positionSec: resumeAt || 0,
            },
            'info',
          );
          this.activeAttemptId += 1;
          this.clearAllWatchdogs();
          this.stopProgressTick();
          this.nativeStreamHandedOff = true;
          this.playbackMode = 'idle';
          this.isPlaying = false;
          this.wantsPlayback = false;
          this.userPaused = false;
          this.currentTimeSec = resumeAt || 0;
          try {
            audio.pause();
          } catch {
            /* ignore */
          }
          this.emitBuffering(false);
          // Do NOT emit onPlayStateCallback(true) here: that triggers KovaBackgroundDaemon ACTION_UPDATE,
          // which stops the native headless player we just handed off to!
          this.onNativeHandoffCallback?.(this.currentTrack.id, resumeAt || 0);
          return;
        }
      }
      // Atomically claim failover so play().catch() CANNOT trigger a second concurrent failover!
      this.activeAttemptId += 1;
      if (enforceFullLength) {
        void this.failoverNextDirectOrYouTube(this.isPlaying || autoPlay, seq);
      } else if (url.startsWith('blob:') && this.currentTrack) {
        // Offline cache blob failed to decode/demux -> evict corrupt entry and allow a fresh online fetch!
        const failedTrackId = this.currentTrack.id;
        void removeOfflineAudioBlob(failedTrackId);
        this.onOfflineCacheInvalidatedCallback?.(failedTrackId);
        if (this.activeObjectUrl && url === this.activeObjectUrl) {
          try {
            URL.revokeObjectURL(this.activeObjectUrl);
          } catch {
            /* ignore */
          }
          this.activeObjectUrl = null;
        }
        this.freshRefetchAttempted = false;
        this.ytdlpTriedForSeq = -1;
        void this.failoverNextDirectOrYouTube(this.isPlaying || autoPlay, seq);
      } else {
        this.handleFullSongUnavailable(seq);
      }
    };

    this.playbackMode = 'webaudio_stream';
    audio.preload =
      !autoPlay ||
      this.qualityMode === 'data_saver' ||
      isConstrainedNetwork(readNetworkSignals())
        ? 'metadata'
        : 'auto';
    audio.src = url;
    this.applyAudioRateAndPitch(audio);
    if (this.pendingSeekSec !== null && this.pendingSeekSec > 0) {
      try {
        audio.currentTime = this.pendingSeekSec;
      } catch {
        /* applied on loadedmetadata */
      }
    } else {
      audio.currentTime = 0;
    }

    if (autoPlay && seq === this.loadSeq && attemptId === this.activeAttemptId) {
      this.armHtmlWatchdog(seq, attemptId, true);
      await this.playActiveOutput(seq, attemptId, enforceFullLength);
    }
  }

  private async playActiveOutput(
    seq: number,
    attemptId: number,
    enforceFullLength: boolean,
  ): Promise<void> {
    if (seq !== this.loadSeq || attemptId !== this.activeAttemptId || this.disposed) return;

    const ctx = this.ensureContext();
    const rampSec = this.crossfadeSec > 0 ? Math.min(0.6, this.crossfadeSec * 0.12) : 0.03;
    if (this.masterGain && ctx) {
      this.masterGain.gain.cancelScheduledValues(ctx.currentTime);
      this.masterGain.gain.setValueAtTime(Math.max(0.01, this.masterGain.gain.value * 0.35), ctx.currentTime);
      this.masterGain.gain.linearRampToValueAtTime(this.effectiveGain(), ctx.currentTime + rampSec);
    }

    if (this.playbackMode === 'webaudio_stream' && this.htmlAudio) {
      try {
        if (this.mediaSource && ctx && ctx.state === 'suspended') {
          await ctx.resume().catch(() => {});
        }
        if (!this.mediaSource) {
          this.htmlAudio.volume = Math.max(0, Math.min(1, this.effectiveGain()));
        }
        this.applyAudioRateAndPitch(this.htmlAudio);
        await this.htmlAudio.play();
        if (seq !== this.loadSeq || attemptId !== this.activeAttemptId || this.disposed) return;
        this.isPlaying = true;
        this.lastProgressSec = Number.isFinite(this.htmlAudio.currentTime) ? this.htmlAudio.currentTime : 0;
        this.lastProgressAtMs = Date.now();
        if (this.htmlAudio.readyState >= 2) {
          this.emitBuffering(false);
        }
        this.onPlayStateCallback?.(true);
        this.startProgressTick();
      } catch (err: unknown) {
        const errName = err instanceof Error ? err.name : '';
        if (errName === 'AbortError' || seq !== this.loadSeq || attemptId !== this.activeAttemptId || this.disposed) {
          return;
        }
        logBetaEvent(
          'AUDIO',
          'html_audio_play_rejected',
          {
            trackId: this.currentTrack?.id || null,
            errName,
            error: err,
            sourceLabel: this.activeSourceLabel,
          },
          'warn',
        );
        // If browser blocked autoplay (NotAllowedError), stay paused cleanly on the full stream so 1 tap plays it
        // — NEVER fall back to a 30s preview or duplicate player!
        if (errName === 'NotAllowedError') {
          this.clearAllWatchdogs();
          this.isPlaying = false;
          this.emitBuffering(false);
          if (!this.nativeStreamHandedOff) {
            this.onPlayStateCallback?.(false);
          }
          return;
        }
        // Real decode/network error -> atomically claim failover (preventing duplicate failover with onerror!)
        this.activeAttemptId += 1;
        if (enforceFullLength) {
          await this.failoverNextDirectOrYouTube(true, seq);
        } else if (this.currentHtmlUrl?.startsWith('blob:') && this.currentTrack) {
          void removeOfflineAudioBlob(this.currentTrack.id);
          this.onOfflineCacheInvalidatedCallback?.(this.currentTrack.id);
          this.freshRefetchAttempted = false;
          this.ytdlpTriedForSeq = -1;
          await this.failoverNextDirectOrYouTube(true, seq);
        } else {
          this.handleFullSongUnavailable(seq);
        }
      }
    }
  }

  public async play(): Promise<void> {
    if (!this.currentTrack || this.disposed) return;
    this.nativeStreamHandedOff = false;
    this.enforceSingleActiveEngine();
    this.prepareForUserGesture();

    // If loadTrack is still fetching /api/full-audio, simply mark autoplay desired — NEVER start a duplicate player!
    if (this.isResolvingTrack) {
      this.isPlaying = true;
      this.wantsPlayback = true;
      this.userPaused = false;
      this.ytAutoPlayPending = true;
      return;
    }

    const seq = this.loadSeq;
    const attemptId = this.activeAttemptId;
    this.isPlaying = true;
    this.wantsPlayback = true;
    this.userPaused = false;
    this.ytHiddenPausedTicks = 0;
    this.ytAutoPlayPending = true;

    if (this.playbackMode === 'youtube_full' && this.ytPlayer && this.ytReady) {
      try {
        this.ytPlayer.unMute();
        this.ytPlayer.setVolume(Math.round(this.effectiveGain() * 100));
        this.ytPlayer.playVideo();
        this.startProgressTick();
        this.armYtWatchdog(seq, attemptId);
        return;
      } catch {
        this.activeAttemptId += 1;
        this.advanceYouTubeCandidateOrError(seq);
        return;
      }
    }

    if (this.playbackMode === 'webaudio_stream' && this.htmlAudio && this.htmlAudio.src) {
      await this.playActiveOutput(seq, attemptId, true);
      return;
    }

    // Idle state (e.g. after reload or prior error) -> cleanly resolve and play the current full song
    await this.loadTrack(this.currentTrack, true, this.currentTimeSec);
  }

  /**
   * Pauses WebView outputs after handing playback to Android native widget/headless player.
   * Sets nativeStreamHandedOff so async YouTube/HTML5 pause events never emit onPlayStateCallback(false)
   * and overwrite the active widget snapshot or schedule ACTION_BG_STOP.
   */
  public pauseForNativeHandoff(): void {
    this.nativeStreamHandedOff = true;
    this.pauseInternal(true);
  }

  public pause(): void {
    this.nativeStreamHandedOff = false;
    this.pauseInternal(false);
  }

  private pauseInternal(forNativeHandoff: boolean): void {
    // Cancel any in-flight track resolution so it cannot auto-start after user paused!
    this.loadSeq += 1;
    this.activeAttemptId += 1;
    this.isResolvingTrack = false;
    this.cancelActiveYtDlpResolve(forNativeHandoff ? 'native_handoff_pause' : 'pause');
    this.isPlaying = false;
    this.wantsPlayback = false;
    this.userPaused = !forNativeHandoff;
    this.ytHiddenPausedTicks = 0;
    this.ytAutoPlayPending = false;
    this.emitBuffering(false);
    this.clearAllWatchdogs();
    this.stopProgressTick();

    if (this.ytPlayer && this.ytReady) {
      try {
        this.ytPlayer.pauseVideo();
      } catch {
        /* ignore */
      }
    }
    if (this.htmlAudio && !this.htmlAudio.paused) {
      const audio = this.htmlAudio;
      if (this.masterGain && this.ctx && this.ctx.state === 'running') {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
        this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.085);
        this.pauseFadeTimer = setTimeout(() => {
          this.pauseFadeTimer = null;
          if (!this.isPlaying) {
            try {
              audio.pause();
            } catch {
              /* ignore */
            }
          }
          if (this.masterGain && this.ctx) {
            this.masterGain.gain.setValueAtTime(this.effectiveGain(), this.ctx.currentTime);
          }
        }, 90);
      } else {
        try {
          audio.pause();
        } catch {
          /* ignore */
        }
      }
    }
  }

  public seek(seconds: number): void {
    if (!this.currentTrack) return;
    const maxDur = Math.max(1, this.getDuration() || this.currentTrack.durationSec);
    const clamped = Math.max(0, Math.min(maxDur, seconds));
    this.currentTimeSec = clamped;

    if (this.playbackMode === 'youtube_full') {
      if (this.ytPlayer && this.ytReady) {
        try {
          this.ytPlayer.seekTo(clamped, true);
          this.pendingSeekSec = null;
        } catch {
          this.pendingSeekSec = clamped;
        }
      } else {
        this.pendingSeekSec = clamped;
      }
      return;
    }

    if (
      this.playbackMode === 'webaudio_stream' &&
      this.htmlAudio &&
      Number.isFinite(this.htmlAudio.duration) &&
      this.htmlAudio.duration > 0
    ) {
      this.htmlAudio.currentTime = Math.min(clamped, Math.max(0, this.htmlAudio.duration - 0.25));
    } else {
      this.pendingSeekSec = clamped;
    }
  }

  public getCurrentTime(): number {
    if (this.playbackMode === 'youtube_full' && this.ytPlayer && this.ytReady) {
      try {
        const t = this.ytPlayer.getCurrentTime();
        if (Number.isFinite(t) && t >= 0) {
          this.currentTimeSec = t;
          return t;
        }
      } catch {
        /* ignore */
      }
      return this.currentTimeSec;
    }
    if (this.playbackMode === 'webaudio_stream' && this.htmlAudio && Number.isFinite(this.htmlAudio.currentTime)) {
      return this.htmlAudio.currentTime;
    }
    return this.currentTimeSec;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ytPlayer && this.ytReady) {
      try {
        this.ytPlayer.setVolume(Math.round(this.effectiveGain() * 100));
      } catch {
        /* ignore */
      }
    }
    if (this.htmlAudio && !this.mediaSource) {
      this.htmlAudio.volume = Math.max(0, Math.min(1, this.effectiveGain()));
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.effectiveGain(), this.ctx.currentTime, 0.02);
    }
  }

  public setPlaybackRate(rate: number): void {
    this.playbackRate = Math.max(0.5, Math.min(2, rate));
    if (this.ytPlayer && this.ytReady) {
      try {
        this.ytPlayer.setPlaybackRate(this.playbackRate);
      } catch {
        /* ignore */
      }
    }
    if (this.htmlAudio) this.applyAudioRateAndPitch(this.htmlAudio);
  }

  public setLoudnessNorm(enabled: boolean): void {
    this.loudnessNorm = enabled;
    if (this.ytPlayer && this.ytReady) {
      try {
        this.ytPlayer.setVolume(Math.round(this.effectiveGain() * 100));
      } catch {
        /* ignore */
      }
    }
    if (this.htmlAudio && !this.mediaSource) {
      this.htmlAudio.volume = Math.max(0, Math.min(1, this.effectiveGain()));
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.effectiveGain(), this.ctx.currentTime, 0.04);
    }
  }

  public setSpatialAudio(enabled: boolean): void {
    this.spatialAudio = enabled;
    this.applySpatialAudio();
  }

  public setCrossfadeSec(seconds: number): void {
    this.crossfadeSec = Math.max(0, Math.min(12, Math.round(seconds)));
  }

  public fadeOutAndPause(durationMs = 1200): void {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, durationMs / 3000);
    }
    setTimeout(() => {
      this.pause();
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setValueAtTime(this.effectiveGain(), this.ctx.currentTime);
      }
    }, durationMs);
  }

  public setBatteryDataSaver(enabled: boolean): void {
    this.batteryDataSaver = enabled;
    if (this.htmlAudio) {
      this.htmlAudio.preload =
        enabled || this.qualityMode === 'data_saver' || isConstrainedNetwork(readNetworkSignals())
          ? 'metadata'
          : 'auto';
    }
  }

  public setQualityMode(mode: QualityMode): void {
    this.qualityMode = mode;
    if (this.htmlAudio) {
      this.htmlAudio.preload =
        this.batteryDataSaver || mode === 'data_saver' || isConstrainedNetwork(readNetworkSignals())
          ? 'metadata'
          : 'auto';
    }
    this.applyQualityMode();
  }

  public setEq(bands: EqBands, enabled: boolean): void {
    this.eqBands = bands;
    this.eqEnabled = enabled;
    this.applyEq();
  }

  private effectiveGain(): number {
    return this.loudnessNorm ? Math.min(0.86, this.volume * 0.92 + 0.06) : this.volume;
  }

  /**
   * Returns a single frame-cached, amplitude- and phase-synchronized wave frame
   * shared across Hero Banner, Extended Music Control Page, and Transport Deck.
   */
  public getAudioWaveFrame(barCount = 32): AudioWaveFrame {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (this.cachedWaveFrame && now - this.cachedWaveFrame.ts < 10) {
      const cached = this.cachedWaveFrame.frame;
      return cached.bands.length === barCount
        ? cached
        : { ...cached, bands: resampleBands(cached.bands, barCount) };
    }

    const songTime = this.getCurrentTime();
    let frame: AudioWaveFrame;
    if (!this.isPlaying) {
      // Strictly silent flat baseline when paused/stopped — waves and cats NEVER animate on their own!
      frame = {
        isPlaying: false,
        isLiveAnalyser: false,
        amplitude: 0,
        peak: 0,
        bass: 0,
        mid: 0,
        treble: 0,
        phase: 0,
        songTimeSec: songTime,
        bands: this.zeroBandsBuf,
        waveform: this.zeroWaveformBuf,
      };
    } else if (
      ((this.analyser && this.mediaSource) || this.tapAnalyser) &&
      this.playbackMode === 'webaudio_stream'
    ) {
      const activeAnalyser =
        this.mediaSource && this.analyser ? this.analyser : this.tapAnalyser;
      if (this.ctx && this.ctx.state === 'suspended' && this.tapAnalyser && !document.hidden) {
        void this.ctx.resume().catch(() => {});
      }
      if (this.htmlAudio && !this.mediaSource && !this.tapAnalyser) {
        this.tryAttachPassiveAudioTap(this.htmlAudio);
      }
      activeAnalyser!.getByteFrequencyData(this.freqBins);
      activeAnalyser!.getByteTimeDomainData(this.timeDomainBins);

      const { amplitude, peak } = computeTimeDomainAmplitude(this.timeDomainBins);
      const usableBins = Math.min(this.freqBins.length, 88);
      const bands = this.waveBandsBuf;
      let bassSum = 0;
      let midSum = 0;
      let trebleSum = 0;

      for (let i = 0; i < 32; i++) {
        const binIdx = Math.min(usableBins - 1, Math.floor((i / 32) * usableBins) + 1);
        const nextIdx = Math.min(usableBins - 1, binIdx + 1);
        const avg = ((this.freqBins[binIdx] || 0) + (this.freqBins[nextIdx] || 0)) * 0.5;
        const bandGain = 1 + (i / 32) * 0.38;
        const v = Math.max(0, Math.min(1, (avg / 184) * bandGain));
        bands[i] = v;
        if (i < 8) bassSum += v;
        else if (i < 22) midSum += v;
        else trebleSum += v;
      }

      const bass = bassSum / 8;
      const mid = midSum / 14;
      const treble = trebleSum / 10;
      const liveAmp = Math.max(amplitude, bass * 0.58 + mid * 0.35);

      if (!this.mediaSource && liveAmp < 0.008 && peak < 0.01) {
        this.tapSilentFrames += 1;
      } else {
        this.tapSilentFrames = 0;
      }

      // If passive tap is CORS-tainted / silent on this browser or CDN, fall back seamlessly to beat-clock sync
      if (!this.mediaSource && this.tapSilentFrames > 14) {
        frame = buildClockSyncedWaveFrame({
          isPlaying: true,
          songTimeSec: songTime,
          bpm: this.currentTrack?.bpm,
          barCount: 32,
          waveformCount: 48,
        });
      } else {
        const waveform = this.waveWaveformBuf;
        const wfSrcLen = this.timeDomainBins.length;
        for (let i = 0; i < 48; i++) {
          const srcIdx = Math.min(wfSrcLen - 1, Math.floor((i / 48) * wfSrcLen));
          waveform[i] = ((this.timeDomainBins[srcIdx] ?? 128) - 128) / 128;
        }
        const bpm = this.currentTrack?.bpm && this.currentTrack.bpm > 60 ? this.currentTrack.bpm : 114;
        frame = {
          isPlaying: true,
          isLiveAnalyser: true,
          amplitude: liveAmp,
          peak: Math.max(peak, liveAmp),
          bass,
          mid,
          treble,
          phase: ((songTime * bpm) / 60) * Math.PI * 2,
          songTimeSec: songTime,
          bands,
          waveform,
        };
      }
    } else {
      // Attempt lazy passive tap attachment once AudioContext exists
      if (this.playbackMode === 'webaudio_stream' && this.htmlAudio && !this.mediaSource && !this.tapAnalyser && this.ctx) {
        this.tryAttachPassiveAudioTap(this.htmlAudio);
      }
      // Cross-origin YouTube IFrame / unsupported browser fallback (song-clock synced)
      frame = buildClockSyncedWaveFrame({
        isPlaying: true,
        songTimeSec: songTime,
        bpm: this.currentTrack?.bpm,
        barCount: 32,
        waveformCount: 48,
      });
    }

    this.cachedWaveFrame = { ts: now, frame };
    return frame.bands.length === barCount
      ? frame
      : { ...frame, bands: resampleBands(frame.bands, barCount) };
  }

  public getSpectrumLevels(barCount = 14): number[] {
    return this.getAudioWaveFrame(barCount).bands;
  }

  public dispose(): void {
    this.disposed = true;
    activeEngineRegistry.delete(this);
    this.loadSeq += 1;
    this.activeAttemptId += 1;
    this.isResolvingTrack = false;
    this.nativeStreamHandedOff = false;
    this.cancelActiveYtDlpResolve('dispose');
    this.stopAllOutputs(true);
    this.currentTrack = null;
    this.currentTimeSec = 0;
    if (this.ytPlayer) {
      try {
        this.ytPlayer.destroy();
      } catch {
        /* ignore */
      }
      this.ytPlayer = null;
      this.ytReady = false;
    }
    if (this.ytHostEl) {
      this.ytHostEl.remove();
      this.ytHostEl = null;
    }
    if (this.htmlAudio && this.htmlAudio.parentElement) {
      this.htmlAudio.parentElement.removeChild(this.htmlAudio);
    }
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
    if (this.tapStreamSource) {
      try {
        this.tapStreamSource.disconnect();
      } catch {
        /* ignore */
      }
      this.tapStreamSource = null;
    }
    this.tapAnalyser = null;
    this.tapAttachedTo = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  private applyQualityMode(): void {
    if (!this.saverFilter || !this.ctx) return;
    const cutoff =
      this.qualityMode === 'data_saver'
        ? 11500
        : this.qualityMode === 'high_320'
          ? 17500
          : this.qualityMode === 'lossless_16'
            ? 20000
            : 22000;
    this.saverFilter.frequency.setTargetAtTime(cutoff, this.ctx.currentTime, 0.04);
    if (this.clarityShelf) {
      const airBoostDb = this.qualityMode === 'original' ? 1.4 : this.qualityMode === 'lossless_16' ? 0.5 : 0;
      this.clarityShelf.gain.setTargetAtTime(airBoostDb, this.ctx.currentTime, 0.04);
    }
    if (this.compressor) {
      this.compressor.threshold.setTargetAtTime(this.loudnessNorm ? -15 : -8, this.ctx.currentTime, 0.04);
      this.compressor.ratio.setTargetAtTime(this.loudnessNorm ? 4.2 : 2.8, this.ctx.currentTime, 0.04);
    }
  }

  private applySpatialAudio(): void {
    if (!this.spatialWetGain || !this.ctx) return;
    this.spatialWetGain.gain.setTargetAtTime(this.spatialAudio ? 0.22 : 0, this.ctx.currentTime, 0.04);
  }

  private applyEq(): void {
    if (!this.ctx || this.eqNodes.length < 5) return;
    const gains = this.eqEnabled
      ? [this.eqBands.sub, this.eqBands.low, this.eqBands.mid, this.eqBands.presence, this.eqBands.air]
      : [0, 0, 0, 0, 0];
    gains.forEach((db, idx) => this.eqNodes[idx].gain.setTargetAtTime(db, this.ctx!.currentTime, 0.03));
  }

  private startProgressTick(): void {
    this.stopProgressTick();
    this.lastProgressAtMs = Date.now();
    let lastPosStatePushMs = 0;
    this.tickTimer = setInterval(() => {
      if (!this.isPlaying || !this.currentTrack || this.disposed) return;
      const nowMs = Date.now();
      let pausedFlag = false;

      if (this.playbackMode === 'youtube_full' && this.ytPlayer && this.ytReady) {
        try {
          const t = this.ytPlayer.getCurrentTime();
          const st = this.ytPlayer.getPlayerState();
          pausedFlag = st === 2;
          if (Number.isFinite(t) && t >= 0) this.currentTimeSec = t;
          const dur = this.ytPlayer.getDuration();
          if (Number.isFinite(dur) && dur >= 65 && Math.abs(dur - this.ytDurationSec) > 2) {
            this.ytDurationSec = Math.round(dur);
            this.onDurationCallback?.(this.ytDurationSec);
          }
          if (st === 1 && this.currentTimeSec > this.lastProgressSec + 0.05) {
            this.lastProgressSec = this.currentTimeSec;
            this.lastProgressAtMs = nowMs;
            this.ytNudgeAttempted = false;
            this.emitBuffering(false);
          } else if (
            shouldTriggerMidStreamRecovery({
              isPlaying: this.isPlaying,
              isResolving: this.isResolvingTrack,
              paused: pausedFlag,
              currentTimeSec: this.currentTimeSec,
              lastProgressSec: this.lastProgressSec,
              lastProgressAtMs: this.lastProgressAtMs,
              nowMs,
              stallThresholdMs: 6000,
              documentHidden: typeof document !== 'undefined' && document.hidden,
            })
          ) {
            if (!this.ytNudgeAttempted) {
              this.ytNudgeAttempted = true;
              this.lastProgressAtMs = nowMs;
              this.ytPlayer.seekTo(Math.max(0, this.currentTimeSec), true);
              this.ytPlayer.playVideo();
            } else {
              this.pendingSeekSec = this.currentTimeSec;
              this.activeAttemptId += 1;
              this.advanceYouTubeCandidateOrError(this.loadSeq);
              return;
            }
          }
        } catch {
          /* ignore */
        }
      } else if (this.playbackMode === 'webaudio_stream' && this.htmlAudio) {
        const el = this.htmlAudio;
        pausedFlag = el.paused;
        this.currentTimeSec = Number.isFinite(el.currentTime) ? el.currentTime : this.currentTimeSec;

        if (!el.paused && this.currentTimeSec > this.lastProgressSec + 0.05) {
          this.lastProgressSec = this.currentTimeSec;
          this.lastProgressAtMs = nowMs;
          if (this.inPlaceRetryCount > 0) this.inPlaceRetryCount = 0;
          this.emitBuffering(false);
        } else if (
          shouldTriggerMidStreamRecovery({
            isPlaying: this.isPlaying,
            isResolving: this.isResolvingTrack,
            paused: pausedFlag,
            currentTimeSec: this.currentTimeSec,
            lastProgressSec: this.lastProgressSec,
            lastProgressAtMs: this.lastProgressAtMs,
            nowMs,
            stallThresholdMs: this.qualityMode === 'data_saver' ? 10500 : 7500,
            documentHidden: typeof document !== 'undefined' && document.hidden,
            hasMediaError: Boolean(el.error || el.networkState === 3),
          })
        ) {
          const resumeAt = Math.max(this.lastProgressSec, this.currentTimeSec);
          this.pendingSeekSec = resumeAt;
          this.lastProgressAtMs = nowMs;
          const seq = this.loadSeq;
          this.activeAttemptId += 1;
          if (this.inPlaceRetryCount < 2 && this.currentHtmlUrl && !this.currentHtmlUrl.startsWith('blob:')) {
            void this.attemptInPlaceHtmlReconnect(resumeAt, seq);
          } else {
            void this.failoverNextDirectOrYouTube(true, seq);
          }
          return;
        }
      }

      if (
        this.backgroundRunning &&
        nowMs - lastPosStatePushMs >= 5000 &&
        typeof navigator !== 'undefined' &&
        'mediaSession' in navigator &&
        typeof navigator.mediaSession.setPositionState === 'function'
      ) {
        lastPosStatePushMs = nowMs;
        const dur = this.getDuration();
        if (dur > 1 && this.currentTimeSec >= 0 && this.currentTimeSec <= dur) {
          try {
            navigator.mediaSession.setPositionState({
              duration: dur,
              playbackRate: this.playbackRate,
              position: this.currentTimeSec,
            });
          } catch {
            /* ignore unsupported platforms */
          }
        }
      }
    }, 500);
  }

  private stopProgressTick(): void {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }
}
