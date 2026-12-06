import type { Track } from './types';

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

/**
 * Keeps KOVA audio playing smoothly in the background like Spotify:
 * - Acquires optional Screen Wake Lock when active on mobile
 * - Maintains a silent HTMLAudioElement anchor so mobile/desktop browsers keep Media Session & audio focus alive across tab switches
 * - Syncs full lockscreen Media Session position state, artwork, and hardware media controls
 * - Broadcasts playback state to the PWA Service Worker
 */
export class KovaBackgroundDaemon {
  private wakeLock: WakeLockSentinelLike | null = null;
  private keepAliveAudio: HTMLAudioElement | null = null;
  private enabled = true;

  public setEnabled(next: boolean) {
    this.enabled = next;
    if (!next) {
      this.stopKeepAlive();
      void this.releaseWakeLock();
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public async onPlaybackStateChange(isPlaying: boolean, track: Track | null, currentTime: number, playbackRate = 1) {
    if (typeof window === 'undefined') return;

    if (isPlaying && this.enabled) {
      this.startKeepAlive();
      await this.requestWakeLock();
    } else {
      this.stopKeepAlive();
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

  private startKeepAlive() {
    if (typeof window === 'undefined') return;
    if (!this.keepAliveAudio) {
      // 1-second ultra-light silent PCM WAV data URI to keep browser media channel alive when tab is backgrounded
      const silentWav =
        'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
      const el = new Audio(silentWav);
      el.loop = true;
      el.volume = 0.001;
      this.keepAliveAudio = el;
    }
    if (this.keepAliveAudio.paused) {
      void this.keepAliveAudio.play().catch(() => undefined);
    }
  }

  private stopKeepAlive() {
    if (this.keepAliveAudio && !this.keepAliveAudio.paused) {
      this.keepAliveAudio.pause();
    }
  }

  private async requestWakeLock() {
    try {
      const nav = navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<WakeLockSentinelLike> } };
      if (nav.wakeLock && !this.wakeLock) {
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
    this.stopKeepAlive();
    void this.releaseWakeLock();
  }
}
