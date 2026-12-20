export type LogoMorphPhase = 'infinity' | 'trident' | 'bird_up' | 'bird_down' | 'infinity_loop';

export interface LogoBlockCoord {
  x: number;
  y: number;
  accent?: boolean;
}

// 16 dot-matrix blocks on an 80x40 grid morphing cleanly across:
// Infinity -> Trident -> Wing-flapping Bird (up/down) -> Moving Infinity Loop
export const KOVA_LOGO_FRAMES: Record<LogoMorphPhase, LogoBlockCoord[]> = {
  // 1. Classic Infinity (interlocking dual reels)
  infinity: [
    { x: 10.8, y: 0.8 },
    { x: 20.8, y: 0.8 },
    { x: 0.8, y: 10.8 },
    { x: 30.8, y: 10.8 },
    { x: 0.8, y: 20.8 },
    { x: 40.8, y: 20.8 },
    { x: 10.8, y: 30.8 },
    { x: 20.8, y: 30.8 },
    { x: 50.8, y: 0.8, accent: true },
    { x: 60.8, y: 0.8, accent: true },
    { x: 40.8, y: 10.8, accent: true },
    { x: 70.8, y: 10.8, accent: true },
    { x: 30.8, y: 20.8, accent: true },
    { x: 70.8, y: 20.8, accent: true },
    { x: 50.8, y: 30.8, accent: true },
    { x: 60.8, y: 30.8, accent: true },
  ],
  // 2. Trident (3 sharp vertical prongs + horizontal bar + central shaft)
  trident: [
    // Left prong
    { x: 15.8, y: 0.8 },
    { x: 15.8, y: 10.8 },
    { x: 15.8, y: 20.8 },
    // Crossbar left
    { x: 25.8, y: 20.8 },
    // Center shaft bottom
    { x: 35.8, y: 30.8 },
    // Right prong
    { x: 55.8, y: 0.8 },
    { x: 55.8, y: 10.8 },
    { x: 55.8, y: 20.8 },
    // Accent center spear + crossbar highlights
    { x: 35.8, y: 0.8, accent: true },
    { x: 35.8, y: 10.8, accent: true },
    { x: 35.8, y: 20.8, accent: true },
    { x: 45.8, y: 20.8, accent: true },
    { x: 15.8, y: 0.8, accent: true },
    { x: 55.8, y: 0.8, accent: true },
    { x: 35.8, y: 30.8, accent: true },
    { x: 25.8, y: 20.8, accent: true },
  ],
  // 3a. Wing-flapping Bird (wings raised high)
  bird_up: [
    // Left raised wing
    { x: 5.8, y: 0.8 },
    { x: 15.8, y: 5.8 },
    { x: 25.8, y: 12.8 },
    { x: 10.8, y: 10.8 },
    // Body & tail
    { x: 35.8, y: 20.8 },
    { x: 35.8, y: 30.8 },
    { x: 25.8, y: 22.8 },
    { x: 45.8, y: 22.8 },
    // Right raised wing + beak (accent)
    { x: 65.8, y: 0.8, accent: true },
    { x: 55.8, y: 5.8, accent: true },
    { x: 45.8, y: 12.8, accent: true },
    { x: 60.8, y: 10.8, accent: true },
    { x: 35.8, y: 10.8, accent: true },
    { x: 40.8, y: 15.8, accent: true },
    { x: 30.8, y: 15.8, accent: true },
    { x: 35.8, y: 25.8, accent: true },
  ],
  // 3b. Wing-flapping Bird (wings swept down)
  bird_down: [
    // Left swept-down wing
    { x: 5.8, y: 28.8 },
    { x: 15.8, y: 22.8 },
    { x: 25.8, y: 17.8 },
    { x: 10.8, y: 19.8 },
    // Body & head
    { x: 35.8, y: 14.8 },
    { x: 35.8, y: 24.8 },
    { x: 25.8, y: 25.8 },
    { x: 45.8, y: 25.8 },
    // Right swept-down wing + crest (accent)
    { x: 65.8, y: 28.8, accent: true },
    { x: 55.8, y: 22.8, accent: true },
    { x: 45.8, y: 17.8, accent: true },
    { x: 60.8, y: 19.8, accent: true },
    { x: 35.8, y: 5.8, accent: true },
    { x: 40.8, y: 12.8, accent: true },
    { x: 30.8, y: 12.8, accent: true },
    { x: 35.8, y: 30.8, accent: true },
  ],
  // 4. Moving Infinity Loop (ordered along the figure-8 path for travelling wave highlight)
  infinity_loop: [
    { x: 30.8, y: 10.8 },
    { x: 20.8, y: 0.8 },
    { x: 10.8, y: 0.8 },
    { x: 0.8, y: 10.8 },
    { x: 0.8, y: 20.8 },
    { x: 10.8, y: 30.8 },
    { x: 20.8, y: 30.8 },
    { x: 30.8, y: 20.8 },
    { x: 40.8, y: 10.8, accent: true },
    { x: 50.8, y: 0.8, accent: true },
    { x: 60.8, y: 0.8, accent: true },
    { x: 70.8, y: 10.8, accent: true },
    { x: 70.8, y: 20.8, accent: true },
    { x: 60.8, y: 30.8, accent: true },
    { x: 50.8, y: 30.8, accent: true },
    { x: 40.8, y: 20.8, accent: true },
  ],
};

export const KOVA_MORPH_SEQUENCE: LogoMorphPhase[] = [
  'infinity',
  'trident',
  'bird_up',
  'bird_down',
  'bird_up',
  'bird_down',
  'infinity_loop',
];

export const KOVA_LOGO_VIEWBOX = {
  width: 112,
  height: 56,
  padX: 16,
  padY: 8,
  nodeSize: 5.2,
} as const;

export interface LogoConduit {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  accent?: boolean;
}

export function mapLogoBlockCenter(block: LogoBlockCoord): { cx: number; cy: number } {
  return {
    cx: Number((block.x + KOVA_LOGO_VIEWBOX.padX + 4.2).toFixed(2)),
    cy: Number((block.y + KOVA_LOGO_VIEWBOX.padY + 4.2).toFixed(2)),
  };
}

export function getLogoConduitSegments(phase: LogoMorphPhase): LogoConduit[] {
  const blocks = KOVA_LOGO_FRAMES[phase];
  const centers = blocks.map(mapLogoBlockCenter);
  const segments: LogoConduit[] = [];

  if (phase === 'infinity' || phase === 'infinity_loop') {
    for (let i = 0; i < centers.length; i++) {
      const a = centers[i];
      const b = centers[(i + 1) % centers.length];
      const dist = Math.hypot(b.cx - a.cx, b.cy - a.cy);
      if (dist <= 26) {
        segments.push({
          x1: a.cx,
          y1: a.cy,
          x2: b.cx,
          y2: b.cy,
          accent: Boolean(blocks[i].accent || blocks[(i + 1) % blocks.length].accent),
        });
      }
    }
    return segments;
  }

  for (let i = 0; i < centers.length - 1; i++) {
    const a = centers[i];
    const b = centers[i + 1];
    const dist = Math.hypot(b.cx - a.cx, b.cy - a.cy);
    if (dist <= 24) {
      segments.push({
        x1: a.cx,
        y1: a.cy,
        x2: b.cx,
        y2: b.cy,
        accent: Boolean(blocks[i].accent && blocks[i + 1].accent),
      });
    }
  }
  return segments;
}

export function computeLogoMaxBounds(
  phase: LogoMorphPhase,
  maxScatter = 2.4,
  maxScale = 1.32,
): { minX: number; minY: number; maxX: number; maxY: number } {
  const half = (KOVA_LOGO_VIEWBOX.nodeSize * maxScale * Math.SQRT2) / 2;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const block of KOVA_LOGO_FRAMES[phase]) {
    const { cx, cy } = mapLogoBlockCenter(block);
    minX = Math.min(minX, cx - maxScatter - half);
    minY = Math.min(minY, cy - maxScatter - half);
    maxX = Math.max(maxX, cx + maxScatter + half);
    maxY = Math.max(maxY, cy + maxScatter + half);
  }
  return { minX, minY, maxX, maxY };
}

export function getTimeGreeting(hour: number): {
  title: string;
  subtitle: string;
  period: 'morning' | 'afternoon' | 'evening' | 'night';
} {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 5 && h < 12) {
    return {
      title: 'GOOD MORNING',
      subtitle: 'Fresh releases and curated mixes synced for your morning session.',
      period: 'morning',
    };
  }
  if (h >= 12 && h < 17) {
    return {
      title: 'GOOD AFTERNOON',
      subtitle: 'Live charts, artists, and studio playlists ready to spin.',
      period: 'afternoon',
    };
  }
  if (h >= 17 && h < 22) {
    return {
      title: 'GOOD EVENING',
      subtitle: 'Unwind with evening rotations, albums, and synced lyrics.',
      period: 'evening',
    };
  }
  return {
    title: 'LATE NIGHT',
    subtitle: 'After-hours soundtracks tuned for midnight focus and discovery.',
    period: 'night',
  };
}

// 5x5 crisp square-block bitmap font for Hero Greeting
const PIXEL_FONT_5X5: Record<string, string[]> = {
  A: ['.###.', '#...#', '#####', '#...#', '#...#'],
  B: ['####.', '#...#', '####.', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '.####'],
  D: ['####.', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '####.', '#....', '#####'],
  F: ['#####', '#....', '####.', '#....', '#....'],
  G: ['.####', '#....', '#..##', '#...#', '.####'],
  H: ['#...#', '#...#', '#####', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '#####'],
  J: ['..###', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '###..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '####.', '#....', '#....'],
  Q: ['.###.', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '####.', '#..#.', '#...#'],
  S: ['.####', '#....', '.###.', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  Y: ['#...#', '.#.#.', '..#..', '..#..', '..#..'],
  Z: ['#####', '...#.', '..#..', '.#...', '#####'],
  ' ': ['...', '...', '...', '...', '...'],
};

export interface PixelCell {
  x: number;
  y: number;
}

export function buildPixelTextGrid(text: string): { cells: PixelCell[]; width: number; height: number } {
  const upper = text.toUpperCase().trim();
  const cells: PixelCell[] = [];
  let cursorX = 0;

  for (let i = 0; i < upper.length; i++) {
    const ch = upper[i];
    const glyph = PIXEL_FONT_5X5[ch] || PIXEL_FONT_5X5[' '];
    const glyphWidth = glyph[0]?.length || 3;
    for (let row = 0; row < glyph.length; row++) {
      for (let col = 0; col < glyphWidth; col++) {
        if (glyph[row][col] === '#') {
          cells.push({ x: cursorX + col, y: row });
        }
      }
    }
    cursorX += glyphWidth + 1;
  }

  return {
    cells,
    width: Math.max(1, cursorX - 1),
    height: 5,
  };
}

export function computePixelGridViewBox(widthCols: number, heightRows: number, pad = 8): {
  minX: number;
  minY: number;
  vbWidth: number;
  vbHeight: number;
  viewBox: string;
} {
  const minX = -pad;
  const minY = -pad;
  const vbWidth = widthCols * 10 + pad * 2;
  const vbHeight = heightRows * 10 + pad * 2;
  return {
    minX,
    minY,
    vbWidth,
    vbHeight,
    viewBox: `${minX} ${minY} ${vbWidth} ${vbHeight}`,
  };
}

export type CatAnimationMode = 'dancing' | 'ball_play' | 'pouncing' | 'tail_groove';

export const CAT_ANIMATION_MODES: Array<{
  id: CatAnimationMode;
  label: string;
}> = [
  { id: 'dancing', label: 'Dancing' },
  { id: 'ball_play', label: 'Ball Play' },
  { id: 'pouncing', label: 'Pouncing' },
  { id: 'tail_groove', label: 'Vibing' },
];

export function getNextCatAnimationMode(current: CatAnimationMode): CatAnimationMode {
  const idx = CAT_ANIMATION_MODES.findIndex((m) => m.id === current);
  return CAT_ANIMATION_MODES[(idx + 1) % CAT_ANIMATION_MODES.length].id;
}

// 14x12 square-block pixel art White Cat poses
// W = white fur, E = eye, H = happy arc eye, N = orange nose/collar, S = soft shade, T = tail, P = raised paw
export const WHITE_CAT_GRID_A: string[] = [
  '..W.....W.....',
  '.WW.....WW....',
  '.WWWWWWWWW....',
  '.WWWWWWWWW....',
  '.WWEWWWEWW....',
  '.WWWWNWWWW....',
  '..WWWWWWW.....',
  '..WWWWWWW...T.',
  '.WWWWWWWWW..T.',
  '.WWWSWSWWW.TT.',
  '.WWWWWWWWW.T..',
  '..WW...WW.....',
];

export const WHITE_CAT_GRID_B: string[] = [
  '..W.....W.....',
  '.WW.....WW....',
  '.WWWWWWWWW....',
  '.WWWWWWWWW....',
  '.WWEWWWEWW....',
  '.WWWWNWWWW....',
  '..WWWWWWW....T',
  '..WWWWWWW...TT',
  '.WWWWWWWWW..T.',
  '.WWWSWSWWW.TT.',
  '.WWWWWWWWW.T..',
  '..WW...WW.....',
];

export const WHITE_CAT_DANCE_LEFT: string[] = [
  '..W.....W.....',
  '.WW.....WW....',
  '.WWWWWWWWW....',
  '.WWWWWWWWW....',
  '.WWHWWWHWW....',
  '.WWWWNWWWW....',
  'P.WWWWWWW.....',
  'PPWWWWWWW..T..',
  '..WWWWWWWW.TT.',
  '..WWSWSWWW..T.',
  '..WWWWWWWW....',
  '..WW....WW....',
];

export const WHITE_CAT_DANCE_RIGHT: string[] = [
  '..W.....W.....',
  '.WW.....WW....',
  '.WWWWWWWWW....',
  '.WWWWWWWWW....',
  '.WWHWWWHWW....',
  '.WWWWNWWWW....',
  '..WWWWWWW.PP..',
  '..WWWWWWWWP...',
  '.T.WWWWWWW....',
  '.TTWWSWSWW....',
  '..TWWWWWWW....',
  '..WW....WW....',
];

export const WHITE_CAT_SWAT_BALL: string[] = [
  '..............',
  '..W.....W.....',
  '.WW.....WW....',
  '.WWWWWWWWW....',
  '.WWEWWWEWW....',
  '.WWWWNWWWW....',
  '..WWWWWWW.PPP.',
  '..WWWWWWWW....',
  '.TTWWWWWWW....',
  '..TWWWSWSW....',
  '...WWWWWWW....',
  '...WW...WW....',
];

export const WHITE_CAT_POUNCE: string[] = [
  '..W.....W.....',
  '.WW.....WW....',
  '.WWWWWWWWW....',
  '.WWHWWWHWW....',
  '.WWWWNWWWW....',
  'P.WWWWWWW.P...',
  '.PWWWWWWWP....',
  '..WWWWWWW...TT',
  '..WWWSWSW..TT.',
  '..WWWWWWW.T...',
  '.WW.....WW....',
  '..............',
];

export function selectCatPoseGrid(mode: CatAnimationMode, frameTick: number): string[] {
  const step = Math.abs(frameTick) % 2;
  switch (mode) {
    case 'dancing':
      return step === 0 ? WHITE_CAT_DANCE_LEFT : WHITE_CAT_DANCE_RIGHT;
    case 'ball_play':
      return step === 0 ? WHITE_CAT_SWAT_BALL : WHITE_CAT_GRID_B;
    case 'pouncing':
      return step === 0 ? WHITE_CAT_POUNCE : WHITE_CAT_GRID_A;
    case 'tail_groove':
    default:
      return step === 0 ? WHITE_CAT_GRID_A : WHITE_CAT_GRID_B;
  }
}

// High-craft 18x16 rounded-dot cat sprites for the Home Hero canvas studio pod.
// Legend:
//   W = primary fur   S = soft fur shade / belly   I = blush inner ear
//   E = open eye      H = happy arc eye (^ ^)      B = blinked closed eye
//   N = nose / bell   C = collar band              K = whisker dot
//   P = paw           T = articulated tail
export const CAT_HQ_COLS = 18;
export const CAT_HQ_ROWS = 16;

export const HQ_CAT_IDLE_A: string[] = [
  '..W..........W....',
  '..WW........WW....',
  '.WIW..WWWW..WIW...',
  '.WIIWWWWWWWWIIW...',
  '.WWWWWWWWWWWWWW...',
  'KWWWEWWWWWWEWWWK..',
  '.WWWWWWNNWWWWWW...',
  'KWWWWWWSSWWWWWWK..',
  '...CCCCCNCCCC.....',
  '..WWWWWWWWWWWW..T.',
  '.WWWWWWSSWWWWWW.TT',
  '.WWWWWWSSWWWWWW..T',
  '.WWWWWSSSSWWWWW.TT',
  '..WWWWWWWWWWWW.TT.',
  '..PWWP....PWWP.T..',
  '...PP......PP.....',
];

export const HQ_CAT_IDLE_B: string[] = [
  '..W..........W....',
  '..WW........WW....',
  '.WIW..WWWW..WIW...',
  '.WIIWWWWWWWWIIW...',
  '.WWWWWWWWWWWWWW...',
  'KWWWEWWWWWWEWWWK..',
  '.WWWWWWNNWWWWWW...',
  'KWWWWWWSSWWWWWWK..',
  '...CCCCCNCCCC.....',
  '..WWWWWWWWWWWW...T',
  '.WWWWWWSSWWWWWW.TT',
  '.WWWWWWSSWWWWWW.T.',
  '.WWWWWSSSSWWWWWTT.',
  '..WWWWWWWWWWWW.T..',
  '..PWWP....PWWP....',
  '...PP......PP.....',
];

export const HQ_CAT_BLINK: string[] = [
  '..W..........W....',
  '..WW........WW....',
  '.WIW..WWWW..WIW...',
  '.WIIWWWWWWWWIIW...',
  '.WWWWWWWWWWWWWW...',
  'KWWWBWWWWWWBWWWK..',
  '.WWWWWWNNWWWWWW...',
  'KWWWWWWSSWWWWWWK..',
  '...CCCCCNCCCC.....',
  '..WWWWWWWWWWWW..T.',
  '.WWWWWWSSWWWWWW.TT',
  '.WWWWWWSSWWWWWW..T',
  '.WWWWWSSSSWWWWW.TT',
  '..WWWWWWWWWWWW.TT.',
  '..PWWP....PWWP.T..',
  '...PP......PP.....',
];

export const HQ_CAT_DANCE_L: string[] = [
  '..W..........W....',
  '..WW........WW....',
  '.WIW..WWWW..WIW...',
  '.WIIWWWWWWWWIIW...',
  '.WWWWWWWWWWWWWW...',
  'KWWWHWWWWWWHWWWK..',
  '.WWWWWWNNWWWWWW...',
  'KWWWWWWSSWWWWWWK..',
  '...CCCCCNCCCC.....',
  'PP.WWWWWWWWWWW..T.',
  'P.WWWWWSSWWWWWW.TT',
  '..WWWWWSSWWWWWW.T.',
  '..WWWWSSSSWWWW.TT.',
  '...WWWWWWWWWWW.T..',
  '...PWWP...PWWP....',
  '....PP.....PP.....',
];

export const HQ_CAT_DANCE_R: string[] = [
  '..W..........W....',
  '..WW........WW....',
  '.WIW..WWWW..WIW...',
  '.WIIWWWWWWWWIIW...',
  '.WWWWWWWWWWWWWW...',
  'KWWWHWWWWWWHWWWK..',
  '.WWWWWWNNWWWWWW...',
  'KWWWWWWSSWWWWWWK..',
  '...CCCCCNCCCC.....',
  '.T..WWWWWWWWWW.PP.',
  'TT.WWWWSSWWWWWW.P.',
  '.T.WWWWSSWWWWWW...',
  '.TTWWWSSSSWWWWW...',
  '..TWWWWWWWWWWW....',
  '...PWWP...PWWP....',
  '....PP.....PP.....',
];

export const HQ_CAT_SWAT: string[] = [
  '..................',
  '..W..........W....',
  '..WW........WW....',
  '.WIW..WWWW..WIW...',
  '.WIIWWWWWWWWIIW...',
  '.WWWWWWWWWWWWWW...',
  'KWWWEWWWWWWEWWWK..',
  '.WWWWWWNNWWWWWW...',
  '...CCCCCNCCCC..PP.',
  '.T.WWWWWWWWWWWW.P.',
  'TT.WWWWSSWWWWW....',
  '.T.WWWWSSWWWWW....',
  '..WWWWSSSSWWWW....',
  '..WWWWWWWWWWW.....',
  '...PWWP..PWWP.....',
  '....PP....PP......',
];

export const HQ_CAT_POUNCE_A: string[] = [
  '..W..........W....',
  '..WW........WW....',
  '.WIW..WWWW..WIW...',
  '.WIIWWWWWWWWIIW...',
  'KWWWHWWWWWWHWWWK..',
  '.WWWWWWNNWWWWWW...',
  '...CCCCCNCCCC.....',
  'P.WWWWWWWWWWWW.P..',
  '.PWWWWSSSSWWWWP.TT',
  '..WWWWSSSSWWWW.TT.',
  '...WWWWWWWWWW..T..',
  '...PWWP..PWWP.....',
  '....PP....PP......',
  '..................',
  '..................',
  '..................',
];

export const HQ_CAT_FRAMES = {
  idleA: HQ_CAT_IDLE_A,
  idleB: HQ_CAT_IDLE_B,
  blink: HQ_CAT_BLINK,
  danceL: HQ_CAT_DANCE_L,
  danceR: HQ_CAT_DANCE_R,
  swat: HQ_CAT_SWAT,
  pounce: HQ_CAT_POUNCE_A,
} as const;

export const MUSIC_NOTE_GRID: string[] = [
  '..MMM',
  '..M.M',
  '..M..',
  '.MM..',
  'MMM..',
];

export function selectHqCatPoseGrid(
  mode: CatAnimationMode,
  frameTick: number,
  options?: { blinking?: boolean; happyPeak?: boolean },
): string[] {
  if (options?.blinking) return HQ_CAT_BLINK;
  const step = Math.abs(frameTick) % 4;
  switch (mode) {
    case 'dancing':
      if (step === 1 || step === 3) return step === 1 ? HQ_CAT_DANCE_L : HQ_CAT_DANCE_R;
      return options?.happyPeak ? HQ_CAT_DANCE_L : HQ_CAT_IDLE_A;
    case 'ball_play':
      return step === 0 || step === 2 ? HQ_CAT_SWAT : HQ_CAT_IDLE_B;
    case 'pouncing':
      return step === 0 || step === 2 ? HQ_CAT_POUNCE_A : HQ_CAT_IDLE_A;
    case 'tail_groove':
    default:
      if (options?.happyPeak) return step % 2 === 0 ? HQ_CAT_DANCE_L : HQ_CAT_DANCE_R;
      return step % 2 === 0 ? HQ_CAT_IDLE_A : HQ_CAT_IDLE_B;
  }
}

// Hand-crafted 44x26 cozy pixel-art lazy cat for the Home Hero Banner.
// Rendered with crisp integer square pixels (px = 3) so ears, eyes, mouth,
// whiskers, paws, highlight, and tail read as charming 16-bit indie pixel art.
//
// States:
//   - idle: sleeping curled loaf with breathing chest, closed curved eyes,
//           floating pixel zZz, and a smooth dangling tail hanging outside
//           the hero banner's bottom edge.
//   - playing: playful sitting cat batting at a bouncing pixel yarn ball.
//   - buffering: bored melted-pancake cat with half-lidded eyes, flat mouth,
//                and a lazy flicking tail.
//
// Legend:
//   F = primary fur        S = soft fur shade       G = tiny fur highlight
//   O = crisp outline      I = inner ear tint       N = tiny rosy nose
//   C = cheek blush        E = open eye             H = eye sparkle glint
//   B = closed sleep eye   L = half-lidded lid      M = mouth line
//   W = dainty whisker     P = paw toe detail       T = tail fur
export type LazyCatState = 'idle' | 'playing' | 'buffering';

export const LAZY_CAT_COLS = 44;
export const LAZY_CAT_ROWS = 26;
export const LAZY_CAT_TAIL_COLS = 16;
export const LAZY_CAT_TAIL_ROWS = 14;
// Column index (0..43) where the leftmost tail fur pixel 'T' exits row 25 of the sleeping cat,
// and matching column index (0..15) where the leftmost tail fur pixel 'T' enters row 0 of the tail grid.
export const LAZY_CAT_TAIL_ANCHOR_X = 34;
export const LAZY_CAT_TAIL_TOP_X = 6;

export interface LazyCatThemePalette {
  fur: string;
  shade: string;
  highlight: string;
  outline: string;
  eye: string;
  eyeSparkle: string;
  lid: string;
  mouth: string;
  nose: string;
  cheek: string;
  innerEar: string;
  whisker: string;
  pawLine: string;
  zzz: string;
}

export function resolveLazyCatThemePalette(theme: 'light' | 'dark'): LazyCatThemePalette {
  if (theme === 'light') {
    // Sleek black cat on light/white theme with soft slate depth and crisp ivory/rose facial features
    return {
      fur: '#18181b',
      shade: '#232329',
      highlight: '#303038',
      outline: '#09090b',
      eye: '#fef08a',
      eyeSparkle: '#ffffff',
      lid: '#e4e4e7',
      mouth: '#e4e4e7',
      nose: '#fb7185',
      cheek: 'rgba(251, 113, 133, 0.45)',
      innerEar: '#71717a',
      whisker: '#71717a',
      pawLine: '#52525b',
      zzz: '#475569',
    };
  }
  // Cozy white cat on dark/black theme with cool pearl shading and crisp slate-ink features
  return {
    fur: '#f8fafc',
    shade: '#e6ecf5',
    highlight: '#ffffff',
    outline: '#94a3b8',
    eye: '#0f172a',
    eyeSparkle: '#ffffff',
    lid: '#1e293b',
    mouth: '#334155',
    nose: '#fb7185',
    cheek: 'rgba(251, 113, 133, 0.50)',
    innerEar: '#fda4af',
    whisker: '#94a3b8',
    pawLine: '#cbd5e1',
    zzz: '#cbd5e1',
  };
}

function normalizeGrid(rows: string[], expectedCols: number, expectedRows: number, label: string): string[] {
  if (rows.length !== expectedRows) {
    throw new Error(`${label}: expected ${expectedRows} rows, got ${rows.length}`);
  }
  return rows.map((row, idx) => {
    if (row.length !== expectedCols) {
      throw new Error(`${label} row ${idx}: expected ${expectedCols} cols, got ${row.length} ("${row}")`);
    }
    return row;
  });
}

// ---------------------------------------------------------------------------
// 1. IDLE / SLEEPING LOAF (facing front-left, tail exiting cleanly at cols 34..37)
// ---------------------------------------------------------------------------

function buildLazySleepGrid(breathUp: boolean): string[] {
  // Base blank 44x26 canvas
  const g: string[][] = Array.from({ length: LAZY_CAT_ROWS }, () =>
    Array<string>(LAZY_CAT_COLS).fill('.'),
  );
  const put = (x: number, y: number, ch: string) => {
    if (x >= 0 && x < LAZY_CAT_COLS && y >= 0 && y < LAZY_CAT_ROWS) g[y][x] = ch;
  };
  const hspan = (y: number, x0: number, x1: number, ch: string) => {
    for (let x = x0; x <= x1; x++) put(x, y, ch);
  };
  const fillRows = (spec: Array<[number, number, number, string]>) => {
    for (const [y, x0, x1, ch] of spec) hspan(y, x0, x1, ch);
  };

  const b = breathUp ? -1 : 0;

  // Cozy plump back body loaf (sits flush on y=24, bottom outline y=25)
  fillRows([
    [12 + b, 24, 33, 'F'],
    [13 + b, 22, 35, 'F'],
    [14 + b, 20, 36, 'F'],
    [15, 19, 37, 'F'],
    [16, 18, 38, 'F'],
    [17, 18, 38, 'F'],
    [18, 18, 39, 'F'],
    [19, 18, 39, 'F'],
    [20, 18, 39, 'F'],
    [21, 18, 38, 'F'],
    [22, 18, 37, 'F'],
    [23, 18, 36, 'F'],
    [24, 18, 33, 'F'],
  ]);
  // Ensure body stays solid when breath rises
  if (breathUp) {
    hspan(14, 20, 36, 'F');
  }
  // Subtle rounded back highlight & gentle belly shadow
  hspan(13 + b, 26, 31, 'G');
  hspan(22, 24, 33, 'S');
  hspan(23, 22, 33, 'S');
  hspan(24, 21, 33, 'S');

  // Subtle cozy tabby stripe flecks on back
  put(27, 15 + b, 'S');
  put(27, 16 + b, 'S');
  put(30, 15 + b, 'S');
  put(30, 16 + b, 'S');
  put(33, 16 + b, 'S');

  // Tail stump curving smoothly down right edge into row 25 cols 34..37
  fillRows([
    [19, 36, 38, 'T'],
    [20, 36, 39, 'T'],
    [21, 35, 39, 'T'],
    [22, 34, 38, 'T'],
    [23, 34, 37, 'T'],
    [24, 34, 37, 'T'],
    [25, 34, 37, 'T'],
  ]);

  // Round cozy sleeping head nestled left (center x = 13)
  // Left pointed ear
  fillRows([
    [8, 7, 8, 'F'],
    [9, 7, 9, 'F'],
    [10, 6, 10, 'F'],
    [11, 6, 11, 'F'],
  ]);
  put(8, 9, 'I');
  put(8, 10, 'I');
  put(9, 10, 'I');
  put(8, 11, 'I');
  put(9, 11, 'I');
  // Right pointed ear
  fillRows([
    [8, 18, 19, 'F'],
    [9, 17, 19, 'F'],
    [10, 16, 20, 'F'],
    [11, 15, 20, 'F'],
  ]);
  put(18, 9, 'I');
  put(17, 10, 'I');
  put(18, 10, 'I');
  put(17, 11, 'I');
  put(18, 11, 'I');

  // Smooth round head
  fillRows([
    [11, 10, 16, 'F'],
    [12, 6, 20, 'F'],
    [13, 5, 21, 'F'],
    [14, 5, 21, 'F'],
    [15, 4, 22, 'F'],
    [16, 4, 22, 'F'],
    [17, 4, 22, 'F'],
    [18, 4, 22, 'F'],
    [19, 5, 21, 'F'],
    [20, 5, 21, 'F'],
    [21, 6, 20, 'F'],
    [22, 7, 19, 'F'],
  ]);
  // Tiny subtle forehead sheen
  hspan(12, 11, 14, 'G');

  // Cute tucked front paws resting flat under the chin
  fillRows([
    [23, 8, 12, 'F'],
    [24, 8, 12, 'F'],
    [23, 15, 19, 'F'],
    [24, 15, 19, 'F'],
  ]);
  // Tiny cute paw toe divider lines
  put(10, 24, 'P');
  put(17, 24, 'P');

  // Crisp 1px silhouette outline around solid cat pixels
  const solid = new Set(['F', 'S', 'G', 'I', 'T', 'P']);
  const outlineCoords: Array<[number, number]> = [];
  for (let y = 0; y < LAZY_CAT_ROWS; y++) {
    for (let x = 0; x < LAZY_CAT_COLS; x++) {
      if (g[y][x] !== '.') continue;
      const n =
        (y > 0 && solid.has(g[y - 1][x])) ||
        (y < LAZY_CAT_ROWS - 1 && solid.has(g[y + 1][x])) ||
        (x > 0 && solid.has(g[y][x - 1])) ||
        (x < LAZY_CAT_COLS - 1 && solid.has(g[y][x + 1]));
      if (n) outlineCoords.push([x, y]);
    }
  }
  for (const [x, y] of outlineCoords) g[y][x] = 'O';

  // Keep subtle paw separation notch on bottom center
  put(13, 24, 'O');
  put(14, 24, 'O');

  // Keep tail junction open cleanly at row 25 cols 34..37
  hspan(25, 34, 37, 'T');
  put(33, 25, 'O');
  put(38, 25, 'O');

  // Cute symmetric closed sleeping eyes (︶   ︶)
  // Left closed eye centered around x = 9.5
  put(8, 16, 'B');
  put(9, 17, 'B');
  put(10, 17, 'B');
  put(11, 16, 'B');
  // Right closed eye centered around x = 17.5
  put(16, 16, 'B');
  put(17, 17, 'B');
  put(18, 17, 'B');
  put(19, 16, 'B');

  // Soft rosy cheek blushes
  put(7, 18, 'C');
  put(8, 18, 'C');
  put(19, 18, 'C');
  put(20, 18, 'C');

  // Tiny rosy nose (cols 13..14, exact midpoint between eyes 8..11 and 16..19) & gentle smile
  put(13, 18, 'N');
  put(14, 18, 'N');
  put(12, 19, 'M');
  put(13, 20, 'M');
  put(14, 20, 'M');
  put(15, 19, 'M');

  // Dainty whiskers extending cleanly left into open air (NEVER over body!)
  put(1, 16, 'W');
  put(2, 16, 'W');
  put(1, 18, 'W');
  put(2, 18, 'W');

  return normalizeGrid(
    g.map((r) => r.join('')),
    LAZY_CAT_COLS,
    LAZY_CAT_ROWS,
    'sleep',
  );
}

// ---------------------------------------------------------------------------
// 2. DANGLING TAIL (16x14, enters seamlessly at row 0 cols 6..9!)
// ---------------------------------------------------------------------------
function buildLazyTailGrid(phase: 0 | 1 | 2 | 3): string[] {
  const g: string[][] = Array.from({ length: LAZY_CAT_TAIL_ROWS }, () =>
    Array<string>(LAZY_CAT_TAIL_COLS).fill('.'),
  );
  const put = (x: number, y: number, ch: string) => {
    if (x >= 0 && x < LAZY_CAT_TAIL_COLS && y >= 0 && y < LAZY_CAT_TAIL_ROWS) g[y][x] = ch;
  };
  const hspan = (y: number, x0: number, x1: number, ch: string) => {
    for (let x = x0; x <= x1; x++) put(x, y, ch);
  };

  // Gentle smooth S-curve pendulum sway offsets per row
  const offsets: number[][] = [
    [0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 1, 1], // phase 0: soft relaxed right curl
    [0, 0, 0, 1, 1, 2, 2, 3, 3, 3, 2, 2], // phase 1: swayed right
    [0, 0, 0, 0, 0, 0, -1, -1, -1, -1, -2, -2], // phase 2: gentle left drift
    [0, 0, 0, 0, 0, -1, -2, -2, -3, -3, -2, -2], // phase 3: swayed left
  ];
  const off = offsets[phase];

  for (let y = 0; y < 11; y++) {
    const shift = off[y];
    const halfLeft = y < 9 ? 0 : 0;
    const width = y < 8 ? 4 : y < 10 ? 4 : 3;
    const x0 = LAZY_CAT_TAIL_TOP_X + shift + halfLeft;
    hspan(y, x0, x0 + width - 1, 'T');
  }
  // Smooth rounded fluffy tail tip (solid fur so light/dark tips never look notched)
  const tipShift = off[10];
  put(LAZY_CAT_TAIL_TOP_X + tipShift + 1, 11, 'T');
  put(LAZY_CAT_TAIL_TOP_X + tipShift + 2, 11, 'T');

  // Crisp 1px contour outline around tail
  const solid = new Set(['T', 'G']);
  const coords: Array<[number, number]> = [];
  for (let y = 0; y < LAZY_CAT_TAIL_ROWS; y++) {
    for (let x = 0; x < LAZY_CAT_TAIL_COLS; x++) {
      if (g[y][x] !== '.') continue;
      const n =
        (y > 0 && solid.has(g[y - 1][x])) ||
        (y < LAZY_CAT_TAIL_ROWS - 1 && solid.has(g[y + 1][x])) ||
        (x > 0 && solid.has(g[y][x - 1])) ||
        (x < LAZY_CAT_TAIL_COLS - 1 && solid.has(g[y][x + 1]));
      if (n) coords.push([x, y]);
    }
  }
  for (const [x, y] of coords) g[y][x] = 'O';

  // Ensure row 0 connects seamlessly with NO horizontal outline seam
  hspan(0, LAZY_CAT_TAIL_TOP_X, LAZY_CAT_TAIL_TOP_X + 3, 'T');
  put(LAZY_CAT_TAIL_TOP_X - 1, 0, 'O');
  put(LAZY_CAT_TAIL_TOP_X + 4, 0, 'O');

  return normalizeGrid(
    g.map((r) => r.join('')),
    LAZY_CAT_TAIL_COLS,
    LAZY_CAT_TAIL_ROWS,
    `tail-${phase}`,
  );
}

// ---------------------------------------------------------------------------
// 3. PLAYING / BATTING A PIXEL YARN BALL (sitting facing right toward ball)
// ---------------------------------------------------------------------------
function buildLazyPlayingGrid(step: 0 | 1 | 2 | 3): string[] {
  const g: string[][] = Array.from({ length: LAZY_CAT_ROWS }, () =>
    Array<string>(LAZY_CAT_COLS).fill('.'),
  );
  const put = (x: number, y: number, ch: string) => {
    if (x >= 0 && x < LAZY_CAT_COLS && y >= 0 && y < LAZY_CAT_ROWS) g[y][x] = ch;
  };
  const hspan = (y: number, x0: number, x1: number, ch: string) => {
    for (let x = x0; x <= x1; x++) put(x, y, ch);
  };
  const fillRows = (spec: Array<[number, number, number, string]>) => {
    for (const [y, x0, x1, ch] of spec) hspan(y, x0, x1, ch);
  };

  const hop = step === 2 ? -1 : 0;

  // Cheerful swooping tail behind on left (cleanly clear of face/whiskers!)
  const tailSwing = [0, -1, 1, 0][step];
  fillRows([
    [22 + hop, 8, 12, 'T'],
    [21 + hop, 6, 10, 'T'],
    [20 + hop, 5, 8, 'T'],
    [19 + hop, 4, 7, 'T'],
    [18 + hop, 4 + tailSwing, 6 + tailSwing, 'T'],
    [17 + hop, 4 + tailSwing, 6 + tailSwing, 'T'],
    [16 + hop, 4 + tailSwing, 6 + tailSwing, 'T'],
    [15 + hop, 4 + tailSwing, 6 + tailSwing, 'T'],
    [14 + hop, 5 + tailSwing, 7 + tailSwing, 'T'],
  ]);
  put(6 + tailSwing, 14 + hop, 'T');

  // Plump playful sitting body (x = 11..25)
  fillRows([
    [14 + hop, 14, 22, 'F'],
    [15 + hop, 13, 23, 'F'],
    [16 + hop, 12, 24, 'F'],
    [17 + hop, 12, 25, 'F'],
    [18 + hop, 11, 25, 'F'],
    [19 + hop, 11, 25, 'F'],
    [20 + hop, 11, 25, 'F'],
    [21 + hop, 11, 25, 'F'],
    [22 + hop, 12, 24, 'F'],
    [23, 12, 24, 'F'],
    [24, 12, 24, 'F'],
  ]);
  // Soft rounded crescent belly shade tucked along the lower back curve
  hspan(21 + hop, 23, 24, 'S');
  hspan(22 + hop, 22, 24, 'S');
  hspan(23, 21, 23, 'S');

  // Cute planted bottom paws
  hspan(24, 13, 16, 'F');
  put(14, 24, 'P');
  hspan(24, 20, 23, 'F');
  put(22, 24, 'P');

  // Raised playful front batting paw reaching right toward the bouncing yarn ball!
  const pawSets: Array<Array<[number, number, number]>> = [
    [
      [18, 25, 27],
      [19, 25, 28],
      [20, 26, 28],
    ],
    [
      [15, 25, 27],
      [16, 25, 29],
      [17, 25, 29],
      [18, 25, 27],
    ],
    [
      [12, 27, 29],
      [13, 26, 30],
      [14, 25, 29],
      [15, 25, 27],
    ],
    [
      [16, 25, 28],
      [17, 25, 29],
      [18, 25, 27],
    ],
  ];
  for (const [py, x0, x1] of pawSets[step]) {
    hspan(py, x0, x1, 'F');
  }
  const topPaw = pawSets[step][0];
  put(topPaw[2], topPaw[0], 'S');

  // Cute round alert head centered at x = 19, looking happily right toward the ball
  // Left ear
  fillRows([
    [3 + hop, 13, 14, 'F'],
    [4 + hop, 13, 15, 'F'],
    [5 + hop, 12, 16, 'F'],
    [6 + hop, 12, 17, 'F'],
  ]);
  put(14, 4 + hop, 'I');
  put(14, 5 + hop, 'I');
  put(15, 5 + hop, 'I');
  put(14, 6 + hop, 'I');
  put(15, 6 + hop, 'I');
  // Right ear
  fillRows([
    [3 + hop, 24, 25, 'F'],
    [4 + hop, 23, 25, 'F'],
    [5 + hop, 22, 26, 'F'],
    [6 + hop, 21, 26, 'F'],
  ]);
  put(24, 4 + hop, 'I');
  put(23, 5 + hop, 'I');
  put(24, 5 + hop, 'I');
  put(23, 6 + hop, 'I');
  put(24, 6 + hop, 'I');

  // Round head body
  fillRows([
    [6 + hop, 16, 22, 'F'],
    [7 + hop, 12, 26, 'F'],
    [8 + hop, 11, 27, 'F'],
    [9 + hop, 11, 27, 'F'],
    [10 + hop, 11, 27, 'F'],
    [11 + hop, 11, 27, 'F'],
    [12 + hop, 11, 27, 'F'],
    [13 + hop, 12, 26, 'F'],
    [14 + hop, 13, 25, 'F'],
  ]);
  hspan(7 + hop, 17, 20, 'G');

  // Apply crisp 1px silhouette outline around solid pixels
  const solid = new Set(['F', 'S', 'G', 'I', 'T', 'P']);
  const coords: Array<[number, number]> = [];
  for (let y = 0; y < LAZY_CAT_ROWS; y++) {
    for (let x = 0; x < LAZY_CAT_COLS; x++) {
      if (g[y][x] !== '.') continue;
      const n =
        (y > 0 && solid.has(g[y - 1][x])) ||
        (y < LAZY_CAT_ROWS - 1 && solid.has(g[y + 1][x])) ||
        (x > 0 && solid.has(g[y][x - 1])) ||
        (x < LAZY_CAT_COLS - 1 && solid.has(g[y][x + 1]));
      if (n) coords.push([x, y]);
    }
  }
  for (const [x, y] of coords) g[y][x] = 'O';

  // Bright expressive open eyes (symmetric 2x2 with sparkling single-pixel glint!)
  // Left eye
  put(15, 9 + hop, 'E');
  put(16, 9 + hop, 'E');
  put(15, 10 + hop, 'E');
  put(16, 10 + hop, 'E');
  put(16, 9 + hop, 'H');
  // Right eye
  put(22, 9 + hop, 'E');
  put(23, 9 + hop, 'E');
  put(22, 10 + hop, 'E');
  put(23, 10 + hop, 'E');
  put(23, 9 + hop, 'H');

  // Rosy cheeks
  put(13, 11 + hop, 'C');
  put(14, 11 + hop, 'C');
  put(24, 11 + hop, 'C');
  put(25, 11 + hop, 'C');

  // Cute tiny nose & happy ω smile looking toward the ball
  put(19, 11 + hop, 'N');
  put(20, 11 + hop, 'N');
  put(18, 12 + hop, 'M');
  put(19, 13 + hop, 'M');
  put(20, 13 + hop, 'M');
  put(21, 12 + hop, 'M');

  // Right-side dainty whiskers ONLY in empty air right of the head (clear of tail!)
  put(29, 9 + hop, 'W');
  put(30, 9 + hop, 'W');
  put(29, 11 + hop, 'W');
  put(30, 11 + hop, 'W');

  return normalizeGrid(
    g.map((r) => r.join('')),
    LAZY_CAT_COLS,
    LAZY_CAT_ROWS,
    `play-${step}`,
  );
}

// ---------------------------------------------------------------------------
// 4. BUFFERING / BORED MELTED PANCAKE (half-lidded eyes, flat mouth, flicking tail)
// ---------------------------------------------------------------------------
function buildLazyBoredGrid(blink: boolean, tailFlick: boolean): string[] {
  const g: string[][] = Array.from({ length: LAZY_CAT_ROWS }, () =>
    Array<string>(LAZY_CAT_COLS).fill('.'),
  );
  const put = (x: number, y: number, ch: string) => {
    if (x >= 0 && x < LAZY_CAT_COLS && y >= 0 && y < LAZY_CAT_ROWS) g[y][x] = ch;
  };
  const hspan = (y: number, x0: number, x1: number, ch: string) => {
    for (let x = x0; x <= x1; x++) put(x, y, ch);
  };
  const fillRows = (spec: Array<[number, number, number, string]>) => {
    for (const [y, x0, x1, ch] of spec) hspan(y, x0, x1, ch);
  };

  // Lazy tail stretching out right with occasional impatient upward flick
  if (tailFlick) {
    fillRows([
      [22, 34, 38, 'T'],
      [21, 37, 40, 'T'],
      [20, 39, 41, 'T'],
      [19, 40, 42, 'T'],
      [18, 40, 42, 'T'],
      [23, 33, 37, 'T'],
    ]);
    put(41, 18, 'G');
  } else {
    fillRows([
      [22, 33, 39, 'T'],
      [23, 33, 41, 'T'],
      [24, 34, 41, 'T'],
    ]);
    put(40, 23, 'G');
  }

  // Flat melted-pancake body sprawled low along the hero banner bottom
  fillRows([
    [18, 22, 31, 'F'],
    [19, 19, 34, 'F'],
    [20, 18, 35, 'F'],
    [21, 18, 35, 'F'],
    [22, 18, 35, 'F'],
    [23, 18, 34, 'F'],
    [24, 18, 33, 'F'],
  ]);
  hspan(18, 25, 29, 'G');
  hspan(23, 21, 32, 'S');
  hspan(24, 21, 32, 'S');

  // Heavy chin-down head with slightly drooped lazy ears
  // Left drooped ear
  fillRows([
    [12, 6, 7, 'F'],
    [13, 6, 9, 'F'],
    [14, 6, 10, 'F'],
  ]);
  put(7, 13, 'I');
  put(8, 14, 'I');
  put(7, 14, 'I');
  // Right drooped ear
  fillRows([
    [12, 19, 20, 'F'],
    [13, 17, 20, 'F'],
    [14, 16, 20, 'F'],
  ]);
  put(19, 13, 'I');
  put(18, 14, 'I');
  put(19, 14, 'I');

  // Wide cozy squished head
  fillRows([
    [14, 10, 16, 'F'],
    [15, 6, 20, 'F'],
    [16, 5, 21, 'F'],
    [17, 4, 22, 'F'],
    [18, 4, 22, 'F'],
    [19, 4, 22, 'F'],
    [20, 4, 22, 'F'],
    [21, 5, 21, 'F'],
    [22, 6, 20, 'F'],
    [23, 7, 19, 'F'],
  ]);
  hspan(15, 11, 14, 'G');

  // Outstretched flat front paws
  hspan(24, 5, 10, 'F');
  put(7, 24, 'P');
  hspan(24, 14, 19, 'F');
  put(16, 24, 'P');

  // Crisp 1px outline around entire silhouette
  const solid = new Set(['F', 'S', 'G', 'I', 'T', 'P']);
  const coords: Array<[number, number]> = [];
  for (let y = 0; y < LAZY_CAT_ROWS; y++) {
    for (let x = 0; x < LAZY_CAT_COLS; x++) {
      if (g[y][x] !== '.') continue;
      const n =
        (y > 0 && solid.has(g[y - 1][x])) ||
        (y < LAZY_CAT_ROWS - 1 && solid.has(g[y + 1][x])) ||
        (x > 0 && solid.has(g[y][x - 1])) ||
        (x < LAZY_CAT_COLS - 1 && solid.has(g[y][x + 1]));
      if (n) coords.push([x, y]);
    }
  }
  for (const [x, y] of coords) g[y][x] = 'O';

  // Eyes: unmistakable bored half-lidded stare OR slow blink
  if (blink) {
    hspan(19, 8, 11, 'B');
    hspan(19, 16, 19, 'B');
  } else {
    hspan(18, 8, 11, 'L');
    put(9, 19, 'E');
    put(10, 19, 'E');
    hspan(18, 16, 19, 'L');
    put(17, 19, 'E');
    put(18, 19, 'E');
  }

  // Tiny nose & flat deadpan unimpressed mouth ("——")
  put(13, 20, 'N');
  put(14, 20, 'N');
  hspan(22, 12, 15, 'M');

  // Dainty whiskers extending cleanly left into empty space ONLY
  put(1, 18, 'W');
  put(2, 18, 'W');
  put(1, 20, 'W');
  put(2, 20, 'W');

  return normalizeGrid(
    g.map((r) => r.join('')),
    LAZY_CAT_COLS,
    LAZY_CAT_ROWS,
    `bored-${blink ? 'blink' : tailFlick ? 'flick' : 'base'}`,
  );
}

export const LAZY_CAT_SLEEP_A: string[] = buildLazySleepGrid(false);
export const LAZY_CAT_SLEEP_B: string[] = buildLazySleepGrid(true);
export const LAZY_CAT_BALL_A: string[] = buildLazyPlayingGrid(0);
export const LAZY_CAT_BALL_B: string[] = buildLazyPlayingGrid(1);
export const LAZY_CAT_BALL_C: string[] = buildLazyPlayingGrid(2);
export const LAZY_CAT_BALL_D: string[] = buildLazyPlayingGrid(3);
export const LAZY_CAT_BORED_A: string[] = buildLazyBoredGrid(false, false);
export const LAZY_CAT_BORED_B: string[] = buildLazyBoredGrid(false, true);
export const LAZY_CAT_BORED_BLINK: string[] = buildLazyBoredGrid(true, false);

export const LAZY_CAT_TAIL_HANG_A: string[] = buildLazyTailGrid(0);
export const LAZY_CAT_TAIL_HANG_B: string[] = buildLazyTailGrid(1);
export const LAZY_CAT_TAIL_HANG_C: string[] = buildLazyTailGrid(2);
export const LAZY_CAT_TAIL_HANG_D: string[] = buildLazyTailGrid(3);

export const LAZY_CAT_FRAMES = {
  sleepA: LAZY_CAT_SLEEP_A,
  sleepB: LAZY_CAT_SLEEP_B,
  ballA: LAZY_CAT_BALL_A,
  ballB: LAZY_CAT_BALL_B,
  ballC: LAZY_CAT_BALL_C,
  ballD: LAZY_CAT_BALL_D,
  boredA: LAZY_CAT_BORED_A,
  boredB: LAZY_CAT_BORED_B,
  boredBlink: LAZY_CAT_BORED_BLINK,
} as const;

export const LAZY_CAT_TAIL_FRAMES = {
  hangA: LAZY_CAT_TAIL_HANG_A,
  hangB: LAZY_CAT_TAIL_HANG_B,
  hangC: LAZY_CAT_TAIL_HANG_C,
  hangD: LAZY_CAT_TAIL_HANG_D,
} as const;

export function selectLazyCatPoseGrid(state: LazyCatState, frameTick: number): string[] {
  const tick = Math.abs(Math.floor(frameTick));
  if (state === 'playing') {
    const seq = [LAZY_CAT_BALL_A, LAZY_CAT_BALL_B, LAZY_CAT_BALL_C, LAZY_CAT_BALL_D];
    return seq[tick % seq.length];
  }
  if (state === 'buffering') {
    const seq = [LAZY_CAT_BORED_A, LAZY_CAT_BORED_B, LAZY_CAT_BORED_A, LAZY_CAT_BORED_BLINK];
    return seq[tick % seq.length];
  }
  return tick % 2 === 0 ? LAZY_CAT_SLEEP_A : LAZY_CAT_SLEEP_B;
}

export function selectLazyCatTailGrid(frameTick: number): string[] {
  const seq = [LAZY_CAT_TAIL_HANG_A, LAZY_CAT_TAIL_HANG_B, LAZY_CAT_TAIL_HANG_C, LAZY_CAT_TAIL_HANG_D];
  return seq[Math.abs(Math.floor(frameTick)) % seq.length];
}



