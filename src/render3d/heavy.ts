import * as THREE from 'three';
import { plate } from './cars';
import { GeoBuilder } from './geo';
import { boxSurface, exponentFor, grid } from './loft';
import { BodySkin, disc, LAMP_COLOUR, panel, type Lamp } from './panels';
import { richWheel } from './wheels';

/**
 * Buses and trucks, nose to -z: one smooth rounded shell each, with windows, doors, lamps, bumpers
 * and wheel arches laid into its skin (panels.ts) like the cars'.
 */
const GLASS = '#22303c';
const FRAME = '#17191c';
const TRIM = '#2a2b2f';
const TURN = Math.PI / 2;

const shadeK = (hex: string, k: number): string => `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;

interface Shell {
  skin: BodySkin;
  /** Adds a part made on the skin. */
  add: (geo: THREE.BufferGeometry, colour: string) => void;
}

/** A rounded shell `len` by `w`, from `y0` to `y1`, its middle at `z`; `r` is the radius of its corners. */
function shell(b: GeoBuilder, len: number, w: number, y0: number, y1: number, z: number, r: number, colour: string): Shell {
  const [hl, hw, hh, y] = [len / 2, w / 2, (y1 - y0) / 2, (y0 + y1) / 2];
  const n = exponentFor(r, hw);
  const m = exponentFor(r, hh);
  b.add(grid(boxSurface(hl, hw, hh, n, m), -Math.PI, Math.PI, 0, 1, 28, 10, { wrap: true }), colour, 0, y, z, 0, TURN);
  return { skin: BodySkin.box(hl, hw, hh, y, n, m), add: (geo, c) => b.add(geo, c, 0, 0, z, 0, TURN) };
}

/** A lamp in a dark socket. */
function lamp(s: Shell, face: 'front' | 'rear', x: number, y: number, r: number, k: Lamp): void {
  s.add(disc(s.skin[face], x, y, r * 1.3, { lift: 0.008, seg: 10 }), FRAME);
  s.add(disc(s.skin[face], x, y, r, { lift: 0.016, dome: 0.02, seg: 10 }), LAMP_COLOUR[k]);
}

/** Wheels with dark arches over them. */
function axles(b: GeoBuilder, s: Shell | null, halfW: number, z: number, at: readonly number[], r: number, w: number): void {
  for (const side of [-1, 1]) {
    for (const wz of at) {
      if (s) s.add(disc(s.skin.side(side), z - wz, r, r * 1.22, { lift: 0.006, seg: 10, from: -0.1, arc: Math.PI + 0.2 }), '#0e0e10');
      richWheel(b, side * (halfW - w * 0.42), r, wz, r, w, { side: side < 0 ? -1 : 1, style: 'steel', rim: '#c9ccd0' });
    }
  }
}

/** A mirror on a bent arm at a front corner. */
function mirrors(b: GeoBuilder, halfW: number, y: number, z: number): void {
  for (const s of [-1, 1]) {
    b.tube([[s * (halfW - 0.1), y + 0.3, z], [s * (halfW + 0.24), y + 0.34, z - 0.12], [s * (halfW + 0.3), y + 0.18, z - 0.12]], 0.016, FRAME, 0.08, 5);
    b.rbox(0.1, 0.36, 0.2, s * (halfW + 0.3), y, z - 0.12, FRAME, 0.04, 1);
  }
}

/** A city bus: `decks` 1 or 2. */
export function cityBus(b: GeoBuilder, colour: string, decks: 1 | 2, len = 8.9): void {
  const W = 2.46;
  const top = decks === 2 ? 4.5 : 3.0;
  const s = shell(b, len, W, 0.36, top, 0, 0.26, colour);
  const { front, rear } = s.skin;
  const half = len / 2;
  const cream = '#f2efe6';
  for (const side of [-1, 1]) {
    const face = s.skin.side(side);
    // Skirt, waist stripe, and a row of windows with rounded corners, one frame for the run.
    s.add(panel(face, 0, 0.52, len - 1.0, 0.2, { lift: 0.01, round: 0.1, nu: 10 }), TRIM);
    s.add(panel(face, 0, 1.55, len - 0.8, 0.13, { lift: 0.008, round: 0.3, nu: 12 }), cream);
    const rows = decks === 2 ? [2.12, 3.6] : [2.2];
    for (const y of rows) {
      const span = len - 1.0;
      s.add(panel(face, 0, y, span, 0.92, { lift: 0.008, round: 0.08, nu: 14 }), FRAME);
      const n = 6;
      for (let i = 0; i < n; i++) {
        const w = span / n;
        s.add(panel(face, -span / 2 + (i + 0.5) * w, y, w - 0.09, 0.8, { lift: 0.018, round: 0.16, nu: 2 }), GLASS);
        // The sliding half of each window.
        s.add(panel(face, -span / 2 + (i + 0.5) * w, y + 0.12, w - 0.11, 0.025, { lift: 0.022, flat: true, round: 0, nu: 2 }), '#8d949b');
      }
    }
    if (decks === 2) s.add(panel(face, 0, 2.86, len - 0.8, 0.1, { lift: 0.008, round: 0.3, nu: 12 }), cream);
    if (side < 0) {
      // Folding doors on the kerb side.
      for (const p of [half - 1.05, -0.9]) {
        s.add(panel(face, p, 1.42, 1.0, 1.9, { lift: 0.012, round: 0.08, nu: 2 }), FRAME);
        for (const q of [-1, 1]) s.add(panel(face, p + q * 0.24, 1.46, 0.42, 1.66, { lift: 0.022, round: 0.14, nu: 1 }), '#33424f');
        s.add(panel(face, p, 0.44, 0.94, 0.06, { lift: 0.03, round: 0.1, nu: 1 }), '#5d6266');
      }
    }
  }
  // Windscreen, wipers, the route board, a grille and a bumper across the nose.
  s.add(panel(front, 0, 2.0, 2.1, 1.12, { lift: 0.006, round: 0.18, nu: 6 }), FRAME);
  for (const q of [-1, 1]) s.add(panel(front, q * 0.51, 2.0, 0.98, 1.0, { lift: 0.014, round: 0.16, nu: 3 }), GLASS);
  for (const q of [-0.5, 0.45]) s.add(panel(front, q, 1.62, 0.6, 0.02, { lift: 0.028, flat: true, round: 0, skew: 0.35, nu: 2 }), '#0d0d0f');
  if (decks === 2) {
    s.add(panel(front, 0, 3.6, 2.1, 0.92, { lift: 0.006, round: 0.18, nu: 6 }), FRAME);
    s.add(panel(front, 0, 3.6, 1.98, 0.8, { lift: 0.014, round: 0.18, nu: 6 }), GLASS);
    s.add(panel(rear, 0, 3.6, 1.8, 0.7, { lift: 0.01, round: 0.2, nu: 4 }), GLASS);
  }
  const boardY = decks === 2 ? 2.86 : 2.74;
  s.add(panel(front, 0, boardY, 1.7, 0.3, { lift: 0.012, round: 0.2, nu: 4 }), '#121315');
  s.add(panel(front, -0.18, boardY, 1.2, 0.2, { lift: 0.018, round: 0.1, nu: 3 }), '#ffb020');
  s.add(panel(front, 0.62, boardY, 0.3, 0.22, { lift: 0.018, round: 0.1, nu: 1 }), '#ff7a1a');
  s.add(panel(front, 0, 1.12, 1.0, 0.2, { lift: 0.01, round: 0.4, nu: 3 }), FRAME);
  for (const q of [-0.05, 0.05]) s.add(panel(front, 0, 1.12 + q, 0.92, 0.018, { lift: 0.018, flat: true, round: 0, nu: 3 }), '#b9bfc7');
  for (const face of [front, rear]) s.add(panel(face, 0, 0.6, 2.5, 0.26, { lift: 0.05, dome: 0.02, round: 0.3, nu: 8 }), TRIM);
  for (const q of [-1, 1]) {
    lamp(s, 'front', q * 0.86, 1.02, 0.12, 'head');
    lamp(s, 'front', q * 1.08, 1.0, 0.055, q < 0 ? 'left' : 'right');
    s.add(panel(rear, q * 0.98, 1.06, 0.24, 0.56, { lift: 0.008, round: 0.35 }), FRAME);
    s.add(panel(rear, q * 0.98, 1.18, 0.18, 0.24, { lift: 0.018, dome: 0.008, round: 0.4 }), LAMP_COLOUR.tail);
    s.add(panel(rear, q * 0.98, 0.93, 0.18, 0.14, { lift: 0.018, dome: 0.006, round: 0.4 }), LAMP_COLOUR.left);
  }
  s.add(panel(rear, 0, 2.15, 1.8, 0.72, { lift: 0.01, round: 0.2, nu: 4 }), GLASS);
  // Engine louvres and the plates.
  for (let i = 0; i < 4; i++) s.add(panel(rear, 0, 1.18 + i * 0.09, 1.2, 0.035, { lift: 0.01, round: 0.4, nu: 2 }), shadeK(colour, 0.5));
  plate(s.add, front, 0.86, 0.006, '#f4e9a6', 0, 0.44);
  plate(s.add, rear, 0.92, 0.006, '#f4e9a6', 0, 0.44);
  // Air plant on the roof, mirrors out on arms.
  b.rbox(1.5, 0.16, 1.9, 0, top + 0.05, 0.6, '#d4d0c6', 0.07, 2);
  mirrors(b, W / 2, 2.0, -half + 0.22);
  axles(b, s, W / 2, 0, [-half + 2.1, half - 2.0], 0.5, 0.34);
}

/** A light goods truck: a cab, and a box body on a chassis. */
export function boxTruck(b: GeoBuilder, box: string, cab: string): void {
  // Chassis rails, fuel tank and the rear guard bar.
  for (const s of [-1, 1]) b.rbox(0.14, 0.2, 6.0, s * 0.45, 0.6, 0.05, TRIM, 0.03, 1);
  b.add(new THREE.CylinderGeometry(0.24, 0.24, 0.9, 12).rotateX(Math.PI / 2), '#8a9098', 0.86, 0.6, -0.35);
  b.tube([[-0.95, 0.72, 3.0], [-0.95, 0.48, 3.12], [0.95, 0.48, 3.12], [0.95, 0.72, 3.0]], 0.04, TRIM, 0.08, 6);
  // The load body: corner posts, ribs, a painted band, barn doors with lock bars.
  const s = shell(b, 4.6, 2.3, 0.78, 3.06, 0.9, 0.09, box);
  for (const side of [-1, 1]) {
    const face = s.skin.side(side);
    s.add(panel(face, 0, 0.9, 4.3, 0.12, { lift: 0.014, round: 0.1, nu: 1 }), '#6b7078');
    s.add(panel(face, 0, 2.94, 4.3, 0.08, { lift: 0.014, round: 0.1, nu: 1 }), '#6b7078');
    for (let i = 0; i < 6; i++) s.add(panel(face, -1.9 + i * 0.76, 1.92, 0.05, 1.86, { lift: 0.012, round: 0.4, nu: 1 }), shadeK(box, 0.86));
    s.add(panel(face, 0, 1.75, 4.2, 0.42, { lift: 0.016, round: 0.06, nu: 1 }), cab);
    s.add(panel(face, 0, 1.47, 4.2, 0.06, { lift: 0.016, round: 0.1, nu: 1 }), shadeK(cab, 0.6));
  }
  const back = s.skin.rear;
  for (const q of [-1, 1]) {
    s.add(panel(back, q * 0.53, 1.92, 1.0, 2.06, { lift: 0.012, round: 0.04, nu: 1 }), shadeK(box, 0.93));
    s.add(panel(back, q * 0.18, 1.92, 0.035, 2.0, { lift: 0.034, dome: 0.008, round: 0.6, nu: 1 }), '#9aa0a8');
    s.add(panel(back, q * 0.2, 1.5, 0.24, 0.05, { lift: 0.045, dome: 0.008, round: 0.5, nu: 1 }), '#70757d');
    for (const y of [1.15, 1.92, 2.7]) s.add(panel(back, q * 1.0, y, 0.13, 0.07, { lift: 0.03, round: 0.3, nu: 1 }), '#70757d');
    b.rbox(0.34, 0.16, 0.08, q * 0.9, 0.68, 3.16, FRAME, 0.03, 1);
    b.add(new THREE.SphereGeometry(1, 10, 6).scale(0.075, 0.055, 0.03), LAMP_COLOUR.tail, q * 0.97, 0.68, 3.2);
    b.add(new THREE.SphereGeometry(1, 10, 6).scale(0.055, 0.05, 0.028), LAMP_COLOUR.left, q * 0.82, 0.68, 3.2);
  }
  // The cab: a rounded nose with a deep screen, door windows, a grille and a bumper.
  const c = shell(b, 1.75, 2.16, 0.5, 2.42, -2.32, 0.24, cab);
  const { front } = c.skin;
  c.add(panel(front, 0, 1.86, 1.86, 0.84, { lift: 0.006, round: 0.24, nu: 6 }), FRAME);
  c.add(panel(front, 0, 1.86, 1.76, 0.74, { lift: 0.014, round: 0.26, nu: 6 }), GLASS);
  for (const q of [-0.45, 0.4]) c.add(panel(front, q, 1.56, 0.55, 0.02, { lift: 0.028, flat: true, round: 0, skew: 0.3, nu: 2 }), '#0d0d0f');
  c.add(panel(front, 0, 1.1, 1.1, 0.3, { lift: 0.008, round: 0.3, nu: 4 }), FRAME);
  for (const q of [-0.08, 0, 0.08]) c.add(panel(front, 0, 1.1 + q, 1.0, 0.03, { lift: 0.018, dome: 0.004, round: 0.5, nu: 4 }), '#b9bfc7');
  c.add(panel(front, 0, 0.66, 2.1, 0.26, { lift: 0.05, dome: 0.02, round: 0.3, nu: 8 }), '#b9bcc2');
  plate(c.add, front, 0.66, 0.075, '#f4e9a6', 0, 0.42);
  for (const q of [-1, 1]) {
    lamp(c, 'front', q * 0.79, 1.08, 0.115, 'head');
    lamp(c, 'front', q * 0.99, 1.06, 0.05, q < 0 ? 'left' : 'right');
    const face = c.skin.side(q);
    c.add(panel(face, 0.08, 1.86, 0.98, 0.7, { lift: 0.006, round: 0.24, nu: 3 }), FRAME);
    c.add(panel(face, 0.08, 1.86, 0.88, 0.6, { lift: 0.014, round: 0.26, nu: 3 }), GLASS);
    c.add(panel(face, -0.42, 1.2, 0.02, 1.2, { lift: 0.004, flat: true, round: 0, nu: 1 }), shadeK(cab, 0.45));
    c.add(panel(face, -0.28, 1.36, 0.18, 0.045, { lift: 0.022, dome: 0.006, round: 0.6, nu: 1 }), FRAME);
  }
  mirrors(b, 1.08, 1.8, -2.98);
  axles(b, c, 1.12, -2.32, [-2.3], 0.45, 0.28);
  axles(b, null, 1.12, 0, [1.6, 2.5], 0.45, 0.32);
}
