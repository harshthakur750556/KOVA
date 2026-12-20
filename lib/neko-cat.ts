// Pure geometry, palette, and animation-state helpers for the Neko pixel-art hero cat.
// Matches the exact 224x148 Neko canvas design (ground/ledge at y = 116, tail overhang y = 116..148).

export const NEKO_WIDTH = 224;
export const NEKO_HEIGHT = 148;
export const NEKO_LEDGE_Y = 116;
export const NEKO_OVERHANG_PX = NEKO_HEIGHT - NEKO_LEDGE_Y; // 32 logical px below banner edge
export const NEKO_TIMELINE_DURATION = 32;
export const NEKO_SCENE_MARKERS = [0, 3, 5.7, 15.8, 19.7, 23.3, 29.8] as const;

export type NekoCatState = 'idle' | 'playing' | 'buffering';

export interface NekoPalette {
  F: string; // base fur
  D: string; // dark shade
  M: string; // mid stripe
  H: string; // highlight
  W: string; // white chest / muzzle / socks
  S: string; // soft shadow
  K: string; // ink (eyes, nose, mouth)
  E: string; // external 1px silhouette outline
  G: string; // raised paw pads
  T: string; // tongue
  innerEar: string;
  haunchShade: string;
  whiskerMain: string;
  whiskerMid: string;
  shadow: string;
  ballShadow: string;
  ballOuter: string;
  ballBody: string;
}

export function getNekoPalette(day: boolean): NekoPalette {
  if (day) {
    return {
      F: '#dedbd4',
      D: '#aaa7a0',
      M: '#bdbab4',
      H: '#f2efe8',
      W: '#fffefa',
      S: '#d4d1cb',
      K: '#202024',
      E: '#77746e',
      G: '#c6c3bc',
      T: '#af9295',
      innerEar: '#bfaeaa',
      haunchShade: '#d1cec7',
      whiskerMain: '#c6c3bc',
      whiskerMid: '#c6c3bc',
      shadow: 'rgba(20, 20, 26, 0.08)',
      ballShadow: 'rgba(20, 20, 26, 0.14)',
      ballOuter: '#77747c',
      ballBody: '#9999a4',
    };
  }
  return {
    F: '#28282e',
    D: '#16161b',
    M: '#42424b',
    H: '#62626d',
    W: '#f5f5f7',
    S: '#c9c9d0',
    K: '#101014',
    E: '#d5d5de',
    G: '#393941',
    T: '#a3a3ae',
    innerEar: '#777782',
    haunchShade: '#303037',
    whiskerMain: '#bcbcc4',
    whiskerMid: '#d6d6dc',
    shadow: 'rgba(0, 0, 0, 0.42)',
    ballShadow: 'rgba(0, 0, 0, 0.35)',
    ballOuter: '#f5f5f7',
    ballBody: '#555561',
  };
}

export const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const ease = (x: number): number => {
  const c = clamp(x);
  return c * c * (3 - 2 * c);
};
export const pulse = (t: number, a: number, b: number, d: number, e: number): number =>
  ease((t - a) / (b - a)) * (1 - ease((t - d) / (e - d)));

export interface NekoAudioSync {
  amplitude: number;
  peak?: number;
  bass?: number;
  mid?: number;
  treble?: number;
  phase?: number;
  songTimeSec?: number;
}

export interface NekoPose {
  up: number;
  hip: number;
  chest: number;
  shoulder: number;
  play: number;
  reach: number;
  lift: number;
  stretch: number;
  sleep: number;
  yawn: number;
  meow: number;
  hx: number;
  hy: number;
  turn: number;
  angle: number;
  blink: number;
  ballX: number;
  ballY: number;
  dx: number;
  dy: number;
  beatPulse: number;
  energy: number;
  bass: number;
  mid: number;
  treble: number;
  earTwitchLeft: number;
  earTwitchRight: number;
  whiskerVib: number;
  tailSwing: number;
  eyeBoost: number;
  ballSpin: number;
}

export interface ComputeNekoPoseInput {
  timeSec: number;
  sceneQ: number;
  catState: NekoCatState;
  manualOverride: boolean;
  audioAmplitude?: number;
  audio?: NekoAudioSync;
  tailPhase?: number;
}

export function getNextSceneMarker(currentQ: number): number {
  const q = ((currentQ % NEKO_TIMELINE_DURATION) + NEKO_TIMELINE_DURATION) % NEKO_TIMELINE_DURATION;
  return NEKO_SCENE_MARKERS.find((v) => v > q + 0.2) ?? 0;
}

export function computeNekoPose({
  timeSec: t,
  sceneQ,
  catState,
  manualOverride,
  audioAmplitude,
  audio,
  tailPhase,
}: ComputeNekoPoseInput): NekoPose {
  const q = ((sceneQ % NEKO_TIMELINE_DURATION) + NEKO_TIMELINE_DURATION) % NEKO_TIMELINE_DURATION;

  const hasAudioInput = audio !== undefined || audioAmplitude !== undefined;
  const amp = clamp(audio?.amplitude ?? audioAmplitude ?? 0, 0, 1);
  const bass = clamp(audio?.bass ?? amp * 0.9, 0, 1);
  const mid = clamp(audio?.mid ?? amp * 0.85, 0, 1);
  const treble = clamp(audio?.treble ?? amp * 0.75, 0, 1);
  const peak = clamp(audio?.peak ?? amp, 0, 1);
  const energy = clamp(amp * 0.45 + bass * 0.35 + mid * 0.2, 0, 1);
  const songTimeSec = Math.max(0, Number.isFinite(audio?.songTimeSec) ? (audio?.songTimeSec as number) : t);
  const songPhase =
    audio?.phase !== undefined && Number.isFinite(audio.phase)
      ? audio.phase
      : ((songTimeSec * 114) / 60) * Math.PI * 2;
  const beatPos = songPhase / (Math.PI * 2);
  const beatFrac = ((beatPos % 1) + 1) % 1;
  const kickEnv = Math.exp(-beatFrac * 4.2);
  const activePlaying = catState === 'playing' && (!hasAudioInput || energy > 0.015 || peak > 0.02);
  const beatPulse = activePlaying
    ? clamp(kickEnv * (0.3 + bass * 0.95) + Math.max(0, peak - 0.52) * 0.75, 0, 1)
    : 0;

  let hips = 0;
  let chest = 0;
  let play = 0;
  let stretch = 0;
  let yawn = 0;
  let sleep = 0;
  let meow = 0;
  let reach = 0;
  let lift = 0;
  let ballX = 24;
  let ballY = 107;
  let ballSpin = -ballX * 0.2;
  let bobChest = 0;
  let bobHip = 0;
  let bobHead = 0;
  let bobShoulder = 0;
  let bobAngle = 0;
  let earTwitchLeft = 0;
  let earTwitchRight = 0;
  let whiskerVib = 0;
  let tailSwing = Math.sin(t * 1.5);
  let eyeBoost = 0;

  if (manualOverride) {
    // Exact original 32-second interactive scene timeline
    hips = pulse(q, 3, 4.2, 14.6, 16.2);
    chest = pulse(q, 3.5, 5, 14, 15.7);
    play = pulse(q, 5, 5.7, 13.2, 14);
    stretch = pulse(q, 15.8, 17, 18.1, 19.5);
    yawn = pulse(q, 19.7, 21, 21.8, 23.3);
    sleep = pulse(q, 23, 24.8, 29.8, 31.8);
    meow = pulse(q, 0.5, 1, 2, 2.7);

    const u = ((((q - 5.7) % 2.55) + 2.55) % 2.55) / 2.55;
    reach = play * pulse(u, 0.16, 0.41, 0.48, 0.75);
    lift = play * pulse(u, 0.1, 0.29, 0.37, 0.67) * 15;
    const hit = clamp((u - 0.42) / 0.58);
    ballX = u < 0.42 ? mix(8, 38, ease(u / 0.42)) : mix(38, 8, 1 - (1 - hit) ** 2);
    ballY = 107 - Math.abs(Math.sin(hit * Math.PI * 2)) * 18 * (1 - hit);
    ballSpin = -ballX * 0.2;
    earTwitchLeft = Math.max(0, Math.sin(t * 1.8 - 1.8)) ** 22;
    earTwitchRight = Math.max(0, Math.sin(t * 1.8 + 1.8)) ** 22;
    whiskerVib = Math.sin(t * 2) * 1.5;
    tailSwing = Math.sin(t * (play > 0.2 ? 3.5 : sleep > 0.5 ? 0.8 : 1.5));

    // If a song is actively playing while user inspects the play pose, keep subtle beat groove
    if (activePlaying && play > 0.2) {
      bobChest = -beatPulse * (1.2 + bass * 2.2) * play;
      bobHead = beatPulse * (1.5 + bass * 2.2) * play;
      eyeBoost = peak * 0.65 * play;
    }
  } else if (catState === 'playing') {
    // Active playback: locked strictly to live AudioWaveFrame beat phase, bass, mid, treble, and amplitude
    hips = 1;
    chest = 1;
    play = 1;

    if (activePlaying) {
      // 2-beat rally directly from the song clock (no modulo snapping on fluctuating amplitude)
      const barU = (((beatPos % 2) + 2) % 2) / 2;
      const strikeDrive = clamp(0.18 + energy * 0.95 + bass * 0.3, 0, 1.15);
      reach = pulse(barU, 0.14, 0.39, 0.47, 0.74) * clamp(0.25 + energy * 0.9, 0, 1);
      lift = pulse(barU, 0.08, 0.28, 0.37, 0.66) * (6 + energy * 11 + beatPulse * 4);

      const hit = clamp((barU - 0.42) / 0.58);
      const travel = mix(14, 38, clamp(0.2 + energy * 0.85, 0, 1));
      const ballRestX = 28;
      ballX =
        barU < 0.42
          ? mix(ballRestX - travel * 0.55, 38, ease(barU / 0.42))
          : mix(38, ballRestX - travel * 0.55, 1 - (1 - hit) ** 2);

      const arcAmp = 4 + amp * 12 + bass * 10 + peak * 5;
      ballY = 107 - Math.abs(Math.sin(hit * Math.PI * 2)) * arcAmp * (1 - hit) - beatPulse * 4;
      ballSpin = -ballX * 0.24 - songPhase * 0.45;

      // Bass & kick-locked body bounce and head nod
      bobChest = -beatPulse * (2.0 + bass * 4.4) + Math.sin(songPhase) * energy * 1.2;
      bobHip = -beatPulse * (1.0 + bass * 2.5) + Math.cos(songPhase) * energy * 0.8;
      bobShoulder = -beatPulse * (1.2 + energy * 2.2);
      bobHead = beatPulse * (2.6 + bass * 4.4) + Math.sin(songPhase * 0.5) * energy * 0.8;
      bobAngle = beatPulse * (0.09 + bass * 0.15) - energy * 0.04 * Math.sin(songPhase);

      // Mid/vocal energy triggers happy chirps on energetic swells
      meow = clamp((mid * 0.78 + amp * 0.42 - 0.22) * 1.15, 0, 0.72);

      // Treble/hi-hat energy triggers alternating crisp ear twitches
      const offBeat = Math.max(0, Math.sin(songPhase * 0.5));
      const onBeat = Math.max(0, -Math.sin(songPhase * 0.5));
      earTwitchLeft = clamp(treble * 1.25 * (0.35 + onBeat * 0.65) + beatPulse * 0.3, 0, 1);
      earTwitchRight = clamp(treble * 1.25 * (0.35 + offBeat * 0.65) + beatPulse * 0.25, 0, 1);

      // Whiskers vibrate gently with mid/treble energy
      whiskerVib = Math.sin(songPhase * 1.5) * (0.6 + treble * 1.4 + mid * 0.7);

      // Continuous integrated tail phase (or song-clock fallback for pure unit calls)
      const tp = tailPhase !== undefined ? tailPhase : songPhase * 0.85;
      tailSwing = Math.sin(tp) * (0.65 + amp * 0.55 + bass * 0.45) + beatPulse * 0.28 * Math.sign(Math.cos(tp) || 1);

      // Eyes widen slightly on energetic peaks
      eyeBoost = clamp(energy * 0.5 + peak * 0.65 * strikeDrive * 0.6, 0, 1);
    } else {
      // Track is playing, but current audio frame is silent (quiet intro / fade / pause gap):
      // Stay alert & poised with the ball resting calmly by the paw (never wild bouncing on silence).
      ballX = 28;
      ballY = 107;
      ballSpin = -ballX * 0.2;
      tailSwing = Math.sin(tailPhase ?? t * 1.1) * 0.22;
      whiskerVib = 0;
    }
  } else if (catState === 'buffering') {
    // Slow network / buffering: calm flat loaf with tail swaying below the ledge & slow blinking
    hips = 0;
    chest = 0;
    play = 0;
    sleep = 0;
    earTwitchLeft = Math.max(0, Math.sin(t * 1.8 - 1.8)) ** 22;
    earTwitchRight = Math.max(0, Math.sin(t * 1.8 + 1.8)) ** 22;
    whiskerVib = Math.sin(t * 1.6) * 0.8;
    tailSwing = Math.sin(tailPhase ?? t * 1.5) * 0.85;
  } else {
    // Idle: peaceful loaf with tail draping down off the ledge, cycling gently into yawn & curled sleep
    const iq = t % 24;
    meow = pulse(iq, 1.5, 2.0, 2.9, 3.6) * 0.45;
    stretch = pulse(iq, 6.2, 7.2, 8.2, 9.2) * 0.85;
    yawn = pulse(iq, 9.4, 10.6, 11.4, 12.6);
    sleep = pulse(iq, 12.4, 14.0, 20.6, 22.4);
    earTwitchLeft = Math.max(0, Math.sin(t * 1.8 - 1.8)) ** 22;
    earTwitchRight = Math.max(0, Math.sin(t * 1.8 + 1.8)) ** 22;
    whiskerVib = Math.sin(t * 2) * 1.2;
    tailSwing = Math.sin(tailPhase ?? t * (sleep > 0.5 ? 0.8 : 1.5));
  }

  const breath =
    catState === 'playing' && !manualOverride
      ? Math.sin(songPhase * 0.5) * (0.4 + energy * 0.9)
      : Math.sin(t * (sleep > 0.5 ? 1.45 : catState === 'buffering' ? 1.8 : 2.4));

  const shoulder = 90 - 8 * stretch - 5 * reach + bobShoulder;
  const chestY = 92 - 27 * chest + breath * (sleep > 0.5 ? 1.7 : 1) + 4 * reach + bobChest;
  const hipY = 92 - 27 * hips - 12 * stretch + breath * 0.7 + bobHip;

  const hx = 69 - 7 * play - 5 * reach - 8 * stretch;
  const hy = 82 - 29 * chest + 5 * reach + 5 * stretch + 7 * sleep - 8 * yawn + breath + bobHead;

  const dx = ballX - hx;
  const dy = ballY - hy;

  const turn =
    play * clamp(dx / 35, -1, 1) -
    0.32 * sleep -
    0.15 * stretch +
    (catState === 'buffering' && !manualOverride ? Math.sin(t * 0.65) * 0.14 : 0);

  const angle =
    play * clamp(-Math.atan2(dy, Math.max(10, -dx)) * 0.48, -0.45, 0.1) +
    0.14 * yawn -
    0.08 * sleep +
    bobAngle;

  const blinkPeriod = catState === 'buffering' && !manualOverride ? 2.6 : 3.9;
  const blinkTime = t % blinkPeriod;
  const blink = blinkTime < 0.22 ? Math.sin((blinkTime / 0.22) * Math.PI) : 0;

  return {
    up: chest,
    hip: hipY,
    chest: chestY,
    shoulder,
    play,
    reach,
    lift,
    stretch,
    sleep,
    yawn,
    meow,
    hx,
    hy,
    turn,
    angle,
    blink,
    ballX,
    ballY,
    dx,
    dy,
    beatPulse,
    energy: activePlaying ? energy : 0,
    bass: activePlaying ? bass : 0,
    mid: activePlaying ? mid : 0,
    treble: activePlaying ? treble : 0,
    earTwitchLeft,
    earTwitchRight,
    whiskerVib,
    tailSwing,
    eyeBoost,
    ballSpin,
  };
}
