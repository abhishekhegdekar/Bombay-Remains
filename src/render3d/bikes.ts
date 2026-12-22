import * as THREE from 'three';
import { GeoBuilder } from './geo';
import { hull as fullHull, type Station } from './loft';
import { LAMP_COLOUR, lampInto, type Lamp } from './panels';
import { richWheel } from './wheels';

/**
 * Two-wheelers, nose to -z, wheels on y = 0: a step-through scooter, a commuter bike and a faired
 * sports bike. Bodywork is smooth hulls drawn through slices (loft.ts), frames and bars are bent
 * tube, and lamps are glass let into the shells. The same three stand parked, ride in traffic and
 * carry the player.
 */
const CHROME = '#c2c7ce';
const DARK = '#232428';
const SEAT = '#1b1716';
const METAL = '#8a8e96';
const ENGINE = '#3a3c42';

const shadeK = (hex: string, k: number): string => `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;

/** A shell through slices, with fewer sides when it is one of a row parked by the road. */
function hull(st: readonly Station[], n?: number, sides = 14, per = 3): THREE.BufferGeometry {
  const t = GeoBuilder.thin;
  return fullHull(st, n, t === 2 ? 8 : t ? Math.min(sides, 10) : sides, t === 2 ? 1 : t ? Math.min(per, 2) : per);
}

/** A mudguard: a strip of the wheel's own arc, rounded across, from `a0` to `a1` (0 = straight up, + = back). */
function guard(g: GeoBuilder, r: number, wheelY: number, z: number, w: number, a0: number, a1: number, colour: string): void {
  const n = GeoBuilder.thin ? 5 : 8;
  const pos: number[] = [];
  const idx: number[] = [];
  const across = GeoBuilder.thin === 2 ? [-1, 0, 1] : [-1, -0.8, 0, 0.8, 1];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    for (const u of across) {
      const q = r + 0.028 * (1 - u ** 4) - (Math.abs(u) === 1 ? 0.03 : 0);
      pos.push(u * w, wheelY + Math.cos(a) * q, z + Math.sin(a) * q);
    }
  }
  const m = across.length;
  for (let i = 0; i < n; i++) for (let k = 0; k + 1 < m; k++) {
    const p = i * m + k;
    idx.push(p, p + m, p + 1, p + 1, p + m, p + m + 1);
    idx.push(p, p + 1, p + m, p + 1, p + m + 1, p + m);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // Lit from the outside on both faces: the thin inside is never seen in the light anyway.
  const nor: number[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    for (const u of across) {
      const v = new THREE.Vector3(u * 0.8, Math.cos(a), Math.sin(a)).normalize();
      nor.push(v.x, v.y, v.z);
    }
  }
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setIndex(idx);
  g.add(geo, colour, 0, 0, 0);
}

const lit = (g: GeoBuilder, lamp: Lamp, geo: THREE.BufferGeometry, x: number, y: number, z: number): void => lampInto(g, lamp).add(geo, LAMP_COLOUR[lamp], x, y, z);
const ball = (rx: number, ry: number, rz: number, seg = 10): THREE.BufferGeometry => {
  const n = GeoBuilder.thin === 2 ? 6 : GeoBuilder.thin ? Math.min(seg, 8) : seg;
  return new THREE.SphereGeometry(1, n, GeoBuilder.thin ? Math.max(4, n >> 1) : Math.max(5, seg - 3)).scale(rx, ry, rz);
};

/** Blinkers on short stalks either side at (y, z). */
function blinkers(g: GeoBuilder, x: number, y: number, z: number): void {
  for (const s of [-1, 1]) {
    g.tube([[s * x * 0.4, y, z], [s * x, y, z]], 0.008, DARK, 0, 5);
    lit(g, s < 0 ? 'left' : 'right', ball(0.032, 0.022, 0.026, 8), s * (x + 0.015), y, z);
  }
}

/** Round mirrors on bent stalks from the bars. */
function mirrors(g: GeoBuilder, x: number, y: number, z: number): void {
  for (const s of [-1, 1]) {
    g.tube([[s * x, y, z], [s * (x + 0.03), y + 0.14, z - 0.01], [s * (x + 0.08), y + 0.19, z]], 0.008, DARK, 0.05, 5);
    g.add(ball(0.062, 0.046, 0.02, 10), DARK, s * (x + 0.09), y + 0.21, z);
    g.add(new THREE.CircleGeometry(1, 12).scale(0.052, 0.037, 1), '#8fa4b6', s * (x + 0.09), y + 0.21, z + 0.0205);
  }
}

/** Handlebar with rubber grips and brake levers. */
function bars(g: GeoBuilder, half: number, y: number, z: number, back: number, drop = 0): void {
  g.tube([[-half, y - drop, z + back], [-half * 0.55, y, z], [half * 0.55, y, z], [half, y - drop, z + back]], 0.013, DARK, 0.1, 6);
  for (const s of [-1, 1]) {
    g.tube([[s * half * 0.72, y - drop * 0.4, z + back * 0.45], [s * (half + 0.015), y - drop, z + back * 1.05]], 0.021, '#141416', 0, 7);
    g.tube([[s * half * 0.6, y + 0.005, z - 0.02], [s * half * 0.98, y - drop, z + back - 0.055]], 0.006, CHROME, 0, 4);
  }
}

function numberPlate(g: GeoBuilder, y: number, z: number, colour: string, tilt = 0): void {
  g.rbox(0.21, 0.12, 0.012, 0, y, z, colour, 0.005, 1, tilt);
  if (!GeoBuilder.thin) for (let i = 0; i < 4; i++) for (const dy of [-0.025, 0.025]) g.box(0.022, 0.032, 0.004, -0.06 + i * 0.04, y + dy, z + 0.007, '#22252b', tilt);
}

/** A step-through scooter: teardrop tail, floorboard, curved apron, cowled bars. */
export function scooterBody(g: GeoBuilder, colour: string, plateColour = '#f4f0e6'): void {
  const deep = shadeK(colour, 0.82);
  for (const z of [-0.62, 0.56]) richWheel(g, 0, 0.23, z, 0.23, 0.12, { side: 0, rim: '#c4c9d0' });
  // Tail: narrow at the footwell, widest over the back wheel, tapering to the lamp.
  g.add(hull([[-0.1, 0.13, 0.36, 0.7], [0.08, 0.19, 0.34, 0.77], [0.34, 0.215, 0.37, 0.79], [0.62, 0.17, 0.47, 0.8], [0.84, 0.08, 0.6, 0.77]], 3), colour, 0, 0, 0);
  // A pressed line and a chrome strip along each flank.
  for (const s of [-1, 1]) g.tube([[s * 0.2, 0.53, 0.1], [s * 0.219, 0.56, 0.35], [s * 0.17, 0.64, 0.64]], 0.008, CHROME, 0.1, 5);
  g.add(hull([[-0.1, 0.11, 0.78, 0.84], [0.1, 0.15, 0.77, 0.875], [0.3, 0.15, 0.78, 0.87], [0.45, 0.14, 0.78, 0.9], [0.7, 0.09, 0.8, 0.87]], 3), SEAT, 0, 0, 0);
  g.tube([[-0.12, 0.8, 0.52], [-0.12, 0.88, 0.78], [0.12, 0.88, 0.78], [0.12, 0.8, 0.52]], 0.012, CHROME, 0.06, 6);
  // Floorboard, and the apron curving up from it to the bars.
  g.rbox(0.38, 0.07, 0.52, 0, 0.32, -0.2, deep, 0.03, 2);
  g.rbox(0.3, 0.015, 0.42, 0, 0.362, -0.2, '#2a2a2e', 0.005, 1);
  g.add(hull([[-0.5, 0.1, 0.36, 0.98], [-0.46, 0.21, 0.34, 0.99], [-0.41, 0.225, 0.35, 0.97], [-0.39, 0.18, 0.4, 0.94]], 3.6, 16, 2), colour, 0, 0, 0);
  g.add(hull([[-0.6, 0.03, 0.5, 0.86], [-0.55, 0.06, 0.46, 0.95], [-0.47, 0.09, 0.42, 0.99]], 2.4, 12, 2), deep, 0, 0, 0);
  // Fork and a deep front mudguard.
  for (const s of [-1, 1]) g.tube([[s * 0.075, 0.23, -0.62], [s * 0.06, 0.52, -0.52]], 0.018, METAL, 0, 6);
  guard(g, 0.245, 0.23, -0.62, 0.085, -1.25, 0.9, colour);
  // Headset cowl with the lamp in it.
  g.add(hull([[-0.66, 0.05, 1.0, 1.12], [-0.6, 0.11, 0.97, 1.16], [-0.5, 0.12, 0.98, 1.15], [-0.42, 0.06, 1.0, 1.1]], 2.6), colour, 0, 0, 0);
  g.add(ball(0.082, 0.068, 0.03, 14), CHROME, 0, 1.06, -0.645);
  lit(g, 'head', ball(0.07, 0.056, 0.034, 14), 0, 1.06, -0.652);
  g.tube([[0, 0.9, -0.48], [0, 1.02, -0.52]], 0.035, DARK, 0, 8);
  bars(g, 0.31, 1.1, -0.52, 0.09);
  mirrors(g, 0.2, 1.12, -0.52);
  for (const s of [-1, 1]) lit(g, s < 0 ? 'left' : 'right', ball(0.035, 0.022, 0.018, 8), s * 0.15, 0.9, -0.478);
  // Tail lamp wrapped by the tail, plate, engine, silencer and a spring.
  lit(g, 'tail', ball(0.075, 0.038, 0.045, 12), 0, 0.7, 0.825);
  numberPlate(g, 0.53, 0.8, plateColour, -0.15);
  guard(g, 0.245, 0.23, 0.56, 0.07, 0.1, 1.35, DARK);
  g.add(hull([[0.18, 0.08, 0.2, 0.36], [0.4, 0.1, 0.17, 0.36], [0.62, 0.07, 0.18, 0.3]], 3), ENGINE, -0.09, 0, 0);
  g.tube([[0.12, 0.26, 0.2], [0.15, 0.24, 0.42]], 0.02, METAL, 0, 6);
  g.add(new THREE.CylinderGeometry(0.05, 0.045, 0.36, 10).rotateX(Math.PI / 2 - 0.1), METAL, 0.16, 0.27, 0.6);
  g.add(new THREE.CylinderGeometry(0.024, 0.024, 0.03, 8).rotateX(Math.PI / 2 - 0.1), '#141416', 0.16, 0.29, 0.79);
  g.tube([[-0.16, 0.26, 0.56], [-0.15, 0.52, 0.48]], 0.03, '#b8281f', 0, 7);
}

/** A commuter bike: teardrop tank, long seat, a finned engine in a tube frame. */
export function commuterBody(g: GeoBuilder, colour: string, plateColour = '#f4f0e6'): void {
  for (const z of [-0.66, 0.62]) richWheel(g, 0, 0.3, z, 0.3, 0.11, { side: 0, rim: '#d8dce2' });
  // Frame: a backbone under the tank, a cradle round the engine, the swingarm.
  g.tube([[0, 0.92, -0.42], [0, 0.82, 0.1], [0, 0.78, 0.55]], 0.024, DARK, 0.1, 6);
  g.tube([[0, 0.88, -0.42], [0, 0.36, -0.26], [0, 0.28, 0.12], [0, 0.72, 0.24]], 0.022, DARK, 0.1, 6);
  for (const s of [-1, 1]) {
    g.tube([[s * 0.075, 0.38, 0.14], [s * 0.075, 0.3, 0.62]], 0.017, DARK, 0, 6);
    g.tube([[s * 0.085, 0.32, 0.6], [s * 0.1, 0.74, 0.42]], 0.028, CHROME, 0, 7);
    // Telescopic fork: slim stanchions in thicker sliders.
    g.tube([[s * 0.075, 0.3, -0.66], [s * 0.075, 0.6, -0.55]], 0.026, METAL, 0, 7);
    g.tube([[s * 0.075, 0.6, -0.55], [s * 0.075, 1.0, -0.42]], 0.018, CHROME, 0, 7);
  }
  // Engine: crankcase, a leaning finned barrel, covers.
  g.add(hull([[-0.2, 0.07, 0.3, 0.44], [-0.04, 0.12, 0.27, 0.52], [0.12, 0.12, 0.27, 0.5], [0.24, 0.07, 0.32, 0.46]], 3.2), ENGINE, 0, 0, 0);
  for (let k = 0; k < 6; k++) g.rbox(0.21 - Math.abs(k - 2.5) * 0.008, 0.016, 0.2, 0, 0.53 + k * 0.036, -0.09 - k * 0.012, k % 2 ? '#6a6e76' : '#7d828b', 0.006, 1, -0.3);
  g.rbox(0.18, 0.05, 0.18, 0, 0.75, -0.165, ENGINE, 0.02, 2, -0.3);
  for (const s of [-1, 1]) g.add(new THREE.CylinderGeometry(0.085, 0.095, 0.03, 16).rotateZ(Math.PI / 2), METAL, s * 0.13, 0.4, 0.06);
  // Tank with a chrome cap, side panels, a stepped seat, the tail.
  g.add(hull([[-0.42, 0.07, 0.85, 0.96], [-0.32, 0.14, 0.8, 1.02], [-0.14, 0.15, 0.8, 1.03], [0.02, 0.09, 0.82, 0.95], [0.1, 0.06, 0.83, 0.9]], 2.6, 16), colour, 0, 0, 0);
  g.add(new THREE.CylinderGeometry(0.035, 0.038, 0.015, 12), CHROME, 0, 1.032, -0.2);
  for (const s of [-1, 1]) g.add(hull([[0.02, 0.015, 0.62, 0.72], [0.16, 0.035, 0.56, 0.78], [0.38, 0.02, 0.66, 0.78]], 3, 10, 2), colour, s * 0.1, 0, 0);
  g.add(hull([[0.0, 0.08, 0.83, 0.92], [0.18, 0.13, 0.82, 0.915], [0.4, 0.13, 0.82, 0.945], [0.66, 0.1, 0.83, 0.95], [0.76, 0.06, 0.85, 0.92]], 3.4, 14), SEAT, 0, 0, 0);
  g.add(hull([[0.42, 0.1, 0.74, 0.84], [0.66, 0.1, 0.75, 0.85], [0.86, 0.045, 0.79, 0.85]], 3, 12, 2), colour, 0, 0, 0);
  g.tube([[-0.12, 0.84, 0.5], [-0.12, 0.93, 0.84], [0.12, 0.93, 0.84], [0.12, 0.84, 0.5]], 0.012, CHROME, 0.06, 6);
  guard(g, 0.32, 0.3, -0.66, 0.065, -0.7, 1.15, colour);
  guard(g, 0.33, 0.3, 0.62, 0.075, -0.1, 1.25, DARK);
  // Exhaust: out of the barrel, down, and back in one bend to the silencer.
  g.tube([[0.03, 0.6, -0.2], [0.09, 0.5, -0.3], [0.13, 0.28, -0.12], [0.14, 0.27, 0.22]], 0.02, CHROME, 0.08, 7);
  g.add(new THREE.CylinderGeometry(0.048, 0.032, 0.52, 12).rotateX(Math.PI / 2 - 0.08), CHROME, 0.15, 0.3, 0.5);
  g.add(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 8).rotateX(Math.PI / 2 - 0.08), '#141416', 0.15, 0.32, 0.77);
  // Chain guard.
  g.rbox(0.02, 0.05, 0.46, -0.1, 0.4, 0.36, DARK, 0.01, 1, 0.12);
  // Headlamp in a chrome-ringed shell, clocks above it, bars.
  g.add(new THREE.SphereGeometry(0.1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 1.1), colour, 0, 0.98, -0.56);
  g.add(new THREE.TorusGeometry(0.095, 0.012, 6, 18), CHROME, 0, 0.98, -0.565);
  lit(g, 'head', ball(0.09, 0.09, 0.028, 14), 0, 0.98, -0.57);
  for (const s of [-1, 1]) g.add(new THREE.CylinderGeometry(0.036, 0.034, 0.04, 12).rotateX(0.7), DARK, s * 0.045, 1.09, -0.47);
  bars(g, 0.34, 1.1, -0.44, 0.08);
  mirrors(g, 0.2, 1.11, -0.44);
  blinkers(g, 0.15, 0.95, -0.52);
  blinkers(g, 0.12, 0.74, 0.8);
  lit(g, 'tail', ball(0.05, 0.034, 0.03, 10), 0, 0.81, 0.86);
  numberPlate(g, 0.64, 0.9, plateColour, -0.2);
}

/** A sports bike: full fairing, a hunched tank, a kicked-up tail. `glass` takes the screen. */
export function sportsBody(g: GeoBuilder, colour: string, glass: GeoBuilder): void {
  const deep = shadeK(colour, 0.72);
  richWheel(g, 0, 0.31, -0.74, 0.31, 0.14, { side: 0, rim: '#2c2e34' });
  richWheel(g, 0, 0.31, 0.7, 0.31, 0.2, { side: 0, rim: '#2c2e34' });
  // Fairing: nose, flanks, and a belly pan in white.
  g.add(hull([[-0.98, 0.035, 0.8, 0.88], [-0.88, 0.13, 0.72, 0.98], [-0.72, 0.17, 0.62, 1.03], [-0.5, 0.19, 0.5, 1.0], [-0.28, 0.17, 0.46, 0.9]], 2.8, 18), colour, 0, 0, 0);
  g.add(hull([[-0.56, 0.1, 0.4, 0.6], [-0.32, 0.17, 0.26, 0.66], [0.0, 0.17, 0.22, 0.6], [0.26, 0.08, 0.24, 0.42]], 3, 16), colour, 0, 0, 0);
  g.add(hull([[-0.42, 0.06, 0.27, 0.36], [-0.2, 0.15, 0.2, 0.36], [0.08, 0.15, 0.18, 0.34], [0.34, 0.05, 0.22, 0.3]], 3, 14), '#e8e6de', 0, 0, 0);
  for (const s of [-1, 1]) {
    // A dark vent cut in each flank with a stripe over it.
    g.add(hull([[-0.5, 0.01, 0.6, 0.66], [-0.34, 0.016, 0.54, 0.7], [-0.14, 0.01, 0.5, 0.58]], 2.4, 8, 2), '#121316', s * 0.176, 0, 0);
    g.tube([[s * 0.13, 0.88, -0.86], [s * 0.192, 0.8, -0.5], [s * 0.172, 0.7, -0.2]], 0.01, '#f2f0e8', 0.1, 5);
  }
  // Screen over the nose.
  glass.add(new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.13, 0.2, 0.24).rotateX(0.35), '#2a3e52', 0, 0.95, -0.68);
  g.add(hull([[-0.36, 0.07, 0.82, 0.98], [-0.24, 0.15, 0.76, 1.03], [-0.06, 0.15, 0.76, 1.0], [0.1, 0.08, 0.78, 0.9]], 2.8, 16), deep, 0, 0, 0);
  g.add(hull([[0.04, 0.08, 0.82, 0.9], [0.2, 0.13, 0.82, 0.9], [0.42, 0.11, 0.84, 0.93]], 3.2, 12), SEAT, 0, 0, 0);
  g.add(hull([[0.2, 0.09, 0.7, 0.84], [0.46, 0.12, 0.78, 0.97], [0.7, 0.09, 0.88, 1.03], [0.92, 0.03, 0.98, 1.04]], 2.8, 14), colour, 0, 0, 0);
  // Engine showing behind the fairing, frame spars, swingarm, chain, discs.
  g.add(hull([[-0.12, 0.1, 0.36, 0.66], [0.1, 0.13, 0.34, 0.7], [0.28, 0.08, 0.38, 0.6]], 3), ENGINE, 0, 0, 0);
  for (const s of [-1, 1]) {
    g.tube([[s * 0.12, 0.88, -0.36], [s * 0.15, 0.72, 0.08], [s * 0.1, 0.46, 0.24]], 0.026, METAL, 0.1, 6);
    g.tube([[s * 0.11, 0.42, 0.22], [s * 0.13, 0.33, 0.7]], 0.026, METAL, 0, 6);
    g.tube([[s * 0.1, 0.31, -0.74], [s * 0.1, 0.84, -0.54]], 0.024, '#c89a3a', 0, 7);
    g.add(new THREE.CylinderGeometry(0.12, 0.12, 0.008, 18).rotateZ(Math.PI / 2), METAL, s * 0.085, 0.31, -0.74);
  }
  guard(g, 0.33, 0.31, -0.74, 0.08, -0.75, 0.75, colour);
  g.tube([[0.1, 0.34, 0.1], [0.17, 0.4, 0.3], [0.19, 0.56, 0.48]], 0.024, CHROME, 0.08, 7);
  g.add(new THREE.CylinderGeometry(0.052, 0.045, 0.34, 12).rotateX(Math.PI / 2 - 0.45), '#5a5e66', 0.19, 0.64, 0.62);
  g.add(new THREE.CylinderGeometry(0.034, 0.034, 0.02, 10).rotateX(Math.PI / 2 - 0.45), '#111214', 0.19, 0.715, 0.775);
  bars(g, 0.29, 0.98, -0.48, 0.1, 0.03);
  mirrors(g, 0.17, 0.97, -0.72);
  // Slanted twin lamps set in dark sockets in the nose.
  for (const s of [-1, 1]) {
    g.add(ball(0.066, 0.036, 0.045, 12).rotateZ(s * 0.35), '#111214', s * 0.068, 0.83, -0.905);
    lit(g, 'head', ball(0.05, 0.022, 0.03, 12).rotateZ(s * 0.35), s * 0.068, 0.83, -0.932);
    lit(g, s < 0 ? 'left' : 'right', ball(0.026, 0.014, 0.03, 8), s * 0.188, 0.74, -0.62);
    lit(g, s < 0 ? 'left' : 'right', ball(0.024, 0.014, 0.024, 8), s * 0.1, 0.9, 0.78);
  }
  lit(g, 'tail', ball(0.055, 0.02, 0.05, 10), 0, 0.985, 0.89);
  numberPlate(g, 0.74, 0.86, '#f4f0e6', -0.4);
}
