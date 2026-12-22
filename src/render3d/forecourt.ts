import * as THREE from 'three';
import { GeoBuilder } from './geo';
import { Surf } from './surfaces';

/**
 * The highway petrol pump: dispenser islands with proper pumps, and the forecourt's paint, stains
 * and drains. The pumps have no power in the story, so their displays are dark glass.
 */

/** A dispenser island centred at (cx, cz), `hl` half its length along z. */
export function dispenserIsland(b: GeoBuilder, cx: number, cz: number, hw: number, hl: number): void {
  const was = b.surface;
  // Raised island with a rounded kerb, striped ends.
  b.surface = Surf.Concrete;
  b.rbox(hw * 2 + 0.3, 0.2, hl * 2 + 0.3, cx, 0.1, cz, '#d9d4cc', 0.06, 1);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      b.box(hw * 2 + 0.34, 0.12, 0.12, cx, 0.12, cz + s * (hl + 0.1 - k * 0.24), k % 2 ? '#1c1c1f' : '#f2c230');
    }
    // A bollard at each end, yellow with black bands (plain paint: the metal layer's rust would brown it).
    b.surface = Surf.Generic;
    b.cylinder(0.09, 0.9, cx, 0.65, cz + s * (hl + 0.5), '#f2c230', 10);
    for (const y of [0.45, 0.85]) b.cylinder(0.095, 0.1, cx, y, cz + s * (hl + 0.5), '#1c1c1f', 10);
    b.surface = Surf.Concrete;
  }
  // Painted sheet metal: smooth.
  b.surface = Surf.None;
  for (const dz of [-0.8, 0.8]) {
    const z = cz + dz;
    // Plinth, body, and the brand band on top.
    b.box(0.76, 0.12, 0.56, cx, 0.26, z, '#9aa0a6');
    b.rbox(0.7, 1.5, 0.5, cx, 1.06, z, '#eeebe4', 0.06, 1);
    b.rbox(0.74, 0.34, 0.54, cx, 1.95, z, '#2f7a4a', 0.04, 1);
    b.box(0.76, 0.06, 0.56, cx, 1.76, z, '#f2c230');
    // Display panels both sides: dark glass in a grey bezel, a keypad below.
    for (const s of [-1, 1]) {
      b.box(0.02, 0.42, 0.4, cx + s * 0.36, 1.42, z, '#5a5e64');
      b.box(0.02, 0.32, 0.32, cx + s * 0.375, 1.44, z, '#141c24');
      b.box(0.02, 0.16, 0.18, cx + s * 0.365, 1.08, z, '#3a3e44');
      // Nozzle in its holster and the hose looping down to the island.
      b.box(0.08, 0.2, 0.1, cx + s * 0.4, 0.86, z + 0.16, '#1c1c1f');
      b.box(0.05, 0.05, 0.16, cx + s * 0.44, 0.98, z + 0.16, '#2a2a2e');
      const hose = new THREE.TorusGeometry(0.24, 0.022, 5, 10, Math.PI).rotateZ(Math.PI).rotateY(Math.PI / 2);
      b.add(hose, '#1c1c1f', cx + s * 0.4, 0.72, z - 0.06);
    }
  }
  // A fire extinguisher and a red sand bucket at one end.
  b.cylinder(0.08, 0.5, cx + 0.25, 0.45, cz + hl + 0.05, '#c0392b', 10);
  b.cylinder(0.12, 0.25, cx - 0.25, 0.32, cz + hl + 0.05, '#c0392b', 10, 0.14);
  b.cylinder(0.11, 0.02, cx - 0.25, 0.44, cz + hl + 0.05, '#d8c49a', 10);
  b.surface = was;
}

/**
 * Forecourt paint and wear: stop lines and arrows, oil stains under where cars stand, the
 * underground tank covers and a drain channel. Everything is a few millimetres up and kept apart
 * so nothing shares a plane with the ground or with each other.
 */
export function forecourtDetail(b: GeoBuilder, W: number): void {
  const was = b.surface;
  b.surface = Surf.Generic;
  // Oil stains: dark soft ellipses beside each island.
  for (const x of [-6, 0, 6]) {
    for (const s of [-1, 1]) {
      const g = new THREE.CircleGeometry(0.5, 14).rotateX(-Math.PI / 2).scale(1, 1, 1.5);
      b.add(g, '#303238', x + s * 1.9, 0.004 + (s > 0 ? 0.001 : 0), -11 + s * 0.6);
    }
  }
  // Direction arrows in the lanes between islands.
  for (const x of [-3, 3]) {
    for (const z of [-6.5, -15.5]) {
      b.box(0.18, 0.008, 1.4, x, 0.009, z, '#d8d4c8');
      const head = new THREE.BufferGeometry();
      head.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.42, 0, 0, 0.42, 0, 0, 0, 0, -0.7]), 3));
      head.setIndex([0, 1, 2]);
      head.computeVertexNormals();
      if (head.getAttribute('normal').getY(0) < 0) head.setIndex([0, 2, 1]);
      head.computeVertexNormals();
      b.add(head, '#d8d4c8', x, 0.013, z - 0.7);
    }
  }
  // Underground tank covers: round steel lids in a painted square, off to one side.
  b.surface = Surf.Generic;
  for (let i = 0; i < 3; i++) {
    const x = W / 2 - 4.5 + i * 1.3;
    b.box(1.0, 0.01, 1.0, x, 0.006, -19, '#c9a12a');
    b.cylinder(0.36, 0.02, x, 0.016, -19, '#5a5d62', 16);
  }
  // A drain channel along the front edge, by the highway, a steel grate on it.
  b.box(W - 2, 0.01, 0.3, 0, 0.006, -0.7, '#1c1d20');
  for (let x = -W / 2 + 1.2; x < W / 2 - 1; x += 0.3) b.box(0.04, 0.012, 0.28, x, 0.014, -0.7, '#45484d');
  b.surface = was;
}
