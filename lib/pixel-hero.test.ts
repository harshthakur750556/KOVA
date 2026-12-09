import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPixelTextGrid,
  CAT_ANIMATION_MODES,
  computePixelGridViewBox,
  getNextCatAnimationMode,
  getTimeGreeting,
  KOVA_LOGO_FRAMES,
  KOVA_MORPH_SEQUENCE,
  selectCatPoseGrid,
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

test('KOVA_LOGO_FRAMES defines 16 blocks for every morph phase in sequence', () => {
  for (const phase of KOVA_MORPH_SEQUENCE) {
    const blocks = KOVA_LOGO_FRAMES[phase];
    assert.equal(blocks.length, 16, `Expected 16 blocks for ${phase}`);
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
