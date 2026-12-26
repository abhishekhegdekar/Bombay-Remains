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
  moving?: { geo: THREE.BufferGeometry; at: [number, number, number]; axis: 'x' | 'y' | 'z'; swing?: boolean; /** It stays where it is until the work is done, then turns this far. */ opens?: number; /** The handle, in the moving part's own frame, and where the other hand holds on, in the machine's. */ grip?: [number, number, number]; rest?: [number, number, number] };
  /** Where its little light sits (red until it is done, then green), if it has one. */
  lamp?: [number, number, number];
  /** Where a wick burns once it is done, if it is something that is lit. */
  flame?: [number, number, number];
  /** What it looks like on a wall, where that is a different thing from the one on the floor. */
  hung?: THREE.BufferGeometry;
  /** What holds it up where there is no wall to hang it on. */
  stand?: THREE.BufferGeometry;
  /** Where his hands go, height above the ground. */
  hands: number;
}

const STEEL = '#7d858d';
const DARK = '#2b3036';
const RUST = '#8a5a3c';
const YELLOW = '#d9a521';

const MODELS: Record<PropKind, () => TaskProp> = {
  // Hung at the height of a man's chest, on a wall or on a lamp pole: nobody stands a fuse box on the floor.
  fuse: () => {
    const b = new GeoBuilder();
    b.surface = Surf.None;
    const y = 1.42;
    b.rbox(0.56, 0.78, 0.17, 0, y, 0.085, '#6f7a70', 0.015);
    b.box(0.49, 0.71, 0.012, 0, y, 0.172, '#20252b');
    // Its door, swung open to the side, with the lightning sign on it.
    b.box(0.02, 0.76, 0.5, 0.31, y, 0.4, '#6f7a70', 0, 0.12);
    b.box(0.012, 0.16, 0.16, 0.327, y + 0.12, 0.42, '#e0b23a', Math.PI / 4, 0.12);
    // The feed coming down to it in a steel pipe, and the one going out to the lights.
    b.tube([[-0.16, y + 0.38, 0.06], [-0.16, 2.6, 0.04]], 0.022, '#9aa0a5', 0, 7);
    b.tube([[0.14, y - 0.38, 0.06], [0.14, 0.12, 0.04]], 0.018, '#9aa0a5', 0, 7);
    b.surface = Surf.Generic;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) b.box(0.07, 0.15, 0.05, -0.17 + i * 0.1, y - 0.02 + j * 0.24, 0.19, (i + j) % 3 ? '#e8e2d0' : '#c04a34');
    for (const [x, c] of [[-0.12, '#c8281f'], [0, '#e0b23a'], [0.1, '#2f62b0']] as const) b.tube([[x, y - 0.1, 0.19], [x * 1.5, y - 0.2, 0.25], [x * 0.7, y - 0.31, 0.18]], 0.011, c);
    const m = new GeoBuilder();
    m.surface = Surf.None;
    m.box(0.04, 0.17, 0.04, 0, 0.07, 0.03, '#c8281f');
    const p = new GeoBuilder();
    p.surface = Surf.Concrete;
    p.rbox(0.5, 0.16, 0.5, 0, 0.08, -0.09, '#8f8a80', 0.02);
    p.surface = Surf.Metal;
    p.cylinder(0.085, 4.4, 0, 2.2, -0.09, '#7d858d', 12, 0.06);
    for (const v of [1.15, 1.7]) p.box(0.2, 0.045, 0.2, 0, v, -0.06, '#4b5259');
    p.tube([[0, 4.3, -0.09], [0, 4.55, 0.1], [0, 4.6, 0.7]], 0.035, '#7d858d', 0.1, 7);
    p.rbox(0.24, 0.08, 0.42, 0, 4.58, 0.86, '#5b636b', 0.02);
    p.surface = Surf.Generic;
    return { still: b.build(), moving: { geo: m.build(), at: [0.19, y + 0.14, 0.19], axis: 'x' }, lamp: [-0.2, y + 0.33, 0.18], hands: 1.42, stand: p.build() };
  },
  panel: () => {
    const b = new GeoBuilder();
    b.surface = Surf.None;
    b.rbox(1.0, 0.75, 0.45, 0, 0.38, -0.08, '#5d6b78', 0.02);
    b.rbox(1.0, 0.08, 0.6, 0, 0.82, -0.02, '#49545f', 0.02, 1, 0.42);
    b.surface = Surf.Generic;
    for (let i = 0; i < 5; i++) b.cylinder(0.035, 0.03, -0.36 + i * 0.18, 0.87, 0.04, ['#c8281f', '#e0b23a', '#3f8a4a', '#d8d4c8', '#c8281f'][i]!, 10);
    b.box(0.34, 0.02, 0.14, -0.2, 0.93, -0.12, '#9fd0c0', 0.42);
    b.box(0.34, 0.02, 0.14, 0.22, 0.93, -0.12, '#20252b', 0.42);
    // On the side of a lorry's cab: the horn's relay with its lid off, two wires pulled out of it, and the trumpets above.
    const h = new GeoBuilder();
    h.surface = Surf.Metal;
    h.rbox(0.34, 0.26, 0.12, 0, 1.22, 0.06, '#3f464c', 0.02);
    h.box(0.28, 0.2, 0.01, 0, 1.22, 0.122, '#17191c');
    h.box(0.32, 0.015, 0.22, 0, 1.08, 0.22, '#3f464c', 0.5);
    for (const [x, len] of [[-0.12, 0.5], [0.1, 0.38]] as const) {
      h.add(new THREE.CylinderGeometry(0.075, 0.02, len, 14, 1, true).rotateX(Math.PI / 2), '#c9ced2', x, 1.72, 0.1 + len / 2);
      h.add(new THREE.SphereGeometry(0.05, 10, 8), '#8f959a', x, 1.72, 0.08);
    }
    h.box(0.4, 0.04, 0.05, 0, 1.64, 0.04, '#5b636b');
    h.surface = Surf.None;
    h.tube([[-0.06, 1.24, 0.13], [-0.16, 1.05, 0.26], [0.02, 0.96, 0.24]], 0.012, '#c8281f');
    h.tube([[0.06, 1.24, 0.13], [0.17, 1.08, 0.24], [0.06, 0.98, 0.27]], 0.012, '#e0b23a');
    h.tube([[0, 1.35, 0.08], [0.05, 1.5, 0.06], [-0.02, 1.68, 0.07]], 0.014, '#17191c');
    h.surface = Surf.Generic;
    return { still: b.build(), hung: h.build(), lamp: [0.42, 0.95, 0.0], hands: 0.98 };
  },
  // What feeds the siren on the white lorry: a case of batteries, thick cable, one big knife switch.
  siren: () => {
    const b = new GeoBuilder();
    b.surface = Surf.None;
    b.rbox(0.86, 0.62, 0.5, 0, 0.37, -0.06, '#e4e7e6', 0.03, 2);
    for (const s of [-1, 1]) for (const z of [-0.24, 0.12]) b.cylinder(0.045, 0.06, s * 0.34, 0.03, z, DARK, 10);
    b.box(0.6, 0.4, 0.02, 0, 0.42, 0.2, '#cfd4d3');
    b.box(0.16, 0.16, 0.012, -0.18, 0.46, 0.215, '#20252b');
    b.box(0.2, 0.05, 0.012, 0.14, 0.3, 0.215, '#c8281f');
    b.surface = Surf.Generic;
    for (const s of [-1, 1]) b.tube([[s * 0.2, 0.64, -0.1], [s * 0.26, 0.86, -0.2], [s * 0.3, 0.5, -0.42], [s * 0.34, 0.04, -0.62], [s * 0.5, 0.03, -1.1]], 0.026, s > 0 ? '#c8281f' : '#1c1c1e', 0.3, 7);
    const m = new GeoBuilder();
    m.surface = Surf.None;
    m.box(0.03, 0.24, 0.03, 0, 0.12, 0, '#c9ced2');
    m.cylinder(0.035, 0.12, 0, 0.27, 0, '#c8281f', 10);
    return { still: b.build(), moving: { geo: m.build(), at: [0, 0.68, 0.06], axis: 'x', opens: -1.5 }, lamp: [0.3, 0.74, 0.1], hands: 0.9 };
  },
  valve: () => {
    const b = new GeoBuilder();
    b.surface = Surf.None;
    b.cylinder(0.11, 0.95, 0, 0.47, 0, '#4b6a7c', 12);
    b.add(new THREE.CylinderGeometry(0.11, 0.11, 1.5, 12).rotateZ(Math.PI / 2), '#4b6a7c', 0, 0.3, 0);
    for (const x of [-0.6, 0.6]) b.add(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 12).rotateZ(Math.PI / 2), RUST, x, 0.3, 0);
    b.cylinder(0.16, 0.05, 0, 0.93, 0, RUST, 12);
    b.cylinder(0.03, 0.2, 0, 1.03, 0, STEEL, 8);
    const m = new GeoBuilder();
    m.surface = Surf.None;
    m.add(new THREE.TorusGeometry(0.21, 0.022, 8, 22).rotateX(Math.PI / 2), '#b8372a', 0, 0, 0);
    for (const a of [0, Math.PI / 2]) m.box(0.42, 0.025, 0.035, 0, 0, 0, '#b8372a', 0, a);
    return { still: b.build(), moving: { geo: m.build(), at: [0, 1.12, 0], axis: 'y' }, hands: 1.12 };
  },
  crank: () => {
    const b = new GeoBuilder();
    b.surface = Surf.None;
    b.rbox(0.5, 0.62, 0.4, 0, 0.46, -0.08, '#a8482c', 0.03);
    for (const s of [-1, 1]) b.box(0.06, 0.3, 0.44, s * 0.24, 0.15, -0.08, DARK);
    b.cylinder(0.05, 0.5, -0.16, 1.0, -0.2, DARK, 8);
    b.add(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 16).rotateX(Math.PI / 2), STEEL, 0, 0.55, 0.14);
    const m = new GeoBuilder();
    m.surface = Surf.None;
    m.box(0.04, 0.26, 0.03, 0, 0.12, 0, STEEL);
    m.add(new THREE.CylinderGeometry(0.02, 0.02, 0.18, 8).rotateX(Math.PI / 2), DARK, 0, 0.24, 0.09);
    return { still: b.build(), moving: { geo: m.build(), at: [0, 0.55, 0.19], axis: 'z', grip: [0, 0.24, 0.1], rest: [0.17, 0.78, 0.02] }, lamp: [0.16, 0.8, 0.0], hands: 0.75 };
  },
  engine: () => {
    const b = new GeoBuilder();
    b.surface = Surf.None;
    b.rbox(1.0, 0.5, 0.6, 0, 0.5, -0.1, '#3f5a48', 0.04);
    b.box(1.1, 0.12, 0.7, 0, 0.18, -0.1, DARK);
    b.cylinder(0.18, 0.42, 0.28, 0.9, -0.12, '#3f5a48', 12);
    b.cylinder(0.05, 0.5, -0.34, 0.98, -0.2, RUST, 8);
    for (let i = 0; i < 6; i++) b.box(0.02, 0.36, 0.04, -0.4 + i * 0.1, 0.5, 0.21, '#2c4034');
    const m = new GeoBuilder();
    m.surface = Surf.None;
    m.add(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 18).rotateX(Math.PI / 2), STEEL, 0, 0, 0);
    m.box(0.3, 0.05, 0.07, 0, 0, 0.01, DARK);
    return { still: b.build(), moving: { geo: m.build(), at: [0.3, 0.5, 0.24], axis: 'z' }, lamp: [-0.42, 0.8, 0.16], hands: 0.78 };
  },
  pump: () => {
    const b = new GeoBuilder();
    b.surface = Surf.None;
    b.cylinder(0.24, 0.06, 0, 0.03, 0, STEEL, 14);
    b.cylinder(0.09, 1.0, 0, 0.5, 0, '#3f7a52', 12);
    b.cylinder(0.13, 0.16, 0, 1.05, 0, '#3f7a52', 12, 0.06);
    b.tube([[0, 0.82, 0.06], [0, 0.86, 0.24], [0, 0.74, 0.33]], 0.045, '#3f7a52');
    const m = new GeoBuilder();
    m.surface = Surf.None;
    m.box(0.035, 0.035, 0.75, 0, 0.0, 0.3, STEEL);
    return { still: b.build(), moving: { geo: m.build(), at: [0.1, 1.08, 0], axis: 'x', swing: true }, hands: 1.0 };
  },
  winch: () => {
    const b = new GeoBuilder();
    b.surface = Surf.None;
    for (const s of [-1, 1]) {
      b.box(0.06, 0.95, 0.08, s * 0.36, 0.45, 0, YELLOW, 0, 0, s * 0.12);
      b.box(0.1, 0.05, 0.6, s * 0.42, 0.03, 0, DARK);
    }
    b.surface = Surf.Fabric;
    b.add(new THREE.CylinderGeometry(0.13, 0.13, 0.56, 16).rotateZ(Math.PI / 2), '#b89a68', 0, 0.78, 0);
    const m = new GeoBuilder();
    m.surface = Surf.None;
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
    m.surface = Surf.None;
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
    b.surface = Surf.None;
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
    b.surface = Surf.None;
    for (const s of [-1, 1]) b.cylinder(0.045, 1.6, s * 0.8, 0.8, 0, STEEL, 8);
    for (let i = 0; i < 5; i++) b.add(new THREE.CylinderGeometry(0.008, 0.008, 1.62, 5).rotateZ(Math.PI / 2), '#a8b0b8', 0, 0.35 + i * 0.27, 0);
    for (let i = 0; i < 9; i++) b.box(0.05, 0.05, 0.008, -0.7 + i * 0.175, 0.35 + (i % 5) * 0.27, 0, '#c8d0d8', 0, 0, 0.78);
    return { still: b.build(), hands: 0.9 };
  },
  // A tin store cupboard of a shed with one door, which swings open when the lock gives.
  shed: () => {
    const b = new GeoBuilder();
    b.surface = Surf.None;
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
    m.surface = Surf.None;
    m.rbox(0.98, 1.84, 0.045, 0.49, 0, 0, '#7a3a30', 0.01);
    for (const y of [-0.6, 0.55]) m.box(0.9, 0.06, 0.02, 0.49, y, 0.03, '#64302a');
    m.box(0.12, 0.05, 0.03, 0.9, 0.05, 0.04, STEEL);
    m.box(0.07, 0.08, 0.04, 0.9, -0.03, 0.05, '#c8a24a');
    return { still: b.build(), moving: { geo: m.build(), at: [-0.49, 0.98, 0.46], axis: 'y', opens: -1.9 }, lamp: [0, 1.98, 0.5], hands: 1.02 };
  },
  // The bus's door is held shut by air: a cock on a stand pipe, and the hose to the bus.
  airline: () => {
    const b = new GeoBuilder();
    b.surface = Surf.None;
    b.cylinder(0.15, 0.05, 0, 0.025, 0, DARK, 14);
    b.cylinder(0.035, 0.95, 0, 0.5, 0, STEEL, 10);
    b.rbox(0.2, 0.24, 0.14, 0, 1.0, 0, '#b8372a', 0.02);
    b.add(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 16).rotateX(Math.PI / 2), '#e8e2d0', 0, 1.05, 0.075);
    b.surface = Surf.None;
    b.tube([[0.1, 0.96, 0], [0.3, 0.7, 0], [0.42, 0.12, -0.02], [0.75, 0.05, -0.05], [1.15, 0.3, -0.05]], 0.022, '#23262b');
    const m = new GeoBuilder();
    m.surface = Surf.None;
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
  // An emergency telephone on its post, the lamp over it still alive.
  phone: () => {
    const b = new GeoBuilder();
    b.surface = Surf.None;
    b.box(0.3, 0.04, 0.3, 0, 0.02, 0, DARK);
    b.box(0.09, 1.0, 0.09, 0, 0.5, -0.06, '#d8d4c8');
    b.rbox(0.42, 0.66, 0.24, 0, 1.28, -0.02, '#e07a1c', 0.03, 2);
    b.box(0.34, 0.56, 0.02, 0, 1.26, 0.105, '#2a2c30');
    b.rbox(0.44, 0.06, 0.32, 0, 1.63, 0.02, '#c8661a', 0.015);
    b.surface = Surf.None;
    // The receiver on its hook, its cord, the call button and the plate that says what it is.
    b.rbox(0.07, 0.3, 0.06, -0.08, 1.3, 0.15, '#17191c', 0.02, 2);
    for (const y of [1.18, 1.42]) b.ellipsoid(0.045, 0.045, 0.04, -0.08, y, 0.16, '#17191c', 10);
    b.tube([[-0.08, 1.14, 0.15], [-0.02, 1.02, 0.17], [0.07, 1.06, 0.14]], 0.009, '#17191c', 0.1, 5);
    b.add(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 14).rotateX(Math.PI / 2), '#e8e2d0', 0.09, 1.28, 0.12);
    b.box(0.13, 0.08, 0.005, 0.09, 1.42, 0.118, '#f2ecdc');
    b.surface = Surf.Generic;
    return { still: b.build(), lamp: [0, 1.71, 0.02], hands: 1.28 };
  },
  // A coach's brake: the wheel on its stand, with the air pipe and the gauge.
  brake: () => {
    const b = new GeoBuilder();
    b.surface = Surf.None;
    b.box(0.34, 0.03, 0.3, 0, 0.015, 0, DARK);
    b.cylinder(0.055, 0.98, 0, 0.49, 0, '#3a4a6a', 12);
    b.rbox(0.2, 0.26, 0.16, 0, 0.72, 0.0, '#c8a21a', 0.02);
    b.tube([[0.1, 0.72, 0], [0.3, 0.66, 0], [0.32, 0.04, 0]], 0.028, '#2f3a4e', 0.1, 8);
    b.add(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 18).rotateX(Math.PI / 2), '#e8e2d0', 0, 0.76, 0.095);
    b.box(0.008, 0.055, 0.005, 0.012, 0.78, 0.118, '#c8281f', 0, 0, -0.7);
    const m = new GeoBuilder();
    m.surface = Surf.None;
    m.add(new THREE.TorusGeometry(0.19, 0.02, 8, 24).rotateX(Math.PI / 2), '#b8372a', 0, 0, 0);
    for (const a of [0, Math.PI / 3, -Math.PI / 3]) m.box(0.37, 0.022, 0.03, 0, 0, 0, '#b8372a', 0, a);
    m.cylinder(0.035, 0.05, 0, 0.01, 0, STEEL, 10);
    return { still: b.build(), moving: { geo: m.build(), at: [0, 1.02, 0], axis: 'y' }, lamp: [0, 0.88, 0.09], hands: 1.05 };
  },
  // An old gramophone on its cabinet, the horn turned to whoever is outside.
  gramophone: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Wood;
    b.rbox(0.62, 0.72, 0.5, 0, 0.42, -0.02, '#5a3420', 0.02, 1);
    for (const x of [-0.26, 0.26]) for (const z of [-0.22, 0.18]) b.cylinder(0.025, 0.08, x, 0.04, z, '#3a2114', 8);
    for (const s of [-1, 1]) b.rbox(0.25, 0.5, 0.02, s * 0.14, 0.42, 0.235, '#6e4229', 0.01, 1);
    b.rbox(0.44, 0.12, 0.42, 0, 0.84, -0.02, '#6e4229', 0.015, 1);
    b.surface = Surf.None;
    // The horn: a long brass flower on a crooked arm.
    b.tube([[0.12, 0.9, -0.16], [0.14, 1.06, -0.22], [0.06, 1.18, -0.2], [0, 1.22, -0.12]], 0.022, '#c8963a', 0.12, 8);
    const horn = new THREE.LatheGeometry([[0.02, 0], [0.04, 0.12], [0.07, 0.24], [0.13, 0.36], [0.24, 0.46], [0.3, 0.49]].map(([r, y]) => new THREE.Vector2(r!, y!)), 22);
    const inner = horn.clone().scale(0.97, 1, 0.97);
    inner.index!.array.reverse();
    inner.computeVertexNormals();
    for (const [g, c] of [[horn, '#c8963a'], [inner, '#8a5f1e']] as const) b.add(g.rotateX(1.15), c, 0, 1.2, -0.12);
    b.surface = Surf.None;
    b.cylinder(0.17, 0.02, -0.02, 0.915, 0.0, '#15161a', 22);
    b.cylinder(0.055, 0.004, -0.02, 0.928, 0.0, '#a8281f', 14);
    b.tube([[0.16, 0.95, -0.12], [0.1, 0.96, 0.02], [0.05, 0.935, 0.06]], 0.01, '#c8ccd0', 0.05, 6);
    const m = new GeoBuilder();
    m.surface = Surf.None;
    m.add(new THREE.CylinderGeometry(0.011, 0.011, 0.14, 7).rotateZ(Math.PI / 2), STEEL, 0.07, 0, 0);
    m.box(0.018, 0.12, 0.018, 0.14, 0.05, 0, STEEL);
    m.add(new THREE.CylinderGeometry(0.018, 0.018, 0.07, 8).rotateZ(Math.PI / 2), '#3a2114', 0.18, 0.1, 0);
    return { still: b.build(), moving: { geo: m.build(), at: [0.22, 0.84, 0.05], axis: 'x' }, hands: 0.92 };
  },
  // The wrestling hall's gong, on its frame.
  gong: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Wood;
    for (const s of [-1, 1]) {
      b.rbox(0.1, 1.8, 0.1, s * 0.58, 0.9, 0, '#5e3a22', 0.02);
      b.rbox(0.12, 0.09, 0.6, s * 0.58, 0.045, 0, '#5e3a22', 0.02);
    }
    b.rbox(1.44, 0.12, 0.12, 0, 1.82, 0, '#5e3a22', 0.02);
    b.surface = Surf.Fabric;
    for (const s of [-1, 1]) b.cylinder(0.008, 0.2, s * 0.22, 1.67, 0, '#c9b07a', 5);
    const m = new GeoBuilder();
    m.surface = Surf.None;
    m.lathe([[0.0, 0.05], [0.1, 0.05], [0.13, 0.025], [0.36, 0.015], [0.42, -0.03], [0.41, -0.045], [0.34, -0.005], [0.0, 0.0]], 0, 0, 0, '#b0782a', 1, 28);
    const g = m.build().rotateX(Math.PI / 2).translate(0, -0.62, 0);
    return { still: b.build(), moving: { geo: g, at: [0, 1.72, 0], axis: 'x', swing: true }, hands: 1.15 };
  },
  // The wedding band's hand cart: an amplifier, a car battery and two loudhailers.
  speaker: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Wood;
    b.rbox(0.9, 0.06, 0.6, 0, 0.5, 0, '#8a2a4a', 0.01);
    for (const s of [-1, 1]) b.box(0.9, 0.14, 0.02, 0, 0.42, s * 0.3, '#d8a530');
    b.surface = Surf.None;
    for (const x of [-0.34, 0.34]) for (const s of [-1, 1]) b.add(new THREE.TorusGeometry(0.17, 0.025, 7, 18), '#2b3036', x, 0.19, s * 0.31);
    b.rbox(0.42, 0.24, 0.34, -0.16, 0.66, 0, '#3a3e44', 0.015);
    for (let i = 0; i < 4; i++) b.add(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 10).rotateX(Math.PI / 2), '#d8d4c8', -0.31 + i * 0.1, 0.63, 0.18);
    b.rbox(0.26, 0.18, 0.2, 0.26, 0.62, 0.02, '#1f5a8a', 0.015);
    b.cylinder(0.025, 0.9, 0, 0.98, -0.18, STEEL, 8);
    for (const s of [-1, 1]) {
      const g = new THREE.LatheGeometry([[0.05, 0], [0.07, 0.12], [0.14, 0.28], [0.25, 0.36], [0.24, 0.34], [0.1, 0.24], [0.0, 0.2]].map(([r, y]) => new THREE.Vector2(r!, y!)), 18).rotateX(1.45).rotateY(s * 0.55);
      b.add(g, '#c8ccd0', s * 0.1, 1.42, -0.12);
    }
    b.surface = Surf.Fabric;
    // Marigolds round the pole and along the edge.
    for (let i = 0; i < 12; i++) b.ellipsoid(0.03, 0.03, 0.03, -0.42 + i * 0.076, 0.34 + Math.abs(Math.sin(i * 0.9)) * 0.05, 0.325, i % 2 ? '#f0a020' : '#e8641a', 6);
    b.surface = Surf.Generic;
    return { still: b.build(), lamp: [-0.02, 0.72, 0.18], hands: 0.8 };
  },
  // Nails in a tin and a hammer, on the floor by the opening to be boarded.
  board: () => {
    const b = new GeoBuilder();
    b.surface = Surf.None;
    b.cylinder(0.07, 0.11, 0, 0.055, 0, '#b8bec4', 14, 0.075);
    for (let i = 0; i < 6; i++) b.box(0.006, 0.05, 0.006, Math.sin(i * 1.7) * 0.04, 0.12, Math.cos(i * 1.7) * 0.04, STEEL, i * 0.5, 0, 0.5);
    b.surface = Surf.Wood;
    b.add(new THREE.CylinderGeometry(0.016, 0.018, 0.32, 8).rotateZ(Math.PI / 2), '#8a6238', 0.24, 0.022, 0.05, 0, 0.4);
    b.surface = Surf.None;
    b.rbox(0.045, 0.04, 0.14, 0.385, 0.025, -0.01, DARK, 0.008, 1, 0, 0.4);
    return { still: b.build(), hands: 1.2 };
  },
  bed: () => {
    const b = new GeoBuilder();
    b.surface = Surf.None;
    for (const x of [-0.42, 0.42]) for (const z of [-0.32, 0.32]) b.cylinder(0.02, 0.6, x, 0.3, z, '#c8ccd0', 8);
    b.box(0.92, 0.05, 0.7, 0, 0.5, 0, '#c8ccd0');
    b.surface = Surf.Fabric;
    b.rbox(0.86, 0.12, 0.64, 0, 0.58, 0, '#cfe0e2', 0.04, 2);
    b.rbox(0.26, 0.09, 0.44, -0.28, 0.68, 0, '#eef2f0', 0.04, 2);
    b.rbox(0.42, 0.06, 0.66, 0.2, 0.66, 0, '#6f9aa8', 0.02, 1);
    return { still: b.build(), hands: 0.8 };
  },
  // A photograph in uniform on a low table, garlanded, with a brass oil lamp standing by it.
  lamp: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Wood;
    b.rbox(0.92, 0.05, 0.42, 0, 0.42, 0, '#5f3a24', 0.015, 1);
    for (const s of [-1, 1]) for (const z of [-0.15, 0.15]) b.lathe([[0.03, 0], [0.02, 0.05], [0.032, 0.2], [0.022, 0.4]], s * 0.4, 0, z, '#5f3a24', 1, 10);
    b.rbox(0.44, 0.56, 0.035, -0.12, 0.73, -0.1, '#3a2417', 0.01, 1, -0.16);
    b.surface = Surf.None;
    b.box(0.36, 0.48, 0.006, -0.12, 0.733, -0.079, '#b9ab8c', -0.16);
    // Him: shoulders in olive, a face, a peaked cap.
    b.ellipsoid(0.135, 0.1, 0.006, -0.12, 0.585, -0.052, '#59633f', 18);
    b.ellipsoid(0.056, 0.074, 0.006, -0.12, 0.735, -0.074, '#9a6a48', 16);
    b.ellipsoid(0.076, 0.036, 0.007, -0.12, 0.805, -0.085, '#3f4a30', 16);
    b.box(0.13, 0.012, 0.008, -0.12, 0.785, -0.078, '#1c1a16', -0.16);
    // The cap that was on the seat of the car, on the table in front of him.
    b.lathe([[0.1, 0], [0.105, 0.045], [0.135, 0.085], [0.12, 0.105], [0.001, 0.11]], -0.12, 0.445, 0.08, '#59633f', 1, 22);
    b.add(new THREE.CylinderGeometry(0.108, 0.108, 0.018, 22), '#7a2a24', -0.12, 0.468, 0.08);
    b.box(0.13, 0.008, 0.06, -0.12, 0.449, 0.2, '#161412', 0.2);
    // Marigolds over the frame.
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      b.blob(0.021, -0.33 + t * 0.42, 1.0 - Math.sin(t * Math.PI) * 0.17, -0.1 + Math.sin(t * Math.PI) * 0.035, i % 3 ? '#e08a1e' : '#e8b62a', 1);
    }
    // The lamp: base, stem, the bowl for the oil with its lips, the finial.
    b.surface = Surf.None;
    b.lathe([[0.11, 0], [0.105, 0.02], [0.05, 0.05], [0.022, 0.09], [0.03, 0.14], [0.018, 0.2], [0.026, 0.27], [0.03, 0.29], [0.085, 0.305], [0.095, 0.33], [0.08, 0.33], [0.02, 0.32], [0.016, 0.38], [0.026, 0.4], [0.001, 0.45]], 0.29, 0.445, 0, '#c79a3c', 1, 22);
    return { still: b.build(), flame: [0.29, 0.815, 0.082], hands: 0.82 };
  },
  stove: () => {
    const b = new GeoBuilder();
    b.surface = Surf.Brick;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      if (i === 0) continue;
      b.box(0.24, 0.26, 0.14, Math.sin(a) * 0.32, 0.13, Math.cos(a) * 0.32, i % 2 ? '#96563c' : '#83482f', 0, a);
    }
    b.surface = Surf.None;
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
    b.surface = Surf.None;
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
    b.surface = Surf.None;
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
  // A steel box of rounds, olive, its clasp and its stencil.
  ammo: () => {
    const b = new GeoBuilder();
    b.surface = Surf.None;
    b.rbox(0.44, 0.24, 0.22, 0, 0.13, 0, '#4c5638', 0.012, 1);
    b.rbox(0.46, 0.05, 0.24, 0, 0.265, 0, '#424c31', 0.012, 1);
    for (const y of [0.07, 0.19]) b.box(0.45, 0.012, 0.226, 0, y, 0, '#424c31');
    for (const s of [-1, 1]) b.box(0.03, 0.12, 0.012, s * 0.14, 0.22, 0.118, '#8a8f86');
    b.tube([[-0.12, 0.29, 0], [-0.1, 0.335, 0], [0.1, 0.335, 0], [0.12, 0.29, 0]], 0.011, '#30382a', 0.3, 7);
    b.surface = Surf.None;
    for (const [x, w] of [[-0.05, 0.12], [0.08, 0.07]] as const) b.box(w, 0.026, 0.004, x, 0.145, 0.112, '#d8c04a');
    b.box(0.09, 0.02, 0.004, -0.065, 0.105, 0.112, '#d8c04a');
    return { still: b.build(), hands: 0.27 };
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

