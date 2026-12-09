export interface SnowLedge {
  id: string;
  left: number;
  right: number;
  top: number;
  maxHeight: number;
}

export interface SnowParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  wobblePhase: number;
  wobbleSpeed: number;
  opacity: number;
}

export interface SnowPileState {
  ledge: SnowLedge;
  bins: number[];
  binWidth: number;
}

export interface SnowSimulation {
  width: number;
  height: number;
  particles: SnowParticle[];
  piles: Map<string, SnowPileState>;
  wind: number;
}

const BIN_PX = 8;

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function spawnParticle(width: number, height: number, fromTop: boolean): SnowParticle {
  return {
    x: rand(0, Math.max(100, width)),
    y: fromTop ? rand(-40, -4) : rand(0, Math.max(100, height)),
    vx: rand(-12, 12),
    vy: rand(34, 76),
    radius: rand(1.4, 3.1),
    wobblePhase: rand(0, Math.PI * 2),
    wobbleSpeed: rand(1.2, 2.8),
    opacity: rand(0.55, 0.94),
  };
}

export function createSnowSimulation(
  width: number,
  height: number,
  particleCount = 85,
): SnowSimulation {
  const particles: SnowParticle[] = [];
  for (let i = 0; i < particleCount; i++) {
    particles.push(spawnParticle(width, height, false));
  }
  return {
    width: Math.max(1, width),
    height: Math.max(1, height),
    particles,
    piles: new Map(),
    wind: 8,
  };
}

export function syncSnowLedges(sim: SnowSimulation, ledges: SnowLedge[], seedInitialDust = true): void {
  const nextIds = new Set<string>();
  for (const ledge of ledges) {
    const span = ledge.right - ledge.left;
    if (span < 24) continue;
    nextIds.add(ledge.id);
    const binCount = Math.max(4, Math.min(48, Math.round(span / BIN_PX)));
    const binWidth = span / binCount;
    const existing = sim.piles.get(ledge.id);

    if (existing && existing.bins.length === binCount) {
      existing.ledge = ledge;
      existing.binWidth = binWidth;
    } else if (existing) {
      // Resample accumulated snow smoothly into new bin count
      const resampled = new Array<number>(binCount).fill(0);
      for (let i = 0; i < binCount; i++) {
        const srcIdx = Math.min(
          existing.bins.length - 1,
          Math.floor((i / binCount) * existing.bins.length),
        );
        resampled[i] = Math.min(ledge.maxHeight, existing.bins[srcIdx]);
      }
      sim.piles.set(ledge.id, { ledge, bins: resampled, binWidth });
    } else {
      const bins = new Array<number>(binCount).fill(0);
      if (seedInitialDust) {
        // Gentle organic starter drift so buttons/cards immediately show soft settled snow
        for (let i = 0; i < binCount; i++) {
          const edgeFade = Math.sin(((i + 0.5) / binCount) * Math.PI);
          bins[i] = Math.min(ledge.maxHeight, edgeFade * (1.8 + Math.sin(i * 0.9) * 0.6));
        }
      }
      sim.piles.set(ledge.id, { ledge, bins, binWidth });
    }
  }

  for (const existingId of Array.from(sim.piles.keys())) {
    if (!nextIds.has(existingId)) {
      sim.piles.delete(existingId);
    }
  }
}

/**
 * Angle-of-repose relaxation keeps snowdrifts smoothly rounded with tapered edges.
 */
export function relaxSnowPile(bins: number[], maxHeight: number): void {
  const len = bins.length;
  if (len < 3) return;
  const maxSlope = 1.45;
  for (let i = 0; i < len - 1; i++) {
    const diff = bins[i] - bins[i + 1];
    if (diff > maxSlope) {
      const transfer = (diff - maxSlope) * 0.35;
      bins[i] -= transfer;
      bins[i + 1] += transfer;
    } else if (diff < -maxSlope) {
      const transfer = (-diff - maxSlope) * 0.35;
      bins[i + 1] -= transfer;
      bins[i] += transfer;
    }
  }
  // Taper extreme left/right corners naturally so snow rounds off button corners
  bins[0] = Math.min(bins[0], maxHeight * 0.45);
  bins[len - 1] = Math.min(bins[len - 1], maxHeight * 0.45);
  for (let i = 0; i < len; i++) {
    if (bins[i] > maxHeight) bins[i] = maxHeight;
    if (bins[i] < 0) bins[i] = 0;
  }
}

export function stepSnowSimulation(sim: SnowSimulation, dt: number, elapsed: number): number {
  const safeDt = Math.max(0.001, Math.min(0.08, dt));
  const gust = Math.sin(elapsed * 0.42) * 14 + Math.cos(elapsed * 0.19) * 7;
  sim.wind = gust;

  const activePiles = Array.from(sim.piles.values());
  let deposits = 0;

  for (let i = 0; i < sim.particles.length; i++) {
    const p = sim.particles[i];
    const prevY = p.y;
    const sway = Math.sin(elapsed * p.wobbleSpeed + p.wobblePhase) * 16;
    p.x += (p.vx + sim.wind + sway) * safeDt;
    p.y += p.vy * safeDt;

    if (p.x < -8) p.x = sim.width + 6;
    if (p.x > sim.width + 8) p.x = -6;

    let landed = false;
    for (let j = 0; j < activePiles.length; j++) {
      const pile = activePiles[j];
      const { ledge, bins, binWidth } = pile;
      if (p.x < ledge.left + 2 || p.x > ledge.right - 2) continue;
      const binIdx = Math.max(0, Math.min(bins.length - 1, Math.floor((p.x - ledge.left) / binWidth)));
      const surfaceY = ledge.top - bins[binIdx];
      if (prevY <= surfaceY + 3 && p.y >= surfaceY - 1.5 && p.y <= ledge.top + 10) {
        const mass = 0.65 + p.radius * 0.34;
        bins[binIdx] = Math.min(ledge.maxHeight, bins[binIdx] + mass);
        if (binIdx > 0) bins[binIdx - 1] = Math.min(ledge.maxHeight, bins[binIdx - 1] + mass * 0.42);
        if (binIdx < bins.length - 1) {
          bins[binIdx + 1] = Math.min(ledge.maxHeight, bins[binIdx + 1] + mass * 0.42);
        }
        deposits += 1;
        landed = true;
        break;
      }
    }

    if (landed || p.y > sim.height + 12) {
      const respawned = spawnParticle(sim.width, sim.height, true);
      p.x = respawned.x;
      p.y = respawned.y;
      p.vx = respawned.vx;
      p.vy = respawned.vy;
      p.radius = respawned.radius;
    }
  }

  for (let j = 0; j < activePiles.length; j++) {
    const pile = activePiles[j];
    relaxSnowPile(pile.bins, pile.ledge.maxHeight);
  }

  return deposits;
}

/**
 * Gently scatters accumulated snow when user hovers or clicks near a snow-capped button/card.
 */
export function disturbSnowAtPoint(sim: SnowSimulation, px: number, py: number, radius = 44): number {
  let shedCount = 0;
  for (const pile of sim.piles.values()) {
    const { ledge, bins, binWidth } = pile;
    if (Math.abs(py - ledge.top) > radius) continue;
    if (px < ledge.left - radius || px > ledge.right + radius) continue;
    for (let i = 0; i < bins.length; i++) {
      const bx = ledge.left + (i + 0.5) * binWidth;
      const dist = Math.hypot(bx - px, ledge.top - py);
      if (dist < radius && bins[i] > 0.6) {
        const factor = 1 - dist / radius;
        const shed = bins[i] * factor * 0.55;
        bins[i] = Math.max(0.2, bins[i] - shed);
        shedCount += 1;
      }
    }
  }
  return shedCount;
}
