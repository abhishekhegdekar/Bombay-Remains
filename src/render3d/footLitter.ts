import * as THREE from 'three';
import type { LootKind } from '../systems/foot';
import { farShape } from './farShape';
import { GeoBuilder } from './geo';
import type { Goods } from './goods';
import { Surf } from './surfaces';
import { suitcase } from './wrecks';

/** The small things lying about on foot: what people dropped as they ran, left trolleys, and the crates Raj searches. */

/** Muted colours for luggage and bags. */
const BAGS = ['#4a5a78', '#7a4a34', '#3f6a50', '#8a6a48', '#5f4a6a', '#8a3a34'];

/** Things made at the origin, turned and set down at (x, z). */
function drop(b: GeoBuilder, x: number, z: number, r: number, build: (c: GeoBuilder) => void): void {
  const c = new GeoBuilder();
  build(c);
  const g = c.build();
  // From further off, a rough one will do.
  g.userData.rough = farShape(g, 0.06);
  b.addBuilt(g, new THREE.Matrix4().makeRotationY(r).setPosition(x, 0, z));
  g.dispose();
}

/** One recognisable dropped thing: a city that left in a hurry. */
export function droppedItem(b: GeoBuilder, i: number, x: number, z: number, r: number): void {
  const col = BAGS[i % BAGS.length]!;
  const kind = i % 7;
  if (kind === 0) {
    suitcase(b, x, z, r, col);
    return;
  }
  drop(b, x, z, r, (c) => {
    if (kind === 1) {
      // A school bag on its back: a pocket, its straps, a bottle in the side net.
      c.surface = Surf.Fabric;
      c.rbox(0.34, 0.2, 0.44, 0, 0.1, 0, col, 0.08, 3);
      c.rbox(0.27, 0.11, 0.23, 0, 0.18, 0.08, col, 0.045, 2);
      c.surface = Surf.None;
      c.tube([[-0.13, 0.205, -0.02], [0, 0.245, 0.0], [0.13, 0.205, -0.02]], 0.007, '#d8d4c8', 0, 5);
      for (const s of [-1, 1]) c.tube([[s * 0.1, 0.1, -0.2], [s * 0.17, 0.03, -0.33], [s * 0.15, 0.02, -0.44], [s * 0.09, 0.04, -0.24]], 0.018, '#26282c', 0, 5);
      c.cylinder(0.033, 0.17, 0.2, 0.05, 0.02, '#d8643a', 10);
    } else if (kind === 2) {
      // A shop's plastic bag, slumped, onions rolled out of it.
      c.surface = Surf.Fabric;
      c.ellipsoid(0.17, 0.1, 0.13, 0, 0.08, 0, '#c8d0c4', 12);
      c.ellipsoid(0.07, 0.07, 0.05, 0.13, 0.13, 0.02, '#c8d0c4', 9, 0, 0, -0.7);
      c.surface = Surf.None;
      for (const s of [-1, 1]) c.tube([[0.15, 0.15, s * 0.03], [0.24, 0.17, s * 0.05], [0.27, 0.09, s * 0.03]], 0.008, '#c8d0c4', 0, 5);
      for (const [dx, dz] of [[0.36, 0.05], [0.46, -0.1], [0.33, -0.16]] as const) {
        c.ellipsoid(0.038, 0.034, 0.038, dx, 0.034, dz, '#a8525a', 10);
        c.cylinder(0.008, 0.02, dx, 0.072, dz, '#c8a06a', 6, 0.002);
      }
    } else if (kind === 3) {
      // Water bottles, one on its side.
      c.surface = Surf.None;
      const bottle = (m: THREE.Matrix4): void => {
        const q = new GeoBuilder();
        q.surface = Surf.None;
        q.lathe([[0.001, 0.215], [0.014, 0.213], [0.014, 0.19], [0.036, 0.155], [0.036, 0.02], [0.03, 0], [0.001, 0]], 0, 0, 0, '#a8cad6', 1, 14);
        q.cylinder(0.037, 0.06, 0, 0.095, 0, '#2f7ab8', 14);
        q.cylinder(0.016, 0.02, 0, 0.215, 0, '#2f6fb0', 10);
        const g = q.build();
        c.addBuilt(g, m);
        g.dispose();
      };
      bottle(new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0.1, 0.037, 0));
      bottle(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(-0.12, 0.037, 0.05));
    } else if (kind === 4) {
      // A newspaper, blown open.
      c.surface = Surf.None;
      for (const s of [-1, 1]) {
        c.box(0.27, 0.006, 0.38, s * 0.133, 0.016, 0, '#dcd6c6', 0, 0, s * 0.09);
        for (let l = 0; l < 6; l++) c.box(0.2, 0.002, l ? 0.012 : 0.035, s * 0.133, 0.021, -0.14 + l * 0.055, l ? '#8a867c' : '#2a2a2c', 0, 0, s * 0.09);
      }
      c.box(0.1, 0.003, 0.1, -0.09, 0.02, 0.1, '#6a6a68', 0, 0, -0.09);
    } else if (kind === 5) {
      // Rubber slippers, kicked off.
      c.surface = Surf.None;
      for (const s of [-1, 1]) {
        const [dx, dz, a] = [s * 0.1, s * 0.09, s * 0.45];
        c.rbox(0.088, 0.022, 0.245, dx, 0.012, dz, '#e8e2d2', 0.01, 1, 0, a, 0);
        c.rbox(0.09, 0.008, 0.247, dx, 0.006, dz, '#2e6fb7', 0.003, 1, 0, a, 0);
        const p = (u: number, v: number): [number, number] => [dx + u * Math.cos(a) + v * Math.sin(a), dz - u * Math.sin(a) + v * Math.cos(a)];
        const [t0, t1] = p(0, -0.07);
        for (const e of [-1, 1]) {
          const [q0, q1] = p(e * 0.04, 0.03);
          c.tube([[t0, 0.025, t1], [(t0 + q0) / 2, 0.06, (t1 + q1) / 2], [q0, 0.022, q1]], 0.007, '#2e6fb7', 0, 5);
        }
      }
    } else {
      // A steel tiffin on its side, its lid sprung.
      c.surface = Surf.None;
      const g = new GeoBuilder();
      g.surface = Surf.None;
      for (let k = 0; k < 3; k++) g.lathe([[0.001, 0.09], [0.075, 0.09], [0.08, 0.08], [0.08, 0.006], [0.074, 0], [0.001, 0]], 0, k * 0.092, 0, k % 2 ? '#b4bac0' : '#c2c8cd', 1, 16);
      g.tube([[0.085, 0.02, 0], [0.09, 0.3, 0], [0, 0.36, 0], [-0.09, 0.3, 0], [-0.085, 0.02, 0]], 0.008, '#9aa0a6', 0, 6);
      const t = g.build();
      c.addBuilt(t, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0.14, 0.081, 0));
      t.dispose();
      c.cylinder(0.08, 0.015, -0.27, 0.012, 0.1, '#c2c8cd', 16);
      c.surface = Surf.None;
      c.cylinder(0.05, 0.004, -0.21, 0.003, -0.05, '#c89a3a', 12);
    }
  });
}

/** A wire shopping trolley, a few things left in it. */
export function trolley(b: GeoBuilder, goods: Goods, i: number, x: number, z: number, r: number): void {
  drop(b, x, z, r, (c) => {
    c.surface = Surf.None;
    // The basket: rails round the top and bottom, wires between them, deeper at the back.
    for (const [y, w, d] of [[0.42, 0.44, 0.7], [0.86, 0.52, 0.84]] as const) for (const k of [-1, 1]) {
      c.box(0.022, 0.022, d, (k * w) / 2, y, 0, '#b8bec4');
      c.box(w, 0.022, 0.022, 0, y, (k * d) / 2, '#b8bec4');
    }
    c.box(0.44, 0.012, 0.7, 0, 0.42, 0, '#8f969c');
    for (const y of [0.57, 0.71]) for (const e of [-1, 1]) c.box(0.008, 0.008, 0.77, e * 0.24, y, 0, '#b8bec4');
    for (let k = 0; k < 9; k++) for (const e of [-1, 1]) c.box(0.008, 0.44, 0.008, e * 0.24, 0.64, -0.36 + k * 0.09, '#b8bec4', 0, 0, -e * 0.09);
    for (let k = 0; k < 5; k++) for (const e of [-1, 1]) c.box(0.008, 0.44, 0.008, -0.2 + k * 0.1, 0.64, e * 0.385, '#b8bec4', e * 0.16);
    c.tube([[-0.27, 0.99, 0.52], [0.27, 0.99, 0.52]], 0.018, '#c8281f', 0, 8);
    for (const e of [-1, 1]) {
      c.box(0.02, 0.2, 0.02, e * 0.25, 0.92, 0.47, '#b8bec4', 0.5);
      c.box(0.022, 0.022, 0.72, e * 0.21, 0.2, 0, '#9aa0a6');
      c.box(0.02, 0.26, 0.02, e * 0.21, 0.31, 0.3, '#9aa0a6');
      c.box(0.02, 0.26, 0.02, e * 0.21, 0.31, -0.24, '#9aa0a6', -0.3);
      for (const f of [-1, 1]) {
        c.cylinder(0.012, 0.09, e * 0.21, 0.145, f * 0.32, '#9aa0a6', 6);
        c.add(new THREE.CylinderGeometry(0.055, 0.055, 0.028, 12).rotateZ(Math.PI / 2), '#1c1c1f', e * 0.21, 0.055, f * 0.32);
      }
    }
  });
  const [co, s] = [Math.cos(r), Math.sin(r)];
  for (let k = 0; k < 4; k++) {
    const [dx, dz] = [-0.1 + (k % 2) * 0.2, -0.24 + k * 0.15];
    goods.pack(i * 3 + k * 5, x + dx * co + dz * s, 0.43, z - dx * s + dz * co, r + k * 1.4, k === 2 ? -1.1 : 0, 1, 0.9);
  }
}

/**
 * A crate of supplies: slats nailed to battens, rope handles, a paper tag in the colour of what is
 * in it. Medicine is in a white steel box with a red cross instead, tools in a red toolbox, and what
 * the family looks for at `home` in cardboard cartons. The lid is separate: it lifts while Raj searches.
 */
export function supplyCrate(kind: LootKind, colour: string, home = false): { box: THREE.BufferGeometry; lid: THREE.BufferGeometry } {
  const b = new GeoBuilder();
  const l = new GeoBuilder();
  if (kind === 'med') {
    b.surface = l.surface = Surf.None;
    b.rbox(0.8, 0.54, 0.6, 0, 0.27, 0, '#e4e2da', 0.04, 2);
    b.box(0.812, 0.03, 0.612, 0, 0.47, 0, '#9aa0a4');
    b.box(0.26, 0.085, 0.012, 0, 0.27, 0.302, '#c8281f');
    b.box(0.085, 0.26, 0.013, 0, 0.27, 0.302, '#c8281f');
    for (const s of [-1, 1]) {
      b.box(0.07, 0.1, 0.02, s * 0.26, 0.49, 0.305, '#7a8086');
      b.tube([[s * 0.405, 0.3, -0.11], [s * 0.45, 0.32, -0.09], [s * 0.45, 0.32, 0.09], [s * 0.405, 0.3, 0.11]], 0.012, '#7a8086', 0, 6);
    }
    l.rbox(0.82, 0.07, 0.62, 0, 0, 0, '#d8d6ce', 0.03, 2);
    return { box: b.build(), lid: l.build() };
  }
  if (kind === 'tools') {
    b.surface = l.surface = Surf.None;
    b.rbox(0.8, 0.46, 0.44, 0, 0.23, 0, '#b0281f', 0.03, 2);
    b.box(0.81, 0.02, 0.45, 0, 0.36, 0, '#7a1a14');
    for (const s of [-1, 1]) b.box(0.07, 0.12, 0.02, s * 0.24, 0.42, 0.226, '#c2c7cc');
    b.box(0.3, 0.12, 0.006, 0, 0.2, 0.222, '#e8b63a');
    // Tools standing up under the lid.
    b.box(0.72, 0.02, 0.38, 0, 0.47, 0, '#2a2c30');
    for (const [x, c] of [[-0.26, '#e8b63a'], [-0.08, '#3a6aa8'], [0.12, '#c2c7cc'], [0.27, '#2a2c30']] as const) b.box(0.05, 0.05, 0.32, x, 0.5, 0, c, 0, x, 0);
    l.rbox(0.82, 0.08, 0.46, 0, 0, 0, '#b0281f', 0.03, 2);
    l.tube([[-0.17, 0.03, 0], [-0.14, 0.11, 0], [0.14, 0.11, 0], [0.17, 0.03, 0]], 0.014, '#2a2c30', 0, 7);
    return { box: b.build(), lid: l.build() };
  }
  if (home) {
    b.surface = l.surface = Surf.None;
    const card = '#b58a58';
    for (const s of [-1, 1]) {
      b.box(0.72, 0.5, 0.012, 0, 0.25, s * 0.25, card);
      b.box(0.012, 0.5, 0.5, s * 0.354, 0.25, 0, '#aa8050');
      b.box(0.012, 0.2, 0.49, s * 0.42, 0.44, 0, '#c09664', 0, 0, s * -0.7);
    }
    // Folded clothes, a box, a photo frame: the things nobody had unpacked.
    b.surface = Surf.Fabric;
    b.rbox(0.36, 0.1, 0.42, -0.15, 0.4, 0, '#3f7a78', 0.04, 2, 0.04, 0.1, 0);
    b.rbox(0.28, 0.12, 0.3, 0.17, 0.4, 0.05, '#c86a5a', 0.04, 2, 0, -0.2, 0.05);
    b.surface = Surf.None;
    b.box(0.73, 0.06, 0.514, 0, 0.18, 0, '#d8c8a0');
    b.box(0.3, 0.15, 0.004, 0, 0.32, 0.258, colour, 0, 0, -0.04);
    for (let i = 0; i < 2; i++) l.box(0.7, 0.012, 0.245, 0, 0, (i - 0.5) * 0.25, i ? '#c09664' : '#b99060', i ? -0.12 : 0.12);
    return { box: b.build(), lid: l.build() };
  }
  b.surface = l.surface = Surf.Wood;
  const wood = ['#a57f4e', '#b38c58', '#9a7446'];
  // Dark behind the gaps between the slats.
  b.box(0.74, 0.5, 0.54, 0, 0.28, 0, '#2e2216');
  for (let r = 0; r < 4; r++) {
    const y = 0.085 + r * 0.133;
    for (const s of [-1, 1]) {
      b.box(0.8, 0.118, 0.022, 0, y, s * 0.289, wood[(r + (s > 0 ? 0 : 1)) % 3]!);
      b.box(0.022, 0.118, 0.556, s * 0.389, y, 0, wood[(r + 2) % 3]!);
    }
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.box(0.075, 0.54, 0.02, sx * 0.355, 0.275, sz * 0.309, '#8a6638');
    for (const y of [0.09, 0.22, 0.355, 0.485]) b.box(0.012, 0.012, 0.006, sx * 0.355, y, sz * 0.321, '#4a4a4a');
  }
  b.box(0.09, 0.66, 0.018, 0, 0.283, -0.309, '#8a6638', 0, 0, 1.0);
  b.surface = Surf.None;
  for (const s of [-1, 1]) b.tube([[s * 0.4, 0.38, -0.12], [s * 0.45, 0.3, -0.08], [s * 0.45, 0.3, 0.08], [s * 0.4, 0.38, 0.12]], 0.014, '#c8b078', 0, 6);
  b.box(0.36, 0.23, 0.006, 0, 0.29, 0.304, '#ded6c0', 0, 0, 0.03);
  b.box(0.36, 0.075, 0.008, 0, 0.368, 0.304, colour, 0, 0, 0.03);
  for (let i = 0; i < 3; i++) b.box(0.26 - i * 0.05, 0.014, 0.008, -0.02 - i * 0.02, 0.3 - i * 0.038, 0.304, '#5a5448', 0, 0, 0.03);
  for (let i = 0; i < 5; i++) l.box(0.84, 0.024, 0.115, 0, 0, -0.25 + i * 0.125, wood[(i * 2) % 3]!);
  for (const s of [-1, 1]) l.box(0.07, 0.022, 0.62, s * 0.3, 0.022, 0, '#8a6638');
  return { box: b.build(), lid: l.build() };
}
