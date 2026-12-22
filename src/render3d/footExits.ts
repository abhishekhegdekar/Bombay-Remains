import * as THREE from 'three';
import type { FootLayout } from '../systems/foot';
import { Rng } from '../core/rng';
import type { SignReq } from './checkpoints';
import { GeoBuilder } from './geo';
import { deadLift, flatDoor } from './indoorSets';
import { car } from './props';
import { noticeBoard, pot } from './society';
import { Surf } from './surfaces';

/**
 * What lies beyond the way out of the levels inside a building. Reaching the exit walks Raj on out
 * through the door, so there has to be somewhere behind it: the landing outside the flat, the lobby
 * at the foot of the stairs, the lane behind the parking, the forecourt of the mall. And where the
 * family came in, the stairs they came down.
 *
 * Built in the level's own mesh and lit by its lamps. Everything is in scene space: x from the
 * middle of the level, the level running from z 0 to z -D.
 */
export interface ExitKit {
  b: GeoBuilder;
  glow: GeoBuilder;
  sign(s: SignReq): void;
}

/** The ground the camera may use past the level's walls, in scene space. */
export interface Annex {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** The opening in the level's wall that leads to it: from x to x. */
  door: [number, number];
}

const WALL = 0.3;

/** Things made facing +z at the origin, set against a wall that faces another way. */
export function against(k: ExitKit, x: number, z: number, ry: number, build: (k: ExitKit & { shell: GeoBuilder }) => void): void {
  const b = new GeoBuilder();
  const glow = new GeoBuilder();
  const [c, s] = [Math.cos(ry), Math.sin(ry)];
  build({ b, shell: b, glow, sign: (q) => k.sign({ ...q, x: x + q.x * c + q.z * s, z: z - q.x * s + q.z * c, ry: (q.ry ?? 0) + ry }) });
  const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z);
  for (const [from, to] of [[b, k.b], [glow, k.glow]] as const) {
    const g = from.build();
    if (g.getAttribute('position')?.count) to.addBuilt(g, m);
    g.dispose();
  }
}

/** How a building's walls are painted: above, below the line at shoulder height, and the line. */
export interface Paint { wall: string; dado: string; line: string }

/** The same colours as the story's own rooms, so the flat Raj wakes in is the flat he searches. */
export const PAINTS: Partial<Record<FootLayout, Paint>> = {
  flat: { wall: '#9fb8a4', dado: '#4f7d78', line: '#e2d8bc' },
  stairwell: { wall: '#b9b48e', dado: '#5d7f6c', line: '#7a3428' },
  apartment: { wall: '#bfb7a2', dado: '#7b887f', line: '#7a3428' },
};
const DADO = 1.15;

/** One stretch of painted wall, `h` tall on the floor or from `y0` up, with its skirting and line on both faces. */
export function paintedWall(b: GeoBuilder, p: Paint, w: number, h: number, d: number, x: number, z: number, y0 = 0): void {
  b.surface = Surf.Generic;
  if (y0 < DADO) b.box(w, Math.min(h, DADO) - y0, d, x, (y0 + Math.min(h, DADO)) / 2, z, p.dado);
  if (h > DADO) {
    const from = Math.max(y0, DADO);
    b.box(w, h - from, d, x, (h + from) / 2, z, p.wall);
  }
  const [tw, td] = [w + 0.024, d + 0.024];
  if (y0 < DADO && h > DADO) b.box(tw, 0.05, td, x, DADO, z, p.line);
  if (y0 === 0) b.box(tw, 0.1, td, x, 0.05, z, '#4a3a30');
}

/** A box from z1 (near) back to z0 with extra edges across it at `cuts`, so that one long wall can follow a change of level. */
function cutBox(b: GeoBuilder, w: number, y0: number, y1: number, x: number, cuts: readonly number[], col: string): void {
  const n = cuts.length - 1;
  const g = new THREE.BoxGeometry(w, y1 - y0, n, 1, 1, n);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, -cuts[Math.round(n / 2 - p.getZ(i))]!);
  b.add(g, col, x, (y0 + y1) / 2, 0);
}

/** `paintedWall` running the length of a level in one piece, bending at each of `cuts` (metres along it). */
export function longWall(b: GeoBuilder, p: Paint, h: number, d: number, x: number, cuts: readonly number[]): void {
  b.surface = Surf.Generic;
  cutBox(b, d, 0, DADO, x, cuts, p.dado);
  cutBox(b, d, DADO, h, x, cuts, p.wall);
  cutBox(b, d + 0.024, DADO - 0.025, DADO + 0.025, x, cuts, p.line);
  cutBox(b, d + 0.024, 0, 0.1, x, cuts, '#4a3a30');
}

/**
 * Wall laid over the edges of other walls: a hair proud of them, and drawn in under their surface
 * where it runs on into them (at its foot, or at both ends), so the join shows no line. `w` is
 * along x, `d` along z; `cuts` as in longWall, for one that runs along the level; `out` how proud
 * (less than what is laid over it in turn).
 */
export function coverWall(b: GeoBuilder, col: string, w: number, d: number, x: number, z: number, y0: number, y1: number, over: 'foot' | 'ends', cuts?: readonly number[], out = over === 'ends' ? 0.008 : 0.004): void {
  // (Long and shallow, so that it leans too little to be shaded darker.)
  const lap = over === 'ends' ? 0.3 : 0.6;
  const alongX = w >= d;
  const [len, thick] = alongX ? [w, d] : [d, w];
  const line = cuts?.map((c) => c + z) ?? [-len / 2, len / 2];
  const at = over === 'ends' ? [line[0]! - lap, line[0]!, line[line.length - 1]!, line[line.length - 1]! + lap] : line;
  const ys = over === 'foot' ? [y0 - lap, y0, y1] : [y0, y1];
  const g = new THREE.BoxGeometry(at.length - 1, ys.length - 1, 1, at.length - 1, ys.length - 1, 1);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const u = Math.round(p.getX(i) + (at.length - 1) / 2);
    const v = Math.round(p.getY(i) + (ys.length - 1) / 2);
    const under = (over === 'foot' && v === 0) || (over === 'ends' && (u === 0 || u === at.length - 1));
    const off = under ? -0.004 : out;
    const end = over === 'ends' ? 0 : u === 0 ? -off : u === at.length - 1 ? off : 0;
    p.setXYZ(i, at[u]! + end, ys[v]!, Math.sign(p.getZ(i)) * (thick / 2 + off));
  }
  b.surface = Surf.Generic;
  if (!alongX) g.rotateY(Math.PI / 2);
  b.add(g, col, x, 0, z);
}

/** Walls round three sides of a room behind the level's back wall, painted with a dado. */
function room(b: GeoBuilder, a: Annex, h: number, { wall, dado, line }: Paint): void {
  const [w, d] = [a.x1 - a.x0, a.z1 - a.z0];
  const [cx, cz] = [(a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2];
  const cut = DADO;
  b.surface = Surf.Generic;
  for (const [y0, y1, col] of [[0, cut, dado], [cut, h, wall]] as const) {
    b.box(w + WALL * 2, y1 - y0, WALL, cx, (y0 + y1) / 2, a.z0 - WALL / 2, col);
    for (const x of [a.x0 - WALL / 2, a.x1 + WALL / 2]) b.box(WALL, y1 - y0, d, x, (y0 + y1) / 2, cz, col);
  }
  b.box(w, 0.05, 0.02, cx, cut, a.z0 + 0.01, line);
  b.box(w, 0.1, 0.02, cx, 0.05, a.z0 + 0.012, '#4a3a30');
  for (const [x, k] of [[a.x0, 1], [a.x1, -1]] as const) {
    b.box(0.02, 0.05, d, x + k * 0.01, cut, cz, line);
    b.box(0.02, 0.1, d, x + k * 0.012, 0.05, cz, '#4a3a30');
  }
}

/** Checked floor tiles over a stretch of floor. */
function tiles(b: GeoBuilder, x0: number, x1: number, z0: number, z1: number, c0: string, c1: string): void {
  b.surface = Surf.Tile;
  const nx = Math.max(1, Math.round(x1 - x0));
  const nz = Math.max(1, Math.round(z1 - z0));
  const [w, d] = [(x1 - x0) / nx, (z1 - z0) / nz];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) b.box(w, 0.05, d, x0 + (i + 0.5) * w, -0.025, z0 + (j + 0.5) * d, (i + j) % 2 ? c0 : c1);
  b.surface = Surf.Generic;
}

/** A flight of concrete stairs along x from (x, y), `dir` 1 to the right, `rise` up or down a step. */
function flight(b: GeoBuilder, x: number, y: number, z: number, width: number, dir: number, rise: number, n: number): void {
  const run = 0.29;
  b.surface = Surf.Concrete;
  for (let i = 0; i < n; i++) {
    const top = y + rise * (i + (rise > 0 ? 1 : 0));
    b.box(run + 0.02, 0.19, width, x + dir * (i + 0.5) * run, top - 0.095, z, i % 2 ? '#928c7c' : '#9b9584');
    b.box(0.03, 0.012, width, x + dir * (i * run + 0.03), top + 0.004, z, '#5e5a52');
  }
  b.surface = Surf.Generic;
}

/** A handrail with its posts along a flight. */
function rail(b: GeoBuilder, x: number, y: number, z: number, dir: number, rise: number, n: number): void {
  const run = 0.29;
  for (let i = 0; i <= n; i += 2) b.box(0.03, 0.88, 0.03, x + dir * i * run, y + rise * i + 0.44, z, '#3a5a50');
  b.tube([[x, y + 0.9, z], [x + dir * n * run, y + rise * n + 0.9, z]], 0.03, '#7a3428', 0, 8);
}

/** The fourth-floor landing outside Raj's flat: the dead lift, the neighbour's open door, the stairs down. */
function landing(k: ExitKit, D: number): Annex {
  const { b } = k;
  const a: Annex = { x0: -3.4, x1: 5.2, z0: -D - 5.1, z1: -D - WALL, door: [-1, 1] };
  room(b, a, 3, PAINTS.stairwell!);
  const sx = 2.3;
  tiles(b, a.x0, sx, a.z0, a.z1, '#8f8a7c', '#857f72');
  // The stairs: down to the third floor nearest the door, up to the terrace behind it, a wall under the way up.
  flight(b, sx, 0, a.z1 - 1.1, 1.9, 1, -0.17, 10);
  flight(b, sx, 0, a.z0 + 1.05, 2, 1, 0.17, 10);
  rail(b, sx + 0.05, 0, a.z1 - 2.12, 1, -0.17, 10);
  rail(b, sx + 0.05, 0, a.z0 + 2.12, 1, 0.17, 10);
  b.surface = Surf.Concrete;
  b.box(a.x1 - sx, 0.05, a.z1 - a.z0 - 4.2, (a.x1 + sx) / 2, -0.03, (a.z0 + 2.05 + a.z1 - 2.1) / 2, '#7d7768');
  b.box(a.x1 - sx, 0.05, 2.4, (a.x1 + sx) / 2, -1.9, a.z1 - 1.1, '#3a3832');
  b.surface = Surf.Generic;
  const signs = { b, shell: b, glow: k.glow, sign: (q: SignReq): void => k.sign(q) };
  deadLift(signs, -1.95, a.z0);
  flatDoor(signs, 0.55, a.z0, '#3f6a72', 'DESAI', 1.1);
  noticeBoard(b, new Rng(41), a.x0 + 0.1, (a.z0 + a.z1) / 2, Math.PI / 2);
  pot(b, new Rng(7), a.x0 + 0.5, 0, a.z0 + 0.5, true);
  k.sign({ title: '4', bg: '#7a3428', fg: '#f2ecdc', w: 0.34, h: 0.34, x: 1.7, y: 2.1, z: a.z0 + 0.02 });
  for (let i = 0; i < 5; i++) b.box(0.2, 0.005, 0.27, -2.2 + i * 0.75, 0.004, a.z1 - 1.3 - ((i * 1.7) % 2.4), i % 2 ? '#e0dac8' : '#c9b48c', 0, i * 1.3, 0);
  k.glow.box(1.2, 0.05, 0.06, -0.4, 2.86, (a.z0 + a.z1) / 2, '#e4f4f0');
  return a;
}

/** The ground-floor lobby at the foot of the stairs: letter boxes, the watchman's desk, the way through to the parking. */
function lobby(k: ExitKit, W: number, D: number): Annex {
  const { b } = k;
  const a: Annex = { x0: -W / 2, x1: W / 2, z0: -D - 5.6, z1: -D - WALL, door: [-1, 1] };
  room(b, a, 3.2, PAINTS.stairwell!);
  tiles(b, a.x0, a.x1, a.z0, a.z1, '#c6bfb0', '#b9b2a2');
  // The way through to the parking: an open doorway with a dim lamp in it.
  b.box(1.9, 2.25, 0.02, 2.2, 1.125, a.z0 + 0.01, '#14161a');
  for (const s of [-1, 1]) b.box(0.12, 2.35, 0.14, 2.2 + s * 1.0, 1.17, a.z0 + 0.05, '#4a2f1e');
  b.box(2.12, 0.12, 0.14, 2.2, 2.36, a.z0 + 0.05, '#4a2f1e');
  k.sign({ title: 'PARKING', bg: '#2f5a98', fg: '#f2ecdc', w: 1.1, h: 0.28, x: 2.2, y: 2.62, z: a.z0 + 0.02 });
  // Letter boxes in two rows, a few hanging open.
  for (let i = 0; i < 12; i++) {
    const x = -3.4 + (i % 6) * 0.36;
    const y = 1.72 - Math.floor(i / 6) * 0.36;
    b.rbox(0.33, 0.33, 0.14, x, y, a.z0 + 0.08, i % 5 === 2 ? '#7a3428' : '#3f6aa8', 0.012, 1);
    b.box(0.2, 0.022, 0.01, x, y + 0.07, a.z0 + 0.155, '#1c1f24');
    if (i % 4 === 1) b.box(0.12, 0.16, 0.012, x + 0.02, y - 0.12, a.z0 + 0.17, '#efe9da', 0.35, 0, 0.1);
  }
  // The watchman's table and his chair, tipped over; his stick and torch left on it.
  b.surface = Surf.Wood;
  b.rbox(1.25, 0.05, 0.6, -3.5, 0.75, a.z1 - 1.5, '#7a5236', 0.015, 1);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.05, 0.73, 0.05, -3.5 + sx * 0.56, 0.365, a.z1 - 1.5 + sz * 0.24, '#5a3a26');
  b.box(0.44, 0.04, 0.42, -2.45, 0.24, a.z1 - 1.9, '#6a4630', 0, 0.5, 1.5);
  b.box(0.42, 0.42, 0.04, -2.25, 0.3, a.z1 - 1.72, '#6a4630', 0.1, 0.5, 1.5);
  b.surface = Surf.Generic;
  b.cylinder(0.016, 0.9, -3.4, 0.79, a.z1 - 1.4, '#c9a468', 8);
  b.rbox(0.3, 0.02, 0.22, -3.75, 0.785, a.z1 - 1.5, '#b8423a', 0.008, 1, 0, 0.2, 0);
  noticeBoard(b, new Rng(17), a.x1 - 0.1, (a.z0 + a.z1) / 2, -Math.PI / 2);
  pot(b, new Rng(9), 0.5, 0, a.z0 + 0.45, true);
  pot(b, new Rng(12), a.x1 - 0.5, 0, a.z0 + 0.45, true);
  for (let i = 0; i < 7; i++) b.box(0.2, 0.005, 0.27, -3 + ((i * 2.3) % 6), 0.004, a.z1 - 1 - ((i * 1.3) % 3.6), i % 2 ? '#e0dac8' : '#c9b48c', 0, i * 1.3, 0);
  k.glow.box(1.2, 0.05, 0.06, 0.6, 3.06, a.z0 + 1.9, '#fff1d0');
  return a;
}

/** Dark blocks of flats across the way, a few windows still lit. */
function skyline(k: ExitKit, z: number, x0: number, x1: number, seed: number, facing: number): void {
  const rng = new Rng(seed);
  for (let x = x0; x < x1; ) {
    const w = rng.range(6, 10);
    const h = rng.range(8, 17);
    // Shapes against the night: drawn unlit, or they would be as black as the sky behind them.
    k.glow.box(w, h, 5, x + w / 2, h / 2, z - facing * 2.5, rng.chance(0.5) ? '#1b202b' : '#212632');
    for (let fy = 2; fy < h - 1; fy += 1.6) for (let fx = 0.9; fx < w - 0.6; fx += 1.5) {
      const lit = rng.chance(0.09);
      k.glow.box(0.8, 0.9, 0.06, x + fx, fy, z + facing * 0.02, lit ? (rng.chance(0.6) ? '#c89a50' : '#8fa8b8') : '#12151c');
    }
    x += w + rng.range(0.4, 2);
  }
}

/** A lamp post with its light on. */
function lampPost(k: ExitKit, x: number, z: number, armX: number): void {
  k.b.cylinder(0.07, 4.6, x, 2.3, z, '#4a4e54', 10);
  k.b.tube([[x, 4.5, z], [x + armX * 0.5, 4.75, z], [x + armX, 4.72, z]], 0.04, '#4a4e54', 0, 8);
  k.b.rbox(0.5, 0.09, 0.2, x + armX, 4.7, z, '#5a5e64', 0.03, 1);
  k.glow.box(0.4, 0.03, 0.14, x + armX, 4.645, z, '#ffe2a8');
}

/** Behind the building: the gate's barrier is up, a lane, the compound wall opposite and the blocks beyond. */
function lane(k: ExitKit, W: number, D: number): Annex {
  const { b } = k;
  const a: Annex = { x0: -W / 2 - 6, x1: W / 2 + 6, z0: -D - 9, z1: -D - WALL, door: [-2, 2] };
  const cz = (a.z0 + a.z1) / 2;
  b.surface = Surf.Asphalt;
  b.box(W + 30, 0.04, 10, 0, -0.025, -D - 5, '#35363b');
  b.surface = Surf.Concrete;
  b.box(W + 30, 0.12, 0.9, 0, 0.02, a.z0 + 0.6, '#77736b');
  b.surface = Surf.Plaster;
  b.box(W + 30, 1.9, 0.25, 0, 0.95, a.z0, '#8d8676');
  b.surface = Surf.Generic;
  b.box(W + 30, 0.1, 0.4, 0, 1.94, a.z0, '#6f6a5e');
  for (let x = -W / 2 - 12; x < W / 2 + 12; x += 4) b.box(1.8, 0.01, 0.12, x, 0.002, cz - 0.4, '#d8d4c8');
  skyline(k, a.z0 - 5, -24, 24, 77, 1);
  lampPost(k, 3.4, a.z0 + 1.1, -1);
  // The barrier's box, its arm swung up out of the way, striped red and white.
  b.rbox(0.42, 1.1, 0.42, -2.25, 0.55, -D - 0.65, '#e8e4d8', 0.03, 1);
  b.rbox(0.3, 0.12, 0.3, -2.25, 1.16, -D - 0.65, '#c8281f', 0.03, 1);
  for (let i = 0; i < 6; i++) b.box(0.6, 0.09, 0.07, -2.2 + (i * 0.6 + 0.2) * Math.cos(1.25), 1.05 + (i * 0.6 + 0.2) * Math.sin(1.25), -D - 0.65, i % 2 ? '#c8281f' : '#f4f0e6', 0, 0, 1.25);
  return a;
}

/** Outside the mall: the pavement, a car park with the SUV waiting by the door, the road and the blocks beyond. */
function forecourt(k: ExitKit, W: number): Annex {
  const { b } = k;
  const a: Annex = { x0: -W / 2 - 8, x1: W / 2 + 8, z0: 0.4, z1: 13, door: [-2, 2] };
  b.surface = Surf.Concrete;
  for (let x = -W / 2 - 8; x < W / 2 + 8; x += 2) b.box(1.98, 0.06, 1.7, x + 1, -0.03, 1.15, Math.abs(x) % 4 < 2 ? '#7d7a72' : '#75726a');
  b.surface = Surf.Asphalt;
  b.box(W + 40, 0.04, 16, 0, -0.045, 10, '#33343a');
  b.surface = Surf.Generic;
  for (let x = -12; x <= 12; x += 3) if (Math.abs(x) > 6 || x === 6 || x === -9) b.box(0.1, 0.01, 4.4, x, -0.02, 4.9, '#d8d4c8');
  for (let x = -W; x < W; x += 5) b.box(2.4, 0.01, 0.14, x, -0.02, 11.4, '#d8d4c8');
  car(b, 7.5, 5, '#7a2f2a', 1, false, 3.8, null, 'hatch');
  car(b, 10.5, 5.2, '#c9ccd0', -1, false, 4.1, null, 'sedan');
  lampPost(k, 2.6, 2.4, -1);
  lampPost(k, -10.4, 2.3, 0.9);
  skyline(k, 17.5, -26, 26, 31, -1);
  return a;
}

/** The space beyond a level's way out, or null for levels in the open (the way out is the road). */
export function buildExit(layout: FootLayout, k: ExitKit, W: number, D: number): Annex | null {
  switch (layout) {
    case 'flat': return landing(k, D);
    case 'stairwell': return lobby(k, W, D);
    case 'apartment': return lane(k, W, D);
    case 'mall': return forecourt(k, W);
    default: return null;
  }
}

/**
 * The end the family came in by, behind the low front wall: a bay with the stairs they came down.
 * Gives how far back the camera may stand there.
 */
export function buildEntry(layout: FootLayout, k: ExitKit, W: number): number {
  if (layout !== 'stairwell' && layout !== 'apartment') return 0;
  const { b } = k;
  const deep = 2.9;
  b.surface = Surf.Concrete;
  b.box(W, 0.05, deep, 0, -0.03, deep / 2 + 0.3, '#86827a');
  // The flight comes down on the left and ends at the gap in the front wall.
  flight(b, -1.3, 0, 1.5, 1.5, -1, 0.17, 12);
  b.surface = Surf.Generic;
  rail(b, -1.35, 0, 0.7, -1, 0.17, 12);
  return deep;
}

/** Walls and lid for the over-the-shoulder view only: from above they would hide the room. */
export function buildExitLid(layout: FootLayout, k: ExitKit, W: number, a: Annex | null, top: number): void {
  const { b, glow } = k;
  const paint = PAINTS[layout];
  if (a && (layout === 'flat' || layout === 'stairwell')) {
    // (Unlit: the lamps hang level with it and would leave it black.)
    const h = layout === 'flat' ? 3 : 3.2;
    glow.box(a.x1 - a.x0 + 0.6, 0.06, a.z1 - a.z0 + 0.3, (a.x0 + a.x1) / 2, h + 0.03, (a.z0 + a.z1) / 2, '#55564f');
  }
  if (layout === 'flat') paintedWall(b, paint!, W + 0.6, top, 0.3, 0, 0.15, 1);
  if (layout === 'stairwell' || layout === 'apartment') {
    const deep = 3.2;
    paintedWall(b, paint!, W + 0.6, top, 0.3, 0, deep + 0.15);
    for (const s of [-1, 1]) paintedWall(b, paint!, 0.3, top, deep, s * (W / 2 + 0.15), deep / 2);
    glow.box(W + 0.6, 0.06, deep + 0.3, 0, top + 0.031, deep / 2, layout === 'stairwell' ? '#3a3c38' : '#32343a');
  }
  b.surface = Surf.Generic;
  if (layout === 'mall') {
    // The shop front: steel frames for the glass, planks nailed over the panes that broke, the name over the door.
    const y0 = 1;
    for (const s of [-1, 1]) {
      const [x0, x1] = [2, W / 2];
      for (let i = 0; i <= 6; i++) b.box(0.07, top - y0, 0.09, s * (x0 + ((x1 - x0) * i) / 6), (top + y0) / 2, 0.15, '#3a3e46');
      b.box(x1 - x0, 0.07, 0.09, s * (x0 + x1) / 2, 2.7, 0.15, '#3a3e46');
      b.surface = Surf.Wood;
      for (const [i, r] of [[1, 0.08], [2, -0.06], [4, 0.05]] as const) for (let j = 0; j < 3; j++) b.box(1.9, 0.22, 0.03, s * (x0 + ((x1 - x0) * (i + 0.5)) / 6), 1.25 + j * 0.52, 0.09, j % 2 ? '#8a6a4a' : '#7a5a3c', 0, 0, r * (j - 1.6));
      b.surface = Surf.Generic;
    }
    b.box(4, top - 3.2, 0.3, 0, (top + 3.2) / 2, 0.15, '#2a2e38');
    for (const s of [-1, 1]) b.box(0.14, 3.2, 0.3, s * 2, 1.6, 0.15, '#4a4e58');
    k.sign({ title: 'EXIT TO CAR PARK', bg: '#0f6a3c', fg: '#dff5e6', w: 1.7, h: 0.3, x: 0, y: 3.48, z: -0.02, ry: Math.PI });
  }
}
