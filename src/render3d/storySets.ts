import * as THREE from 'three';
import { Rng } from '../core/rng';
import { addBoat, konkanLook } from './boats';
import { gable, poles, regionTree, type SetKit } from './checkpoints';
import { seatedBody, stillBody } from './crowdBody';
import { palm, shrub } from './flora';
import { against } from './footExits';
import { pickup } from './heavy';
import { cottage, garland, hut, lighthouse, netRack } from './footProps';
import { lantern, vault } from './footPlaces3d';
import { GeoBuilder } from './geo';
import { bullockCart, haystack, locomotive, pick, stoneWeights, well } from './placeProps';
import { passerbyLook } from './props';
import { Figure, zombieLook } from './rig';
import { pot } from './society';
import { Surf } from './surfaces';
import { ghatCliff } from './terrain';

/**
 * Where the longer stops begin and end: Patil kaka's farmhouse, the Rathods' house, the wrestling
 * hall, the villa by the beach, the tunnels, the two rivers, the beach and the lighthouse. Each is the outside of the place Raj goes into
 * (footPlaces3d.ts), in the same colours, so the talk before and after it happens at its door.
 * Built like the checkpoints: behind the road, clear of the SUV, the people and the camera.
 */
export type StorySet = 'roadblock' | 'farm' | 'wada' | 'hall' | 'villa' | 'tunnel' | 'rail' | 'bluehouse' | 'riverbank' | 'beach' | 'headland';
export const STORY_SETS: readonly StorySet[] = ['roadblock', 'farm', 'wada', 'hall', 'villa', 'tunnel', 'rail', 'bluehouse', 'riverbank', 'beach', 'headland'];

export function isStorySet(bg: string): bg is StorySet {
  return (STORY_SETS as readonly string[]).includes(bg);
}

/** A tiled slope from its top edge (y0, z0) down to its eave (y1, z1): courses across, ribs down. */
function slope(b: GeoBuilder, w: number, x: number, y0: number, z0: number, y1: number, z1: number, tile: string, line: string): void {
  const len = Math.hypot(y1 - y0, z1 - z0);
  const out = Math.sign(z1 - z0);
  const pitch = Math.atan2(y0 - y1, Math.abs(z1 - z0));
  const at = (t: number, lift: number): [number, number] => [y0 + (y1 - y0) * t + Math.cos(pitch) * lift, z0 + (z1 - z0) * t + out * Math.sin(pitch) * lift];
  const [my, mz] = at(0.5, 0);
  b.surface = Surf.None;
  b.box(w, 0.1, len, x, my, mz, tile, out * pitch, 0, 0);
  const rows = Math.round(len / 0.36);
  for (let i = 1; i <= rows; i++) {
    const [y, z] = at((i - 0.12) / rows, 0.065);
    b.box(w, 0.045, 0.1, x, y, z, i % 3 ? line : tile, out * pitch, 0, 0);
  }
  const ribs = Math.round(w / 0.42);
  const [ry, rz] = at(0.5, 0.06);
  for (let i = 0; i <= ribs; i++) b.box(0.07, 0.05, len, x - w / 2 + (i * w) / ribs, ry, rz, i % 4 ? tile : line, out * pitch, 0, 0);
  b.surface = Surf.Generic;
}

interface HouseLook {
  x: number;
  z: number;
  w: number;
  d: number;
  /** Height of the walls over the plinth, and of the ridge over the walls. */
  eave: number;
  rise: number;
  wall: string;
  dado: string;
  line: string;
  tile: [string, string];
  timber: string;
  shutter: string;
  /** Windows left and right of the door, as metres from the middle. */
  windows: readonly number[];
  /** Planks nailed over the windows. */
  boarded?: boolean;
  /** Which windows have a light in them after dark. */
  lit: readonly number[];
  /** How wide the front door is, and whether it stands open. */
  door: number;
  open: boolean;
  /** Veranda posts along the front; 0 leaves the front bare. */
  posts: number;
  /** Every light in it is out. */
  out?: boolean;
  /** Turned white columns in place of timber posts. */
  columns?: boolean;
}

const PORCH = 1.9;
const PLINTH = 0.42;

/** One long house under a tiled roof, its veranda along the front. Returns the z of its front wall. */
function house(k: SetKit, o: HouseLook): number {
  const { b, glow, dark } = k;
  const { x, z, w, d } = o;
  const front = z + d / 2;
  const top = PLINTH + o.eave;
  const lip = front + PORCH + 0.35;
  k.hold(x, z + PORCH / 2, w / 2 + 0.7, d / 2 + PORCH / 2 + 0.4, 'house');
  b.surface = Surf.Rock;
  b.box(w + 0.9, PLINTH, d + PORCH + 0.3, x, PLINTH / 2, z + PORCH / 2, '#6c655a');
  b.box(o.door + 1.4, 0.2, 0.55, x, 0.1, front + PORCH + 0.42, '#7a7468');
  // Walls: paint above, a darker band below, a line between them.
  b.surface = Surf.Plaster;
  b.box(w, o.eave, d, x, PLINTH + o.eave / 2, z, o.wall);
  b.box(w + 0.05, 0.95, d + 0.05, x, PLINTH + 0.475, z, o.dado);
  b.surface = Surf.None;
  b.box(w + 0.07, 0.06, d + 0.07, x, PLINTH + 0.97, z, o.line);
  // The roof: two slopes and their gables, and the veranda's own slope below.
  const over = 0.5;
  const drop = (o.rise / (d / 2)) * over;
  for (const s of [-1, 1]) slope(b, w + 1.1, x, top + o.rise, z, top - drop, z + s * (d / 2 + over), o.tile[0], o.tile[1]);
  b.surface = Surf.None;
  b.add(new THREE.CylinderGeometry(0.15, 0.15, w + 1.1, 10), o.tile[1], x, top + o.rise + 0.09, z, 0, 0, Math.PI / 2);
  b.surface = Surf.Plaster;
  for (const s of [-1, 1]) gable(b, d + 0.02, o.rise - 0.06, 0.24, x + s * (w / 2 - 0.12), top, z, o.wall, Math.PI / 2);
  if (o.posts) {
    const y1 = 2.5;
    slope(b, w + 0.7, x, Math.min(top - drop - 0.12, top - 0.2), front - 0.02, y1, lip, o.tile[0], o.tile[1]);
    b.surface = Surf.Wood;
    b.box(w + 0.5, 0.16, 0.16, x, y1 - 0.02, front + PORCH - 0.12, o.columns ? '#e8e0cc' : o.timber);
    for (let i = 0; i < o.posts; i++) {
      const px = x - w / 2 + 0.2 + (i * (w - 0.4)) / (o.posts - 1);
      if (Math.abs(px - x) < o.door / 2 + 0.15) continue;
      const h = y1 - PLINTH - 0.1;
      if (o.columns) {
        b.surface = Surf.Plaster;
        b.lathe([[0.21, 0], [0.21, 0.12], [0.15, 0.2], [0.17, h * 0.4], [0.13, h - 0.24], [0.2, h - 0.12], [0.2, h]], px, PLINTH, front + PORCH - 0.12, '#ece5d3', 1, 14);
      } else {
        b.surface = Surf.Rock;
        b.box(0.28, 0.2, 0.28, px, PLINTH + 0.1, front + PORCH - 0.12, '#7d776b');
        b.surface = Surf.Wood;
        b.box(0.15, h, 0.15, px, PLINTH + h / 2, front + PORCH - 0.12, o.timber);
        b.box(0.5, 0.1, 0.14, px, y1 - 0.14, front + PORCH - 0.12, o.timber);
      }
    }
  }
  // The door, open on a lamp-lit room or shut.
  const doorH = 2.15;
  const mid = PLINTH + doorH / 2;
  b.surface = Surf.None;
  const warm = dark && o.open && !o.out;
  b.box(o.door, doorH, 0.05, x, mid, front + 0.02, '#1b1612');
  // The room behind: lit low from one side, so it reads as a room and not as a lamp.
  if (warm) for (const [i, c] of ['#5f3a1c', '#8a5629', '#a86c35', '#7d4c23'].entries()) glow.box(o.door / 4 + 0.005, doorH - 0.04, 0.03, x + (i - 1.5) * (o.door / 4), mid - 0.02, front + 0.045, c);
  b.surface = Surf.Wood;
  for (const s of [-1, 1]) {
    b.box(0.14, doorH + 0.1, 0.16, x + s * (o.door / 2 + 0.07), mid, front + 0.05, o.timber);
    if (o.open) b.box(0.06, doorH - 0.06, o.door / 2, x + s * (o.door / 2 + 0.03), mid, front + 0.1 + o.door / 4, o.shutter, 0, s * 0.3, 0);
    else {
      b.box(o.door / 2 - 0.02, doorH, 0.07, x + s * o.door / 4, mid, front + 0.05, o.shutter);
      for (const y of [0.6, 1.5]) b.box(o.door / 2 - 0.22, 0.6, 0.09, x + s * o.door / 4, PLINTH + y, front + 0.05, o.timber);
    }
  }
  b.box(o.door + 0.42, 0.16, 0.18, x, PLINTH + doorH + 0.1, front + 0.06, o.timber);
  for (const [i, wx] of o.windows.entries()) {
    const on = dark && !o.out && o.lit.includes(i);
    const y = PLINTH + 1.62;
    b.surface = Surf.Wood;
    b.box(1.24, 1.34, 0.1, x + wx, y, front + 0.02, o.columns ? '#ece5d3' : o.timber);
    b.surface = Surf.None;
    (on ? glow : b).box(1.02, 1.12, 0.04, x + wx, y, front + 0.075, on ? '#a87238' : '#1c2126');
    b.surface = Surf.Wood;
    for (let q = -1; q <= 1; q++) b.box(0.035, 1.12, 0.03, x + wx + q * 0.26, y, front + 0.1, o.timber);
    for (const s of [-1, 1]) {
      b.box(0.52, 1.16, 0.05, x + wx + s * 0.9, y, front + 0.08, o.shutter, 0, s * -0.12, 0);
      for (let q = 0; q < 5; q++) b.box(0.42, 0.03, 0.07, x + wx + s * 0.9, y - 0.42 + q * 0.21, front + 0.09, o.timber, 0, s * -0.12, 0);
    }
    if (o.boarded) for (let q = 0; q < 3; q++) b.box(1.7, 0.2, 0.045, x + wx + (q - 1) * 0.05, y - 0.38 + q * 0.38, front + 0.15 + q * 0.012, ['#8a6a42', '#7a5c38', '#94744c'][(q + i) % 3]!, 0, 0, [0.09, -0.13, 0.06][(q + i) % 3]!);
    if (on) k.halo(x + wx, y, front + 0.3, 0.7, '#d08a40', 0.12);
  }
  if (warm) k.halo(x, mid, front + 0.4, 1, '#c98038', 0.12);
  b.surface = Surf.Generic;
  return front;
}

/** A storm lantern on its hook, with its light. */
function lamp(k: SetKit, x: number, y: number, z: number, power = 14): void {
  lantern(k.b, k.dark ? k.glow : k.b, x, y, z);
  if (k.dark) k.lamp(x, y - 0.1, z + 0.35, '#ffb860', power);
}

/** The holy basil in its painted stand before the door. */
function basil(b: GeoBuilder, x: number, z: number): void {
  b.surface = Surf.Plaster;
  b.rbox(0.8, 0.26, 0.8, x, 0.13, z, '#d8d2bf', 0.03, 1);
  b.rbox(0.56, 0.72, 0.56, x, 0.6, z, '#b8623a', 0.04, 1);
  b.rbox(0.7, 0.1, 0.7, x, 0.99, z, '#d8d2bf', 0.03, 1);
  b.surface = Surf.Leaf;
  b.puff(0.3, x, 1.28, z, '#3f6a34', 1, 4);
  b.puff(0.2, x + 0.12, 1.5, z + 0.05, '#4a7a3c', 1, 9);
  b.surface = Surf.Generic;
}

/** A standing crop: stalks with drooping blades, dry millet or tall green cane. */
function crop(b: GeoBuilder, rng: Rng, x0: number, x1: number, z0: number, z1: number, n: number, h: number, cols: readonly string[]): void {
  b.surface = Surf.None;
  b.sway = 0.5;
  for (let i = 0; i < n; i++) {
    const [x, z] = [rng.range(x0, x1), rng.range(z0, z1)];
    const tall = h * rng.range(0.8, 1.1);
    const [lx, lz] = [rng.range(-0.08, 0.08), rng.range(-0.08, 0.08)];
    const col = pick(rng, cols);
    b.box(0.045, tall, 0.045, x, tall / 2, z, col, lz, 0, lx);
    for (let q = 0; q < 4; q++) {
      const a = rng.range(0, 6.28);
      const y = tall * (0.45 + q * 0.16);
      b.box(0.62, 0.012, 0.055, x + Math.cos(a) * 0.27, y + 0.08, z - Math.sin(a) * 0.27, pick(rng, cols), 0, a, rng.range(-0.35, 0.5));
    }
  }
  b.sway = 0;
  b.surface = Surf.Generic;
}

/** A low wall along x with a gap for the way in, in bamboo, brick or stone. */
function frontWall(b: GeoBuilder, rng: Rng, kind: 'bamboo' | 'stone' | 'brick' | 'white', z: number, runs: ReadonlyArray<readonly [number, number]>): void {
  for (const [x0, x1] of runs) {
    if (kind === 'bamboo') {
      b.surface = Surf.Wood;
      for (let x = x0; x < x1; x += 1.9) {
        b.cylinder(0.045, 1.3, x, 0.62, z, '#7a5f3a', 7);
        const down = rng.chance(0.18);
        if (down) continue;
        for (const y of [0.42, 0.98]) b.box(1.9, 0.045, 0.045, x + 0.95, y, z, '#8a7040');
        for (let q = 0; q < 7; q++) b.box(0.055, rng.range(0.95, 1.22), 0.03, x + 0.14 + q * 0.27, 0.56, z, q % 2 ? '#94794a' : '#84693c', 0, 0, rng.range(-0.05, 0.05));
      }
      continue;
    }
    const wall = kind === 'stone' ? '#6e675b' : kind === 'brick' ? '#7f4a38' : '#d6cfbd';
    b.surface = kind === 'stone' ? Surf.Rock : kind === 'brick' ? Surf.Brick : Surf.Plaster;
    b.box(x1 - x0, 0.95, 0.34, (x0 + x1) / 2, 0.475, z, wall);
    b.surface = kind === 'white' ? Surf.Plaster : Surf.Rock;
    b.box(x1 - x0 + 0.04, 0.1, 0.46, (x0 + x1) / 2, 1, z, kind === 'white' ? '#8a4f38' : '#857e70');
  }
  b.surface = Surf.Generic;
}

/** Sarja: a white bullock with a hump, painted horns and a bell, chewing. */
export function bullock(k: SetKit, x: number, z: number, ry: number, y = 0): void {
  against(k, x, z, ry, (q) => {
    const b = new GeoBuilder();
    const [hide, shade] = ['#d9d1c0', '#b9ae9a'];
    b.surface = Surf.None;
    b.ellipsoid(0.36, 0.42, 0.82, 0, 1.0, -0.1, hide, 16);
    b.ellipsoid(0.32, 0.38, 0.4, 0, 1.06, 0.5, hide, 14);
    b.ellipsoid(0.16, 0.24, 0.24, 0, 1.46, 0.42, shade, 12);
    b.limb(0.2, 0.27, 0.62, 0, 1.24, 0.86, hide, 1.2, 12, -0.9, 0, 0);
    b.ellipsoid(0.15, 0.19, 0.2, 0, 1.5, 1.12, hide, 12);
    b.ellipsoid(0.1, 0.12, 0.2, 0, 1.38, 1.32, shade, 12, 0.35);
    b.ellipsoid(0.085, 0.07, 0.06, 0, 1.33, 1.49, '#4a403a', 10);
    b.ellipsoid(0.05, 0.2, 0.16, 0, 0.92, 0.86, shade, 10);
    for (const s of [-1, 1]) {
      b.ellipsoid(0.15, 0.045, 0.07, s * 0.24, 1.52, 1.04, shade, 10, 0, 0, s * -0.35);
      b.ellipsoid(0.022, 0.026, 0.016, s * 0.125, 1.53, 1.22, '#17120f', 8);
      b.tube([[s * 0.09, 1.64, 1.06], [s * 0.24, 1.84, 1.02], [s * 0.19, 2.08, 0.96]], 0.034, '#b8623a', 0.1, 7);
      b.ellipsoid(0.03, 0.04, 0.03, s * 0.19, 2.1, 0.955, '#d8b04a', 8);
      for (const [lz, lean] of [[0.52, 0], [-0.66, 0.06]] as const) {
        b.limb(0.1, 0.055, 0.62, s * 0.2, 0.42, lz, hide, 1.1, 10, lean, 0, 0);
        b.cylinder(0.07, 0.09, s * 0.2, 0.045, lz + 0.01, '#2c2622', 10, 0.055);
      }
    }
    b.tube([[0, 1.24, -0.9], [0.03, 0.9, -1.02], [0.02, 0.5, -1]], 0.022, shade, 0.1, 6);
    b.ellipsoid(0.05, 0.12, 0.05, 0.02, 0.42, -1, '#2c2622', 8);
    b.add(new THREE.TorusGeometry(0.26, 0.022, 6, 18), '#b8423a', 0, 1.2, 0.84, 1.1, 0, 0);
    b.cylinder(0.05, 0.09, 0, 0.93, 1.0, '#c89a3a', 10, 0.03);
    const g = b.build();
    q.b.addBuilt(g, new THREE.Matrix4().makeTranslation(0, y, 0));
    g.dispose();
  });
}

/** Parola: Patil kaka's farmhouse, its windows boarded, the haystack, the well, and Sarja under his roof of straw. */
function farm(k: SetKit): void {
  const { b, glow, rng } = k;
  const x = 2.2;
  const front = house(k, {
    x, z: -17, w: 12, d: 6, eave: 2.75, rise: 2, wall: '#a98a60', dado: '#7f6242', line: '#d9ccab', tile: ['#6d4433', '#8a4c38'], timber: '#4a2f1e', shutter: '#6a4a30',
    windows: [-4.1, -2.3, 2.6, 4.4], boarded: true, lit: [1, 2], door: 1.5, open: true, posts: 6,
  });
  k.sign({ title: 'PATIL', bg: '#7a4c30', fg: '#f2ecdc', w: 0.9, h: 0.24, x: x + 1.45, y: 2.2, z: front + 0.17 });
  garland(b, x - 0.85, x + 0.85, PLINTH + 2.16, front + 0.18, 0.16);
  lamp(k, x - 1.35, 2.2, front + PORCH - 0.1, 16);
  frontWall(b, rng, 'bamboo', -9.6, [[-32, -0.4], [5, 32]]);
  basil(b, x + 3.6, -11.2);
  b.surface = Surf.Sand;
  b.box(3.2, 0.012, 3.6, x, 0.002, -10.4, '#77654a');
  haystack(b, -8.6, -12.6, 1.9, 1.7, 3);
  haystack(b, -12.8, -14.6, 1.5, 1.4, 8);
  k.hold(-8.6, -12.6, 2, 1.8, 'hay');
  well(b, 10.6, -12.2, 1);
  // The bullock's roof of straw on four posts, his trough, and his cart.
  b.surface = Surf.Wood;
  for (const [px, pz] of [[12.8, -14.6], [17.2, -14.6], [12.8, -18], [17.2, -18]] as const) b.cylinder(0.08, 2.5, px, 1.25, pz, '#5a4028', 8);
  b.surface = Surf.Grass;
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.box(5.6, 0.16, 0.8, 15, 3.35 - i * 0.28, -16.3 + s * (0.3 + i * 0.6), ['#8f7440', '#9c8048', '#84693a'][(i + (s > 0 ? 1 : 0)) % 3]!, s * 0.42, 0, 0);
  if (k.after) {
    // The morning after, near enough: Sarja has been let into the kitchen, and there is tea on.
    bullock(k, x - 0.1, front - 0.35, 0.12, PLINTH);
    b.surface = Surf.Rock;
    for (const [sx, sz] of [[-0.16, 0], [0.16, 0], [0, -0.16]] as const) b.rbox(0.13, 0.16, 0.13, x + 2.1 + sx, PLINTH + 0.08, front + 1.3 + sz, '#6a645a', 0.03, 1);
    b.surface = Surf.None;
    b.lathe([[0.11, 0], [0.17, 0.05], [0.17, 0.16], [0.19, 0.18]], x + 2.1, PLINTH + 0.17, front + 1.26, '#8f979c', 1, 14);
    glow.ellipsoid(0.06, 0.09, 0.06, x + 2.1, PLINTH + 0.1, front + 1.3, '#ffa040', 8);
    k.halo(x + 2.1, PLINTH + 0.18, front + 1.4, 0.5, '#ff9a40', 0.8);
    k.lamp(x + 2.1, PLINTH + 0.7, front + 1.7, '#ff9a48', 5);
  } else bullock(k, 14.8, -15.9, 0.5);
  b.surface = Surf.Wood;
  b.box(1.5, 0.34, 0.5, 15.6, 0.32, -14.3, '#6a4a30');
  b.surface = Surf.Grass;
  b.box(1.36, 0.1, 0.38, 15.6, 0.5, -14.3, '#a8894a');
  bullockCart(b, 19.4, -12.6, 0.9, 2);
  crop(b, rng, -34, -15.5, -16, -10.6, 90, 2.1, ['#8a7a46', '#7a6c3c', '#94854e']);
  crop(b, rng, 21.5, 36, -17, -11, 70, 2.1, ['#8a7a46', '#7a6c3c', '#94854e']);
  crop(b, rng, -14, 28, -26, -22.5, 90, 2.2, ['#6f6438', '#7a6c3c']);
  regionTree(b, rng, 'deccan', -6, -20);
  regionTree(b, rng, 'deccan', 11.5, -20.5, 1.2);
}

/** South of Satara: the Rathods' house behind its stone gate, the flag, the jeep under its sheet; every other house is dark. */
function wada(k: SetKit): void {
  const { b, rng } = k;
  const x = 2.2;
  const look = { d: 6.4, eave: 3, rise: 2.1, tile: ['#6d4433', '#8a4c38'] as [string, string], timber: '#3f2a1c', open: false, posts: 6 };
  const front = house(k, {
    ...look, x, z: -18, w: 13, wall: '#b9c3bd', dado: '#4a6a78', line: '#e4dcc4', shutter: '#4a5a4a', windows: [-4.6, -2.6, 2.6, 4.6], boarded: true, lit: [2], door: 1.6, open: true,
  });
  lamp(k, x + 1.3, 2.2, front + PORCH - 0.1, 14);
  // The neighbours: nobody home.
  for (const [hx, hz, wall] of [[-17, -19.5, '#8f8672'], [21, -20, '#9a8a78']] as const) {
    house(k, { ...look, x: hx, z: hz, w: 8, wall, dado: '#6a5a48', line: '#b8ac94', shutter: '#4a3a2c', windows: [-2.6, 2.6], lit: [], door: 1.2, posts: 5 });
  }
  // The gate: two posts of dressed stone, a carved beam over them, the name on it.
  const gz = -10;
  b.surface = Surf.Rock;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) b.rbox(0.74, 0.46, 0.7, x + s * 1.75, 0.23 + i * 0.465, gz, i % 2 ? '#7a7366' : '#6c665a', 0.04, 1);
    b.rbox(0.9, 0.16, 0.86, x + s * 1.75, 2.87, gz, '#8a8374', 0.03, 1);
  }
  b.surface = Surf.Wood;
  b.box(4.7, 0.34, 0.4, x, 3.1, gz, '#4a3222');
  for (let i = 0; i < 9; i++) b.box(0.3, 0.16, 0.44, x - 2 + i * 0.5, 3.1, gz, '#5c4029');
  b.box(4.9, 0.1, 0.62, x, 3.32, gz, '#6d4433');
  k.sign({ title: 'RATHOD', sub: 'Subedar, retired', bg: '#39452c', fg: '#f2ecdc', w: 1.7, h: 0.5, x, y: 2.62, z: gz + 0.12 });
  b.box(1.78, 0.58, 0.05, x, 2.62, gz + 0.08, '#2a2018');
  // One leaf of the gate stands open; once he has let them in, both do.
  for (const [s, ry] of k.after ? ([[-1, 2.65], [1, 2.6]] as const) : ([[-1, 0.9], [1, 0.12]] as const)) for (let i = 0; i < 6; i++) b.box(0.05, 1.7, 0.05, x + s * (1.36 - Math.cos(ry) * i * 0.24), 0.95, gz - Math.sin(ry) * i * 0.24, '#2a2d30');
  frontWall(b, rng, 'stone', gz, [[-34, x - 2.12], [x + 2.12, 34]]);
  if (k.dark) k.lamp(x - 1.75, 3.5, gz + 0.7, '#ffb860', 9);
  lantern(b, k.dark ? k.glow : b, x - 1.75, 2.62, gz + 0.5);
  basil(b, x - 3.8, -12.4);
  // The flag, up for the night as well.
  b.surface = Surf.None;
  b.cylinder(0.05, 6.4, 8.2, 3.2, -12.2, '#c8c2b4', 10);
  for (const [i, c] of ['#d9782a', '#eee9de', '#2f7a3f'].entries()) for (let q = 0; q < 6; q++) b.box(0.25, 0.3, 0.02, 8.38 + q * 0.24, 6 - i * 0.3 - q * 0.02, -12.2 + Math.sin(q * 1.1) * 0.06, c, 0, Math.cos(q * 1.1) * 0.25, 0);
  // Under a sheet for twenty-odd years: the old jeep.
  against(k, 12.6, -13.2, 0.5, ({ b: q }) => {
    q.surface = Surf.Fabric;
    q.rbox(1.72, 0.72, 3.4, 0, 0.86, 0, '#6b6a4e', 0.16, 2);
    q.rbox(1.6, 0.72, 1.9, 0, 1.44, -0.5, '#6b6a4e', 0.2, 2);
    for (let i = 0; i < 9; i++) q.box(0.05, 0.5, 0.05, -0.86 + (i % 2) * 1.72, 0.62, -1.6 + i * 0.4, '#5c5b42', 0, 0, (i % 2 ? 1 : -1) * 0.08);
    q.surface = Surf.None;
    for (const sx of [-1, 1]) for (const z of [-1.1, 1.15]) q.add(new THREE.TorusGeometry(0.27, 0.11, 8, 16), '#17181a', sx * 0.74, 0.37, z, 0, Math.PI / 2, 0);
    for (const z of [-0.9, 0.7]) q.box(1.78, 0.03, 0.05, 0, 0.9, z, '#b8a070');
  });
  crop(b, rng, -34, -23, -17, -12, 50, 1.9, ['#8a7a46', '#7a6c3c']);
  regionTree(b, rng, 'deccan', -9, -16.5, 1.25);
  regionTree(b, rng, 'deccan', 15.5, -17.5, 1.1);
}

/** Kolhapur: the wrestling hall alone in the cane, every lamp lit so that one man can find his way home. */
function hall(k: SetKit): void {
  const { b, glow, rng } = k;
  // Vastad Mane has put out the last lamp himself.
  const dark = k.dark && !k.after;
  const x = 2.2;
  const red = '#8f3f2a';
  const front = house(k, {
    x, z: -17.5, w: 15, d: 7.6, eave: 3.9, rise: 2.3, wall: '#bfa57a', dado: red, line: '#d8b04a', tile: ['#75402e', '#8f4e38'], timber: '#4a2f1e', shutter: red,
    windows: [-5.8, -3.6, 3.6, 5.8], lit: [0, 1, 2, 3], door: 2.8, open: true, posts: 0, out: k.after,
  });
  // High vents under the eaves, all lit, and the name over the door.
  for (let i = 0; i < 7; i++) {
    const vx = x - 6 + i * 2;
    b.surface = Surf.Wood;
    b.box(1.1, 0.5, 0.08, vx, PLINTH + 3.45, front + 0.03, '#4a2f1e');
    (dark ? glow : b).box(0.96, 0.36, 0.05, vx, PLINTH + 3.45, front + 0.06, dark ? '#a87238' : '#1c2126');
    for (const q of [-0.24, 0, 0.24]) b.box(0.04, 0.4, 0.03, vx + q, PLINTH + 3.45, front + 0.1, '#4a2f1e');
  }
  b.surface = Surf.Wood;
  b.box(5, 0.86, 0.08, x, PLINTH + 2.78, front + 0.14, '#4a2f1e');
  k.sign({ title: 'JAI BAJRANG TALIM', sub: 'Kolhapur, since 1921', bg: red, fg: '#ffe9a0', w: 4.8, h: 0.72, x, y: PLINTH + 2.78, z: front + 0.19 });
  garland(b, x - 2.3, x + 2.3, PLINTH + 2.3, front + 0.24, 0.24);
  // Strings of bulbs from the roof to poles by the road, and a lantern each side of the door.
  const pole = -10.3;
  b.surface = Surf.Wood;
  for (const px of [-7.4, 11.8]) b.cylinder(0.07, 4.2, px, 2.1, pole, '#5a4028', 8);
  for (const [px, sx] of [[-7.4, x - 7.4], [11.8, x + 7.4], [-7.4, x - 2.4], [11.8, x + 2.4]] as const) for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const at = (u: number): [number, number, number] => [px + (sx - px) * u, 4.1 + 0.5 * u - Math.sin(u * Math.PI) * 0.7, pole + (front + 0.5 - pole) * u];
    const [lx, ly, lz] = at(t);
    if (i < 12) {
      b.surface = Surf.None;
      b.tube([at(t), at(t + 1 / 12)], 0.012, '#1c1c1f', 0, 4);
    }
    if (!i || i === 12) continue;
    (dark ? glow : b).ellipsoid(0.055, 0.07, 0.055, lx, ly - 0.09, lz, dark ? ['#ffd890', '#ffb060', '#ffe9b8'][i % 3]! : '#5a564c', 8);
    if (dark && i % 3 === 0) k.halo(lx, ly - 0.09, lz, 0.42, '#ffc070');
  }
  if (dark) {
    lamp(k, x - 1.8, 2.5, front + 0.7, 9);
    k.lamp(x + 2.4, 2.2, front + 3.4, '#ffc070', 16);
    k.lamp(x - 6.6, 3, -10.8, '#ffb860', 12);
  } else lantern(b, b, x - 1.8, 2.5, front + 0.7);
  // Clubs and ring stones by the door, a saffron pennant on the ridge.
  against(k, x - 4.6, front + 1.4, 0, ({ b: q }) => stoneWeights(q, 1.3, 0.5));
  b.surface = Surf.None;
  b.cylinder(0.035, 2.2, x, PLINTH + 3.9 + 2.3 + 1.1, -17.5, '#8a7a5a', 8);
  for (let q = 0; q < 6; q++) b.box(0.22, 0.62 - q * 0.09, 0.02, x + 0.12 + q * 0.2, 8.35 - q * 0.02, -17.5 + Math.sin(q) * 0.05, '#d9782a', 0, Math.cos(q) * 0.3, 0);
  k.park(13.2, -6.2, { style: 'van', pose: 'parked', yaw: Math.PI / 2 - 0.06, door: -1, night: k.dark, paint: '#d9a92a' }, 14);
  const cane = ['#4f6a34', '#5c7a3a', '#46602e', '#6f8a44'];
  crop(b, rng, -34, -9.6, -17, -10.4, 190, 2.9, cane);
  crop(b, rng, 14.4, 36, -17, -10.2, 170, 2.9, cane);
}

/** Siolim: Dona Philomena's villa over the beach, green shutters, a white cross, boats the tide has left on the road. */
function villa(k: SetKit): void {
  const { b, glow, rng, dark } = k;
  const x = 2.2;
  k.water(-27, -110, -0.7, '#1f4656');
  b.surface = Surf.Sand;
  b.box(200, 0.8, 5, 0, -0.5, -27.4, '#8f7c5c', -0.16, 0, 0);
  const front = house(k, {
    x, z: -18.6, w: 13.4, d: 6.8, eave: 3.5, rise: 2.4, wall: '#c9a24e', dado: '#a8742f', line: '#efe8d2', tile: ['#7f3f2c', '#9a4e38'], timber: '#4a2f22', shutter: '#3f6a5a',
    windows: [-5.2, -3.2, 3.2, 5.2], lit: [1, 2], door: 1.7, open: true, posts: 7, columns: true,
  });
  // White corners and the porch every old house here has: steps, two stone seats, its own little roof.
  b.surface = Surf.Plaster;
  for (const s of [-1, 1]) b.box(0.5, 3.5, 0.1, x + s * 6.5, PLINTH + 1.75, front + 0.03, '#efe8d2');
  const pz = front + PORCH;
  b.surface = Surf.Rock;
  b.box(4.2, PLINTH, 1.7, x, PLINTH / 2, pz + 0.95, '#8a4f38');
  for (let i = 0; i < 2; i++) b.box(2.4, 0.2, 0.42, x, 0.3 - i * 0.18, pz + 1.98 + i * 0.36, '#9a5c42');
  b.surface = Surf.Plaster;
  for (const s of [-1, 1]) {
    b.box(0.5, 0.42, 1.5, x + s * 1.66, PLINTH + 0.21, pz + 0.95, '#a8432f');
    b.box(0.12, 0.8, 1.5, x + s * 1.98, PLINTH + 0.4, pz + 0.95, '#efe8d2');
    for (const e of [0.28, 1.66]) b.lathe([[0.17, 0], [0.17, 0.1], [0.12, 0.2], [0.14, 1], [0.11, 2], [0.18, 2.14], [0.18, 2.24]], x + s * 1.86, PLINTH, pz + e, '#efe8d2', 1, 12);
  }
  // The porch's own roof, its gable to the road.
  against(k, x, pz + 0.95, Math.PI / 2, ({ b: q }) => {
    for (const s of [-1, 1]) slope(q, 2.5, 0, 3.9, 0, 2.62, s * 2.4, '#7f3f2c', '#9a4e38');
  });
  gable(b, 4, 1.1, 0.12, x, 2.66, pz + 1.86, '#efe8d2');
  b.surface = Surf.None;
  b.add(new THREE.CylinderGeometry(0.26, 0.26, 0.04, 18), '#3f6a5a', x, 3.05, pz + 1.94, Math.PI / 2, 0, 0);
  lamp(k, x, 2.55, pz + 1.7, 18);
  // The cross before the house, two candles on it.
  const cx = 8.6;
  b.surface = Surf.Plaster;
  for (const [i, s] of [1.3, 1, 0.7].entries()) b.rbox(s, 0.32, s, cx, 0.16 + i * 0.32, -11.6, '#d8d2c0', 0.03, 1);
  b.rbox(0.22, 1.4, 0.2, cx, 1.66, -11.6, '#e6e0d0', 0.03, 1);
  b.rbox(0.8, 0.22, 0.2, cx, 1.9, -11.6, '#e6e0d0', 0.03, 1);
  for (const s of [-1, 1]) {
    b.cylinder(0.035, 0.14, cx + s * 0.3, 0.71, -11.2, '#e8e0c8', 8);
    (dark ? glow : b).ellipsoid(0.02, 0.045, 0.02, cx + s * 0.3, 0.82, -11.2, '#ffd070', 8);
    if (dark) k.halo(cx + s * 0.3, 0.83, -11.15, 0.24, '#ffcf6a', 0.9);
  }
  frontWall(b, rng, 'white', -9.9, [[-30, x - 1.9], [x + 1.9, 30]]);
  b.surface = Surf.Plaster;
  for (const s of [-1, 1]) {
    b.rbox(0.56, 1.6, 0.56, x + s * 1.9, 0.8, -9.9, '#e6e0d0', 0.03, 1);
    b.ellipsoid(0.24, 0.24, 0.24, x + s * 1.9, 1.78, -9.9, '#e6e0d0', 14);
  }
  for (const px of [-3.4, -2.6, 6, 6.8]) pot(b, rng, x + px, 0, -11.2, true);
  for (const px of [-1.2, 1.2]) pot(b, rng, x + px * 1.6, PLINTH, pz + 0.1);
  for (const sx of [-7.4, 11.6, 14.6]) shrub(b, rng, sx, -11, 1.25);
  // Bougainvillea over the wall.
  b.surface = Surf.Leaf;
  for (let i = 0; i < 22; i++) b.puff(rng.range(0.22, 0.42), -6 + rng.range(-2.4, 2.4), rng.range(0.8, 1.7), -9.8 + rng.range(-0.3, 0.35), i % 3 ? pick(rng, ['#a83a6a', '#b84a7a', '#93305c']) : '#3f5f34', 0.8, i);
  b.surface = Surf.Generic;
  addBoat(b, rng, { ...konkanLook(rng, false), kind: 'canoe', len: 5.6 }, 13.4, 0.02, -6.6, 1.25, 0.24);
  addBoat(b, rng, { ...konkanLook(rng, false), kind: 'trawler', len: 8, fine: true }, -19.4, -0.05, -13.5, 1.8, 0.26);
  addBoat(b, rng, { ...konkanLook(rng, false), kind: 'canoe', len: 5.2 }, 19.4, 0, -13.6, 0.5, -0.2);
  addBoat(b, rng, konkanLook(rng, true), -12, -0.7, -42, 1.2);
  if (k.after) {
    // Every one of them has gone back down to the water: bare feet, up the road and round the house.
    b.surface = Surf.None;
    for (let i = 0; i < 26; i++) {
      const [px, pz, a] = [rng.range(-7, 11), rng.range(1, 3.4), rng.range(-0.5, 0.5)];
      for (let q = 0; q < 6; q++) {
        const s = q % 2 ? 0.13 : -0.13;
        const d = q * 0.62;
        b.ellipsoid(0.05, 0.004, 0.12, px - Math.sin(a) * d + Math.cos(a) * s, 0.012, pz + 3 - Math.cos(a) * d, '#4a3826', 8, 0, a);
      }
    }
    b.surface = Surf.Wood;
    b.box(0.52, 1.16, 0.05, x + 4.5, PLINTH + 0.6, front + 0.42, '#3f6a5a', -0.3, 0, 0.32);
  }
  for (const [px, z] of [[-13.5, -13], [-9.2, -19.5], [12.2, -15.4], [16.8, -20], [23, -13], [-24, -16]] as const) palm(b, rng, px, z, rng.range(-0.3, 0.3));
}

// ---- The tunnels ----

const STONE = ['#77736a', '#6c685f', '#635f56'];

/**
 * A tunnel's mouth at the origin, facing +z: dressed stone round the arch, wing walls either side,
 * and the bore going back into the dark. `W` is its width, `wing` how far the walls run on.
 */
function portal(b: GeoBuilder, glow: GeoBuilder, W: number, spring: number, rise: number, wing: number): number {
  const top = spring + rise + 1.3;
  const deep = 18;
  b.surface = Surf.Rock;
  for (const s of [-1, 1]) {
    b.box(wing, top, 0.7, s * (W / 2 + wing / 2), top / 2, -0.35, '#5f5b53');
    // A buttress at each end, battered.
    b.box(0.9, top + 0.1, 1, s * (W / 2 + wing - 0.2), top / 2, 0, '#6c685f', -0.03, 0, 0);
    for (let i = 0; i < 6; i++) b.rbox(0.6 + (i % 2) * 0.24, spring / 6 - 0.02, 0.5, s * (W / 2 + 0.34 + (i % 2) * 0.12), (i + 0.5) * (spring / 6), 0.02, STONE[i % 3]!, 0.03, 1);
  }
  const n = 9;
  for (let i = 0; i < n; i++) {
    const x = -W / 2 + ((i + 0.5) * W) / n;
    const y = spring + rise * Math.sqrt(Math.max(0, 1 - (x / (W / 2)) ** 2));
    b.box(W / n + 0.02, top - y + 0.25, 0.64, x, (top + y - 0.25) / 2, -0.35, '#5f5b53');
  }
  const arch = 13;
  for (let i = 0; i < arch; i++) {
    const a = (Math.PI * (i + 0.5)) / arch;
    b.rbox(0.72, (Math.PI * (W + rise * 2)) / 4 / arch + 0.18, 0.62, Math.cos(a) * (W / 2 + 0.3), spring + Math.sin(a) * (rise + 0.3), 0.03, STONE[i % 3]!, 0.04, 1, 0, 0, a);
  }
  b.box(W + wing * 2 + 0.6, 0.34, 1.1, 0, top + 0.12, -0.2, '#837e73');
  // The bore: lining that darkens with every bay.
  const dark = ['#090a0c', '#0f1012', '#17181a', '#212224', '#2f2f2e', '#403e3a'];
  b.surface = Surf.None;
  vault(b, W + 0.04, spring, rise, -deep, -0.4, dark, dark.length);
  for (let q = 0; q < dark.length; q++) {
    const len = (deep - 0.4) / dark.length;
    const z = -deep + (q + 0.5) * len;
    for (const s of [-1, 1]) b.box(0.3, spring + 0.1, len, s * (W / 2 + 0.14), spring / 2, z, dark[q]!);
    b.box(W, 0.05, len, 0, 0.005, z, dark[q]!);
  }
  glow.box(W + 1, top, 0.1, 0, top / 2, -deep, '#050608');
  // Lamps along the wall: one still burns, a long way in.
  for (let i = 0; i < 3; i++) {
    const on = i === 1;
    (on ? glow : b).box(0.08, 0.14, 1.1, -W / 2 + 0.1, spring - 0.3, -3.5 - i * 4.4, on ? '#d98a3c' : '#26282a');
  }
  return top;
}

/** The cut hillside a tunnel goes into: basalt either side and over the arch, scrub hanging off it. */
function cutting(k: SetKit, z: number, gap: [number, number], top: number, cx: number, over: number): void {
  const { b, rng } = k;
  for (const [x0, x1, dz] of [[-40, gap[0], 0], [gap[1], 42, 0]] as const) {
    const cliff = new GeoBuilder();
    ghatCliff(cliff, rng, -1, 0, x1 - x0);
    const g = cliff.build();
    b.addBuilt(g, new THREE.Matrix4().makeRotationY(-Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(x0, 0, z + dz)));
    g.dispose();
  }
  const w = gap[1] - gap[0] + 5;
  b.surface = Surf.Rock;
  const cols = ['#5a5048', '#665a4e', '#4f4740'];
  for (let i = 0; i < 4; i++) b.crag(w / 4 + 1.6, 5.4, 7, gap[0] - 2.5 + ((i + 0.5) * w) / 4, top + 2.3 + (i % 2) * 0.5, z + over - 4.4, cols[i % 3]!, i * 3 + 1);
  for (let i = 0; i < 3; i++) b.crag(w / 3 + 2, 5, 7, gap[0] - 2.5 + ((i + 0.5) * w) / 3, top + 6.6, z + over - 6.6, cols[(i + 1) % 3]!, i * 7 + 2);
  b.surface = Surf.Leaf;
  b.sway = 0.4;
  for (let i = 0; i < 30; i++) b.puff(rng.range(0.4, 0.95), cx + rng.range(-w / 2, w / 2), top + rng.range(0.1, 0.9) + (i % 3) * 0.3, z + over - rng.range(0.4, 2), pick(rng, ['#3a5630', '#466a38', '#2f4a2a', '#58743c']), 0.8, i);
  for (let i = 0; i < 14; i++) {
    const s = i % 2 ? 1 : -1;
    b.puff(rng.range(0.4, 0.8), s > 0 ? gap[1] + rng.range(-0.6, 1.4) : gap[0] - rng.range(-0.6, 1.4), rng.range(0.2, 1), z + over + rng.range(0.4, 1.6), pick(rng, ['#3a5630', '#466a38', '#58743c']), 0.8, i + 50);
  }
  b.sway = 0;
  b.surface = Surf.Generic;
}

/** The road tunnel: cars gone in and not come out, a red cross over the lane, the other way round shut with a gate. */
function tunnel(k: SetKit): void {
  const { b, dark } = k;
  const place = k.place ?? 'Tunnel';
  const [x, z, W, wing] = [2.6, -13.4, 11, 2.3];
  k.hold(x - W / 2 - wing / 2, z, wing / 2 + 0.4, 0.8, 'wing');
  k.hold(x + W / 2 + wing / 2, z, wing / 2 + 0.4, 0.8, 'wing');
  let top = 0;
  against(k, x, z, 0, (q) => {
    top = portal(q.b, q.glow, W, 3.3, 3.1, wing);
    // Lane signals on a rail across the arch: closed, and dead.
    q.b.surface = Surf.None;
    q.b.box(W * 0.8, 0.1, 0.1, 0, 5.15, 0.35, '#3a3d40');
    for (const s of [-1, 1]) {
      q.b.rbox(1.1, 1.1, 0.2, s * 2.5, 4.55, 0.35, '#17191b', 0.05, 1);
      for (const r of [-1, 1]) (s < 0 ? q.glow : q.b).box(0.92, 0.13, 0.03, s * 2.5, 4.55, 0.47, s < 0 ? '#ff4a34' : '#3a2220', 0, 0, (r * Math.PI) / 4);
    }
    // Tail lamps a long way in.
    for (const [tx, tz] of [[-2.6, -8.6], [2.2, -12.4]] as const) for (const s of [-0.55, 0.55]) q.glow.box(0.16, 0.09, 0.04, tx + s, 0.85, tz, '#a02a20');
    q.sign({ title: place.toUpperCase(), bg: '#2f3a3f', fg: '#f4f1e6', w: 6.4, h: 0.72, x: 0, y: top - 0.42, z: 0.04 });
    // The emergency telephone on its post.
    q.b.rbox(0.6, 0.9, 0.3, W / 2 + 1.2, 1.5, 0.42, '#d9702a', 0.05, 1);
    q.b.box(0.12, 1.1, 0.12, W / 2 + 1.2, 0.55, 0.42, '#5a5e62');
    q.sign({ title: 'SOS', bg: '#f4f1e6', fg: '#b8321f', w: 0.46, h: 0.24, x: W / 2 + 1.2, y: 1.74, z: 0.58 });
    q.b.rbox(0.09, 0.3, 0.08, W / 2 + 1.12, 1.42, 0.6, '#1c1e20', 0.03, 1);
    q.glow.ellipsoid(0.07, 0.07, 0.07, W / 2 + 1.2, 2.04, 0.42, '#ffb040', 10);
  });
  k.halo(x - 2.5, 4.55, z + 0.6, 1.3, '#ff4a34');
  k.halo(x + W / 2 + 1.2, 2.04, z + 0.5, 0.5, '#ffb040', 1);
  cutting(k, z + 0.6, [x - W / 2 - wing, x + W / 2 + wing], top, x, 0.2);
  // The slip into the bore, its edge lines, and a car that stopped to think about it.
  b.surface = Surf.Asphalt;
  b.box(W, 0.035, 5.8, x, 0.002, z + 2.6, '#33343a');
  b.surface = Surf.None;
  for (const s of [-1, 1]) b.box(0.14, 0.04, 5.6, x + s * (W / 2 - 0.4), 0.005, z + 2.6, '#c9c5b8');
  for (let i = 0; i < 2; i++) b.box(0.14, 0.04, 1.6, x, 0.005, z + 1.4 + i * 2.8, '#c9c5b8');
  // (Nothing slides along into the hillside to find room.)
  k.hold(x - W / 2 - wing - 17, z, 17, 2.6, 'hill');
  k.park(x + 2.9, z + 2.4, { style: 'sedan', pose: 'parked', yaw: 0.07, door: 1, night: dark, paint: '#8a3a34' }, 31);
  k.park(x - 2.4, z - 1.4, { style: 'taxi', pose: 'parked', yaw: -0.12, door: -1, night: dark }, 12);
  // Round the side: the old road, shut.
  const gx = 13.4;
  const gz = z + 3.4;
  b.surface = Surf.Metal;
  for (const s of [-1, 1]) b.cylinder(0.09, 2, gx + s * 1.75, 1, gz, '#c8b23a', 10);
  const slip = /kamshet/i.test(place);
  // Hung from its left post: the slip road's gate swings back once Raj has the key.
  against(k, gx - 1.7, gz, slip && k.after ? 1.15 : 0, (q) => {
    q.b.surface = Surf.Metal;
    for (const y of [0.35, 1.05, 1.7]) q.b.box(3.4, 0.07, 0.05, 1.7, y, 0, '#6a5a3a');
    for (let i = 0; i < 12; i++) q.b.box(0.04, 1.4, 0.04, 0.15 + i * 0.282, 1.02, 0, '#5a4c32');
    const board = slip ? { title: 'SLIP ROAD LOCKED', sub: 'Keys with tunnel control' } : { title: 'OLD ROAD CLOSED', sub: 'Washed away in the rains' };
    q.sign({ ...board, bg: '#e8d24a', fg: '#1c2028', w: 2.3, h: 0.66, x: 1.4, y: 1.32, z: 0.05 });
  });
  b.surface = Surf.None;
  const lockY = slip && k.after ? 0.84 : 1;
  b.rbox(0.24, 0.26, 0.12, gx + 1.62, lockY, gz + 0.1, '#c9a23c', 0.04, 1);
  b.add(new THREE.TorusGeometry(0.09, 0.02, 6, 14), '#b8bcc0', gx + 1.62, lockY + 0.14, gz + 0.1);
  for (let i = 0; i < 4; i++) {
    b.cylinder(0.17, 0.62, x - 4.4 + i * 1.1, 0.31, -8.5 - (i % 2) * 0.3, '#e0631c', 10, 0.03);
    b.cylinder(0.115, 0.12, x - 4.4 + i * 1.1, 0.36, -8.5 - (i % 2) * 0.3, '#f0ece2', 10, 0.09);
  }
  b.surface = Surf.Generic;
  if (dark) k.lamp(x - 2.5, 4.4, z + 1.6, '#ff5a40', 9);
}

/** Where the line comes out of the hill. */
const MOUTH = [6.4, -17.6] as const;

/** Where the line runs: out of the hill at an angle, round to follow the road. `s` metres from the arch. */
function onLine(s: number): { x: number; z: number; a: number } {
  let [x, z] = [MOUTH[0], MOUTH[1]];
  const heading = (t: number): number => (t < 1 ? 0.61 : t > 14 ? 0 : 0.61 * (1 - (t - 1) / 13));
  const step = s < 0 ? -0.25 : 0.25;
  for (let t = 0; Math.abs(t) < Math.abs(s); t += step) {
    x -= Math.cos(heading(t)) * step;
    z += Math.sin(heading(t)) * step;
  }
  return { x, z, a: heading(s) };
}
/** The way things on the line face, turned from +z. */
const along = (a: number): number => -Math.PI / 2 + a;

/** The Konkan line coming out of its tunnel beside the road, and afterwards the Night Mail on it. */
function rail(k: SetKit): void {
  const { b, dark, rng } = k;
  const train = !!k.after;
  const mouth = onLine(0);
  const wing = 2.4;
  const W = 6.6;
  let top = 0;
  against(k, mouth.x, mouth.z, along(mouth.a), (q) => {
    top = portal(q.b, q.glow, W, 3.4, 2.6, wing);
    q.sign({ title: (k.place ?? 'Rail tunnel').toUpperCase(), sub: '6.5 km', bg: '#efe9d8', fg: '#1c2028', w: 4, h: 0.86, x: 0, y: top - 0.44, z: 0.04 });
  });
  cutting(k, -20, [2.4, 10.6], top, MOUTH[0], 2.2);
  k.hold(MOUTH[0], MOUTH[1], 4, 4, 'mouth');
  // Rock heaped where the wing walls meet the cliff.
  b.surface = Surf.Rock;
  for (let i = 0; i < 9; i++) b.rock(rng.range(1.1, 2), 10.2 + (i % 3) * 1.6, 0.4 + Math.floor(i / 3) * 1.2, -13.6 - Math.floor(i / 3) * 1.4, pick(rng, ['#5a5048', '#665a4e', '#4f4740']), 0.85, i, rng.range(0, 6));
  for (let i = 0; i < 16; i++) b.rock(rng.range(1, 1.9), 3.4 - (i % 5) * 0.7, 0.5 + Math.floor(i / 5) * 1.5, -20 + (i % 3) * 0.4, pick(rng, ['#5a5048', '#665a4e']), 0.85, i + 20, rng.range(0, 6));
  // Ballast, sleepers, rails.
  const end = 46;
  for (let s = -1; s < end; s += 1.6) {
    const p = onLine(s + 0.8);
    b.surface = Surf.Rock;
    b.box(3.5, 0.2, 1.75, p.x, 0.08, p.z, '#5c574f', 0, along(p.a), 0);
    b.box(2.7, 0.16, 1.72, p.x, 0.22, p.z, '#69635a', 0, along(p.a), 0);
    b.surface = Surf.None;
    for (const r of [-0.838, 0.838]) b.box(0.075, 0.14, 1.68, p.x + Math.sin(p.a) * r, 0.42, p.z + Math.cos(p.a) * r, '#8a8f94', 0, along(p.a), 0);
    b.surface = Surf.Concrete;
    for (const e of [-0.52, 0, 0.52]) {
      const q = onLine(s + 0.8 + e);
      b.box(2.5, 0.12, 0.24, q.x, 0.31, q.z, '#8f8a80', 0, along(q.a), 0);
    }
  }
  // Masts, the wire over the line, and a signal: red, until the Mail has the road.
  b.surface = Surf.Metal;
  for (const s of [8, 25, 42]) {
    const p = onLine(s);
    const [mx, mz] = [p.x + Math.sin(p.a) * -2.5, p.z - Math.cos(p.a) * 2.5];
    b.box(0.2, 6.6, 0.2, mx, 3.3, mz, '#8a8f94');
    b.box(0.09, 0.09, 2.9, mx + Math.sin(p.a) * 1.4, 6.1, mz + Math.cos(p.a) * 1.4, '#8a8f94', 0, p.a, 0);
    b.box(0.06, 0.06, 3, mx + Math.sin(p.a) * 1.4, 6.45, mz + Math.cos(p.a) * 1.4, '#8a8f94', 0.12, p.a, 0);
  }
  b.surface = Surf.None;
  for (let s = 0; s < end; s += 2) {
    const [p, q] = [onLine(s), onLine(s + 2)];
    b.tube([[p.x, 5.75, p.z], [q.x, 5.75, q.z]], 0.014, '#6a4a34', 0, 4);
    b.tube([[p.x, 6.35 - Math.sin(((s % 17) / 17) * Math.PI) * 0.35, p.z], [q.x, 6.35 - Math.sin((((s + 2) % 17) / 17) * Math.PI) * 0.35, q.z]], 0.014, '#3a3d40', 0, 4);
  }
  const sig = { x: 6.2, z: -10.4 };
  b.cylinder(0.08, 4.2, sig.x, 2.1, sig.z, '#c8c4b8', 10);
  b.rbox(0.46, 1.2, 0.26, sig.x, 4.5, sig.z, '#17191b', 0.05, 1);
  for (const [i, on] of [train, false, !train].entries()) (on ? k.glow : b).add(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 16), on ? (train ? '#4aff8a' : '#ff4a34') : '#2a2c2e', sig.x, 4.88 - i * 0.36, sig.z + 0.14, Math.PI / 2, 0, 0);
  k.halo(sig.x, train ? 4.88 : 4.16, sig.z + 0.3, 0.8, train ? '#4aff8a' : '#ff4a34');
  if (!train) {
    // A track hand's trolley and lamp, left at the mouth.
    const p = onLine(6);
    against(k, p.x, p.z, along(p.a), ({ b: q }) => {
      q.surface = Surf.Wood;
      for (let i = 0; i < 5; i++) q.box(1.9, 0.06, 0.26, 0, 0.72, -0.6 + i * 0.3, i % 2 ? '#7a5c38' : '#8a6a42');
      q.surface = Surf.None;
      for (const s of [-1, 1]) for (const e of [-0.5, 0.5]) q.add(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 14), '#4a4e50', s * 0.838, 0.62, e, 0, 0, Math.PI / 2);
      q.box(0.5, 0.3, 0.34, 0.5, 0.9, 0.2, '#b8423a');
    });
    return;
  }
  const engine = onLine(17.5);
  against(k, engine.x, engine.z, along(engine.a), (q) => {
    const up = new GeoBuilder();
    const lit = new GeoBuilder();
    locomotive({ b: up, glow: lit, sign: (s) => q.sign({ ...s, y: s.y + 0.5 }) }, 0, 0, 1.4, 6);
    for (const [from, to] of [[up, q.b], [lit, q.glow]] as const) {
      const g = from.build();
      to.addBuilt(g, new THREE.Matrix4().makeTranslation(0, 0.5, 0));
      g.dispose();
    }
    bogies(q.b, 4.2);
  });
  const nose = onLine(23.6);
  k.halo(nose.x, 3.15, nose.z + 0.1, 1.2, '#ffe9b8');
  for (const s of [5.6, -6.2]) {
    const p = onLine(s);
    against(k, p.x, p.z, along(p.a), (q) => coach(q.b, dark ? q.glow : q.b, rng, dark));
  }
}

/** Two sets of wheels under a carriage, `at` metres either side of its middle. */
function bogies(b: GeoBuilder, at: number): void {
  for (const e of [-1, 1]) {
    b.surface = Surf.None;
    b.box(2, 0.3, 2.3, 0, 0.66, e * at, '#26282a');
    for (const s of [-1, 1]) for (const w of [-0.75, 0.75]) b.add(new THREE.CylinderGeometry(0.36, 0.36, 0.12, 18), '#3a3d40', s * 0.838, 0.72, e * at + w, 0, 0, Math.PI / 2);
  }
}

const windowFolk = new Map<string, THREE.BufferGeometry>();

/** A passenger from the waist up, looking out of a window; `reach`: an arm out of it, palm up. */
function atWindow(who: number, reach: boolean): THREE.BufferGeometry {
  const key = `${Figure.crowdDetail}|${who}|${reach}`;
  let g = windowFolk.get(key);
  if (!g) {
    g = stillBody({ ...passerbyLook(new Rng(510 + who * 23), true), rightArm: true, height: 1 }, (f) => {
      if (!reach) return;
      f.armR.rotation.set(-1.25 - (who % 3) * 0.12, 0, 0);
      f.foreR.rotation.x = -0.25;
      f.handR.rotation.y = Math.PI / 2;
    }, Figure.crowdDetail, 0.86);
    windowFolk.set(key, g);
  }
  return g;
}

/** A sleeper coach of the Night Mail, a hand out of every other window. */
function coach(b: GeoBuilder, glow: GeoBuilder, rng: Rng, dark: boolean): void {
  const [hw, len] = [1.45, 10.6];
  bogies(b, 3.8);
  b.surface = Surf.None;
  b.rbox(hw * 2, 1.15, len, 0, 1.35, 0, '#2f4a6a', 0.06, 1);
  b.rbox(hw * 2, 0.62, len, 0, 3.0, 0, '#2f4a6a', 0.06, 1);
  b.rbox(hw * 2 - 0.1, 0.34, len - 0.1, 0, 3.4, 0, '#8f979c', 0.16, 2);
  b.box(hw * 2 + 0.02, 0.12, len - 0.1, 0, 1.78, 0, '#c9bd98');
  b.box(hw * 2 - 0.5, 0.9, len - 0.3, 0, 2.3, 0, dark ? '#4a3a26' : '#1d2226');
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) {
    const z = -len / 2 + 0.95 + i * 1.245;
    b.box(0.08, 0.96, 0.34, s * (hw - 0.03), 2.28, z - 0.62, '#2f4a6a');
    if (i === 7) b.box(0.08, 0.96, 0.34, s * (hw - 0.03), 2.28, z + 0.62, '#2f4a6a');
    if (dark) glow.box(0.02, 0.8, 0.82, s * (hw - 0.3), 2.28, z, '#c98f4a');
    for (let q = 0; q < 3; q++) b.box(0.025, 0.02, 0.92, s * (hw - 0.01), 2.02 + q * 0.18, z, '#8f979c');
    if (rng.chance(0.3)) continue;
    // A face at the window and an arm out of it, palm up.
    b.addBuilt(atWindow(rng.int(0, 6), rng.chance(0.65)), new THREE.Matrix4().makeRotationY((s * Math.PI) / 2).setPosition(s * (hw - 0.3), 0.87 + rng.range(-0.04, 0.03), z + 0.05));
  }
}

/** Above Ghoti: Rekha's blue house by the school, the lamp over its door lit in daylight. */
function bluehouse(k: SetKit): void {
  const { b, glow, rng } = k;
  const x = 2.2;
  const front = house(k, {
    x, z: -16, w: 9, d: 5.4, eave: 2.8, rise: 1.7, wall: '#5f97b8', dado: '#2f5f86', line: '#efe8d2', tile: ['#7a4632', '#955640'], timber: '#4a2f1e', shutter: '#d9a92a',
    windows: [-3, 3], lit: [0, 1], door: 1.2, open: true, posts: 5,
  });
  // She always leaves the light on.
  b.surface = Surf.None;
  b.cylinder(0.05, 0.2, x, 2.42, front + 1.2, '#2a2d30', 8);
  glow.ellipsoid(0.09, 0.12, 0.09, x, 2.24, front + 1.2, '#ffe0a0', 12);
  k.halo(x, 2.24, front + 1.3, 0.9, '#ffd890');
  garland(b, x - 0.75, x + 0.75, PLINTH + 2.16, front + 0.18, 0.14);
  basil(b, x - 2.4, -10.8);
  for (const px of [1.6, 2.5, 3.4]) pot(b, rng, x + px, PLINTH, front + PORCH - 0.35);
  // A small boy's bicycle and his cricket stumps chalked on the wall.
  b.surface = Surf.None;
  for (const e of [-0.42, 0.42]) b.add(new THREE.TorusGeometry(0.26, 0.025, 6, 18), '#1c1e20', x - 3.4 + e, 0.72, front + 1.5, 0.12, 0, 0);
  b.tube([[x - 3.82, 0.72, front + 1.5], [x - 3.5, 1.06, front + 1.46], [x - 3.1, 1.06, front + 1.46], [x - 2.98, 0.72, front + 1.5]], 0.022, '#c8382c', 0.05, 7);
  b.tube([[x - 3.82, 0.72, front + 1.5], [x - 3.38, 0.74, front + 1.5], [x - 3.1, 1.08, front + 1.46]], 0.02, '#c8382c', 0.05, 7);
  b.box(0.02, 0.02, 0.42, x - 3.08, 1.2, front + 1.45, '#8f979c');
  for (let i = 0; i < 3; i++) b.box(0.035, 0.75, 0.01, x + 1.35 + i * 0.13, 0.85, front + 0.035, '#efe8d2');
  // The school next door: long, yellow, its board and its bell.
  const sx = 17;
  const sz = -18;
  const ry = -0.18;
  against(k, sx, sz, ry, (q) => {
    q.b.surface = Surf.Plaster;
    q.b.box(13, 3.2, 5, 0, 1.6, 0, '#d9b45a');
    q.b.box(13.04, 0.9, 5.04, 0, 0.45, 0, '#a8683a');
    for (let i = 0; i < 6; i++) {
      const wx = -5.3 + i * 2.12;
      if (i === 2) q.b.box(1, 2.1, 0.06, wx, 1.05, 2.53, '#3f5f7a');
      else {
        q.b.box(1.2, 1, 0.08, wx, 1.9, 2.51, '#efe8d2');
        q.b.box(1.02, 0.84, 0.05, wx, 1.9, 2.54, '#26323a');
      }
    }
    slope(q.b, 13.8, 0, 4.7, 0, 3.05, 3.1, '#7a4632', '#955640');
    slope(q.b, 13.8, 0, 4.7, 0, 3.05, -3.1, '#7a4632', '#955640');
    q.sign({ title: 'Z. P. PRIMARY SCHOOL', sub: 'Ghoti', bg: '#2f5f3a', fg: '#f4f1e6', w: 4, h: 0.66, x: 2.2, y: 2.78, z: 2.62 });
  });
  k.hold(sx, sz, 7, 3.4, 'school');
  frontWall(b, rng, 'stone', -9.8, [[-34, x - 1.4], [x + 1.4, 34]]);
  b.surface = Surf.None;
  crop(b, rng, -34, -5.4, -19, -10.8, 200, 0.75, ['#5c7f3a', '#6d9044', '#4f7032', '#87a352']);
  regionTree(b, rng, 'ghat', -5.6, -18, 1.1);
  regionTree(b, rng, 'city', 9.2, -13.6, 1);
  poles(b, -21, -42, 42);
  shrub(b, rng, 6.9, -11, 1.1);
}

/** A piece built at the origin, drawn at `size` of its own and set down at (x, y, z). */
function scaled(k: SetKit, x: number, y: number, z: number, size: number, ry: number, build: (q: { b: GeoBuilder; glow: GeoBuilder }) => void): void {
  const q = { b: new GeoBuilder(), glow: new GeoBuilder() };
  build(q);
  const m = new THREE.Matrix4().makeRotationY(ry).scale(new THREE.Vector3(size, size, size)).setPosition(x, y, z);
  for (const [from, to] of [[q.b, k.b], [q.glow, k.glow]] as const) {
    const g = from.build();
    if (g.getAttribute('position')?.count) to.addBuilt(g, m);
    g.dispose();
  }
}

/** A young palm: short enough that its head is in the picture from across the road. */
const youngPalm = (k: SetKit, x: number, z: number, lean: number, size: number, y = 0): void => scaled(k, x, y, z, size, 0, ({ b }) => palm(b, k.rng, 0, 0, lean));

/** A plank river boat, as every village on the Deccan rivers has: tarred, wide, two oars. */
const riverBoat = { kind: 'river', fine: true, paint: '#4a3524', trim: '#8a6a44', len: 6.4 } as const;

/**
 * The river: a stone ghat going down to brown water, thatched huts along the bank and the far side
 * in trees. On the Girna there is an island with a village on it; at Karad the bridge crosses over,
 * full of them, and a school bus waits on the other bank.
 */
function riverbank(k: SetKit): void {
  const { b, glow, rng, dark } = k;
  const krishna = !!k.place?.includes('Krishna');
  const Y = -0.9;
  k.water(-14.4, -110, Y, dark ? (krishna ? '#33525e' : '#5c6076') : krishna ? '#4a6a66' : '#5a6f5c', true);
  b.surface = Surf.Sand;
  const gx = 5.4;
  // The bank goes down into the water on either side of the steps.
  for (const e of [-1, 1]) b.box(100, 0.9, 5, gx + e * 54.2, -1.22, -14.6, '#6a5a42', -0.303, 0, 0);
  // The ghat: broad steps between two stone posts, worn in the middle.
  b.surface = Surf.Rock;
  for (let i = 0; i < 6; i++) for (let q = 0; q < 7; q++) b.rbox(1.18, 0.24, 0.74, gx - 3.6 + q * 1.2, 0.05 - i * 0.2, -11.2 - i * 0.72, ['#8f8778', '#988f80', '#857d6f', '#7c7466'][(i * 2 + q) % 4]!, 0.03, 1);
  for (const e of [-1, 1]) {
    b.rbox(0.6, 0.9, 0.6, gx + e * 4.7, 0.4, -11.2, '#8a8272', 0.04, 1);
    b.rbox(0.74, 0.16, 0.74, gx + e * 4.7, 0.92, -11.2, '#9a9284', 0.03, 1);
    b.lathe([[0.001, 0.34], [0.12, 0.28], [0.2, 0.12], [0.14, 0]], gx + e * 4.7, 1, -11.2, '#8a8272', 1, 14);
  }
  b.surface = Surf.Generic;
  for (const [hx, hz, s] of [[-17.6, -11.2, 0], [-6.6, -11.6, 2], [15.6, -11.4, 1]] as const) {
    k.hold(hx, hz, 2.2, 1.7, 'hut');
    hut(k, hx, hz, 2, 1.6, s);
    if (dark) {
      // The hurricane lamp by the door.
      glow.cylinder(0.045, 0.09, hx + 1.22, 1.5, hz + 1.27, '#ffd080', 8);
      lamp(k, hx + 1.22, 1.5, hz + 1.36, 7);
    }
  }
  netRack(b, -2.6, -11.6, 1.1, 2);
  if (dark && krishna) {
    // A storm lantern on a pole by the steps: the children are loaded by it.
    b.cylinder(0.035, 2.5, 8.6, 1.25, -11.9, '#6a4a2e', 8);
    b.tube([[8.6, 2.42, -11.9], [8.4, 2.5, -11.8], [8.24, 2.4, -11.74]], 0.018, '#4a3a2a', 0.2, 6);
    glow.cylinder(0.05, 0.13, 8.24, 2.2, -11.74, '#ffd080', 10);
    b.cylinder(0.075, 0.035, 8.24, 2.29, -11.74, '#2f3a40', 12);
    b.cylinder(0.075, 0.05, 8.24, 2.1, -11.74, '#2f3a40', 12);
    lamp(k, 8.0, 2.3, -11.2, 26);
  }
  // The far bank.
  b.surface = Surf.Grass;
  // (After dark the haze ends the view at the village on the horizon, 35 m off: the far bank lies before it.)
  const far = krishna ? -38 : -66;
  b.box(220, 2.4, 16, 0, -0.5, far, krishna ? '#3a4630' : '#5a6a3e');
  b.surface = Surf.Generic;
  for (let i = 0; i < 17; i++) regionTree(b, rng, 'deccan', -52 + i * 6.6 + rng.range(-2, 2), far + 1 - rng.range(0, 7), 1.5);
  const out = k.after ? (krishna ? 1 : 2) : 0;
  if (krishna) {
    // The bridge, on its piers, and along its rail the ones who cannot get down.
    const [bx, by] = [14.5, 3.1];
    b.surface = Surf.Concrete;
    for (let z = -17; z >= -40; z -= 11) b.box(4.4, 6.4, 1.5, bx, by - 3.9, z, '#8a867c');
    b.box(7, 0.6, 34, bx, by, -27, '#94908a');
    for (let z = -10.6; z >= -43; z -= 1.8) b.box(0.12, 0.9, 0.12, bx - 3.3, by + 0.7, z, '#c8c2b4');
    b.box(0.14, 0.12, 34, bx - 3.3, by + 1.15, -27, '#c8c2b4');
    b.surface = Surf.Generic;
    const dead = Array.from({ length: 5 }, (_, v) => stillBody(zombieLook(v === 3 ? 'brute' : 'walker', v * 2), (f) => {
      f.armL.rotation.x = -0.5 - v * 0.2;
      f.armR.rotation.x = -1.3 + v * 0.15;
      f.head.rotation.z = v % 2 ? 0.25 : -0.2;
    }, 'box'));
    for (let i = 0; i < 26; i++) {
      const at = new THREE.Vector3(bx - 2.7 + rng.range(0, 1.6), by + 0.3, -11.4 - i * 1.15 + rng.range(-0.4, 0.4));
      b.addBuilt(dead[rng.int(0, dead.length)]!, new THREE.Matrix4().makeRotationY(-Math.PI / 2 + rng.range(-0.5, 0.5)).setPosition(at));
    }
    for (const g of dead) g.dispose();
    // The school bus over there, its lights flashing once they are across.
    b.surface = Surf.None;
    const [sx, sz] = [3.4, -31.6];
    b.rbox(7.4, 1.9, 2.3, sx, 2.1, sz, '#d9a21e', 0.2, 2);
    b.box(7.42, 0.14, 2.32, sx, 1.75, sz, '#1c1c1f');
    for (let i = 0; i < 6; i++) (dark ? glow : b).box(0.86, 0.62, 0.04, sx - 2.9 + i * 1.12, 2.5, sz + 1.17, dark ? '#c89a5a' : '#26323a');
    for (const wx of [-2.3, 2.4]) b.add(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 14), '#17181a', sx + wx, 1.1, sz + 1.1, Math.PI / 2, 0, 0);
    b.surface = Surf.Generic;
    for (const lx of [-3.78, 3.78]) {
      glow.ellipsoid(0.16, 0.16, 0.1, sx + lx, 1.9, sz + 1.2, '#ffcf70', 8);
      k.halo(sx + lx, 1.9, sz + 1.4, k.after ? 2.6 : 1.2, '#ffcf70', k.after ? 1 : 0.1);
    }
    if (dark) k.lamp(sx - 3.9, 1.9, sz + 2.6, '#ffcf90', 30);
  } else {
    // The island where the dead do not come, smoke over its roofs.
    b.blob(8.5, 5, Y - 1.4, -40, '#5f6b42', 0.3);
    b.blob(6, -4, Y - 1, -41, '#667247', 0.3);
    for (const [ix, iz] of [[3.4, -38.4], [7.6, -39.2], [10, -37.8]] as const) hut(k, ix, iz, 1.6, 1.3, Math.round(ix));
    for (const [ix, iz] of [[0.6, -40], [-3.4, -41], [12, -40.4], [5.6, -42]] as const) regionTree(b, rng, 'deccan', ix, iz, 1.1);
  }
  if (!krishna) {
    // A stone ledge at the top of the steps, worn smooth by everyone who ever waited for a boat here.
    b.surface = Surf.Rock;
    for (let i = 0; i < 4; i++) b.rbox(1.06, 0.42, 0.44, 3.62 + i * 1.08, 0.21, -10.84, ['#8f8778', '#857d6f', '#988f80', '#8a8272'][i]!, 0.04, 2);
    b.surface = Surf.Generic;
  }
  // His boat: hauled up on the steps with nothing to row it, tied up along the lowest of them while
  // the children get in, just off them with his family aboard, or away over the water with all fourteen.
  const up = !out && !krishna;
  const [x, z, yaw] = out === 1 ? [4.4, -20.5, 0.9] : out ? [6.9, -18.1, -0.755] : krishna ? [5.2, -16.15, Math.PI / 2] : [8.25, -14.8, Math.PI];
  // (The steps go down 0.2 in every 0.72: he has her keel along their edges.)
  addBoat(b, rng, { ...riverBoat, afloat: !up, oars: !up }, x, up ? -0.75 : Y, z, yaw, 0, up ? -0.271 : 0);
  if (!out) {
    // Her line, up to the post.
    const bow = up ? [8.25, 0.42, -11.75] : [2.1, Y + 0.6, -16.1];
    const post = up ? [gx + 4.7, 0.62, -11.2] : [gx - 4.7, 0.62, -11.2];
    b.tube([bow as [number, number, number], [(bow[0]! + post[0]!) / 2, (bow[1]! + post[1]!) / 2 - 0.28, (bow[2]! + post[2]!) / 2], post as [number, number, number]], 0.016, '#a8946a', 0.3, 5);
    // Two turns round the post, which is square.
    for (const y of [0.57, 0.62]) b.tube([[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].flatMap(([cx, cz], i, all) => {
      const next = all[i + 1];
      const p = (u: number, v: number): [number, number, number] => [post[0]! + u * 0.315, y, post[2]! + v * 0.315];
      return next ? [p(cx!, cz!), p((cx! * 3 + next[0]!) / 4, (cz! * 3 + next[1]!) / 4), p((cx! + next[0]! * 3) / 4, (cz! + next[1]! * 3) / 4)] : [p(cx!, cz!)];
    }), 0.018, '#a8946a', 0.3, 5);
  }
  // A lantern in the bow, so the bridge does not see them before they are away.
  if (out && dark) {
    glow.ellipsoid(0.08, 0.1, 0.08, x - Math.sin(yaw) * 2.6, Y + 1, z - Math.cos(yaw) * 2.6, '#ffd890', 8);
    k.halo(x - Math.sin(yaw) * 2.6, Y + 1, z - Math.cos(yaw) * 2.5, 1.4, '#ffd890', 0.25);
    k.lamp(x - Math.sin(yaw) * 2.6, Y + 1, z - Math.cos(yaw) * 2.4, '#ffc880', 18);
  }
  if (out === 1) for (let i = 0; i < 6; i++) {
    const t = (i / 5 - 0.5) * 3.6;
    // Ramdas and five of the children in their orange jackets, one of them waving back at the bank.
    const who = passerbyLook(new Rng(77 + i * 19), true);
    const look = i ? { ...who, height: 0.7, top: '#e8641e', topStyle: 'tshirt' as const, extras: [] } : { ...who, sex: 'm' as const, hair: '#c8c4bc', hairStyle: 'short' as const, top: '#5a7a96', topStyle: 'kurta' as const, extras: [] };
    const h = look.height ?? 1;
    const g = seatedBody(look, { x: 0, hipY: 0.5, hipZ: 0, lean: 0.05, hand: [0.16 * h, 0.5 + 0.1 * h, -0.34 * h], foot: [0.1, 0.12, -0.42 * h], splay: 0.15 }, i === 2 ? (f) => {
      f.armR.rotation.set(-2.7, 0, 0.35);
      f.foreR.rotation.set(-0.3, 0, 0);
    } : undefined, 'box');
    b.addBuilt(g, new THREE.Matrix4().makeRotationY(yaw + (i === 2 ? Math.PI : 0)).setPosition(x - Math.sin(yaw) * t + (i % 2 ? 0.16 : -0.16), Y, z - Math.cos(yaw) * t));
    g.dispose();
  }
  // Over the flood mark: a driftwood log, reeds.
  b.surface = Surf.Wood;
  b.add(new THREE.CylinderGeometry(0.16, 0.22, 3, 9), '#6a5a48', -9.6, 0.12, -12.4, 0, 0.4, Math.PI / 2);
  b.surface = Surf.Leaf;
  for (let i = 0; i < 70; i++) {
    const s = i % 2 ? 1 : -1;
    b.box(0.03, rng.range(0.7, 1.4), 0.02, (s < 0 ? -12.2 : 19) + rng.range(-6, 6), 0.1, -13.6 - rng.range(0, 1.6), i % 3 ? '#6a7a3c' : '#8a8a4c', rng.range(-0.14, 0.14), rng.range(0, 3), rng.range(-0.18, 0.18));
  }
  b.surface = Surf.Generic;
  for (const [tx, tz] of [[-24, -11], [-10.8, -11.4], [21, -12], [31, -11]] as const) regionTree(b, rng, 'deccan', tx, tz, 1.2);
}

/** Wrecks from one side of the road to the other, on a flyover, a river bridge or at the border post, and Kale's pickup beyond them. */
function roadblock(k: SetKit): void {
  const { b, glow, rng, dark } = k;
  const river = /bridge/i.test(k.place ?? '');
  const border = /border/i.test(k.place ?? '');
  // Every lane taken: a truck slewed right across the middle, cars run into it from both ends.
  // Kale's pickup is there first; the wrecks lie round it.
  k.hold(17.2, -5.0, 1.5, 2.8, 'pickup');
  k.park(5.1, -4.9, { style: 'truck', pose: 'parked', yaw: 0.2, door: 0, night: dark }, 5);
  k.park(12.3, -2.8, { style: 'sedan', pose: 'parked', yaw: 1.05, door: 0, night: dark, paint: '#8a9098' }, 11);
  k.park(13, -5.9, { style: 'hatch', pose: 'burnt', yaw: 1.9, door: 0, night: dark }, 31);
  k.park(13.6, -1.0, { style: 'van', pose: 'parked', yaw: -0.4, door: 0, night: dark, paint: '#5a7a96' }, 23);
  k.park(21.6, -3.2, { style: 'taxi', pose: 'side', yaw: 0.3, door: 0, night: dark }, 17);
  // Tyres stacked in the gaps by hand, so that nobody squeezes through.
  b.surface = Surf.None;
  for (const [tx, tz, n] of [[7.3, -5.9, 2], [7.7, -5.2, 1], [9.1, -3.2, 3], [2.6, -6.6, 3]] as const) for (let i = 0; i < n; i++) b.add(new THREE.TorusGeometry(0.27, 0.115, 10, 22).rotateX(Math.PI / 2), '#1d1e20', tx + (i % 2) * 0.05, 0.12 + i * 0.22, tz);
  b.surface = Surf.Generic;
  // The same yellow pickup, broadside, with its bed full of cans.
  const p = new GeoBuilder();
  p.surface = Surf.None;
  pickup(p, '#e0a81c');
  for (const [x, z, c] of [[-0.45, 1.0, '#2f5f9a'], [0.4, 1.15, '#a83a2c'], [-0.2, 2.0, '#6a6e72']] as const) p.cylinder(0.28, 0.85, x, 1.34, z, c, 18);
  const g = p.build();
  b.addBuilt(g, new THREE.Matrix4().makeRotationY(-0.18).setPosition(17.2, 0, -5.0));
  g.dispose();
  if (border) {
    // The two states' post: an office each side of a pole that nobody lifts any more, under one long roof.
    k.hold(-2.5, -13.6, 4.4, 2, 'post');
    b.surface = Surf.Plaster;
    b.box(8, 2.9, 3.4, -2.5, 1.45, -13.6, '#efe9da');
    b.box(8.02, 0.8, 3.42, -2.5, 0.4, -13.6, '#2f6fa0');
    b.surface = Surf.None;
    for (const wx of [-5.4, -3.9, -1.1, 0.4]) {
      b.box(1.0, 0.95, 0.06, wx, 1.75, -11.88, '#26313a');
      b.box(1.12, 0.07, 0.14, wx, 1.24, -11.86, '#d8d2c4');
      for (let i = 0; i < 4; i++) b.box(0.025, 0.95, 0.03, wx - 0.36 + i * 0.24, 1.75, -11.84, '#8a8f94');
    }
    b.box(0.95, 2.05, 0.06, -2.5, 1.03, -11.87, '#5a3a26');
    b.box(9.4, 0.12, 5.4, -2.5, 3.1, -12.7, '#a2452e', 0.05);
    for (const px of [-6.8, -2.5, 1.8]) b.cylinder(0.07, 3, px, 1.5, -10.3, '#c8c2b4', 12);
    k.sign({ title: 'GOA BORDER CHECK POST', sub: 'Stop · Show papers', bg: '#1f5a8a', fg: '#ffffff', w: 5.4, h: 0.78, x: -2.5, y: 2.62, z: -10.02 });
    b.box(0.34, 1.05, 0.34, 1.9, 0.53, -8.55, '#e8c020');
    for (let i = 0; i < 9; i++) b.box(0.08, 0.08, 0.62, 1.9 + i * 0.02, 1.1 + Math.sin(0.12) * i * 0.6, -8.4 + i * 0.6, i % 2 ? '#f4f2ee' : '#c8281f', -0.12);
    b.surface = Surf.Generic;
    for (const [px, pz, lean] of [[-14, -12, 0.2], [6.5, -13.4, -0.24], [22, -11.5, 0.26], [-24, -13.5, -0.2]] as const) palm(b, rng, px, pz, lean);
    return;
  }
  // The parapet at the edge of the deck, its lamp posts, and what lies under it.
  b.surface = Surf.Concrete;
  b.box(200, 0.55, 0.34, 0, 0.27, -8.75, '#a8a294');
  b.box(200, 1.3, 0.5, 0, -0.67, -8.95, '#8a857a');
  b.surface = Surf.None;
  for (let x = -60; x <= 60; x += 2.4) b.box(0.09, 0.62, 0.09, x, 0.84, -8.75, '#c8c2b4');
  for (const y of [0.8, 1.14]) b.add(new THREE.CylinderGeometry(0.035, 0.035, 160, 8).rotateZ(Math.PI / 2), '#c8c2b4', 0, y, -8.75);
  for (let x = -39; x <= 45; x += 14) {
    b.cylinder(0.075, 6.2, x, 3.1, -8.95, '#6f747a', 12, 0.05);
    b.tube([[x, 6.1, -8.95], [x, 6.5, -8.5], [x, 6.55, -7.4]], 0.04, '#6f747a', 0.4, 6);
    b.rbox(0.24, 0.09, 0.56, x, 6.53, -7.2, '#4c5054', 0.03, 1);
  }
  b.surface = Surf.Generic;
  if (river) {
    k.water(-9.2, -130, -6.2, '#4a6a66', true);
    b.surface = Surf.Grass;
    for (const [z, h] of [[-62, 2.4], [-68, 4]] as const) b.box(240, h, 10, 0, -6 + h / 2, z, '#4e5a3a');
    b.surface = Surf.Rock;
    for (let i = 0; i < 16; i++) b.rock(1.1 + (i % 4) * 0.5, -46 + i * 6.3 + (i % 3) * 1.4, -6.2, -17 - ((i * 7) % 5) * 7, i % 2 ? '#4a4c46' : '#5a5a50', 0.5, i, i);
    b.surface = Surf.Generic;
    for (let i = 0; i < 20; i++) regionTree(b, rng, 'deccan', -66 + i * 7 + rng.range(-2, 2), -61 - rng.range(0, 8), 1.7);
    // The old low bridge, upstream, a line of stone arches.
    b.surface = Surf.Rock;
    b.box(120, 0.7, 3.4, 0, -2.6, -44, '#7a7264');
    for (let x = -54; x <= 54; x += 9) b.box(2, 3.6, 3.2, x, -4.5, -44, '#6e675a');
    b.surface = Surf.Generic;
    return;
  }
  // The town, seen from over its roofs: tanks, parapets, washing nobody took in.
  const paint = ['#c8b08a', '#b8c0b4', '#d0a890', '#a8b4c0', '#cfc6ae', '#b89a8a'];
  b.surface = Surf.Plaster;
  b.box(220, 0.1, 60, 0, -7.4, -40, '#5a5448');
  for (let row = 0; row < 4; row++) for (let i = 0; i < 13; i++) {
    const [w, d, h] = [rng.range(5, 8), rng.range(5, 7.5), rng.range(3, 6.2) + row * 0.35];
    const [x, z, c] = [-54 + i * 9 + rng.range(-1, 1) + row * 3, -15.5 - row * 10.5 + rng.range(-1, 1), pick(rng, paint)];
    b.box(w, h, d, x, -7.4 + h / 2, z, c);
    b.box(w + 0.2, 0.36, d + 0.2, x, -7.4 + h + 0.1, z, '#e0d8c4');
    b.box(w - 0.2, 0.05, d - 0.2, x, -7.4 + h + 0.27, z, '#8a8478');
    if (i % 3 !== 1) b.cylinder(0.62, 1.05, x + w * 0.26, -7.4 + h + 0.85, z - d * 0.2, i % 2 ? '#1f2226' : '#d8b02a', 14);
    if (i % 4 === 0) for (let q = 0; q < 4; q++) b.box(0.52, 0.66, 0.02, x - w * 0.3 + q * 0.62, -7.4 + h + 0.95, z + d * 0.3, ['#c8506a', '#e8e4da', '#3a7a9a', '#d8a030'][q]!);
    for (let q = 0; q < 3; q++) b.box(0.9, 1.0, 0.05, x - w * 0.3 + q * w * 0.3, -7.4 + h - 1.3, z + d / 2 + 0.02, dark && (i + q + row) % 7 === 0 ? '#d8b070' : '#2a333a');
  }
  b.surface = Surf.Generic;
  for (let i = 0; i < 9; i++) regionTree(b, rng, 'deccan', -48 + i * 12, -22 - (i % 3) * 9, 1.1);
  if (dark) glow.box(0.2, 0.05, 0.4, 3, 6.5, -7.2, '#ffcf8a');
}

/** The beach at Ganpatipule: white sand, palms leaning to the sea, net sheds, and the shrine on the rocks. */
/** How high the sand of the open beach is, down from the flat at z = -11.5 into the sea. */
export const beachAt = (z: number): number => -0.006 - 0.0135 * Math.max(0, -11.5 - z) ** 1.9;

/** Sand that runs down into the water in one soft slope: pale and dry above, darker where the last waves came up to. */
function shoreline(b: GeoBuilder, z0: number, z1: number, sea: number): void {
  const [w, nx, nz] = [130, 65, 20];
  const g0 = new THREE.PlaneGeometry(w, z0 - z1, nx, nz).rotateX(-Math.PI / 2).translate(0, 0, (z0 + z1) / 2);
  const g = g0.toNonIndexed();
  g0.dispose();
  const p = g.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  const [dry, damp, wet, c] = [new THREE.Color('#c6b186'), new THREE.Color('#a8936a'), new THREE.Color('#7f6d4e'), new THREE.Color()];
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    // Low swells along it, none at its top edge, where it meets the flat sand.
    const swell = Math.min(1, (z0 - z) / 2.5) * (0.035 * Math.sin(x * 0.55 + 1) + 0.025 * Math.sin(x * 1.3 + z * 0.8));
    const y = beachAt(z) + swell;
    p.setY(i, y);
    const up = y - sea + 0.05 * Math.sin(x * 0.8);
    c.copy(wet).lerp(damp, Math.min(1, Math.max(0, up / 0.16))).lerp(dry, Math.min(1, Math.max(0, (up - 0.2) / 0.22)));
    c.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  b.addPainted(g);
}

function beach(k: SetKit): void {
  const { b, rng } = k;
  const Y = -0.62;
  k.water(-18, -120, Y, '#2f7f96');
  b.surface = Surf.Sand;
  shoreline(b, -11.5, -24, Y);
  b.surface = Surf.Generic;
  for (const [hx, hz, s] of [[-18, -11.6, 1], [-12.6, -12.4, 0], [13.6, -11.6, 2]] as const) {
    k.hold(hx, hz, 2.2, 1.7, 'hut');
    hut(k, hx, hz, 2, 1.6, s);
  }
  netRack(b, -7.6, -12, 1.2, 1);
  // Rocks running out into the surf, and on them a small white shrine with its flag.
  for (let i = 0; i < 15; i++) b.rock(1 + ((i * 7) % 5) * 0.28, 6.4 + i * 0.95, Y + 0.2, -24.4 - (i % 4) * 1.5 - i * 0.12, i % 2 ? '#3e3a36' : '#4c463f', 0.62, i, i);
  b.rock(3.4, 11, Y - 0.3, -26.8, '#443e38', 0.52, 31, 5);
  b.rock(1.7, 13.6, Y, -25.4, '#4c463f', 0.6, 32, 2);
  b.surface = Surf.Plaster;
  b.rbox(2.4, 0.9, 2.4, 11, 1.1, -26.6, '#d8d0be', 0.04, 1);
  b.rbox(1.7, 1.7, 1.7, 11, 2.4, -26.6, '#efe8d8', 0.04, 1);
  b.box(0.7, 1.1, 0.06, 11, 2.12, -25.74, '#3a2a22');
  b.lathe([[0.03, 1.7], [0.2, 1.45], [0.5, 0.95], [0.78, 0.4], [0.86, 0]], 11, 3.24, -26.6, '#e8903a', 1, 14);
  b.surface = Surf.None;
  b.cylinder(0.025, 1.5, 11, 5.4, -26.6, '#c8a040', 6);
  b.add(new THREE.ConeGeometry(0.24, 0.9, 3), '#e0601e', 11.46, 5.85, -26.6, 0, 0, -Math.PI / 2);
  b.surface = Surf.Generic;
  const paint = { kind: 'trawler', fine: true, paint: '#2e6fb7', trim: '#f2c230', len: 6.8, outboard: true } as const;
  if (k.after) {
    // In the first of the surf, its bow to the open sea, near enough to jump into.
    addBoat(b, rng, { ...paint, afloat: true }, 3.5, Y, -17.9, 0.72);
  } else {
    // She has got it halfway: the groove it cut in the sand runs back up the beach.
    addBoat(b, rng, { ...paint, afloat: false }, 4.7, beachAt(-13.3) - 0.27, -13.3, -0.5, -0.09, -0.04);
    b.surface = Surf.Sand;
    for (const s of [-1, 1]) b.box(0.16, 0.02, 2, 2.6 + s * 0.24, 0, -9.3, '#a08c64', 0, -0.5, 0);
    // The sand it has pushed up on either side of the keel.
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
      const along = 2.7 - i * 0.62;
      const [px, pz] = [4.7 + Math.sin(-0.5) * along + s * 0.62 * Math.cos(0.5), -13.3 + Math.cos(0.5) * along + s * 0.62 * Math.sin(0.5)];
      b.add(new THREE.SphereGeometry(1, 10, 6).scale(0.34 + rng.range(0, 0.1), 0.13 + rng.range(0, 0.05), 0.55).rotateY(-0.5 + rng.range(-0.2, 0.2)), i % 3 ? '#b9a479' : '#b09a70', px, beachAt(pz) - 0.01, pz);
    }
    b.surface = Surf.Generic;
  }
  addBoat(b, rng, { ...konkanLook(rng, false), kind: 'canoe', len: 5.4 }, -4, beachAt(-13) - 0.03, -13, 1.2, -0.2);
  for (let i = 0; i < 10; i++) b.ellipsoid(0.1, 0.08, 0.1, rng.range(-12, 14), 0.03, -9.4 - rng.range(0, 3.4), i % 2 ? '#6a4a30' : '#d8582e', 8);
  for (const [px, pz, lean, s] of [[-15.6, -14.6, -0.2, 0.62], [-9.6, -14.2, 0.26, 0.56], [-2.2, -13.6, -0.28, 0.6], [11.4, -14.6, 0.2, 0.5], [8.4, -13.4, -0.26, 0.6]] as const) youngPalm(k, px, pz, lean, s, beachAt(pz));
  for (const [px, pz, lean] of [[-25, -11, 0.2], [17.4, -10.6, 0.3], [27, -12, -0.2]] as const) palm(b, rng, px, pz, lean);
}

/** The middle of the lens of the lighthouse at Jaitapur. */
export const LENS = [3.4, 7.54, -31.5] as const;

/** The headland at Jaitapur: grass and black rock, the keeper's cottage, and the lighthouse over the sea. */
function headland(k: SetKit): void {
  const { b, rng, dark } = k;
  const lit = dark || !!k.after;
  k.water(-35, -160, -2.4, lit ? '#2a5468' : '#2f7590');
  b.surface = Surf.Rock;
  b.box(200, 3, 3, 0, -1.6, -34.4, '#4a463e', -0.5, 0, 0);
  b.surface = Surf.Generic;
  // Out at the end of the point, so all of it is in the picture.
  const [[x, , z], size] = [LENS, 0.62];
  let y = 0;
  // (Afterwards the light itself comes with the words: it fails, and later it is lit by hand. See lampStop.ts.)
  scaled(k, x, 0, z, size, 0, (q) => ([, y] = lighthouse(q, 0, 0, 2, !k.after)));
  if (!k.after) k.halo(x, y * size, z + 1.4, 2.6, '#fff0c0', 0.12);
  k.hold(-5.4, -15.6, 2.9, 1.9, 'cottage');
  cottage(k, -5.4, -15.6, 2.7, 1.7);
  if (lit) lamp(k, -4.4, 2.1, -13.6, 9);
  // The diesel store: tin over stone, drums by its door.
  k.hold(13.4, -13, 1.9, 1.4, 'store');
  b.surface = Surf.Rock;
  b.box(3.4, 2, 2.4, 13.4, 1, -13, '#77716a');
  b.surface = Surf.None;
  b.box(3.8, 0.08, 2.9, 13.4, 2.14, -12.9, '#8a5038', 0.12, 0, 0);
  b.box(1, 1.6, 0.06, 13, 0.82, -11.77, k.after ? '#1a1a1c' : '#4a5a4e');
  if (k.after) b.box(0.06, 1.6, 0.96, 12.46, 0.82, -11.3, '#4a5a4e', 0, 0.3, 0);
  for (const [dx, dz, c] of [[1.2, -11.4, '#a83a2a'], [1.86, -11.5, '#2f5f7a'], [1.5, -10.8, '#a83a2a']] as const) {
    b.cylinder(0.29, 0.86, 13.4 + dx, 0.43, dz, c, 16);
    for (const r of [0.28, 0.58]) b.ring(0.3, 0.3, 0.03, 13.4 + dx, r, dz, '#2a2c30', 16);
  }
  b.surface = Surf.Generic;
  // The path up to it between whitewashed stones, a low wall along the edge, basalt beyond.
  for (let i = 0; i < 16; i++) for (const s of [-1, 1]) b.rock(0.16, 2.6 + i * 0.05 + s * 0.8, 0.06, -9.6 - i * 1.25, '#e2dccb', 0.7, i * 2 + s, i);
  for (let i = 0; i < 26; i++) b.rock(0.9 + ((i * 7) % 5) * 0.24, -32 + i * 2.7 + Math.sin(i * 2.1), -0.1, -32.6 - (i % 3) * 0.9, i % 2 ? '#3e3d3a' : '#4a4844', 0.7, i, i);
  for (let i = 0; i < 9; i++) b.rock(rng.range(0.3, 0.8), rng.range(-24, 26), 0.02, -rng.range(17, 26), '#55524b', 0.55, i + 60, i);
  b.surface = Surf.Leaf;
  for (let i = 0; i < 240; i++) b.box(0.02, rng.range(0.25, 0.6), 0.02, rng.range(-26, 26), 0.14, -rng.range(9, 25), i % 3 ? '#8a8a4e' : '#6f7a42', rng.range(-0.1, 0.1), rng.range(0, 3), rng.range(0.1, 0.45));
  b.surface = Surf.Generic;
  if (!k.after) addBoat(b, rng, konkanLook(rng, true), -14, -2.4, -62, 1.3);
  for (const [px, pz, s] of [[-13.4, -19, 0.6], [-10.6, -22, 0.55], [10.4, -20, 0.6]] as const) youngPalm(k, px, pz, 0.34, s);
  for (const [px, pz] of [[-20, -13], [21, -14]] as const) palm(b, rng, px, pz, 0.34);
}

export const BUILD_STORY: Record<StorySet, (k: SetKit) => void> = {
  roadblock, farm, wada, hall, villa, tunnel, rail, bluehouse, riverbank, beach, headland,
};
