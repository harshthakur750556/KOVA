import type { EqBands, HeadphoneProfile, QualityMode, SynthPreset, Track } from './types';
import { getOfflineAudioBlob } from './offline-vault';

interface ChordVoice {
  freqs: number[];
  tempoMs: number;
  wave: OscillatorType;
  filterHz: number;
}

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

const PRESETS: Record<SynthPreset, ChordVoice> = {
  solstice: { freqs: [174.61, 220.0, 261.63, 329.63, 392.0, 440.0], tempoMs: 520, wave: 'triangle', filterHz: 1850 },
  chrome: { freqs: [130.81, 196.0, 246.94, 293.66, 392.0, 493.88], tempoMs: 420, wave: 'sawtooth', filterHz: 1400 },
  velvet: { freqs: [146.83, 220.0, 261.63, 329.63, 349.23, 440.0], tempoMs: 600, wave: 'sine', filterHz: 1600 },
  mineral: { freqs: [164.81, 246.94, 293.66, 369.99, 440.0, 587.33], tempoMs: 480, wave: 'triangle', filterHz: 2100 },
  meridian: { freqs: [196.0, 246.94, 293.66, 369.99, 493.88, 587.33], tempoMs: 460, wave: 'sine', filterHz: 2300 },
  tape: { freqs: [155.56, 207.65, 261.63, 311.13, 392.0, 466.16], tempoMs: 560, wave: 'triangle', filterHz: 1250 },
};

export const HEADPHONE_PROFILE_EQ: Record<HeadphoneProfile, EqBands> = {
  flat: { sub: 0, low: 0, mid: 0, presence: 0, air: 0 },
  planar: { sub: 2.5, low: 1.5, mid: 0, presence: 1, air: 2.5 },
  open_back: { sub: 3.5, low: 1, mid: 0.5, presence: 0.5, air: 1 },
  iem: { sub: 1.5, low: -1, mid: 1.5, presence: 2, air: 2 },
  club_bass: { sub: 6, low: 3.5, mid: -1.5, presence: 1, air: 2 },
  vocal: { sub: -1, low: 0, mid: 3, presence: 3.5, air: 1.5 },
};

let ytApiPromise: Promise<YTNamespace | null> | null = null;

export function loadYouTubeIframeApi(): Promise<YTNamespace | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve) => {
    const timeout = setTimeout(() => resolve(window.YT?.Player ? window.YT : null), 6500);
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
        resolve(null);
      };
      document.head.appendChild(tag);
    }
  });

  return ytApiPromise;
}

export type ActivePlaybackMode = 'youtube_full' | 'webaudio_stream' | 'direct_stream' | 'synth';

export class KovaAudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;
  private saverFilter: BiquadFilterNode | null = null;
  private spatialDelay: DelayNode | null = null;
  private spatialWetGain: GainNode | null = null;
  private eqNodes: BiquadFilterNode[] = [];
  private htmlAudio: HTMLAudioElement | null = null;
  private fallbackAudio: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;

  // Full-song YouTube IFrame Audio Engine
  private ytHostEl: HTMLDivElement | null = null;
  private ytPlayer: YTPlayerInstance | null = null;
  private ytReady = false;
  private ytInitPromise: Promise<YTPlayerInstance | null> | null = null;
  private ytCandidates: string[] = [];
  private ytCandidateIdx = 0;
  private ytActiveVideoId: string | null = null;
  private ytAutoPlayPending = false;
  private ytDurationSec = 0;
  private ytWatchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingSeekSec: number | null = null;
  private loadSeq = 0;
  private disposed = false;

  private synthTimer: ReturnType<typeof setInterval> | null = null;
  private synthStep = 0;
  private droneOscs: OscillatorNode[] = [];
  private droneGain: GainNode | null = null;
  private isPlaying = false;
  private playbackMode: ActivePlaybackMode = 'youtube_full';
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
  private freqBins = new Uint8Array(64);
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private onEndedCallback: (() => void) | null = null;
  private onPlayStateCallback: ((playing: boolean) => void) | null = null;
  private onDurationCallback: ((durationSec: number) => void) | null = null;
  private onActiveVideoIdCallback: ((videoId: string | null) => void) | null = null;

  public warmup(): void {
    if (typeof window === 'undefined' || this.disposed) return;
    void this.ensureYouTubePlayer();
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
        n.Q.value = 1.1;
        n.gain.value = 0;
        return n;
      });
      this.saverFilter = this.ctx.createBiquadFilter();
      this.saverFilter.type = 'lowpass';
      this.saverFilter.frequency.value = 22000;

      this.spatialDelay = this.ctx.createDelay(0.1);
      this.spatialDelay.delayTime.value = 0.016;
      this.spatialWetGain = this.ctx.createGain();
      this.spatialWetGain.gain.value = 0;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.76;
      this.freqBins = new Uint8Array(this.analyser.frequencyBinCount);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;

      for (let i = 0; i < this.eqNodes.length - 1; i++) {
        this.eqNodes[i].connect(this.eqNodes[i + 1]);
      }
      this.eqNodes[this.eqNodes.length - 1].connect(this.saverFilter);
      this.saverFilter.connect(this.analyser);
      this.saverFilter.connect(this.spatialDelay);
      this.spatialDelay.connect(this.spatialWetGain);
      this.spatialWetGain.connect(this.analyser);

      this.analyser.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyEq();
      this.applyQualityMode();
      this.applySpatialAudio();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  private clearYtWatchdog() {
    if (this.ytWatchdogTimer) {
      clearTimeout(this.ytWatchdogTimer);
      this.ytWatchdogTimer = null;
    }
  }

  private armYtWatchdog(seq: number) {
    this.clearYtWatchdog();
    this.ytWatchdogTimer = setTimeout(() => {
      if (this.disposed || seq !== this.loadSeq || this.playbackMode !== 'youtube_full' || !this.isPlaying) {
        return;
      }
      try {
        const st = this.ytPlayer?.getPlayerState();
        const t = this.ytPlayer?.getCurrentTime() || 0;
        // If already playing and advancing, all good
        if (st === 1 && t > 0.1) return;
        // If stuck in UNSTARTED (-1), CUED (5), or endless BUFFERING (3) at 0s -> try next candidate or fallback stream
        this.advanceYouTubeCandidateOrFallback(seq);
      } catch {
        this.advanceYouTubeCandidateOrFallback(seq);
      }
    }, 4800);
  }

  private advanceYouTubeCandidateOrFallback(seq: number) {
    if (this.disposed || seq !== this.loadSeq || this.playbackMode !== 'youtube_full') return;
    this.clearYtWatchdog();
    this.ytCandidateIdx += 1;
    if (this.ytCandidateIdx < this.ytCandidates.length && this.ytPlayer && this.ytReady) {
      const nextId = this.ytCandidates[this.ytCandidateIdx];
      this.ytActiveVideoId = nextId;
      this.onActiveVideoIdCallback?.(nextId);
      try {
        if (this.ytAutoPlayPending || this.isPlaying) {
          this.ytPlayer.loadVideoById({ videoId: nextId, startSeconds: this.pendingSeekSec || 0 });
          this.armYtWatchdog(seq);
        } else {
          this.ytPlayer.cueVideoById({ videoId: nextId, startSeconds: 0 });
        }
        return;
      } catch {
        /* fallback below */
      }
    }
    // All YouTube candidates failed or stalled -> seamlessly play real audio stream via proxy
    void this.fallbackToHtmlAudioStream(this.isPlaying || this.ytAutoPlayPending, seq);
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

      if (!this.ytHostEl) {
        const host = document.createElement('div');
        host.id = 'kova-yt-full-audio-host';
        host.setAttribute('aria-hidden', 'true');
        host.style.cssText =
          'position:fixed;bottom:0;right:0;width:200px;height:200px;opacity:0.001;pointer-events:none;z-index:-10;overflow:hidden;';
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
                // 0 = ENDED, 1 = PLAYING, 2 = PAUSED
                if (ev.data === 1) {
                  this.clearYtWatchdog();
                  this.ytAutoPlayPending = false;
                  this.isPlaying = true;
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
                  try {
                    const dur = ev.target.getDuration();
                    if (Number.isFinite(dur) && dur > 30) {
                      this.ytDurationSec = Math.round(dur);
                      this.onDurationCallback?.(this.ytDurationSec);
                    }
                  } catch {
                    /* ignore */
                  }
                } else if (ev.data === 2) {
                  // Ignore spurious pause during initial load before playback actually starts
                  if (this.ytAutoPlayPending) return;
                  this.isPlaying = false;
                  this.onPlayStateCallback?.(false);
                } else if (ev.data === 0) {
                  this.clearYtWatchdog();
                  this.isPlaying = false;
                  this.onPlayStateCallback?.(false);
                  this.onEndedCallback?.();
                }
              },
              onError: () => {
                if (this.disposed || this.playbackMode !== 'youtube_full') return;
                this.advanceYouTubeCandidateOrFallback(this.loadSeq);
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

  public setOnEnded(cb: () => void) {
    this.onEndedCallback = cb;
  }

  public setOnPlayState(cb: (playing: boolean) => void) {
    this.onPlayStateCallback = cb;
  }

  public setOnDuration(cb: (durationSec: number) => void) {
    this.onDurationCallback = cb;
  }

  public setOnActiveVideoId(cb: (videoId: string | null) => void) {
    this.onActiveVideoIdCallback = cb;
  }

  public getActiveVideoId(): string | null {
    return this.ytActiveVideoId;
  }

  public getCurrentTrackId(): string | null {
    return this.currentTrack?.id || null;
  }

  public getPlaybackMode(): ActivePlaybackMode {
    return this.playbackMode;
  }

  public getDuration(): number {
    if (this.playbackMode === 'youtube_full') {
      try {
        const d = this.ytPlayer?.getDuration();
        if (d && Number.isFinite(d) && d > 15) return Math.round(d);
      } catch {
        /* ignore */
      }
      if (this.ytDurationSec > 15) return this.ytDurationSec;
    }
    if (
      this.playbackMode === 'webaudio_stream' &&
      this.htmlAudio &&
      Number.isFinite(this.htmlAudio.duration) &&
      this.htmlAudio.duration > 1
    ) {
      return Math.round(this.htmlAudio.duration);
    }
    if (
      this.playbackMode === 'direct_stream' &&
      this.fallbackAudio &&
      Number.isFinite(this.fallbackAudio.duration) &&
      this.fallbackAudio.duration > 1
    ) {
      return Math.round(this.fallbackAudio.duration);
    }
    return this.currentTrack?.durationSec || 0;
  }

  public async loadTrack(track: Track, autoPlay: boolean): Promise<void> {
    if (this.disposed) return;
    const seq = ++this.loadSeq;
    this.clearYtWatchdog();
    this.pauseMediaOnly();
    this.currentTrack = track;
    this.currentTimeSec = 0;
    this.pendingSeekSec = null;
    this.ytDurationSec = track.durationSec;
    this.ytCandidates = [];
    this.ytCandidateIdx = 0;
    this.ytActiveVideoId = null;
    this.ytAutoPlayPending = autoPlay;
    this.isPlaying = autoPlay;

    if (this.activeObjectUrl && !track.localObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }

    // 1. Uploaded Local Lossless File -> Direct Web Audio (100% full length + 5-band DSP EQ)
    if (track.localObjectUrl && typeof window !== 'undefined') {
      this.onActiveVideoIdCallback?.(null);
      await this.loadHtmlAudioUrl(track.localObjectUrl, autoPlay, seq);
      return;
    }

    // 2. Offline Mode -> Use IndexedDB cached audio if user is offline
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const cachedBlob = await getOfflineAudioBlob(track.id);
      if (seq !== this.loadSeq || this.disposed) return;
      if (cachedBlob && cachedBlob.size > 1000) {
        this.activeObjectUrl = URL.createObjectURL(cachedBlob);
        this.onActiveVideoIdCallback?.(null);
        await this.loadHtmlAudioUrl(this.activeObjectUrl, autoPlay, seq);
        return;
      }
    }

    // 3. Online Tracks -> Full-Length YouTube Music Video/Audio Engine (prioritizing Music Video IDs so audio + cover video stay 100% lip-synced!)
    if (typeof window !== 'undefined') {
      let candidates: string[] = [];
      if (track.youtubeVideoIds && track.youtubeVideoIds.length > 0) {
        candidates.push(...track.youtubeVideoIds);
      } else if (track.youtubeVideoId) {
        candidates.push(track.youtubeVideoId);
      }
      if (track.youtubeAudioIds && track.youtubeAudioIds.length > 0) {
        for (const id of track.youtubeAudioIds) {
          if (!candidates.includes(id)) candidates.push(id);
        }
      }

      if (candidates.length === 0) {
        // Resolve video + full audio candidates in parallel for fastest possible start
        const [videoRes, audioRes] = await Promise.all([
          fetch(`/api/video?title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(track.artist)}`)
            .then((r) => (r.ok ? (r.json() as Promise<{ youtubeVideoIds?: string[]; youtubeVideoId?: string | null; videoStreamUrl?: string | null }>) : null))
            .catch(() => null),
          fetch(`/api/full-audio?title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(track.artist)}`)
            .then((r) => (r.ok ? (r.json() as Promise<{ videoIds?: string[]; durationSec?: number | null }>) : null))
            .catch(() => null),
        ]);

        if (seq !== this.loadSeq || this.disposed) return;

        const seen = new Set<string>();
        const pushUnique = (id?: string | null) => {
          if (id && !seen.has(id)) {
            seen.add(id);
            candidates.push(id);
          }
        };

        if (videoRes?.youtubeVideoIds) videoRes.youtubeVideoIds.forEach(pushUnique);
        pushUnique(videoRes?.youtubeVideoId);
        if (audioRes?.videoIds) audioRes.videoIds.forEach(pushUnique);

        if (candidates.length > 0) {
          track.youtubeVideoIds = videoRes?.youtubeVideoIds?.length ? videoRes.youtubeVideoIds : candidates;
          track.youtubeVideoId = candidates[0];
          track.youtubeAudioIds = audioRes?.videoIds?.length ? audioRes.videoIds : candidates;
        }
        if (videoRes?.videoStreamUrl && !track.videoStreamUrl) {
          track.videoStreamUrl = videoRes.videoStreamUrl;
        }
        if (audioRes?.durationSec && audioRes.durationSec > 30) {
          this.ytDurationSec = audioRes.durationSec;
          this.onDurationCallback?.(audioRes.durationSec);
        }
      }

      if (seq !== this.loadSeq || this.disposed) return;

      if (candidates.length > 0) {
        const player = await this.ensureYouTubePlayer();
        if (seq !== this.loadSeq || this.disposed) return;
        if (player && this.ytReady) {
          this.playbackMode = 'youtube_full';
          this.ytCandidates = candidates;
          this.ytCandidateIdx = 0;
          this.ytActiveVideoId = candidates[0];
          this.onActiveVideoIdCallback?.(candidates[0]);
          try {
            player.unMute();
            player.setVolume(Math.round(this.effectiveGain() * 100));
            player.setPlaybackRate(this.playbackRate);
            if (autoPlay && this.ytAutoPlayPending) {
              this.isPlaying = true;
              player.loadVideoById({ videoId: candidates[0], startSeconds: this.pendingSeekSec || 0 });
              this.startProgressTick();
              this.armYtWatchdog(seq);
            } else {
              this.isPlaying = false;
              player.cueVideoById({ videoId: candidates[0], startSeconds: 0 });
            }
            return;
          } catch {
            /* fallback to HTML audio below */
          }
        }
      }
    }

    if (seq !== this.loadSeq || this.disposed) return;
    await this.fallbackToHtmlAudioStream(autoPlay, seq);
  }

  private async fallbackToHtmlAudioStream(autoPlay: boolean, seq: number): Promise<void> {
    if (!this.currentTrack || typeof window === 'undefined' || seq !== this.loadSeq || this.disposed) return;
    const track = this.currentTrack;

    // Make sure YouTube stops cleanly before switching to HTML audio
    if (this.ytPlayer && this.ytReady) {
      try {
        this.ytPlayer.pauseVideo();
      } catch {
        /* ignore */
      }
    }

    let playableUrl: string | null = null;
    const cachedBlob = await getOfflineAudioBlob(track.id);
    if (seq !== this.loadSeq || this.disposed) return;
    if (cachedBlob && cachedBlob.size > 1000) {
      this.activeObjectUrl = URL.createObjectURL(cachedBlob);
      playableUrl = this.activeObjectUrl;
    }

    let remoteStreamUrl = track.streamUrl || null;
    if (!playableUrl && !remoteStreamUrl && track.source !== 'local') {
      try {
        const res = await fetch(
          `/api/audio-resolve?title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(track.artist)}`,
        );
        const resolved = (await res.json()) as { streamUrl?: string | null };
        if (seq !== this.loadSeq || this.disposed) return;
        if (resolved.streamUrl) {
          remoteStreamUrl = resolved.streamUrl;
          track.streamUrl = resolved.streamUrl;
        }
      } catch {
        /* ignore */
      }
    }

    if (!playableUrl && remoteStreamUrl) {
      playableUrl = `/api/audio-proxy?url=${encodeURIComponent(remoteStreamUrl)}`;
    }

    if (playableUrl) {
      await this.loadHtmlAudioUrl(playableUrl, autoPlay, seq);
    } else if (autoPlay && seq === this.loadSeq) {
      this.playbackMode = 'synth';
      await this.play();
    }
  }

  private async loadHtmlAudioUrl(url: string, autoPlay: boolean, seq: number): Promise<void> {
    if (seq !== this.loadSeq || this.disposed) return;
    this.ensureContext();
    if (!this.htmlAudio) {
      this.htmlAudio = new Audio();
      this.htmlAudio.crossOrigin = 'anonymous';
      this.htmlAudio.onended = () => {
        if (this.playbackMode !== 'webaudio_stream') return;
        this.isPlaying = false;
        this.onPlayStateCallback?.(false);
        this.onEndedCallback?.();
      };
      this.htmlAudio.onloadedmetadata = () => {
        if (
          this.playbackMode === 'webaudio_stream' &&
          this.htmlAudio &&
          Number.isFinite(this.htmlAudio.duration) &&
          this.htmlAudio.duration > 1
        ) {
          this.onDurationCallback?.(Math.round(this.htmlAudio.duration));
        }
      };
    }
    if (!this.mediaSource && this.ctx && this.eqNodes[0]) {
      try {
        this.mediaSource = this.ctx.createMediaElementSource(this.htmlAudio);
        this.mediaSource.connect(this.eqNodes[0]);
      } catch {
        /* already connected */
      }
    }
    this.htmlAudio.src = url;
    this.htmlAudio.currentTime = this.pendingSeekSec || 0;
    this.pendingSeekSec = null;
    this.htmlAudio.playbackRate = this.playbackRate;
    this.playbackMode = 'webaudio_stream';
    if (autoPlay && seq === this.loadSeq) {
      await this.play();
    }
  }

  public async play(): Promise<void> {
    if (!this.currentTrack || this.disposed) return;
    const seq = this.loadSeq;
    this.isPlaying = true;
    this.ytAutoPlayPending = true;

    if (this.playbackMode === 'youtube_full' && this.ytPlayer && this.ytReady) {
      try {
        this.ytPlayer.unMute();
        this.ytPlayer.setVolume(Math.round(this.effectiveGain() * 100));
        this.ytPlayer.playVideo();
        this.startProgressTick();
        this.armYtWatchdog(seq);
        return;
      } catch {
        /* fallback */
      }
    }

    const ctx = this.ensureContext();
    const rampSec = this.crossfadeSec > 0 ? Math.min(0.8, this.crossfadeSec * 0.15) : 0.03;
    if (this.masterGain && ctx) {
      this.masterGain.gain.cancelScheduledValues(ctx.currentTime);
      this.masterGain.gain.setValueAtTime(Math.max(0.01, this.masterGain.gain.value * 0.25), ctx.currentTime);
      this.masterGain.gain.linearRampToValueAtTime(this.effectiveGain(), ctx.currentTime + rampSec);
    }

    if (this.playbackMode === 'webaudio_stream' && this.htmlAudio) {
      try {
        this.htmlAudio.playbackRate = this.playbackRate;
        await this.htmlAudio.play();
        if (seq !== this.loadSeq) return;
        this.onPlayStateCallback?.(true);
      } catch (err: unknown) {
        // Never fall back to synth when user switched tracks rapidly (AbortError)
        const errName = err instanceof Error ? err.name : '';
        if (errName === 'AbortError' || seq !== this.loadSeq) return;

        if (this.currentTrack.streamUrl && typeof window !== 'undefined') {
          try {
            if (!this.fallbackAudio) {
              this.fallbackAudio = new Audio();
              this.fallbackAudio.onended = () => {
                if (this.playbackMode !== 'direct_stream') return;
                this.isPlaying = false;
                this.onPlayStateCallback?.(false);
                this.onEndedCallback?.();
              };
            }
            this.fallbackAudio.src = this.currentTrack.streamUrl;
            this.fallbackAudio.volume = this.effectiveGain();
            this.fallbackAudio.playbackRate = this.playbackRate;
            await this.fallbackAudio.play();
            if (seq !== this.loadSeq) return;
            this.playbackMode = 'direct_stream';
            this.onPlayStateCallback?.(true);
          } catch (fallbackErr: unknown) {
            const fbName = fallbackErr instanceof Error ? fallbackErr.name : '';
            if (fbName === 'AbortError' || seq !== this.loadSeq) return;
            this.playbackMode = 'synth';
          }
        } else {
          this.playbackMode = 'synth';
        }
      }
    } else if (this.playbackMode === 'direct_stream' && this.fallbackAudio) {
      try {
        await this.fallbackAudio.play();
        if (seq !== this.loadSeq) return;
        this.onPlayStateCallback?.(true);
      } catch (err: unknown) {
        const errName = err instanceof Error ? err.name : '';
        if (errName === 'AbortError' || seq !== this.loadSeq) return;
        this.playbackMode = 'synth';
      }
    }

    if (this.playbackMode === 'synth' && ctx && seq === this.loadSeq) {
      this.startProceduralPlayback(this.currentTrack.synthPreset);
      this.onPlayStateCallback?.(true);
    }
    this.startProgressTick();
  }

  private pauseMediaOnly(): void {
    this.clearYtWatchdog();
    this.isPlaying = false;
    this.ytAutoPlayPending = false;
    if (this.ytPlayer && this.ytReady) {
      try {
        this.ytPlayer.pauseVideo();
      } catch {
        /* ignore */
      }
    }
    if (this.htmlAudio && !this.htmlAudio.paused) this.htmlAudio.pause();
    if (this.fallbackAudio && !this.fallbackAudio.paused) this.fallbackAudio.pause();
    this.stopProceduralNodes();
    this.stopProgressTick();
  }

  public pause(): void {
    // Increment loadSeq so any in-flight async fetch in loadTrack will NOT auto-start after user paused!
    this.loadSeq += 1;
    this.pauseMediaOnly();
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

    const activeEl =
      this.playbackMode === 'webaudio_stream'
        ? this.htmlAudio
        : this.playbackMode === 'direct_stream'
          ? this.fallbackAudio
          : null;
    if (activeEl && Number.isFinite(activeEl.duration) && activeEl.duration > 0) {
      activeEl.currentTime = Math.min(clamped, Math.max(0, activeEl.duration - 0.25));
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
    if (this.playbackMode === 'direct_stream' && this.fallbackAudio && Number.isFinite(this.fallbackAudio.currentTime)) {
      return this.fallbackAudio.currentTime;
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
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.effectiveGain(), this.ctx.currentTime, 0.02);
    }
    if (this.fallbackAudio) this.fallbackAudio.volume = this.effectiveGain();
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
    if (this.htmlAudio) this.htmlAudio.playbackRate = this.playbackRate;
    if (this.fallbackAudio) this.fallbackAudio.playbackRate = this.playbackRate;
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
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.effectiveGain(), this.ctx.currentTime, 0.04);
    }
    if (this.fallbackAudio) this.fallbackAudio.volume = this.effectiveGain();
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

  public setQualityMode(mode: QualityMode): void {
    this.qualityMode = mode;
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

  public getSpectrumLevels(barCount = 14): number[] {
    if (!this.isPlaying) return Array.from({ length: barCount }, () => 0.08);
    if (this.analyser && this.playbackMode === 'webaudio_stream') {
      this.analyser.getByteFrequencyData(this.freqBins);
      const step = Math.max(1, Math.floor(Math.min(this.freqBins.length, 42) / barCount));
      const vals = Array.from({ length: barCount }, (_, i) =>
        Math.max(0.12, Math.min(1, (this.freqBins[Math.min(this.freqBins.length - 1, i * step + 1)] || 0) / 210)),
      );
      if (vals.some((v) => v > 0.16)) return vals;
    }
    const t = Date.now() / 155;
    return Array.from({ length: barCount }, (_, i) =>
      Math.max(0.14, Math.min(0.95, 0.44 + 0.36 * Math.sin(t + i * 0.62) + 0.14 * Math.cos(t * 1.35 - i))),
    );
  }

  public dispose(): void {
    this.disposed = true;
    this.loadSeq += 1;
    this.pauseMediaOnly();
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
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  private applyQualityMode() {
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
  }

  private applySpatialAudio() {
    if (!this.spatialWetGain || !this.ctx) return;
    this.spatialWetGain.gain.setTargetAtTime(this.spatialAudio ? 0.28 : 0, this.ctx.currentTime, 0.04);
  }

  private applyEq() {
    if (!this.ctx || this.eqNodes.length < 5) return;
    const gains = this.eqEnabled
      ? [this.eqBands.sub, this.eqBands.low, this.eqBands.mid, this.eqBands.presence, this.eqBands.air]
      : [0, 0, 0, 0, 0];
    gains.forEach((db, idx) => this.eqNodes[idx].gain.setTargetAtTime(db, this.ctx!.currentTime, 0.03));
  }

  private startProceduralPlayback(presetName: SynthPreset) {
    this.stopProceduralNodes();
    if (!this.ctx || !this.eqNodes[0]) return;
    const preset = PRESETS[presetName] || PRESETS.solstice;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = preset.filterHz;
    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.setValueAtTime(0.001, this.ctx.currentTime);
    this.droneGain.gain.exponentialRampToValueAtTime(0.08, this.ctx.currentTime + 0.35);
    filter.connect(this.droneGain);
    this.droneGain.connect(this.eqNodes[0]);
    const baseOsc = this.ctx.createOscillator();
    baseOsc.type = preset.wave;
    baseOsc.frequency.value = preset.freqs[0] / 2;
    const fifthOsc = this.ctx.createOscillator();
    fifthOsc.type = 'sine';
    fifthOsc.frequency.value = preset.freqs[1];
    baseOsc.connect(filter);
    fifthOsc.connect(filter);
    baseOsc.start();
    fifthOsc.start();
    this.droneOscs = [baseOsc, fifthOsc];

    const triggerNote = () => {
      if (!this.ctx || !this.eqNodes[0] || !this.isPlaying) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const nf = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      const idx = [0, 2, 4, 3, 5, 2, 1, 4][this.synthStep++ % 8];
      osc.type = preset.wave;
      osc.frequency.setValueAtTime(preset.freqs[idx % preset.freqs.length], now);
      nf.type = 'lowpass';
      nf.frequency.setValueAtTime(preset.filterHz * 1.4, now);
      nf.frequency.exponentialRampToValueAtTime(360, now + 0.45);
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.1, now + 0.02);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      osc.connect(nf);
      nf.connect(env);
      env.connect(this.eqNodes[0]);
      osc.start(now);
      osc.stop(now + 0.52);
    };
    triggerNote();
    this.synthTimer = setInterval(triggerNote, preset.tempoMs);
  }

  private stopProceduralNodes() {
    if (this.synthTimer) {
      clearInterval(this.synthTimer);
      this.synthTimer = null;
    }
    for (const o of this.droneOscs) {
      try {
        o.stop();
        o.disconnect();
      } catch {
        /* ignore */
      }
    }
    this.droneOscs = [];
    if (this.droneGain) {
      try {
        this.droneGain.disconnect();
      } catch {
        /* ignore */
      }
      this.droneGain = null;
    }
  }

  private startProgressTick() {
    this.stopProgressTick();
    this.tickTimer = setInterval(() => {
      if (!this.isPlaying || !this.currentTrack) return;
      if (this.playbackMode === 'youtube_full' && this.ytPlayer && this.ytReady) {
        try {
          const t = this.ytPlayer.getCurrentTime();
          if (Number.isFinite(t) && t >= 0) this.currentTimeSec = t;
          const dur = this.ytPlayer.getDuration();
          if (Number.isFinite(dur) && dur > 30 && Math.abs(dur - this.ytDurationSec) > 2) {
            this.ytDurationSec = Math.round(dur);
            this.onDurationCallback?.(this.ytDurationSec);
          }
        } catch {
          /* ignore */
        }
      } else if (this.playbackMode === 'webaudio_stream' && this.htmlAudio) {
        this.currentTimeSec = this.htmlAudio.currentTime;
      } else if (this.playbackMode === 'direct_stream' && this.fallbackAudio) {
        this.currentTimeSec = this.fallbackAudio.currentTime;
      } else {
        this.currentTimeSec += 0.25;
        if (this.currentTimeSec >= this.currentTrack.durationSec) {
          this.currentTimeSec = 0;
          this.isPlaying = false;
          this.stopProceduralNodes();
          this.stopProgressTick();
          this.onEndedCallback?.();
        }
      }
    }, 250);
  }

  private stopProgressTick() {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }
}
