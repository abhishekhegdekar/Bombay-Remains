import * as THREE from 'three';
import type { Rng } from '../core/rng';
import { tone } from './fronts';
import { GeoBuilder } from './geo';
import { Surf } from './surfaces';
import type { BoardFn } from './village';
import type { CliffFace } from './terrain';
import { waterFall } from './water';

/**
 * What stands and lies beside the open road: ploughed plots behind their banks, the dhaba, water
 * coming down a cutting, a shrine, langurs on the crash barrier. All of it merges into the block.
 *
 * `side` is which side of the road, `edge` where the shoulder ends; `out` is metres beyond that.
 */

const pick = <T>(rng: Rng, a: readonly T[]): T => a[rng.int(0, a.length)]!;

/** The fields past the verge, in plots with raised banks between: crops in rows, young rice standing in water, stubble, earth. */
export function plots(b: GeoBuilder, rng: Rng, side: number, edge: number, len: number, dry: boolean): void {
  const was = b.surface;
  const cut = rng.range(0.3, 0.7) * len;
  for (const [from, to] of [[9, 16], [16.5, 25]] as const) for (const [z0, z1] of [[0, cut - 0.25], [cut + 0.25, len]] as const) {
    const [w, l, x, z] = [to - from, z1 - z0, side * (edge + (from + to) / 2), -(z0 + z1) / 2];
    const kind = rng.next();
    const lie = (colour: string, y: number): void => b.add(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), colour, x, y, z);
    if (!dry && kind < 0.35) {
      // Rice, just planted out: the sky lies in the water between the rows.
      b.surface = Surf.None;
      lie('#6f8f94', 0.035);
      b.surface = Surf.Leaf;
      for (let o = from + 0.5; o < to; o += 0.75) b.box(0.16, 0.2, l - 0.3, side * (edge + o), 0.1, z, '#8fbf4e');
    } else if (kind < (dry ? 0.45 : 0.75)) {
      b.surface = Surf.Sand;
      lie(dry ? '#8a6a48' : '#6b5438', 0.03);
      b.surface = Surf.Leaf;
      const crop = pick(rng, dry ? ['#a8963e', '#8f9440'] : ['#5f9a3c', '#74a842', '#4f8a3e']);
      for (let o = from + 0.6; o < to; o += 1.05) b.box(0.42, rng.range(0.32, 0.5), l - 0.4, side * (edge + o), 0.16, z, crop, 0, 0, rng.range(-0.08, 0.08));
    } else {
      b.surface = kind > 0.9 ? Surf.Sand : Surf.Grass;
      lie(kind > 0.9 ? '#7a5a3e' : dry ? '#c2a45e' : '#8fa84e', 0.03);
    }
  }
  // The banks people walk on.
  b.surface = Surf.Grass;
  const bank = dry ? '#8f8248' : '#5f7a3a';
  for (const out of [8.75, 16.25, 25.3]) b.box(0.5, 0.26, len, side * (edge + out), 0.06, -len / 2, bank);
  b.box(16.4, 0.24, 0.5, side * (edge + 17), 0.06, -cut, bank);
  b.surface = was;
}

/**
 * A dhaba: an open kitchen under tin with its fires and pots along the counter, tables and rope cots
 * under a lower roof on poles, and its board to the road. Faces the road; its middle is `z`.
 */
export function dhaba(b: GeoBuilder, glow: GeoBuilder, rng: Rng, side: number, edge: number, z: number, night: boolean, board?: BoardFn): void {
  const was = b.surface;
  const X = (out: number): number => side * (edge + out);
  const wall = pick(rng, ['#d9c08a', '#c98f7a', '#8fbfb4', '#c9b8d0']);
  b.surface = Surf.Concrete;
  b.box(6.4, 0.18, 8, X(4.4), 0.07, z, '#8f887a');
  b.surface = Surf.Plaster;
  b.box(0.15, 2.8, 7.2, X(7.5), 1.5, z, wall);
  b.box(0.05, 0.9, 7.1, X(7.4), 0.6, z, tone(wall, 0.62));
  for (const s of [-1, 1]) b.box(2.3, 2.8, 0.15, X(6.35), 1.5, z + s * 3.55, wall);
  // Shelves and a price list on the back wall, and the kitchen's one tube.
  const face = X(7.42);
  b.surface = Surf.Wood;
  for (const y of [1.55, 2.05]) b.box(0.26, 0.04, 4.2, X(7.3), y, z - 0.9, '#5a4028');
  b.surface = Surf.None;
  for (let i = 0; i < 16; i++) b.cylinder(0.07, 0.2 + (i % 3) * 0.05, X(7.3), (i % 2 ? 1.57 : 2.07) + 0.12, z - 2.8 + i * 0.25, pick(rng, ['#b9bcc0', '#a8452e', '#c79a3a', '#5a7a4a', '#d8d0bc']), 7);
  b.box(0.04, 0.9, 1.3, face - side * 0.03, 1.8, z + 2.3, '#20302a');
  for (let i = 0; i < 5; i++) b.box(0.01, 0.045, 0.6 + (i % 3) * 0.14, face - side * 0.055, 2.12 - i * 0.15, z + 2.35, '#d8d4c0');
  glow.box(0.05, 0.05, 1.2, X(7.2), 2.6, z, night ? '#f0ead0' : '#b8b8ac');
  // The counter in tiles, and what is on the boil.
  b.surface = Surf.Tile;
  b.box(0.7, 0.9, 5.2, X(5.35), 0.6, z - 0.6, '#c9c4b4');
  b.surface = Surf.None;
  b.box(0.84, 0.06, 5.3, X(5.35), 1.08, z - 0.6, '#5f6468');
  for (const [i, dz] of [-2.6, -1.7, -0.8, 0.2].entries()) {
    const r = 0.22 + (i % 2) * 0.08;
    b.cylinder(r, 0.26, X(5.35), 1.27, z + dz, i % 2 ? '#8f949a' : '#a8825a', 14, r * 1.12);
    b.cylinder(r * 1.02, 0.03, X(5.35), 1.41, z + dz, i % 2 ? '#a4502a' : '#c78f3a', 14);
    b.box(0.03, 0.03, 0.4, X(5.35) + 0.08, 1.5, z + dz + 0.12, '#b9bcc0', 0.6);
  }
  for (let i = 0; i < 6; i++) b.cylinder(0.13, 0.02, X(5.35), 1.12 + i * 0.024, z + 1.2, '#c9ccd0', 12);
  // The clay oven, its coals alight.
  b.surface = Surf.Plaster;
  b.cylinder(0.55, 1, X(5.2), 0.66, z + 2.7, '#8a5a40', 14, 0.42);
  b.cylinder(0.3, 0.02, X(5.2), 1.17, z + 2.7, '#1d1512', 12);
  glow.add(new THREE.CircleGeometry(0.22, 12).rotateX(-Math.PI / 2), '#c4531c', X(5.2), 1.185, z + 2.7);
  // Tin over the kitchen, and lower over the guests.
  b.surface = Surf.Metal;
  b.box(3.4, 0.06, 8.3, X(6.1), 3.12, z, '#8f989e', 0, 0, side * 0.12);
  b.box(3.4, 0.06, 8.1, X(3.1), 2.66, z, pick(rng, ['#7f8a90', '#8a5a48', '#5f7f8c']), 0, 0, side * 0.1);
  b.surface = Surf.Wood;
  for (const s of [-1, 0, 1]) b.cylinder(0.06, 2.4, X(1.65), 1.3, z + s * 3.7, '#6a5038', 7);
  b.box(0.1, 0.1, 8, X(1.65), 2.44, z, '#5a4430');
  // Two tables with benches, two rope cots.
  for (const s of [-1, 1]) {
    const tz = z + s * 1.15;
    b.box(0.8, 0.05, 1.5, X(3.6), 0.86, tz, '#7a5a3c');
    for (const o of [3.35, 3.85]) b.box(0.05, 0.68, 1.1, X(o), 0.5, tz, '#5a4028');
    for (const o of [2.95, 4.25]) {
      b.box(0.28, 0.05, 1.5, X(o), 0.58, tz, '#8a6844');
      for (const e of [-0.6, 0.6]) b.box(0.22, 0.42, 0.05, X(o), 0.35, tz + e, '#5a4028');
    }
    b.surface = Surf.None;
    for (const k of [-0.35, 0.3]) b.cylinder(0.035, 0.11, X(3.6 + k * 0.4), 0.94, tz + k, '#c9b8a0', 8);
    cot(b, X(2.4), z + s * 3.05, pick(rng, ['#b8532f', '#3f6f9a', '#8a8a4a']));
    b.surface = Surf.Wood;
  }
  // Water pots on a stand, crates of empty bottles.
  b.surface = Surf.None;
  for (const s of [0, 1]) b.ellipsoid(0.22, 0.24, 0.22, X(6.4) - side * s * 0.5, 0.42, z + 4.05, '#a5583a', 12);
  for (let i = 0; i < 3; i++) b.box(0.42, 0.26, 0.32, X(6.2), 0.14 + i * 0.27, z - 4.05, i % 2 ? '#b8322a' : '#c9962a');
  // The board along the eaves, small lamps strung under it.
  b.box(0.08, 1.02, 4.7, X(1.5), 3.1, z, '#3a2c22');
  if (board) board(4.5, 0.92, X(1.44), 3.1, z, side);
  else b.box(0.02, 0.9, 4.5, X(1.45), 3.1, z, '#b8432f');
  if (night) for (let i = 0; i < 14; i++) glow.ellipsoid(0.045, 0.06, 0.045, X(1.5), 2.4 - Math.sin(((i % 7) / 6) * Math.PI) * 0.16, z - 3.7 + i * 0.57, pick(rng, ['#d8604a', '#5aa8c8', '#d8b04a', '#6ab878']), 6);
  b.surface = was;
}

/** A charpai: turned legs, a frame, and rope woven across it; a blanket folded at the head. */
function cot(b: GeoBuilder, x: number, z: number, blanket: string): void {
  b.surface = Surf.Wood;
  for (const a of [-0.45, 0.45]) {
    b.box(0.06, 0.06, 1.05, x + a, 0.56, z, '#7a5638');
    for (const c of [-0.5, 0.5]) b.cylinder(0.045, 0.52, x + a, 0.42, z + c, '#6a4a30', 7, 0.035);
  }
  for (const c of [-0.5, 0.5]) b.box(0.92, 0.06, 0.06, x, 0.56, z + c, '#7a5638');
  b.surface = Surf.Fabric;
  b.box(0.86, 0.025, 0.98, x, 0.565, z, '#c9b080');
  b.rbox(0.7, 0.12, 0.26, x, 0.64, z - 0.32, blanket, 0.04);
  b.surface = Surf.None;
}

/** Monsoon water down one stretch of cliff: over each lip, onto the ledge below, wider every time, and off under the road. Gives back the moving water. */
export function waterfall(b: GeoBuilder, rng: Rng, side: number, edge: number, face: CliffFace, shoulder: number): THREE.BufferGeometry {
  const was = b.surface;
  const rows: Array<[THREE.Vector3, THREE.Vector3]> = [];
  let w = Math.min(face.w * 0.45, 1.1);
  const row = (x: number, y: number): void => {
    rows.push([new THREE.Vector3(side * x, y, face.z - w / 2), new THREE.Vector3(side * x, y, face.z + w / 2)]);
  };
  for (let i = face.tiers.length - 1; i >= 0; i--) {
    const [x, top] = face.tiers[i]!;
    const foot = i ? face.tiers[i - 1]![1] + 0.16 : 0.1;
    // Over the moss of the ledge, off its lip in a curve, down past the rock.
    row(x + 0.35, top + 0.16);
    row(x - 0.3, top + 0.15);
    row(x - 0.46, top - 0.5);
    w = Math.min(face.w * 0.9, w * 1.25);
    row(x - 0.5, foot);
  }
  const x = face.tiers[0]![0] - 0.5;
  // A pool among stones, and the drain across the shoulder.
  b.surface = Surf.None;
  b.add(new THREE.CircleGeometry(1.1, 16).rotateX(-Math.PI / 2).scale(0.75, 1, 1.4), '#8fa6ae', side * (x - 0.2), 0.085, face.z);
  b.box(shoulder - 0.6, 0.012, 0.5, side * (edge - shoulder / 2 - 0.3), 0.068, face.z, '#566f78');
  b.surface = Surf.Rock;
  for (let i = 0; i < 8; i++) b.blob(rng.range(0.14, 0.34), side * (x - rng.range(0.1, 0.9)), 0.08, face.z + (i % 2 ? 1 : -1) * rng.range(1.1, 1.8), pick(rng, ['#5f5a52', '#726a60', '#4f4b46']), 0.7);
  b.surface = was;
  return waterFall(rows);
}

/** A small shrine by the road: a whitewashed cell with a curved spire, a flag, a lamp and marigolds. */
export function shrine(b: GeoBuilder, glow: GeoBuilder, side: number, x: number, z: number): void {
  const was = b.surface;
  b.surface = Surf.Plaster;
  b.box(1.15, 0.22, 1.15, x, 0.16, z, '#a89c88');
  b.box(0.12, 0.9, 0.86, x + side * 0.37, 0.7, z, '#d8ccb4');
  for (const s of [-1, 1]) b.box(0.86, 0.9, 0.12, x, 0.7, z + s * 0.37, '#d8ccb4');
  b.box(1, 0.1, 1, x, 1.2, z, '#c4622c');
  const curve = [[0.42, 0], [0.4, 0.22], [0.32, 0.5], [0.19, 0.78], [0.08, 0.94], [0.001, 0.98]].map(([r, y]) => new THREE.Vector2(r, y));
  b.add(new THREE.LatheGeometry(curve, 12), '#d8ccb4', x, 1.25, z);
  b.surface = Surf.None;
  b.ellipsoid(0.07, 0.1, 0.07, x, 2.28, z, '#c79a3a', 8);
  // The stone inside, painted sindoor orange; a lamp and flowers before it.
  b.ellipsoid(0.17, 0.27, 0.19, x + side * 0.12, 0.5, z, '#c4521e', 12);
  for (let i = 0; i < 9; i++) b.ellipsoid(0.035, 0.03, 0.035, x - side * 0.05, 0.62 - Math.sin((i / 8) * Math.PI) * 0.2, z + (i - 4) * 0.055, i % 2 ? '#d88a1e' : '#c9a42a', 6);
  b.cylinder(0.05, 0.03, x - side * 0.3, 0.29, z + 0.14, '#8a4a30', 8);
  glow.ellipsoid(0.02, 0.045, 0.02, x - side * 0.3, 0.34, z + 0.14, '#ffbe66', 6);
  b.cylinder(0.018, 1.5, x + side * 0.42, 2, z + 0.4, '#6a5038', 6);
  b.surface = Surf.Fabric;
  b.sway = 1;
  const flag = new THREE.BufferGeometry();
  flag.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0.34, 0, 0, 0.12, 0.62, 0, 0, 0, 0, 0.12, 0.62, 0, 0.34, 0], 3));
  flag.computeVertexNormals();
  b.add(flag, '#d8641e', x + side * 0.42, 2.38, z + 0.42);
  b.sway = 0;
  b.surface = was;
}

/** A langur sitting on the crash barrier at `y`, looking down the road: long tail hanging, black face in a pale ruff. */
export function langur(b: GeoBuilder, rng: Rng, side: number, x: number, y: number, z: number): void {
  const was = b.surface;
  b.surface = Surf.None;
  const s = rng.range(0.85, 1.1);
  const [fur, pale, black] = ['#a89c88', '#d0c6b2', '#26221f'];
  const at = (dx: number, dy: number, dz: number): [number, number, number] => [x - side * dx * s, y + dy * s, z + dz * s];
  b.ellipsoid(0.13 * s, 0.21 * s, 0.13 * s, ...at(-0.02, 0.2, 0), fur, 12, side * 0.16);
  b.ellipsoid(0.1 * s, 0.1 * s, 0.1 * s, ...at(0.05, 0.47, 0), pale, 12);
  b.ellipsoid(0.045 * s, 0.06 * s, 0.06 * s, ...at(0.13, 0.46, 0), black, 10);
  for (const k of [-1, 1]) {
    b.ellipsoid(0.02 * s, 0.03 * s, 0.03 * s, ...at(0.05, 0.5, k * 0.1), black, 6);
    // Knees up, hands on them, feet over the rail.
    b.tube([at(0, 0.08, k * 0.09), at(0.2, 0.22, k * 0.13), at(0.2, -0.04, k * 0.11)], 0.035 * s, fur, 0.3, 6);
    b.tube([at(0.03, 0.33, k * 0.11), at(0.14, 0.26, k * 0.16), at(0.2, 0.22, k * 0.12)], 0.027 * s, fur, 0.3, 6);
    b.ellipsoid(0.05 * s, 0.02 * s, 0.028 * s, ...at(0.22, -0.05, k * 0.11), black, 6);
  }
  b.tube([at(-0.1, 0.04, 0), at(-0.24, -0.1, 0.03), at(-0.22, -0.42, 0.05), at(-0.12, -0.6, 0.04)], 0.018 * s, fur, 0.3, 6);
  b.surface = was;
}

