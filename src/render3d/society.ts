import * as THREE from 'three';
import { GeoBuilder } from './geo';
import { Rng } from '../core/rng';
import { Surf } from './surfaces';

/**
 * Dressing for a Mumbai housing society: the things that make a block of flats look lived in.
 * Window box grills with plants, outdoor AC units, washing on the line, drain pipes, dish
 * antennas, the society gate with its name board and lamps, the watchman's cabin, the notice
 * board, bins, cycles and a tulsi planter. Everything goes into the caller's builders, so it adds
 * triangles to meshes that already exist and no draw calls. Low detail skips the smallest pieces.
 */

const pick = <T>(rng: Rng, list: readonly T[]): T => list[Math.floor(rng.next() * list.length)]!;

const CLOTHES = ['#c0392b', '#2e6fb7', '#e8e4da', '#d8a530', '#6a3f8a', '#2f8a6a', '#e07a9a', '#f0f0f0', '#3a3c42'];

/** Which way a wall faces: its outward normal along x or z. */
export type Facing = '+x' | '-x' | '+z' | '-z';

/** Turns a point given as (along the wall, out from it) into world x and z. */
function place(f: Facing, wx: number, wz: number, along: number, out: number): [number, number] {
  switch (f) {
    case '+x':
      return [wx + out, wz - along];
    case '-x':
      return [wx - out, wz + along];
    case '+z':
      return [wx + along, wz + out];
    default:
      return [wx - along, wz - out];
  }
}

/** A box sized (along the wall, height, out from it), placed `out` metres in front of the wall. */
function wallBox(b: GeoBuilder, f: Facing, wx: number, wz: number, along: number, out: number, y: number, w: number, h: number, d: number, col: string): void {
  const [x, z] = place(f, wx, wz, along, out);
  if (f === '+x' || f === '-x') b.box(d, h, w, x, y, z, col);
  else b.box(w, h, d, x, y, z, col);
}

/** An outdoor AC unit bracketed to the wall, its fan grille facing out. */
export function acUnit(b: GeoBuilder, f: Facing, wx: number, wz: number, along: number, y: number): void {
  wallBox(b, f, wx, wz, along, 0.2, y, 0.8, 0.55, 0.32, '#d8d6cf');
  wallBox(b, f, wx, wz, along + 0.1, 0.37, y, 0.42, 0.42, 0.02, '#4a4c50');
  if (GeoBuilder.lowDetail) return;
  // Brackets and the drip stain running down from it.
  for (const s of [-0.3, 0.3]) wallBox(b, f, wx, wz, along + s, 0.18, y - 0.31, 0.04, 0.04, 0.34, '#5a5c60');
  wallBox(b, f, wx, wz, along - 0.25, 0.012, y - 0.9, 0.08, 1.1, 0.01, '#6a6458');
}

/**
 * A window box grill: the steel cage that sticks out from a Mumbai window, with plants on its floor
 * and, now and then, washing hung across it. `w` and `h` are the window's size.
 */
export function boxGrill(b: GeoBuilder, rng: Rng, f: Facing, wx: number, wz: number, along: number, y: number, w: number, h: number): void {
  const out = 0.45;
  const col = pick(rng, ['#3a3c42', '#4a5a4a', '#5a4a3a', '#2e3a4a']);
  // Floor, top, the two ends, and bars across the front.
  wallBox(b, f, wx, wz, along, out / 2, y - h / 2, w + 0.1, 0.05, out, col);
  wallBox(b, f, wx, wz, along, out / 2, y + h / 2, w + 0.1, 0.04, out, col);
  for (const s of [-1, 1]) wallBox(b, f, wx, wz, along + (s * (w + 0.1)) / 2, out / 2, y, 0.04, h, out, col);
  const bars = GeoBuilder.lowDetail ? 3 : 7;
  for (let i = 0; i <= bars; i++) wallBox(b, f, wx, wz, along - w / 2 + (i * w) / bars, out, y, 0.025, h, 0.025, col);
  wallBox(b, f, wx, wz, along, out, y + h * 0.15, w, 0.025, 0.025, col);
  if (GeoBuilder.lowDetail) return;
  // Pots on the grill floor.
  const n = rng.int(1, 4);
  for (let i = 0; i < n; i++) {
    const a = along - w / 2 + 0.25 + (i * (w - 0.5)) / Math.max(1, n - 1);
    const [x, z] = place(f, wx, wz, a, out * 0.55);
    b.cylinder(0.1, 0.16, x, y - h / 2 + 0.1, z, '#a0522d', 6, 0.12);
    leafy(b, 0.16, x, y - h / 2 + 0.3, z, pick(rng, ['#3f7a3a', '#4f8a3a', '#2f6a3a']), 1.1);
  }
  if (rng.chance(0.35)) {
    for (let i = 0; i < 3; i++) wallBox(b, f, wx, wz, along - w / 3 + i * (w / 3), out + 0.03, y + h / 2 - 0.3, 0.26, 0.42, 0.02, pick(rng, CLOTHES));
  }
}

/** A plastic drain pipe down the wall, with a joint every floor. */
export function drainPipe(b: GeoBuilder, f: Facing, wx: number, wz: number, along: number, y0: number, y1: number, floor = 3.1): void {
  const [x, z] = place(f, wx, wz, along, 0.1);
  b.cylinder(0.06, y1 - y0, x, (y0 + y1) / 2, z, '#6a6a62', 6);
  if (GeoBuilder.lowDetail) return;
  for (let y = y0 + floor; y < y1; y += floor) b.cylinder(0.085, 0.12, x, y, z, '#5a5a54', 6);
}

/** A dish antenna on a bracket, tipped up at the sky. */
export function dish(b: GeoBuilder, f: Facing, wx: number, wz: number, along: number, y: number): void {
  if (GeoBuilder.lowDetail) return;
  const [x, z] = place(f, wx, wz, along, 0.3);
  const ry = f === '+x' ? Math.PI / 2 : f === '-x' ? -Math.PI / 2 : f === '-z' ? Math.PI : 0;
  b.ellipsoid(0.32, 0.32, 0.08, x, y, z, '#e8e6e0', 10, -0.5, ry, 0);
  wallBox(b, f, wx, wz, along, 0.15, y - 0.2, 0.04, 0.04, 0.3, '#5a5c60');
}

/**
 * Washing on a line strung between two points at height y: shirts, saris folded over, towels.
 * Along x when `alongX`, else along z.
 */
export function laundry(b: GeoBuilder, rng: Rng, x0: number, z0: number, y: number, len: number, alongX: boolean): void {
  if (GeoBuilder.lowDetail) return;
  const cx = alongX ? x0 + len / 2 : x0;
  const cz = alongX ? z0 : z0 + len / 2;
  if (alongX) b.box(len, 0.015, 0.015, cx, y, cz, '#2a2a2a');
  else b.box(0.015, 0.015, len, cx, y, cz, '#2a2a2a');
  for (let s = 0.2; s < len - 0.2; s += rng.range(0.35, 0.6)) {
    const h = rng.range(0.35, 0.8);
    const w = rng.range(0.22, 0.45);
    const x = alongX ? x0 + s : x0;
    const z = alongX ? z0 : z0 + s;
    if (alongX) b.box(w, h, 0.02, x, y - h / 2, z, pick(rng, CLOTHES));
    else b.box(0.02, h, w, x, y - h / 2, z, pick(rng, CLOTHES));
  }
}

/** A clay pot with a plant: small, or a big one with a bush. */
export function pot(b: GeoBuilder, rng: Rng, x: number, y: number, z: number, big = false): void {
  const r = big ? 0.28 : 0.16;
  b.cylinder(r * 0.8, r * 1.3, x, y + r * 0.65, z, pick(rng, ['#a0522d', '#8a4a2a', '#b8b0a2']), 8, r);
  const green = pick(rng, ['#3f7a3a', '#4f8a3a', '#2f6a3a', '#5a8a2a']);
  if (GeoBuilder.lowDetail) {
    leafy(b, r * 1.5, x, y + r * 1.3 + r * 0.9, z, green, 1.2);
    return;
  }
  b.cylinder(r * 0.86, 0.02, x, y + r * 1.27, z, '#3a2a1e', 8);
  fronds(b, rng, x, y + r * 1.25, z, r * (big ? 2.7 : 2.4), green, big ? 15 : 9);
}

/** Broad leaves arching out of a pot, each a bent blade seen from both sides, the young ones upright. */
export function fronds(b: GeoBuilder, rng: Rng, x: number, y: number, z: number, len: number, green: string, n: number): void {
  const was = b.surface;
  b.surface = Surf.None;
  const base = new THREE.Color(green);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const k = i / n;
    const L = len * (0.75 + k * 0.4) * rng.range(0.88, 1.1);
    const w = L * 0.17;
    const droop = 0.55 + (1 - k) * 1.25;
    const g = new THREE.PlaneGeometry(1, 1, 2, 4);
    const p = g.getAttribute('position');
    let [py, pz, a] = [0, 0, 0.12 + (1 - k) * 0.4];
    for (let row = 4; row >= 0; row--) {
      const u = (4 - row) / 4;
      if (u > 0) {
        a += droop / 4;
        py += Math.cos(a) * (L / 4);
        pz += Math.sin(a) * (L / 4);
      }
      // Widest a third of the way up, to a point; folded a little along the rib.
      const half = w * Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.88)) ** 0.7;
      for (let col = 0; col < 3; col++) p.setXYZ(row * 3 + col, (col - 1) * half, py + (col === 1 ? 0 : half * 0.35), pz);
    }
    g.computeVertexNormals();
    const back = g.clone();
    const idx = back.getIndex()!;
    for (let t = 0; t < idx.count; t += 3) {
      const [p0, p1] = [idx.getX(t), idx.getX(t + 1)];
      idx.setX(t, p1);
      idx.setX(t + 1, p0);
    }
    back.computeVertexNormals();
    const ry = i * 2.399 + rng.range(-0.2, 0.2);
    b.add(g, `#${c.copy(base).multiplyScalar(0.85 + k * 0.45).getHexString()}`, x, y, z, 0, ry, 0);
    b.add(back, `#${c.copy(base).multiplyScalar(0.62 + k * 0.3).getHexString()}`, x, y, z, 0, ry, 0);
  }
  b.surface = was;
}

/** A round head of leaves on a potted plant. */
export function leafy(b: GeoBuilder, r: number, x: number, y: number, z: number, green: string, sy: number): void {
  const was = b.surface;
  b.surface = Surf.Leaf;
  b.puff(r, x, y, z, green, sy);
  b.surface = was;
}

/**
 * The society gate between pillars at x = ±halfW on the line z: two steel leaves (the right one
 * swung open by `open` radians), lamp globes on the pillar tops, and the arched name board over
 * it on two posts. Lamps and the board's lit strip go into `glow`.
 */
export function societyGate(b: GeoBuilder, glow: GeoBuilder, cx: number, z: number, halfW: number, open: number): void {
  const steel = '#2e3238';
  for (const s of [-1, 1]) {
    const px = cx + s * halfW;
    b.box(0.6, 2.7, 0.6, px, 1.35, z, '#b8b0a2');
    b.box(0.72, 0.12, 0.72, px, 2.76, z, '#8a8274');
    glow.ellipsoid(0.17, 0.2, 0.17, px, 3.06, z, '#ffe2a8', 10);
    b.cylinder(0.05, 0.12, px, 2.88, z, '#3a3a3a', 6);
  }
  // Leaves: frame, bars, a band of sheet steel at the bottom, spikes along the top.
  const leaf = (hx: number, dir: number, ry: number): void => {
    const w = halfW - 0.3;
    const mx = hx + Math.cos(ry) * dir * (w / 2);
    const mz = z - Math.sin(ry) * dir * (w / 2);
    b.box(w, 0.06, 0.06, mx, 1.85, mz, steel, 0, ry, 0);
    b.box(w, 0.06, 0.06, mx, 0.15, mz, steel, 0, ry, 0);
    b.box(w, 0.5, 0.03, mx, 0.42, mz, '#3a4048', 0, ry, 0);
    const bars = GeoBuilder.lowDetail ? 4 : 10;
    for (let i = 0; i <= bars; i++) {
      const d = (i / bars) * w * dir;
      const bx = hx + Math.cos(ry) * d;
      const bz = z - Math.sin(ry) * d;
      b.box(0.03, 1.9, 0.03, bx, 1.0, bz, steel);
      if (!GeoBuilder.lowDetail) b.box(0.05, 0.14, 0.05, bx, 2.0, bz, steel, 0, 0, Math.PI / 4);
    }
  };
  leaf(cx - halfW + 0.3, 1, 0);
  leaf(cx + halfW - 0.3, -1, -open);
  // Name board on two posts, over the gate.
  for (const s of [-1, 1]) b.box(0.12, 1.2, 0.12, cx + s * (halfW - 0.1), 3.3, z, steel);
  b.box(halfW * 2 + 0.4, 0.7, 0.1, cx, 3.95, z, '#1f3a6a');
  b.box(halfW * 2 + 0.5, 0.06, 0.12, cx, 4.33, z, '#d8c8a0');
  b.box(halfW * 2 + 0.5, 0.06, 0.12, cx, 3.57, z, '#d8c8a0');
  // Letters, suggested: short cream blocks in two lines, like a painted name.
  if (!GeoBuilder.lowDetail) {
    const words = [4, 6, 3, 7];
    let x = cx - halfW + 0.2;
    for (const n of words) {
      for (let i = 0; i < n; i++) b.box(0.1, 0.22, 0.02, x + i * 0.14, 4.05, z + 0.06, '#f0e6c8');
      x += n * 0.14 + 0.18;
    }
    b.box(halfW * 1.2, 0.08, 0.02, cx, 3.78, z + 0.06, '#f0e6c8');
  }
  glow.box(halfW * 2, 0.04, 0.04, cx, 4.38, z + 0.08, '#ffe9c0');
}

/**
 * The watchman's cabin: a small booth with a sliding window lit from inside, a sloping roof, a
 * plastic chair and the visitors' register on a ledge.
 */
export function watchCabin(b: GeoBuilder, glow: GeoBuilder, x: number, z: number, faceZ: 1 | -1): void {
  b.box(1.7, 2.3, 1.5, x, 1.15, z, '#c9c0a8');
  b.box(2.0, 0.08, 1.8, x, 2.38, z, '#4a6a8a', 0.08 * faceZ, 0, 0);
  const fz = z + faceZ * 0.76;
  glow.box(1.1, 0.7, 0.03, x, 1.45, fz, '#ffe2a8');
  b.box(1.2, 0.05, 0.05, x, 1.82, fz + faceZ * 0.01, '#3a3c42');
  b.box(1.3, 0.05, 0.35, x, 1.06, fz + faceZ * 0.17, '#8a7a64');
  if (GeoBuilder.lowDetail) return;
  // The register, open, and a pen.
  b.box(0.36, 0.03, 0.25, x - 0.2, 1.1, fz + faceZ * 0.17, '#e8e4da');
  b.box(0.01, 0.035, 0.24, x - 0.2, 1.11, fz + faceZ * 0.17, '#5a2a2a');
  // A plastic chair outside.
  const cx = x + 1.2;
  const cz = z + faceZ * 0.9;
  plasticChair(b, cx, cz, faceZ > 0 ? 0 : Math.PI, '#e8e6e0');
  // A switch board and the bulb's wire on the wall.
  b.box(0.2, 0.3, 0.03, x + 0.7, 1.4, fz, '#e8e6e0');
}

/** The moulded plastic chair found everywhere: splayed legs, arms, a slatted back. Faces +z at ry 0. */
export function plasticChair(b: GeoBuilder, x: number, z: number, ry: number, colour: string): void {
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const at = (u: number, y: number, v: number): [number, number, number] => [x + u * c + v * s, y, z - u * s + v * c];
  const was = b.surface;
  b.surface = Surf.None;
  const seat = at(0, 0.43, 0.01);
  b.rbox(0.46, 0.05, 0.45, ...seat, colour, 0.02, 1, 0, ry, 0);
  for (const u of [-1, 1]) {
    b.tube([at(u * 0.25, 0, 0.25), at(u * 0.22, 0.43, 0.2), at(u * 0.25, 0.64, 0.16), at(u * 0.25, 0.66, -0.16)], 0.022, colour, 0, 5);
    b.tube([at(u * 0.24, 0, -0.27), at(u * 0.2, 0.43, -0.2), at(u * 0.21, 0.88, -0.29)], 0.022, colour, 0, 5);
  }
  for (const u of [-0.1, 0, 0.1]) b.tube([at(u, 0.44, -0.2), at(u, 0.86, -0.285)], 0.026, colour, 0, 5);
  b.tube([at(-0.21, 0.87, -0.285), at(0, 0.91, -0.3), at(0.21, 0.87, -0.285)], 0.03, colour, 0, 5);
  b.surface = was;
}

/** The society notice board on its posts, papers pinned to it. */
export function noticeBoard(b: GeoBuilder, rng: Rng, x: number, z: number, ry: number): void {
  b.box(1.4, 1.0, 0.06, x, 1.5, z, '#3a2a1e', 0, ry, 0);
  b.box(1.28, 0.88, 0.02, x + Math.sin(ry) * 0.035, 1.5, z + Math.cos(ry) * 0.035, '#6a8a5a', 0, ry, 0);
  if (!GeoBuilder.lowDetail) {
    for (let i = 0; i < 5; i++) {
      const u = -0.45 + (i % 3) * 0.42 + rng.range(-0.05, 0.05);
      const v = i < 3 ? 0.18 : -0.2;
      b.box(0.3, 0.36, 0.01, x + Math.cos(ry) * u + Math.sin(ry) * 0.05, 1.5 + v, z - Math.sin(ry) * u + Math.cos(ry) * 0.05, pick(rng, ['#f0ece0', '#f4e8b0', '#e8f0f4']), 0, ry, rng.range(-0.08, 0.08));
    }
  }
  for (const s of [-0.6, 0.6]) b.box(0.06, 1.0, 0.06, x + Math.cos(ry) * s, 0.5, z - Math.sin(ry) * s, '#3a2a1e', 0, ry, 0);
}

/** Wet and dry waste bins, green and blue, by the wall. */
export function bins(b: GeoBuilder, x: number, z: number): void {
  b.cylinder(0.3, 0.75, x, 0.375, z, '#2f8a4a', 10, 0.34);
  b.cylinder(0.3, 0.75, x + 0.75, 0.375, z, '#2e6fb7', 10, 0.34);
  b.cylinder(0.36, 0.05, x, 0.78, z, '#256a3a', 10);
  b.cylinder(0.36, 0.05, x + 0.75, 0.78, z, '#24568f', 10);
}

/** A bicycle on its stand. */
export function bicycle(b: GeoBuilder, x: number, z: number, ry: number, col: string): void {
  if (GeoBuilder.lowDetail) return;
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  for (const d of [-0.5, 0.5]) b.ring(0.32, 0.32, 0.03, x + s * d, 0.33, z + c * d, '#1a1a1a', 12);
  b.box(0.04, 0.04, 0.9, x, 0.55, z, col, 0, ry, 0);
  b.box(0.04, 0.5, 0.04, x - s * 0.15, 0.55, z - c * 0.15, col, 0.3, ry, 0);
  b.box(0.04, 0.45, 0.04, x + s * 0.45, 0.6, z + c * 0.45, col, -0.3, ry, 0);
  b.box(0.45, 0.03, 0.03, x + s * 0.5, 0.86, z + c * 0.5, '#2a2a2a', 0, ry, 0);
  b.box(0.12, 0.05, 0.22, x - s * 0.2, 0.84, z - c * 0.2, '#1a1a1a', 0, ry, 0);
}

/** The tulsi planter: a whitewashed pedestal with a painted band and the plant on top. */
export function tulsi(b: GeoBuilder, x: number, z: number): void {
  b.box(0.7, 0.9, 0.7, x, 0.45, z, '#e8e0d0');
  b.box(0.76, 0.12, 0.76, x, 0.95, z, '#c0392b');
  b.box(0.6, 0.15, 0.6, x, 1.08, z, '#8a5a3a');
  leafy(b, 0.32, x, 1.4, z, '#3f7a3a', 1.3);
  leafy(b, 0.2, x + 0.14, 1.62, z - 0.08, '#4f8a3a', 1.2);
}

/**
 * A street-facing block of flats dressed: window grills, AC units, pipes, dishes. `windows` lists
 * each window's (along, y) on the wall; the rng decides which get what, so it is the same each time.
 */
export function dressFacade(b: GeoBuilder, rng: Rng, f: Facing, wx: number, wz: number, windows: Array<[number, number]>, w: number, h: number): void {
  for (const [along, y] of windows) {
    const r = rng.next();
    if (r < 0.45) boxGrill(b, rng, f, wx, wz, along, y, w, h);
    else if (r < 0.75) acUnit(b, f, wx, wz, along + w / 2 + 0.55, y - h / 2 + 0.3);
    if (rng.chance(0.12)) dish(b, f, wx, wz, along - w / 2 - 0.5, y + 0.4);
  }
}
