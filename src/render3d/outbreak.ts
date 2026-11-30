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

/** A car that burned out: black shell, no glass, rims on the ground, embers still glowing inside. */
export function burntCar(b: GeoBuilder, glow: GeoBuilder, rng: Rng, x: number, z: number, night: boolean): void {
  const yaw = rng.range(-0.5, 0.5);
  b.box(1.7, 0.5, 3.8, x, 0.42, z, '#26211e', 0, yaw, 0.04);
  b.box(1.5, 0.08, 2.0, x, 1.12, z + 0.2, '#2e2824', 0, yaw, 0.04);
  for (const sx of [-0.7, 0.7]) for (const sz of [-0.7, 1.1]) b.box(0.08, 0.5, 0.08, x + sx, 0.88, z + sz, '#1c1816', 0, yaw, 0);
  // Rust coming through on the bonnet, and the rims sitting on the road.
  b.box(1.2, 0.02, 0.9, x, 0.68, z - 1.3, '#6a3a22', 0, yaw, 0);
  for (const sx of [-0.75, 0.75]) for (const sz of [-1.25, 1.25]) b.cylinder(0.22, 0.18, x + sx, 0.22, z + sz, '#3a3632', 8);
  // Soot on the ground round it.
  b.box(2.6, 0.01, 4.6, x, 0.008, z, '#1e1c1a', 0, yaw, 0);
  if (night) {
    glow.box(0.9, 0.06, 1.2, x, 0.6, z + 0.2, '#c8401a', 0, yaw, 0);
    flames(glow, x + 0.2, 0.6, z + 0.4, 0.55);
  }
}

/** A car on its roof, wheels in the air. */
export function overturnedCar(b: GeoBuilder, rng: Rng, x: number, z: number): void {
  const paint = pick(rng, CAR_PAINT);
  const yaw = rng.range(-0.8, 0.8);
  b.box(1.4, 0.42, 1.9, x, 0.21, z + 0.2, paint, 0, yaw, 0);
  b.box(1.7, 0.6, 3.8, x, 0.72, z, paint, 0, yaw, 0);
  b.box(1.66, 0.05, 3.7, x, 1.03, z, '#2a2a2e', 0, yaw, 0);
  for (const sx of [-0.75, 0.75]) for (const sz of [-1.25, 1.25]) {
    const c = Math.cos(yaw);
    const sn = Math.sin(yaw);
    b.cylinder(0.32, 0.22, x + sx * c + sz * sn, 1.25, z - sx * sn + sz * c, '#18181b', 8);
  }
  // Glass all round it.
  for (let i = 0; i < 6; i++) b.box(0.2, 0.01, 0.15, x + rng.range(-1.5, 1.5), 0.01, z + rng.range(-2.4, 2.4), '#9fb4c4', 0, rng.range(0, 3), 0);
}

/** An ambulance left with its back doors open, a stretcher on the road, lights still turning. */
export function ambulance(b: GeoBuilder, glow: GeoBuilder, x: number, z: number, side: number, night: boolean): void {
  b.box(2.0, 2.2, 5.0, x, 1.3, z, '#f2f0ea');
  b.box(1.9, 0.9, 1.4, x, 0.85, z - 3.1, '#f2f0ea');
  b.box(1.7, 0.55, 0.05, x, 1.45, z - 2.5, '#2a3440', 0.4, 0, 0);
  // A green stripe and a plain green cross: no real service's markings.
  b.box(2.02, 0.25, 5.02, x, 1.1, z, '#2f9e5a');
  for (const s of [-1, 1]) {
    b.box(0.02, 0.6, 0.18, x + s * 1.01, 1.75, z + 0.4, '#2f9e5a');
    b.box(0.02, 0.18, 0.6, x + s * 1.01, 1.75, z + 0.4, '#2f9e5a');
  }
  for (const zz of [z - 3, z + 1.6]) for (const s of [-1, 1]) b.cylinder(0.4, 0.26, x + s * 0.95, 0.4, zz, '#18181b', 10);
  // Rear doors swung wide, and the stretcher half out.
  for (const s of [-1, 1]) b.box(0.05, 1.8, 0.95, x + s * 1.45, 1.2, z + 2.85, '#ecebe4', 0, s * 1.2, 0);
  b.box(0.6, 0.12, 1.9, x - side * 0.2, 0.6, z + 3.6, '#c8ccd2', 0.25, 0, 0);
  b.box(0.5, 0.06, 1.6, x - side * 0.2, 0.68, z + 3.6, '#2e6fb7', 0.25, 0, 0);
  const L = night ? glow : b;
  L.box(0.35, 0.14, 0.2, x - 0.5, 2.48, z - 2.4, '#ff3a2a');
  L.box(0.35, 0.14, 0.2, x + 0.5, 2.48, z - 2.4, '#3a6aff');
}

/** A handcart of vegetables tipped over, its tarp torn, onions and tomatoes everywhere. */
export function tippedCart(b: GeoBuilder, rng: Rng, x: number, z: number): void {
  const yaw = rng.range(0, Math.PI);
  b.box(1.1, 0.12, 1.8, x, 0.45, z, '#7a5a34', 1.1, yaw, 0);
  b.cylinder(0.42, 0.08, x + 0.5, 0.42, z, '#5a4026', 10);
  b.box(1.4, 0.02, 1.2, x - 0.7, 0.02, z + 0.3, pick(rng, ['#2e6fb7', '#c8281f', '#e0602a']), 0, yaw, 0);
  for (let i = 0; i < 18; i++) {
    b.blob(0.07, x + rng.range(-1.6, 1.2), 0.06, z + rng.range(-1.2, 1.4), pick(rng, ['#c8281f', '#d86a2a', '#9a5a8a', '#3f9e5a']), 0.9);
  }
}

/**
 * A building that came down: a heap of broken concrete, rebar sticking out, a floor slab leaning
 * against the heap. Kept on the footpath, out of the lanes.
 */
export function collapse(b: GeoBuilder, rng: Rng, x0: number, x1: number, z: number): void {
  const s = Math.sign(x0 + x1) || 1;
  const mid = (x0 + x1) / 2;
  for (let i = 0; i < 16; i++) {
    const x = rng.range(Math.min(x0, x1), Math.max(x0, x1));
    const zz = z + rng.range(-2.6, 2.6);
    const sz = rng.range(0.3, 0.8);
    b.box(sz, sz * 0.6, sz * 0.9, x, sz * 0.3, zz, pick(rng, ['#8f8a80', '#a8a296', '#7a756c', '#b8a890']), rng.range(-0.4, 0.4), rng.range(0, 3), rng.range(-0.4, 0.4));
  }
  b.blob(1.4, mid, -0.4, z, '#8a857c', 0.6);
  // The slab, with its floor tiles still on.
  b.box(2.6, 0.2, 3.4, mid + s * 0.3, 1.1, z, '#a8a296', 0, 0.2, s * 0.6);
  b.box(2.4, 0.02, 3.2, mid + s * 0.24, 1.21, z, '#c8b89a', 0, 0.2, s * 0.6);
  for (let i = 0; i < 5; i++) b.box(0.03, 0.9, 0.03, mid + rng.range(-0.8, 0.8), 1.3, z + rng.range(-1.4, 1.4), '#6a3a22', rng.range(-0.6, 0.6), 0, rng.range(-0.6, 0.6));
  // Dust settled on the road edge.
  b.box(Math.abs(x1 - x0) * 0.8, 0.01, 4.4, mid, 0.006, z, '#7f7a70');
}

/** An army checkpoint that was overrun: sandbags, a tent, a striped barrier, a jeep with its door open. */
export function checkpoint(b: GeoBuilder, glow: GeoBuilder, x: number, z: number, side: number, night: boolean): void {
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI - Math.PI / 2;
    b.box(0.9, 0.45, 0.5, x + Math.cos(a) * 2.2 * side, 0.23, z + Math.sin(a) * 2.2, '#8a7a56', 0, a, 0);
    b.box(0.9, 0.45, 0.5, x + Math.cos(a) * 2.2 * side, 0.66, z + Math.sin(a) * 2.2 + 0.1, '#7f7050', 0, a, 0);
  }
  b.box(3, 1.4, 3, x + side * 4.5, 0.7, z, '#5f6a48');
  b.cylinder(2.2, 1.3, x + side * 4.5, 2.05, z, '#56603f', 4, 0.05);
  b.box(0.1, 0.1, 4, x - side * 0.6, 1.0, z - 3, '#f2efe6', 0, 0, side * 0.35);
  for (let i = 0; i < 4; i++) b.box(0.11, 0.11, 0.5, x - side * 0.6, 1.0 + (i - 1.5) * 0.18 * side * 0.35, z - 4.5 + i, '#c8281f', 0, 0, side * 0.35);
  // The jeep.
  b.box(1.6, 0.8, 3.2, x + side * 2.4, 0.75, z + 4.2, '#4f5a40');
  b.box(1.5, 0.05, 0.05, x + side * 2.4, 1.6, z + 3.2, '#2a2a2e');
  for (const sx of [-0.7, 0.7]) for (const sz of [-1, 1]) b.cylinder(0.36, 0.25, x + side * 2.4 + sx, 0.36, z + 4.2 + sz, '#18181b', 8);
  if (night) glow.box(0.12, 0.12, 0.12, x + side * 2.4, 1.3, z + 2.55, '#ffb020');
}

/** A fishing boat dragged up the beach and left, nets heaped in it. */
export function beachedBoat(b: GeoBuilder, rng: Rng, x: number, z: number): void {
  const yaw = rng.range(-0.6, 0.6);
  const paint = pick(rng, ['#2e6fb7', '#c8281f', '#3f9e5a', '#f2c230']);
  b.box(1.6, 0.7, 6, x, 0.45, z, paint, 0, yaw, 0.15);
  b.box(1.2, 0.2, 5.4, x, 0.75, z, '#5a3e26', 0, yaw, 0.15);
  b.box(0.5, 0.5, 1.2, x, 0.5, z - 3.1, paint, 0.5, yaw, 0.15);
  b.blob(0.5, x, 0.9, z + 1, '#4a6a5a', 0.6);
  b.box(0.1, 2.2, 0.1, x, 1.8, z - 0.8, '#6b5434', 0, yaw, 0.15);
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
  // Wrecks: burnt out, on their roof, an ambulance that never left.
  const wreck = rng.next();
  if (wreck < (city ? 0.22 : 0.14)) burntCar(b, glow, rng, midSide() * (kerb + (city ? 1.0 : 1.4)), -rng.range(5, CHUNK_M - 5), night);
  else if (wreck < (city ? 0.34 : 0.24)) overturnedCar(b, rng, midSide() * (outer - (city ? 1.0 : 0.2) + (city ? 0 : 2)), -rng.range(5, CHUNK_M - 5));
  else if (wreck < (city ? 0.4 : 0.27)) ambulance(b, glow, midSide() * (kerb + 1.2), -rng.range(7, CHUNK_M - 7), 1, night);
  if (city) {
    if (rng.chance(0.55)) saggingWires(b, kerb + 1.6, -rng.range(4, CHUNK_M - 4));
    if (rng.chance(0.25)) tippedCart(b, rng, midSide() * rng.range(kerb + 0.6, outer - 0.6), -rng.range(3, CHUNK_M - 3));
    // Now and then a building has come down across the footpath.
    if (rng.chance(0.12)) {
      const s = midSide();
      collapse(b, rng, s * (kerb + 0.3), s * outer, -rng.range(5, CHUNK_M - 5));
    }
    return;
  }
  if (terrain === 'highway') {
    if (rng.chance(0.18)) brokenTruck(b, (outer + 1.4), -rng.range(8, CHUNK_M - 8), 1);
    else if (rng.chance(0.08)) tollBooth(b, glow, -(outer + 1.2), -rng.range(6, CHUNK_M - 6), -1, night);
    else if (rng.chance(0.07)) checkpoint(b, glow, -(outer + 2.4), -rng.range(7, CHUNK_M - 7), -1, night);
  }
  if (terrain === 'coast' && rng.chance(0.18)) beachedBoat(b, rng, -(outer + rng.range(4, 10)), -rng.range(5, CHUNK_M - 5));
  if (terrain === 'ghat' && rng.chance(0.3)) chevrons(b, outer + 0.25, -rng.range(6, CHUNK_M - 2));
  if (terrain === 'coast' && rng.chance(0.1)) lighthouse(b, glow, -(outer + rng.range(40, 60)), -rng.range(4, CHUNK_M - 4), night);
}
