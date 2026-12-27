import type { Track } from './types';

interface WakeLockSentinelLike {
  release: () => Promise<void>;
  addEventListener?: (type: 'release', listener: () => void) => void;
}

interface AndroidBackgroundBridge {
  syncPlayback?: (
    enabled: boolean,
    isPlaying: boolean,
    title: string,
    artist: string,
    album: string,
  ) => void;
  syncPlaybackWithStream?: (
    enabled: boolean,
    isPlaying: boolean,
    trackId: string,
    title: string,
    artist: string,
    album: string,
    streamUrl: string,
    positionMs: number,
  ) => void;
  updateStreamPosition?: (trackId: string, streamUrl: string, positionMs: number) => void;
}

interface DesktopBackgroundBridge {
  setBackgroundState?: (payload: {
    enabled: boolean;
    isPlaying: boolean;
    trackTitle?: string | null;
    trackArtist?: string | null;
  }) => Promise<boolean>;
}

/**
 * Pure decision helper: determines whether a pause event from HTMLAudioElement or YouTube IFrame
 * was an involuntary OS/window-hide/occlusion pause that the background daemon must immediately recover,
 * vs. an intentional user pause or natural track end.
 */
export function shouldAutoRecoverBackgroundPause(params: {
  backgroundRunning: boolean;
  wantsPlayback: boolean;
  userPaused: boolean;
  ended?: boolean;
  isResolving?: boolean;
}): boolean {
  if (!params.backgroundRunning) return false;
  if (!params.wantsPlayback || params.userPaused) return false;
  if (params.ended || params.isResolving) return false;
  return true;
}

/**
 * Pure decision helper: determines whether the secondary silent keep-alive <audio> element
 * should play. On Android native WebView (handled by KovaMediaPlaybackService) and mobile browsers
 * (strict single-stream audio focus), playing a second concurrent <audio> element steals audio focus
 * from the primary song and auto-pauses playback. On desktop browsers/Electron, only activate it
 * while the window/tab is actually hidden in the background.
 */
export function shouldUseSilentKeepAliveAudio(params: {
  hasNativeAndroidBridge: boolean;
  isMobileUa: boolean;
  documentHidden: boolean;
}): boolean {
  if (params.hasNativeAndroidBridge || params.isMobileUa) return false;
  return params.documentHidden;
}

/**
 * Generates a real 2-second silent 8kHz 8-bit mono PCM WAV Blob URL.
 * Unlike 1-sample data URIs (which browsers drop or throttle immediately),
 * a multi-second valid WAV keeps OS Media Session & background audio focus alive
 * seamlessly across track boundaries on web, PWA, mobile, and Electron.
 */
export function buildSilentKeepAliveWavBytes(durationSec = 2, sampleRate = 8000): Uint8Array {
  const numSamples = Math.max(8000, Math.round(durationSec * sampleRate));
  const buffer = new ArrayBuffer(44 + numSamples);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true); // byte rate (8-bit mono)
  view.setUint16(32, 1, true); // block align
  view.setUint16(34, 8, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, numSamples, true);

  // 8-bit unsigned PCM silence = 128
  const bytes = new Uint8Array(buffer);
  bytes.fill(128, 44);
  return bytes;
}

/**
 * Keeps KOVA audio playing smoothly in the background across Web, PWA, Mobile (Android Capacitor) & Electron:
 * - Synthesizes a valid 2-second silent PCM WAV anchor for hidden desktop sessions so track gaps never drop focus
 * - Runs an unthrottled Blob Web Worker heartbeat while playing so background playback & queue transitions never freeze
 * - Fires immediate + staggered recovery bursts on hide/blur transitions to counter delayed YouTube/OS pauses
 * - Syncs playback state to Electron main (tray + powerSaveBlocker), Android KovaMediaPlaybackService, & PWA Service Worker
 */
export class KovaBackgroundDaemon {
  private wakeLock: WakeLockSentinelLike | null = null;
  private keepAliveAudio: HTMLAudioElement | null = null;
  private keepAliveBlobUrl: string | null = null;
  private heartbeatWorker: Worker | null = null;
  private heartbeatInterval: ReturnType<typeof setInterval> | null = null;
  private heartbeatBlobUrl: string | null = null;
  private recoveryBurstTimers: ReturnType<typeof setTimeout>[] = [];
  private androidStopTimer: ReturnType<typeof setTimeout> | null = null;
  private workerStopTimer: ReturnType<typeof setTimeout> | null = null;
  private onHeartbeatTick: (() => void) | null = null;
  private onForegroundResume: (() => void) | null = null;
  private enabled = true;
  private isPlaying = false;
  private handedOffToNative = false;
  private handedOffTrackId: string | null = null;
  private lastTrack: Track | null = null;
  private lastStreamUrl: string | null = null;
  private lastPositionSec = 0;
  private lastPositionSyncAtMs = 0;
  private lastPlaybackRate = 1;
  private hasSyncedPlayingToAndroid = false;
  private lastAndroidSyncSig = '';
  private boundVisibilityHandler: (() => void) | null = null;
  private boundBlurHandler: (() => void) | null = null;
  private boundPageHideHandler: (() => void) | null = null;
  private boundFreezeHandler: (() => void) | null = null;
  private keepAliveUnlocked = false;

  constructor(onHeartbeatTick?: () => void, onForegroundResume?: () => void) {
    this.onHeartbeatTick = onHeartbeatTick ?? null;
    this.onForegroundResume = onForegroundResume ?? null;
    if (typeof document !== 'undefined') {
      this.boundVisibilityHandler = () => {
        if (!this.enabled) return;
        const wasHandedOff = this.handedOffToNative;
        if (document.visibilityState === 'visible' && wasHandedOff) {
          const androidBg = (window as unknown as {
            KovaAndroidBackground?: AndroidBackgroundBridge & { getWidgetPlaybackSnapshot?: () => string };
          }).KovaAndroidBackground;
          if (androidBg?.getWidgetPlaybackSnapshot) {
            try {
              const raw = androidBg.getWidgetPlaybackSnapshot();
              const parsed = raw ? (JSON.parse(raw) as { headlessActive?: boolean }) : null;
              if (parsed && parsed.headlessActive === false) {
                this.clearNativeHandoff();
              }
            } catch {
              /* wait for explicit kova-bg-foreground */
            }
          } else {
            this.clearNativeHandoff();
          }
        }
        const activeOrTransitioning =
          this.isPlaying || wasHandedOff || Boolean(this.androidStopTimer || this.workerStopTimer);
        if (!activeOrTransitioning) return;
        if (document.visibilityState === 'visible') {
          this.clearRecoveryBurst();
          this.stopKeepAlive();
          this.onForegroundResume?.();
          if (this.isPlaying) {
            void this.requestWakeLock();
          }
        } else {
          if (this.handedOffToNative) return;
          this.syncNativeBridges();
          this.syncKeepAliveForEnvironment();
          this.startWorkerHeartbeat();
          this.onHeartbeatTick?.();
          this.scheduleRecoveryBurst();
        }
      };
      document.addEventListener('visibilitychange', this.boundVisibilityHandler);

      this.boundFreezeHandler = () => {
        if (!this.enabled || this.handedOffToNative || !(this.isPlaying || this.androidStopTimer || this.workerStopTimer)) return;
        this.syncNativeBridges();
        this.syncKeepAliveForEnvironment();
        this.startWorkerHeartbeat();
        this.onHeartbeatTick?.();
        this.scheduleRecoveryBurst();
      };
      document.addEventListener('freeze', this.boundFreezeHandler as EventListener);
    }
    if (typeof window !== 'undefined') {
      this.boundBlurHandler = () => {
        if (!this.enabled || !this.isPlaying || this.handedOffToNative) return;
        // On Android/mobile WebViews, visibilitychange/onPause already handle app backgrounding;
        // firing extra blur recovery bursts only interrupts active streams.
        const androidBg = (window as unknown as { KovaAndroidBackground?: AndroidBackgroundBridge })
          .KovaAndroidBackground;
        const hasNativeAndroidBridge = Boolean(
          androidBg?.syncPlayback || androidBg?.syncPlaybackWithStream,
        );
        const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
        if (hasNativeAndroidBridge || /Android|iPhone|iPad|iPod|Mobile|wv|Capacitor/i.test(ua)) {
          return;
        }
        this.syncKeepAliveForEnvironment();
        this.startWorkerHeartbeat();
        this.onHeartbeatTick?.();
        this.scheduleRecoveryBurst();
      };
      window.addEventListener('blur', this.boundBlurHandler);

      this.boundPageHideHandler = () => {
        if (!this.enabled || this.handedOffToNative || !(this.isPlaying || this.androidStopTimer || this.workerStopTimer)) return;
        this.syncNativeBridges();
        this.syncKeepAliveForEnvironment();
        this.startWorkerHeartbeat();
        this.onHeartbeatTick?.();
        this.scheduleRecoveryBurst();
      };
      window.addEventListener('pagehide', this.boundPageHideHandler);
    }
    this.syncNativeBridges();
  }

  /**
   * Call synchronously inside a click/tap handler so the desktop silent keep-alive
   * <audio> element is unlocked under autoplay policies before the tab/window hides.
   */
  public prepareForUserGesture(optimisticTrack?: Track | null) {
    if (typeof window === 'undefined' || typeof document === 'undefined' || !this.enabled) return;
    if (optimisticTrack !== undefined) {
      if ((optimisticTrack?.id ?? null) !== (this.lastTrack?.id ?? null)) {
        this.lastStreamUrl = null;
      }
      if (!this.handedOffToNative) {
        this.lastTrack = optimisticTrack;
        this.isPlaying = true;
        this.syncNativeBridges();
      }
    }
    if (this.keepAliveUnlocked) return;
    const androidBg = (window as unknown as { KovaAndroidBackground?: AndroidBackgroundBridge })
      .KovaAndroidBackground;
    const hasNativeAndroidBridge = Boolean(
      androidBg?.syncPlayback || androidBg?.syncPlaybackWithStream,
    );
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
    const isMobileUa = /Android|iPhone|iPad|iPod|Mobile|wv|Capacitor/i.test(ua);
    if (hasNativeAndroidBridge || isMobileUa) return;

    this.keepAliveUnlocked = true;
    try {
      this.ensureKeepAliveElement();
      if (this.keepAliveAudio && this.keepAliveAudio.paused) {
        const p = this.keepAliveAudio.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (document.visibilityState === 'visible') {
              this.stopKeepAlive();
            }
          }).catch(() => {
            this.keepAliveUnlocked = false;
          });
        }
      }
    } catch {
      this.keepAliveUnlocked = false;
    }
  }

  public setEnabled(next: boolean) {
    this.enabled = next;
    this.syncNativeBridges(!next);
    if (!next) {
      this.clearRecoveryBurst();
      this.stopKeepAlive();
      this.stopWorkerHeartbeat();
      void this.releaseWakeLock();
    } else if (this.isPlaying && !this.handedOffToNative) {
      this.syncKeepAliveForEnvironment();
      this.startWorkerHeartbeat();
      void this.requestWakeLock();
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public cancelPendingAndroidStop(): void {
    if (this.androidStopTimer) {
      clearTimeout(this.androidStopTimer);
      this.androidStopTimer = null;
    }
  }

  public markHandedOffToNative(trackId?: string | null): void {
    this.cancelPendingAndroidStop();
    this.handedOffToNative = true;
    this.handedOffTrackId = trackId ?? this.lastTrack?.id ?? null;
    this.clearRecoveryBurst();
    this.stopKeepAlive();
    if (this.workerStopTimer) {
      clearTimeout(this.workerStopTimer);
      this.workerStopTimer = null;
    }
    this.stopWorkerHeartbeat();
    void this.releaseWakeLock();
  }

  public clearNativeHandoff(): void {
    this.handedOffToNative = false;
    this.handedOffTrackId = null;
  }

  public isHandedOffToNative(): boolean {
    return this.handedOffToNative;
  }

  public getLastStreamUrl(): string | null {
    return this.lastStreamUrl;
  }

  public async onPlaybackStateChange(
    isPlaying: boolean,
    track: Track | null,
    currentTime: number,
    playbackRate = 1,
    streamUrl?: string | null,
  ) {
    if (typeof window === 'undefined') return;
    if (this.handedOffToNative) {
      // Keep native Android headless/widget playback undisturbed until foreground takeover or explicit stop.
      this.cancelPendingAndroidStop();
      this.clearRecoveryBurst();
      this.stopKeepAlive();
      if (this.workerStopTimer) {
        clearTimeout(this.workerStopTimer);
        this.workerStopTimer = null;
      }
      this.stopWorkerHeartbeat();
      await this.releaseWakeLock();
      return;
    }

    const prevTrackId = this.lastTrack?.id ?? null;
    const nextTrackId = track?.id ?? null;
    this.isPlaying = isPlaying;
    this.lastTrack = track;
    if (streamUrl !== undefined) {
      this.lastStreamUrl = streamUrl && streamUrl.startsWith('https://') ? streamUrl : null;
    } else if (nextTrackId !== prevTrackId) {
      this.lastStreamUrl = null;
    }
    this.lastPositionSec = Number.isFinite(currentTime) && currentTime >= 0 ? currentTime : 0;
    this.lastPlaybackRate = playbackRate;

    this.syncNativeBridges();

    if (isPlaying && this.enabled) {
      if (this.workerStopTimer) {
        clearTimeout(this.workerStopTimer);
        this.workerStopTimer = null;
      }
      this.syncKeepAliveForEnvironment();
      this.startWorkerHeartbeat();
      await this.requestWakeLock();
    } else if (!this.enabled) {
      this.clearRecoveryBurst();
      this.stopKeepAlive();
      this.stopWorkerHeartbeat();
      await this.releaseWakeLock();
    } else {
      // Debounce stopping heartbeat on pause so track transitions & buffering in background never stall
      this.clearRecoveryBurst();
      this.stopKeepAlive();
      if (!this.workerStopTimer) {
        this.workerStopTimer = setTimeout(() => {
          this.workerStopTimer = null;
          if (!this.isPlaying && typeof document !== 'undefined' && document.visibilityState !== 'hidden') {
            this.stopWorkerHeartbeat();
          }
        }, 3200);
      }
      await this.releaseWakeLock();
    }

    // Update lockscreen / OS Media Session API
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      } catch {
        // ignore unsupported playbackState setter
      }
      if (track) {
        try {
          const validArtwork =
            track.coverUrl && /^https?:\/\//i.test(track.coverUrl)
              ? [
                  { src: track.coverUrl, sizes: '256x256', type: 'image/jpeg' },
                  { src: track.coverUrl, sizes: '512x512', type: 'image/jpeg' },
                ]
              : undefined;
          navigator.mediaSession.metadata = new MediaMetadata({
            title: track.title,
            artist: track.artist,
            album: `${track.album} · KOVA ${track.codec}`,
            ...(validArtwork ? { artwork: validArtwork } : {}),
          });
        } catch {
          // Ignore unsupported MediaMetadata constructor or artwork errors
        }
        try {
          if ('setPositionState' in navigator.mediaSession && track.durationSec > 0) {
            navigator.mediaSession.setPositionState({
              duration: track.durationSec,
              playbackRate,
              position: Math.max(0, Math.min(track.durationSec, currentTime)),
            });
          }
        } catch {
          // Ignore unsupported setPositionState errors
        }
      }
    }

    // Notify Service Worker for PWA background session awareness
    try {
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({
          type: 'KOVA_BG_PLAYBACK',
          isPlaying,
          backgroundEnabled: this.enabled,
          trackTitle: track?.title || null,
          trackArtist: track?.artist || null,
        });
      }
    } catch {
      // ignore SW postMessage failure
    }
  }

  private clearRecoveryBurst() {
    for (const timer of this.recoveryBurstTimers) {
      clearTimeout(timer);
    }
    this.recoveryBurstTimers = [];
  }

  private scheduleRecoveryBurst() {
    this.clearRecoveryBurst();
    if (this.handedOffToNative) return;
    const delays = [140, 420, 950];
    for (const ms of delays) {
      const id = setTimeout(() => {
        if (this.enabled && this.isPlaying && !this.handedOffToNative) {
          this.onHeartbeatTick?.();
        }
      }, ms);
      this.recoveryBurstTimers.push(id);
    }
  }

  private syncNativeBridges(immediateStop = false) {
    this.syncDesktopNativeState();
    this.syncAndroidNativeState(immediateStop);
  }

  private syncDesktopNativeState() {
    if (typeof window === 'undefined') return;
    try {
      const desktop = (window as unknown as { kovaDesktop?: DesktopBackgroundBridge }).kovaDesktop;
      if (desktop?.setBackgroundState) {
        void desktop
          .setBackgroundState({
            enabled: this.enabled,
            isPlaying: this.isPlaying,
            trackTitle: this.lastTrack?.title ?? null,
            trackArtist: this.lastTrack?.artist ?? null,
          })
          .catch(() => {});
      }
    } catch {
      /* ignore non-electron */
    }
  }

  private syncAndroidNativeState(immediateStop = false) {
    if (immediateStop && this.handedOffToNative) {
      this.clearNativeHandoff();
    }
    if (typeof window === 'undefined') return;
    try {
      const androidBg = (window as unknown as { KovaAndroidBackground?: AndroidBackgroundBridge })
        .KovaAndroidBackground;
      if (!androidBg?.syncPlayback && !androidBg?.syncPlaybackWithStream) return;

      if (this.handedOffToNative && !immediateStop) {
        this.cancelPendingAndroidStop();
        return;
      }

      const pushSync = (enabled: boolean, playing: boolean, title: string, artist: string, album: string) => {
        if (androidBg.syncPlaybackWithStream) {
          androidBg.syncPlaybackWithStream(
            enabled,
            playing,
            (this.lastTrack?.id || '').slice(0, 140),
            title,
            artist,
            album,
            this.lastStreamUrl || '',
            Math.max(0, Math.round(this.lastPositionSec * 1000)),
          );
        } else {
          androidBg.syncPlayback?.(enabled, playing, title, artist, album);
        }
      };

      if (this.enabled && this.isPlaying) {
        this.cancelPendingAndroidStop();
        const sig = `1|1|${this.lastTrack?.id || ''}|${this.lastStreamUrl || ''}`;
        if (!immediateStop && sig === this.lastAndroidSyncSig) {
          return;
        }
        this.hasSyncedPlayingToAndroid = true;
        this.lastAndroidSyncSig = sig;
        pushSync(
          true,
          true,
          (this.lastTrack?.title || 'KOVA Audio').slice(0, 140),
          (this.lastTrack?.artist || 'Streaming').slice(0, 140),
          (this.lastTrack?.album || 'KOVA Studio').slice(0, 140),
        );
        return;
      }

      if (!this.enabled || immediateStop) {
        this.cancelPendingAndroidStop();
        // Never spam ACTION_BG_STOP on cold boot before any playing state was ever sent.
        if (!this.hasSyncedPlayingToAndroid && !immediateStop) {
          return;
        }
        const sig = `${this.enabled ? '1' : '0'}|0|${this.lastTrack?.id || ''}`;
        if (!immediateStop && sig === this.lastAndroidSyncSig) {
          return;
        }
        this.hasSyncedPlayingToAndroid = false;
        this.lastAndroidSyncSig = sig;
        pushSync(
          this.enabled,
          false,
          (this.lastTrack?.title || '').slice(0, 140),
          (this.lastTrack?.artist || '').slice(0, 140),
          (this.lastTrack?.album || 'KOVA Studio').slice(0, 140),
        );
        return;
      }

      // Cold boot paused state: don't schedule ACTION_BG_STOP if we never started the service.
      if (!this.hasSyncedPlayingToAndroid) {
        return;
      }

      // Debounce stopping KovaMediaPlaybackService so transient buffering/track switches don't kill background audio
      if (!this.androidStopTimer) {
        this.androidStopTimer = setTimeout(() => {
          this.androidStopTimer = null;
          if ((this.enabled && this.isPlaying) || this.handedOffToNative || !this.hasSyncedPlayingToAndroid) return;
          this.hasSyncedPlayingToAndroid = false;
          this.lastAndroidSyncSig = `${this.enabled ? '1' : '0'}|0|${this.lastTrack?.id || ''}`;
          try {
            const bridge = (window as unknown as { KovaAndroidBackground?: AndroidBackgroundBridge })
              .KovaAndroidBackground;
            if (bridge?.syncPlaybackWithStream) {
              bridge.syncPlaybackWithStream(
                this.enabled,
                false,
                (this.lastTrack?.id || '').slice(0, 140),
                (this.lastTrack?.title || '').slice(0, 140),
                (this.lastTrack?.artist || '').slice(0, 140),
                (this.lastTrack?.album || 'KOVA Studio').slice(0, 140),
                this.lastStreamUrl || '',
                Math.max(0, Math.round(this.lastPositionSec * 1000)),
              );
            } else {
              bridge?.syncPlayback?.(
                this.enabled,
                false,
                (this.lastTrack?.title || '').slice(0, 140),
                (this.lastTrack?.artist || '').slice(0, 140),
                (this.lastTrack?.album || 'KOVA Studio').slice(0, 140),
              );
            }
          } catch {
            /* ignore non-android */
          }
        }, 3000);
      }
    } catch {
      /* ignore non-android */
    }
  }

  public syncStreamPosition(streamUrl: string | null | undefined, positionSec: number, force = false) {
    if (typeof window === 'undefined' || !this.enabled || !this.isPlaying || this.handedOffToNative) return;
    const cleanUrl = streamUrl && streamUrl.startsWith('https://') ? streamUrl : null;
    const urlChanged = Boolean(cleanUrl && cleanUrl !== this.lastStreamUrl);
    if (cleanUrl) {
      this.lastStreamUrl = cleanUrl;
    }
    const prevPos = this.lastPositionSec;
    if (Number.isFinite(positionSec) && positionSec >= 0) {
      this.lastPositionSec = positionSec;
    }
    const nowMs = Date.now();
    const firstMeaningfulTick = this.lastPositionSec >= 1 && (prevPos < 1 || this.lastPositionSyncAtMs === 0);
    if (!force && !urlChanged && !firstMeaningfulTick && nowMs - this.lastPositionSyncAtMs < 3_500) return;
    this.lastPositionSyncAtMs = nowMs;

    try {
      const androidBg = (window as unknown as { KovaAndroidBackground?: AndroidBackgroundBridge })
        .KovaAndroidBackground;
      if (androidBg?.updateStreamPosition) {
        androidBg.updateStreamPosition(
          (this.lastTrack?.id || '').slice(0, 140),
          this.lastStreamUrl || '',
          Math.max(0, Math.round(this.lastPositionSec * 1000)),
        );
        return;
      }
      if (urlChanged) {
        this.syncAndroidNativeState(false);
      }
    } catch {
      /* ignore non-android */
    }
  }

  private syncKeepAliveForEnvironment() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const androidBg = (window as unknown as { KovaAndroidBackground?: AndroidBackgroundBridge })
      .KovaAndroidBackground;
    const hasNativeAndroidBridge = Boolean(
      androidBg?.syncPlayback || androidBg?.syncPlaybackWithStream,
    );
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
    const isMobileUa = /Android|iPhone|iPad|iPod|Mobile|wv|Capacitor/i.test(ua);
    const documentHidden = document.visibilityState === 'hidden';

    if (
      shouldUseSilentKeepAliveAudio({
        hasNativeAndroidBridge,
        isMobileUa,
        documentHidden,
      })
    ) {
      this.startKeepAlive();
    } else {
      this.stopKeepAlive();
    }
  }

  private ensureKeepAliveElement() {
    if (typeof window === 'undefined' || this.keepAliveAudio) return;
    try {
      const bytes = buildSilentKeepAliveWavBytes(2, 8000);
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'audio/wav' });
      this.keepAliveBlobUrl = URL.createObjectURL(blob);
      const el = new Audio(this.keepAliveBlobUrl);
      el.loop = true;
      el.volume = 0.001;
      el.setAttribute('playsinline', 'true');
      this.keepAliveAudio = el;
    } catch {
      /* ignore */
    }
  }

  private startKeepAlive() {
    if (typeof window === 'undefined') return;
    this.ensureKeepAliveElement();
    if (this.keepAliveAudio && this.keepAliveAudio.paused) {
      void this.keepAliveAudio.play().catch(() => undefined);
    }
  }

  private stopKeepAlive() {
    if (this.keepAliveAudio && !this.keepAliveAudio.paused) {
      this.keepAliveAudio.pause();
    }
  }

  private startWorkerHeartbeat() {
    if (typeof window === 'undefined' || this.heartbeatWorker || this.heartbeatInterval) return;
    const tick = () => {
      if (this.enabled && (this.isPlaying || this.workerStopTimer)) {
        if (this.isPlaying && typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
          try {
            if (navigator.mediaSession.playbackState !== 'playing') {
              navigator.mediaSession.playbackState = 'playing';
            }
          } catch {
            // ignore unsupported playbackState setter
          }
        }
        this.onHeartbeatTick?.();
      }
    };
    if (typeof Worker !== 'undefined') {
      try {
        const code = `let t = setInterval(() => postMessage('tick'), 2500); self.onmessage = (e) => { if (e.data === 'stop') { clearInterval(t); close(); } };`;
        const blob = new Blob([code], { type: 'application/javascript' });
        this.heartbeatBlobUrl = URL.createObjectURL(blob);
        const worker = new Worker(this.heartbeatBlobUrl);
        worker.onmessage = tick;
        this.heartbeatWorker = worker;
        return;
      } catch {
        if (this.heartbeatBlobUrl) {
          try {
            URL.revokeObjectURL(this.heartbeatBlobUrl);
          } catch {
            /* ignore */
          }
          this.heartbeatBlobUrl = null;
        }
        /* fall back to setInterval in restricted CSP/WebView environments */
      }
    }
    this.heartbeatInterval = setInterval(tick, 2500);
  }

  private stopWorkerHeartbeat() {
    if (this.workerStopTimer) {
      clearTimeout(this.workerStopTimer);
      this.workerStopTimer = null;
    }
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    if (this.heartbeatWorker) {
      try {
        this.heartbeatWorker.postMessage('stop');
        this.heartbeatWorker.terminate();
      } catch {
        /* ignore */
      }
      this.heartbeatWorker = null;
    }
    if (this.heartbeatBlobUrl) {
      URL.revokeObjectURL(this.heartbeatBlobUrl);
      this.heartbeatBlobUrl = null;
    }
  }

  private async requestWakeLock() {
    // Never hold a screen wake lock on mobile/Android audio playback; native PARTIAL_WAKE_LOCK keeps CPU awake with screen off.
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
    const androidBg = (window as unknown as { KovaAndroidBackground?: AndroidBackgroundBridge })
      .KovaAndroidBackground;
    const hasNativeAndroidBridge = Boolean(
      androidBg?.syncPlayback || androidBg?.syncPlaybackWithStream,
    );
    const ua = navigator.userAgent || '';
    if (hasNativeAndroidBridge || /Android|iPhone|iPad|iPod|Mobile|wv|Capacitor/i.test(ua)) {
      return;
    }
    try {
      const nav = navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<WakeLockSentinelLike> } };
      if (nav.wakeLock && !this.wakeLock && document.visibilityState === 'visible') {
        const sentinel = await nav.wakeLock.request('screen');
        sentinel.addEventListener?.('release', () => {
          if (this.wakeLock === sentinel) {
            this.wakeLock = null;
          }
        });
        this.wakeLock = sentinel;
      }
    } catch {
      // Wake Lock not available or tab hidden
    }
  }

  private async releaseWakeLock() {
    if (this.wakeLock) {
      try {
        await this.wakeLock.release();
      } catch {
        // ignore
      }
      this.wakeLock = null;
    }
  }

  public dispose() {
    this.clearRecoveryBurst();
    if (typeof document !== 'undefined' && this.boundVisibilityHandler) {
      document.removeEventListener('visibilitychange', this.boundVisibilityHandler);
      this.boundVisibilityHandler = null;
    }
    if (typeof document !== 'undefined' && this.boundFreezeHandler) {
      document.removeEventListener('freeze', this.boundFreezeHandler as EventListener);
      this.boundFreezeHandler = null;
    }
    if (typeof window !== 'undefined' && this.boundBlurHandler) {
      window.removeEventListener('blur', this.boundBlurHandler);
      this.boundBlurHandler = null;
    }
    if (typeof window !== 'undefined' && this.boundPageHideHandler) {
      window.removeEventListener('pagehide', this.boundPageHideHandler);
      this.boundPageHideHandler = null;
    }
    const hasNativeAndroidBridge =
      typeof window !== 'undefined' &&
      Boolean(
        (window as unknown as { KovaAndroidBackground?: AndroidBackgroundBridge })
          .KovaAndroidBackground?.syncPlayback ||
          (window as unknown as { KovaAndroidBackground?: AndroidBackgroundBridge })
            .KovaAndroidBackground?.syncPlaybackWithStream,
      );
    const keepAndroidHandoffAlive =
      hasNativeAndroidBridge && this.enabled && (this.isPlaying || this.handedOffToNative);
    this.cancelPendingAndroidStop();
    if (keepAndroidHandoffAlive) {
      // Do NOT send ACTION_STOP when Activity/WebView is tearing down during active background/native playback;
      // MainActivity.onDestroy() hands off to KovaMediaPlaybackService headless MediaPlayer seamlessly.
      this.syncDesktopNativeState();
    } else {
      this.isPlaying = false;
      this.syncNativeBridges(true);
    }
    this.stopKeepAlive();
    this.stopWorkerHeartbeat();
    if (this.keepAliveBlobUrl) {
      URL.revokeObjectURL(this.keepAliveBlobUrl);
      this.keepAliveBlobUrl = null;
    }
    this.keepAliveAudio = null;
    void this.releaseWakeLock();
  }
}
