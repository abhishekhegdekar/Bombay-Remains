import * as THREE from 'three';
import { against } from './footExits';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeoBuilder } from './geo';
import { Surf } from './surfaces';
import { addBoat, konkanLook } from './boats';
import { canopyTree, conePine, palm, PINE_DEEP, PINE_LIME, shrub } from './flora';
import type { Footprint } from './placement';
import type { WreckOptions } from './wrecks';
import type { Rng } from '../core/rng';

/**
 * The checkpoint sets: where each survivor is met, built as its own place so no two stops look
 * alike. Bhiwandi's godowns, the clinic at Malegaon, the flyover at Panvel, the army post at a
 * Pune bridge, the fishing creek at Pen and the church at Ratnagiri. The shared stops (dhabas,
 * lay-bys, lookouts) are dressed for the region they are in: palms and red laterite on the coast,
 * dry babul and black soil on the Deccan, deep green in the ghats.
 *
 * Every set is built behind the road (z below -8) and off to the sides, clear of the SUV, the
 * people and the camera (STAGE_CLEAR in stage.ts). Buildings reserve their ground with `hold`, so
 * a test can check none of them strays onto that space.
 */

export type CheckpointSet = 'godown' | 'clinic' | 'flyover' | 'bridge' | 'jetty' | 'church';
export const CHECKPOINT_SETS: readonly CheckpointSet[] = ['godown', 'clinic', 'flyover', 'bridge', 'jetty', 'church'];

export function isCheckpointSet(bg: string): bg is CheckpointSet {
  return (CHECKPOINT_SETS as readonly string[]).includes(bg);
}

/** Which part of the country a stop is in: decides trees, ground and scrub on the shared sets. */
export type Region = 'city' | 'deccan' | 'ghat' | 'coast';

/** A painted board with up to two lines of text. */
export interface SignReq {
  title: string;
  sub?: string;
  bg: string;
  fg: string;
  w: number;
  h: number;
  x: number;
  y: number;
  z: number;
  ry?: number;
  /** The letters alone, painted straight on what is behind them. (For every sign of a mesh, or for none.) */
  painted?: boolean;
}

/** What a set builder can use: the builders, and hooks back into the stage. */
export interface SetKit {
  b: GeoBuilder;
  glow: GeoBuilder;
  rng: Rng;
  dark: boolean;
  /** The stop's name, for what is written on it. */
  place?: string;
  region?: Region;
  /** Raj has already been inside: the set shows what came of it. */
  after?: boolean;
  park(x: number, z: number, o: WreckOptions, seed: number): Footprint | null;
  lamp(x: number, y: number, z: number, col: string, power: number): void;
  fire(x: number, z: number): void;
  /** Reserves the ground a building stands on. */
  hold(x: number, z: number, hw: number, hl: number, tag: string): void;
  /** A water surface from the bank at z0 out to z1 (z1 < z0), at height y; `calm` for a river, with no surf on it. */
  water(z0: number, z1: number, y: number, colour: string, calm?: boolean): void;
  sign(s: SignReq): void;
  /** A soft glow round something lit: a beacon, a lit window, a candle. */
  halo(x: number, y: number, z: number, size: number, colour: string, flicker?: number): void;
  /** Something that moves by itself: built apart, and moved every frame by `f` (the scene's clock, seconds into the line, the line's beat). */
  live(build: (b: GeoBuilder, glow: GeoBuilder) => void, f: (o: THREE.Object3D, t: number, line: number, beat: string | null) => void): void;
}

/** Where the ground ends at the back for sets with water behind (undefined: the ground runs on). */
export function groundBack(bg: string, place = ''): number | undefined {
  // A bridge or a flyover ends at its own parapet; the border post stands on plain ground.
  if (bg === 'roadblock') return /border/i.test(place) ? undefined : -9.1;
  return bg === 'bridge' ? -11 : bg === 'jetty' || bg === 'riverbank' ? -13 : bg === 'beach' ? -11.6 : bg === 'villa' ? -26 : bg === 'headland' ? -34 : undefined;
}

export function groundColour(bg: string, region: Region | undefined): string {
  if (bg === 'church' || bg === 'jetty') return '#735c49';
  if (bg === 'villa') return '#85694c';
  if (bg === 'roadblock' && region !== 'coast') return '#77736a';
  if (bg === 'beach') return '#c2ad82';
  if (bg === 'headland') return '#6a6548';
  if (bg === 'riverbank') return '#75654a';
  if (bg === 'ghat') return '#4a5a3a';
  if (bg === 'camp' || bg === 'dawn') return '#4a4434';
  if (region === 'coast') return '#735c49';
  if (region === 'deccan') return '#5a5040';
  if (region === 'ghat') return '#4f5a3a';
  return '#6b5d44';
}

/** A tree that fits the region: palms on the coast, dry babul on the Deccan, deep green in the ghats. */
export function regionTree(b: GeoBuilder, rng: Rng, region: Region | undefined, x: number, z: number, s = 1): void {
  if (region === 'coast') {
    palm(b, rng, x, z, rng.range(-0.25, 0.25));
  } else if (region === 'deccan') {
    canopyTree(b, rng, ['#5a6a2e', '#6a7034', '#4f5e2a'], '#4a3a2a', x, z, rng.chance(0.5) ? 1 : -1, 0.75 * s);
  } else if (region === 'ghat') {
    // Hill pines, with the odd broadleaf among them.
    if (rng.chance(0.65)) conePine(b, rng, x, 0, z, rng.range(1.6, 2.4) * s, rng.chance(0.25) ? PINE_LIME : PINE_DEEP);
    else canopyTree(b, rng, ['#1f5a2a', '#24622e', '#2a6a30'], '#3a2e22', x, z, rng.chance(0.5) ? 1 : -1, 1.1 * s);
  } else {
    canopyTree(b, rng, ['#2f6b34', '#3f7a3a'], '#4a3626', x, z, rng.chance(0.5) ? 1 : -1, 0.9 * s);
  }
}

/** A gable: a triangular prism `w` wide, `h` tall and `d` deep, its base at y. */
export function gable(b: GeoBuilder, w: number, h: number, d: number, x: number, y: number, z: number, col: string, ry = 0): void {
  const g = new THREE.CylinderGeometry(1, 1, d, 3).rotateX(-Math.PI / 2);
  g.scale(w / 1.732, h / 1.5, 1);
  g.translate(0, h / 3, 0);
  b.add(g, col, x, y, z, 0, ry, 0);
}

/** A sloped tin roof over a box w × d, ridge along x, its eaves at y. */
export function tinRoof(b: GeoBuilder, w: number, d: number, x: number, y: number, z: number, col: string, pitch = 0.22): void {
  const half = d / 2 + 0.3;
  const run = half / Math.cos(pitch);
  const was = b.surface;
  b.surface = Surf.Metal;
  for (const s of [-1, 1]) b.box(w + 0.6, 0.08, run, x, y + Math.sin(pitch) * half / 2, z + (s * half) / 2, col, -s * pitch, 0, 0);
  b.surface = was;
}

/** A rolling shutter: grey slats, `open` (0..1) rolled up into the box at the top. */
function shutter(b: GeoBuilder, w: number, h: number, x: number, y0: number, z: number, open: number, col = '#8a8f96'): void {
  // Rolled up from the bottom: a dark gap below, the slats above it.
  const gap = h * open;
  if (gap > 0) b.box(w, gap, 0.04, x, y0 + gap / 2, z - 0.2, '#14151a');
  if (h - gap > 0.05) {
    const was = b.surface;
    b.surface = Surf.Metal;
    b.box(w, h - gap, 0.05, x, y0 + gap + (h - gap) / 2, z, col);
    b.surface = was;
    for (let y = y0 + gap + 0.15; y < y0 + h; y += 0.2) b.box(w, 0.025, 0.07, x, y, z + 0.01, '#6f747a');
  }
  b.box(w + 0.2, 0.35, 0.35, x, y0 + h + 0.15, z - 0.05, '#5a5e66');
}

/** Electricity poles every 14 m along a line, with sagging wires. */
export function poles(b: GeoBuilder, z: number, x0 = -42, x1 = 42): void {
  for (let x = x0; x <= x1; x += 14) {
    b.box(0.22, 8, 0.22, x, 4, z, '#6f6a62');
    b.box(1.6, 0.14, 0.14, x, 7.6, z, '#5a5650');
    if (x + 14 > x1) continue;
    for (const dz of [-0.6, 0, 0.6]) {
      for (let i = 0; i < 6; i++) {
        const t0 = i / 6;
        const t1 = (i + 1) / 6;
        const ya = 7.6 - 0.9 * 4 * t0 * (1 - t0);
        const yb = 7.6 - 0.9 * 4 * t1 * (1 - t1);
        const len = Math.hypot(14 / 6, yb - ya);
        b.box(len, 0.03, 0.03, x + 14 * (t0 + t1) / 2, (ya + yb) / 2, z + dz * 0.3, '#1c1c1f', 0, 0, Math.atan2(yb - ya, 14 / 6));
      }
    }
  }
}

/** Bhiwandi: a row of warehouse godowns, shutters half up, sacks spilled, Anwar's truck on three wheels. */
function godown(k: SetKit): void {
  const { b, glow, rng, dark } = k;
  for (const [x, open] of [[-15, 0], [0, 0.55], [15, 0.15]] as Array<[number, number]>) {
    const z = -17;
    k.hold(x, z, 6.4, 4.4, 'godown');
    b.surface = Surf.Concrete;
    b.box(12, 5.4, 8, x, 2.7, z, x === 0 ? '#c4b49a' : '#b8a88a');
    // Loading dock along the front.
    b.box(12, 0.9, 1.6, x, 0.45, z + 4.8, '#9a9488');
    b.surface = Surf.Generic;
    tinRoof(b, 12, 8, x, 5.4, z, x === 15 ? '#9a6a4a' : '#8a8f96');
    gable(b, 12, 1.2, 0.2, x, 5.4, z + 4.05, '#a89878');
    for (const sx of [-3, 3]) shutter(b, 4.2, 3.6, x + sx, 0.9, z + 4.05, sx < 0 ? open : open * 0.4);
    // Stencilled godown number board.
    b.box(3.6, 0.7, 0.06, x, 5.0, z + 4.07, '#2a3a5a');
    if (dark) {
      glow.box(0.6, 0.18, 0.3, x, 4.75, z + 4.25, '#ffcf8a');
      k.lamp(x, 4.4, z + 5.6, '#ffc070', 14);
    }
  }
  k.sign({ title: 'SHREE GANESH WAREHOUSING', sub: 'Godown No. 7 · Loading 24 hrs', bg: '#2a3a5a', fg: '#f4f0e6', w: 3.5, h: 0.62, x: 0, y: 5.0, z: -12.88 });
  // Sacks spilled off the dock, drums, pallets.
  b.surface = Surf.Fabric;
  for (let i = 0; i < 16; i++) {
    const x = rng.range(-6, 7);
    const z = rng.range(-11.6, -10.2);
    b.rbox(0.9, 0.42, 0.55, x, 0.21 + (i % 3 === 0 ? 0.42 : 0), z, i % 4 ? '#b09a6a' : '#c8b484', 0.15, 1, 0, rng.range(-0.5, 0.5), 0);
  }
  b.surface = Surf.Generic;
  for (let i = 0; i < 4; i++) b.cylinder(0.3, 0.9, -9 + i * 0.7, 0.45, -11.2 + (i % 2) * 0.6, i % 2 ? '#2f5fa8' : '#3a6ab8', 10);
  for (let i = 0; i < 3; i++) b.box(1.2, 0.14, 1, 9 + i * 0.3, 0.07 + i * 0.14, -11, '#9a7a4a');
  // Anwar's truck pulled over, a wheel off and the jack under it.
  const truck = k.park(9, -6.3, { style: 'truck', pose: 'parked', yaw: -Math.PI / 2 + 0.06, door: 1, night: dark, paint: '#d8732a' }, 71);
  if (truck) {
    // The burst one lies in the road beside a red toolbox.
    b.surface = Surf.None;
    b.add(new THREE.TorusGeometry(0.33, 0.13, 10, 24).rotateX(Math.PI / 2), '#1c1c1e', truck.x - 1.2, 0.13, truck.z + 2.0);
    b.cylinder(0.23, 0.12, truck.x - 1.2, 0.13, truck.z + 2.0, '#7d8288', 16);
    b.rbox(0.46, 0.2, 0.22, truck.x - 2.05, 0.1, truck.z + 1.85, '#b8281f', 0.03, 1, 0, 0.4, 0);
    b.tube([[truck.x - 2.17, 0.2, truck.z + 1.9], [truck.x - 2.12, 0.27, truck.z + 1.88], [truck.x - 1.98, 0.27, truck.z + 1.82], [truck.x - 1.93, 0.2, truck.z + 1.8]], 0.012, '#26282b', 0.2, 5);
    b.surface = Surf.Generic;
  }
  poles(b, -10.4, -28, 28);
  regionTree(b, rng, 'deccan', -24, -9);
  regionTree(b, rng, 'deccan', 24, -10);
}

/** Malegaon: a two-storey clinic with a red cross, an ambulance, a triage tent and stretchers. */
/** S.O.S. in the light of a torch, in units of 0.2 s: on, off, on, off. The last gap is the wait before it starts again. */
const SOS = [1, 1, 1, 1, 1, 3, 3, 1, 3, 1, 3, 3, 1, 1, 1, 1, 1, 8];
const SOS_ALL = SOS.reduce((a, v) => a + v, 0);
export function sosLit(t: number): boolean {
  let u = (t / 0.2) % SOS_ALL;
  for (const [i, v] of SOS.entries()) {
    if (u < v) return i % 2 === 0;
    u -= v;
  }
  return false;
}

/** The one window of the hospital with somebody at it: a torch, and a walkie-talkie on a long bandage. */
function signalWindow(k: SetKit): void {
  const [x, y, z] = [-2, 5.3, -12.93];
  // The street's own faint light on the wall under it, or there is no wall to see.
  k.lamp(x + 1.6, 3.4, z + 4.6, '#7f95bc', 20);
  // The sash is up: the dark of the ward, and a hand's breadth of curtain.
  k.b.box(1.12, 0.62, 0.05, x, y - 0.3, z + 0.02, '#07090c');
  k.b.box(1.24, 0.07, 0.14, x, y - 0.66, z + 0.04, '#d8d2c4');
  k.live((_b, glow) => {
    glow.add(new THREE.CircleGeometry(0.1, 18), '#fffbe8', x + 0.1, y - 0.28, z + 0.12);
    // Its light on the dark of the room, fading out from it.
    const round = new THREE.RingGeometry(0.09, 0.3, 28, 7).toNonIndexed();
    const at = round.getAttribute('position');
    const [near, far, c] = [new THREE.Color('#d8caa0'), new THREE.Color('#07090c'), new THREE.Color()];
    const cols = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) c.copy(far).lerp(near, Math.max(0, 1 - (Math.hypot(at.getX(i), at.getY(i)) - 0.09) / 0.21) ** 2).toArray(cols, i * 3);
    round.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    glow.addPainted(round.translate(x + 0.1, y - 0.28, z + 0.1));
  }, (o, t) => (o.visible = sosLit(t)));
  k.live((b) => {
    b.surface = Surf.None;
    // The bandage, from the sill down to the handset; it is hung from its top, so it swings from there.
    b.rbox(0.05, 3.5, 0.008, 0, -1.75, 0, '#ece6d6', 0.002, 1);
    for (let i = 0; i < 6; i++) b.box(0.054, 0.012, 0.012, 0, -0.35 - i * 0.55, 0, '#cfc6b0');
    b.rbox(0.075, 0.17, 0.045, 0, -3.58, 0.012, '#26292e', 0.014, 2);
    b.cylinder(0.009, 0.12, 0.024, -3.44, 0.012, '#141518', 8);
    b.box(0.045, 0.05, 0.004, 0, -3.6, 0.036, '#3c424a');
    b.ellipsoid(0.008, 0.008, 0.006, -0.02, -3.52, 0.037, '#d8342a', 8);
  }, (o, t, line, beat) => {
    // It comes down on its own line, knocks against the wall, and then Raj has it.
    o.visible = beat === 'bandage';
    const down = Math.min(1, line / 2.6);
    const e = 1 - (1 - down) ** 2;
    o.position.set(x - 0.32, y - 0.6 + (1 - e) * 2.9, z + 0.12);
    const knock = Math.abs(Math.sin(t * 3.4)) * (0.05 + 0.05 * e);
    o.rotation.set(-knock * 0.5, 0, Math.sin(t * 1.7) * 0.05 * e);
  });
}

/** After the ward: the cot by the ambulance, and the four of them in it. */
function nursery(k: SetKit): void {
  const { b } = k;
  const [x, z] = [2.35, 1.85];
  b.surface = Surf.None;
  // A steel hospital cot on castors with a clear crib on top.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.cylinder(0.014, 0.7, x + sx * 0.42, 0.42, z + sz * 0.24, '#b8bec4', 10);
    b.ellipsoid(0.035, 0.035, 0.02, x + sx * 0.42, 0.036, z + sz * 0.24, '#26282c', 10);
  }
  b.rbox(0.92, 0.03, 0.54, x, 0.36, z, '#c8ccd0', 0.012, 1);
  b.rbox(0.96, 0.05, 0.58, x, 0.74, z, '#e8ecee', 0.02, 2);
  b.rbox(0.9, 0.05, 0.52, x, 0.78, z, '#f4f2ec', 0.024, 2);
  for (const s of [-1, 1]) {
    b.rbox(0.96, 0.15, 0.014, x, 0.84, z + s * 0.285, '#bcd0d6', 0.006, 1);
    b.rbox(0.014, 0.15, 0.56, x + s * 0.475, 0.84, z, '#bcd0d6', 0.006, 1);
  }
  // Side by side like loaves: four rolls of flannel, four faces, four caps.
  for (const [i, [wrap, cap]] of ([['#f0b8c0', '#f4e6d0'], ['#a8cde0', '#e8c060'], ['#f2e2b0', '#d87a6a'], ['#b8dcc0', '#8ab0d8']] as const).entries()) {
    const cx = x - 0.32 + i * 0.213;
    b.surface = Surf.Fabric;
    b.ellipsoid(0.092, 0.075, 0.18, cx, 0.86, z + 0.05, wrap, 14);
    b.ellipsoid(0.072, 0.066, 0.075, cx, 0.875, z - 0.155, cap, 14);
    b.surface = Surf.None;
    b.ellipsoid(0.055, 0.05, 0.05, cx, 0.892, z - 0.125, i % 2 ? '#a06a4a' : '#b47c58', 14);
    for (const e of [-1, 1]) b.ellipsoid(0.01, 0.0025, 0.004, cx + e * 0.02, 0.934, z - 0.115, '#3a2418', 6);
    b.ellipsoid(0.012, 0.004, 0.005, cx, 0.9335, z - 0.09, '#8a4a40', 6);
  }
  b.surface = Surf.Generic;
}

/** Old window glass, dark at the foot and with the sky in it higher up. */
function oldGlass(b: GeoBuilder, w: number, h: number, x: number, y: number, z: number, low: string, high: string): void {
  const g = new THREE.PlaneGeometry(w, h, 3, 5).toNonIndexed();
  const at = g.getAttribute('position');
  const [lo, hi, c] = [new THREE.Color(low), new THREE.Color(high), new THREE.Color()];
  const cols = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) {
    const v = at.getY(i) / h + 0.5 + (at.getX(i) / w) * 0.28;
    c.copy(lo).lerp(hi, Math.min(1, Math.max(0, v)) ** 1.6).toArray(cols, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const was = b.surface;
  b.surface = Surf.None;
  b.addPainted(g.translate(x, y, z));
  b.surface = was;
}

/**
 * A ward window on a wall that faces +z at `z`: two sashes with a light over them in a painted frame, a
 * sill, and a concrete sunshade. `how` is what is behind it: a dark room, a drawn curtain, a lit room, a
 * pane gone, or nothing yet (its own maker puts that in).
 */
function wardWindow(b: GeoBuilder, glow: GeoBuilder, x: number, y: number, z: number, how: 'dark' | 'curtain' | 'lit' | 'broken' | 'open', night: boolean): void {
  const [w, h, frame] = [1.14, 1.24, '#5f8a86'];
  b.surface = Surf.Concrete;
  b.box(w + 0.5, 0.09, 0.52, x, y + h / 2 + 0.2, z + 0.25, '#d5cdbc', 0.05);
  b.box(w + 0.26, 0.08, 0.16, x, y - h / 2 - 0.08, z + 0.07, '#d8d2c4');
  b.surface = Surf.None;
  if (how === 'lit') glow.box(w, h, 0.02, x, y, z + 0.01, '#f2cf8c');
  else if (night) oldGlass(b, w, h, x, y, z + 0.022, '#0b0f15', '#33445a');
  else oldGlass(b, w, h, x, y, z + 0.022, '#26333d', '#8fa9b6');
  if (how === 'curtain' || how === 'lit') {
    // Drawn half across, in folds, on a wire that sags.
    const side = Math.sin(x * 5 + y) > 0 ? 1 : -1;
    for (let i = 0; i < 6; i++) b.add(new THREE.CylinderGeometry(0.045, 0.055, h * 0.94, 7, 1).scale(1, 1, 0.32), i % 2 ? '#8a9c8c' : '#7a8c7e', x + side * (w / 2 - 0.06 - i * 0.085), y, z + 0.034);
  }
  if (how === 'broken') {
    // One pane out: black, with teeth of it left in the putty.
    b.box(w / 2 - 0.05, h * 0.56, 0.006, x + w / 4, y - h * 0.18, z + 0.03, '#06080b');
    for (const [dx, dy, s, r] of [[0.08, -0.42, 0.13, 0.3], [0.24, -0.44, 0.17, -0.2], [0.42, -0.4, 0.12, 0.5], [0.49, -0.12, 0.1, 1.5], [0.12, 0.08, 0.09, 3.2]] as const) b.add(new THREE.CircleGeometry(s, 3), night ? '#4c6070' : '#a8bcc6', x + dx, y + dy, z + 0.036, 0, 0, r + 1.57);
  }
  // Stiles, rails, the meeting stiles and the rail under the fanlight.
  for (const [bw, bh, bx, by] of [[0.075, h + 0.12, -w / 2 - 0.015, 0], [0.075, h + 0.12, w / 2 + 0.015, 0], [w + 0.1, 0.075, 0, h / 2 + 0.02], [w + 0.1, 0.075, 0, -h / 2 - 0.02], [0.07, h, 0, 0], [w, 0.055, 0, h * 0.2]] as const) {
    if (how === 'open' && bh === h) continue;
    b.rbox(bw, bh, 0.07, x + bx, y + by, z + 0.045, frame, 0.012, 1);
  }
  b.surface = Surf.Generic;
}

function clinic(k: SetKit): void {
  const { b, glow, rng, dark } = k;
  const x = 4;
  const z = -17;
  // The big hospital of the first night has no power at all: one torch, in one window.
  const civil = /hospital/i.test(k.place ?? '');
  k.hold(x, z, 8, 4.5, 'clinic');
  b.surface = Surf.Concrete;
  b.box(15, 7.2, 8, x, 3.6, z, '#ece6d8');
  b.box(15.4, 0.4, 8.4, x, 7.3, z, '#cfc8b6');
  b.box(15.2, 0.25, 0.3, x, 3.6, z + 4.05, '#2f8a8a');
  b.surface = Surf.Generic;
  // Two rows of windows, a few lit after dark.
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 6; i++) {
      const wx = x - 6 + i * 2.4;
      // (The door is under one pair of them, the cross on the wall over the last.)
      if ((row === 0 && Math.abs(wx - x) < 1.6) || (row === 1 && i === 5)) continue;
      const wy = 1.9 + row * 3.4;
      const lit = dark && !civil && (i + row) % 3 === 1;
      const torch = civil && !k.after && row === 1 && i === 0;
      wardWindow(b, glow, wx, wy, z + 4, torch ? 'open' : lit ? 'lit' : (i * 2 + row) % 5 === 1 ? 'broken' : (i + row * 2) % 3 === 0 ? 'curtain' : 'dark', dark);
    }
  }
  // A plinth, rainwater pipes from the parapet, and an air conditioner that drips.
  b.surface = Surf.Concrete;
  b.box(15.16, 0.55, 8.16, x, 0.27, z, '#a9a292');
  b.surface = Surf.None;
  for (const px of [-4.75, 4.72]) {
    b.cylinder(0.06, 7.1, x + px, 3.55, z + 4.1, '#c4bcaa', 10);
    for (const py of [1.4, 3.2, 5.2, 6.7]) b.box(0.18, 0.05, 0.1, x + px, py, z + 4.06, '#9a9282');
  }
  b.rbox(0.86, 0.56, 0.34, x + 3.6, 3.0, z + 4.2, '#dcd8cc', 0.03, 1);
  b.add(new THREE.CylinderGeometry(0.21, 0.21, 0.02, 20).rotateX(Math.PI / 2), '#3a3e42', x + 3.48, 3.0, z + 4.375);
  for (let i = 0; i < 4; i++) b.box(0.4, 0.012, 0.012, x + 3.48, 2.88 + i * 0.08, z + 4.39, '#dcd8cc');
  b.surface = Surf.Generic;
  // Porch over the door, on two pillars, and the door.
  b.box(4, 0.25, 2.4, x, 3.1, z + 5.1, '#d8d2c4');
  for (const s of [-1, 1]) b.box(0.25, 3, 0.25, x + s * 1.8, 1.5, z + 6.1, '#e8e4da');
  const power = dark && !civil;
  (power ? glow : b).box(1.8, 2.4, 0.06, x, 1.2, z + 4.06, power ? '#d8f0ff' : civil ? '#07090c' : '#3a4a52');
  // Two swing doors in a painted frame, one of them left standing open.
  b.surface = Surf.None;
  for (const s of [-1, 1]) b.rbox(0.1, 2.5, 0.12, x + s * 0.95, 1.25, z + 4.12, '#5f8a86', 0.014, 1);
  b.rbox(2, 0.1, 0.12, x, 2.46, z + 4.12, '#5f8a86', 0.014, 1);
  for (const [s, open] of [[-1, 0], [1, 1.25]] as const) {
    against(k, x + s * 0.9, z + 4.13, s * open, (q) => {
      q.b.surface = Surf.None;
      const mid = -s * 0.44;
      for (const [w, h, dx, y] of [[0.86, 1.0, 0, 0.52], [0.86, 0.16, 0, 2.3], [0.13, 1.3, -0.365, 1.6], [0.13, 1.3, 0.365, 1.6]] as const) q.b.rbox(w, h, 0.05, mid + dx, y, 0, '#6f9a94', 0.01, 1);
      q.b.rbox(0.62, 0.3, 0.056, mid, 0.3, 0, '#b8bcb8', 0.006, 1);
      oldGlass(q.b, 0.62, 1.22, mid, 1.61, 0.004, dark ? '#0b0f15' : '#26333d', dark ? '#3a4c62' : '#9ab2be');
      q.b.tube([[mid - s * 0.34, 0.98, 0.03], [mid - s * 0.34, 1.02, 0.075], [mid - s * 0.34, 1.32, 0.075], [mid - s * 0.34, 1.36, 0.03]], 0.014, '#c9ccd0', 0.2, 6);
    });
  }
  b.surface = Surf.Generic;
  // The red cross on the roof edge, lit after dark.
  const cross = power ? glow : b;
  cross.box(1.6, 0.5, 0.12, x + 6.15, 5.6, z + 4.12, '#e02a2a');
  cross.box(0.5, 1.6, 0.12, x + 6.15, 5.6, z + 4.12, '#e02a2a');
  b.box(2.2, 2.2, 0.08, x + 6.15, 5.6, z + 4.06, '#f4f2ee');
  if (power) {
    k.lamp(x, 3, z + 6.5, '#e8f4ff', 18);
    k.halo(x + 6.15, 5.6, z + 4.3, 1.6, '#ff3a3a');
  }
  if (civil) (k.after ? nursery : signalWindow)(k);
  k.sign({ title: civil ? k.place!.replace(/ hospital/i, ' CIVIL HOSPITAL').toUpperCase() : 'CITY GENERAL CLINIC', sub: civil ? 'Casualty · Maternity · 24 hours' : 'OPD · Casualty · 24 hours', bg: '#f4f2ee', fg: '#1f6a6a', w: 5, h: 0.86, x: x - 1.95, y: 6.68, z: z + 4.1 });
  // Ambulance, its beacon still turning.
  // (Where Tanvi can see it from under the window, on the first night.)
  const near = civil && !k.after;
  const amb = k.park(near ? 9.2 : 10.5, near ? -9.4 : -6.2, { style: 'van', pose: 'parked', yaw: Math.PI / 2 - (near ? -0.12 : 0.1), door: -1, night: dark, paint: '#f4f2ee' }, 11);
  if (amb) {
    glow.rbox(0.5, 0.18, 0.28, amb.x, 2.55, amb.z, '#4a8aff', 0.05);
    k.halo(amb.x, 2.6, amb.z, 0.9, '#4a8aff', 0.6);
    if (dark) k.lamp(amb.x, 3, amb.z, '#4a8aff', 10);
  }
  // Triage tent across the road, stretchers, an IV stand and boxes of supplies.
  k.hold(-14, -13.5, 3.4, 2.6, 'tent');
  b.surface = Surf.Fabric;
  gable(b, 6, 2.6, 4.6, -14, 0, -13.5, '#e8e4da');
  b.surface = Surf.Generic;
  b.box(0.9, 0.9, 0.04, -14, 1.2, -11.18, '#e02a2a');
  b.box(0.3, 0.9, 0.05, -14, 1.2, -11.17, '#f4f2ee');
  b.box(0.9, 0.3, 0.05, -14, 1.2, -11.17, '#f4f2ee');
  for (let i = 0; i < 2; i++) {
    const sx = -9.5 + i * 2.6;
    b.box(0.7, 0.08, 2, sx, 0.55, -10.6, '#2f8a8a');
    for (const [dx, dz] of [[-0.3, -0.9], [0.3, -0.9], [-0.3, 0.9], [0.3, 0.9]]) b.box(0.05, 0.55, 0.05, sx + dx!, 0.27, -10.6 + dz!, '#9a9a9a');
    b.box(0.6, 0.1, 0.3, sx, 0.64, -11.4, '#f4f2ee');
  }
  b.box(0.04, 1.8, 0.04, -6.8, 0.9, -10.2, '#bfc4c8');
  b.box(0.5, 0.04, 0.04, -6.8, 1.8, -10.2, '#bfc4c8');
  (dark ? glow : b).box(0.14, 0.24, 0.08, -6.6, 1.6, -10.2, '#cfe8f0');
  for (let i = 0; i < 6; i++) b.box(0.6, 0.4, 0.5, -17.5 + (i % 3) * 0.65, 0.2 + Math.floor(i / 3) * 0.4, -10.8, i % 2 ? '#d8c8a0' : '#c4b48a');
  poles(b, -10.4, civil ? -35 : -28, 28);
  canopyTree(b, rng, ['#2f6b34', '#3f7a3a'], '#4a3626', -22, -16, 1, 1);
  if (!civil) shrub(b, rng, x - 7.5, -12, 1, dark ? glow : undefined);
}

/** Panvel: under the flyover, a highway gantry, Pinto's car on the hard shoulder, hazards blinking. */
function flyover(k: SetKit): void {
  const { b, glow, rng, dark } = k;
  const z = -15;
  const deck = 6.2;
  b.surface = Surf.Concrete;
  b.box(200, 1, 9, 0, deck, z, '#a8a49a');
  b.box(200, 0.9, 0.3, 0, deck + 0.9, z + 4.4, '#bdb8ac');
  b.box(200, 0.9, 0.3, 0, deck + 0.9, z - 4.4, '#bdb8ac');
  for (let x = -54; x <= 54; x += 18) {
    k.hold(x, z, 1.2, 1.6, 'pillar');
    b.box(1.6, deck - 0.5, 2.4, x, (deck - 0.5) / 2, z, '#b2ada0');
    b.box(3.2, 0.7, 3.4, x, deck - 0.8, z, '#a09a8c');
  }
  // Lamps fixed under the deck light the pillars at night.
  if (dark) {
    for (let x = -27; x <= 27; x += 18) glow.box(1.2, 0.06, 0.3, x, deck - 0.53, z + 3.6, '#ffcf8a');
    k.lamp(-9, deck - 1, z + 3, '#ffc070', 26);
    k.lamp(9, deck - 1, z + 3, '#ffc070', 26);
  }
  b.surface = Surf.Generic;
  // Posters and paint on the pillars, a streetlight on the deck every other bay.
  const posters = ['#d8432f', '#2e6fb7', '#f2c230', '#2f9e74'];
  for (let x = -36; x <= 36; x += 18) {
    b.box(1.2, 1.4, 0.04, x, 2.2, z + 1.22, posters[Math.abs(x / 18) % 4]!);
    b.box(1.0, 0.5, 0.04, x + 0.1, 3.3, z + 1.22, '#e8e4da');
  }
  for (let x = -45; x <= 45; x += 18) {
    b.box(0.15, 3.5, 0.15, x, deck + 2.2, z + 4.1, '#6f747a');
    b.box(1.4, 0.12, 0.25, x, deck + 3.9, z + 3.6, '#6f747a');
    if (dark) glow.box(0.6, 0.08, 0.2, x, deck + 3.82, z + 3.3, '#ffcf8a');
  }
  // A gantry over the road ahead: the board for the expressway.
  const gx = 17;
  for (const gz of [0.6, -8.6]) b.box(0.35, 6.4, 0.35, gx, 3.2, gz, '#7a7e84');
  b.box(0.3, 0.4, 9.6, gx, 6.4, -4, '#7a7e84');
  b.box(0.12, 2.2, 6.4, gx - 0.2, 5.1, -4, '#1f6a3a');
  k.sign({ title: 'PANVEL ↑', sub: 'Pune · Goa · JNPT', bg: '#1f6a3a', fg: '#ffffff', w: 6.2, h: 2.0, x: gx - 0.28, y: 5.1, z: -4, ry: -Math.PI / 2 });
  // Pinto's car, hazards on, a bag on the roof.
  const car = k.park(8.5, -2.7, { style: 'hatch', pose: 'parked', yaw: Math.PI / 2 + 0.05, door: -1, night: dark, paint: '#9aa6b4' }, 23);
  if (car) {
    for (const dx of [-1.8, 1.8]) {
      for (const dz of [-0.7, 0.7]) {
        glow.box(0.12, 0.1, 0.2, car.x + dx, 0.75, car.z + dz, '#ffa020');
        k.halo(car.x + dx, 0.75, car.z + dz, 0.35, '#ffa020', 0.8);
      }
    }
    if (dark) k.lamp(car.x, 1.2, car.z + 1.4, '#ffa020', 6);
    b.rbox(0.7, 0.35, 0.45, car.x, 1.55, car.z, '#3a5a8a', 0.1);
  }
  // Traffic cones and a dropped divider.
  for (let i = 0; i < 5; i++) {
    const cx = 2 + i * 1.6;
    b.cylinder(0.18, 0.6, cx, 0.3, -0.9, '#f06a1a', 8, 0.03);
    b.box(0.3, 0.06, 0.04, cx, 0.36, -0.9, '#f4f2ee');
  }
  for (let x = -40; x <= 40; x += 2.2) if (Math.abs(x - 5) > 6) b.box(2, 0.6, 0.3, x, 0.3, -8.4, x % 4.4 === 0 ? '#e8e4da' : '#c8281f');
  regionTree(b, rng, 'city', -22, -9.5);
  regionTree(b, rng, 'city', 26, -10);
}

/** Pune: an army checkpost at the river bridge: sandbags, a watch hut, the boom up, the flag. */
function bridge(k: SetKit): void {
  const { b, glow, rng, dark } = k;
  k.water(-11, -90, -1.4, '#3a5a5a');
  // The bank, stone and scrub, dropping to the water.
  b.surface = Surf.Rock;
  b.box(200, 1.6, 2, 0, -0.7, -11.5, '#6a6458', 0.55, 0, 0);
  b.surface = Surf.Generic;
  // The bridge itself, running off across the river on the right.
  const bx = 18;
  b.surface = Surf.Asphalt;
  b.box(8, 0.5, 70, bx, -0.25, -44, '#3a3b40');
  b.surface = Surf.Concrete;
  for (let z = -16; z >= -76; z -= 12) b.box(2, 6, 2, bx, -4, z, '#9a958a');
  b.surface = Surf.Generic;
  for (const s of [-1, 1]) {
    b.box(0.2, 0.2, 70, bx + s * 3.9, 1.2, -44, '#c8c2b4');
    for (let z = -9; z >= -79; z -= 2.5) b.box(0.15, 1.2, 0.15, bx + s * 3.9, 0.6, z, '#c8c2b4');
  }
  // The checkpost: a sandbag bunker, a watch hut with a tin roof, the boom.
  b.surface = Surf.Fabric;
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.1 + (i / 8) * 0.8);
      b.rbox(0.9, 0.35, 0.5, -3 + Math.cos(a) * 1.8, 0.18 + r * 0.35, -9.6 - Math.sin(a) * 1.1, r % 2 ? '#8a7a5a' : '#9a8a64', 0.12, 1, 0, -a + Math.PI / 2, 0);
    }
  }
  b.surface = Surf.Generic;
  k.hold(-3, -10.2, 2.2, 1.4, 'bunker');
  k.hold(8, -10.2, 1.4, 1.2, 'hut');
  b.box(2.4, 2.4, 2, 8, 1.2, -10.2, '#6a7a52');
  b.box(1.2, 0.8, 0.06, 8, 1.6, -9.18, dark ? '#ffd890' : '#1c2028');
  if (dark) {
    glow.box(1.1, 0.7, 0.06, 8, 1.6, -9.14, '#ffd890');
    k.halo(8, 1.6, -9, 0.9, '#ffd890', 0.2);
  }
  tinRoof(b, 2.4, 2, 8, 2.4, -10.2, '#6f747a', 0.15);
  // Boom barrier, raised: red and white stripes.
  b.box(0.5, 1.1, 0.5, 13.5, 0.55, -8.6, '#3a3e44');
  for (let i = 0; i < 8; i++) b.box(0.12, 0.8, 0.12, 13.5 + Math.sin(1.2) * (0.4 + i * 0.8), 1.1 + Math.cos(1.2) * (0.4 + i * 0.8), -8.6, i % 2 ? '#f4f2ee' : '#d8282a', 0, 0, -1.2);
  // Painted tyres along the verge and coils of wire.
  for (let i = 0; i < 7; i++) b.cylinder(0.4, 0.3, -14 + i * 1.2, 0.15, -9.5, i % 2 ? '#f4f2ee' : '#1c1c1e', 10);
  for (let i = 0; i < 10; i++) b.add(new THREE.TorusGeometry(0.42, 0.025, 4, 12), '#9a9ea4', -24 + i * 0.55, 0.42, -10.6, 0, Math.PI / 2 + 0.25, 0);
  // The flag on its mast.
  b.box(0.08, 7, 0.08, 4, 3.5, -10.8, '#c8c2b4');
  for (const [y, c] of [[6.6, '#f08a2a'], [6.3, '#f4f2ee'], [6.0, '#2a8a3a']] as Array<[number, string]>) b.box(1.4, 0.3, 0.02, 4.75, y, -10.8, c);
  b.cylinder(0.08, 0.025, 4.75, 6.3, -10.78, '#1f3a8a', 10);
  k.sign({ title: 'HALT · ARMY CHECK POST', sub: 'Show your identity card', bg: '#e8d24a', fg: '#1c2028', w: 2.6, h: 0.9, x: 11.2, y: 1.6, z: -8.3 });
  b.box(0.1, 1.2, 0.1, 10.1, 0.6, -8.35, '#5a5e66');
  b.box(0.1, 1.2, 0.1, 12.3, 0.6, -8.35, '#5a5e66');
  // An army truck left at the post.
  k.park(-14, -6.4, { style: 'truck', pose: 'parked', yaw: Math.PI / 2, door: 1, night: dark, paint: '#4a5a3a' }, 41);
  if (dark) k.lamp(8, 3.2, -8.5, '#ffd890', 16);
  regionTree(b, rng, 'deccan', -26, -10);
  regionTree(b, rng, 'deccan', 30, -9);
}

/** A net hung out to dry between two poles: open mesh, slack in the middle, floats along the top rope. */
export function fishNet(b: GeoBuilder, x0: number, x1: number, y1: number, y0: number, z: number, col: string, seed: number): void {
  const [nx, ny] = [17, 9];
  const at = (u: number, v: number): [number, number, number] => {
    const sag = Math.sin(u * Math.PI);
    return [x0 + (x1 - x0) * u, y1 + (y0 - y1) * v - sag * (0.16 + v * 0.1), z + Math.sin(u * 9 + seed + v * 2) * 0.05 * v + sag * v * 0.1];
  };
  const cord = (p: [number, number, number], q: [number, number, number], w: number, c: string): void => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    b.box(len, w, w * 0.5, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, c, 0, 0, Math.atan2(q[1] - p[1], q[0] - p[0]));
  };
  // Diamonds: from every knot a cord up and a cord down to the next column's knots.
  for (let i = 0; i < nx; i++) for (let j = i % 2; j <= ny; j += 2) for (const d of [-1, 1]) {
    if (j + d >= 0 && j + d <= ny) cord(at(i / nx, j / ny), at((i + 1) / nx, (j + d) / ny), 0.013, col);
  }
  for (let i = 0; i < 8; i++) {
    cord(at(i / 8, 0), at((i + 1) / 8, 0), 0.028, '#c8b890');
    const [fx, fy, fz] = at((i + 0.5) / 8, 0);
    b.ellipsoid(0.055, 0.04, 0.04, fx, fy + 0.02, fz, i % 2 ? '#d8582e' : '#e8e0cc', 7);
  }
}

/** Pen: the fishing creek. Koli huts with clay tiles, boats pulled up, nets drying, a jetty. */
function jetty(k: SetKit): void {
  const { b, glow, rng, dark } = k;
  k.water(-13, -90, -0.6, '#2e5a62');
  // Mud flat and a strip of sand along the creek.
  b.surface = Surf.Sand;
  b.box(200, 0.6, 3.4, 0, -0.56, -14.4, '#8a7a5a', -0.18, 0, 0);
  b.surface = Surf.Generic;
  // Huts on the left, each with a sloping clay-tile roof and a blue door.
  const huts: Array<[number, string]> = [[-24, '#d8c8a8'], [-17, '#c8d4d0'], [-10, '#e0c4a0']];
  for (const [hx, wall] of huts) {
    k.hold(hx, -10.4, 2.8, 1.8, 'hut');
    b.box(5, 2.6, 3.2, hx, 1.3, -10.4, wall);
    b.box(1, 1.8, 0.06, hx + 1.2, 0.9, -8.78, '#2e6fb7');
    b.box(0.8, 0.7, 0.06, hx - 1.2, 1.5, -8.78, dark ? '#ffcf8a' : '#2a2a2e');
    if (dark) {
      glow.box(0.7, 0.6, 0.06, hx - 1.2, 1.5, -8.74, '#ffcf8a');
      k.halo(hx - 1.2, 1.5, -8.6, 0.7, '#ffcf8a', 0.3);
    }
    tinRoof(b, 5, 3.2, hx, 2.6, -10.4, '#a8543a', 0.35);
  }
  if (dark) k.lamp(-17, 3, -8, '#ffb070', 14);
  // Boats pulled up on the mud, two more at anchor.
  addBoat(b, rng, { ...konkanLook(rng, false), kind: 'trawler', len: 8, fine: true }, -2, -0.1, -13.2, 1.45, 0.18);
  addBoat(b, rng, { ...konkanLook(rng, false), kind: 'canoe', len: 5.5 }, 6, -0.15, -13.4, 1.7, -0.1);
  addBoat(b, rng, konkanLook(rng, true), -8, -0.6, -24, 1.3);
  addBoat(b, rng, konkanLook(rng, true), 14, -0.6, -30, 1.8);
  // The jetty: planks on posts running out into the creek.
  const jx = 12;
  b.surface = Surf.Wood;
  for (let z = -12.5; z > -30; z -= 1.2) {
    b.box(2.4, 0.12, 1.1, jx, 0.45, z, z % 2.4 === 0 ? '#7a5a3a' : '#6a4a30');
  }
  b.surface = Surf.Generic;
  for (let z = -13; z > -30; z -= 3) for (const s of [-1, 1]) b.cylinder(0.12, 2.2, jx + s * 1.1, -0.4, z, '#4a3626', 6);
  // Nets drying on bamboo, and a fish-drying rack.
  b.surface = Surf.Fabric;
  for (let i = 0; i < 3; i++) {
    const nx = -4 + i * 3.2;
    b.box(0.08, 2.2, 0.08, nx, 1.1, -10.6, '#a8945a');
    b.box(0.08, 2.2, 0.08, nx + 2.8, 1.1, -10.6, '#a8945a');
    fishNet(b, nx + 0.04, nx + 2.76, 2.12, 0.55, -10.6, i % 2 ? '#3f8a72' : '#4a7298', i);
  }
  b.surface = Surf.Generic;
  b.box(4, 0.06, 1.2, 6, 1.0, -10.2, '#a8945a');
  for (let i = 0; i < 14; i++) b.box(0.08, 0.32, 0.02, 4.3 + i * 0.25, 0.8, -10.2 + (i % 2) * 0.3, '#cfd4d8');
  for (const [px, pz] of [[-30, -11], [-20.5, -12.2], [-7, -11.6], [20, -11], [26, -12]] as Array<[number, number]>) palm(b, rng, px, pz, rng.range(-0.3, 0.3));
  k.sign({ title: 'KOLIWADA FISH CO-OP', sub: 'Fresh catch · Ice · Nets', bg: '#2e6fb7', fg: '#ffffff', w: 3.4, h: 0.7, x: -17, y: 2.4, z: -8.74 });
  k.park(-17, -6.5, { style: 'hatch', pose: 'ditch', yaw: Math.PI / 2 + 0.3, door: 1, night: dark }, 9);
}

/** Ratnagiri: the white church behind a laterite wall, its bell tower and cross, palms, the school van. */
function church(k: SetKit): void {
  const { b, glow, rng, dark } = k;
  const x = 3;
  const z = -22;
  k.hold(x, z, 5.6, 8, 'church');
  k.hold(x - 7.2, z + 5, 1.8, 1.8, 'tower');
  b.surface = Surf.Concrete;
  // The nave and its roof.
  b.box(10, 7, 14, x, 3.5, z, '#f2efe6');
  for (const s of [-1, 1]) b.box(0.1, 0.1, 14, x + s * 5.05, 5.5, z, '#9aa8c0');
  b.surface = Surf.Generic;
  gable(b, 11, 3.6, 14.4, x, 7, z, '#a8543a');
  // The front: a taller facade with a pediment, pilasters, an arched door and a rose window.
  b.surface = Surf.Concrete;
  b.box(11, 8.5, 0.5, x, 4.25, z + 7.2, '#f6f4ee');
  gable(b, 11, 3.2, 0.5, x, 8.5, z + 7.2, '#f6f4ee');
  b.surface = Surf.Generic;
  for (const s of [-1, 0.33, -0.33, 1]) b.box(0.5, 8.5, 0.2, x + s * 5, 4.25, z + 7.5, '#e4e0d6');
  b.box(11.4, 0.3, 0.4, x, 8.6, z + 7.5, '#d8d4ca');
  b.box(2.2, 3.4, 0.1, x, 1.7, z + 7.48, dark ? '#ffcf8a' : '#5a3a26');
  b.add(new THREE.CylinderGeometry(1.1, 1.1, 0.1, 16, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), dark ? '#ffcf8a' : '#5a3a26', x, 3.4, z + 7.49);
  const rose = dark ? glow : b;
  rose.cylinder(0.9, 0.1, x, 6.2, z + 7.5, '#4a7ad0', 16);
  rose.box(1.6, 0.12, 0.12, x, 6.2, z + 7.56, '#e0c040');
  rose.box(0.12, 1.6, 0.12, x, 6.2, z + 7.56, '#e0c040');
  if (dark) {
    glow.box(2, 3.2, 0.06, x, 1.65, z + 7.52, '#ffcf8a');
    k.halo(x, 1.8, z + 7.7, 1.3, '#ffcf8a', 0.15);
    k.halo(x, 6.2, z + 7.7, 1.4, '#7aa0ff');
    k.lamp(x, 2.5, z + 9.5, '#ffcf8a', 22);
  }
  // A cross on the gable.
  b.box(0.2, 1.4, 0.2, x, 12.4, z + 7.2, '#f6f4ee');
  b.box(0.8, 0.2, 0.2, x, 12.7, z + 7.2, '#f6f4ee');
  // Bell tower to the left: three stages, an arched opening for the bell, a dome and a cross.
  const tx = x - 7.2;
  const tz = z + 5;
  b.surface = Surf.Concrete;
  b.box(3.2, 9, 3.2, tx, 4.5, tz, '#f2efe6');
  b.box(3.6, 0.3, 3.6, tx, 9, tz, '#d8d4ca');
  b.box(2.6, 3, 2.6, tx, 10.6, tz, '#f2efe6');
  b.surface = Surf.Generic;
  b.box(1.2, 1.8, 2.7, tx, 10.6, tz, '#2a2a2e');
  b.box(1.2, 1.8, 2.7, tx, 10.6, tz, '#2a2a2e', 0, Math.PI / 2, 0);
  b.blob(0.45, tx, 10.4, tz, '#c89a3a');
  b.blob(1.45, tx, 12.1, tz, '#e8e4da', 0.8);
  b.box(0.16, 1.2, 0.16, tx, 13.8, tz, '#f6f4ee');
  b.box(0.6, 0.16, 0.16, tx, 14, tz, '#f6f4ee');
  // The laterite compound wall with a gate, and a small grotto with candles.
  b.surface = Surf.Brick;
  for (const [x0, x1] of [[-30, x - 2.2], [x + 2.2, 30]] as Array<[number, number]>) {
    b.box(x1 - x0, 1.5, 0.5, (x0 + x1) / 2, 0.75, -11, '#9a4a32');
    b.box(x1 - x0, 0.15, 0.6, (x0 + x1) / 2, 1.55, -11, '#b85e40');
  }
  for (const s of [-1, 1]) b.box(0.7, 2.4, 0.7, x + s * 2.4, 1.2, -11, '#9a4a32');
  b.surface = Surf.Generic;
  b.box(1.9, 0.1, 0.1, x, 2.3, -11, '#2a2a2e');
  b.surface = Surf.Rock;
  b.blob(1.1, x + 8, 0.7, -13.5, '#7a6a5a', 1);
  b.blob(0.8, x + 9, 0.6, -13.8, '#6a5a4a', 1);
  b.surface = Surf.Generic;
  b.box(0.35, 0.9, 0.3, x + 8.2, 0.95, -12.7, '#e8eef8');
  for (let i = 0; i < 5; i++) {
    b.box(0.05, 0.16, 0.05, x + 7.6 + i * 0.25, 0.15, -12.2, '#f4f2ee');
    if (dark) {
      glow.box(0.04, 0.05, 0.04, x + 7.6 + i * 0.25, 0.27, -12.2, '#ffcf6a');
      k.halo(x + 7.6 + i * 0.25, 0.3, -12.2, 0.22, '#ffcf6a', 1);
    }
  }
  if (dark) k.lamp(x + 8, 0.8, -12, '#ffb070', 6);
  k.sign({ title: "ST. XAVIER'S CHURCH", sub: 'and Primary School · Est. 1912', bg: '#f6f4ee', fg: '#2a3a6a', w: 3.6, h: 0.7, x: x - 6.2, y: 1.2, z: -10.72 });
  // Palms and bougainvillea along the wall; the school van on the road.
  for (const [px, pz] of [[-22, -13], [-13, -12.5], [13, -13], [20, -12.2], [27, -14]] as Array<[number, number]>) palm(b, rng, px, pz, rng.range(-0.25, 0.25));
  for (const sx of [-9, 7, 11]) shrub(b, rng, sx, -11.8, 1.1, dark ? glow : undefined);
  k.park(11.5, -6.2, { style: 'van', pose: 'parked', yaw: -Math.PI / 2 + 0.08, door: 1, night: dark, paint: '#f2c230' }, 5);
}

export const BUILD_CHECKPOINT: Record<CheckpointSet, (k: SetKit) => void> = { godown, clinic, flyover, bridge, jetty, church };

/** A milestone by the road with the place's name: white stone, a yellow cap. */
export function milestone(b: GeoBuilder, x: number, z: number): void {
  b.surface = Surf.Concrete;
  b.box(0.7, 0.8, 0.28, x, 0.4, z, '#f2efe6');
  b.cylinder(0.35, 0.28, x, 0.8, z, '#f2c230', 12);
  b.surface = Surf.Generic;
}

/**
 * Every sign on a set in one mesh: their words painted into one canvas, one row per sign. Returns
 * null where there is no canvas (tests in Node).
 */
export function signMesh(signs: readonly SignReq[]): THREE.Mesh | null {
  if (!signs.length || typeof document === 'undefined') return null;
  const cw = 512;
  const ch = 128;
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch * signs.length;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const geos: THREE.BufferGeometry[] = [];
  signs.forEach((s, i) => {
    const y = i * ch;
    ctx.fillStyle = s.bg;
    if (!s.painted) ctx.fillRect(0, y, cw, ch);
    ctx.strokeStyle = s.fg;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 5;
    if (!s.painted) ctx.strokeRect(7, y + 7, cw - 14, ch - 14);
    ctx.globalAlpha = 1;
    ctx.fillStyle = s.fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = s.sub ? 46 : 60;
    ctx.font = `900 ${size}px system-ui, sans-serif`;
    while (ctx.measureText(s.title).width > cw - 40 && size > 18) ctx.font = `900 ${(size -= 2)}px system-ui, sans-serif`;
    ctx.fillText(s.title, cw / 2, y + (s.sub ? ch * 0.38 : ch / 2));
    if (s.sub) {
      let sub = 26;
      ctx.font = `600 ${sub}px system-ui, sans-serif`;
      while (ctx.measureText(s.sub).width > cw - 40 && sub > 12) ctx.font = `600 ${(sub -= 1)}px system-ui, sans-serif`;
      ctx.fillText(s.sub, cw / 2, y + ch * 0.74);
    }
    const g = new THREE.PlaneGeometry(s.w, s.h);
    // The plane's uv runs 0..1; squeeze it into this sign's row (row 0 is the top of the canvas).
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    const v0 = 1 - (i + 1) / signs.length;
    for (let k = 0; k < uv.count; k++) uv.setY(k, v0 + uv.getY(k) / signs.length);
    g.rotateY(s.ry ?? 0);
    g.translate(s.x, s.y, s.z);
    geos.push(g);
  });
  const geo = mergeGeometries(geos)!;
  for (const g of geos) g.dispose();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial(signs[0]!.painted ? { map: tex, transparent: true, depthWrite: false } : { map: tex }));
  mesh.userData.ownsMaterial = true;
  return mesh;
}
