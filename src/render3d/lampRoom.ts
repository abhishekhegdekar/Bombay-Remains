import * as THREE from 'three';
import type { GeoBuilder } from './geo';
import { HEAD } from './lampSea';
import { Surf } from './surfaces';

/**
 * The lighthouse at Jaitapur at its full size (footProps.ts has the small one that stands by the
 * paths): the white tower with its red bands, and the lamp room at the top of it, where the big lens
 * floats on its bath of mercury and is turned by hand.
 */

/** The floor of the lamp room, and the middle of the lens. */
export const FLOOR = 39.2;
export const LENS_Y = FLOOR + 1.8;
/** How far out the gallery round the lamp room goes, and where its glass stands. */
export const GALLERY = 3.5;
const GLASS = 2.45;
/** The rail round the foot of the lens that he pushes it by. */
export const PUSH = { r: 1.16, y: 1.02 } as const;
/** The pump, hung from the carriage so that it is always at his right hand: across, and towards the land, while the light is straight out to sea. */
export const PUMP = { x: 0.52, z: 1.46, top: 0.7 } as const;

/** The tower from the grass to the gallery. */
export function tower(b: GeoBuilder): void {
  const H = FLOOR - HEAD;
  const rAt = (y: number): number => 3.7 - 1.35 * Math.pow(y / H, 0.8);
  b.surface = Surf.Rock;
  b.cylinder(4.1, 0.9, 0, HEAD + 0.2, 0, '#5f5a52', 28);
  b.surface = Surf.Generic;
  const wash = ['#bdb5a1', '#cfc8b7', '#dfd9ca', '#e8e3d6', '#ece7dc'];
  const N = 14;
  for (let i = 0; i < N; i++) {
    const [y0, y1] = [(i * H) / N, ((i + 1) * H) / N];
    b.lathe([[rAt(y1), y1], [rAt(y0), y0]], 0, HEAD, 0, wash[Math.min(4, i)]!, 1, 40);
    b.lathe([[rAt(y0) + 0.014, 0.016], [rAt(y0) + 0.014, -0.016]], 0, HEAD + y0, 0, '#c4bdab', 1, 40);
  }
  for (const y of [3.4, 8.2, 12.6]) b.lathe([[rAt(y + 0.9) + 0.03, 0.9], [rAt(y - 0.9) + 0.03, -0.9]], 0, HEAD + y, 0, '#b8322a', 1, 40);
  // The gallery on its corbels, and its rail.
  b.lathe([[GALLERY, 0], [GALLERY, -0.2], [2.7, -0.75], [2.3, -1]], 0, FLOOR, 0, '#d9d4c6', 1, 40);
  b.add(new THREE.CircleGeometry(GALLERY, 40).rotateX(-Math.PI / 2), '#8f8a7d', 0, FLOOR, 0);
  b.surface = Surf.None;
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    b.cylinder(0.022, 0.98, Math.cos(a) * (GALLERY - 0.12), FLOOR + 0.49, Math.sin(a) * (GALLERY - 0.12), '#23262a', 6);
  }
  for (const y of [0.5, 0.98]) b.add(new THREE.TorusGeometry(GALLERY - 0.12, 0.022, 6, 48).rotateX(Math.PI / 2), '#23262a', 0, FLOOR + y, 0);
  // Its door and the windows up the stair, towards the land.
  b.surface = Surf.Wood;
  b.box(1.1, 2.2, 0.3, 0, HEAD + 1.3, rAt(1.2) - 0.02, '#2f5a6e');
  b.surface = Surf.Generic;
  for (const y of [5.6, 10.4]) b.box(0.5, 0.9, 0.2, 0, HEAD + y, rAt(y) - 0.02, '#22303a');
}

/** What closes the lamp room in: the glass and its bars, and the red dome. (Left off while he works: the storm panes are down.) */
export function lantern(b: GeoBuilder): void {
  b.surface = Surf.None;
  b.lathe([[GLASS + 0.05, 0.34], [GLASS + 0.05, 0]], 0, FLOOR, 0, '#b8322a', 1, 32);
  b.lathe([[GLASS - 0.03, 0], [GLASS - 0.03, 0.34]], 0, FLOOR, 0, '#7a231d', 1, 32);
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Math.PI * 2;
    b.box(0.06, 3, 0.06, Math.cos(a) * GLASS, FLOOR + 1.84, Math.sin(a) * GLASS, '#23262a', 0, -a, 0);
  }
  for (const y of [1.34, 2.34]) b.add(new THREE.TorusGeometry(GLASS, 0.024, 6, 40).rotateX(Math.PI / 2), '#23262a', 0, FLOOR + y, 0);
  const dome: Array<[number, number]> = [[0.02, 1.5], [0.8, 1.32], [1.6, 0.82], [GLASS + 0.12, 0.12], [GLASS + 0.34, 0], [GLASS + 0.3, -0.08]];
  b.lathe(dome, 0, FLOOR + 3.34, 0, '#9c2a22', 1, 32);
  // (Its inside, whitened, throws the light back down.)
  b.lathe([[GLASS + 0.1, 0], [1.55, 0.74], [0.78, 1.24], [0.02, 1.42]], 0, FLOOR + 3.32, 0, '#d8cdb4', 1, 28);
  b.ellipsoid(0.24, 0.24, 0.24, 0, FLOOR + 5.05, 0, '#c9a23a', 12);
  b.cylinder(0.03, 1.3, 0, FLOOR + 5.8, 0, '#23262a', 6);
}

/** What the lens stands in, and does not turn: the iron bath, and the oil tank with its pump. */
export function bath(b: GeoBuilder): void {
  b.surface = Surf.None;
  b.lathe([[0.72, 0.62], [0.94, 0.6], [0.94, 0.42], [0.56, 0.3], [0.5, 0.1], [0.8, 0]], 0, FLOOR, 0, '#3f5a4c', 1, 28);
  b.add(new THREE.TorusGeometry(0.94, 0.03, 8, 40).rotateX(Math.PI / 2), '#b08a3a', 0, FLOOR + 0.6, 0);
}

/** Everything that turns with the light, round its own middle and with its front to -z. `glass` is lit from inside. */
export function lens(b: GeoBuilder, glass: GeoBuilder): void {
  b.surface = Surf.None;
  b.lathe([[0.02, 0.2], [0.86, 0.2], [0.88, 0.1], [0.6, 0]], 0, 0.62, 0, '#b08a3a', 1, 32);
  // The ring he pushes it round by, on eight arms.
  b.add(new THREE.TorusGeometry(PUSH.r, 0.024, 8, 48).rotateX(Math.PI / 2), '#c9a23a', 0, PUSH.y, 0);
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    b.box(0.5, 0.03, 0.03, Math.cos(a) * 0.94, PUSH.y - 0.1, Math.sin(a) * 0.94, '#8a6a2c', 0, -a, 0.34);
  }
  // Upright brass between the panels, and the crown over them.
  const [lo, hi] = [0.84, 3.0];
  const rAt = (y: number): number => 0.5 + 0.3 * Math.sin(Math.PI * THREE.MathUtils.clamp((y - lo) / (hi - lo), 0.02, 0.98)) ** 0.7;
  const N = 8;
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * Math.PI * 2;
    const line: Array<[number, number, number]> = [];
    for (let k = 0; k <= 8; k++) {
      const y = lo + ((hi - lo) * k) / 8;
      line.push([Math.cos(a) * (rAt(y) + 0.02), y, Math.sin(a) * (rAt(y) + 0.02)]);
    }
    b.tube(line, 0.026, '#b08a3a', 0.1, 6);
  }
  b.lathe([[0.04, 0.34], [0.12, 0.3], [0.2, 0.14], [0.52, 0.06], [0.54, 0]], 0, hi - 0.03, 0, '#b08a3a', 1, 24);
  // Rings of glass, one over the other, each thrown a little out from the last.
  const rings = 15;
  for (let i = 0; i < rings; i++) {
    const y = lo + ((i + 0.5) / rings) * (hi - lo);
    const r = rAt(y);
    const h = ((hi - lo) / rings) * 0.5;
    const mid = 1 - Math.abs(i - (rings - 1) / 2) / rings;
    glass.lathe([[r - 0.05, h], [r + 0.02, h * 0.1], [r - 0.045, -h]], 0, y, 0, mid > 0.86 ? '#fff6da' : i % 2 ? '#b9c49a' : '#7fa394', 1, 32);
  }
  // The bull's-eye in the front of it, that the light goes out by; a smaller one behind.
  const front = (s: number, k: number): void => {
    const z = -s * (rAt(1.9) + 0.05);
    for (let i = 0; i < 6; i++) {
      const r = (0.5 - i * 0.08) * k;
      glass.add(new THREE.TorusGeometry(r, 0.03, 6, 32), i % 2 ? '#dfe6c4' : '#fff3cf', 0, LENS_Y - FLOOR + 0.02, z - s * 0.012 * i);
    }
    glass.ellipsoid(0.14 * k, 0.14 * k, 0.07, 0, LENS_Y - FLOOR + 0.02, z - s * 0.08, '#ffffff', 14);
    b.add(new THREE.TorusGeometry(0.56 * k, 0.03, 8, 36), '#c9a23a', 0, LENS_Y - FLOOR + 0.02, z + s * 0.02);
  };
  front(1, 1);
  front(-1, 0.62);
}

/** The oil tank and the pump that keeps it pressed; the handle is drawn on its own. */
export function pumpTank(b: GeoBuilder): void {
  b.surface = Surf.None;
  const { x, z } = PUMP;
  b.lathe([[0.02, 0.74], [0.14, 0.7], [0.2, 0.6], [0.2, 0.08], [0.16, 0]], x + 0.34, 0.08, z, '#a8322a', 1, 20);
  b.ellipsoid(0.055, 0.055, 0.02, x + 0.34, 0.58, z + 0.205, '#e8e2d2', 12);
  b.cylinder(0.05, 0.6, x, 0.36, z, '#b08a3a', 12);
  b.tube([[x, 0.2, z], [x + 0.1, 0.15, z], [x + 0.18, 0.2, z]], 0.018, '#8a6a2c', 0.4, 6);
  b.tube([[x + 0.34, 0.8, z], [x + 0.3, 1.0, z - 0.4], [0.5, 0.8, 0.66]], 0.016, '#8a6a2c', 0.4, 6);
  for (const dx of [0, 0.34]) b.box(0.05, 0.03, 0.72, x + dx, 0.13, z - 0.34, '#3f5a4c');
}

/** The handle of the pump: down at its own origin, drawn up by as much as it is lifted. */
export function pumpHandle(b: GeoBuilder): void {
  b.surface = Surf.None;
  b.cylinder(0.014, 0.46, 0, -0.2, 0, '#c8ccd0', 8);
  b.add(new THREE.CapsuleGeometry(0.02, 0.2, 4, 10).rotateZ(Math.PI / 2), '#4a3020', 0, 0.03, 0);
}
