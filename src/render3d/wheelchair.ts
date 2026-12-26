import * as THREE from 'three';
import { GeoBuilder } from './geo';
import { Surf } from './surfaces';

const STEEL = '#aeb6bb';
const TYRE = '#26292c';
const PAD = '#22252a';

export interface WheelchairOptions {
  /** Seat and back. */
  cloth?: string;
  /** How far the small front wheels are turned, as they are left when somebody lets go of it. */
  casters?: number;
}

/**
 * A folding hospital wheelchair, standing on the floor at `x`, `z` and facing +z turned by `ry`:
 * two tall spoked wheels with push rims, small ones in forks in front, a crossed frame under a slung
 * seat, arm pads over side panels, handles at the back and a pair of footplates.
 */
export function wheelchair(b: GeoBuilder, x: number, z: number, ry: number, o: WheelchairOptions = {}): void {
  const cloth = o.cloth ?? '#2f4a6a';
  const c = new GeoBuilder();
  c.surface = Surf.None;
  const R = 0.3;
  const axle = -0.1;
  for (const s of [-1, 1]) {
    const w = s * 0.295;
    // The tall wheel: tyre, rim, hub and spokes that reach the rim, and the push rim standing off it.
    c.add(new THREE.TorusGeometry(R - 0.016, 0.016, 8, 32), TYRE, w, R, axle, 0, Math.PI / 2, 0);
    c.add(new THREE.TorusGeometry(R - 0.036, 0.009, 6, 32), STEEL, w, R, axle, 0, Math.PI / 2, 0);
    c.add(new THREE.TorusGeometry(R - 0.055, 0.008, 6, 32), '#d5dadd', w + s * 0.045, R, axle, 0, Math.PI / 2, 0);
    c.add(new THREE.CylinderGeometry(0.026, 0.026, 0.07, 12), '#8b9398', w, R, axle, 0, 0, Math.PI / 2);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = (R - 0.036) / 2;
      c.add(new THREE.CylinderGeometry(0.0028, 0.0028, R - 0.036, 4), STEEL, w, R + Math.cos(a) * r, axle + Math.sin(a) * r, a, 0, 0);
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      c.tube([[w, R + Math.cos(a) * (R - 0.036), axle + Math.sin(a) * (R - 0.036)], [w + s * 0.045, R + Math.cos(a) * (R - 0.055), axle + Math.sin(a) * (R - 0.055)]], 0.004, STEEL, 0, 4);
    }
    const e = s * 0.235;
    // Side frame: the back post with its handle, the seat rail, the arm rail and the front post down to the footrest.
    c.tube([[e, 0.14, -0.24], [e, 0.5, -0.24], [e, 0.9, -0.3], [e, 0.93, -0.34], [e, 0.93, -0.42]], 0.0125, STEEL, 0.06, 8);
    c.add(new THREE.CapsuleGeometry(0.018, 0.09, 4, 10), PAD, e, 0.93, -0.42, Math.PI / 2, 0, 0);
    c.tube([[e, 0.47, -0.24], [e, 0.47, 0.24], [e, 0.44, 0.3], [e, 0.16, 0.4], [e * 0.98, 0.13, 0.44]], 0.0125, STEEL, 0.05, 8);
    c.tube([[e, 0.14, -0.24], [e, 0.14, 0.2], [e, 0.47, 0.2]], 0.011, STEEL, 0.05, 8);
    c.tube([[e, 0.67, -0.25], [e, 0.68, 0.1], [e, 0.65, 0.16], [e, 0.47, 0.18]], 0.011, STEEL, 0.05, 8);
    c.rbox(0.052, 0.032, 0.3, e, 0.695, -0.06, PAD, 0.014, 2);
    c.rbox(0.008, 0.17, 0.34, s * 0.247, 0.575, -0.05, cloth, 0.003, 1);
    // A small wheel in its fork under the front post.
    const k = new GeoBuilder();
    k.surface = Surf.None;
    k.add(new THREE.TorusGeometry(0.058, 0.017, 8, 18), TYRE, 0, 0.075, -0.035, 0, Math.PI / 2, 0);
    k.add(new THREE.CylinderGeometry(0.05, 0.05, 0.014, 16), '#9aa2a7', 0, 0.075, -0.035, 0, 0, Math.PI / 2);
    for (const f of [-1, 1]) k.tube([[f * 0.024, 0.075, -0.035], [f * 0.024, 0.15, 0], [0, 0.165, 0], [0, 0.2, 0]], 0.006, STEEL, 0.02, 6);
    const fork = k.build();
    c.addBuilt(fork, new THREE.Matrix4().makeRotationY((o.casters ?? 0) * (s > 0 ? 1 : 0.6)).setPosition(e, 0, 0.2));
    fork.dispose();
    // The footplate, on the end of the front post and tipped up a little.
    c.rbox(0.17, 0.014, 0.15, s * 0.125, 0.125, 0.47, '#3a3f44', 0.006, 1, -0.12);
    c.box(0.15, 0.03, 0.012, s * 0.125, 0.15, 0.405, PAD);
  }
  // The cross under the seat that folds, the slung seat, sagging in the middle, and the back.
  for (const s of [-1, 1]) c.tube([[s * 0.235, 0.15, s * 0.012], [-s * 0.225, 0.46, s * 0.012]], 0.011, STEEL, 0, 8);
  for (const i of [-2, -1, 0, 1, 2]) {
    const sag = (4 - i * i) * 0.005;
    c.rbox(0.1, 0.022, 0.42, i * 0.092, 0.482 - sag, 0, cloth, 0.008, 1, 0, 0, Math.sign(i) * (Math.abs(i) * 0.05));
    c.rbox(0.1, 0.38, 0.02, i * 0.092, 0.7, -0.268 - sag, cloth, 0.008, 1, -0.148, -Math.sign(i) * (Math.abs(i) * 0.05), 0);
  }
  const g = c.build();
  b.addBuilt(g, new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z));
  g.dispose();
}
