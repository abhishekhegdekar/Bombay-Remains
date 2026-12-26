import type { Rng } from '../core/rng';
import type { FootLevel } from '../systems/foot';
import { HOUSE } from '../systems/footPlaces';
import { sward } from './flora';
import { blend } from './fronts';
import { GeoBuilder } from './geo';
import type { Marks } from './footCamp';
import { gravel } from './stopLand';
import { Surf } from './surfaces';

/**
 * What lies on the ground of a place in the open: dust along the edge of the road, grass in cushions,
 * pebbles and fallen leaves, the tide's line on a beach, mended tar and skid marks on a highway. All of it
 * is flat or as low as grass, so nobody trips over what the game does not know about.
 */

type Free = (x: number, z: number, r: number) => boolean;

export function groundLife(b: GeoBuilder, m: Marks, l: FootLevel, rng: Rng, clear: Free): void {
  const [W, D, layout] = [l.width, l.depth, l.layout];
  // Nothing grows on the floor of the house, nor on its step.
  const free: Free = (x, z, r) => {
    if (!clear(x, z, r)) return false;
    const y = -z;
    const ox = (l.mirror ? -1 : 1) * x + W / 2;
    return layout !== 'house' || ox < HOUSE.x0 - 1 || ox > HOUSE.x1 + 1 || y < HOUSE.y0 - 1.2 || y > HOUSE.y1 + 1;
  };
  const was = b.surface;
  const spot = (r: number, z0 = 1, z1 = D - 1): [number, number] | null => {
    for (let k = 0; k < 6; k++) {
      const [x, z] = [rng.range(-W / 2 + 0.6, W / 2 - 0.6), -rng.range(z0, z1)];
      if (free(x, z, r)) return [x, z];
    }
    return null;
  };
  if (layout === 'roadblock') tarmac(b, m, W, D, rng, spot);
  else if (layout === 'shore' && (l.shore ?? 'sea') === 'sea') beach(b, m, W, D, rng, spot);
  else if (layout !== 'temple' && layout !== 'pump') earth(b, m, l, rng, spot, free);
  // Where the road ends and the ground begins there is dust, not a ruled line.
  if (layout === 'shore' || layout === 'falls') gravel(b, rng, -0.95, -0.1, 0.014, layout === 'shore' && (l.shore ?? 'sea') === 'sea' ? '#c4b088' : '#7a6c54', W / 2 + 20);
  if (layout === 'house') gravel(b, rng, -0.45, 0.35, 0.012, '#6a5a46', W / 2 + 20);
  b.surface = was;
}

type Spot = (r: number, z0?: number, z1?: number) => [number, number] | null;

function pebbles(b: GeoBuilder, rng: Rng, spot: Spot, n: number, cols: readonly string[]): void {
  b.surface = Surf.Rock;
  for (let i = 0; i < n; i++) {
    const p = spot(0.2);
    if (!p) continue;
    // Lying together, a few of a size.
    for (let k = rng.int(1, 5); k > 0; k--) {
      const s = rng.range(0.04, 0.12);
      b.box(s * 1.3, s * 0.7, s, p[0] + rng.range(-0.3, 0.3), s * 0.2, p[1] + rng.range(-0.3, 0.3), cols[rng.int(0, cols.length)]!, rng.range(-0.3, 0.3), rng.range(0, 3), rng.range(-0.3, 0.3));
    }
  }
}

function earth(b: GeoBuilder, m: Marks, l: FootLevel, rng: Rng, spot: Spot, free: Free): void {
  const [W, D] = [l.width, l.depth];
  const green = l.layout === 'falls' || l.shore === 'lighthouse';
  const col = green ? '#6f9040' : l.look === 'villa' ? '#76803e' : '#7c7c44';
  for (let i = 0; i < (W * D) / 60; i++) {
    const p = spot(0.6);
    if (!p) continue;
    m.stains.push({ x: p[0], z: p[1], rx: rng.range(0.6, 1.9), rz: rng.range(0.5, 1.3), ry: rng.range(0, 3), col: green ? '#3f4a28' : rng.chance(0.5) ? '#3f3224' : '#8a7455', a: rng.range(0.14, 0.32) });
  }
  const n = Math.round((W * D) / (green ? 26 : 34));
  for (let i = 0; i < n; i++) {
    const p = spot(0.7);
    if (!p) continue;
    const r = rng.range(0.3, 0.85);
    sward(b, rng, p[0] - r, p[0] + r, p[1] - r, p[1] + r, (GeoBuilder.leafFine ? 44 : 16) * r, col, (x, z) => Math.hypot(x - p[0], z - p[1]) < r && free(x, z, 0.3));
  }
  pebbles(b, rng, spot, Math.round((W * D) / 40), ['#7d7566', '#6a6256', '#8c7f6a']);
  leaves(b, rng, spot, Math.round((W * D) / 30), ['#8a6a34', '#6f5228', '#a0803c', '#5f6a34']);
}

/** Dry leaves, curled at one side, in drifts of a few. */
function leaves(b: GeoBuilder, rng: Rng, spot: Spot, n: number, cols: readonly string[]): void {
  b.surface = Surf.Leaf;
  for (let i = 0; i < n; i++) {
    const p = spot(0.15);
    if (!p) continue;
    for (let k = rng.int(1, 4); k > 0; k--) b.box(rng.range(0.07, 0.13), 0.004, rng.range(0.04, 0.07), p[0] + rng.range(-0.4, 0.4), 0.018, p[1] + rng.range(-0.4, 0.4), cols[rng.int(0, cols.length)]!, rng.range(-0.2, 0.2), rng.range(0, 3), rng.range(0, 0.35));
  }
}

function beach(b: GeoBuilder, m: Marks, W: number, D: number, rng: Rng, spot: Spot): void {
  // Tyre tracks from the road down to the boats, and the tracks of people who went and came back.
  const at = rng.range(-3, 3);
  for (const o of [-0.8, 0.8]) m.trails.push({ pts: Array.from({ length: 12 }, (_, i) => [at + o + Math.sin(i * 0.5) * 0.9, -0.4 - i * ((D - 9) / 12)] as [number, number]), w: 0.4, col: '#a08c64', a: 0.5 });
  for (let k = 0; k < 3; k++) {
    const [x0, sway] = [rng.range(-W / 2 + 3, W / 2 - 3), rng.range(-0.12, 0.12)];
    for (let i = 0; i < (D - 7) / 0.72; i++) m.stains.push({ x: x0 + sway * i + (i % 2 ? 0.13 : -0.13) + Math.sin(i * 0.3) * 0.3, z: -1 - i * 0.72, rx: 0.09, rz: 0.17, ry: 0, col: '#8f7b54', a: 0.55 });
  }
  // The line the last tide left: weed, shells and bits of net and foam.
  b.surface = Surf.None;
  for (let i = 0; i < W * 2.4; i++) {
    const x = -W / 2 + rng.range(0, W);
    const z = -D + 7 + Math.sin(x * 0.7) * 0.4 + rng.range(-0.25, 0.25);
    if (i % 3 === 0) b.box(rng.range(0.2, 0.6), 0.012, rng.range(0.03, 0.07), x, 0.012, z, rng.chance(0.5) ? '#4a4a2c' : '#5c5630', 0, rng.range(-0.6, 0.6), 0);
    else b.ellipsoid(rng.range(0.025, 0.05), 0.018, rng.range(0.02, 0.04), x, 0.014, z, ['#e6dcc8', '#c9a08a', '#d8cbb4'][i % 3]!, 6, 0, rng.range(0, 3), 0);
  }
  // Driftwood, bleached grey.
  b.surface = Surf.Wood;
  for (let i = 0; i < 5; i++) {
    const p = spot(0.8, 4, D - 7);
    if (!p) continue;
    const [a, len] = [rng.range(0, 3), rng.range(0.7, 1.5)];
    const [dx, dz] = [Math.cos(a) * len * 0.5, Math.sin(a) * len * 0.5];
    b.tube([[p[0] - dx, 0.04, p[1] - dz], [p[0], 0.09, p[1] + 0.08], [p[0] + dx, 0.05, p[1] + dz]], 0.045, '#a39a88', 0.5, 6);
  }
  // Coarse grass that holds the top of the beach together.
  for (let i = 0; i < 18; i++) {
    const p = spot(0.6, 0.9, 5);
    if (p) sward(b, rng, p[0] - 0.5, p[0] + 0.5, p[1] - 0.35, p[1] + 0.35, GeoBuilder.leafFine ? 34 : 14, '#a8a05a', () => true);
  }
  pebbles(b, rng, spot, 12, ['#b3a68c', '#8f8672']);
}

function tarmac(b: GeoBuilder, m: Marks, W: number, D: number, rng: Rng, spot: Spot): void {
  // Mended places, squares let into the old surface.
  b.surface = Surf.Asphalt;
  for (let i = 0; i < 12; i++) {
    const [x, z] = [rng.range(-W / 2 + 2, W / 2 - 2), -rng.range(2, D - 3)];
    b.box(rng.range(1, 2.6), 0.004, rng.range(1.4, 4.2), x, 0.002 + i * 0.0003, z, rng.chance(0.6) ? '#37383c' : '#55565a', 0, rng.range(-0.04, 0.04), 0);
  }
  // They braked hard here, all of them.
  for (let i = 0; i < 6; i++) {
    const [x, z, turn] = [rng.range(-W / 2 + 3, W / 2 - 3), -rng.range(4, D - 9), rng.range(-0.5, 0.5)];
    for (const o of [-0.75, 0.75]) m.trails.push({ pts: Array.from({ length: 7 }, (_, k) => [x + o + turn * (k / 6) ** 2 * 3, z - k * 0.9] as [number, number]), w: 0.24, col: '#17181b', a: 0.55 });
  }
  for (let i = 0; i < 8; i++) {
    const p = spot(0.5);
    if (p) m.stains.push({ x: p[0], z: p[1], rx: rng.range(0.4, 1), rz: rng.range(0.3, 0.8), ry: rng.range(0, 3), col: '#1a1b1f', a: rng.range(0.3, 0.55) });
  }
  // Grit and weeds against the crash barriers.
  for (const s of [-1, 1]) {
    for (let i = 0; i < D / 1.6; i++) if (rng.chance(0.6)) sward(b, rng, s * (W / 2 + 0.05), s * (W / 2 + 0.5), -i * 1.6 - 1.2, -i * 1.6, GeoBuilder.leafFine ? 12 : 6, blend('#6d7a3e', '#8a8a4a', rng.next()), () => true);
  }
  pebbles(b, rng, spot, 16, ['#5e5e60', '#7a7a78', '#8a4a32']);
  leaves(b, rng, spot, 22, ['#8a6a34', '#6f5228', '#5f6a34']);
}
