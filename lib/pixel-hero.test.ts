import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPixelTextGrid,
  CAT_ANIMATION_MODES,
  CAT_HQ_COLS,
  CAT_HQ_ROWS,
  computeLogoMaxBounds,
  computePixelGridViewBox,
  getLogoConduitSegments,
  getNextCatAnimationMode,
  getTimeGreeting,
  HQ_CAT_FRAMES,
  KOVA_LOGO_FRAMES,
  KOVA_LOGO_VIEWBOX,
  KOVA_MORPH_SEQUENCE,
  LAZY_CAT_COLS,
  LAZY_CAT_FRAMES,
  LAZY_CAT_ROWS,
  LAZY_CAT_TAIL_COLS,
  LAZY_CAT_TAIL_FRAMES,
  LAZY_CAT_TAIL_ROWS,
  mapLogoBlockCenter,
  MUSIC_NOTE_GRID,
  resolveLazyCatThemePalette,
  selectCatPoseGrid,
  selectHqCatPoseGrid,
  selectLazyCatPoseGrid,
  selectLazyCatTailGrid,
  WHITE_CAT_GRID_A,
} from './pixel-hero';

test('getTimeGreeting shifts accurately across morning, afternoon, evening, and late night', () => {
  assert.equal(getTimeGreeting(7).title, 'GOOD MORNING');
  assert.equal(getTimeGreeting(14).title, 'GOOD AFTERNOON');
  assert.equal(getTimeGreeting(19).title, 'GOOD EVENING');
  assert.equal(getTimeGreeting(2).title, 'LATE NIGHT');
  assert.equal(getTimeGreeting(23).title, 'LATE NIGHT');
});

test('buildPixelTextGrid and computePixelGridViewBox keep all greeting blocks strictly inside unclipped bounds', () => {
  for (const title of ['GOOD MORNING', 'GOOD AFTERNOON', 'GOOD EVENING', 'LATE NIGHT']) {
    const grid = buildPixelTextGrid(title);
    const vb = computePixelGridViewBox(grid.width, grid.height, 8);
    assert.equal(grid.height, 5);
    assert.ok(grid.cells.length > 50);
    for (const cell of grid.cells) {
      const rx = cell.x * 10 + 2.3;
      const ry = cell.y * 10 + 2.3;
      assert.ok(rx >= vb.minX, `${title} cell X below minX`);
      assert.ok(ry >= vb.minY, `${title} cell Y below minY`);
      assert.ok(rx + 5.4 <= vb.minX + vb.vbWidth, `${title} cell X exceeds viewBox`);
      assert.ok(ry + 5.4 <= vb.minY + vb.vbHeight, `${title} cell Y exceeds viewBox`);
    }
  }
});

test('KOVA_LOGO_FRAMES defines 16 blocks for every morph phase and stays strictly inside padded viewBox', () => {
  for (const phase of KOVA_MORPH_SEQUENCE) {
    const blocks = KOVA_LOGO_FRAMES[phase];
    assert.equal(blocks.length, 16, `Expected 16 blocks for ${phase}`);
    const bounds = computeLogoMaxBounds(phase);
    assert.ok(bounds.minX > 0, `${phase} minX (${bounds.minX}) clipped left`);
    assert.ok(bounds.minY > 0, `${phase} minY (${bounds.minY}) clipped top`);
    assert.ok(
      bounds.maxX < KOVA_LOGO_VIEWBOX.width,
      `${phase} maxX (${bounds.maxX}) exceeds viewBox width ${KOVA_LOGO_VIEWBOX.width}`,
    );
    assert.ok(
      bounds.maxY < KOVA_LOGO_VIEWBOX.height,
      `${phase} maxY (${bounds.maxY}) exceeds viewBox height ${KOVA_LOGO_VIEWBOX.height}`,
    );
    const center0 = mapLogoBlockCenter(blocks[0]);
    assert.ok(center0.cx > 0 && center0.cy > 0);
    const conduits = getLogoConduitSegments(phase);
    assert.ok(conduits.length > 0, `Expected harmonic conduits for ${phase}`);
  }
});

test('WHITE_CAT_GRID_A and all cat animation modes return 12-row sprites and cycle cleanly', () => {
  const joined = WHITE_CAT_GRID_A.join('');
  assert.ok(joined.includes('W'));
  assert.ok(joined.includes('E'));
  assert.ok(joined.includes('N'));
  assert.ok(joined.includes('T'));

  for (const mode of CAT_ANIMATION_MODES) {
    const frame0 = selectCatPoseGrid(mode.id, 0);
    const frame1 = selectCatPoseGrid(mode.id, 1);
    assert.equal(frame0.length, 12);
    assert.equal(frame1.length, 12);
  }
  assert.equal(getNextCatAnimationMode('dancing'), 'ball_play');
  assert.equal(getNextCatAnimationMode('tail_groove'), 'dancing');
});

test('HQ 18x16 dot-matrix hero cats keep uniform geometry across all poses, blink, and music note', () => {
  for (const [name, grid] of Object.entries(HQ_CAT_FRAMES)) {
    assert.equal(grid.length, CAT_HQ_ROWS, `Expected ${CAT_HQ_ROWS} rows for ${name}`);
    for (const row of grid) {
      assert.equal(row.length, CAT_HQ_COLS, `Expected ${CAT_HQ_COLS} cols for ${name}`);
    }
  }
  const idleJoin = HQ_CAT_FRAMES.idleA.join('');
  for (const marker of ['W', 'S', 'I', 'E', 'N', 'C', 'K', 'P', 'T']) {
    assert.ok(idleJoin.includes(marker), `HQ idle cat missing ${marker}`);
  }
  assert.ok(selectHqCatPoseGrid('dancing', 0, { blinking: true }).join('').includes('B'));
  for (const mode of CAT_ANIMATION_MODES) {
    for (let tick = 0; tick < 4; tick++) {
      const g = selectHqCatPoseGrid(mode.id, tick, { happyPeak: tick === 1 });
      assert.equal(g.length, CAT_HQ_ROWS);
      assert.equal(g[0].length, CAT_HQ_COLS);
    }
  }
  assert.equal(MUSIC_NOTE_GRID.length, 5);
});

test('Lazy pixel-art cat defines uniform 44x26 sprites, seamless dangling tail junction, state animations, and theme-adaptive colors', () => {
  for (const [name, grid] of Object.entries(LAZY_CAT_FRAMES)) {
    assert.equal(grid.length, LAZY_CAT_ROWS, `Expected ${LAZY_CAT_ROWS} rows for ${name}`);
    for (const row of grid) {
      assert.equal(row.length, LAZY_CAT_COLS, `Expected ${LAZY_CAT_COLS} cols for ${name}`);
    }
  }
  for (const [name, grid] of Object.entries(LAZY_CAT_TAIL_FRAMES)) {
    assert.equal(grid.length, LAZY_CAT_TAIL_ROWS, `Expected ${LAZY_CAT_TAIL_ROWS} rows for tail ${name}`);
    for (const row of grid) {
      assert.equal(row.length, LAZY_CAT_TAIL_COLS, `Expected ${LAZY_CAT_TAIL_COLS} cols for tail ${name}`);
    }
  }

  const sleepA = selectLazyCatPoseGrid('idle', 0);
  const sleepJoin = sleepA.join('');
  for (const marker of ['F', 'S', 'G', 'O', 'I', 'B', 'N', 'C', 'M', 'W', 'P', 'T']) {
    assert.ok(sleepJoin.includes(marker), `sleeping cat missing pixel marker ${marker}`);
  }
  // Exact 4px wide tail exit seam connecting row 25 of sleeping cat to row 0 of dangling tail
  assert.equal(sleepA[LAZY_CAT_ROWS - 1].slice(34, 38), 'TTTT', 'sleeping cat tail exits row 25 at cols 34..37');
  assert.equal(selectLazyCatTailGrid(0)[0].slice(6, 10), 'TTTT', 'dangling tail enters row 0 at cols 6..9');
  // Exactly 8 closed-eye pixels (two symmetric 4px arcs) on sleeping face
  assert.equal((sleepJoin.match(/B/g) || []).length, 8, 'sleeping cat has exactly two symmetric closed eyes');

  const playA = selectLazyCatPoseGrid('playing', 0).join('');
  assert.ok(playA.includes('E'), 'playing cat has open eyes');
  assert.ok(playA.includes('H'), 'playing cat has eye sparkle glint');
  assert.ok(playA.includes('M'), 'playing cat has smiling mouth');

  const boredA = selectLazyCatPoseGrid('buffering', 0).join('');
  assert.ok(boredA.includes('L'), 'bored cat has half-lidded eyes');
  assert.ok(boredA.includes('M'), 'bored cat has flat mouth');
  assert.ok(selectLazyCatPoseGrid('buffering', 3).join('').includes('B'), 'bored blink frame closes eyes');

  assert.notDeepEqual(selectLazyCatTailGrid(0), selectLazyCatTailGrid(1), 'dangling tail sways between frames');
  assert.notDeepEqual(selectLazyCatPoseGrid('playing', 0), selectLazyCatPoseGrid('playing', 2), 'playing cat animates batting paw');

  const light = resolveLazyCatThemePalette('light');
  const dark = resolveLazyCatThemePalette('dark');
  assert.equal(light.fur, '#18181b', 'light theme renders sleek black cat');
  assert.equal(dark.fur, '#f8fafc', 'dark theme renders crisp white cat');
});
