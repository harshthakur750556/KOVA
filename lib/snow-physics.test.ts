import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSnowSimulation,
  disturbSnowAtPoint,
  relaxSnowPile,
  stepSnowSimulation,
  syncSnowLedges,
} from './snow-physics';

test('falling snow particles collide with UI button ledges and accumulate snow height', () => {
  const sim = createSnowSimulation(800, 600, 12);
  syncSnowLedges(
    sim,
    [{ id: 'btn-play', left: 100, right: 260, top: 200, maxHeight: 10 }],
    false,
  );

  // Place particles directly above the ledge falling downward
  for (let i = 0; i < sim.particles.length; i++) {
    sim.particles[i].x = 140 + i * 5;
    sim.particles[i].y = 198;
    sim.particles[i].vx = 0;
    sim.particles[i].vy = 60;
  }

  const deposits = stepSnowSimulation(sim, 0.05, 0);
  assert.ok(deposits > 0, 'Expected snowflakes to deposit onto the button ledge');

  const pile = sim.piles.get('btn-play');
  assert.ok(pile);
  const maxBin = Math.max(...pile.bins);
  assert.ok(maxBin > 0.5, 'Expected measurable snow height accumulated on top of button');
});

test('relaxSnowPile smooths steep spikes and caps at maxHeight', () => {
  const bins = [0, 0, 18, 0, 0];
  relaxSnowPile(bins, 10);
  assert.ok(bins[2] <= 10);
  assert.ok(bins[1] > 0 && bins[3] > 0);
});

test('disturbSnowAtPoint sheds accumulated snow when user interacts near a button ledge', () => {
  const sim = createSnowSimulation(800, 600, 8);
  syncSnowLedges(
    sim,
    [{ id: 'btn-cloud', left: 300, right: 420, top: 60, maxHeight: 8 }],
    true,
  );
  const pile = sim.piles.get('btn-cloud');
  assert.ok(pile);
  const beforeSum = pile.bins.reduce((a, b) => a + b, 0);
  const shed = disturbSnowAtPoint(sim, 360, 60, 50);
  const afterSum = pile.bins.reduce((a, b) => a + b, 0);
  assert.ok(shed > 0);
  assert.ok(afterSum < beforeSum);
});
