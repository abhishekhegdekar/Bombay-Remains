import * as THREE from 'three';
import type { Rng } from '../core/rng';
import { signMesh } from './checkpoints';
import { CrowdBuilder, crowdMesh, CrowdMode } from './crowd';
import { canopyTree } from './flora';
import { GeoBuilder } from './geo';
import { Wall, type Opening } from './masonry';
import { ambulanceVan, dealCast } from './props';
import { Figure } from './rig';
import { Surf } from './surfaces';
import { wheelchair } from './wheelchair';

/**
 * The hospital the morning after: five floors of old municipal concrete with the rain's marks down
 * it, the casualty door under its canopy, ambulances in the yard and everybody who has come.
 *
 * Axes: its front stands along z = `FRONT`, facing +z; the middle of the casualty door is x = 0.
 * The name is made up, and the cross on the roof is nobody's emblem.
 */

const FRONT = -28;
const BAY = 3.1;
const FLOOR = 3.5;
const [PLASTER, TRIM, TEAL] = ['#b4ad9b', '#c4bdab', '#3f6b67'];
const WINDOW: Opening = { w: 1.9, sill: 1.05, spring: 2.6, head: 'flat' };
/** Half the width of the casualty door, and how far its passage goes in. */
const DOOR = { half: 2.6, high: 2.9, deep: 7 } as const;

export interface Hospital {
  solid: GeoBuilder;
  glow: GeoBuilder;
  signs: THREE.Mesh | null;
  crowd: THREE.Mesh;
  /** Where the light bars of the ambulances are. */
  bars: Array<{ x: number; z: number }>;
}

/** The front: bays of real wall, each window under its sunshade, with whatever has been hung on it since. */
function front(b: GeoBuilder, glow: GeoBuilder, rng: Rng): void {
  const wall = new Wall(rng, PLASTER, TRIM, Surf.Plaster);
  const half = 9;
  for (let f = 0; f < 5; f++) {
    const y = f * FLOOR;
    for (let k = -half; k <= half; k++) {
      if (f === 0 && Math.abs(k) < 2) continue;
      const x = k * BAY;
      wall.bay(x, y, BAY, FLOOR, WINDOW, 0.16, 0.3);
      const { b: w } = wall;
      // The sunshade, and what the rain has washed down from it and from the sill.
      w.box(WINDOW.w + 0.5, 0.09, 0.6, x, y + WINDOW.spring + 0.2, 0.3, TRIM);
      if (rng.chance(0.55)) {
        const long = rng.range(0.5, 1);
        w.box(rng.range(0.15, 0.6), long, 0.012, x + rng.range(-0.7, 0.7), y + WINDOW.sill - 0.15 - long / 2, 0.006, '#968f7e');
      }
      if (f && rng.chance(0.22)) cooler(w, rng, x + rng.range(-0.35, 0.35), y + 0.5);
      if (rng.chance(0.3)) for (let g = -2; g <= 2; g++) w.box(0.025, 1.5, 0.025, x + g * 0.36, y + 1.82, -0.05, '#5a6468');
    }
    if (f) wall.b.box((half * 2 + 1) * BAY + 0.1, 0.34, 0.16, 0, y, 0.05, TEAL);
  }
  // Teal to the height of a hand, scuffed; the rain pipes down between the bays.
  for (const s of [-1, 1]) {
    const w = 8 * BAY;
    wall.b.box(w, 0.95, 0.05, s * (1.5 * BAY + w / 2), 0.475, 0.02, TEAL);
    for (const k of [3.5, 6.5, 9.4]) {
      wall.b.cylinder(0.07, 5 * FLOOR, s * k * BAY, 2.5 * FLOOR, 0.14, '#7d7a70', 8);
      for (let y = 1; y < 5 * FLOOR; y += 2.4) wall.b.box(0.22, 0.05, 0.1, s * k * BAY, y, 0.08, '#5a5850');
    }
  }
  wall.place(b, glow, 0, 0, FRONT);
  // The rest of the block behind it, its parapet, and what stands on the roof.
  const [wide, tall] = [(half * 2 + 1) * BAY, 5 * FLOOR];
  b.surface = Surf.Plaster;
  for (const s of [-1, 1]) b.box(0.3, tall, 15.7, s * (wide / 2 - 0.15), tall / 2, FRONT - 8.15, PLASTER);
  b.box(wide, 0.3, 15.7, 0, tall - 0.15, FRONT - 8.15, '#77746a');
  b.box(wide + 0.4, 1, 0.3, 0, tall + 0.5, FRONT + 0.05, TRIM);
  b.box(wide + 0.6, 0.14, 0.5, 0, tall + 1.05, FRONT + 0.05, '#a39c8a');
  for (const x of [-21, -18.4, 15, 24]) b.cylinder(1.1, 1.9, x, tall + 1.5, FRONT - 5, '#1d1e22', 16);
  b.box(6, 3, 5, 6, tall + 1.5, FRONT - 7, PLASTER);
  b.surface = Surf.None;
}

/** The outside half of an air conditioner on its two brackets, with the wet mark under it. */
function cooler(b: GeoBuilder, rng: Rng, x: number, y: number): void {
  const was = b.surface;
  b.surface = Surf.None;
  b.rbox(0.82, 0.54, 0.32, x, y, 0.42, '#b9b7ac', 0.04);
  b.cylinder(0.2, 0.02, x - 0.13, y, 0.585, '#6d6f6c', 16);
  const g = new THREE.TorusGeometry(0.2, 0.018, 5, 18);
  b.add(g, '#8a8c88', x - 0.13, y, 0.6);
  for (let i = -2; i <= 2; i++) b.box(0.4, 0.012, 0.012, x - 0.13, y + i * 0.075, 0.605, '#8a8c88');
  for (const s of [-1, 1]) {
    b.box(0.04, 0.04, 0.55, x + s * 0.3, y - 0.29, 0.28, '#4d4f50');
    b.box(0.04, 0.35, 0.04, x + s * 0.3, y - 0.45, 0.04, '#4d4f50');
  }
  b.box(0.12, rng.range(0.4, 0.9), 0.01, x + 0.2, y - 0.8, 0.008, '#8f8878');
  b.surface = was;
}

/** The casualty door: a passage with its tubes on, seen through sliding doors that no longer shut. */
function casualty(b: GeoBuilder, glow: GeoBuilder): void {
  const { half, high, deep } = DOOR;
  const back = FRONT - deep;
  b.surface = Surf.Plaster;
  // Wall round the opening.
  const side = 1.5 * BAY - half;
  for (const s of [-1, 1]) {
    b.box(side, FLOOR, 0.3, s * (half + side / 2), FLOOR / 2, FRONT - 0.15, PLASTER);
    b.box(side, 0.95, 0.05, s * (half + side / 2), 0.475, FRONT + 0.02, TEAL);
    b.box(0.12, high, deep, s * (half + 0.06), high / 2, FRONT - deep / 2, '#a9b0a6');
    b.box(0.14, 1.1, deep, s * (half + 0.05), 0.55, FRONT - deep / 2, '#557a74');
  }
  b.box(half * 2, FLOOR - high, 0.3, 0, (FLOOR + high) / 2, FRONT - 0.15, PLASTER);
  b.box(half * 2, 0.1, deep, 0, high + 0.05, FRONT - deep / 2, '#8f938c');
  b.surface = Surf.Tile;
  b.box(half * 2, 0.04, deep, 0, 0.12, FRONT - deep / 2, '#8d938e');
  b.surface = Surf.None;
  b.box(half * 2, high, 0.1, 0, high / 2, back, '#7f8a84');
  // Two swing doors at its end, with their round panes; tubes along the ceiling.
  for (const s of [-1, 1]) {
    b.box(1.05, 2.2, 0.06, s * 0.55, 1.2, back + 0.08, '#5b7d86');
    glow.add(new THREE.CircleGeometry(0.17, 16), '#b8c8bd', s * 0.55, 1.65, back + 0.12);
    b.box(0.12, 0.3, 0.02, s * 0.16, 1.15, back + 0.12, '#a9adac');
  }
  for (let i = 0; i < 3; i++) glow.box(1.2, 0.05, 0.08, 0, high - 0.05, FRONT - 1.2 - i * 2.2, '#dfe8dc');
  // The sliding doors, pushed back and off their rail.
  for (const s of [-1, 1]) {
    const x = s * (half - 0.45);
    for (const [w, h, dx, y] of [[0.07, 2.6, -0.6, 1.42], [0.07, 2.6, 0.6, 1.42], [1.2, 0.09, 0, 0.18], [1.2, 0.07, 0, 1.2], [1.2, 0.09, 0, 2.68]] as const) b.box(w, h, 0.06, x + dx, y, FRONT + 0.12 + s * 0.05, '#83898b');
  }
  b.box(half * 2 + 0.4, 0.2, 0.24, 0, high - 0.02, FRONT + 0.14, '#6d7375');
}

/** The canopy over the ambulances' bay: a slab on six posts, its beams and tubes, the board on its edge. */
function canopy(b: GeoBuilder, glow: GeoBuilder): void {
  b.surface = Surf.Concrete;
  b.box(14.4, 0.28, 8, 0, 4.1, FRONT + 4, '#8f8b80');
  for (const x of [-6.3, -2.1, 2.1, 6.3]) b.box(0.3, 0.32, 7.8, x, 3.82, FRONT + 4, '#85817a');
  for (const [w, d, x, z] of [[14.6, 0.16, 0, 8.02], [0.16, 8, -7.22, 4], [0.16, 8, 7.22, 4]] as const) {
    b.box(w, 0.95, d, x, 4.35, FRONT + z, TRIM);
    b.box(w + 0.04, 0.12, d + 0.04, x, 3.92, FRONT + z, TEAL);
  }
  for (const x of [-6.3, 6.3]) for (const z of [7.5, 0.7]) {
    b.cylinder(0.2, 3.7, x, 1.85, FRONT + z, '#9d988b', 16);
    // Yellow and black to the height of a bumper, because they have been hit before.
    for (let k = 0; k < 4; k++) b.cylinder(0.208, 0.2, x, 0.32 + k * 0.2, FRONT + z, k % 2 ? '#25262a' : '#b8942e', 16);
  }
  b.surface = Surf.None;
  for (const x of [-4.2, 0, 4.2]) for (const z of [2.2, 5.6]) {
    b.box(1.3, 0.07, 0.16, x, 3.93, FRONT + z, '#8a8d8c');
    glow.box(1.2, 0.05, 0.06, x, 3.88, FRONT + z, '#e6ecdf');
  }
  // The step up under it, and the ramp for the trolleys.
  b.surface = Surf.Concrete;
  b.box(14, 0.12, 8, 0, 0.06, FRONT + 4, '#7d7c77');
  b.box(3.4, 0.1, 1.3, 2.4, 0.03, FRONT + 8.4, '#73726d', 0.09, 0, 0);
  b.surface = Surf.None;
}

/** A row of moulded chairs on one steel bar. */
function chairs(b: GeoBuilder, x: number, z: number, n: number, colour: string): void {
  b.surface = Surf.None;
  const w = 0.56;
  for (let i = 0; i < n; i++) {
    const cx = x + i * w;
    b.rbox(0.46, 0.05, 0.42, cx, 0.45, z, colour, 0.025);
    b.rbox(0.46, 0.4, 0.05, cx, 0.72, z - 0.23, colour, 0.025, 1, -0.16);
  }
  b.box(n * w, 0.05, 0.05, x + ((n - 1) * w) / 2, 0.39, z, '#4d5052');
  for (const k of [0.2, n - 1.2]) {
    b.box(0.05, 0.39, 0.05, x + k * w, 0.2, z, '#4d5052');
    b.box(0.05, 0.04, 0.5, x + k * w, 0.02, z, '#4d5052');
  }
}

/** The yard: worn tar with its bays painted on it, a kerb, a drain, and a rope for a queue that has stopped being one. */
function yard(b: GeoBuilder, rng: Rng): void {
  b.surface = Surf.Asphalt;
  b.box(200, 0.2, 200, 0, -0.1, -40, '#4c4e52');
  b.surface = Surf.Concrete;
  for (const s of [-1, 1]) {
    b.box(24, 0.14, 4.4, s * 19.2, 0.07, FRONT + 2.2, '#77756e');
    for (let k = 0; k < 24; k++) b.box(0.98, 0.17, 0.2, s * (7.7 + k), 0.085, FRONT + 4.5, k % 2 ? '#a8a498' : '#2a2b2e');
  }
  b.surface = Surf.None;
  for (let i = 0; i < 5; i++) b.box(0.12, 0.012, 5.6, -16.8 + i * 5.5, 0.006, -10.6, '#a9a79c');
  for (let i = 0; i < 9; i++) b.box(rng.range(0.6, 2.4), 0.008, rng.range(0.5, 1.8), rng.range(-14, 14), 0.004, rng.range(-15, 2), '#3d3f43');
  for (let i = 0; i < 9; i++) b.box(0.05, 0.02, 0.5, 5.4 + i * 0.1, 0.012, -9, '#232427');
  // Rope and posts.
  for (let i = 0; i < 6; i++) {
    const x = -6 + i * 2.4;
    b.cylinder(0.035, 0.95, x, 0.475, -16.5, '#8d8a7e', 8);
    b.cylinder(0.17, 0.04, x, 0.02, -16.5, '#55564f', 14);
    if (i) b.tube([[x - 2.4, 0.88, -16.5], [x - 1.2, 0.66, -16.5], [x, 0.88, -16.5]], 0.018, '#9a2a22', 0.5, 5);
  }
  // A sheet put up for those still waiting.
  b.surface = Surf.Fabric;
  b.box(10, 0.05, 6.1, 14, 2.75, -20, '#2f5f94', 0.08, 0, 0);
  for (const x of [9, 19]) b.box(0.03, 0.4, 6, x, 2.56, -20, '#28527f', 0.08, 0, 0);
  b.surface = Surf.None;
  for (const [x, z] of [[9, -17], [19, -17], [9, -23], [19, -23]] as const) b.cylinder(0.05, 2.75, x, 1.38, z, '#6d6a60', 8);
}

export function buildHospital(rng: Rng, mat: THREE.Material): Hospital {
  const b = new GeoBuilder();
  const glow = new GeoBuilder();
  yard(b, rng);
  front(b, glow, rng);
  casualty(b, glow);
  canopy(b, glow);
  // On the roof, a white cross on blue.
  const top = 5 * FLOOR;
  b.box(8, 2.6, 0.3, 0, top + 2.7, FRONT - 0.5, '#244f7e');
  for (const x of [-3, 3]) b.box(0.14, 2.6, 0.14, x, top + 1.3, FRONT - 0.8, '#4d5052');
  glow.box(0.5, 1.6, 0.06, -2.7, top + 2.7, FRONT - 0.32, '#d9dcd6');
  glow.box(1.6, 0.5, 0.07, -2.7, top + 2.7, FRONT - 0.32, '#d9dcd6');
  const signs = signMesh([
    { title: 'CASUALTY', sub: 'Open 24 hours', bg: '#e6dfcb', fg: '#9c2a22', w: 4.4, h: 0.86, x: 0, y: 4.36, z: FRONT + 8.115 },
    { title: 'HOSPITAL', bg: '#244f7e', fg: '#d9dcd6', w: 4.8, h: 1.2, x: 1.1, y: top + 2.7, z: FRONT - 0.33 },
    { title: 'AMBULANCES ONLY', bg: '#b8942e', fg: '#1d1e22', w: 1.8, h: 0.45, x: -6.3, y: 2.4, z: FRONT + 7.72 },
    { title: 'KEEP THE DOOR CLEAR', bg: '#c9c3b2', fg: '#244f7e', w: 1.5, h: 0.38, x: 3.6, y: 2.2, z: FRONT + 0.03 },
  ]);
  // The overflow: chairs along the wall, wheelchairs left where they stopped, a trolley with somebody under a sheet, drips.
  chairs(b, 8, FRONT + 0.75, 8, '#8f3a30');
  chairs(b, -13.6, FRONT + 0.75, 6, '#37616e');
  wheelchair(b, -7.5, -25.5, 0.35, { casters: 0.5 });
  wheelchair(b, -8.6, -24.8, -0.5, { casters: -0.9, cloth: '#2b2d31' });
  b.rbox(0.72, 0.1, 2, 4, 0.82, -19.5, '#8fa0a4', 0.04, 1, 0, 0.3, 0);
  b.box(0.6, 0.05, 1.8, 4, 0.45, -19.5, '#6d7375', 0, 0.3, 0);
  for (const [u, v] of [[-0.3, -0.85], [0.3, -0.85], [-0.3, 0.85], [0.3, 0.85]] as const) {
    const [x, z] = [4 + u * Math.cos(0.3) + v * Math.sin(0.3), -19.5 - u * Math.sin(0.3) + v * Math.cos(0.3)];
    b.box(0.04, 0.72, 0.04, x, 0.48, z, '#7f8688');
    b.add(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 12).rotateZ(Math.PI / 2), '#26282b', x, 0.08, z);
  }
  b.surface = Surf.Fabric;
  b.ellipsoid(0.3, 0.17, 0.72, 4 - 0.05, 0.95, -19.65, '#aeb8b6', 16, 0, 0.3, 0);
  b.ellipsoid(0.13, 0.15, 0.16, 4 + 0.24, 0.98, -18.72, '#aeb8b6', 14, 0, 0.3, 0);
  b.surface = Surf.None;
  for (const [x, z] of [[4.75, -19.1], [-10.3, -26.2], [9.6, -20.4]] as const) {
    b.cylinder(0.018, 1.9, x, 0.95, z, '#a3a9aa', 6);
    b.cylinder(0.2, 0.03, x, 0.04, z, '#6d7375', 10);
    b.box(0.34, 0.02, 0.02, x, 1.88, z, '#a3a9aa');
    b.rbox(0.13, 0.22, 0.05, x + 0.14, 1.73, z, '#b9c9c6', 0.02);
  }
  // Notices beside the door.
  for (let i = 0; i < 6; i++) b.box(0.42, 0.58, 0.012, -4.4 + (i % 2) * 0.5 + (i > 3 ? 7.6 : 0), 1.95 - Math.floor((i % 4) / 2) * 0.66, FRONT + 0.012, ['#b9b08c', '#9fb0ba', '#b89f86'][i % 3]!);
  // Ambulances in the yard, their lights going.
  const bars = [-14, -8.5, -3, 2.5].map((x, i) => ambulanceVan(b, glow, x, -12 + (i % 2) * 2, Math.PI + [0.1, -0.06, 0.05, -0.12][i]!, true));
  for (const [x, z, s] of [[-19, -21, 1.05], [23, -22, 1.15], [-30, -20, 0.95]] as const) canopyTree(b, rng, ['#4d7a42', '#5d8a48'], '#5a4632', x, z, 1, s * 1.35, 1);
  // Everybody who has come: in the queue, under the sheet, along the wall.
  const people = new CrowdBuilder();
  const someone = dealCast(rng);
  const waits = (x: number, z: number, ry: number): void => {
    people.add(new Figure(someone(), mat, undefined, 'crowd'), x, z, ry, { mode: rng.chance(0.25) ? CrowdMode.Phone : CrowdMode.Idle, seed: rng.next() });
  };
  const [queue, under, along] = GeoBuilder.leafFine ? [9, 8, 6] : [8, 4, 3];
  for (let i = 0; i < queue; i++) waits(-8.6 + i * 2.05 + rng.range(-0.3, 0.3), -15.4 + rng.range(-0.5, 0.4), Math.PI + rng.range(-0.5, 0.5));
  for (let i = 0; i < under; i++) waits(9.8 + rng.range(0, 8.2), -18.2 - rng.range(0, 4.4), rng.range(-2.6, 2.6));
  for (let i = 0; i < along; i++) waits(-10.6 - i * 1.5, -22 + rng.range(-1, 1), rng.range(-0.9, 0.9));
  const crowd = crowdMesh(people.build());
  crowd.frustumCulled = false;
  return { solid: b, glow, signs, crowd, bars };
}
