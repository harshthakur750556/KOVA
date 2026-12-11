import type { Track } from './types';

interface WakeLockSentinelLike {
  release: () => Promise<void>;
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
 * Keeps KOVA audio playing smoothly in the background across Web, PWA, Mobile & Electron:
 * - Synthesizes a valid 2-second silent PCM WAV anchor so browsers never drop audio focus between tracks
 * - Runs an unthrottled Blob Web Worker heartbeat while hidden so background playback & queue transitions never freeze
 * - Re-acquires Wake Lock on visibility changes and syncs playback state to Electron main & PWA Service Worker
 */
export class KovaBackgroundDaemon {
  private wakeLock: WakeLockSentinelLike | null = null;
  private keepAliveAudio: HTMLAudioElement | null = null;
  private keepAliveBlobUrl: string | null = null;
  private heartbeatWorker: Worker | null = null;
  private heartbeatBlobUrl: string | null = null;
  private onHeartbeatTick: (() => void) | null = null;
  private enabled = true;
  private isPlaying = false;
  private lastTrack: Track | null = null;
  private boundVisibilityHandler: (() => void) | null = null;

  constructor(onHeartbeatTick?: () => void) {
    this.onHeartbeatTick = onHeartbeatTick ?? null;
    if (typeof document !== 'undefined') {
      this.boundVisibilityHandler = () => {
        if (!this.enabled || !this.isPlaying) return;
        this.onHeartbeatTick?.();
        if (document.visibilityState === 'visible') {
          void this.requestWakeLock();
        } else {
          this.startKeepAlive();
          this.startWorkerHeartbeat();
        }
      };
      document.addEventListener('visibilitychange', this.boundVisibilityHandler);
    }
  }

  public setEnabled(next: boolean) {
    this.enabled = next;
    this.syncDesktopNativeState();
    if (!next) {
      this.stopKeepAlive();
      this.stopWorkerHeartbeat();
      void this.releaseWakeLock();
    } else if (this.isPlaying) {
      this.startKeepAlive();
      this.startWorkerHeartbeat();
      void this.requestWakeLock();
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public async onPlaybackStateChange(
    isPlaying: boolean,
    track: Track | null,
    currentTime: number,
    playbackRate = 1,
  ) {
    if (typeof window === 'undefined') return;
    this.isPlaying = isPlaying;
    this.lastTrack = track;
    this.syncDesktopNativeState();

    if (isPlaying && this.enabled) {
      this.startKeepAlive();
      this.startWorkerHeartbeat();
      await this.requestWakeLock();
    } else {
      this.stopKeepAlive();
      this.stopWorkerHeartbeat();
      await this.releaseWakeLock();
    }

    // Update lockscreen / OS Media Session API
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
        if (track) {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: track.title,
            artist: track.artist,
            album: `${track.album} · KOVA ${track.codec}`,
            artwork: [
              { src: track.coverUrl, sizes: '256x256', type: 'image/jpeg' },
              { src: track.coverUrl, sizes: '512x512', type: 'image/jpeg' },
            ],
          });
          if ('setPositionState' in navigator.mediaSession && track.durationSec > 0) {
            navigator.mediaSession.setPositionState({
              duration: track.durationSec,
              playbackRate,
              position: Math.max(0, Math.min(track.durationSec, currentTime)),
            });
          }
        }
      } catch {
        // Ignore unsupported Media Session calls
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

  private syncDesktopNativeState() {
    if (typeof window === 'undefined') return;
    try {
      const desktop = (window as unknown as {
        kovaDesktop?: {
          setBackgroundState?: (payload: {
            enabled: boolean;
            isPlaying: boolean;
            trackTitle?: string | null;
            trackArtist?: string | null;
          }) => Promise<boolean>;
        };
      }).kovaDesktop;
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

  private startKeepAlive() {
    if (typeof window === 'undefined') return;
    if (!this.keepAliveAudio) {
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
        return;
      }
    }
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
    if (typeof window === 'undefined' || typeof Worker === 'undefined' || this.heartbeatWorker) return;
    try {
      const code = `let t = setInterval(() => postMessage('tick'), 1000); self.onmessage = (e) => { if (e.data === 'stop') { clearInterval(t); close(); } };`;
      const blob = new Blob([code], { type: 'application/javascript' });
      this.heartbeatBlobUrl = URL.createObjectURL(blob);
      const worker = new Worker(this.heartbeatBlobUrl);
      worker.onmessage = () => {
        if (this.enabled && this.isPlaying) {
          this.onHeartbeatTick?.();
        }
      };
      this.heartbeatWorker = worker;
    } catch {
      /* ignore restricted CSP environments */
    }
  }

  private stopWorkerHeartbeat() {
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
    try {
      const nav = navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<WakeLockSentinelLike> } };
      if (nav.wakeLock && !this.wakeLock && document.visibilityState === 'visible') {
        this.wakeLock = await nav.wakeLock.request('screen');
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
    if (typeof document !== 'undefined' && this.boundVisibilityHandler) {
      document.removeEventListener('visibilitychange', this.boundVisibilityHandler);
      this.boundVisibilityHandler = null;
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
