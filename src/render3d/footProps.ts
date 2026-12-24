import * as THREE from 'three';
import { Rng } from '../core/rng';
import type { FootLevel } from '../systems/foot';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { chainLink } from './campScene';
import { fishNet, gable, type SignReq } from './checkpoints';
import type { FireLayer } from './fire';
import { GeoBuilder } from './geo';
import type { Goods } from './goods';
import { Surf } from './surfaces';
import { hillTemple } from './temple';

/**
 * The furniture of the places searched on foot: what stands on each blocker of a level (see the
 * kinds in systems/foot.ts). Each piece fills the ground its blocker takes, no more, so Raj never
 * walks through one or stops short of one.
 */
export interface PropKit {
  b: GeoBuilder;
  glow: GeoBuilder;
  goods: Goods;
  fire: FireLayer;
  level: FootLevel;
  sign(q: SignReq): void;
}

/** A repeatable 0..1 from a seed. */
const chance = (n: number): number => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Sandbags: filled sacks sagging into each other, `rows` high, laid like bricks along x. */
export function sandbags(b: GeoBuilder, cx: number, cz: number, hw: number, hh: number, rows = 3, seed = 0): void {
  const was = b.surface;
  b.surface = Surf.Fabric;
  const col = ['#8a7a58', '#7f704f', '#857553', '#948462'];
  const n = Math.max(1, Math.round((hw * 2) / 0.62));
  const len = (hw * 2) / n;
  const deep = Math.max(1, Math.round((hh * 2) / 0.44));
  for (let r = 0; r < rows; r++) for (let q = 0; q < deep; q++) {
    const off = r % 2 ? len / 2 : 0;
    for (let i = 0; i < n - (r % 2 ? 1 : 0); i++) {
      const k = seed + r * 17 + i * 5 + q * 3;
      const z = cz + (q - (deep - 1) / 2) * 0.42;
      b.ellipsoid(len * 0.56, 0.165, (hh / deep) * 1.06, cx - hw + len / 2 + off + i * len, 0.14 + r * 0.25, z, col[k % 4]!, 9, 0, (chance(k) - 0.5) * 0.16, (chance(k + 9) - 0.5) * 0.08);
    }
  }
  b.surface = was;
}

/** A supermarket's shelves, back to back: a kick plate, uprights, four boards a side with their price strips, and the goods. */
function shopShelf(k: PropKit, cx: number, cz: number, hw: number, hh: number, seed: number): void {
  const { b } = k;
  const len = hh * 2;
  b.surface = Surf.None;
  b.box(hw * 2, 0.14, len, cx, 0.07, cz, '#4a4e55');
  b.box(0.05, 1.8, len - 0.06, cx, 1.02, cz, '#b9bcb8');
  for (const e of [-1, 1]) {
    // End panels, with the shop's colour along the top.
    b.box(hw * 2, 1.8, 0.04, cx, 0.98, cz + e * (hh - 0.02), '#c9ccc8');
    b.box(hw * 2 + 0.02, 0.2, 0.05, cx, 1.88, cz + e * (hh - 0.02), '#1f7a45');
    b.box(hw * 2 + 0.024, 0.03, 0.054, cx, 1.765, cz + e * (hh - 0.02), '#e8b63a');
  }
  const bays = Math.max(1, Math.round(len / 1.3));
  for (const s of [-1, 1]) {
    for (let i = 1; i < bays; i++) b.box(0.05, 1.7, 0.035, cx + s * 0.05, 1.0, cz - hh + (i * len) / bays, '#8a8f94');
    for (let lvl = 0; lvl < 4; lvl++) {
      const y = 0.17 + lvl * 0.44;
      const d = lvl === 0 ? hw - 0.03 : hw - 0.09;
      if (lvl) b.box(d, 0.025, len - 0.08, cx + (s * d) / 2, y - 0.012, cz, '#d4d6d2');
      // The price strip, tags clipped along it.
      b.box(0.012, 0.045, len - 0.08, cx + s * (d + 0.004), y - 0.01, cz, lvl % 2 ? '#e8b63a' : '#e9e6dc');
      if (GeoBuilder.facade) for (let t = 0; t < len / 0.5 - 1; t++) if (chance(seed + t * 3 + lvl) > 0.35) b.box(0.006, 0.036, 0.06, cx + s * (d + 0.013), y - 0.01, cz - hh + 0.4 + t * 0.5, t % 3 ? '#f6f4ee' : '#d8432f');
      k.goods.shelf(cx + (s * d) / 2 + s * 0.01, y + 0.003, cz, len - 0.14, d, (s * Math.PI) / 2, seed + lvl * 7 + (s > 0 ? 50 : 0), 0.4, lvl === 3 ? 0.5 : 0.72);
    }
  }
  b.surface = Surf.Generic;
}

/** A supermarket till: the belt, the bagging end, the register and its screen, a rack of small things. */
function till(k: PropKit, cx: number, cz: number, hw: number, hh: number, seed: number): void {
  const { b } = k;
  b.surface = Surf.None;
  b.rbox(hw * 2, 0.78, hh * 2, cx, 0.45, cz, '#d6d3c8', 0.03, 1);
  b.box(hw * 2 - 0.06, 0.08, hh * 2 - 0.06, cx, 0.04, cz, '#2a2c30');
  b.box(hw * 2 + 0.01, 0.12, hh * 2 + 0.01, cx, 0.6, cz, '#1f7a45');
  b.rbox(hw * 2 + 0.05, 0.05, hh * 2 + 0.05, cx, 0.86, cz, '#8f9498', 0.02, 1);
  b.box(hw * 1.15, 0.02, hh * 1.3, cx + hw * 0.36, 0.892, cz, '#1a1b1e');
  // Register: drawer, keys, a screen for the cashier and a small one for the customer.
  const rx = cx - hw * 0.5;
  b.rbox(0.42, 0.13, 0.4, rx, 0.95, cz - 0.04, '#2e3238', 0.015, 1);
  b.box(0.3, 0.02, 0.18, rx, 1.025, cz + 0.02, '#c9ccc8', 0.18);
  b.box(0.04, 0.24, 0.04, rx, 1.12, cz - 0.16, '#2e3238');
  b.rbox(0.36, 0.25, 0.035, rx, 1.32, cz - 0.15, '#1c1e22', 0.012, 1, -0.16);
  b.box(0.31, 0.2, 0.004, rx, 1.322, cz - 0.129, '#26323c', -0.16);
  b.cylinder(0.018, 0.5, cx + hw - 0.1, 1.12, cz - hh + 0.12, '#8f9498', 8);
  b.rbox(0.2, 0.09, 0.03, cx + hw - 0.1, 1.4, cz - hh + 0.12, '#1c1e22', 0.01, 1);
  k.sign({ title: String(1 + (seed % 6)), bg: '#1f7a45', fg: '#ffffff', w: 0.34, h: 0.34, x: cx + hw - 0.1, y: 1.62, z: cz - hh + 0.14 });
  // What was on the belt when everyone ran.
  for (let i = 0; i < 5; i++) if (chance(seed + i) > 0.35) k.goods.pack(seed + i * 3, cx + hw * 0.1 + i * 0.17, 0.9, cz + (chance(seed + i * 7) - 0.5) * 0.3, chance(seed * i) * 6, i % 3 ? 0 : -Math.PI / 2, 1, 0.85);
  b.surface = Surf.Generic;
}

/** A wooden desk: the watchman's by the stairs, the society secretary's in the office. */
function desk(k: PropKit, cx: number, cz: number, hw: number, hh: number, office: boolean): void {
  const { b } = k;
  b.surface = Surf.Wood;
  b.rbox(hw * 2, 0.05, hh * 2, cx, 0.77, cz, '#7a5236', 0.015, 1);
  b.box(hw * 2 - 0.1, 0.4, 0.03, cx, 0.52, cz - hh + 0.05, '#6a4630');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.06, 0.75, 0.06, cx + sx * (hw - 0.05), 0.375, cz + sz * (hh - 0.05), '#5a3a26');
  // Drawers under one end.
  b.rbox(0.42, 0.56, hh * 2 - 0.14, cx + hw - 0.28, 0.46, cz, '#6a4630', 0.012, 1);
  for (let i = 0; i < 3; i++) {
    b.box(0.37, 0.155, 0.02, cx + hw - 0.28, 0.63 - i * 0.18, cz + hh - 0.06, '#7a5236');
    b.box(0.1, 0.018, 0.02, cx + hw - 0.28, 0.64 - i * 0.18, cz + hh - 0.045, '#c9a24a');
  }
  b.surface = Surf.Generic;
  // The register open at the last page, a pen, a phone off its hook; or files and a rubber stamp.
  for (const s of [-1, 1]) b.box(0.2, 0.018, 0.28, cx - 0.2 + s * 0.1, 0.806, cz + 0.02, '#ece6d4', 0, 0, s * -0.05);
  for (let i = 0; i < 5; i++) b.box(0.15, 0.002, 0.008, cx - 0.3, 0.818, cz - 0.07 + i * 0.04, '#5a6a8a');
  b.box(0.012, 0.012, 0.14, cx - 0.02, 0.81, cz + 0.08, '#1f3f8a', 0, 0.5, 0);
  if (office) {
    for (let i = 0; i < 6; i++) b.rbox(0.3, 0.035, 0.23, cx + 0.36, 0.815 + i * 0.037, cz, ['#b8763a', '#c8a45a', '#8a3a2e', '#c8a45a', '#4a6a5a', '#b8763a'][i]!, 0.006, 1, 0, (chance(i) - 0.5) * 0.24, 0);
    b.cylinder(0.02, 0.09, cx - hw + 0.2, 0.84, cz + 0.1, '#7a2f2a', 8, 0.03);
  } else {
    b.rbox(0.18, 0.07, 0.2, cx - hw + 0.28, 0.83, cz - 0.02, '#a8281f', 0.02, 1, 0.12);
    b.tube([[cx - hw + 0.2, 0.86, cz + 0.16], [cx - hw + 0.28, 0.83, cz + 0.2], [cx - hw + 0.42, 0.82, cz + 0.17]], 0.018, '#8a1f18', 0, 7);
    b.cylinder(0.035, 0.1, cx + 0.3, 0.845, cz + 0.1, '#c2c7cc', 12);
  }
}

/** A square column: a painted pillar with its bumper stripes in the parking, a clad one in the shop. */
export function pillar(k: Pick<PropKit, 'b' | 'sign'> & { level: Pick<FootLevel, 'layout'> }, cx: number, cz: number, hw: number, hh: number): void {
  const { b, level } = k;
  if (level.layout === 'pump') {
    // The canopy's steel legs, on their bolted feet.
    b.surface = Surf.Concrete;
    b.rbox(hw * 2 + 0.16, 0.26, hh * 2 + 0.16, cx, 0.13, cz, '#b9b4a8', 0.04, 1);
    b.surface = Surf.None;
    b.rbox(hw * 1.35, 4.4, hh * 1.35, cx, 2.3, cz, '#e9e6dc', 0.05, 1);
    for (const [y, h, c] of [[1.1, 0.5, '#1f7a45'], [1.4, 0.07, '#e8b63a']] as const) b.rbox(hw * 1.35 + 0.02, h, hh * 1.35 + 0.02, cx, y, cz, c, 0.05, 1);
    b.surface = Surf.Generic;
    return;
  }
  const h = level.layout === 'mall' ? 4 : 3.74;
  if (level.layout === 'mall') {
    b.surface = Surf.Tile;
    b.rbox(hw * 2, h, hh * 2, cx, h / 2, cz, '#b8b4a8', 0.03, 1);
    b.surface = Surf.None;
    b.rbox(hw * 2 + 0.05, 0.16, hh * 2 + 0.05, cx, 0.08, cz, '#3a3c40', 0.02, 1);
    k.sign({ title: 'MAHA BACHAT', sub: 'Big savings on rice, oil and atta', bg: '#c8281f', fg: '#ffe9a0', w: hw * 1.8, h: hw * 0.62, x: cx, y: 1.95, z: cz + hh + 0.012 });
    b.surface = Surf.Generic;
    return;
  }
  b.surface = Surf.Concrete;
  b.rbox(hw * 2, h, hh * 2, cx, h / 2, cz, '#8f908a', 0.04, 1);
  b.surface = Surf.None;
  for (let i = 0; i < 4; i++) b.rbox(hw * 2 + 0.024, 0.2, hh * 2 + 0.024, cx, 0.2 + i * 0.2, cz, i % 2 ? '#1f2022' : '#d8a92a', 0.04, 1);
  b.surface = Surf.Generic;
}

/** The dead lift's shaft standing in the lobby: plastered and painted like the walls. */
function liftShaft(k: PropKit, cx: number, cz: number, hw: number, hh: number): void {
  const { b } = k;
  b.surface = Surf.Generic;
  b.box(hw * 2, 1.15, hh * 2, cx, 0.575, cz, '#7b887f');
  b.box(hw * 2, 2.87, hh * 2, cx, 2.585, cz, '#bfb7a2');
  b.box(hw * 2 + 0.024, 0.05, hh * 2 + 0.024, cx, 1.15, cz, '#7a3428');
  b.box(hw * 2 + 0.024, 0.1, hh * 2 + 0.024, cx, 0.05, cz, '#4a3a30');
}

/** The radio mast's footing: a concrete block with its bolts, not a wall. */
function footing(b: GeoBuilder, cx: number, cz: number, hw: number): void {
  b.surface = Surf.Concrete;
  b.rbox(hw * 2, 0.36, hw * 2, cx, 0.18, cz, '#8f8a7c', 0.05, 1);
  b.surface = Surf.Metal;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.24, 0.05, 0.24, cx + sx * 0.4, 0.38, cz + sz * 0.4, '#6f747a');
  b.surface = Surf.Generic;
}

/** A sofa facing -x, one cushion on the floor of it, a throw over its back. */
function sofa(b: GeoBuilder, cx: number, cz: number, hw: number, hh: number): void {
  b.surface = Surf.Wood;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cylinder(0.03, 0.12, cx + sx * (hw - 0.08), 0.06, cz + sz * (hh - 0.1), '#4a2f1e', 8);
  b.surface = Surf.Fabric;
  const c = '#7a3f3a';
  b.rbox(hw * 2, 0.24, hh * 2, cx, 0.24, cz, c, 0.05, 2);
  b.rbox(0.22, 0.62, hh * 2, cx + hw - 0.11, 0.6, cz, c, 0.09, 3, 0, 0, -0.1);
  for (const s of [-1, 1]) {
    b.rbox(hw * 2 - 0.04, 0.42, 0.2, cx, 0.42, cz + s * (hh - 0.1), '#6f3833', 0.08, 3);
    b.rbox(hw * 2 - 0.28, 0.16, hh - 0.24, cx - 0.07, 0.43, cz + s * (hh - 0.2) * 0.5, '#8a4a44', 0.06, 3);
    b.rbox(0.14, 0.36, hh - 0.28, cx + hw - 0.28, 0.66, cz + s * (hh - 0.2) * 0.5, '#8a4a44', 0.06, 3, 0, 0, -0.16);
  }
  b.rbox(0.13, 0.34, 0.36, cx + 0.08, 0.66, cz - hh * 0.55, '#d8a530', 0.06, 3, 0.1, 0.2, -0.42);
  b.rbox(0.13, 0.34, 0.36, cx + 0.05, 0.66, cz + hh * 0.6, '#3f7a78', 0.06, 3, -0.15, -0.2, -0.4);
  b.surface = Surf.Generic;
}

/** The steel cupboard every Mumbai flat has: two doors facing -x or +x, one ajar, a mirror, a suitcase on top. */
function steelCupboard(b: GeoBuilder, cx: number, cz: number, hw: number, hh: number, face: 1 | -1, colour: string): void {
  b.surface = Surf.None;
  b.rbox(hw * 2 - 0.04, 1.92, hh * 2, cx - face * 0.02, 1.03, cz, colour, 0.025, 1);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.05, 0.08, 0.05, cx + sx * (hw - 0.08), 0.04, cz + sz * (hh - 0.08), '#2a2c30');
  const f = cx + face * (hw - 0.03);
  const dark = `#${new THREE.Color(colour).multiplyScalar(0.55).getHexString()}`;
  const doors = Math.max(2, Math.round((hh * 2) / 0.55));
  const w = (hh * 2) / doors;
  for (let i = 0; i < doors; i++) {
    const z = cz - hh + w * (i + 0.5);
    b.rbox(0.025, 1.8, w - 0.02, f, 1.04, z, colour, 0.008, 1);
    b.box(0.012, 1.8, 0.012, f + face * 0.008, 1.04, z + w / 2, dark);
    b.box(0.03, 0.15, 0.025, f + face * 0.02, 1.05, z + (i % 2 ? -1 : 1) * (w / 2 - 0.06), '#c2c7ce');
    b.cylinder(0.016, 0.02, f + face * 0.02, 0.93, z + (i % 2 ? -1 : 1) * (w / 2 - 0.06), '#c9a24a', 8);
  }
  b.box(0.01, 0.9, w * 0.6, f + face * 0.016, 1.35, cz - hh + w * 0.5, '#a9bcc4');
  b.box(0.012, 0.94, w * 0.64, f + face * 0.012, 1.35, cz - hh + w * 0.5, dark);
  b.surface = Surf.Fabric;
  b.rbox(hw * 1.4, 0.24, Math.min(0.8, hh), cx, 2.11, cz + hh * 0.25, '#7a2f2a', 0.05, 2);
  b.surface = Surf.Generic;
}

/** The double bed: head to the front wall, the sheets thrown back as they were left. */
function bed(b: GeoBuilder, cx: number, cz: number, hw: number, hh: number): void {
  b.surface = Surf.Wood;
  b.rbox(hw * 2, 0.28, hh * 2, cx, 0.24, cz, '#5a3a26', 0.03, 1);
  b.rbox(hw * 2, 1.0, 0.08, cx, 0.6, cz + hh - 0.04, '#6a4630', 0.035, 2);
  for (const s of [-1, 1]) b.rbox(0.09, 1.1, 0.1, cx + s * (hw - 0.045), 0.55, cz + hh - 0.05, '#4a2f1e', 0.02, 1);
  b.rbox(hw * 2, 0.45, 0.06, cx, 0.3, cz - hh + 0.03, '#6a4630', 0.025, 1);
  b.surface = Surf.Fabric;
  b.rbox(hw * 2 - 0.08, 0.2, hh * 2 - 0.14, cx, 0.46, cz, '#d8d2c4', 0.07, 3);
  for (const s of [-1, 1]) b.rbox(hw * 0.78, 0.16, 0.42, cx + s * hw * 0.47, 0.62, cz + hh - 0.36, s < 0 ? '#e8e2d2' : '#c9d6d2', 0.075, 3, -0.14, s * 0.1, 0);
  // The quilt, kicked down and dragged off one side.
  b.rbox(hw * 1.5, 0.13, hh * 0.9, cx - hw * 0.22, 0.59, cz - hh * 0.42, '#3a5f86', 0.06, 3, 0.03, 0.24, 0.02);
  b.rbox(hw * 0.7, 0.14, hh * 0.5, cx + hw * 0.4, 0.62, cz - hh * 0.12, '#34567a', 0.065, 3, -0.1, -0.42, 0.06);
  b.rbox(0.1, 0.46, hh * 0.7, cx - hw + 0.02, 0.36, cz - hh * 0.5, '#3a5f86', 0.045, 3, 0, 0.05, 0.06);
  b.surface = Surf.Generic;
}

/** Lara's mattress on the floor: a thin one with a pink sheet, her blanket, her bear. */
export function childBed(b: GeoBuilder, cx: number, cz: number): void {
  b.surface = Surf.Fabric;
  b.rbox(0.92, 0.15, 1.8, cx, 0.085, cz, '#e8d8b8', 0.05, 2);
  b.rbox(0.6, 0.12, 0.36, cx, 0.2, cz + 0.66, '#f0b8c0', 0.055, 3, -0.08, 0.1, 0);
  b.rbox(0.9, 0.08, 0.95, cx + 0.05, 0.19, cz - 0.36, '#c86a7a', 0.038, 2, 0, 0.12, 0.02);
  for (let i = 0; i < 4; i++) b.rbox(0.86, 0.012, 0.05, cx + 0.05 + (i - 1.5) * 0.028, 0.236, cz - 0.68 + i * 0.22, '#f0d8b0', 0.004, 1, 0, 0.12, 0.02);
  const [bx, bz] = [cx - 0.28, cz + 0.3];
  b.ellipsoid(0.075, 0.085, 0.07, bx, 0.24, bz, '#a8743e', 10);
  b.ellipsoid(0.06, 0.056, 0.056, bx, 0.35, bz + 0.02, '#a8743e', 10);
  for (const s of [-1, 1]) {
    b.ellipsoid(0.022, 0.024, 0.014, bx + s * 0.045, 0.4, bz + 0.015, '#8a5c30', 8);
    b.ellipsoid(0.028, 0.05, 0.028, bx + s * 0.075, 0.25, bz + 0.03, '#a8743e', 8, 0.5, 0, s * 0.5);
  }
  b.surface = Surf.Generic;
}

/** The television on its unit against the left wall, the news still on, the set-top box and the family's things beside it. */
function television(k: PropKit, cx: number, cz: number, hw: number, hh: number): void {
  const { b, glow } = k;
  b.surface = Surf.Wood;
  b.rbox(hw * 2, 0.44, hh * 2, cx, 0.27, cz, '#5a3a26', 0.015, 1);
  for (const s of [-1, 0, 1]) b.box(0.02, 0.36, hh * 0.6, cx + hw - 0.005, 0.27, cz + s * hh * 0.64, '#6a4630');
  for (const s of [-1, 0, 1]) b.box(0.02, 0.02, 0.1, cx + hw + 0.01, 0.38, cz + s * hh * 0.64, '#c9a24a');
  b.surface = Surf.None;
  b.box(0.14, 0.02, 0.4, cx - 0.05, 0.5, cz, '#17181b');
  b.box(0.04, 0.1, 0.12, cx - 0.08, 0.55, cz, '#17181b');
  b.rbox(0.05, 0.74, 1.24, cx - 0.06, 0.95, cz, '#101114', 0.015, 1);
  // The picture: a studio behind the reader, and the red strip with the words running along it.
  const f = cx - 0.03;
  glow.box(0.004, 0.64, 1.16, f, 0.97, cz, '#7fa0d8');
  glow.box(0.005, 0.34, 0.44, f + 0.001, 1.06, cz + 0.3, '#4a6aa8');
  glow.box(0.006, 0.3, 0.24, f + 0.002, 0.87, cz - 0.12, '#26304a');
  glow.add(new THREE.CircleGeometry(0.075, 16).rotateY(Math.PI / 2), '#b88a68', f + 0.006, 1.09, cz - 0.12);
  glow.box(0.006, 0.1, 1.16, f + 0.002, 0.7, cz, '#c8281f');
  for (let i = 0; i < 7; i++) glow.box(0.004, 0.035, 0.05 + chance(i) * 0.08, f + 0.007, 0.7, cz - 0.46 + i * 0.155, '#ffe9d8');
  b.rbox(0.18, 0.04, 0.26, cx + 0.02, 0.51, cz + hh - 0.3, '#1c1e22', 0.01, 1);
  glow.box(0.004, 0.01, 0.02, cx + 0.115, 0.51, cz + hh - 0.24, '#3fd07a');
  b.surface = Surf.Generic;
  for (const [i, c] of ['#c8482e', '#3a6aa8', '#e0a830'].entries()) b.box(0.17, 0.032, 0.22, cx, 0.508 + i * 0.033, cz - hh + 0.2, c, 0, i * 0.18, 0);
}

/** The kitchen along the right wall: stone top on tiled piers, sink, gas ring and cylinder, steel racks over it, the fridge at the end. */
function kitchen(k: PropKit, cx: number, cz: number, hw: number, hh: number): void {
  const { b } = k;
  const z0 = cz - hh;
  const z1 = cz + hh;
  const f0 = z0 + 0.82;
  const len = z1 - f0;
  const mz = (f0 + z1) / 2;
  b.surface = Surf.Tile;
  b.box(hw * 2 - 0.08, 0.86, len, cx + 0.03, 0.43, mz, '#d8d2c4');
  b.surface = Surf.Wood;
  const doors = Math.round(len / 0.62);
  for (let i = 0; i < doors; i++) {
    const z = f0 + (len / doors) * (i + 0.5);
    b.rbox(0.03, 0.68, len / doors - 0.04, cx - hw + 0.05, 0.46, z, '#7a5236', 0.01, 1);
    b.box(0.025, 0.02, 0.12, cx - hw + 0.03, 0.72, z, '#c2c7ce');
  }
  b.surface = Surf.None;
  b.rbox(hw * 2 + 0.02, 0.045, len, cx, 0.885, mz, '#2c2e31', 0.012, 1);
  // The sink with its tap, cups left in it.
  b.box(0.44, 0.012, 0.56, cx - 0.02, 0.911, z0 + 1.55, '#aeb4ba');
  b.box(0.36, 0.014, 0.46, cx - 0.02, 0.913, z0 + 1.55, '#4f555b');
  b.tube([[cx + 0.3, 0.92, z0 + 1.55], [cx + 0.3, 1.18, z0 + 1.55], [cx + 0.12, 1.2, z0 + 1.55], [cx + 0.1, 1.1, z0 + 1.55]], 0.014, '#c2c7ce', 0.4, 8);
  // The gas stove, a pot and the pressure cooker on it, the red cylinder below its open door.
  const sz = z1 - 1.5;
  b.rbox(0.5, 0.07, 0.72, cx - 0.02, 0.945, sz, '#2a2c30', 0.015, 1);
  for (const d of [-0.18, 0.18]) {
    b.ring(0.1, 0.1, 0.02, cx - 0.02, 0.99, sz + d, '#6a6e74', 14);
    b.cylinder(0.022, 0.03, cx - 0.28, 0.945, sz + d, '#c2c7ce', 10);
  }
  b.cylinder(0.13, 0.16, cx - 0.02, 1.08, sz - 0.18, '#b4b9be', 18);
  b.cylinder(0.135, 0.012, cx - 0.02, 1.165, sz - 0.18, '#c9ced2', 18);
  b.cylinder(0.12, 0.2, cx - 0.02, 1.1, sz + 0.18, '#a8adb2', 18, 0.115);
  b.cylinder(0.03, 0.05, cx - 0.02, 1.225, sz + 0.18, '#1c1c1e', 10);
  b.box(0.26, 0.022, 0.03, cx - 0.2, 1.17, sz + 0.18, '#1c1c1e');
  b.lathe([[0.001, 0.62], [0.1, 0.62], [0.17, 0.55], [0.18, 0.12], [0.15, 0.02], [0.001, 0]], cx - 0.12, 0, z1 - 0.32, '#b8281f', 1, 18);
  // Steel dabbas on the shelf, plates in their rack on the wall.
  for (let i = 0; i < 6; i++) b.cylinder(0.075 - (i % 3) * 0.012, 0.2 - (i % 3) * 0.045, cx + 0.22, 1.01 - (i % 3) * 0.022, z0 + 2.2 + i * 0.19, '#b8bec3', 14);
  b.surface = Surf.Wood;
  // (On the bare wall over the stove: the window takes the rest.)
  const wz = z1 - 1.55;
  b.box(0.24, 0.03, 2.7, cx + hw - 0.13, 1.62, wz, '#6a4630');
  for (const s of [-1, 1]) b.box(0.18, 0.16, 0.03, cx + hw - 0.1, 1.53, wz + s * 1.1, '#6a4630');
  b.surface = Surf.None;
  for (let i = 0; i < 9; i++) b.cylinder(0.06, i % 3 ? 0.16 : 0.22, cx + hw - 0.14, 1.635 + (i % 3 ? 0.08 : 0.11), wz - 1.2 + i * 0.3, ['#c8482e', '#b8bec3', '#b8bec3', '#e0a830', '#b8bec3', '#b8bec3', '#3f7a5a', '#b8bec3', '#b8bec3'][i]!, 12);
  // The fridge: rounded, its freezer door over the big one, magnets and Lara's drawing.
  b.rbox(hw * 2, 1.62, 0.72, cx, 0.85, z0 + 0.4, '#b9c6cc', 0.06, 3);
  b.box(0.012, 0.012, 0.7, cx - hw - 0.002, 1.18, z0 + 0.4, '#5a666c');
  for (const [y, h] of [[1.36, 0.22], [0.95, 0.34]] as const) b.rbox(0.035, h, 0.03, cx - hw - 0.02, y, z0 + 0.68, '#e4e8ea', 0.012, 1);
  b.box(0.004, 0.2, 0.15, cx - hw - 0.006, 0.98, z0 + 0.4, '#f4f0e4', 0.06);
  b.box(0.005, 0.05, 0.05, cx - hw - 0.009, 0.98, z0 + 0.4, '#e0a830', 0.06);
  b.box(0.012, 0.03, 0.03, cx - hw - 0.01, 1.08, z0 + 0.4, '#c8281f');
  b.surface = Surf.Generic;
}

/** A shoe rack with the family's shoes on it, or the small table by the bed with its lamp. */
function smallThings(k: PropKit, cx: number, cz: number, hw: number, hh: number, seed: number): void {
  const { b, glow, level } = k;
  b.surface = Surf.Wood;
  if (hw < 0.4 && hh < 0.4) {
    b.rbox(hw * 2, 0.5, hh * 2, cx, 0.27, cz, '#6a4630', 0.02, 1);
    b.rbox(hw * 2 + 0.05, 0.035, hh * 2 + 0.05, cx, 0.535, cz, '#7a5236', 0.012, 1);
    b.surface = Surf.Generic;
    b.cylinder(0.075, 0.03, cx, 0.565, cz, '#8a6a3a', 14);
    b.cylinder(0.016, 0.2, cx, 0.67, cz, '#8a6a3a', 8);
    (level.layout === 'flat' ? glow : b).cylinder(0.14, 0.17, cx, 0.84, cz, '#e8b468', 16, 0.085);
    b.cylinder(0.03, 0.09, cx + 0.18, 0.6, cz + 0.12, '#a8c0c8', 10);
    return;
  }
  const alongX = hw > hh;
  const [L, d] = alongX ? [hw, hh] : [hh, hw];
  const at = (u: number, v: number): [number, number] => (alongX ? [cx + u, cz + v] : [cx + v, cz + u]);
  const box = (u: number, y: number, v: number, w: number, h: number, dd: number, col: string): void => {
    const [x, z] = at(u, v);
    b.box(alongX ? w : dd, h, alongX ? dd : w, x, y, z, col);
  };
  for (const s of [-1, 1]) box(s * (L - 0.02), 0.32, 0, 0.035, 0.62, d * 2 - 0.02, '#5a3a26');
  for (const y of [0.1, 0.34, 0.61]) box(0, y, 0, L * 2, 0.025, d * 2, '#7a5236');
  b.surface = Surf.Generic;
  const cols = ['#3a3030', '#8a4a2a', '#2f5a86', '#d8582e', '#26282c', '#c8c0b0', '#7a2f4a'];
  const n = Math.floor((L * 2 - 0.1) / 0.26);
  for (const [r, y] of [0.115, 0.355, 0.625].entries()) for (let i = 0; i < n; i++) {
    if (chance(seed + r * 5 + i) < (r === 2 ? 0.5 : 0.22)) continue;
    for (const s of [-1, 1]) {
      const [x, z] = at(-L + 0.18 + i * 0.26 + s * 0.055, 0);
      b.rbox(alongX ? 0.085 : 0.23, 0.06, alongX ? 0.23 : 0.085, x, y + 0.032, z, cols[(seed + r * 3 + i) % cols.length]!, 0.025, 1);
    }
  }
}

/** Tanvi's bench: a heavy top, a vice, drawers, and her tools hung in their places on the wall over it. */
export function workbench(b: GeoBuilder, cx: number, cz: number, hw: number, hh: number): void {
  b.surface = Surf.Wood;
  b.rbox(hw * 2, 0.07, hh * 2, cx, 0.9, cz, '#7d5c3a', 0.015, 1);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.09, 0.87, 0.09, cx + sx * (hw - 0.07), 0.435, cz + sz * (hh - 0.08), '#5f4630');
  b.box(hw * 2 - 0.12, 0.04, hh * 2 - 0.2, cx, 0.25, cz, '#6a4e33');
  b.box(0.035, 1.0, hh * 2, cx + hw - 0.02, 1.62, cz, '#8a6f4a');
  b.surface = Surf.None;
  b.rbox(hw * 1.5, 0.3, 0.7, cx, 0.7, cz + hh - 0.5, '#b0281f', 0.015, 1);
  for (const y of [0.63, 0.77]) {
    b.box(0.015, 0.125, 0.64, cx - hw * 0.76, y, cz + hh - 0.5, '#c23a2c');
    b.box(0.02, 0.02, 0.3, cx - hw * 0.78, y + 0.03, cz + hh - 0.5, '#c8ccd0');
  }
  // Vice.
  const vz = cz - hh + 0.4;
  b.rbox(0.18, 0.1, 0.18, cx - 0.12, 0.985, vz, '#3a4a5a', 0.02, 1);
  for (const s of [-1, 1]) b.rbox(0.05, 0.13, 0.2, cx - 0.12 + s * 0.08, 1.07, vz, '#465a6e', 0.012, 1);
  b.tube([[cx - 0.34, 1.02, vz], [cx - 0.1, 1.02, vz]], 0.016, '#c8ccd0', 0, 8);
  b.box(0.014, 0.014, 0.2, cx - 0.34, 1.02, vz, '#c8ccd0');
  // Spanners in a row by size, hammers, a saw, a coil of wire.
  const w = cx + hw - 0.045;
  for (let i = 0; i < 6; i++) {
    const L = 0.15 + i * 0.03;
    b.box(0.012, L, 0.022, w, 1.86 - L / 2, cz - hh + 0.35 + i * 0.12, '#a9aeb4');
    b.ring(0.024, 0.024, 0.012, w, 1.86, cz - hh + 0.35 + i * 0.12, '#a9aeb4', 8);
  }
  for (let i = 0; i < 2; i++) {
    b.box(0.022, 0.3, 0.025, w, 1.72, cz + 0.32 + i * 0.2, '#a0703a');
    b.box(0.04, 0.045, 0.13, w - 0.005, 1.88, cz + 0.32 + i * 0.2, '#4a4e54');
  }
  b.box(0.008, 0.11, 0.5, w, 1.36, cz - 0.3, '#b8bec4', 0.08);
  b.rbox(0.025, 0.13, 0.1, w, 1.37, cz + 0.02, '#a0703a', 0.01, 1);
  b.add(new THREE.TorusGeometry(0.12, 0.028, 8, 20).rotateY(Math.PI / 2), '#c8482e', w - 0.01, 1.4, cz + hh - 0.45);
  // An oil can, jars of screws, a rag.
  b.cylinder(0.06, 0.12, cx + 0.12, 0.995, cz + 0.1, '#c23a2c', 14, 0.05);
  b.tube([[cx + 0.12, 1.05, cz + 0.1], [cx + 0.05, 1.12, cz + 0.05], [cx - 0.05, 1.18, cz]], 0.008, '#c8ccd0', 0, 6);
  for (let i = 0; i < 4; i++) {
    b.cylinder(0.04, 0.09, cx + 0.3, 0.98, cz + 0.35 + i * 0.1, '#b8c4c0', 12);
    b.cylinder(0.042, 0.02, cx + 0.3, 1.035, cz + 0.35 + i * 0.1, ['#c8a030', '#c8281f', '#2f5a98', '#c8a030'][i]!, 12);
  }
  b.surface = Surf.Generic;
}

/** A yellow-painted diesel generator on its skid: louvres, a panel with its dials, the exhaust, a battery. */
function generator(b: GeoBuilder, cx: number, cz: number, hw: number, hh: number): void {
  b.surface = Surf.Metal;
  for (const s of [-1, 1]) b.box(hw * 2, 0.12, 0.12, cx, 0.06, cz + s * (hh - 0.12), '#2e3136');
  b.surface = Surf.None;
  const Y = '#c9971c';
  b.rbox(hw * 2 - 0.1, 1.08, hh * 2 - 0.1, cx, 0.68, cz, Y, 0.05, 2);
  b.rbox(hw * 2 - 0.02, 0.07, hh * 2 - 0.02, cx, 1.25, cz, '#a87c14', 0.025, 1);
  for (const s of [-1, 1]) {
    const f = cz + s * (hh - 0.045);
    // Louvres on the engine's end, a door with its hinges on the other.
    for (let i = 0; i < 7; i++) b.box(0.78, 0.045, 0.02, cx + hw * 0.42, 0.42 + i * 0.09, f, '#7d5c10', s * 0.5);
    b.box(0.012, 0.86, 0.012, cx - 0.04, 0.68, f + s * 0.004, '#7d5c10');
    b.box(hw * 2 - 0.12, 0.1, 0.012, cx, 0.2, f + s * 0.003, '#1f2022');
    for (let i = 0; i < 8; i++) b.box(0.1, 0.1, 0.006, cx - hw + 0.2 + i * 0.28, 0.2, f + s * 0.008, '#e0ae2a', 0, 0, 0.6);
  }
  // The panel (where Raj's hand goes) and its gauges.
  const px = cx - hw * 0.4;
  const pz = cz + hh - 0.03;
  b.rbox(0.62, 0.46, 0.05, px, 0.9, pz, '#2a2d33', 0.015, 1);
  for (const [dx, dy, c] of [[-0.18, 0.08, '#e9e6dc'], [0, 0.08, '#e9e6dc'], [0.18, 0.08, '#e9e6dc']] as const) {
    b.add(new THREE.CircleGeometry(0.06, 18), c, px + dx, 0.9 + dy, pz + 0.027);
    b.box(0.006, 0.05, 0.004, px + dx + 0.012, 0.9 + dy + 0.015, pz + 0.03, '#c8281f', 0, 0, -0.5);
  }
  for (let i = 0; i < 4; i++) b.cylinder(0.018, 0.02, px - 0.18 + i * 0.12, 0.78, pz + 0.03, ['#c8281f', '#3fae5a', '#e8b63a', '#d8d4c8'][i]!, 10);
  // Exhaust with its rain flap; the filler cap; battery and leads.
  const ex = cx + hw * 0.62;
  b.cylinder(0.06, 0.7, ex, 1.6, cz - 0.1, '#4a4038', 12);
  b.cylinder(0.11, 0.32, ex, 1.5, cz - 0.1, '#5a4c40', 14);
  b.box(0.14, 0.012, 0.13, ex + 0.03, 1.985, cz - 0.1, '#3a332c', 0, 0, 0.5);
  b.cylinder(0.06, 0.04, cx - hw * 0.55, 1.3, cz - 0.2, '#1c1c1e', 12);
  b.surface = Surf.Generic;
}

/** An oil drum cut open for a brazier: rusted, holed low down, the fire burning in it. */
export function fireDrum(k: Pick<PropKit, 'b' | 'fire' | 'glow'>, cx: number, cz: number, r = 0.36): void {
  const { b, glow } = k;
  b.surface = Surf.Metal;
  b.lathe([[r - 0.03, 0.5], [r - 0.03, 0.88], [r, 0.88], [r, 0.62], [r + 0.014, 0.6], [r, 0.58], [r, 0.32], [r + 0.014, 0.3], [r, 0.28], [r, 0.02], [r - 0.02, 0]], cx, 0, cz, '#5e4a38', 1, 20);
  b.surface = Surf.Generic;
  glow.cylinder(r - 0.035, 0.02, cx, 0.74, cz, '#ff8a2a', 16);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05;
    glow.box(0.06, 0.08, 0.02, cx + Math.sin(a) * (r + 0.002), 0.17, cz + Math.cos(a) * (r + 0.002), '#ff7a1e', 0, a, 0);
  }
  k.fire.blaze(cx, 0.72, cz, 1.25, 0.16);
}

/** A pan shop on the roadside: a painted tin box on legs, its shutter propped up, jars on the counter and packets on strings. */
function panShop(k: PropKit, cx: number, cz: number, hw: number, hh: number, seed: number): void {
  const { b, glow } = k;
  const name = [['SHREE GANESH', 'Tea, snacks, cold drinks'], ['OM SAI', 'Pan shop · Mobile recharge'], ['JAI MALHAR', 'Vada pav · Chai · Bhajiya'], ['LAXMI STORES', 'Biscuits, water, coconuts']][seed % 4]!;
  const paint = ['#2f7a8a', '#3a7a4a', '#b8562a', '#35589a'][seed % 4]!;
  const front = cz + hh - 0.42;
  const deep = hh * 2 - 0.42;
  const mz = front - deep / 2;
  const w = hw * 2;
  // Back, sides, floor and a sloping tin roof run out over the counter: painted sheet, ribbed, rusting from the foot.
  b.surface = Surf.None;
  const rib = new THREE.Color(paint).multiplyScalar(0.72).getStyle();
  b.box(w, 2.3, 0.05, cx, 1.3, cz - hh + 0.03, paint);
  for (let i = 0; i <= Math.round(w / 0.24); i++) b.box(0.05, 2.28, 0.02, cx - hw + 0.03 + i * 0.24, 1.3, cz - hh, rib);
  for (const s of [-1, 1]) for (let i = 0; i < Math.floor(deep / 0.24); i++) b.box(0.02, 2.28, 0.05, cx + s * (hw + 0.002), 1.3, cz - hh + 0.14 + i * 0.24, rib);
  for (const s of [-1, 1]) b.box(0.03, 0.16, deep, cx + s * (hw + 0.002), 0.24, mz, '#6a4030');
  b.box(w, 0.16, 0.03, cx, 0.24, cz - hh, '#6a4030');
  for (const s of [-1, 1]) {
    b.box(0.05, 2.3, deep, cx + s * (hw - 0.025), 1.3, mz, paint);
    b.box(0.07, 2.5, 0.07, cx + s * (hw - 0.035), 1.25, front, '#3a3e42');
  }
  b.surface = Surf.Metal;
  b.box(w + 0.3, 0.05, hh * 2 + 0.5, cx, 2.52, cz + 0.12, '#8a8f92', 0.1);
  b.surface = Surf.Wood;
  b.box(w, 0.07, deep, cx, 0.4, mz, '#5a3f28');
  for (const sx of [-1, 1]) for (const sz of [0, 1]) b.box(0.1, 0.4, 0.1, cx + sx * (hw - 0.1), 0.2, cz - hh + 0.1 + sz * (deep - 0.2), '#4a3420');
  // The counter: boarded and painted below, a worn plank on top.
  b.box(w - 0.12, 0.62, 0.05, cx, 0.72, front, '#d8b25a');
  for (let i = 1; i < 6; i++) b.box(0.012, 0.62, 0.056, cx - hw + (i * w) / 6, 0.72, front, '#8a6a2a');
  b.box(w, 0.05, 0.5, cx, 1.06, front - 0.02, '#6a4a2e');
  // Shelves at the back with what is left on them.
  for (const y of [1.2, 1.62, 2.02]) {
    b.box(w - 0.1, 0.03, 0.26, cx, y, cz - hh + 0.18, '#7a5a3a');
    k.goods.shelf(cx, y + 0.017, cz - hh + 0.18, w - 0.2, 0.26, 0, seed + y * 10, 0.36, 0.72);
  }
  b.surface = Surf.Generic;
  // Glass jars of sweets with red lids, a bunch of bananas, sachets hanging in strips.
  for (let i = 0; i < 4; i++) {
    const x = cx - hw + 0.3 + i * 0.27;
    b.cylinder(0.085, 0.2, x, 1.185, front - 0.05, ['#d8a870', '#c86a5a', '#e0c880', '#a8c0a0'][i]!, 14, 0.08);
    b.cylinder(0.075, 0.035, x, 1.3, front - 0.05, '#c8281f', 14);
  }
  for (let i = 0; i < 7; i++) {
    const x = cx + hw - 0.25 - i * 0.13;
    const n = 4 + ((seed + i * 3) % 4);
    for (let j = 0; j < n; j++) k.goods.pack([0, 2, 3, 10][(i + seed) % 4]!, x, 2.2 - (j + 1) * 0.115, front + 0.02, (i % 3 - 1) * 0.12, 0, 1, 0.5);
    b.box(0.006, 0.12, 0.006, x, 2.24, front + 0.02, '#2a2a2a');
  }
  // The name board over the opening; a bulb still alive inside at night.
  k.sign({ title: name[0]!, sub: name[1]!, bg: ['#c8281f', '#f2c230', '#1f5a9a', '#2f7a45'][(seed >> 1) % 4]!, fg: (seed >> 1) % 4 === 1 ? '#5a1a12' : '#fff4d0', w: w + 0.1, h: 0.42, x: cx, y: 2.42, z: front + 0.14 });
  b.box(w + 0.14, 0.46, 0.03, cx, 2.42, front + 0.12, '#3a2a1e');
  if (!k.level.time) glow.ellipsoid(0.045, 0.06, 0.045, cx - 0.2, 2.05, front - 0.3, '#ffd58a', 10);
  // A bench in front would stand on open ground: a crate of empties and a water pot by the side instead.
  b.surface = Surf.Wood;
  b.box(0.42, 0.24, 0.3, cx - hw + 0.24, 0.13, cz + hh - 0.16, '#c23a2c');
  b.surface = Surf.Generic;
  for (let i = 0; i < 6; i++) b.cylinder(0.03, 0.2, cx - hw + 0.11 + (i % 3) * 0.13, 0.3, cz + hh - 0.23 + Math.floor(i / 3) * 0.13, '#5a7a52', 8, 0.014);
  b.lathe([[0.001, 0], [0.13, 0.02], [0.2, 0.16], [0.17, 0.3], [0.09, 0.36], [0.12, 0.41], [0.1, 0.41]], cx + hw - 0.24, 0, cz + hh - 0.2, '#a8562e', 1, 16);
}

/** The shop on the pump's forecourt: glazed front with a poster or two, a door, a lit sign, ice box outside. */
function pumpShop(k: PropKit, cx: number, cz: number, hw: number, hh: number, seed: number): void {
  const { b, glow } = k;
  const f = cz + hh;
  b.surface = Surf.Generic;
  b.box(hw * 2, 3, hh * 2 - 0.3, cx, 1.5, cz - 0.15, '#cfc9bb');
  b.box(hw * 2 + 0.02, 0.5, hh * 2 - 0.28, cx, 0.25, cz - 0.15, '#7a7468');
  // Windows down the side, an air cooler, a tap and a drum under it.
  for (const s of [-1, 1]) {
    b.box(0.03, 0.9, 1.5, cx + s * hw, 1.9, cz - 0.4, '#3a3e44');
    b.box(0.036, 0.78, 0.66, cx + s * hw, 1.9, cz - 0.77, '#1e2a30');
    b.box(0.036, 0.78, 0.66, cx + s * hw, 1.9, cz - 0.03, '#1e2a30');
    for (let i = 0; i < 6; i++) b.box(0.05, 0.9, 0.018, cx + s * (hw + 0.02), 1.9, cz - 1.1 + i * 0.28, '#6a6e74');
  }
  b.surface = Surf.None;
  b.box(hw * 2 + 0.5, 0.7, hh * 2 + 0.4, cx, 3.2, cz + 0.05, '#1f7a45');
  b.box(hw * 2 + 0.54, 0.1, hh * 2 + 0.44, cx, 2.92, cz + 0.05, '#e8b63a');
  k.sign({ title: 'HIGHWAY MART', sub: 'Snacks · Water · Air · Toilets', bg: '#1f7a45', fg: '#ffffff', w: 3.6, h: 0.6, x: cx - 1.2, y: 3.22, z: f + 0.27 });
  // The glass: a dim room behind it, shelves and a counter to be made out, mullions in front.
  const gx0 = cx - hw + 0.4;
  const gx1 = cx + hw - 1.9;
  const gw = gx1 - gx0;
  glow.box(gw, 1.9, 0.02, (gx0 + gx1) / 2, 1.55, f - 0.28, '#3a3f38');
  glow.box(gw, 0.5, 0.02, (gx0 + gx1) / 2, 2.3, f - 0.272, '#5a5f4a');
  for (const y of [0.98, 1.42, 1.86]) {
    b.box(gw - 0.3, 0.03, 0.2, (gx0 + gx1) / 2, y, f - 0.16, '#8a8f92');
    k.goods.shelf((gx0 + gx1) / 2, y + 0.016, f - 0.16, gw - 0.4, 0.2, 0, seed + y * 9, 0.4, 0.66);
  }
  b.box(gw + 0.16, 0.62, 0.3, (gx0 + gx1) / 2, 0.31, f - 0.15, '#b4ada0');
  for (let i = 0; i <= 4; i++) b.box(0.07, 1.98, 0.08, gx0 + (gw * i) / 4, 1.56, f - 0.02, '#3a3e44');
  for (const y of [0.62, 2.54]) b.box(gw + 0.08, 0.08, 0.09, (gx0 + gx1) / 2, y, f - 0.02, '#3a3e44');
  // Planks across one broken pane.
  b.surface = Surf.Wood;
  for (const [y, a] of [[1.2, 0.16], [1.65, -0.1], [2.05, 0.08]] as const) b.box(gw / 4 + 0.3, 0.17, 0.03, gx0 + gw * 0.375, y, f + 0.04, '#8a6a42', 0, 0, a);
  // The door, forced and hanging in.
  const dx = cx + hw - 1.0;
  b.surface = Surf.Generic;
  glow.box(1.0, 2.2, 0.02, dx, 1.1, f - 0.29, '#1c201e');
  b.box(0.9, 2.1, 0.05, dx - 0.12, 1.06, f - 0.2, '#5a666c', 0, 0.24, 0);
  b.box(0.68, 1.1, 0.055, dx - 0.12, 1.4, f - 0.195, '#1e2a30', 0, 0.24, 0);
  for (const s of [-1, 1]) b.box(0.09, 2.3, 0.32, dx + s * 0.54, 1.15, f - 0.15, '#3a3e44');
  b.box(1.17, 0.09, 0.32, dx, 2.3, f - 0.15, '#3a3e44');
  k.sign({ title: 'OPEN 24 HOURS', bg: '#c8281f', fg: '#ffffff', w: 0.9, h: 0.24, x: dx, y: 2.62, z: f + 0.012 });
  b.box(hw * 2, 0.24, 0.3, cx, 2.74, f - 0.15, '#cfc9bb');
}

/** The pump's canopy: a flat roof on its four legs with lit panels under it and the brand's band round the edge. Third person only: from above it would hide everything. */
export function pumpCanopy(b: GeoBuilder, glow: GeoBuilder, lit: ReadonlyArray<readonly [number, number]>): void {
  b.surface = Surf.None;
  // The underside is drawn unlit: the lamps hang level with it and would burn it white.
  glow.box(20.4, 0.12, 8.6, 0, 4.56, -11, '#5d6266');
  // Round each lamp the light falls off smoothly.
  for (const [x, z] of lit) {
    const pool = new THREE.RingGeometry(0.001, 4, 32, 10).rotateX(Math.PI / 2);
    const at = pool.getAttribute('position');
    const [near, far] = [new THREE.Color('#b4babe'), new THREE.Color('#5d6266')];
    const col = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) {
      const f = Math.max(0, 1 - Math.hypot(at.getX(i), at.getZ(i)) / 4);
      far.clone().lerp(near, f * f * (3 - 2 * f)).toArray(col, i * 3);
    }
    pool.setAttribute('color', new THREE.BufferAttribute(col, 3));
    glow.addPainted(pool.translate(x, 4.496, z));
  }
  b.box(20.2, 0.3, 8.4, 0, 4.86, -11, '#8f9296');
  for (const s of [-1, 1]) {
    b.box(20.6, 0.62, 0.1, 0, 4.82, -11 + s * 4.32, '#f0ede4');
    b.box(0.1, 0.62, 8.74, s * 10.27, 4.82, -11, '#f0ede4');
    b.box(20.64, 0.16, 0.12, 0, 4.72, -11 + s * 4.32, '#1f7a45');
    b.box(0.12, 0.16, 8.78, s * 10.27, 4.72, -11, '#1f7a45');
    b.box(20.64, 0.05, 0.12, 0, 4.92, -11 + s * 4.32, '#e8b63a');
  }
  // Panels of the soffit, and the lamps set in it: two of them still burn.
  for (let x = -9; x <= 9; x += 2) glow.box(0.025, 0.012, 8.5, x, 4.49, -11, '#4a4f53');
  for (const x of [-9, -6, -3, 0, 3, 6, 9]) for (const z of [-9, -13]) {
    const on = lit.some(([lx, lz]) => Math.abs(lx - x) < 1.6 && Math.abs(lz - z) < 2.6);
    (on ? glow : b).box(0.62, 0.03, 0.62, x, 4.485, z, on ? '#f4f8ff' : '#6a7074');
  }
  b.surface = Surf.Generic;
}

/** Both slopes of a roof laid in courses from the eaves up: `rows` of `cols` pieces a side, each a shade off its neighbour and lapped over the row below. The ridge runs along x at height `y`. */
function courses(b: GeoBuilder, cx: number, y: number, cz: number, w: number, run: number, pitch: number, rows: number, cols: number, thick: number, tones: readonly string[], rough: number, seed: number): void {
  const [rn, cn] = GeoBuilder.facade ? [rows, cols] : [Math.ceil(rows / 2), Math.ceil(cols / 3)];
  const [sp, cp] = [Math.sin(pitch), Math.cos(pitch)];
  const pw = w / cn;
  const ph = run / rn;
  for (const s of [-1, 1]) for (let r = 0; r < rn; r++) for (let i = 0; i < cn; i++) {
    const n = seed + r * 31 + i * 7 + s * 3;
    const u = (r + 0.5) * ph + (chance(n + 1) - 0.5) * rough;
    const lift = thick * (0.35 + chance(n + 2) * 0.3 * rough * 10);
    b.box(pw + 0.006, thick, ph * 1.28, cx - w / 2 + (i + 0.5) * pw, y - sp * u + cp * lift, cz + s * (cp * u + sp * lift), tones[Math.floor(chance(n) * tones.length)]!, s * (pitch - thick / ph * 0.55), 0, (chance(n + 4) - 0.5) * rough * 0.5);
  }
}

/** A Koli fisherman's hut: mud walls on a plinth under a thick palm thatch, a blue door, a hurricane lamp, pots by the step. */
export function hut(k: Pick<PropKit, 'b'>, cx: number, cz: number, hw: number, hh: number, seed: number): void {
  const { b } = k;
  const wall = ['#c08a58', '#a8764a', '#7f9a98'][seed % 3]!;
  const [w, d] = [hw * 2 - 0.3, hh * 2 - 0.5];
  b.surface = Surf.Concrete;
  b.box(hw * 2 - 0.06, 0.2, hh * 2 - 0.06, cx, 0.1, cz, '#8a7a62');
  b.surface = Surf.Generic;
  b.box(w, 1.9, d, cx, 1.1, cz - 0.12, wall);
  b.box(w + 0.02, 0.32, d + 0.02, cx, 0.34, cz - 0.12, '#7a5a3e');
  // The painted band along the foot, and the tide line of damp over it.
  b.box(w + 0.012, 0.12, d + 0.012, cx, 0.55, cz - 0.12, '#8f7052');
  b.box(w + 0.006, 0.1, d + 0.006, cx, 0.66, cz - 0.12, new THREE.Color(wall).multiplyScalar(0.84).getStyle());
  gable(b, d, 1.02, w - 0.02, cx, 2.02, cz - 0.12, wall, Math.PI / 2);
  // The thatch: palm leaf in bundles, laid from the eaves up and lapped, ragged along the edge.
  b.surface = Surf.Fabric;
  const pitch = 0.62;
  const run = (d / 2 + 0.62) / Math.cos(pitch);
  courses(b, cx, 3.2, cz - 0.12, w + 0.7, run, pitch, 6, 15, 0.07, ['#8f7a48', '#a08a54', '#968050', '#84703f', '#a8935c'], 0.09, seed);
  b.surface = Surf.Wood;
  b.add(new THREE.CylinderGeometry(0.12, 0.12, w + 0.74, 9), '#84703f', cx, 3.27, cz - 0.12, 0, 0, Math.PI / 2);
  for (const e of [-0.36, 0, 0.36]) b.box(0.04, 0.05, 0.62, cx + e * w, 3.33, cz - 0.12, '#6a5434');
  const f = cz - 0.12 + d / 2;
  b.box(0.92, 1.72, 0.05, cx + hw * 0.3, 1.06, f + 0.02, '#4a3422');
  for (let i = 0; i < 4; i++) b.box(0.19, 1.62, 0.03, cx + hw * 0.3 - 0.3 + i * 0.2, 1.04, f + 0.05, i % 2 ? '#2e6f9a' : '#29648c');
  for (const y of [0.55, 1.5]) b.box(0.78, 0.09, 0.02, cx + hw * 0.3, y, f + 0.073, '#235878');
  b.box(0.72, 0.62, 0.04, cx - hw * 0.45, 1.36, f + 0.02, '#4a3422');
  b.box(0.6, 0.5, 0.03, cx - hw * 0.45, 1.36, f + 0.032, '#17191a');
  for (let i = 0; i < 4; i++) b.box(0.03, 0.5, 0.03, cx - hw * 0.45 - 0.21 + i * 0.14, 1.36, f + 0.05, '#6a5434');
  // Posts of the lean-to over the step, a lamp on a nail, pots, a net float or two.
  for (const s of [-1, 1]) b.cylinder(0.045, 1.9, cx + s * (hw - 0.28), 1.0, cz + hh - 0.1, '#6a5434', 7);
  b.surface = Surf.Generic;
  b.cylinder(0.05, 0.1, cx + hw * 0.3 + 0.62, 1.5, f + 0.08, '#d8c890', 10);
  b.cylinder(0.055, 0.03, cx + hw * 0.3 + 0.62, 1.57, f + 0.08, '#3a3c40', 10, 0.02);
  b.cylinder(0.055, 0.04, cx + hw * 0.3 + 0.62, 1.43, f + 0.08, '#3a3c40', 10);
  for (const [dx, s] of [[-0.62, 1], [-0.95, 0.75]] as const) b.lathe([[0.001, 0], [0.12, 0.02], [0.19, 0.15], [0.16, 0.28], [0.08, 0.33], [0.11, 0.38]].map(([r, y]) => [r! * s, y! * s] as [number, number]), cx + hw * 0.3 + dx * 1.4, 0.2, f + 0.2, '#a8562e', 1, 14);
  for (let i = 0; i < 3; i++) b.ellipsoid(0.09, 0.07, 0.09, cx - hw + 0.42 + i * 0.05, 1.7 - i * 0.17, f + 0.09, i % 2 ? '#e8e0cc' : '#d8582e', 9);
}

/** The keeper's cottage on the headland: whitewashed, a tiled roof on its rafters, blue shutters, a stone step and a rain butt. */
export function cottage(k: Pick<PropKit, 'b' | 'sign'>, cx: number, cz: number, hw: number, hh: number): void {
  const { b } = k;
  const [w, d] = [hw * 2 - 0.2, hh * 2 - 0.4];
  const z = cz - 0.1;
  const f = z + d / 2;
  b.surface = Surf.Rock;
  b.box(hw * 2 - 0.04, 0.3, hh * 2 - 0.2, cx, 0.15, z, '#5a5650');
  b.surface = Surf.Generic;
  b.box(w, 2.2, d, cx, 1.3, z, '#ece6d8');
  b.box(w + 0.02, 0.36, d + 0.02, cx, 0.48, z, '#5f7f92');
  b.box(w + 0.01, 0.1, d + 0.01, cx, 0.7, z, '#cfc8b8');
  gable(b, d, 1.1, w - 0.02, cx, 2.38, z, '#ece6d8', Math.PI / 2);
  // Mangalore tiles in courses, a rounded ridge, and white barge boards at the gable ends.
  const pitch = 0.6;
  const run = (d / 2 + 0.34) / Math.cos(pitch);
  const top = 2.36 + Math.sin(pitch) * run - 0.2;
  courses(b, cx, top, z, w + 0.44, run, pitch, 8, 18, 0.05, ['#b4583a', '#a84e32', '#bf6442', '#9c462c', '#b05a3e'], 0.012, 3);
  b.add(new THREE.CylinderGeometry(0.1, 0.1, w + 0.48, 10), '#9c462c', cx, top + 0.03, z, 0, 0, Math.PI / 2);
  for (const e of [-1, 1]) for (const s of [-1, 1]) b.box(0.05, 0.16, run + 0.04, cx + e * (w / 2 + 0.245), top - Math.sin(pitch) * run / 2 - 0.03, z + s * Math.cos(pitch) * run / 2, '#e8e2d2', s * pitch);
  b.surface = Surf.Wood;
  b.box(1.0, 1.95, 0.05, cx + 0.35, 1.27, f + 0.015, '#4a3a2e');
  b.box(0.84, 1.85, 0.05, cx + 0.35, 1.24, f + 0.03, '#2e6f9a');
  for (const y of [0.8, 1.7]) b.rbox(0.6, 0.66, 0.02, cx + 0.35, y, f + 0.06, '#35799f', 0.01, 1);
  const wx = cx - hw * 0.52;
  b.box(0.78, 0.86, 0.04, wx, 1.6, f + 0.012, '#f6f2e6');
  b.box(0.62, 0.7, 0.045, wx, 1.6, f + 0.016, '#26323a');
  b.box(0.03, 0.7, 0.05, wx, 1.6, f + 0.02, '#f6f2e6');
  b.box(0.62, 0.03, 0.05, wx, 1.6, f + 0.02, '#f6f2e6');
  for (const s of [-1, 1]) {
    b.box(0.3, 0.8, 0.035, wx + s * 0.55, 1.6, f + 0.03, '#2e6f9a');
    for (let i = 0; i < 7; i++) b.box(0.24, 0.05, 0.02, wx + s * 0.55, 1.29 + i * 0.1, f + 0.05, '#25597c', 0.5);
  }
  b.surface = Surf.Rock;
  b.box(1.2, 0.16, 0.42, cx + 0.35, 0.08, f + 0.2, '#6a665e');
  b.surface = Surf.None;
  b.cylinder(0.26, 0.72, cx - hw + 0.4, 0.36, f + 0.24, '#3a5a6a', 16, 0.28);
  for (const y of [0.16, 0.56]) b.ring(0.285, 0.285, 0.04, cx - hw + 0.4, y, f + 0.24, '#2a2c30', 16);
  b.cylinder(0.05, 2.2, cx - hw + 0.4, 1.7, f + 0.03, '#b8b4a8', 8);
  b.surface = Surf.Generic;
  k.sign({ title: 'KEEPER', sub: 'Lighthouse service', bg: '#1f3f66', fg: '#f2ecdc', w: 0.7, h: 0.2, x: cx + 0.35, y: 2.36, z: f + 0.02 });
}

/** Nets drying over a bamboo rack, open enough to see through, floats along the top rope. */
export function netRack(b: GeoBuilder, cx: number, cz: number, hw: number, seed: number): void {
  b.surface = Surf.Wood;
  for (const s of [-1, 1]) {
    b.cylinder(0.045, 1.6, cx + s * hw, 0.8, cz, '#b0905a', 8, 0.038);
    b.box(0.05, 1.3, 0.05, cx + s * hw, 0.6, cz + 0.22, '#a08050', -0.36);
  }
  b.box(hw * 2 + 0.3, 0.06, 0.06, cx, 1.56, cz, '#b0905a');
  b.surface = Surf.Generic;
  fishNet(b, cx - hw + 0.05, cx + hw - 0.05, 1.54, 0.3, cz, seed % 2 ? '#3f8a72' : '#4a7298', seed);
  fishNet(b, cx - hw + 0.25, cx + hw * 0.5, 1.56, 0.55, cz + 0.07, seed % 2 ? '#4a7298' : '#8a7a4a', seed + 3);
}

/** A stone bell post before the shrine: carved bands, a bracket, and the brass bell on its chain. */
function bellPost(b: GeoBuilder, cx: number, cz: number): void {
  b.surface = Surf.Rock;
  b.rbox(0.4, 0.22, 0.4, cx, 0.11, cz, '#8a8272', 0.03, 1);
  b.rbox(0.26, 1.96, 0.26, cx, 1.18, cz, '#a59b86', 0.035, 1);
  for (const y of [0.42, 1.3, 1.98]) b.rbox(0.32, 0.09, 0.32, cx, y, cz, '#8f8674', 0.025, 1);
  b.rbox(0.44, 0.12, 0.44, cx, 2.2, cz, '#8f8674', 0.03, 1);
  b.surface = Surf.None;
  b.rbox(0.07, 0.07, 0.44, cx, 2.06, cz + 0.2, '#4a4038', 0.02, 1);
  b.box(0.012, 0.12, 0.012, cx, 1.97, cz + 0.36, '#c8a040');
  b.lathe([[0.001, 0.24], [0.04, 0.235], [0.075, 0.19], [0.085, 0.1], [0.125, 0.01], [0.115, 0]], cx, 1.68, cz + 0.36, '#c8963a', 1, 18);
  b.ellipsoid(0.022, 0.03, 0.022, cx, 1.67, cz + 0.36, '#8a6420', 8);
  b.surface = Surf.Generic;
}

/** A concrete road divider, `len` along z: a wide foot, sloped cheeks, hazard paint and a reflector at each end. */
export function divider(b: GeoBuilder, cx: number, cz: number, hw: number, len: number, seed: number): void {
  const half: Array<[number, number]> = [[hw, 0], [hw, 0.09], [hw * 0.62, 0.32], [hw * 0.36, 0.78], [hw * 0.3, 0.84]];
  const outline = (y0: number, y1: number, grow: number): THREE.Shape => {
    // The part of the profile between two heights, a hair proud of it when `grow` is above 0.
    const at = (y: number): number => {
      for (let i = 1; i < half.length; i++) if (y <= half[i]![1]) {
        const [[xa, ya], [xb, yb]] = [half[i - 1]!, half[i]!];
        return yb === ya ? xb : xa + ((xb - xa) * (y - ya)) / (yb - ya);
      }
      return half[half.length - 1]![0];
    };
    const ys = [y0, ...half.map((p) => p[1]).filter((y) => y > y0 && y < y1), y1];
    const s = new THREE.Shape();
    ys.forEach((y, i) => (i ? s.lineTo(at(y) + grow, y) : s.moveTo(at(y) + grow, y)));
    for (const y of [...ys].reverse()) s.lineTo(-at(y) - grow, y);
    return s;
  };
  const piece = (y0: number, y1: number, grow: number, l: number, z: number, col: string): void => b.add(new THREE.ExtrudeGeometry(outline(y0, y1, grow), { depth: l, bevelEnabled: false }), col, cx, 0, z - l / 2);
  b.surface = Surf.Concrete;
  const tone = ['#85817a', '#7c7871', '#8b877e'][seed % 3]!;
  piece(0, 0.84, 0, len - 0.04, cz, tone);
  b.surface = Surf.Generic;
  piece(0, 0.16, 0.004, len - 0.03, cz, '#54504a');
  // Hazard bands at the ends, worn, and the steel loop it is lifted by.
  for (const e of [-1, 1]) {
    for (let i = 0; i < 4; i++) piece(0.18, 0.8, 0.006, 0.09, cz + e * (len / 2 - 0.1 - i * 0.095), i % 2 ? '#26262a' : '#c89a2a');
    b.surface = Surf.None;
    b.box(0.07, 0.05, 0.03, cx, 0.865, cz + e * (len / 2 - 0.3), '#d8582a');
    b.surface = Surf.Generic;
  }
  b.surface = Surf.None;
  b.tube([[cx, 0.82, cz - 0.09], [cx, 0.92, cz - 0.07], [cx, 0.92, cz + 0.07], [cx, 0.82, cz + 0.09]], 0.011, '#6a6e74', 0.3, 5);
  b.surface = Surf.Generic;
}

/** A garland of marigolds hung from (x0, z) to (x1, z) at height y, sagging, mango leaves between. */
export function garland(b: GeoBuilder, x0: number, x1: number, y: number, z: number, sag = 0.34): void {
  // (Low graphics: fewer, longer flowers.)
  const step = GeoBuilder.facade ? 0.062 : 0.12;
  const n = Math.round(Math.abs(x1 - x0) / step);
  const was = b.surface;
  b.surface = Surf.Fabric;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const yy = y - Math.sin(u * Math.PI) * sag;
    const x = x0 + (x1 - x0) * u;
    b.ellipsoid(step * 0.55, 0.04, 0.04, x, yy, z, Math.floor(i / 4) % 3 ? (i % 2 ? '#f0941e' : '#e8861a') : '#f4c430', 8, i, 0, i * 0.7);
    if (i % 7 === 3) b.add(new THREE.ConeGeometry(0.022, 0.15, 6).scale(1, 1, 0.3), i % 2 ? '#3f7a3a' : '#356a32', x, yy - 0.1, z, Math.PI, 0, (chance(i) - 0.5) * 0.3);
  }
  b.surface = was;
}

/** The temple's courtyard: the gateway over the steps, the wall with its coping and pennants, and rails along the drop on the left. */
export function templeCourt(b: GeoBuilder, W: number, D: number): void {
  const wall = '#b3a78f';
  const cope = '#988c76';
  b.surface = Surf.Rock;
  // Worn slabs up from the road.
  for (let i = 0; i < 4; i++) for (let k = 0; k < 5; k++) b.rbox(1.56, 0.06, 0.47, -3.2 + k * 1.6, 0.012 + ((i * 3 + k) % 3) * 0.004, -1.2 - i * 0.5, ['#9a9284', '#a29a8c', '#938b7c'][(i + k * 2) % 3]!, 0.02, 1);
  // The gateway: two banded pillars and a carved lintel, open to walk under.
  for (const s of [-1, 1]) {
    b.rbox(0.72, 0.36, 0.72, s * 4.1, 0.18, -2.2, cope, 0.03, 1);
    b.rbox(0.5, 3.1, 0.5, s * 4.1, 1.85, -2.2, wall, 0.04, 1);
    for (const y of [0.9, 1.9, 2.9]) b.rbox(0.58, 0.11, 0.58, s * 4.1, y, -2.2, cope, 0.03, 1);
    b.rbox(0.72, 0.16, 0.72, s * 4.1, 3.46, -2.2, cope, 0.03, 1);
  }
  b.rbox(9.5, 0.42, 0.56, 0, 3.75, -2.2, wall, 0.04, 1);
  b.rbox(9.9, 0.13, 0.76, 0, 4.02, -2.2, cope, 0.03, 1);
  b.surface = Surf.Generic;
  for (const [i, h] of [0.16, 0.3, 0.5, 0.3, 0.16].entries()) b.ellipsoid(0.2 + h * 0.2, h, 0.16, (i - 2) * 0.62, 4.1, -2.2, i === 2 ? '#d8862a' : '#c8762a', 12);
  garland(b, -3.8, 3.8, 3.5, -1.9, 0.3);
  // The wall round the yard: stone courses, piers and a coping.
  const run = (len: number, x: number, z: number, ry: number): void => {
    b.surface = Surf.Rock;
    b.box(len, 1.05, 0.44, x, 0.52, z, wall, 0, ry, 0);
    b.box(len + 0.1, 0.1, 0.6, x, 1.09, z, cope, 0, ry, 0);
    b.box(len + 0.04, 0.2, 0.52, x, 0.1, z, '#8d816c', 0, ry, 0);
    const n = Math.round(len / 3.4);
    for (let i = 0; i <= n; i++) {
      const u = -len / 2 + (i * len) / n;
      const [px, pz] = [x + u * Math.cos(ry), z - u * Math.sin(ry)];
      b.rbox(0.52, 1.28, 0.52, px, 0.64, pz, '#a89c85', 0.03, 1, 0, ry, 0);
      b.rbox(0.62, 0.12, 0.62, px, 1.33, pz, cope, 0.03, 1, 0, ry, 0);
      b.ellipsoid(0.13, 0.13, 0.13, px, 1.48, pz, cope, 10);
    }
  };
  for (const s of [-1, 1]) run(D - 4, s * (W / 2 + 0.25), -D / 2 - 2, Math.PI / 2);
  run(W + 0.5, 0, -D - 0.25, 0);
  b.surface = Surf.None;
  // Steel rails over the wall on the valley side.
  for (const y of [1.55, 1.9]) b.tube([[-W / 2 - 0.25, y, -4], [-W / 2 - 0.25, y, -D]], 0.022, '#c8c0b0', 0, 6);
  for (let z = 4.4; z < D; z += 2.2) b.cylinder(0.026, 0.85, -W / 2 - 0.25, 1.5, -z, '#b8b0a0', 7);
  // Saffron pennants on a cord along the back wall.
  b.surface = Surf.Fabric;
  const y = 2.1;
  for (const x of [-W / 2 + 0.6, -4.4, 4.4, W / 2 - 0.6]) b.cylinder(0.03, 2.2, x, 1.1, -D + 0.12, '#8a7a52', 7);
  for (const [x0, x1] of [[-W / 2 + 0.6, -4.4], [4.4, W / 2 - 0.6]] as const) {
    const n = Math.round((x1 - x0) / 0.42);
    const pts: Array<[number, number, number]> = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const p: [number, number, number] = [x0 + (x1 - x0) * u, y - Math.sin(u * Math.PI) * 0.22, -D + 0.12];
      pts.push(p);
      if (i && i < n) b.add(new THREE.CylinderGeometry(0.17, 0.17, 0.006, 3).rotateX(Math.PI / 2).rotateZ(Math.PI).scale(0.85, 1.15, 1), i % 2 ? '#e86a1a' : '#f0a020', p[0], p[1] - 0.12, p[2], (chance(i) - 0.5) * 0.5, (chance(i + 9) - 0.5) * 0.5, 0);
    }
    b.tube(pts, 0.008, '#6a5434', 0, 4);
  }
  b.surface = Surf.Generic;
}

/** The banyan: a fluted trunk grown together from many, its hanging roots, a wide dark crown, a stone seat round its foot. */
function banyan(b: GeoBuilder, cx: number, cz: number, hw: number, seed: number): void {
  const rng = new Rng(seed + 5);
  b.surface = Surf.Rock;
  b.cylinder(hw * 1.18, 0.42, cx, 0.21, cz, '#8f8674', 20);
  b.cylinder(hw * 1.24, 0.09, cx, 0.45, cz, '#a59b86', 20);
  b.surface = Surf.Wood;
  const bark = ['#5a4a38', '#64533f', '#524332'];
  // Stems leaning together, and big limbs out of them.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = 0.34 + (i % 3) * 0.07;
    b.tube([[cx + Math.cos(a) * (r + 0.3), 0.42, cz + Math.sin(a) * (r + 0.3)], [cx + Math.cos(a) * r, 1.2, cz + Math.sin(a) * r], [cx + Math.cos(a + 0.4) * r * 0.8, 2.6, cz + Math.sin(a + 0.4) * r * 0.8], [cx + Math.cos(a + 0.5) * 1.1, 3.9, cz + Math.sin(a + 0.5) * 1.1]], 0.2 - (i % 3) * 0.03, bark[i % 3]!, 0.3, 7);
  }
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + 0.3;
    b.tube([[cx + Math.cos(a) * 0.4, 2.9, cz + Math.sin(a) * 0.4], [cx + Math.cos(a) * 1.5, 3.8, cz + Math.sin(a) * 1.5], [cx + Math.cos(a) * 2.7, 4.1, cz + Math.sin(a) * 2.7]], 0.12, bark[i % 3]!, 0.3, 6);
  }
  // Roots let down from the limbs: thin ones that stop short, a few that have reached the ground.
  for (let i = 0; i < 26; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = rng.range(1.2, 2.7);
    const [x, z] = [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
    const to = rng.range(2.2, 3.1);
    b.tube([[x, 4.0, z], [x + rng.range(-0.08, 0.08), (4.0 + to) / 2, z + rng.range(-0.08, 0.08)], [x + rng.range(-0.12, 0.12), to, z + rng.range(-0.12, 0.12)]], rng.range(0.012, 0.028), bark[i % 3]!, 0.2, 4);
  }
  b.surface = Surf.Leaf;
  const green = ['#355c2c', '#3f6a33', '#2c5026'];
  b.sway = 0.5;
  for (const [i, [dx, dy, dz, r]] of ([[0, 5.0, 0, 2.1], [1.9, 4.7, 0.6, 1.5], [-1.8, 4.75, -0.4, 1.6], [0.4, 4.7, -1.9, 1.5], [-0.5, 4.65, 1.9, 1.45], [1.4, 5.3, -1.0, 1.3], [-1.2, 5.35, 1.0, 1.3], [2.6, 4.4, -0.9, 1.0], [-2.6, 4.4, 0.9, 1.0]] as const).entries()) b.puff(r, cx + dx, dy, cz + dz, green[i % 3]!, 0.62, seed + i * 3);
  b.sway = 0;
  // Red and gold thread wound round it, a diya and marigolds left on the seat.
  b.surface = Surf.Generic;
  for (let i = 0; i < 5; i++) b.ring(0.62 - i * 0.01, 0.62 - i * 0.01, 0.02, cx, 1.0 + i * 0.05, cz, i % 2 ? '#d8a530' : '#b8281f', 18);
  for (let i = 0; i < 7; i++) b.ellipsoid(0.045, 0.035, 0.045, cx + 0.5 + (i % 3) * 0.09, 0.52, cz + hw * 0.92 + (i % 2) * 0.06, i % 2 ? '#f0941e' : '#f4c430', 7);
}

/** The lighthouse: courses of whitewashed stone drawn in to the gallery, red bands, a railed lamp room with its lens. */
export function lighthouse(k: Pick<PropKit, 'b' | 'glow'>, cx: number, cz: number, hw: number, lit = true): [number, number, number] {
  const { b, glow } = k;
  const H = 11;
  const rAt = (y: number): number => hw * (0.98 - 0.36 * Math.pow(y / H, 0.8));
  b.surface = Surf.Rock;
  b.cylinder(hw * 1.0, 0.5, cx, 0.25, cz, '#6a665e', 24);
  // Whitewash, greyer towards the foot where the spray and the grass get at it.
  b.surface = Surf.Generic;
  const wash = ['#c4bca8', '#d6cfbe', '#e4decf', '#ece7da', '#f0ece2'];
  for (let i = 0; i < 12; i++) b.lathe([[rAt(((i + 1) * H) / 12), ((i + 1) * H) / 12], [rAt((i * H) / 12), (i * H) / 12]], cx, 0, cz, wash[Math.min(4, i)]!, 1, 36);
  for (let i = 0; i < 12; i++) b.lathe([[rAt((i * H) / 12) + 0.012, 0.012], [rAt((i * H) / 12) + 0.012, -0.012]], cx, (i * H) / 12, cz, '#cfc8b6', 1, 36);
  for (const y of [2.6, 6.2, 9.4]) b.lathe([[rAt(y + 0.65) + 0.03, 0.65], [rAt(y - 0.65) + 0.03, -0.65]], cx, y, cz, '#b8322a', 1, 36);
  // Gallery: a corbelled ring, its deck and two rails.
  b.lathe([[hw * 0.98, 0.3], [hw * 0.98, 0.18], [hw * 0.72, 0], [hw * 0.6, -0.1]], cx, H - 0.05, cz, '#e4dfd2', 1, 28);
  b.surface = Surf.None;
  const top = H + 0.26;
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    b.cylinder(0.022, 0.85, cx + Math.cos(a) * hw * 0.92, top + 0.42, cz + Math.sin(a) * hw * 0.92, '#2a2c30', 6);
  }
  for (const y of [0.42, 0.85]) b.add(new THREE.TorusGeometry(hw * 0.92, 0.024, 6, 32).rotateX(Math.PI / 2), '#2a2c30', cx, top + y, cz);
  // The lamp room: a low wall, glazing bars, the lens inside, a domed roof with its ball and vane.
  b.cylinder(hw * 0.52, 0.4, cx, top + 0.2, cz, '#b8322a', 18);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    b.box(0.045, 1.15, 0.045, cx + Math.cos(a) * hw * 0.5, top + 0.95, cz + Math.sin(a) * hw * 0.5, '#23262a', 0, -a, 0);
  }
  (lit ? glow : b).lathe([[0.02, 0.9], [hw * 0.2, 0.7], [hw * 0.27, 0.42], [hw * 0.2, 0.14], [0.02, 0]], cx, top + 0.45, cz, lit ? '#fff4c8' : '#5d7376', 1, 16);
  b.lathe([[0.02, 0.62], [hw * 0.3, 0.46], [hw * 0.52, 0.14], [hw * 0.6, 0], [hw * 0.52, -0.03]], cx, top + 1.5, cz, '#a02a22', 1, 22);
  b.ellipsoid(0.09, 0.09, 0.09, cx, top + 2.18, cz, '#d8a530', 10);
  b.box(0.02, 0.5, 0.02, cx, top + 2.45, cz, '#23262a');
  // Door with its stone frame, and deep windows up the stair.
  b.surface = Surf.Rock;
  b.box(1.24, 2.25, 0.3, cx, 1.12, cz + rAt(1) - 0.04, '#8f8a7e');
  b.surface = Surf.Wood;
  b.box(0.9, 1.95, 0.32, cx, 0.98, cz + rAt(1) - 0.02, '#2f5a6e');
  for (const x of [-0.22, 0.22]) b.rbox(0.34, 1.6, 0.02, cx + x, 0.98, cz + rAt(1) + 0.15, '#386a80', 0.01, 1);
  b.surface = Surf.Generic;
  for (const y of [4.4, 7.8]) {
    b.box(0.56, 0.86, 0.16, cx, y, cz + rAt(y) - 0.03, '#d8d2c2');
    b.box(0.38, 0.66, 0.17, cx, y, cz + rAt(y) - 0.025, '#22303a');
    b.box(0.03, 0.66, 0.175, cx, y, cz + rAt(y) - 0.02, '#d8d2c2');
  }
  return [cx, top + 0.9, cz];
}

/** Draws the blocker of this kind, if it is one of the places' furniture. False leaves it to the level. */
export function footProp(k: PropKit, cx: number, cz: number, hw: number, hh: number, kind: number, seed: number): boolean | [number, number, number] {
  const { b, level } = k;
  const at = level.layout;
  switch (kind) {
    case 0: shopShelf(k, cx, cz, hw, hh, seed); return true;
    case 1: at === 'mall' ? till(k, cx, cz, hw, hh, seed) : desk(k, cx, cz, hw, hh, cz < -5); return true;
    case 2:
      if (at === 'camp') footing(b, cx, cz, hw);
      else if (hw > 1) liftShaft(k, cx, cz, hw, hh);
      else pillar(k, cx, cz, hw, hh);
      return true;
    case 6: sandbags(b, cx, cz, hw, hh, 3, seed); return true;
    case 8:
      if (at === 'flat' && cz < -7) sofa(b, cx, cz, hw, hh);
      else steelCupboard(b, cx, cz, hw, hh, cx > 0 ? -1 : 1, at === 'flat' ? '#6f8590' : '#7a8a6a');
      return true;
    case 9: at === 'pump' ? pumpShop(k, cx, cz, hw, hh, seed) : panShop(k, cx, cz, hw, hh, seed); return true;
    case 11: generator(b, cx, cz, hw, hh); return true;
    case 13: bed(b, cx, cz, hw, hh); return true;
    case 14: television(k, cx, cz, hw, hh); return true;
    case 15: kitchen(k, cx, cz, hw, hh); return true;
    case 16: smallThings(k, cx, cz, hw, hh, seed); return true;
    case 20: workbench(b, cx, cz, hw, hh); return true;
    case 24: fireDrum(k, cx, cz); return true;
    case 26: level.shore === 'lighthouse' ? cottage(k, cx, cz, hw, hh) : hut(k, cx, cz, hw, hh, seed); return true;
    case 27: netRack(b, cx, cz, hw, seed); return true;
    case 29: hillTemple(b, k.glow, cx, cz - 0.52, 0, 1.0); return true;
    case 30: banyan(b, cx, cz, hw, seed); return true;
    case 32: return lighthouse(k, cx, cz, hw);
    case 36: bellPost(b, cx, cz); return true;
    default: return false;
  }
}

/** The doors of the flats down one landing of the stairs, and the board that says which floor it is. */
export const NEIGHBOURS: ReadonlyArray<readonly string[]> = [
  ['KULKARNI', 'PINTO', 'S. SHAIKH', 'NAIR'], ['PATEL', "D'SOUZA", 'JOSHI', 'KHAN'], ['IYER', 'MEHTA', 'RANE', 'FERNANDES'],
];

/** A run of fence between two corners, in scene space. */
export type FenceRun = readonly [x0: number, z0: number, x1: number, z1: number];

/** Fences round a yard: steel posts, a top and a bottom rail and razor coil go into `b`; the wire mesh itself is returned, one for all the runs. */
export function fence(b: GeoBuilder, runs: readonly FenceRun[], h: number): THREE.Mesh | null {
  const posts = new Set<string>();
  const parts: THREE.BufferGeometry[] = [];
  let mat: THREE.Material | null = null;
  b.surface = Surf.None;
  for (const [x0, z0, x1, z1] of runs) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const [ux, uz] = [(x1 - x0) / len, (z1 - z0) / len];
    const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
    const ry = Math.atan2(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(len / 2.8));
    for (let i = 0; i <= n; i++) {
      const [px, pz] = [x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n];
      // Fences meet at corners: one post there, not two in the same place.
      const key = `${px.toFixed(2)},${pz.toFixed(2)}`;
      if (posts.has(key)) continue;
      posts.add(key);
      b.cylinder(0.05, h + 0.45, px, (h + 0.45) / 2, pz, '#7c838a', 8);
    }
    for (const [y, r] of [[h, 0.028], [0.1, 0.02]] as const) b.tube([[x0, y, z0], [x1, y, z1]], r, '#8a9198', 0, 6);
    for (const y of [h + 0.18, h + 0.36]) b.box(0.012, 0.012, len, cx, y, cz, '#3f444a', 0, ry, 0);
    if (GeoBuilder.facade) {
      const pitch = 0.62;
      const turns = Math.floor(len / pitch);
      for (let q = 0; q < turns; q += 8) {
        const pts: Array<[number, number, number]> = [];
        for (let i = 0; i <= 8 * 6 && q * 6 + i <= turns * 6; i++) {
          const a = ((q * 6 + i) / 6) * Math.PI * 2;
          const d = (a / (Math.PI * 2)) * pitch;
          pts.push([x0 + ux * d + uz * Math.sin(a) * 0.24, h + 0.3 + Math.cos(a) * 0.24, z0 + uz * d - ux * Math.sin(a) * 0.24]);
        }
        if (pts.length > 2) b.tube(pts, 0.012, '#8e969e', 0, 3);
      }
    }
    const link = chainLink(len, h - 0.1);
    if (!link) continue;
    link.geometry.rotateY(ry - Math.PI / 2).translate(cx, h / 2 + 0.05, cz);
    parts.push(link.geometry);
    if (mat) (link.material as THREE.Material).dispose();
    else mat = link.material as THREE.Material;
  }
  b.surface = Surf.Generic;
  if (!mat) return null;
  const m = new THREE.Mesh(mergeGeometries(parts), mat);
  parts.forEach((g) => g.dispose());
  m.userData.noCast = m.userData.ownsMaterial = true;
  m.renderOrder = 1;
  return m;
}

/** The mall's chillers along the back wall: dark now, half looted, each with its board over it. `z` is the wall's face. */
export function chillers(k: PropKit, W: number, z: number): void {
  const { b } = k;
  const names: Array<[string, string]> = [['DAIRY', '#2f6fae'], ['FROZEN FOOD', '#3a8aa8'], ['COLD DRINKS', '#c8281f'], ['FRUIT & VEG', '#2f7a45'], ['BAKERY', '#b8762a']];
  const n = Math.max(3, Math.floor((W - 1) / 4.4));
  const w = (W - 1) / n;
  for (let i = 0; i < n; i++) {
    const x = -W / 2 + 0.5 + w * (i + 0.5);
    const [title, bg] = names[i % names.length]!;
    b.surface = Surf.None;
    b.box(w - 0.1, 2.1, 0.03, x, 1.05, z + 0.02, '#9aa2a6');
    b.box(w - 0.1, 0.42, 0.4, x, 0.21, z + 0.2, '#e2e4e0');
    b.box(w - 0.1, 0.07, 0.41, x, 0.06, z + 0.2, '#2a2c30');
    b.box(w - 0.1, 0.22, 0.42, x, 2.1, z + 0.21, '#e2e4e0');
    for (const s of [-1, 1]) b.box(0.05, 2.1, 0.4, x + s * (w / 2 - 0.07), 1.05, z + 0.2, '#c2c6c4');
    for (const y of [0.43, 0.92, 1.38]) {
      if (y > 0.5) b.box(w - 0.24, 0.02, 0.3, x, y - 0.012, z + 0.17, '#d4d8d8');
      b.box(w - 0.24, 0.04, 0.01, x, y - 0.01, z + (y > 0.5 ? 0.325 : 0.4), '#e8b63a');
      k.goods.shelf(x, y, z + 0.17, w - 0.34, 0.28, 0, 31 + i * 7 + y * 10, 0.4, 0.5);
    }
    k.sign({ title, bg, fg: '#ffffff', w: w - 0.5, h: 0.42, x, y: 2.62, z: z + 0.03 });
  }
  b.surface = Surf.Generic;
}

/** A pair of panelled leaves swung in against the walls, in their frame: the doors of a hall or a ward, `half` wide each. `z` is the wall's face, the room on its +z side. */
export function doubleDoor(b: GeoBuilder, x: number, z: number, half: number, colour: string): void {
  b.surface = Surf.Wood;
  for (const s of [-1, 1]) {
    b.box(0.1, 2.4, 0.16, x + s * (half - 0.03), 1.2, z + 0.06, '#4a2f1e');
    // The leaf, opened a little past square.
    const c = new GeoBuilder();
    c.surface = Surf.Wood;
    c.box(half - 0.06, 2.26, 0.045, (half - 0.06) / 2, 1.14, 0, colour);
    for (const y of [0.5, 1.2, 1.88]) for (const f of [-1, 1]) c.rbox(half - 0.28, y === 1.2 ? 0.5 : 0.56, 0.016, (half - 0.06) / 2, y, f * 0.028, colour, 0.007, 1);
    c.surface = Surf.None;
    for (const f of [-1, 1]) c.ellipsoid(0.03, 0.03, 0.03, half - 0.16, 1.06, f * 0.05, '#c9a24a', 10);
    c.box(0.02, 0.5, 0.05, half - 0.075, 1.35, 0, '#8f959a');
    const g = c.build();
    b.addBuilt(g, new THREE.Matrix4().makeRotationY(s < 0 ? -1.72 : -1.42).setPosition(x + s * (half - 0.08), 0, z + 0.1));
    g.dispose();
  }
  b.box(half * 2 + 0.06, 0.12, 0.16, x, 2.41, z + 0.06, '#4a2f1e');
  b.surface = Surf.Generic;
}
