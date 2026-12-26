import * as THREE from 'three';
import type { Rng } from '../core/rng';
import { signMesh, type SignReq } from './checkpoints';
import { GeoBuilder } from './geo';
import { coach, COACH, passengers } from './localTrain';
import { farBlock } from './masonry';
import { drawOut } from './profile';
import { Surf } from './surfaces';

/**
 * Sion station in the evening rush: an island platform under a long steel canopy, a local standing at
 * it on the right, the other line and its platform on the left, the city behind.
 *
 * Across the platform everything keeps to its own strip, so that people can run: what stands (columns,
 * benches, the tea stall) within MIDDLE of the centre line, what was dropped in DROPPED, and the
 * running lanes (RUN_LANES) clear of both.
 */
export const PLATFORM = { half: 5, top: 1, from: 40, to: -150 } as const;
/** Half the width of the strip down the middle where things stand. */
export const MIDDLE = 0.98;
/** Where somebody may run, from the centre line: a shoulder's width clear of whatever stands. */
export const RUN_LANES = { people: [-2.6, 1.42, -1.75, 2.85, 2.15], dead: [1.65, -2.35, -1.5, 3.0, -3.1] } as const;
const DROPPED = [-4.2, -0.4, 3.9, -4.15, 0.4] as const;

const BAY = 8;
/** Green iron and cream paint, as the old Bombay stations have them. */
const [IRON, CREAM, RUST] = ['#3c6656', '#d9cfb4', '#7d5a44'];
const YELLOW = '#e8b321';

/** Rails, sleepers and ballast of one line, its middle at `x`. */
function track(b: GeoBuilder, x: number, z0: number, z1: number, sleepers: boolean): void {
  const [len, mid] = [z0 - z1, (z0 + z1) / 2];
  b.surface = Surf.Rock;
  drawOut(b, [[x - 2.1, -0.02], [x - 1.5, 0.13], [x + 1.5, 0.13], [x + 2.1, -0.02]], z1, z0, '#6b6058');
  b.surface = Surf.Concrete;
  if (sleepers) for (let z = z0; z > z1; z -= 0.68) b.box(2.5, 0.1, 0.24, x, 0.135, z, '#8f8a82');
  b.surface = Surf.None;
  for (const e of [-0.84, 0.84]) {
    b.box(0.13, 0.03, len, x + e, 0.2, mid, RUST);
    b.box(0.03, 0.1, len, x + e, 0.26, mid, RUST);
    b.box(0.07, 0.035, len, x + e, 0.325, mid, '#b9bcc0');
  }
}

/** The floor people walk on: paving, the worn way along it, the studded yellow strip and the white edge. */
function paving(b: GeoBuilder, x: number, half: number, edges: readonly (1 | -1)[]): void {
  const { from, to, top } = PLATFORM;
  const [len, mid] = [from - to, (from + to) / 2];
  b.surface = Surf.Concrete;
  b.box(half * 2 - 0.2, top - 0.1, len, x, (top - 0.1) / 2, mid, '#6e675c');
  b.surface = Surf.Tile;
  b.box(half * 2 - 1, 0.1, len, x, top - 0.05, mid, '#9d968a');
  // The joints of the slabs, wider apart where nobody can tell, and slabs that were relaid at another time.
  b.surface = Surf.None;
  const w = half * 2 - 1.24;
  for (let z = 14; z > -64; z -= z > -22 ? 0.9 : 1.8) b.box(w, 0.004, 0.016, x, top + 0.001, z, '#7f786c');
  for (let k = -Math.floor(w / 1.8); k <= w / 1.8; k++) b.box(0.016, 0.004, 78, x + k * 0.9, top + 0.0012, -25, '#7f786c');
  for (let k = 0; k < 46; k++) {
    const [i, j] = [(k * 7) % Math.floor(w / 0.9), (k * 13) % 40];
    b.box(0.88, 0.003, 0.88, x + (i - Math.floor(w / 1.8) + 0.5) * 0.9, top + 0.0004, 14 - (j + 0.5) * 0.9, ['#8f877a', '#a8a195', '#96897a'][k % 3]!);
  }
  for (const e of edges) {
    b.surface = Surf.Concrete;
    b.box(0.62, 0.12, len, x + e * (half - 0.25), top - 0.055, mid, '#b5aea0');
    b.surface = Surf.None;
    b.box(0.1, 0.006, len, x + e * (half - 0.06), top + 0.007, mid, '#e6e2d6');
    b.box(0.4, 0.012, len, x + e * (half - 0.8), top + 0.004, mid, YELLOW);
    // Its studs run together into bars from any distance.
    for (const o of [-0.14, -0.05, 0.05, 0.14]) b.box(0.035, 0.01, len, x + e * (half - 0.8) + o, top + 0.014, mid, '#c8951a');
  }
}

/** One column of the canopy with its arms, and the frame across. */
function column(b: GeoBuilder, x: number, z: number, wide: number, fine: boolean): void {
  const y = PLATFORM.top;
  b.surface = Surf.Concrete;
  b.rbox(0.5, 0.34, 0.5, x, y + 0.17, z, '#a89f90', 0.04, 1);
  b.surface = Surf.None;
  // An H of rolled steel, cream to the height of a hand with a red line over it, green above.
  for (const [y0, y1, c] of [[0.34, 1.5, CREAM], [1.5, 1.58, '#a8342a'], [1.58, 3.75, IRON]] as const) {
    for (const e of [-1, 1]) b.box(0.035, y1 - y0, 0.24, x + e * 0.12, y + (y0 + y1) / 2, z, c);
    b.box(0.22, y1 - y0, 0.03, x, y + (y0 + y1) / 2, z, c);
  }
  for (const s of [-1, 1]) {
    const tip = s * wide;
    // The rafter, rising to the edge of the roof, and the curved arm under it.
    b.tube([[x, y + 3.72, z], [x + tip, y + 4.48, z]], 0.07, IRON, 0, 4);
    b.tube([[x + s * 0.12, y + 2.75, z], [x + s * 0.4, y + 3.3, z], [x + s * 1.1, y + 3.72, z], [x + s * 2.3, y + 3.98, z]], 0.045, IRON, 0.3, 6);
    if (!fine) continue;
    b.tube([[x + s * 0.62, y + 3.5, z], [x + s * 0.62, y + 3.84, z]], 0.022, IRON, 0, 6);
    b.tube([[x + s * 1.35, y + 3.79, z], [x + s * 1.35, y + 3.98, z]], 0.022, IRON, 0, 6);
    // The ring in the corner that every one of these brackets has.
    b.add(new THREE.TorusGeometry(0.13, 0.018, 6, 16), IRON, x + s * 0.34, y + 3.52, z);
  }
}

/** A butterfly roof over a platform: sheets on purlins, a gutter down the middle, a fringe of boards along its edges. */
function canopy(b: GeoBuilder, glow: GeoBuilder, x: number, wide: number, z0: number, z1: number, fine: boolean): void {
  const y = PLATFORM.top;
  const [len, mid] = [z0 - z1, (z0 + z1) / 2];
  b.surface = Surf.Metal;
  // Seen from below and from above.
  drawOut(b, [[x - wide, y + 4.62], [x, y + 3.86], [x + wide, y + 4.62]], z1, z0, '#8b948e');
  drawOut(b, [[x + wide, y + 4.59], [x, y + 3.83], [x - wide, y + 4.59]], z1, z0, '#a7ada2');
  b.surface = Surf.None;
  const slope = 0.76 / wide;
  for (const s of [-1, 1]) for (const d of [0.9, 2.2, 3.5, 4.8]) if (d < wide) b.box(0.07, 0.09, len, x + s * d, y + 3.8 + slope * d - 0.03, mid, IRON);
  b.box(0.26, 0.12, len, x, y + 3.8, mid, '#5d665f');
  // Rust and laps where one sheet lies over the next.
  if (fine) for (let z = z0; z > z1; z -= 2) for (const s of [-1, 1]) b.box(wide, 0.012, 0.05, x + (s * wide) / 2, y + 4.2, z, '#8a7f70', 0, 0, s * Math.atan(slope));
  for (const s of [-1, 1]) {
    b.box(0.05, 0.1, len, x + s * wide, y + 4.6, mid, IRON);
    const teeth: number[] = [];
    const step = 0.2;
    for (let z = Math.min(z0, 30); z > Math.max(z1, fine ? -90 : -40); z -= step) teeth.push(x + s * wide, y + 4.56, z, x + s * wide, y + 4.56, z - step + 0.02, x + s * wide, y + 4.2, z - 0.01, x + s * wide, y + 4.2, z - 0.01, x + s * wide, y + 4.56, z - step + 0.02, x + s * wide, y + 4.2, z - step + 0.03, x + s * wide, y + 4.2, z - 0.01, x + s * wide, y + 4.2, z - step + 0.03, x + s * wide, y + 4.12, z - step / 2);
    const both = [...teeth];
    for (let i = 0; i < teeth.length; i += 9) both.push(...teeth.slice(i, i + 3), ...teeth.slice(i + 6, i + 9), ...teeth.slice(i + 3, i + 6));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(both, 3));
    g.computeVertexNormals();
    b.add(g, CREAM, 0, 0, 0);
  }
  // Tube lights in pairs, each on its own batten, one in eight dead.
  let n = 0;
  for (let z = z0 - 2; z > z1; z -= BAY / 2) for (const s of [-1, 1]) {
    const [lx, ly] = [x + s * 2.5, y + 3.66 + slope * 2.5];
    b.box(0.1, 0.05, 1.3, lx, ly, z, '#cfcfc6');
    b.box(0.012, 0.2, 0.012, lx, ly + 0.1, z, '#50554f');
    if (n++ % 8 === 5) b.box(0.035, 0.035, 1.18, lx, ly - 0.045, z, '#8f938c');
    else glow.box(0.035, 0.035, 1.18, lx, ly - 0.045, z, '#fff6e2');
  }
}

/** A ceiling fan on its rod. */
function fan(b: GeoBuilder, x: number, z: number, a: number): void {
  const y = PLATFORM.top + 3.05;
  b.cylinder(0.015, 0.9, x, y + 0.5, z, '#d6d2c6', 6);
  b.cylinder(0.11, 0.12, x, y, z, '#d6d2c6', 14, 0.09);
  for (let k = 0; k < 3; k++) {
    const t = a + (k * Math.PI * 2) / 3;
    b.box(0.62, 0.012, 0.13, x + Math.cos(t) * 0.42, y - 0.01, z - Math.sin(t) * 0.42, '#c9c5b8', 0.12, t, 0);
  }
}

/** Steel seats back to back down the middle, perforated, on a common beam. */
function bench(b: GeoBuilder, x: number, z: number): void {
  const y = PLATFORM.top;
  for (const s of [-1, 1]) {
    for (let k = -1; k <= 1; k++) {
      const at = z + k * 0.62;
      drawOut(b, s > 0
        ? [[x + 0.08, y + 0.93], [x + 0.14, y + 0.5], [x + 0.2, y + 0.45], [x + 0.55, y + 0.47], [x + 0.6, y + 0.43]]
        : [[x - 0.6, y + 0.43], [x - 0.55, y + 0.47], [x - 0.2, y + 0.45], [x - 0.14, y + 0.5], [x - 0.08, y + 0.93]], at - 0.28, at + 0.28, '#aab0b4');
      b.box(0.4, 0.02, 0.54, x + s * 0.38, y + 0.425, at, '#7d8387');
      for (const e of [-0.29, 0.29]) b.tube([[x + s * 0.16, y + 0.62, at + e], [x + s * 0.5, y + 0.66, at + e], [x + s * 0.56, y + 0.5, at + e]], 0.014, '#8d9397', 0.3, 5);
    }
  }
  b.box(0.12, 0.06, 1.9, x, y + 0.4, z, '#5f6468');
  for (const e of [-0.7, 0.7]) {
    b.box(0.07, 0.38, 0.07, x, y + 0.19, z + e, '#5f6468');
    b.box(0.8, 0.035, 0.07, x, y + 0.02, z + e, '#5f6468');
  }
}

/** The tea stall between two columns: a counter all round, jars, a kettle, magazines, its shutter up. */
function stall(b: GeoBuilder, glow: GeoBuilder, signs: SignReq[], rng: Rng, z: number): void {
  const y = PLATFORM.top;
  const [hw, hl] = [0.86, 1.9];
  b.surface = Surf.Metal;
  b.box(hw * 2, 0.95, hl * 2, 0, y + 0.475, z, '#a03a2c');
  b.surface = Surf.None;
  for (const h of [0.12, 0.9]) b.box(hw * 2 + 0.02, 0.05, hl * 2 + 0.02, 0, y + h, z, YELLOW);
  b.box(hw * 2 + 0.16, 0.05, hl * 2 + 0.16, 0, y + 0.98, z, '#b8bcbe');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.07, 1.35, 0.07, sx * (hw - 0.05), y + 1.65, z + sz * (hl - 0.05), '#8d3226');
  b.box(hw * 2 + 0.12, 0.42, hl * 2 + 0.12, 0, y + 2.42, z, '#a03a2c');
  b.box(hw * 2 + 0.2, 0.05, hl * 2 + 0.2, 0, y + 2.65, z, '#7c2c22');
  // The rolled shutter under the sign, and the lit shelves behind the counter.
  for (const sx of [-1, 1]) b.add(new THREE.CylinderGeometry(0.07, 0.07, hl * 2 - 0.2, 10).rotateX(Math.PI / 2), '#9a9d9e', sx * (hw - 0.06), y + 2.16, z);
  b.box(0.05, 1.1, hl * 2 - 0.3, 0, y + 1.6, z, '#e6d8b4');
  glow.box(0.1, 0.03, hl * 2 - 0.6, 0, y + 2.18, z, '#fff0cc');
  const colours = ['#c8402c', '#e0a92c', '#3f7a4a', '#2f6a9a', '#d8d2c0', '#8a4a7a'];
  for (const sx of [-1, 1]) for (const h of [1.28, 1.62]) {
    b.box(0.2, 0.02, hl * 2 - 0.4, sx * 0.13, y + h, z, '#8a6a44');
    for (let k = -1.6; k < 1.6; k += 0.13) b.box(0.1, rng.range(0.12, 0.24), 0.1, sx * 0.15, y + h + 0.1, z + k, colours[rng.int(0, colours.length)]!);
  }
  // Glass jars of biscuits, the kettle on its stove, glasses, a stack of papers.
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) {
    const at = z - 1.4 + k * 0.36;
    b.cylinder(0.075, 0.2, s * 0.62, y + 1.11, at, ['#c99a5a', '#b8763a', '#e0c890'][k % 3]!, 12);
    b.cylinder(0.055, 0.04, s * 0.62, y + 1.23, at, '#b43a2e', 12);
  }
  b.lathe([[0.001, 0.3], [0.05, 0.3], [0.1, 0.24], [0.16, 0.12], [0.15, 0]], 0.55, y + 1.08, z + 1.1, '#b9bdc0', 1, 16);
  b.tube([[0.68, y + 1.14, z + 1.1], [0.78, y + 1.2, z + 1.1], [0.82, y + 1.32, z + 1.1]], 0.02, '#b9bdc0', 0.3, 6);
  b.box(0.3, 0.06, 0.3, 0.55, y + 1.04, z + 1.1, '#3a3a3c');
  for (let k = 0; k < 6; k++) b.cylinder(0.03, 0.08, 0.5 + (k % 3) * 0.08, y + 1.05, z + 0.55 + Math.floor(k / 3) * 0.09, '#d8b48a', 8);
  b.box(0.3, 0.16, 0.4, -0.55, y + 1.09, z + 1.2, '#d8d4c8');
  signs.push(
    { title: 'TEA · COFFEE · VADA PAV', bg: '#a03a2c', fg: '#ffe9b0', w: hl * 2, h: 0.36, x: hw + 0.075, y: y + 2.42, z, ry: Math.PI / 2 },
    { title: 'TEA STALL 4', sub: 'Vada pav 20 · Cutting 10', bg: '#a03a2c', fg: '#ffe9b0', w: 1.6, h: 0.36, x: 0, y: y + 2.42, z: z + hl + 0.075 },
  );
}

/** The things that stand down the middle between the benches: a bin, water, the machine that tells your weight and fortune. */
function weighing(b: GeoBuilder, glow: GeoBuilder, z: number): void {
  const y = PLATFORM.top;
  b.rbox(0.62, 0.16, 0.8, 0, y + 0.08, z + 0.1, '#3a3c40', 0.03, 1);
  b.rbox(0.5, 1.35, 0.34, 0, y + 0.8, z - 0.14, '#b43a2e', 0.05, 2);
  b.add(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 24).rotateX(Math.PI / 2), '#b43a2e', 0, y + 1.75, z - 0.14);
  b.add(new THREE.CylinderGeometry(0.29, 0.29, 0.02, 24).rotateX(Math.PI / 2), '#e8e2d0', 0, y + 1.75, z);
  b.add(new THREE.TorusGeometry(0.31, 0.02, 6, 24), '#d8c06a', 0, y + 1.75, z);
  for (let k = 0; k < 12; k++) {
    const a = (k * Math.PI) / 6;
    glow.box(0.03, 0.03, 0.02, Math.cos(a) * 0.335, y + 1.75 + Math.sin(a) * 0.335, z, ['#ffd060', '#ff7a5a', '#7ad0ff'][k % 3]!);
  }
  b.box(0.012, 0.22, 0.01, 0.04, y + 1.83, z + 0.015, '#26262a', 0, 0, -0.35);
  b.box(0.2, 0.06, 0.02, 0, y + 1.1, z + 0.035, '#26262a');
}

function bins(b: GeoBuilder, z: number): void {
  const y = PLATFORM.top;
  for (const [x, c] of [[-0.3, '#2f7a4a'], [0.3, '#2f5f9a']] as const) {
    b.lathe([[0.001, 0.02], [0.19, 0.02], [0.23, 0.68], [0.25, 0.7], [0.25, 0.74], [0.21, 0.74], [0.2, 0.6]], x, y + 0.08, z, c, 1, 14);
    b.box(0.03, 0.9, 0.03, x + 0.25, y + 0.45, z, '#7d8387');
  }
  b.box(1.1, 0.03, 0.03, 0, y + 0.9, z, '#7d8387');
}

/** What people let go of when they ran, within 0.55 of `x`. */
function dropped(b: GeoBuilder, rng: Rng, x: number, z: number, kind: number): void {
  const y = PLATFORM.top;
  const a = rng.range(0, 6);
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const at = (dx: number, dz: number): [number, number] => [x + dx * c + dz * s, z - dx * s + dz * c];
  if (kind === 0) {
    // A suitcase on its side: ribs, wheels, its handle still out.
    const col = ['#7a2f38', '#2f4a72', '#3f5a48'][rng.int(0, 3)]!;
    b.rbox(0.72, 0.26, 0.48, x, y + 0.14, z, col, 0.06, 3, 0, a);
    for (const d of [-0.14, 0, 0.14]) b.rbox(0.66, 0.274, 0.03, ...three(at(0, d), y + 0.14), '#1f2226', 0.012, 1, 0, a);
    for (const d of [-0.16, 0.16]) {
      b.tube([[at(0.34, d)[0], y + 0.2, at(0.34, d)[1]], [at(0.66, d)[0], y + 0.2, at(0.66, d)[1]]], 0.01, '#9a9da0', 0, 5);
      b.cylinder(0.035, 0.03, ...three(at(-0.37, d), y + 0.05), '#1a1a1c', 10);
    }
    b.tube([[at(0.66, -0.17)[0], y + 0.2, at(0.66, -0.17)[1]], [at(0.66, 0.17)[0], y + 0.2, at(0.66, 0.17)[1]]], 0.016, '#1a1a1c', 0, 6);
  } else if (kind === 1) {
    // A backpack, slumped.
    b.ellipsoid(0.21, 0.13, 0.27, x, y + 0.12, z, '#3b5270', 16, 0, a);
    b.ellipsoid(0.15, 0.08, 0.16, ...three(at(0.02, 0.06), y + 0.2), '#2c3f58', 12, 0, a);
    for (const d of [-0.09, 0.09]) b.tube([[at(d, -0.2)[0], y + 0.13, at(d, -0.2)[1]], [at(d * 1.6, -0.4)[0], y + 0.03, at(d * 1.6, -0.4)[1]], [at(d * 1.2, -0.2)[0], y + 0.02, at(d * 1.2, -0.2)[1]]], 0.014, '#22303f', 0.4, 6);
  } else if (kind === 2) {
    // A newspaper come apart.
    for (let k = 0; k < 4; k++) {
      const [px, pz] = at(rng.range(-0.4, 0.4), rng.range(-0.4, 0.4));
      const g = new THREE.PlaneGeometry(0.4, 0.55, 3, 3).rotateX(-Math.PI / 2);
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) p.setY(i, 0.012 + 0.04 * Math.abs(Math.sin(p.getX(i) * 7 + k) * Math.cos(p.getZ(i) * 6)));
      g.computeVertexNormals();
      b.add(g, k % 2 ? '#d2ccbc' : '#c4beb0', px, y + 0.004 * k, pz, 0, rng.range(0, 3));
    }
  } else if (kind === 3) {
    // A pair of slippers, one far from the other, and a steel tiffin on its side.
    for (const [dx, dz, t] of [[0, 0, 0.3], [0.5, 0.3, 1.6]] as const) {
      const [px, pz] = at(dx, dz);
      b.rbox(0.1, 0.025, 0.26, px, y + 0.015, pz, '#5a3a24', 0.012, 2, 0, a + t);
      b.add(new THREE.TorusGeometry(0.045, 0.008, 5, 10, Math.PI), '#2a2420', px, y + 0.028, pz, 0, a + t);
    }
    const [tx, tz] = at(-0.4, 0.2);
    for (const k of [0, 1, 2]) b.add(new THREE.CylinderGeometry(0.075, 0.075, 0.07, 16).rotateX(Math.PI / 2), '#b9bdc0', tx + Math.sin(a) * k * 0.078, y + 0.076, tz + Math.cos(a) * k * 0.078, 0, a);
  } else {
    // A cloth bundle and a water bottle.
    b.ellipsoid(0.24, 0.17, 0.22, x, y + 0.15, z, '#a8653a', 14, 0, a);
    b.ellipsoid(0.07, 0.07, 0.07, x, y + 0.33, z, '#a8653a', 8);
    const [px, pz] = at(0.45, 0.1);
    b.add(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 10).rotateZ(Math.PI / 2), '#8fb8cc', px, y + 0.036, pz, 0, a);
  }
}
const three = (p: readonly [number, number], y: number): [number, number, number] => [p[0], y, p[1]];

/** A station clock, the same on both sides, hanging from the frame. It is eighteen minutes to seven. */
function clock(b: GeoBuilder, glow: GeoBuilder, x: number, z: number): void {
  const y = PLATFORM.top + 2.75;
  b.box(0.03, 0.75, 0.03, x, y + 0.7, z, IRON);
  b.add(new THREE.CylinderGeometry(0.4, 0.4, 0.16, 32).rotateX(Math.PI / 2), '#2c3a34', x, y, z);
  for (const s of [-1, 1]) {
    glow.add(new THREE.CircleGeometry(0.355, 32), '#f2ead2', x, y, z + s * 0.083, 0, s > 0 ? 0 : Math.PI);
    for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI) / 6;
      b.box(k % 3 ? 0.012 : 0.022, 0.05, 0.006, x + Math.sin(a) * 0.31, y + Math.cos(a) * 0.31, z + s * 0.088, '#1c1c1e', 0, 0, -a);
    }
    for (const [turn, len, w] of [[(6 + 42 / 60) / 12, 0.19, 0.026], [42 / 60, 0.28, 0.018]] as const) {
      const a = turn * Math.PI * 2;
      b.box(w, len, 0.006, x + Math.sin(a) * s * len * 0.42, y + Math.cos(a) * len * 0.42, z + s * 0.092, '#1c1c1e', 0, 0, -a * s);
    }
  }
}

/** The steel bridge over all the lines, with its stairs down to the platform. */
function footbridge(b: GeoBuilder, z: number): void {
  const y = 6.9;
  b.surface = Surf.Metal;
  b.box(46, 0.25, 3.4, -4, y, z, '#6c6f6c');
  b.surface = Surf.None;
  for (const s of [-1, 1]) {
    b.box(46, 0.12, 0.1, -4, y + 1.35, z + s * 1.65, IRON);
    b.box(46, 0.5, 0.06, -4, y + 0.35, z + s * 1.65, '#8a9488');
    for (let x = -26; x < 19; x += 1.6) {
      b.box(0.06, 2.9, 0.06, x, y + 1.5, z + s * 1.65, IRON);
      if (s > 0) b.box(0.04, 1.75, 0.04, x + 0.8, y + 0.7, z + s * 1.68, IRON, 0, 0, 0.75);
    }
  }
  drawOut(b, [[-27, y + 2.9], [-27, y + 2.95]], z - 1.9, z + 1.9, IRON);
  b.box(46.6, 0.08, 4, -4, y + 2.98, z, '#7f8a84');
  for (const x of [-12, 0, 12]) for (const s of [-1, 1]) b.box(0.3, y, 0.3, x, y / 2, z + s * 1.4, '#5f6a66');
}

/** The other platform, seen across the line: its canopy, its wall of posters, the blocks behind. */
function across(b: GeoBuilder, glow: GeoBuilder, signs: SignReq[], fine: boolean): void {
  const x = -12.6;
  paving(b, x, 3.2, [1]);
  for (let z = 26; z > -110; z -= BAY) column(b, x, z, 2.9, false);
  canopy(b, glow, x, 3, 30, -114, false);
  b.surface = Surf.Plaster;
  b.box(0.3, 3.1, 180, x - 3.3, 2.1, -58, '#b7a98c');
  b.box(0.34, 0.9, 180, x - 3.28, 1.45, -58, '#8a4638');
  b.surface = Surf.None;
  const ads = [['MONSOON SALE', 'Dadar · Sion · Kurla', '#2f6a8a'], ['CUTTING CHAI', 'Since 1962', '#a8462c'], ['JUHU RADIO 98.3', 'Songs all night', '#5a3a78'], ['SAVE WATER', 'City of Mumbai', '#2f7a5a']] as const;
  if (fine) for (let i = 0; i < 9; i++) {
    const [title, sub, bg] = ads[i % ads.length]!;
    const z = 6 - i * 9.5;
    signs.push({ title, sub, bg, fg: '#f4ecd8', w: 3.4, h: 1.15, x: x - 3.12, y: 2.75, z, ry: Math.PI / 2 });
    b.box(0.05, 1.27, 3.52, x - 3.15, 2.75, z, '#4a4038');
  }
  for (let z = 2; z > -60; z -= 24) bench(b, x - 1.2, z - 4);
}

/** Masts and wires over both lines. */
function wires(b: GeoBuilder): void {
  for (let z = 22; z > -140; z -= 24) {
    for (const x of [-16.6, 10.6]) {
      for (const e of [-0.14, 0.14]) b.box(0.06, 8.4, 0.08, x + e, 4.2, z, '#6c7278');
      for (let y = 0.8; y < 8; y += 0.8) b.box(0.32, 0.03, 0.03, x, y, z, '#6c7278', 0, 0, y % 1.6 < 0.1 ? 0.8 : -0.8);
    }
    for (const y of [7.7, 8.2]) b.box(27.4, 0.07, 0.07, -3, y, z, '#6c7278');
    for (let x = -16; x < 10.4; x += 1) b.box(0.04, 0.68, 0.04, x, 7.95, z, '#6c7278', 0, 0, Math.round(x) % 2 ? 0.95 : -0.95);
    for (const x of [-7.1, 7.1]) {
      b.box(0.05, 0.9, 0.05, x, 7.25, z, '#50555a');
      b.lathe([[0.03, 0.3], [0.09, 0.26], [0.03, 0.22], [0.09, 0.16], [0.03, 0.12], [0.09, 0.06], [0.03, 0]], x, 6.6, z, '#7a4a3a', 1, 8);
    }
  }
  for (const x of [-7.1, 7.1]) {
    b.box(0.022, 0.022, 190, x, 5.75, -55, '#26282c');
    for (let z = 34; z > -134; z -= 4) {
      const u = (((22 - z) % 24) + 24) % 24 / 24;
      const w = (((22 - z + 4) % 24) + 24) % 24 / 24 || 1;
      const sag = (k: number): number => 6.6 - 1.7 * k * (1 - k);
      b.tube([[x, sag(u), z], [x, sag(w), z - 4]], 0.012, '#26282c', 0, 4);
      b.box(0.012, sag(u) - 5.75, 0.012, x, (sag(u) + 5.75) / 2, z, '#26282c');
    }
  }
}

export interface Station {
  solid: GeoBuilder;
  glow: GeoBuilder;
  signs: THREE.Mesh | null;
}

/** Everything of the station, in its own frame: the middle of the platform at x = 0, the train on the right. */
export function buildStation(rng: Rng): Station {
  const b = new GeoBuilder();
  const glow = new GeoBuilder();
  const signs: SignReq[] = [];
  const fine = GeoBuilder.facade;
  const y = PLATFORM.top;
  b.surface = Surf.Sand;
  b.box(90, 0.1, 230, 0, -0.08, -60, '#54493e');
  paving(b, 0, PLATFORM.half, [-1, 1]);
  track(b, -7.1, 40, -150, true);
  track(b, 7.1, 40, -150, false);
  canopy(b, glow, 0, 5.5, 38, -146, fine);
  for (let k = 0, z = 30; z > -146; z -= BAY, k++) {
    column(b, 0, z, 5.3, fine && z > -80);
    if (fine && z > -70) for (const s of [-1, 1]) fan(b, s * 2.6, z - 4, k * 0.9 + s);
  }
  // Down the middle, bay by bay: benches, the stall, a bin, the weighing machine, benches again.
  for (let k = 0, z = 26; z > -120; z -= BAY, k++) {
    if (k === 5) stall(b, glow, signs, rng, z);
    else if (k % 4 === 2) weighing(b, glow, z);
    else if (k % 4 === 0) bins(b, z);
    else bench(b, 0, z);
  }
  // The name, over the platform for those who come along it, and long boards for those in the train.
  for (let k = 0, z = 0; z > -110; z -= BAY * 3, k++) {
    for (const s of [-1, 1]) {
      const [bx, by] = [s * 2.75, y + 2.95];
      b.box(2.3, 0.66, 0.07, bx, by, z - 4, '#1c1c1e');
      for (const e of [-0.9, 0.9]) b.box(0.02, 0.95, 0.02, bx + e, by + 0.75, z - 4, IRON);
      for (const f of [1, -1]) signs.push({ title: 'SION', sub: k % 2 ? 'Way out by the bridge' : 'Platform 2 · Towards Kurla', bg: YELLOW, fg: '#17171a', w: 2.24, h: 0.6, x: bx, y: by, z: z - 4 + f * 0.04, ry: f > 0 ? 0 : Math.PI });
    }
  }
  // The board that says what comes next, in amber.
  for (const z of [-9, -57]) {
    b.box(1.9, 0.6, 0.18, 2.75, y + 2.9, z, '#17181a');
    for (const e of [-0.7, 0.7]) b.box(0.02, 0.9, 0.02, 2.75 + e, y + 3.6, z, IRON);
    signs.push({ title: '18:42  KALYAN  SLOW', sub: 'ALL TRAINS ARE STOPPED', bg: '#121316', fg: '#ffae3a', w: 1.8, h: 0.5, x: 2.75, y: y + 2.9, z: z + 0.095 });
  }
  clock(b, glow, 0, -6);
  for (let i = 0; i < 26; i++) dropped(b, rng, DROPPED[i % DROPPED.length]! + rng.range(-0.06, 0.06), 13 - i * 3.3, (i * 3 + 1) % 5);
  footbridge(b, -98);
  across(b, glow, signs, fine);
  if (fine) wires(b);
  // The city on both sides of the line.
  const stones = ['#8c7a6c', '#97867a', '#7e7470', '#a08d78'];
  for (let i = 0; i < 9; i++) {
    farBlock(b, glow, rng, -31 - rng.range(0, 7) - (i % 2) * 9, -20 - i * 17, rng.range(13, 18), 12, rng.range(13, 30), stones[i % 4]!);
    farBlock(b, glow, rng, 26 + rng.range(0, 8) + (i % 2) * 8, -26 - i * 17, rng.range(13, 18), 12, rng.range(14, 32), stones[(i + 2) % 4]!);
  }
  for (let i = 0; i < 6; i++) farBlock(b, glow, rng, -26 + i * 11, -176 - (i % 2) * 8, 10.5, 9, rng.range(15, 34), stones[(i + 1) % 4]!);
  // The local, nine coaches of it. The near ones are full.
  const riders = passengers(rng);
  // (Phones carry fewer of them, and the second coach in less detail.)
  const [full, whole] = GeoBuilder.leafFine ? [[10, 9, 6, 3, 2], 2] : [[8, 5, 3, 1], 1];
  const x0 = PLATFORM.half + 0.3;
  for (let i = 0; i < 7; i++) {
    const z = 20 - i * COACH.pitch;
    coach(b, glow, x0, z, riders, rng, full[i] ?? 0, i < whole);
    if (i < 4) signs.push({ title: i === 1 ? 'LADIES' : i % 2 ? 'FIRST CLASS' : 'SECOND CLASS', bg: '#d9d3c2', fg: '#54407c', w: 1.5, h: 0.2, x: x0 - 0.012, y: 3.3, z: z + 2.4, ry: -Math.PI / 2 });
  }
  for (const r of riders) for (const g of [r.geo, r.far]) g.dispose();
  return { solid: b, glow, signs: signMesh(signs) };
}
