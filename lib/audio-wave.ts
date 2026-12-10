export interface AudioWaveFrame {
  /** Whether playback is active */
  isPlaying: boolean;
  /** Whether values come directly from live WebAudio AnalyserNode */
  isLiveAnalyser: boolean;
  /** Normalized instantaneous RMS amplitude [0..1] */
  amplitude: number;
  /** Normalized peak excursion [0..1] */
  peak: number;
  /** Low-frequency bass energy [0..1] */
  bass: number;
  /** Mid-frequency vocal/instrument energy [0..1] */
  mid: number;
  /** High-frequency air/percussion energy [0..1] */
  treble: number;
  /** Synchronized phase in radians derived from song clock */
  phase: number;
  /** Current track position in seconds */
  songTimeSec: number;
  /** Normalized frequency bands [0..1] */
  bands: number[];
  /** Signed normalized time-domain waveform samples [-1..1] */
  waveform: number[];
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

/**
 * Computes normalized RMS amplitude and peak excursion from unsigned 8-bit PCM
 * time-domain samples (as returned by AnalyserNode.getByteTimeDomainData).
 */
export function computeTimeDomainAmplitude(samples: ArrayLike<number>): {
  amplitude: number;
  peak: number;
} {
  const len = samples.length;
  if (len === 0) return { amplitude: 0, peak: 0 };

  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < len; i++) {
    const centered = ((samples[i] ?? 128) - 128) / 128;
    const abs = Math.abs(centered);
    if (abs > peak) peak = abs;
    sumSq += centered * centered;
  }
  const rms = Math.sqrt(sumSq / len);
  // Boost gently so typical mastered music (-14 to -6 LUFS) spans [0.15..0.96]
  const amplitude = clamp(rms * 2.45, 0, 1);
  return {
    amplitude,
    peak: clamp(peak, 0, 1),
  };
}

/**
 * Downsamples unsigned 8-bit PCM time-domain samples into `targetCount` signed [-1..1]
 * samples suitable for oscilloscope ribbons.
 */
export function sampleNormalizedWaveform(
  samples: ArrayLike<number>,
  targetCount: number,
): number[] {
  const count = Math.max(4, Math.floor(targetCount));
  const len = samples.length;
  if (len === 0) return Array.from({ length: count }, () => 0);

  const out: number[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const start = Math.floor((i / count) * len);
    const end = Math.max(start + 1, Math.floor(((i + 1) / count) * len));
    let acc = 0;
    let n = 0;
    for (let j = start; j < end && j < len; j++) {
      acc += ((samples[j] ?? 128) - 128) / 128;
      n += 1;
    }
    out[i] = clamp(n > 0 ? acc / n : 0, -1, 1);
  }
  return out;
}

/**
 * Resamples an array of normalized [0..1] frequency bands to any requested count
 * using linear interpolation so every visualizer sees an identical envelope.
 */
export function resampleBands(source: readonly number[], targetCount: number): number[] {
  const count = Math.max(1, Math.floor(targetCount));
  if (source.length === 0) return Array.from({ length: count }, () => 0.08);
  if (source.length === count) return source.map((v) => clamp(v, 0, 1));
  if (source.length === 1) return Array.from({ length: count }, () => clamp(source[0], 0, 1));

  const out: number[] = new Array(count);
  const lastIdx = source.length - 1;
  for (let i = 0; i < count; i++) {
    const pos = count === 1 ? 0 : (i / (count - 1)) * lastIdx;
    const lo = Math.floor(pos);
    const hi = Math.min(lastIdx, lo + 1);
    const frac = pos - lo;
    const val = (source[lo] ?? 0) * (1 - frac) + (source[hi] ?? 0) * frac;
    out[i] = clamp(val, 0, 1);
  }
  return out;
}

/**
 * Deterministic, clock-locked audio wave frame generator used for idle breathing
 * and for cross-origin / YouTube IFrame playback where WebAudio PCM is unavailable.
 * Because every surface shares `songTimeSec`, Hero Banner, Transport Deck, and
 * Extended Music Sheet stay 100% phase- and amplitude-locked.
 */
export function buildClockSyncedWaveFrame(params: {
  isPlaying: boolean;
  songTimeSec: number;
  bpm?: number;
  barCount?: number;
  waveformCount?: number;
  idleClockSec?: number;
}): AudioWaveFrame {
  const barCount = Math.max(4, Math.floor(params.barCount ?? 32));
  const waveformCount = Math.max(8, Math.floor(params.waveformCount ?? 48));
  const songTime = Math.max(0, Number.isFinite(params.songTimeSec) ? params.songTimeSec : 0);

  if (!params.isPlaying) {
    const idleClock = Math.max(0, Number.isFinite(params.idleClockSec) ? params.idleClockSec! : songTime);
    const phase = idleClock * 1.15;
    const bands = Array.from({ length: barCount }, (_, i) => {
      const t = barCount === 1 ? 0.5 : i / (barCount - 1);
      const env = Math.sin(t * Math.PI);
      return clamp(0.06 + (0.04 + 0.025 * Math.sin(t * Math.PI * 2.5 + phase)) * env, 0.04, 0.16);
    });
    const waveform = Array.from({ length: waveformCount }, (_, i) => {
      const t = i / (waveformCount - 1);
      const env = Math.sin(t * Math.PI);
      return clamp(Math.sin(t * Math.PI * 3 + phase) * 0.08 * env, -0.15, 0.15);
    });
    return {
      isPlaying: false,
      isLiveAnalyser: false,
      amplitude: 0.06,
      peak: 0.08,
      bass: 0.06,
      mid: 0.06,
      treble: 0.05,
      phase,
      songTimeSec: songTime,
      bands,
      waveform,
    };
  }

  const bpm = params.bpm && params.bpm > 60 && params.bpm < 220 ? params.bpm : 114;
  const beatPos = (songTime * bpm) / 60;
  const beatFrac = beatPos - Math.floor(beatPos);
  const kickEnv = Math.exp(-beatFrac * 5.1);
  const snareFrac = beatPos * 0.5 + 0.5 - Math.floor(beatPos * 0.5 + 0.5);
  const snareEnv = Math.exp(-snareFrac * 6.4);
  const hihatEnv = Math.pow(0.5 + 0.5 * Math.sin(beatPos * Math.PI * 4), 2);
  const phraseSway = 0.72 + 0.28 * Math.sin(songTime * 0.85);
  const phase = beatPos * Math.PI * 2;

  const bands = Array.from({ length: barCount }, (_, i) => {
    const norm = barCount === 1 ? 0.5 : i / (barCount - 1);
    const bassWeight = Math.max(0, 1 - norm * 2.35) * kickEnv * 0.86;
    const midWeight = Math.exp(-Math.pow((norm - 0.45) / 0.28, 2)) * (0.42 + snareEnv * 0.56);
    const airWeight = Math.max(0, (norm - 0.55) * 2.05) * (0.28 + hihatEnv * 0.56);
    const harmonic =
      0.15 * Math.sin(phase + i * 0.58) + 0.09 * Math.cos(songTime * 4.1 - i * 0.44);
    const level = (0.16 + bassWeight + midWeight * 0.68 + airWeight * 0.54 + harmonic) * phraseSway;
    return clamp(level, 0.08, 0.98);
  });

  const bass = clamp(bands.slice(0, Math.max(1, Math.floor(barCount * 0.25))).reduce((a, b) => a + b, 0) / Math.max(1, Math.floor(barCount * 0.25)), 0, 1);
  const midStart = Math.floor(barCount * 0.25);
  const midEnd = Math.max(midStart + 1, Math.floor(barCount * 0.7));
  const mid = clamp(bands.slice(midStart, midEnd).reduce((a, b) => a + b, 0) / Math.max(1, midEnd - midStart), 0, 1);
  const treble = clamp(bands.slice(midEnd).reduce((a, b) => a + b, 0) / Math.max(1, barCount - midEnd), 0, 1);
  const amplitude = clamp(bass * 0.44 + mid * 0.36 + treble * 0.2, 0.08, 0.98);
  const peak = clamp(amplitude * 1.15 + kickEnv * 0.12, 0.1, 1);

  const waveform = Array.from({ length: waveformCount }, (_, i) => {
    const t = i / (waveformCount - 1);
    const env = Math.sin(t * Math.PI);
    const carrier =
      Math.sin(t * Math.PI * 5.0 + phase * 0.85) * 0.55 +
      Math.sin(t * Math.PI * 11.0 - phase * 1.35) * 0.3 +
      Math.cos(t * Math.PI * 17.0 + songTime * 6.5) * 0.15;
    return clamp(carrier * (0.25 + amplitude * 0.75) * env, -1, 1);
  });

  return {
    isPlaying: true,
    isLiveAnalyser: false,
    amplitude,
    peak,
    bass,
    mid,
    treble,
    phase,
    songTimeSec: songTime,
    bands,
    waveform,
  };
}
