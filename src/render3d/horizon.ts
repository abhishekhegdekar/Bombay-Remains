import * as THREE from 'three';
import { GeoBuilder } from './geo';
import type { Region } from './checkpoints';

/**
 * What closes the view behind a story set. Hills in the air's own colour, paler with distance: the
 * flat-topped ranges of the Sahyadris on the Deccan and in the ghats, low headlands on the coast.
 * In the city, a skyline with its floors, water tanks and the few windows still lit; elsewhere a
 * village: low roofs, a water tower, a phone mast and trees. `sea`: open water along the back, so the
 * land sinks away on both sides of it and nobody lives on the horizon.
 */
export function buildHorizon(b: GeoBuilder, glow: GeoBuilder, region: Region | undefined, sky: THREE.Color, far: number, dark: boolean, green: boolean, sea = false): void {
  // Ridges all the way round, since the cameras look every way.
  const height = region === 'ghat' ? 1.5 : region === 'coast' ? 0.55 : region === 'city' || !region ? 0.7 : 1;
  for (let row = 0; row < 3; row++) {
    const r = far * (0.56 + row * 0.15);
    const col = new THREE.Color(green ? '#2f4a30' : '#3a4034').lerp(sky, 0.3 + row * 0.2);
    ridge(b, r, r * (0.075 + row * 0.03) * height, col, sky, row * 11 + (region?.length ?? 0) * 3.1, region === 'coast' ? 0.2 : 0.65, sea ? (a) => shoreline(a, [-Math.PI / 2 - 0.8, -Math.PI / 2 + 0.8]) : undefined);
  }
  if (green || sea) return;
  if (region && region !== 'city') village(b, glow, region, sky, far * 0.5, dark);
  else skyline(b, glow, sky, far * 0.62, dark);
}

/** The far distance round a place on foot: which way things lie, in turns of the circle from +x towards +z. */
export interface Round {
  /** Open sea over this stretch, in radians from and to: the hills sink into it. */
  sea?: [number, number];
  /** Middles of the stretches with a town or a village on them. */
  towns: number[];
  town: 'city' | 'village';
}

/**
 * The same hills, towns and villages all the way round a place that is walked through, where the
 * camera turns every way and the fog is close: drawn unfogged, beyond it, in the air's own colour.
 */
export function buildRound(b: GeoBuilder, glow: GeoBuilder, region: Region, sky: THREE.Color, far: number, dark: boolean, o: Round): void {
  const height = region === 'ghat' ? 1.7 : region === 'coast' ? 0.6 : 1.1;
  const low = (a: number): number => (o.sea ? shoreline(a, o.sea) : 1);
  for (let row = 0; row < 3; row++) {
    const r = far * (0.72 + row * 0.16);
    const col = new THREE.Color(region === 'coast' ? '#2f4632' : region === 'ghat' ? '#2f4a30' : '#3a4034').lerp(sky, 0.46 + row * 0.17);
    ridge(b, r, r * (0.075 + row * 0.03) * height, col, sky, row * 11 + region.length * 3.1, region === 'coast' ? 0.2 : 0.65, low);
  }
  o.towns.forEach((a, i) => {
    const t = new GeoBuilder();
    const g = new GeoBuilder();
    // Paler than on a set: there is all the fog between them and the yard.
    if (o.town === 'city') skyline(t, g, sky, far * 0.6, dark, i * 5, 0.3);
    else village(t, g, region, sky, far * 0.52, dark, i * 5, 0.22);
    // Built along the back (-z); turned to where it lies.
    const m = new THREE.Matrix4().makeRotationY(-Math.PI / 2 - a);
    for (const [from, to] of [[t, b], [g, glow]] as const) {
      const geo = from.build();
      if (geo.getAttribute('position')) to.addBuilt(geo, m);
      geo.dispose();
    }
  });
}

/** How much of the hills is left in this direction: none over the sea, all of them a little way past its ends. */
function shoreline(a: number, sea: readonly [number, number]): number {
  const mid = (sea[0] + sea[1]) / 2;
  const d = Math.abs(Math.atan2(Math.sin(a - mid), Math.cos(a - mid))) - (sea[1] - sea[0]) / 2;
  const k = Math.min(1, Math.max(0, d / 0.45));
  return k * k * (3 - 2 * k);
}

/** Smooth noise round the circle: `n` bumps, 0..1. */
function round(a: number, n: number, seed: number): number {
  const h = (i: number): number => {
    const v = Math.sin((((i % n) + n) % n) * 127.1 + seed * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const t = (a / (Math.PI * 2)) * n;
  const i = Math.floor(t);
  const f = t - i;
  const e = f * f * (3 - 2 * f);
  return h(i) + (h(i + 1) - h(i)) * e;
}

/** One range of hills round the set. `mesa`: how flat its tops are cut, 0..1. */
function ridge(b: GeoBuilder, r: number, top: number, col: THREE.Color, sky: THREE.Color, seed: number, mesa: number, scale: (a: number) => number = () => 1): void {
  const n = 132;
  const pos: number[] = [];
  const rgb: number[] = [];
  const foot = col.clone().lerp(sky, 0.45);
  const lit = col.clone().multiplyScalar(1.08);
  const at = (i: number): [number, number, number] => {
    const a = (i / n) * Math.PI * 2;
    const raw = round(a, 9, seed) * 0.62 + round(a, 23, seed + 3) * 0.26 + round(a, 61, seed + 7) * 0.12;
    // Lava plateaus: long level tops with steep shoulders.
    const s = Math.min(1, Math.max(0, (raw - 0.34) / 0.2));
    const flat = 0.36 + 0.5 * s * s * (3 - 2 * s) + raw * 0.14;
    const k = scale(a);
    return [Math.cos(a) * r, top * (raw + (flat - raw) * mesa) * k - (1 - k) * 3.2, Math.sin(a) * r];
  };
  for (let i = 0; i < n; i++) {
    const p = at(i);
    const q = at((i + 1) % n);
    // The side that rises toward the sun is a touch lighter, so a range has form and not one edge.
    const k = 1 + Math.max(-0.05, Math.min(0.05, (p[1] - q[1]) * 0.06));
    const c = (v: THREE.Color): [number, number, number] => [Math.min(1, v.r * k), Math.min(1, v.g * k), Math.min(1, v.b * k)];
    const quad: Array<[number, number, number, THREE.Color]> = [
      [p[0], -3, p[2], foot], [q[0], -3, q[2], foot], [q[0], q[1], q[2], lit],
      [p[0], -3, p[2], foot], [q[0], q[1], q[2], lit], [p[0], p[1], p[2], lit],
    ];
    // Facing the set, in the middle of the ring.
    for (const [x, y, z, v] of quad) {
      pos.push(x, y, z);
      rgb.push(...c(v));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  g.computeVertexNormals();
  b.addPainted(g);
}

/** Where along the back of the set the i-th of n buildings stands. */
const spot = (i: number, n: number, r: number): [number, number] => {
  const a = -Math.PI * 0.8 + (i / (n - 1)) * Math.PI * 0.6;
  return [Math.cos(a) * r, Math.sin(a) * r];
};

/** `seed` shuffles which building is which; `haze` is how much more of the air lies in front of them. */
function skyline(b: GeoBuilder, glow: GeoBuilder, sky: THREE.Color, r: number, dark: boolean, seed = 0, haze = 0): void {
  const body = new THREE.Color('#23262c').lerp(sky, 0.35 + haze);
  const band = body.clone().multiplyScalar(dark ? 0.82 : 0.93);
  const n = 26;
  for (let at = 0; at < n; at++) {
    const i = at + seed;
    const [x, z] = spot(at, n, r + ((i * 5) % 3) * 3);
    const w = 4 + (i % 4) * 2;
    const floors = Math.round((3 + ((i * 13) % 7) * 1.1) * (i % 7 === 3 ? 1.9 : 1) / 1.1);
    const h = floors * 1.1;
    b.box(w, h, w * 0.8, x, h / 2, z, body);
    // A dark band of windows on every floor, a stair tower and a water tank on the roof.
    for (let f = 0; f < floors - 1; f++) b.box(w * 0.86, 0.5, 0.1, x, 0.75 + f * 1.1, z + w * 0.4, band);
    b.box(w * 0.28, 1.2, w * 0.3, x + w * 0.2, h + 0.6, z, body);
    if (i % 2 === 0) b.cylinder(0.55, 0.9, x - w * 0.25, h + 0.45, z, band, 8);
    if (i % 9 === 4) b.box(0.12, 4, 0.12, x + w * 0.3, h + 3, z, body);
    if (!dark) continue;
    // Somebody is still up here and there: a window in its place on its floor, not a loose light.
    for (let k = 0; k < 2; k++) {
      if ((i * 7 + k * 5) % 6 > 1) continue;
      const f = 1 + ((i * 3 + k * 2) % Math.max(1, floors - 2));
      const col = Math.round((w * 0.8) / 0.62);
      const c = ((i * 5 + k * 3) % col) - (col - 1) / 2;
      glow.box(0.34, 0.4, 0.06, x + c * 0.62, 0.75 + f * 1.1, z + w * 0.4 + 0.06, k ? '#a8803e' : '#8f7a52');
    }
  }
}

function village(b: GeoBuilder, glow: GeoBuilder, region: Region, sky: THREE.Color, r: number, dark: boolean, seed = 0, haze = 0): void {
  const wall = new THREE.Color(region === 'coast' ? '#5a4238' : '#4a4238').lerp(sky, 0.34 + haze);
  const roof = new THREE.Color(region === 'coast' ? '#5a2f26' : '#3a3632').lerp(sky, 0.3 + haze);
  const tree = new THREE.Color(region === 'deccan' ? '#3a4028' : '#22382a').lerp(sky, 0.3 + haze);
  const fronds = GeoBuilder.leafFine ? 9 : 5;
  const n = 17;
  for (let at = 0; at < n; at++) {
    const i = at + seed;
    const [x, z] = spot(at, n, r + ((i * 7) % 5) * 1.6);
    const w = 3 + (i % 3) * 1.1;
    const h = 2.2 + (i % 4 === 1 ? 2.4 : 0);
    if (i % 5 !== 2) {
      b.box(w, h, 2.6, x, h / 2, z, wall);
      // Tiled roofs by the sea and in the hills, flat ones with a parapet on the plateau.
      if (region === 'deccan') b.box(w + 0.2, 0.25, 2.8, x, h + 0.1, z, roof);
      else for (const s of [-1, 1]) b.box(w + 0.6, 0.12, 1.75, x, h + 0.42, z + s * 0.76, roof, s * 0.5);
      if (dark && i % 5 === 1) glow.box(0.34, 0.4, 0.06, x - w * 0.2, 1.3, z + 1.34, '#8f6f3e');
    }
    // Trees between the houses.
    for (let k = 0; k < 2; k++) {
      const tx = x + w * 0.8 + k * 1.7;
      const tz = z + (k ? 1.2 : -0.8);
      const s = 1 + ((i * 3 + k) % 4) * 0.22;
      if (region === 'coast') {
        b.box(0.14, 5.2 * s, 0.14, tx, 2.6 * s, tz, tree, 0, 0, (k - 0.5) * 0.12);
        // Fronds: up and out, then hanging.
        const [cx, cy] = [tx - (k - 0.5) * 0.6 * s, 5.15 * s];
        for (let f = 0; f < fronds; f++) {
          const a = f * (6.3 / fronds) + i;
          const lift = 0.28 + (f % 3) * 0.22;
          const e = 1.15 * s;
          b.tube([[cx, cy, tz], [cx + Math.cos(a) * e * 0.55, cy + lift, tz + Math.sin(a) * e * 0.55], [cx + Math.cos(a) * e * 1.15, cy + lift * 0.4, tz + Math.sin(a) * e * 1.15], [cx + Math.cos(a) * e * 1.5, cy - 0.7 + lift * 0.4, tz + Math.sin(a) * e * 1.5]], 0.075, tree, 0, 3);
        }
      } else {
        b.box(0.18, 1.6 * s, 0.18, tx, 0.8 * s, tz, tree);
        b.puff(1.25 * s, tx, 2.3 * s, tz, tree, 0.8, i * 3 + k);
        b.puff(0.8 * s, tx + 0.8 * s, 1.9 * s, tz + 0.2, tree, 0.8, i * 3 + k + 50);
      }
    }
  }
  // The water tower over the roofs, and a phone mast with nobody on the line.
  const [wx, wz] = spot(5, n, r + 5);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.22, 7, 0.22, wx + sx * 1.1, 3.5, wz + sz * 1.1, wall);
  b.cylinder(1.9, 2, wx, 8, wz, wall, 14);
  b.cylinder(1.9, 0.6, wx, 9.3, wz, roof, 14, 0.2);
  const [mx, mz] = spot(12, n, r + 8);
  for (const s of [-1, 1]) b.box(0.1, 13, 0.1, mx + s * 0.35, 6.5, mz, wall, 0, 0, s * 0.024);
  for (let k = 0; k < 8; k++) b.box(0.9 - k * 0.06, 0.07, 0.07, mx, 1.2 + k * 1.5, mz, wall, 0, 0, k % 2 ? 0.5 : -0.5);
  for (const [dx, dy] of [[-0.4, 11.4], [0.4, 11.8], [0, 12.6]] as const) b.box(0.28, 1.1, 0.16, mx + dx, dy, mz + 0.1, wall);
}
