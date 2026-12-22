import * as THREE from 'three';
import type { PropKind } from '../systems/footTasks';
import { commuterBody } from './bikes';
import { GeoBuilder } from './geo';
import { Surf } from './surfaces';

/**
 * The things a mission on foot is about: what Raj works at, and what he carries. Each is modelled
 * at its real size, standing on the ground with its front to +z (towards the way in).
 */

export interface TaskProp {
  still: THREE.BufferGeometry;
  /** The part that moves while it is worked at, and how: turned about an axis, or swung like a bell. */
  moving?: { geo: THREE.BufferGeometry; at: [number, number, number]; axis: 'x' | 'y' | 'z'; swing?: boolean; /** It stays where it is until the work is done, then turns this far. */ opens?: number };
  /** Where its little light sits (red until it is done, then green), if it has one. */
  lamp?: [number, number, number];
  /** Where his hands go, height above the ground. */
  hands: number;
}

const STEEL = '#7d858d';
const DARK = '#2b3036';
const RUST = '#8a5a3c';
const YELLOW = '#d9a521';

/** An upright cabinet: the fuse box and the control panel. */
function cabinet(b: GeoBuilder, w: number, h: number, colour: string): void {
  b.surface = Surf.Metal;
  b.rbox(w, h, 0.3, 0, 0.12 + h / 2, -0.1, colour, 0.015);
  b.box(w - 0.08, h - 0.08, 0.02, 0, 0.12 + h / 2, 0.055, '#20252b');
  for (const s of [-1, 1]) b.box(0.05, 0.12, 0.24, s * (w / 2 - 0.08), 0.06, -0.1, DARK);
  // The door, hanging open to the side.
  b.box(0.02, h - 0.02, w * 0.62, w / 2 + 0.02, 0.12 + h / 2, 0.22, colour, 0, 0.35);
  b.surface = Surf.Generic;
}

const MODELS: Record<PropKind, () => TaskProp> = {
  fuse: () => {
    const b = new GeoBuilder();
    cabinet(b, 0.62, 1.15, '#6f7a70');
    for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) b.box(0.07, 0.15, 0.05, -0.18 + i * 0.12, 0.45 + j * 0.26, 0.08, (i + j) % 3 ? '#e8e2d0' : '#c04a34');
    for (const [x, c] of [[-0.12, '#c8281f'], [0, '#e0b23a'], [0.12, '#2f62b0']] as const) b.tube([[x, 0.36, 0.08], [x * 1.6, 0.24, 0.14], [x * 0.7, 0.13, 0.05]], 0.012, c);
    const m = new GeoBuilder();
    m.surface = Surf.Metal;
    m.box(0.05, 0.2, 0.05, 0, 0.09, 0.03, '#c8281f');
    return { still: b.build(), moving: { geo: m.build(), at: [0.18, 1.12, 0.09], axis: 'x' }, lamp: [-0.2, 1.2, 0.07], hands: 0.95 };
  },
  panel: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Metal;
    b.rbox(1.0, 0.75, 0.45, 0, 0.38, -0.08, '#5d6b78', 0.02);
    b.rbox(1.0, 0.08, 0.6, 0, 0.82, -0.02, '#49545f', 0.02, 1, 0.42);
    b.surface = Surf.Generic;
    for (let i = 0; i < 5; i++) b.cylinder(0.035, 0.03, -0.36 + i * 0.18, 0.87, 0.04, ['#c8281f', '#e0b23a', '#3f8a4a', '#d8d4c8', '#c8281f'][i]!, 10);
    b.box(0.34, 0.02, 0.14, -0.2, 0.93, -0.12, '#9fd0c0', 0.42);
    b.box(0.34, 0.02, 0.14, 0.22, 0.93, -0.12, '#20252b', 0.42);
    return { still: b.build(), lamp: [0.42, 0.95, 0.0], hands: 0.98 };
  },
  valve: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Metal;
    b.cylinder(0.11, 0.95, 0, 0.47, 0, '#4b6a7c', 12);
    b.add(new THREE.CylinderGeometry(0.11, 0.11, 1.5, 12).rotateZ(Math.PI / 2), '#4b6a7c', 0, 0.3, 0);
    for (const x of [-0.6, 0.6]) b.add(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 12).rotateZ(Math.PI / 2), RUST, x, 0.3, 0);
    b.cylinder(0.16, 0.05, 0, 0.93, 0, RUST, 12);
    b.cylinder(0.03, 0.2, 0, 1.03, 0, STEEL, 8);
    const m = new GeoBuilder();
    m.surface = Surf.Metal;
    m.add(new THREE.TorusGeometry(0.21, 0.022, 8, 22).rotateX(Math.PI / 2), '#b8372a', 0, 0, 0);
    for (const a of [0, Math.PI / 2]) m.box(0.42, 0.025, 0.035, 0, 0, 0, '#b8372a', 0, a);
    return { still: b.build(), moving: { geo: m.build(), at: [0, 1.12, 0], axis: 'y' }, hands: 1.12 };
  },
  crank: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Metal;
    b.rbox(0.5, 0.62, 0.4, 0, 0.46, -0.08, '#a8482c', 0.03);
    for (const s of [-1, 1]) b.box(0.06, 0.3, 0.44, s * 0.24, 0.15, -0.08, DARK);
    b.cylinder(0.05, 0.5, -0.16, 1.0, -0.2, DARK, 8);
    b.add(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 16).rotateX(Math.PI / 2), STEEL, 0, 0.55, 0.14);
    const m = new GeoBuilder();
    m.surface = Surf.Metal;
    m.box(0.04, 0.26, 0.03, 0, 0.12, 0, STEEL);
    m.add(new THREE.CylinderGeometry(0.02, 0.02, 0.18, 8).rotateX(Math.PI / 2), DARK, 0, 0.24, 0.09);
    return { still: b.build(), moving: { geo: m.build(), at: [0, 0.55, 0.19], axis: 'z' }, lamp: [0.16, 0.8, 0.0], hands: 0.75 };
  },
  engine: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Metal;
    b.rbox(1.0, 0.5, 0.6, 0, 0.5, -0.1, '#3f5a48', 0.04);
    b.box(1.1, 0.12, 0.7, 0, 0.18, -0.1, DARK);
    b.cylinder(0.18, 0.42, 0.28, 0.9, -0.12, '#3f5a48', 12);
    b.cylinder(0.05, 0.5, -0.34, 0.98, -0.2, RUST, 8);
    for (let i = 0; i < 6; i++) b.box(0.02, 0.36, 0.04, -0.4 + i * 0.1, 0.5, 0.21, '#2c4034');
    const m = new GeoBuilder();
    m.surface = Surf.Metal;
    m.add(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 18).rotateX(Math.PI / 2), STEEL, 0, 0, 0);
    m.box(0.3, 0.05, 0.07, 0, 0, 0.01, DARK);
    return { still: b.build(), moving: { geo: m.build(), at: [0.3, 0.5, 0.24], axis: 'z' }, lamp: [-0.42, 0.8, 0.16], hands: 0.78 };
  },
  pump: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Metal;
    b.cylinder(0.24, 0.06, 0, 0.03, 0, STEEL, 14);
    b.cylinder(0.09, 1.0, 0, 0.5, 0, '#3f7a52', 12);
    b.cylinder(0.13, 0.16, 0, 1.05, 0, '#3f7a52', 12, 0.06);
    b.tube([[0, 0.82, 0.06], [0, 0.86, 0.24], [0, 0.74, 0.33]], 0.045, '#3f7a52');
    const m = new GeoBuilder();
    m.surface = Surf.Metal;
    m.box(0.035, 0.035, 0.75, 0, 0.0, 0.3, STEEL);
    return { still: b.build(), moving: { geo: m.build(), at: [0.1, 1.08, 0], axis: 'x', swing: true }, hands: 1.0 };
  },
  winch: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Metal;
    for (const s of [-1, 1]) {
      b.box(0.06, 0.95, 0.08, s * 0.36, 0.45, 0, YELLOW, 0, 0, s * 0.12);
      b.box(0.1, 0.05, 0.6, s * 0.42, 0.03, 0, DARK);
    }
    b.surface = Surf.Fabric;
    b.add(new THREE.CylinderGeometry(0.13, 0.13, 0.56, 16).rotateZ(Math.PI / 2), '#b89a68', 0, 0.78, 0);
    const m = new GeoBuilder();
    m.surface = Surf.Metal;
    m.box(0.03, 0.3, 0.04, 0, 0.14, 0, STEEL);
    m.add(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 8).rotateZ(Math.PI / 2), DARK, 0.07, 0.28, 0);
    return { still: b.build(), moving: { geo: m.build(), at: [0.42, 0.78, 0], axis: 'x' }, hands: 0.92 };
  },
  bell: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Wood;
    for (const s of [-1, 1]) b.rbox(0.12, 2.2, 0.12, s * 0.62, 1.1, 0, '#6b4a30', 0.02);
    b.rbox(1.6, 0.14, 0.16, 0, 2.2, 0, '#6b4a30', 0.02);
    const m = new GeoBuilder();
    m.surface = Surf.Metal;
    m.lathe([[0.0, -0.05], [0.09, -0.07], [0.15, -0.18], [0.18, -0.4], [0.25, -0.55], [0.23, -0.57], [0.0, -0.45]], 0, 0, 0, '#b88a3a', 1, 20);
    m.ellipsoid(0.05, 0.05, 0.05, 0, -0.56, 0, '#8a6426', 10);
    m.cylinder(0.012, 0.6, 0, -0.85, 0, '#c8b48a', 6);
    return { still: b.build(), moving: { geo: m.build(), at: [0, 2.12, 0], axis: 'x', swing: true }, hands: 1.05 };
  },
  radio: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Wood;
    b.box(0.95, 0.05, 0.5, 0, 0.74, -0.05, '#7a5a3c');
    for (const x of [-0.42, 0.42]) for (const z of [-0.24, 0.14]) b.box(0.05, 0.72, 0.05, x, 0.36, z, '#5e442c');
    b.surface = Surf.Metal;
    b.rbox(0.5, 0.26, 0.3, -0.08, 0.9, -0.08, '#4c5638', 0.015);
    b.surface = Surf.Generic;
    b.box(0.2, 0.09, 0.01, -0.17, 0.94, 0.076, '#e8c86a');
    for (const x of [0.0, 0.08]) b.add(new THREE.CylinderGeometry(0.024, 0.024, 0.03, 10).rotateX(Math.PI / 2), '#1b1e18', x, 0.86, 0.085);
    b.box(0.09, 0.05, 0.16, 0.3, 0.79, 0.03, '#1b1e18');
    b.tube([[0.12, 0.98, 0], [0.22, 1.5, -0.04], [0.24, 1.9, -0.05]], 0.008, '#c8ccd0', 0.05, 5);
    return { still: b.build(), lamp: [0.1, 0.96, 0.08], hands: 0.92 };
  },
  rope: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Wood;
    b.cylinder(0.09, 1.0, 0, 0.5, 0, '#6b4a30', 10);
    b.surface = Surf.Fabric;
    for (let i = 0; i < 4; i++) b.add(new THREE.TorusGeometry(0.12, 0.024, 6, 16).rotateX(Math.PI / 2), '#c9b07a', 0, 0.62 + i * 0.05, 0);
    b.tube([[0.12, 0.7, 0], [0.5, 0.25, 0.1], [0.9, 0.04, 0.12]], 0.022, '#c9b07a');
    return { still: b.build(), hands: 0.75 };
  },
  wire: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Metal;
    for (const s of [-1, 1]) b.cylinder(0.045, 1.6, s * 0.8, 0.8, 0, STEEL, 8);
    for (let i = 0; i < 5; i++) b.add(new THREE.CylinderGeometry(0.008, 0.008, 1.62, 5).rotateZ(Math.PI / 2), '#a8b0b8', 0, 0.35 + i * 0.27, 0);
    for (let i = 0; i < 9; i++) b.box(0.05, 0.05, 0.008, -0.7 + i * 0.175, 0.35 + (i % 5) * 0.27, 0, '#c8d0d8', 0, 0, 0.78);
    return { still: b.build(), hands: 0.9 };
  },
  // A tin store cupboard of a shed with one door, which swings open when the lock gives.
  shed: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Metal;
    const [wall, rib] = ['#5f7a78', '#4f6866'];
    for (const s of [-1, 1]) {
      b.box(0.04, 2.02, 0.96, s * 0.62, 1.01, -0.02, wall);
      for (let i = 0; i < 5; i++) b.box(0.02, 2.0, 0.05, s * 0.647, 1.01, -0.42 + i * 0.2, rib);
    }
    b.box(1.24, 2.02, 0.04, 0, 1.01, -0.48, wall);
    b.box(1.2, 2.0, 0.02, 0, 1.0, 0.1, '#0c0e10');
    for (const s of [-1, 1]) b.rbox(0.14, 2.04, 0.08, s * 0.57, 1.02, 0.45, rib, 0.01);
    b.rbox(1.28, 0.14, 0.08, 0, 1.98, 0.45, rib, 0.01);
    // The roof, a sheet with a fall to the back, and a lamp bracket under its lip.
    b.box(1.44, 0.03, 1.2, 0, 2.12, 0.0, RUST, 0.07);
    for (let i = 0; i < 8; i++) b.box(0.04, 0.03, 1.2, -0.63 + i * 0.18, 2.14, 0.0, '#79492f', 0.07);
    b.surface = Surf.Wood;
    b.box(1.24, 0.06, 0.94, 0, 0.03, -0.02, '#5e442c');
    const m = new GeoBuilder();
    m.surface = Surf.Metal;
    m.rbox(0.98, 1.84, 0.045, 0.49, 0, 0, '#7a3a30', 0.01);
    for (const y of [-0.6, 0.55]) m.box(0.9, 0.06, 0.02, 0.49, y, 0.03, '#64302a');
    m.box(0.12, 0.05, 0.03, 0.9, 0.05, 0.04, STEEL);
    m.box(0.07, 0.08, 0.04, 0.9, -0.03, 0.05, '#c8a24a');
    return { still: b.build(), moving: { geo: m.build(), at: [-0.49, 0.98, 0.46], axis: 'y', opens: -1.9 }, lamp: [0, 1.98, 0.5], hands: 1.02 };
  },
  // The bus's door is held shut by air: a cock on a stand pipe, and the hose to the bus.
  airline: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Metal;
    b.cylinder(0.15, 0.05, 0, 0.025, 0, DARK, 14);
    b.cylinder(0.035, 0.95, 0, 0.5, 0, STEEL, 10);
    b.rbox(0.2, 0.24, 0.14, 0, 1.0, 0, '#b8372a', 0.02);
    b.add(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 16).rotateX(Math.PI / 2), '#e8e2d0', 0, 1.05, 0.075);
    b.surface = Surf.None;
    b.tube([[0.1, 0.96, 0], [0.3, 0.7, 0], [0.42, 0.12, -0.02], [0.75, 0.05, -0.05], [1.15, 0.3, -0.05]], 0.022, '#23262b');
    const m = new GeoBuilder();
    m.surface = Surf.Metal;
    m.box(0.2, 0.03, 0.03, 0.09, 0, 0, YELLOW);
    return { still: b.build(), moving: { geo: m.build(), at: [0, 0.93, 0.09], axis: 'z', opens: -1.5 }, lamp: [0, 1.15, 0.0], hands: 1.0 };
  },
  // A motorbike on its stand, side on to whoever walks up to it.
  bike: () => {
    const body = new GeoBuilder();
    commuterBody(body, '#a3281f');
    const b = new GeoBuilder();
    b.addBuilt(body.build(), new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, Math.PI / 2, 0.09, 'YXZ')));
    return { still: b.build(), hands: 0.86 };
  },
  bed: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Metal;
    for (const x of [-0.42, 0.42]) for (const z of [-0.32, 0.32]) b.cylinder(0.02, 0.6, x, 0.3, z, '#c8ccd0', 8);
    b.box(0.92, 0.05, 0.7, 0, 0.5, 0, '#c8ccd0');
    b.surface = Surf.Fabric;
    b.rbox(0.86, 0.12, 0.64, 0, 0.58, 0, '#cfe0e2', 0.04, 2);
    b.rbox(0.26, 0.09, 0.44, -0.28, 0.68, 0, '#eef2f0', 0.04, 2);
    b.rbox(0.42, 0.06, 0.66, 0.2, 0.66, 0, '#6f9aa8', 0.02, 1);
    return { still: b.build(), hands: 0.8 };
  },
  lamp: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Metal;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      b.tube([[0, 1.0, 0], [Math.sin(a) * 0.35, 0.02, Math.cos(a) * 0.35]], 0.02, YELLOW, 0, 6);
    }
    b.cylinder(0.025, 0.9, 0, 1.4, 0, YELLOW, 8);
    b.rbox(0.42, 0.28, 0.14, 0, 1.9, 0.02, DARK, 0.02);
    b.surface = Surf.Generic;
    b.box(0.36, 0.22, 0.02, 0, 1.9, 0.1, '#fff4d0');
    return { still: b.build(), lamp: [0, 1.68, 0.05], hands: 1.1 };
  },
  stove: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Brick;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      if (i === 0) continue;
      b.box(0.24, 0.26, 0.14, Math.sin(a) * 0.32, 0.13, Math.cos(a) * 0.32, i % 2 ? '#96563c' : '#83482f', 0, a);
    }
    b.surface = Surf.Metal;
    b.lathe([[0.16, 0.3], [0.36, 0.36], [0.42, 0.62], [0.38, 0.8], [0.35, 0.8], [0.38, 0.62], [0.3, 0.42]], 0, 0, 0, '#5a5e62', 1, 20);
    b.surface = Surf.Wood;
    for (let i = 0; i < 4; i++) b.add(new THREE.CylinderGeometry(0.03, 0.035, 0.5, 7).rotateX(Math.PI / 2 - 0.15), '#5a3f28', -0.12 + i * 0.08, 0.09, 0.22, 0, i * 0.3 - 0.4);
    return { still: b.build(), hands: 0.85 };
  },
  grave: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Sand;
    b.ellipsoid(0.45, 0.18, 0.9, 0, 0.02, 0, '#6f5540', 14);
    b.surface = Surf.Rock;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      b.rock(0.09, Math.sin(a) * 0.5, 0.05, Math.cos(a) * 0.95, '#8d8478', 0.7, i);
    }
    b.surface = Surf.Generic;
    for (let i = 0; i < 6; i++) b.ellipsoid(0.05, 0.035, 0.05, -0.15 + (i % 3) * 0.14, 0.2, -0.2 + i * 0.09, i % 2 ? '#e8902a' : '#f0c23a', 7);
    return { still: b.build(), hands: 0.6 };
  },
  // ---- Carried ----
  can: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Metal;
    b.rbox(0.34, 0.42, 0.17, 0, 0.21, 0, '#b0301f', 0.03, 2);
    b.box(0.24, 0.02, 0.18, 0, 0.24, 0, '#8a2418', 0, 0, 0.7);
    b.box(0.24, 0.02, 0.18, 0, 0.24, 0, '#8a2418', 0, 0, -0.7);
    b.rbox(0.18, 0.03, 0.03, -0.03, 0.475, 0, '#8a2418', 0.01);
    for (const x of [-0.11, 0.05]) b.box(0.025, 0.06, 0.03, x, 0.44, 0, '#8a2418');
    b.cylinder(0.03, 0.05, 0.12, 0.44, 0, DARK, 8);
    return { still: b.build(), hands: 0.4 };
  },
  water: () => {
    const b = new GeoBuilder();
    b.surface = Surf.None;
    b.cylinder(0.15, 0.4, 0, 0.2, 0, '#7fb8d8', 16);
    b.cylinder(0.15, 0.08, 0, 0.44, 0, '#7fb8d8', 16, 0.05);
    b.cylinder(0.045, 0.06, 0, 0.5, 0, '#2f6fae', 10);
    for (const y of [0.12, 0.28]) b.cylinder(0.154, 0.03, 0, y, 0, '#a8d4ea', 16);
    return { still: b.build(), hands: 0.4 };
  },
  sack: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Fabric;
    b.rbox(0.5, 0.26, 0.34, 0, 0.15, 0, '#cdb98a', 0.12, 3);
    b.ellipsoid(0.07, 0.07, 0.1, 0.27, 0.18, 0, '#b8a272', 8);
    b.box(0.2, 0.01, 0.16, -0.02, 0.284, 0, '#7a8a5a');
    return { still: b.build(), hands: 0.25 };
  },
  battery: () => {
    const b = new GeoBuilder();
    b.surface = Surf.None;
    b.rbox(0.4, 0.24, 0.22, 0, 0.13, 0, '#23262b', 0.02);
    b.box(0.41, 0.05, 0.23, 0, 0.245, 0, '#b8372a');
    for (const [x, c] of [[-0.13, '#c8281f'], [0.13, '#5a6068']] as const) b.cylinder(0.022, 0.05, x, 0.29, 0.05, c, 8);
    b.tube([[-0.18, 0.27, 0], [0, 0.4, 0], [0.18, 0.27, 0]], 0.012, '#3a3e44');
    return { still: b.build(), hands: 0.3 };
  },
  cylinder: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Metal;
    b.lathe([[0.0, 0.02], [0.15, 0.04], [0.17, 0.1], [0.17, 0.42], [0.13, 0.52], [0.05, 0.55], [0.0, 0.55]], 0, 0, 0, '#c4452f', 1, 18);
    b.ring(0.11, 0.11, 0.09, 0, 0.6, 0, '#9a3322', 16);
    b.ring(0.14, 0.14, 0.05, 0, 0.02, 0, '#9a3322', 16);
    b.cylinder(0.025, 0.07, 0, 0.59, 0, '#c8a24a', 8);
    return { still: b.build(), hands: 0.4 };
  },
  box: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Generic;
    b.rbox(0.46, 0.3, 0.32, 0, 0.16, 0, '#e4e2da', 0.015);
    b.box(0.47, 0.05, 0.33, 0, 0.27, 0, '#c9c6ba');
    b.box(0.14, 0.04, 0.01, 0, 0.15, 0.165, '#c8281f');
    b.box(0.04, 0.14, 0.01, 0, 0.15, 0.165, '#c8281f');
    return { still: b.build(), hands: 0.28 };
  },
  plank: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Wood;
    for (let i = 0; i < 3; i++) b.box(1.3, 0.035, 0.16, (i - 1) * 0.05, 0.03 + i * 0.045, (i - 1) * 0.03, ['#8a6238', '#96703f', '#7d5830'][i]!, 0, (i - 1) * 0.04);
    return { still: b.build(), hands: 0.14 };
  },
  wood: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Wood;
    for (let i = 0; i < 7; i++) {
      const [x, y] = [[-0.09, 0.05], [0, 0.05], [0.09, 0.05], [-0.045, 0.12], [0.045, 0.12], [0, 0.19], [0.1, 0.13]][i]!;
      b.add(new THREE.CylinderGeometry(0.042, 0.046, 0.62, 8).rotateZ(Math.PI / 2), ['#7a5634', '#8a6540', '#6b4a2c'][i % 3]!, i * 0.01 - 0.03, y!, x!);
    }
    b.surface = Surf.Fabric;
    for (const x of [-0.18, 0.18]) b.add(new THREE.TorusGeometry(0.13, 0.012, 6, 16).rotateY(Math.PI / 2), '#c9b07a', x, 0.11, 0);
    return { still: b.build(), hands: 0.2 };
  },
  coil: () => {
    const b = new GeoBuilder();
    b.surface = Surf.None;
    for (let i = 0; i < 4; i++) b.add(new THREE.TorusGeometry(0.17 - (i % 2) * 0.02, 0.026, 7, 22).rotateX(Math.PI / 2), i % 2 ? '#2c2f34' : '#383c42', 0, 0.04 + i * 0.045, 0);
    return { still: b.build(), hands: 0.2 };
  },
};

const made = new Map<PropKind, TaskProp>();
/** One of each, built the first time it is wanted and kept. */
export function taskProp(kind: PropKind): TaskProp {
  let p = made.get(kind);
  if (!p) {
    p = MODELS[kind]();
    made.set(kind, p);
  }
  return p;
}

export const PROP_KINDS = Object.keys(MODELS) as PropKind[];
