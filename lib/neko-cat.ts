// Pure geometry, locked ginger-tabby palette, and animation-state helpers for the Neko pixel-art hero cat.
// Matches the 224x148 Neko canvas layout (ground/ledge at y = 116, tail overhang y = 116..148).

export const NEKO_WIDTH = 224;
export const NEKO_HEIGHT = 148;
export const NEKO_LEDGE_Y = 116;
export const NEKO_OVERHANG_PX = NEKO_HEIGHT - NEKO_LEDGE_Y; // 32 logical px below banner edge
export const NEKO_TIMELINE_DURATION = 34;
// Scene markers: Look (0), Groom (5.4), Play Yarn (11.2), Stretch (18.6), Yawn (22.0), Nap (26.2)
export const NEKO_SCENE_MARKERS = [0, 5.4, 11.2, 18.6, 22.0, 26.2] as const;

export type NekoCatState = 'idle' | 'playing' | 'buffering';

export interface NekoPalette {
  F: string; // warm marmalade ginger base fur
  D: string; // deep roasted-ginger shadow
  M: string; // cinnamon tabby stripes & forehead "M"
  H: string; // sunlit apricot highlight
  W: string; // crisp warm white chest bib, belly, muzzle, socks, ear tufts & tail tip
  S: string; // soft warm cream shadow on white fur
  K: string; // deep espresso ink (eyes, nose outline, mouth line)
  E: string; // crisp 1px dark-espresso outer silhouette outline
  G: string; // coral-pink raised paw toe beans
  T: string; // rosy tongue
  innerEar: string; // warm coral-pink inner ear
  haunchShade: string; // warm shaded ginger on flank/haunch
  whiskerMain: string; // warm crisp white whisker
  whiskerMid: string; // soft cream whisker
  eyeIris: string; // warm amber-hazel iris
  eyeDeep: string; // deep espresso pupil
  eyeRim: string; // golden amber lower eye gleam
  mouthInterior: string; // warm rosy mouth cavity
  tongueLight: string; // sunlit pink tongue highlight
  tongueShade: string; // deeper rose tongue shade
  shadow: string; // subtle grounded contact shadow (only theme-adaptive token)
  ballShadow: string; // yarn ball contact shadow (only theme-adaptive token)
  ballOuter: string; // complementary teal yarn outline
  ballBody: string; // complementary teal yarn body
  ballHighlight: string; // soft aqua yarn highlight
  ballShade: string; // deep teal yarn shade
  noteColor: string; // music note accent
}

/**
 * Locked ginger tabby with white patches palette.
 * EVERY coat, stripe, patch, eye, nose, whisker, mouth, yarn-ball, and outline token
 * is 100% identical across light and dark themes. Only subtle ground/ball shadow alpha adapts.
 */
export const LOCKED_GINGER_TABBY_COAT: Omit<NekoPalette, 'shadow' | 'ballShadow'> = Object.freeze({
  F: '#ee8933',
  D: '#bf5719',
  M: '#aa4111',
  H: '#ffc078',
  W: '#fffaf3',
  S: '#edd6be',
  K: '#24150d',
  E: '#2e1b11',
  G: '#f28b82',
  T: '#ea6c72',
  innerEar: '#f7a69c',
  haunchShade: '#d96e20',
  whiskerMain: '#fffaf2',
  whiskerMid: '#f3e1cf',
  eyeIris: '#9c622b',
  eyeDeep: '#1a0f09',
  eyeRim: '#eab363',
  mouthInterior: '#542423',
  tongueLight: '#f69aa0',
  tongueShade: '#c44d56',
  ballOuter: '#1f5c6b',
  ballBody: '#5eb6c4',
  ballHighlight: '#bceef5',
  ballShade: '#348191',
  noteColor: '#e5531a',
});

export function getNekoPalette(day: boolean): NekoPalette {
  return {
    ...LOCKED_GINGER_TABBY_COAT,
    shadow: day ? 'rgba(46, 27, 17, 0.16)' : 'rgba(0, 0, 0, 0.44)',
    ballShadow: day ? 'rgba(46, 27, 17, 0.2)' : 'rgba(0, 0, 0, 0.36)',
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
  groom: number;
  groomPhase: number;
  look: number;
  lookDir: number;
  hx: number;
  hy: number;
  turn: number;
  angle: number;
  blink: number;
  ballX: number;
  ballY: number;
  ballSquash: number;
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
  tailWavePhase: number;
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
  return NEKO_SCENE_MARKERS.find((v) => v > q + 0.25) ?? 0;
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
      : ((songTimeSec * 116) / 60) * Math.PI * 2;
  const beatPos = songPhase / (Math.PI * 2);
  const beatFrac = ((beatPos % 1) + 1) % 1;
  const kickEnv = Math.exp(-beatFrac * 4.0);
  const activePlaying = catState === 'playing' && (!hasAudioInput || energy > 0.015 || peak > 0.02);
  const beatPulse = activePlaying
    ? clamp(kickEnv * (0.34 + bass * 0.96) + Math.max(0, peak - 0.5) * 0.78, 0, 1)
    : 0;

  let hips = 0;
  let chest = 0;
  let play = 0;
  let stretch = 0;
  let yawn = 0;
  let sleep = 0;
  let meow = 0;
  let groom = 0;
  let groomPhase = 0;
  let look = 0;
  let lookDir = 0;
  let reach = 0;
  let lift = 0;
  let ballX = 24;
  let ballY = 107;
  let ballSquash = 0;
  let ballSpin = -ballX * 0.2;
  let bobChest = 0;
  let bobHip = 0;
  let bobHead = 0;
  let bobShoulder = 0;
  let bobAngle = 0;
  let earTwitchLeft = 0;
  let earTwitchRight = 0;
  let whiskerVib = 0;
  const wavePhase = tailPhase !== undefined ? tailPhase : t * 1.65;
  let tailSwing = Math.sin(wavePhase);
  let eyeBoost = 0;

  if (manualOverride) {
    // Interactive 34-second showcase loop:
    // 0.0..5.4: Look around  | 5.4..11.2: Groom face  | 11.2..18.6: Play yarn
    // 18.6..22.0: Stretch    | 22.0..26.2: Yawn       | 26.2..34.0: Nap
    look = pulse(q, 0.0, 0.6, 4.6, 5.4);
    lookDir = Math.sin((q / 5.4) * Math.PI * 2.2) * 0.85 * look;

    groom = pulse(q, 5.2, 6.0, 10.2, 11.2);
    groomPhase = (q - 5.2) * 2.4;

    hips = pulse(q, 5.0, 6.0, 10.5, 11.1) * 0.35 + pulse(q, 10.8, 11.5, 17.6, 18.7);
    chest = pulse(q, 5.0, 5.9, 10.4, 11.1) * 0.45 + pulse(q, 10.9, 11.6, 17.4, 18.6);
    play = pulse(q, 11.1, 11.8, 17.0, 18.0);
    stretch = pulse(q, 18.4, 19.4, 20.8, 21.9);
    yawn = pulse(q, 21.9, 22.9, 24.4, 25.8);
    sleep = pulse(q, 25.9, 27.4, 32.2, 33.8);
    meow = pulse(q, 1.0, 1.5, 2.2, 2.9) * 0.42;

    const u = ((((q - 11.2) % 2.15) + 2.15) % 2.15) / 2.15;
    reach = play * pulse(u, 0.14, 0.36, 0.43, 0.62);
    lift = play * pulse(u, 0.1, 0.29, 0.37, 0.58) * 16;
    const hit = clamp((u - 0.39) / 0.46);
    if (u < 0.39) {
      ballX = mix(10, 37, ease(u / 0.39));
      ballY = 107;
      ballSquash = 0;
    } else if (u < 0.85) {
      ballX = mix(37, 10, 1 - (1 - hit) ** 2);
      const b1 = hit < 0.62 ? Math.sin((hit / 0.62) * Math.PI) : 0;
      const b2 = hit >= 0.62 ? Math.sin(((hit - 0.62) / 0.38) * Math.PI) * 0.38 : 0;
      ballY = 107 - (b1 + b2) * 19;
      ballSquash =
        (Math.exp(-(((hit - 0.62) / 0.065) ** 2)) * 0.9 +
          Math.exp(-(((hit - 0.98) / 0.06) ** 2)) * 0.5) *
        play;
    } else {
      const st = ease((u - 0.85) / 0.15);
      ballX = mix(10, 14, st);
      ballY = 107;
      ballSquash = 0;
    }
    ballSpin = -ballX * 0.26;
    earTwitchLeft = Math.max(0, Math.sin(t * 1.9 - 1.4)) ** 18;
    earTwitchRight = Math.max(0, Math.sin(t * 1.9 + 1.8)) ** 18;
    whiskerVib = Math.sin(t * 2.2) * 1.25;
    tailSwing = Math.sin(wavePhase * (play > 0.2 ? 1.8 : sleep > 0.5 ? 0.55 : 1.0));

    if (activePlaying && play > 0.2) {
      bobChest = -beatPulse * (1.2 + bass * 2.0) * play;
      bobHead = -beatPulse * (1.1 + bass * 1.8) * play;
      eyeBoost = peak * 0.6 * play;
    }
  } else if (catState === 'playing') {
    // Active playback: fluid 60 FPS 4-beat yarn-batting with cohesive groove, bounce squash & travelling tail whip
    hips = 1;
    chest = 1;
    play = 1;

    if (activePlaying) {
      const phraseU = (((beatPos % 4) + 4) % 4) / 4;
      const energyCurve = clamp(0.32 + energy * 0.68, 0, 1);

      // Cohesive whole-body beat groove: chest, shoulder, hip & head move TOGETHER smoothly
      const grooveWave = Math.sin(songPhase);
      const halfGroove = Math.sin(songPhase * 0.5);
      const bobAmt = 0.95 + energy * 2.1 + beatPulse * (1.0 + bass * 1.5);
      const bodyBounce = -grooveWave * bobAmt * 0.58 - beatPulse * (0.85 + bass * 1.15);

      bobHip = bodyBounce * 0.65;
      bobChest = bodyBounce;
      bobShoulder = bodyBounce * 0.92;
      bobHead = bodyBounce * 0.96 + Math.sin(songPhase - 0.28) * (0.35 + energy * 0.5);
      bobAngle = -0.02 + halfGroove * (0.03 + energy * 0.04) - beatPulse * 0.024;

      // Crouch anticipation -> cock-back -> snappy swat -> follow-through
      const crouch = pulse(phraseU, 0.04, 0.18, 0.27, 0.36) * (1.8 + energyCurve * 1.4);
      bobChest += crouch;
      bobHead += crouch * 0.88;
      bobShoulder += crouch * 0.72;

      const reachWave = phraseU >= 0.2 && phraseU <= 0.57 ? pulse(phraseU, 0.2, 0.38, 0.43, 0.57) : 0;
      reach = reachWave * (0.62 + energyCurve * 0.38);
      lift = pulse(phraseU, 0.16, 0.32, 0.41, 0.56) * (9 + energyCurve * 8.5 + beatPulse * 2.5);

      // Yarn ball position, silky 2-bounce parabolic roll & impact squash
      const nearX = 36;
      const farX = mix(22, 8, energyCurve);
      if (phraseU < 0.41) {
        const rollT = ease(phraseU / 0.41);
        ballX = mix(farX + 4, nearX, rollT);
        ballY = 107;
        ballSquash = 0;
      } else if (phraseU < 0.84) {
        const hitT = (phraseU - 0.41) / 0.43;
        ballX = mix(nearX, farX, 1 - (1 - hitT) ** 2.15);
        const bounce1 = hitT < 0.62 ? Math.sin((hitT / 0.62) * Math.PI) : 0;
        const bounce2 = hitT >= 0.62 ? Math.sin(((hitT - 0.62) / 0.38) * Math.PI) * 0.38 : 0;
        const arcHeight = 9 + energyCurve * 11 + bass * 4.5;
        ballY = 107 - (bounce1 + bounce2) * arcHeight;
        // Squash briefly right as the ball strikes the ledge
        const impact1 = Math.exp(-(((hitT - 0.62) / 0.055) ** 2));
        const impact2 = Math.exp(-(((hitT - 0.98) / 0.05) ** 2)) * 0.55;
        const swatImpact = Math.exp(-(((hitT - 0.01) / 0.04) ** 2)) * 0.45;
        ballSquash = clamp((impact1 + impact2 + swatImpact) * (0.45 + energyCurve * 0.55), 0, 1);
      } else {
        const settleT = ease((phraseU - 0.84) / 0.16);
        ballX = mix(farX, farX + 4, settleT);
        ballY = 107;
        ballSquash = 0;
      }
      ballSpin =
        -ballX * 0.3 -
        (phraseU >= 0.41 && phraseU < 0.84 ? ((phraseU - 0.41) / 0.43) * Math.PI * 2.4 : 0);

      // Cute happy smile; gentle occasional chirp on bright vocal peaks
      const chirpWindow = Math.max(0, Math.sin(songPhase * 0.25 - 0.8)) ** 4;
      meow = clamp((mid * 0.45 + peak * 0.3 - 0.48) * 0.9 * chirpWindow, 0, 0.22);

      // Crisp alternating ear flicks synced to treble/hi-hat hits
      const leftPhase = Math.max(0, Math.sin(songPhase * 0.5)) ** 2;
      const rightPhase = Math.max(0, Math.sin(songPhase * 0.5 + Math.PI)) ** 2;
      earTwitchLeft = clamp(treble * 0.72 * leftPhase + beatPulse * 0.18, 0, 0.85);
      earTwitchRight = clamp(treble * 0.72 * rightPhase + beatPulse * 0.15, 0, 0.85);

      whiskerVib = Math.sin(songPhase) * (0.45 + treble * 0.75);
      tailSwing = Math.sin(wavePhase) * (0.65 + energy * 0.58 + bass * 0.26);
      eyeBoost = clamp(0.2 + energy * 0.36 + beatPulse * 0.22, 0, 0.7);
    } else {
      // Quiet intro / fade gap while playing: calm alert poise, resting ball
      ballX = 28;
      ballY = 107;
      ballSquash = 0;
      ballSpin = -ballX * 0.2;
      tailSwing = Math.sin(wavePhase) * 0.25;
      whiskerVib = 0;
    }
  } else if (catState === 'buffering') {
    // Buffering: calm loaf, attentive head sway, slow tail drift
    look = 0.6;
    lookDir = Math.sin(t * 0.8) * 0.45;
    earTwitchLeft = Math.max(0, Math.sin(t * 1.8 - 1.6)) ** 20;
    earTwitchRight = Math.max(0, Math.sin(t * 1.8 + 1.6)) ** 20;
    whiskerVib = Math.sin(t * 1.6) * 0.7;
    tailSwing = Math.sin(wavePhase) * 0.82;
  } else {
    // Rich autonomous 30-second resting life cycle:
    // 0.0..6.0: Curious look-around  | 6.0..12.2: Face groom with raised white paw
    // 12.2..16.2: Big stretch        | 16.2..19.6: Cozy yawn
    // 19.6..28.8: Curled breathing nap with Zzzs | 28.8..30.0: Soft wake-up
    const iq = ((t % 30) + 30) % 30;
    look = pulse(iq, 0.0, 0.7, 5.2, 6.2) + pulse(iq, 28.6, 29.3, 29.8, 30.0);
    lookDir = Math.sin((iq / 6.0) * Math.PI * 2.15) * 0.82 * clamp(look, 0, 1);

    groom = pulse(iq, 5.9, 6.8, 11.2, 12.2);
    groomPhase = (iq - 5.9) * 2.4;

    // Slight chest/hip perch during grooming so the paw sits cleanly beside the cheek
    chest = groom * 0.48;
    hips = groom * 0.25;

    meow = pulse(iq, 1.8, 2.3, 3.0, 3.6) * 0.38;
    stretch = pulse(iq, 12.2, 13.3, 14.9, 16.1) * 0.92;
    yawn = pulse(iq, 16.2, 17.4, 18.4, 19.6);
    sleep = pulse(iq, 19.5, 21.1, 27.6, 29.0);

    // Subtle ear perks when looking around or resting
    const lookPerk = look * (Math.max(0, Math.sin(iq * 1.6)) ** 6) * 0.55;
    earTwitchLeft = clamp(Math.max(0, Math.sin(t * 1.8 - 1.8)) ** 20 + lookPerk, 0, 0.8);
    earTwitchRight = clamp(Math.max(0, Math.sin(t * 1.8 + 1.8)) ** 20, 0, 0.8);
    whiskerVib = Math.sin(t * 2.0) * (sleep > 0.5 ? 0.35 : 1.0);
    tailSwing = Math.sin(wavePhase) * (sleep > 0.5 ? 0.55 : groom > 0.2 ? 0.72 : 0.92);
  }

  const breath =
    catState === 'playing' && !manualOverride
      ? Math.sin(songPhase * 0.5) * (0.28 + energy * 0.42)
      : Math.sin(t * (sleep > 0.5 ? 1.4 : catState === 'buffering' ? 1.8 : 2.35));

  // Rhythmic cheek-wash arc during grooming
  const washNod = groom > 0.15 ? Math.sin(groomPhase * Math.PI * 2) : 0;

  const shoulder = 90 - 8 * stretch - 4 * reach + bobShoulder;
  const chestY =
    92 -
    27 * chest +
    breath * (sleep > 0.5 ? 1.7 : 0.9) +
    2.5 * reach +
    2.0 * groom +
    bobChest;
  const hipY = 92 - 27 * hips - 12 * stretch + breath * 0.65 + bobHip;

  const hx = 69 - 7 * play - 3.5 * reach - 8 * stretch + lookDir * 2.5 - groom * 2.0;
  const hy =
    82 -
    29 * chest +
    2.5 * reach +
    5 * stretch +
    7 * sleep -
    8 * yawn +
    groom * (4 + washNod * 1.8) +
    breath * 0.85 +
    bobHead;

  const dx = ballX - hx;
  const dy = ballY - hy;

  const turn = clamp(
    play * clamp(dx / 42, -0.68, 0.42) +
      lookDir * 0.46 -
      0.24 * groom -
      0.32 * sleep -
      0.15 * stretch,
    -0.75,
    0.65,
  );

  const angle =
    play * clamp(-Math.atan2(dy, maxPositive(dx)) * 0.24, -0.18, 0.06) +
    0.14 * yawn +
    groom * (0.06 + washNod * 0.07) -
    0.08 * sleep +
    lookDir * 0.05 +
    bobAngle;

  const blinkPeriod = catState === 'buffering' && !manualOverride ? 2.6 : 3.7;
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
    groom,
    groomPhase,
    look: clamp(look, 0, 1),
    lookDir,
    hx,
    hy,
    turn,
    angle,
    blink,
    ballX,
    ballY,
    ballSquash,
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
    tailWavePhase: wavePhase,
    eyeBoost,
    ballSpin,
  };
}

function maxPositive(dx: number): number {
  return Math.max(16, -dx);
}

export interface NekoNearForelegPose {
  groomBlend: number;
  pawInFrontOfHead: boolean;
  sx: number;
  sy: number;
  ex: number;
  ey: number;
  px: number;
  py: number;
  pawRaised: boolean;
  showBeans: boolean;
}

export function computeNearForelegPose(s: NekoPose): NekoNearForelegPose {
  const sx = s.shoulder - 4;
  const sy = s.chest - 2;
  const groomBlend = ease(clamp((s.groom - 0.12) / 0.52, 0, 1));
  const pawInFrontOfHead = groomBlend >= 0.35;

  const lickWave = Math.sin(s.groomPhase * Math.PI * 2);
  const rubCos = Math.cos(s.groomPhase * Math.PI * 2);

  // Unified near foreleg tracks grounded stance, play batting reach (-38), OR smoothly lifts cheek-side for licking
  const groundPx = 61 + 23 * s.up - 19 * s.stretch - 38 * s.reach;
  const groundPy = 110 - s.lift * 0.85;
  const groundEx = mix(sx, groundPx, 0.5) + mix(6, 2, s.up);
  const groundEy = mix(sy, groundPy, 0.5) - 2 * s.reach;

  const groomEx = s.shoulder - 8;
  const groomEy = s.chest + 12;
  const groomPx = s.hx - 7.5 + lickWave * 2.8 + rubCos * 1.1;
  const groomPy = s.hy + 11.5 + lickWave * 3.0 + rubCos * 0.6;

  const px = mix(groundPx, groomPx, groomBlend);
  const py = mix(groundPy, groomPy, groomBlend);
  const ex = mix(groundEx, groomEx, groomBlend);
  const ey = mix(groundEy, groomEy, groomBlend);

  const pawRaised = !pawInFrontOfHead && s.lift > 7.5;
  const showBeans = pawRaised && s.reach > 0.25;

  return {
    groomBlend,
    pawInFrontOfHead,
    sx,
    sy,
    ex,
    ey,
    px,
    py,
    pawRaised,
    showBeans,
  };
}

export function shouldDrawNearHindleg(s: NekoPose): boolean {
  return Math.max(s.up, s.stretch) > 0.05;
}
