import * as THREE from 'three';
import type { Rng } from '../core/rng';
import { stillBody } from './crowdBody';
import type { GeoBuilder } from './geo';
import { passerbyLook } from './props';
import { Surf } from './surfaces';

/** One coach, metres: how long it is, how wide, and where its doorways are from its middle. */
export const COACH = { len: 20.4, wide: 3.6, pitch: 21 } as const;
const DOORS = [-6, 6] as const;
const DOOR = 1.4;
const RED = '#8a2f3a';
const DARK = '#5c1f28';
const [FLOOR, SILL, HEAD, EAVES] = [1.06, 2.1, 3.1, 4.1];

/** The people of a Mumbai local, each of them built once and stood in many places. */
export function passengers(rng: Rng, n = 7): THREE.BufferGeometry[] {
  return Array.from({ length: n }, (_, i) => stillBody(passerbyLook(rng, true), (f) => {
    // Holding on overhead, holding a bag to the chest, or just standing close.
    if (i % 3 !== 2) {
      const [arm, fore] = i % 2 ? [f.armR, f.foreR] : [f.armL, f.foreL];
      arm.rotation.x = -2.75;
      fore.rotation.x = -0.35;
    } else {
      f.armL.rotation.x = f.armR.rotation.x = -0.5;
      f.foreL.rotation.x = f.foreR.rotation.x = -1.5;
    }
    f.head.rotation.y = (i % 3) * 0.4 - 0.4;
    f.head.rotation.x = 0.12;
  }, 'few', 0.75));
}

/**
 * A coach of a local train standing along z, its near side at `x`: open doorways and a band of barred
 * windows, with the inside of it to be seen through them, and people in there on their way to work.
 */
export function coach(b: GeoBuilder, glow: GeoBuilder, x: number, z: number, people: readonly THREE.BufferGeometry[], rng: Rng, many: number): void {
  const L = COACH.len;
  const W = COACH.wide;
  const cx = x + W / 2;
  const was = b.surface;
  b.surface = Surf.Generic;
  // The body between the doorways: a wall under the windows, a wall over them.
  const ends = [-L / 2, DOORS[0] - DOOR / 2, DOORS[0] + DOOR / 2, DOORS[1] - DOOR / 2, DOORS[1] + DOOR / 2, L / 2];
  for (const side of [x + 0.04, x + W - 0.04]) {
    for (let i = 0; i < 6; i += 2) {
      const [a, c] = [ends[i]!, ends[i + 1]!];
      b.box(0.08, SILL - 0.5, c - a, side, (SILL + 0.5) / 2, z + (a + c) / 2, RED);
      if (side > cx) continue;
      const bays = Math.max(1, Math.round((c - a) / 1.5));
      for (let k = 0; k <= bays; k++) b.box(0.09, HEAD - SILL, k % bays ? 0.12 : 0.3, side, (SILL + HEAD) / 2, z + a + ((c - a) * k) / bays + (k === 0 ? 0.15 : k === bays ? -0.15 : 0), '#7a2a34');
      for (const y of [2.3, 2.46, 2.62]) b.box(0.025, 0.022, c - a, side, y, z + (a + c) / 2, '#4a4a4e');
      for (const y of [SILL, HEAD]) b.box(0.11, 0.07, c - a, side - 0.01, y, z + (a + c) / 2, DARK);
    }
    b.box(0.08, EAVES - HEAD, L, side, (EAVES + HEAD) / 2, z, RED);
    b.box(0.1, 0.42, L, side, 3.42, z, '#f2c230');
    // Under the floor.
    b.box(0.1, 0.45, L, side, 0.82, z, DARK);
  }
  for (const s of [-1, 1]) b.box(W, EAVES - 0.5, 0.08, cx, (EAVES + 0.5) / 2, z + s * (L / 2 - 0.04), RED);
  b.box(W, 0.1, L, cx, FLOOR - 0.05, z, '#4c4a46');
  b.box(W, 0.12, L, cx, EAVES + 0.04, z, '#d8d2c0');
  b.rbox(W - 0.2, 0.3, L - 0.2, cx, EAVES + 0.2, z, '#6a6a70', 0.1, 1);
  // Inside: cream walls, the windows across the aisle, tubes along the ceiling, rails with straps, and benches.
  b.surface = Surf.None;
  b.box(0.04, SILL - FLOOR, L - 0.2, x + W - 0.11, (SILL + FLOOR) / 2, z, '#c9bfa2');
  b.box(0.04, EAVES - HEAD, L - 0.2, x + W - 0.11, (EAVES + HEAD) / 2, z, '#d8cfb4');
  glow.box(0.02, HEAD - SILL, L - 0.2, x + W - 0.05, (SILL + HEAD) / 2, z, '#a89a80');
  for (let k = -9; k <= 9; k += 1.5) b.box(0.06, HEAD - SILL, 0.16, x + W - 0.1, (SILL + HEAD) / 2, z + k, '#b5aa8c');
  for (const dx of [1.0, 2.6]) {
    glow.box(0.09, 0.05, L - 1.4, x + dx, EAVES - 0.06, z, '#fff2d2');
    b.box(0.035, 0.035, L - 0.6, x + dx, 3.02, z, '#b8bcc0');
    for (let k = -9.4; k < 9.6; k += 0.62) {
      b.box(0.02, 0.16, 0.012, x + dx, 2.93, z + k, '#3a3c40');
      b.box(0.02, 0.02, 0.1, x + dx, 2.84, z + k, '#d8d4c8');
    }
  }
  for (const dz of DOORS) b.cylinder(0.025, EAVES - FLOOR, cx, (EAVES + FLOOR) / 2, z + dz, '#b8bcc0', 8);
  for (let k = -8.6; k < 9; k += 1.72) if (DOORS.every((d) => Math.abs(k - d) > 1.1)) b.rbox(1.3, 0.5, 0.42, x + 2.8, FLOOR + 0.3, z + k, '#3f6a8a', 0.05, 1);
  b.surface = was;
  // A crowd: close together, most of them turned to the platform to see what it is.
  const m = new THREE.Matrix4();
  for (let i = 0; i < many; i++) {
    const pz = -9.3 + ((i + rng.range(0.25, 0.75)) * 18.6) / many;
    const at = DOORS.find((d) => Math.abs(pz - d) < 0.6);
    const px = at !== undefined ? rng.range(0.45, 0.6) : i % 2 ? rng.range(0.5, 0.75) : rng.range(1.2, 1.8);
    m.makeRotationY(-Math.PI / 2 + rng.range(-0.9, 0.9)).setPosition(x + px, FLOOR, z + pz);
    b.addBuilt(people[(i * 3 + rng.int(0, 1)) % people.length]!, m);
  }
}
