import type { Rng } from '../core/rng';
import type { GeoBuilder } from './geo';
import { CHUNK_M } from './city';

/**
 * Signs of the emergency along Story roads: cars left with their doors open, burning barrels,
 * police barricades with lights, belongings dropped by people on foot, sagging wires,
 * a broken-down truck, an empty toll booth, a far lighthouse. All baked into the chunk, so it
 * costs no extra draw calls. No brand names anywhere.
 */
export type OutbreakTerrain = 'city' | 'highway' | 'ghat' | 'coast';

const CAR_PAINT = ['#c0392b', '#e8e4d8', '#2c6fb0', '#3d3f44', '#d98e04', '#6a7a5a', '#8a8f96'];
const BAG = ['#c8281f', '#2e6fb7', '#f2c230', '#3f9e5a', '#8b3fa8', '#e0602a', '#5a3e26'];

function pick<T>(rng: Rng, arr: T[]): T {
  return arr[rng.int(0, arr.length)]!;
}

/** A small car with a door hanging open and its hazards blinking (a glow block). */
export function abandonedCar(b: GeoBuilder, glow: GeoBuilder, rng: Rng, x: number, z: number, side: number, night: boolean): void {
  const paint = pick(rng, CAR_PAINT);
  const yaw = rng.range(-0.35, 0.35);
  b.box(1.7, 0.6, 3.8, x, 0.55, z, paint, 0, yaw, 0);
  b.box(1.5, 0.5, 2.0, x, 1.1, z + 0.2, paint, 0, yaw, 0);
  b.box(1.4, 0.42, 0.05, x, 1.1, z - 0.82, '#2a3440', 0.35, yaw, 0);
  // Open door, swung out towards the road.
  b.box(0.06, 0.9, 1.0, x - side * 1.15, 0.75, z - 0.2, paint, 0, yaw - side * 0.9, 0);
  for (const sx of [-0.75, 0.75]) for (const sz of [-1.25, 1.25]) b.cylinder(0.32, 0.22, x + sx, 0.32, z + sz, '#18181b', 8);
  // Suitcase spilled beside it.
  b.box(0.5, 0.35, 0.7, x - side * 1.6, 0.18, z + 0.9, pick(rng, BAG), 0, rng.range(0, 3), 0);
  if (night) for (const sx of [-0.7, 0.7]) glow.box(0.18, 0.1, 0.05, x + sx, 0.75, z - 1.92, '#ffb020');
  else for (const sx of [-0.7, 0.7]) b.box(0.18, 0.1, 0.05, x + sx, 0.75, z - 1.92, '#c8801a');
}

/**
 * Flickery-looking flames as a few thin cones of orange and yellow (not a glowing ball), sitting
 * with their base at height y.
 */
export function flames(glow: GeoBuilder, x: number, y: number, z: number, s = 1): void {
  const tongues: Array<[number, number, number, number, string]> = [
    [0, 0, 0.2, 0.62, '#ff6a14'], [0.12, 0.06, 0.13, 0.46, '#ff9a2a'], [-0.11, -0.05, 0.14, 0.5, '#ff8420'], [0.02, 0.02, 0.09, 0.36, '#ffd25a'],
  ];
  for (const [dx, dz, r, h, col] of tongues) glow.cylinder(r * s, h * s, x + dx * s, y + (h * s) / 2, z + dz * s, col, 5, 0.01);
}

export function barrelFire(b: GeoBuilder, glow: GeoBuilder, x: number, z: number, pools: number[]): void {
  b.cylinder(0.32, 0.85, x, 0.43, z, '#3d4a3a', 9);
  b.cylinder(0.33, 0.05, x, 0.86, z, '#2a3028', 9);
  flames(glow, x, 0.86, z);
  pools.push(x, z, 3.2, 0);
}

/** Wooden police barricade, striped, with a red and blue light on top. */
export function barricade(b: GeoBuilder, glow: GeoBuilder, x: number, z: number, night: boolean): void {
  for (const dz of [-0.9, 0.9]) b.box(0.08, 1.0, 0.08, x, 0.5, z + dz, '#5a4a38');
  for (let i = 0; i < 5; i++) b.box(0.1, 0.3, 0.4, x, 0.85, z - 0.8 + i * 0.4, i % 2 ? '#f2efe6' : '#c8281f');
  const L = night ? glow : b;
  L.box(0.14, 0.12, 0.14, x, 1.1, z - 0.4, '#ff3a2a');
  L.box(0.14, 0.12, 0.14, x, 1.1, z + 0.4, '#3a6aff');
}

/** Belongings dropped by people who left on foot: bags, a bedroll, clothes, paper. */
export function droppedThings(b: GeoBuilder, rng: Rng, x0: number, x1: number): void {
  const n = rng.int(3, 8);
  for (let i = 0; i < n; i++) {
    const x = rng.range(x0, x1);
    const z = -rng.range(1, CHUNK_M - 1);
    const k = rng.int(0, 4);
    if (k === 0) b.box(0.45, 0.3, 0.6, x, 0.15, z, pick(rng, BAG), 0, rng.range(0, 3), 0);
    else if (k === 1) b.cylinder(0.18, 0.8, x, 0.18, z, pick(rng, BAG), 8);
    else if (k === 2) b.box(0.7, 0.03, 0.5, x, 0.02, z, pick(rng, BAG), 0, rng.range(0, 3), 0);
    else b.box(0.3, 0.01, 0.22, x, 0.01, z, '#ece8dc', 0, rng.range(0, 3), 0);
  }
}

/** Wires sagging across the street between two poles. */
export function saggingWires(b: GeoBuilder, x: number, z: number): void {
  for (const s of [-1, 1]) b.cylinder(0.12, 8, s * x, 4, z, '#6f6a62', 6, 0.09);
  for (const [dz, sag] of [[-0.3, 1.2], [0, 1.6], [0.35, 0.9]] as Array<[number, number]>) {
    const n = 8;
    for (let i = 0; i < n; i++) {
      const t0 = i / n;
      const t1 = (i + 1) / n;
      const xa = -x + 2 * x * t0;
      const xb = -x + 2 * x * t1;
      const ya = 7.6 - sag * 4 * t0 * (1 - t0);
      const yb = 7.6 - sag * 4 * t1 * (1 - t1);
      const len = Math.hypot(xb - xa, yb - ya);
      b.box(len, 0.03, 0.03, (xa + xb) / 2, (ya + yb) / 2, z + dz, '#1c1c1f', 0, 0, Math.atan2(yb - ya, xb - xa));
    }
  }
}

export function brokenTruck(b: GeoBuilder, x: number, z: number, side: number): void {
  const tilt = side * 0.08;
  b.box(2.2, 1.9, 1.8, x, 1.35, z - 2.8, '#d8822a', 0, 0, tilt);
  b.box(2.0, 0.6, 0.06, x, 1.8, z - 3.71, '#2a3e52', 0, 0, tilt);
  b.box(2.3, 2.3, 5.2, x, 1.55, z + 0.8, '#3f6a8a', 0, 0, tilt);
  b.box(2.32, 0.4, 5.22, x, 2.4, z + 0.8, '#f2c230', 0, 0, tilt);
  for (const zz of [z - 2.8, z, z + 2.3]) for (const s of [-1, 1]) b.cylinder(0.45, 0.3, x + s * 1.05, 0.42, zz, '#18181b', 10);
  // Bonnet up and a warning triangle behind it.
  b.box(2.0, 0.06, 1.0, x, 2.5, z - 3.4, '#d8822a', -0.9, 0, 0);
  b.box(0.04, 0.5, 0.5, x - side * 1.6, 0.25, z + 5, '#c8281f', 0, 0, 0);
}

function tollBooth(b: GeoBuilder, glow: GeoBuilder, x: number, z: number, side: number, night: boolean): void {
  b.box(1.6, 2.4, 2.4, x, 1.2, z, '#e6e2da');
  b.box(1.8, 0.25, 2.6, x, 2.5, z, '#2f7a4a');
  b.box(0.05, 0.9, 1.4, x - side * 0.81, 1.5, z, '#2a3440');
  // Broken barrier arm lying across the shoulder.
  b.box(3.2, 0.1, 0.1, x - side * 2.2, 0.2, z - 1.4, '#f2efe6', 0, 0.3, 0);
  for (let i = 0; i < 4; i++) b.box(0.4, 0.11, 0.11, x - side * (0.9 + i * 0.8), 0.2, z - 1.4 - i * 0.24, '#c8281f', 0, 0.3, 0);
  if (night) glow.box(0.05, 0.5, 1.0, x - side * 0.82, 1.6, z, '#cfe8ff');
}

function lighthouse(b: GeoBuilder, glow: GeoBuilder, x: number, z: number, night: boolean): void {
  b.blob(6, x, -2, z, '#6e665c', 0.6);
  b.cylinder(1.3, 14, x, 7, z, '#f2efe6', 10, 0.9);
  for (const y of [3, 7, 11]) b.cylinder(1.25, 1.2, x, y, z, '#c8281f', 10, 1.0);
  b.cylinder(1.1, 1.2, x, 14.6, z, '#2a2a2e', 8);
  (night ? glow : b).cylinder(0.8, 0.9, x, 14.6, z, '#fff4c4', 8);
  b.cylinder(1.3, 0.6, x, 15.5, z, '#c8281f', 8, 0.2);
}

/** Yellow chevrons on the outside of a hairpin. */
function chevrons(b: GeoBuilder, x: number, z: number): void {
  for (let i = 0; i < 3; i++) {
    const zz = z - i * 2.2;
    b.box(0.08, 1.0, 0.08, x, 0.5, zz, '#8f8a80');
    b.box(0.05, 0.7, 0.8, x, 1.25, zz, '#f2c230');
    b.box(0.06, 0.12, 0.5, x - 0.01, 1.35, zz - 0.12, '#1c1c1f', 0.8, 0, 0);
    b.box(0.06, 0.12, 0.5, x - 0.01, 1.15, zz - 0.12, '#1c1c1f', -0.8, 0, 0);
  }
}

/**
 * Adds the emergency layer to one chunk. `kerb` is where the road edge ends (the footpath or
 * shoulder starts), `outer` is how far the strip beside the road goes.
 */
export function outbreakProps(
  b: GeoBuilder, glow: GeoBuilder, rng: Rng, terrain: OutbreakTerrain, kerb: number, outer: number, night: boolean, pools: number[],
): void {
  const city = terrain === 'city';
  const midSide = (): -1 | 1 => (rng.chance(0.5) ? -1 : 1);
  // A car left on the kerb, half on the road.
  if (rng.chance(city ? 0.5 : 0.35)) {
    const side = terrain === 'ghat' || terrain === 'coast' ? 1 : midSide();
    abandonedCar(b, glow, rng, side * (kerb + (city ? 0.9 : 1.1)), -rng.range(5, CHUNK_M - 5), side, night);
  }
  // Burning barrels and police barricades on the footpath or shoulder.
  if (rng.chance(city ? 0.4 : 0.2)) barrelFire(b, glow, midSide() * rng.range(kerb + 0.6, outer - 0.4), -rng.range(2, CHUNK_M - 2), pools);
  if (rng.chance(city ? 0.25 : 0.15)) barricade(b, glow, midSide() * (kerb + 0.7), -rng.range(3, CHUNK_M - 3), night);
  // Belongings dropped along the edge.
  if (rng.chance(0.6)) {
    const s = midSide();
    const [x0, x1] = [kerb + 0.2, outer - 0.2];
    droppedThings(b, rng, s > 0 ? x0 : -x1, s > 0 ? x1 : -x0);
  }
  if (city) {
    if (rng.chance(0.55)) saggingWires(b, kerb + 1.6, -rng.range(4, CHUNK_M - 4));
    return;
  }
  if (terrain === 'highway') {
    if (rng.chance(0.18)) brokenTruck(b, (outer + 1.4), -rng.range(8, CHUNK_M - 8), 1);
    else if (rng.chance(0.08)) tollBooth(b, glow, -(outer + 1.2), -rng.range(6, CHUNK_M - 6), -1, night);
  }
  if (terrain === 'ghat' && rng.chance(0.3)) chevrons(b, outer + 0.25, -rng.range(6, CHUNK_M - 2));
  if (terrain === 'coast' && rng.chance(0.1)) lighthouse(b, glow, -(outer + rng.range(40, 60)), -rng.range(4, CHUNK_M - 4), night);
}
