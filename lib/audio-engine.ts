import type { EqBands, QualityMode, SynthPreset, Track } from './types';
import { getOfflineAudioBlob } from './offline-vault';

interface ChordVoice { freqs: number[]; tempoMs: number; wave: OscillatorType; filterHz: number; }
const PRESETS: Record<SynthPreset, ChordVoice> = {
  solstice: { freqs: [174.61, 220.0, 261.63, 329.63, 392.0, 440.0], tempoMs: 520, wave: 'triangle', filterHz: 1850 },
  chrome: { freqs: [130.81, 196.0, 246.94, 293.66, 392.0, 493.88], tempoMs: 420, wave: 'sawtooth', filterHz: 1400 },
  velvet: { freqs: [146.83, 220.0, 261.63, 329.63, 349.23, 440.0], tempoMs: 600, wave: 'sine', filterHz: 1600 },
  mineral: { freqs: [164.81, 246.94, 293.66, 369.99, 440.0, 587.33], tempoMs: 480, wave: 'triangle', filterHz: 2100 },
  meridian: { freqs: [196.0, 246.94, 293.66, 369.99, 493.88, 587.33], tempoMs: 460, wave: 'sine', filterHz: 2300 },
  tape: { freqs: [155.56, 207.65, 261.63, 311.13, 392.0, 466.16], tempoMs: 560, wave: 'triangle', filterHz: 1250 },
};

export class KovaAudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;
  private saverFilter: BiquadFilterNode | null = null;
  private eqNodes: BiquadFilterNode[] = [];
  private htmlAudio: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private synthTimer: ReturnType<typeof setInterval> | null = null;
  private synthStep = 0;
  private droneOscs: OscillatorNode[] = [];
  private droneGain: GainNode | null = null;
  private isPlaying = false;
  private isUsingFileAudio = false;
  private activeObjectUrl: string | null = null;
  private currentTrack: Track | null = null;
  private currentTimeSec = 0;
  private volume = 0.78;
  private playbackRate = 1.0;
  private loudnessNorm = false;
  private qualityMode: QualityMode = 'original';
  private eqEnabled = true;
  private eqBands: EqBands = { sub: 0, low: 0, mid: 0, presence: 0, air: 0 };
  private freqBins = new Uint8Array(64);
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private onEndedCallback: (() => void) | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      const freqs = [60, 230, 910, 3600, 12000];
      const types: BiquadFilterType[] = ['lowshelf', 'peaking', 'peaking', 'peaking', 'highshelf'];
      this.eqNodes = freqs.map((f, idx) => { const n = this.ctx!.createBiquadFilter(); n.type = types[idx]; n.frequency.value = f; n.Q.value = 1.1; n.gain.value = 0; return n; });
      this.saverFilter = this.ctx.createBiquadFilter(); this.saverFilter.type = 'lowpass'; this.saverFilter.frequency.value = 22000;
      this.analyser = this.ctx.createAnalyser(); this.analyser.fftSize = 128; this.analyser.smoothingTimeConstant = 0.76;
      this.freqBins = new Uint8Array(this.analyser.frequencyBinCount);
      this.masterGain = this.ctx.createGain(); this.masterGain.gain.value = this.volume;
      for (let i = 0; i < this.eqNodes.length - 1; i++) this.eqNodes[i].connect(this.eqNodes[i + 1]);
      this.eqNodes[this.eqNodes.length - 1].connect(this.saverFilter);
      this.saverFilter.connect(this.analyser); this.analyser.connect(this.masterGain); this.masterGain.connect(this.ctx.destination);
      this.applyEq(); this.applyQualityMode();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  public setOnEnded(cb: () => void) { this.onEndedCallback = cb; }

  public async loadTrack(track: Track, autoPlay: boolean): Promise<void> {
    this.stopInternal(false); this.currentTrack = track; this.currentTimeSec = 0; this.isUsingFileAudio = false;
    if (this.activeObjectUrl && !track.localObjectUrl) { URL.revokeObjectURL(this.activeObjectUrl); this.activeObjectUrl = null; }
    let playableUrl = track.localObjectUrl || null;
    if (!playableUrl && track.source === 'local') {
      const cachedBlob = await getOfflineAudioBlob(track.id);
      if (cachedBlob) { this.activeObjectUrl = URL.createObjectURL(cachedBlob); playableUrl = this.activeObjectUrl; }
    }
    if (playableUrl && typeof window !== 'undefined') {
      this.ensureContext();
      if (!this.htmlAudio) {
        this.htmlAudio = new Audio(); this.htmlAudio.crossOrigin = 'anonymous';
        this.htmlAudio.onended = () => { this.isPlaying = false; this.onEndedCallback?.(); };
      }
      if (!this.mediaSource && this.ctx && this.eqNodes[0]) {
        try { this.mediaSource = this.ctx.createMediaElementSource(this.htmlAudio); this.mediaSource.connect(this.eqNodes[0]); } catch { /* attached */ }
      }
      this.htmlAudio.src = playableUrl; this.htmlAudio.currentTime = 0; this.htmlAudio.playbackRate = this.playbackRate; this.isUsingFileAudio = true;
    }
    if (autoPlay) await this.play();
  }

  public async play(): Promise<void> {
    if (!this.currentTrack) return;
    const ctx = this.ensureContext(); this.isPlaying = true;
    if (this.masterGain && ctx) this.masterGain.gain.setTargetAtTime(this.effectiveGain(), ctx.currentTime, 0.03);
    if (this.isUsingFileAudio && this.htmlAudio) { try { this.htmlAudio.playbackRate = this.playbackRate; await this.htmlAudio.play(); } catch { this.isUsingFileAudio = false; } }
    if (!this.isUsingFileAudio && ctx) this.startProceduralPlayback(this.currentTrack.synthPreset);
    this.startProgressTick();
  }

  public pause(): void { this.isPlaying = false; if (this.htmlAudio && !this.htmlAudio.paused) this.htmlAudio.pause(); this.stopProceduralNodes(); this.stopProgressTick(); }
  public seek(seconds: number): void { if (!this.currentTrack) return; const c = Math.max(0, Math.min(this.currentTrack.durationSec, seconds)); this.currentTimeSec = c; if (this.isUsingFileAudio && this.htmlAudio) this.htmlAudio.currentTime = c; }
  public getCurrentTime(): number { return this.isUsingFileAudio && this.htmlAudio && Number.isFinite(this.htmlAudio.currentTime) ? this.htmlAudio.currentTime : this.currentTimeSec; }
  public setVolume(vol: number): void { this.volume = Math.max(0, Math.min(1, vol)); if (this.masterGain && this.ctx) this.masterGain.gain.setTargetAtTime(this.effectiveGain(), this.ctx.currentTime, 0.02); }
  public setPlaybackRate(rate: number): void { this.playbackRate = Math.max(0.5, Math.min(2, rate)); if (this.htmlAudio) this.htmlAudio.playbackRate = this.playbackRate; }
  public setLoudnessNorm(enabled: boolean): void { this.loudnessNorm = enabled; if (this.masterGain && this.ctx) this.masterGain.gain.setTargetAtTime(this.effectiveGain(), this.ctx.currentTime, 0.04); }
  public fadeOutAndPause(durationMs = 1200): void {
    if (this.masterGain && this.ctx) this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, durationMs / 3000);
    setTimeout(() => { this.pause(); if (this.masterGain && this.ctx) this.masterGain.gain.setValueAtTime(this.effectiveGain(), this.ctx.currentTime); }, durationMs);
  }
  public setQualityMode(mode: QualityMode): void { this.qualityMode = mode; this.applyQualityMode(); }
  public setEq(bands: EqBands, enabled: boolean): void { this.eqBands = bands; this.eqEnabled = enabled; this.applyEq(); }
  private effectiveGain(): number { return this.loudnessNorm ? Math.min(0.86, this.volume * 0.92 + 0.06) : this.volume; }

  public getSpectrumLevels(barCount = 14): number[] {
    if (!this.isPlaying) return Array.from({ length: barCount }, () => 0.08);
    if (this.analyser) {
      this.analyser.getByteFrequencyData(this.freqBins);
      const step = Math.max(1, Math.floor(Math.min(this.freqBins.length, 42) / barCount));
      return Array.from({ length: barCount }, (_, i) => Math.max(0.12, Math.min(1, (this.freqBins[Math.min(this.freqBins.length - 1, i * step + 1)] || 0) / 220)));
    }
    const t = Date.now() / 180;
    return Array.from({ length: barCount }, (_, i) => Math.max(0.14, Math.min(1, 0.45 + 0.4 * Math.sin(t + i * 0.65))));
  }

  public dispose(): void { this.stopInternal(true); if (this.activeObjectUrl) { URL.revokeObjectURL(this.activeObjectUrl); this.activeObjectUrl = null; } if (this.ctx) { void this.ctx.close(); this.ctx = null; } }
  private applyQualityMode() { if (this.saverFilter && this.ctx) this.saverFilter.frequency.setTargetAtTime(this.qualityMode === 'data_saver' ? 11500 : 22000, this.ctx.currentTime, 0.04); }
  private applyEq() { if (!this.ctx || this.eqNodes.length < 5) return; (this.eqEnabled ? [this.eqBands.sub, this.eqBands.low, this.eqBands.mid, this.eqBands.presence, this.eqBands.air] : [0, 0, 0, 0, 0]).forEach((db, idx) => this.eqNodes[idx].gain.setTargetAtTime(db, this.ctx!.currentTime, 0.03)); }

  private startProceduralPlayback(presetName: SynthPreset) {
    this.stopProceduralNodes();
    if (!this.ctx || !this.eqNodes[0]) return;
    const preset = PRESETS[presetName] || PRESETS.solstice;
    const filter = this.ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = preset.filterHz;
    this.droneGain = this.ctx.createGain(); this.droneGain.gain.setValueAtTime(0.001, this.ctx.currentTime);
    this.droneGain.gain.exponentialRampToValueAtTime(0.09, this.ctx.currentTime + 0.35);
    filter.connect(this.droneGain); this.droneGain.connect(this.eqNodes[0]);
    const baseOsc = this.ctx.createOscillator(); baseOsc.type = preset.wave; baseOsc.frequency.value = preset.freqs[0] / 2;
    const fifthOsc = this.ctx.createOscillator(); fifthOsc.type = 'sine'; fifthOsc.frequency.value = preset.freqs[1];
    baseOsc.connect(filter); fifthOsc.connect(filter); baseOsc.start(); fifthOsc.start(); this.droneOscs = [baseOsc, fifthOsc];

    const triggerNote = () => {
      if (!this.ctx || !this.eqNodes[0] || !this.isPlaying) return;
      const now = this.ctx.currentTime, osc = this.ctx.createOscillator(), nf = this.ctx.createBiquadFilter(), env = this.ctx.createGain();
      const idx = [0, 2, 4, 3, 5, 2, 1, 4][this.synthStep++ % 8];
      osc.type = preset.wave; osc.frequency.setValueAtTime(preset.freqs[idx % preset.freqs.length], now);
      nf.type = 'lowpass'; nf.frequency.setValueAtTime(preset.filterHz * 1.4, now); nf.frequency.exponentialRampToValueAtTime(360, now + 0.45);
      env.gain.setValueAtTime(0.001, now); env.gain.linearRampToValueAtTime(0.11, now + 0.02); env.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      osc.connect(nf); nf.connect(env); env.connect(this.eqNodes[0]); osc.start(now); osc.stop(now + 0.52);
    };
    triggerNote(); this.synthTimer = setInterval(triggerNote, preset.tempoMs);
  }

  private stopProceduralNodes() {
    if (this.synthTimer) { clearInterval(this.synthTimer); this.synthTimer = null; }
    for (const o of this.droneOscs) { try { o.stop(); o.disconnect(); } catch { /* ignore */ } }
    this.droneOscs = [];
    if (this.droneGain) { try { this.droneGain.disconnect(); } catch { /* ignore */ } this.droneGain = null; }
  }

  private startProgressTick() {
    this.stopProgressTick();
    this.tickTimer = setInterval(() => {
      if (!this.isPlaying || !this.currentTrack) return;
      if (this.isUsingFileAudio && this.htmlAudio) this.currentTimeSec = this.htmlAudio.currentTime;
      else { this.currentTimeSec += 0.25; if (this.currentTimeSec >= this.currentTrack.durationSec) { this.currentTimeSec = 0; this.isPlaying = false; this.stopProceduralNodes(); this.stopProgressTick(); this.onEndedCallback?.(); } }
    }, 250);
  }
  private stopProgressTick() { if (this.tickTimer) { clearInterval(this.tickTimer); this.tickTimer = null; } }
  private stopInternal(resetTrack: boolean) { this.pause(); if (resetTrack) { this.currentTrack = null; this.currentTimeSec = 0; } }
}
