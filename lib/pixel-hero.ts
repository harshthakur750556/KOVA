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

