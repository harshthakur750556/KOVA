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

// Detailed 24x14 crisp pixel-art lazy cat sprites for the Home Hero Banner.
// States:
//   - idle: sleeping curled up with breathing chest & tail hanging outside container
//   - playing: playful posture swatting a bouncing pixel ball
//   - buffering: bored / chin-on-paw waiting pose with half-lidded eyes
// Legend:
//   F = primary fur (black in light theme, white in dark theme)
//   S = soft contour shade   I = inner ear blush   N = nose
//   E = open eye             B = closed sleep eye  L = half-lidded bored eye
//   M = mouth line           W = whisker           P = paw
//   T = tail segment
export type LazyCatState = 'idle' | 'playing' | 'buffering';

export const LAZY_CAT_COLS = 24;
export const LAZY_CAT_ROWS = 14;

export interface LazyCatThemePalette {
  fur: string;
  shade: string;
  outline: string;
  eye: string;
  mouth: string;
  nose: string;
  innerEar: string;
  whisker: string;
  zzz: string;
}

export function resolveLazyCatThemePalette(theme: 'light' | 'dark'): LazyCatThemePalette {
  if (theme === 'light') {
    return {
      fur: '#111827',
      shade: '#334155',
      outline: '#030712',
      eye: '#f8fafc',
      mouth: '#94a3b8',
      nose: '#fb7185',
      innerEar: '#475569',
      whisker: '#334155',
      zzz: '#334155',
    };
  }
  return {
    fur: '#f8fafc',
    shade: '#cbd5e1',
    outline: '#e2e8f0',
    eye: '#0f172a',
    mouth: '#475569',
    nose: '#fb7185',
    innerEar: '#fecdd3',
    whisker: '#94a3b8',
    zzz: '#cbd5e1',
  };
}

// Sleeping frames (curled lazy loaf resting flush on the hero banner bottom edge)
export const LAZY_CAT_SLEEP_A: string[] = [
  '........................',
  '........................',
  '........................',
  '...F....F...............',
  '..FIF..FIF..............',
  '..FFFFFFFF..............',
  '.FFFFFFFFFF...FFFFF.....',
  'WFBFFBFFBFFFFFFFFFFFF...',
  '.FFFMNMFFFFFFFFFFSSFFF..',
  'W.FFFFFFFFFFFFFFSSSFFFF.',
  '..FFFFFFFFFFFFFFSSSSFFTT',
  '..PPFFFFFFFFFFFSSSSFFTTT',
  '.PPPFFFFFFFFFFFFSSFFFFTT',
  '.PPPPFFFFFFFFFFFFFFFFFT.',
];

export const LAZY_CAT_SLEEP_B: string[] = [
  '........................',
  '........................',
  '...F....F...............',
  '..FIF..FIF....FFFFF.....',
  '..FFFFFFFF...FFFFFFF....',
  '.FFFFFFFFFF.FFFFFFFFF...',
  'WFBFFBFFBFFFFFFFFFFFFF..',
  '.FFFMNMFFFFFFFFFFSSFFFF.',
  'W.FFFFFFFFFFFFFFSSSFFFF.',
  '..FFFFFFFFFFFFFFSSSSFFTT',
  '..FFFFFFFFFFFFFFSSSSFFTT',
  '..PPFFFFFFFFFFFFSSSFFTTT',
  '.PPPFFFFFFFFFFFFSSFFFFTT',
  '.PPPPFFFFFFFFFFFFFFFFFT.',
];

// Articulated dangling tail frames rendered BELOW the hero banner edge (overflow-visible!)
export const LAZY_CAT_TAIL_COLS = 8;
export const LAZY_CAT_TAIL_ROWS = 8;

export const LAZY_CAT_TAIL_HANG_A: string[] = [
  '...TT...',
  '...TT...',
  '...TT...',
  '..TTT...',
  '..TT....',
  '..TT....',
  '..TTT...',
  '...T....',
];

export const LAZY_CAT_TAIL_HANG_B: string[] = [
  '...TT...',
  '...TT...',
  '....TT..',
  '....TT..',
  '...TTT..',
  '...TT...',
  '....TT..',
  '....T...',
];

// Playful ball-interaction frames (swatting & leaping toward the bouncing pixel ball)
export const LAZY_CAT_BALL_A: string[] = [
  '...F...F................',
  '..FIF.FIF...............',
  '..FFFFFFF...............',
  '.FFFFFFFFF..............',
  'WFEEFFFEEFW.............',
  '.FFFMMMFFF..............',
  '..FFFNFFF...............',
  '..FFFFFFF.....TT........',
  '.FFFSSFFFF...TTT........',
  '.PPFSSFFFF..TT..........',
  '..PFFFFFFFFFF...........',
  '...FFFFFFFFF............',
  '...PP...PP..............',
  '..PPP...PPP.............',
];

export const LAZY_CAT_BALL_B: string[] = [
  '....F...F...............',
  '...FIF.FIF..............',
  '...FFFFFFF..............',
  '..FFFFFFFFF...PPP.......',
  '.WFEEFFFEEFW.PP.........',
  '..FFFMMMFFF.PP..........',
  '...FFFNFFF.PP...........',
  '...FFFFFFFFF....TT......',
  '..FFFSSFFFF....TTT......',
  '..FFFSSFFFF...TT........',
  '..FFFFFFFFFF.TT.........',
  '...FFFFFFFF.............',
  '...PP..PP...............',
  '..PPP..PPP..............',
];

export const LAZY_CAT_BALL_C: string[] = [
  '........................',
  '...F...F................',
  '..FIF.FIF...............',
  '..FFFFFFF...............',
  '.FFFFFFFFF..PP..........',
  'WFEEFFFEEFWPP...........',
  '.FFFMMMFFFFF............',
  '..FFFNFFFFFF.....TT.....',
  '..FFFFSSFFFF....TTT.....',
  '.FFFFFSSFFFF...TT.......',
  '..FFFFFFFFFFF.TT........',
  '..PPFFFFFFFPP...........',
  '..PPP.....PPP...........',
  '........................',
];

// Bored / buffering frames (sprawled lazily with half-lidded eyes, flat mouth, chin down)
export const LAZY_CAT_BORED_A: string[] = [
  '........................',
  '........................',
  '...F...F................',
  '..FIF.FIF...............',
  '..FFFFFFF...............',
  '.FFFFFFFFF..............',
  'WFLLFFFLLFW...FFFF......',
  '.FFFMNMFFF..FFFFFFFFF...',
  'W.FFMMMMFFFFFFFFFFSSFF..',
  '..FFFFFFFFFFFFFFFSSSFFF.',
  '.PPFFFFFFFFFFFFFFSSSSFFT',
  '.PPFFFFFFFFFFFFFFSSSFFTT',
  '.PPPFFFFFFFFFFFFFFSFFTT.',
  '.PPPPFFFFFFFFFFFFFFFTT..',
];

export const LAZY_CAT_BORED_B: string[] = [
  '........................',
  '........................',
  '...F...F................',
  '..FIF.FIF...............',
  '..FFFFFFF...............',
  '.FFFFFFFFF..............',
  'WFBBFFFBBFW...FFFF......',
  '.FFFMNMFFF..FFFFFFFFF...',
  'W.FFMMMMFFFFFFFFFFSSFF..',
  '..FFFFFFFFFFFFFFFSSSFF.T',
  '.PPFFFFFFFFFFFFFFSSSSFTT',
  '.PPFFFFFFFFFFFFFFSSSFFTT',
  '.PPPFFFFFFFFFFFFFFSFFTT.',
  '.PPPPFFFFFFFFFFFFFFFTT..',
];

export const LAZY_CAT_FRAMES = {
  sleepA: LAZY_CAT_SLEEP_A,
  sleepB: LAZY_CAT_SLEEP_B,
  ballA: LAZY_CAT_BALL_A,
  ballB: LAZY_CAT_BALL_B,
  ballC: LAZY_CAT_BALL_C,
  boredA: LAZY_CAT_BORED_A,
  boredB: LAZY_CAT_BORED_B,
} as const;

export const LAZY_CAT_TAIL_FRAMES = {
  hangA: LAZY_CAT_TAIL_HANG_A,
  hangB: LAZY_CAT_TAIL_HANG_B,
} as const;

export function selectLazyCatPoseGrid(state: LazyCatState, frameTick: number): string[] {
  const tick = Math.abs(Math.floor(frameTick));
  if (state === 'playing') {
    const seq = [LAZY_CAT_BALL_A, LAZY_CAT_BALL_B, LAZY_CAT_BALL_C, LAZY_CAT_BALL_B];
    return seq[tick % seq.length];
  }
  if (state === 'buffering') {
    return tick % 4 === 3 ? LAZY_CAT_BORED_B : LAZY_CAT_BORED_A;
  }
  return tick % 2 === 0 ? LAZY_CAT_SLEEP_A : LAZY_CAT_SLEEP_B;
}

export function selectLazyCatTailGrid(frameTick: number): string[] {
  return Math.abs(Math.floor(frameTick)) % 2 === 0 ? LAZY_CAT_TAIL_HANG_A : LAZY_CAT_TAIL_HANG_B;
}

