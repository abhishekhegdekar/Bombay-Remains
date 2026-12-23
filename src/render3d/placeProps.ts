import * as THREE from 'three';
import { Rng } from '../core/rng';
import type { FootLevel } from '../systems/foot';
import { DAM, WARD } from '../systems/footPlaces';
import { cementPallet, damLamp, gateHouse, hoist } from './damTop';
import { against, paintedWall, type Paint } from './footExits';
import type { PropKit } from './footProps';
import { GeoBuilder } from './geo';
import { Surf } from './surfaces';
import { richWheel } from './wheels';

/**
 * The furniture of the tunnel, the house and the hospital (kinds 39 to 66, listed in
 * systems/footPlaces.ts). Like footProps.ts, each piece fills the ground its blocker takes.
 */

/** How the walls of these places are painted. */
export function placePaint(l: FootLevel): Paint {
  if (l.layout === 'ward') return { wall: '#c3cbbd', dado: '#5f8f7f', line: '#2f5a50' };
  if (l.layout === 'tunnel') return { wall: '#85857f', dado: '#6f7374', line: '#c99a26' };
  if (l.look === 'hall') return { wall: '#bfa57a', dado: '#8f3f2a', line: '#d8b04a' };
  if (l.look === 'wada') return { wall: '#b9c3bd', dado: '#4a6a78', line: '#e4dcc4' };
  if (l.look === 'villa') return { wall: '#c9a24e', dado: '#a8742f', line: '#efe8d2' };
  return { wall: '#a98a60', dado: '#7f6242', line: '#d9ccab' };
}

/** One of a few. */
export const pick = <T>(rng: Rng, of: readonly T[]): T => of[rng.int(0, of.length)]!;

/** Built facing +z at the middle of its spot, then turned: `ry` 0 faces the way in. */
function turned(k: PropKit, x: number, z: number, ry: number, build: (b: GeoBuilder, glow: GeoBuilder, sign: PropKit['sign']) => void): void {
  against(k, x, z, ry, (q) => build(q.b, q.glow, q.sign));
}
/** Away from the wall at its side. */
const inward = (cx: number): number => (cx < 0 ? Math.PI / 2 : -Math.PI / 2);

export function placeProp(k: PropKit, cx: number, cz: number, hw: number, hh: number, kind: number, seed: number): boolean {
  const { b, level } = k;
  switch (kind) {
    case 39: turned(k, cx, cz, inward(cx), (q) => hospitalBed(q, hh, hw, seed)); return true;
    case 40: wardScreen(b, cx, cz, hw, seed); return true;
    case 41: {
      const side = hh > hw;
      const ry = side ? inward(cx) : level.layout === 'ward' && Math.abs(-cz - WARD.ward) < 1 ? Math.PI : 0;
      turned(k, cx, cz, ry, (q) => cupboards(q, side ? hh : hw, side ? hw : hh, seed));
      return true;
    }
    case 42:
      if (level.layout === 'tunnel') turned(k, cx, cz, inward(cx), (q, g) => controlDesk(q, g, hh, hw));
      else if (-cz > WARD.back) changingTable(b, cx, cz, hw, hh);
      else wardDesk(k, cx, cz, hw, hh, -cz < WARD.hall);
      return true;
    case 43: coachSide(b, cx, cz, hh); return true;
    case 44: coachEnd(b, cx, cz, hw); return true;
    case 45: turned(k, cx, cz, coachInward(k, cx), (q) => berth(q, hh, hw, seed)); return true;
    case 46: locomotive(k, cx, cz, hw, hh); return true;
    case 47: rockFall(b, cx, cz, hw, hh, seed); return true;
    case 48: fallenFan(b, cx, cz, hw, hh); return true;
    case 49: grainSacks(b, cx, cz, hw, hh, seed); return true;
    case 50: hw > hh ? turned(k, cx, cz, Math.PI / 2, (q) => stringCot(q, hh, hw, seed)) : stringCotAt(b, cx, cz, hw, hh, seed); return true;
    case 51: turned(k, cx, cz, 0, (q, g) => woodenCupboard(q, g, hw, hh, level)); return true;
    case 52: turned(k, cx, cz, Math.PI, (q, g) => piano(q, g, hw, hh)); return true;
    case 53: turned(k, cx, cz, hw > hh ? 0 : inward(cx), (q) => caneSofa(q, Math.max(hw, hh), Math.min(hw, hh))); return true;
    case 54: turned(k, cx, cz, -cz < level.depth / 2 ? Math.PI : 0, (q) => stoneWeights(q, hw, hh)); return true;
    case 55: haystack(b, cx, cz, hw, hh, seed); return true;
    case 56: well(b, cx, cz, hw); return true;
    case 57: bullockCart(b, cx, cz, hw, hh); return true;
    case 58: level.layout === 'tunnel' ? barrow(b, cx, cz, hw, hh, seed) : stretcher(b, cx, cz, hw, hh, seed); return true;
    case 59: cradle(b, k.glow, cx, cz, hw, hh, seed); return true;
    case 60: post(b, cx, cz, hw, level); return true;
    case 61: turned(k, cx, cz, inward(cx), (q) => waitingChairs(q, hh, hw, level, seed)); return true;
    // Those that run along x stand 2 cm taller, so where two cross their tops aren't in one plane.
    case 62: case 63: case 64: paintedWall(b, placePaint(level), hw * 2, hw > hh ? 2.62 : 2.6, hh * 2, cx, cz); return true;
    case 65: whiteLorry(k, cx, cz, hw, hh); return true;
    case 66: watchersTable(b, k.glow, cx, cz, hw, hh); return true;
    case 67: hoist(b, k.glow, cx, cz, hw, hh, DAM.gates.findIndex((y) => Math.abs(-cz - y) < 4)); return true;
    case 68: damLamp(b, cx, cz); return true;
    case 69: gateHouse(k, cx, cz, hw, hh); return true;
    case 70: cementPallet(b, cx, cz, hw, hh, seed); return true;
    default: return false;
  }
}

/** Metal legs or posts at the four corners. */
function corners(b: GeoBuilder, w: number, d: number, r: number, h: number, col: string, y = 0): void {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cylinder(r, h, sx * w, y + h / 2, sz * d, col, 8);
}

/** An iron hospital bed, its head at the wall behind it: sheet, pillow, a blanket thrown back, a drip on its stand. */
function hospitalBed(b: GeoBuilder, w: number, len: number, seed: number): void {
  const paint = '#cdd3cc';
  b.surface = Surf.None;
  const [x, z] = [w - 0.05, len - 0.05];
  corners(b, x, z, 0.022, 0.5, paint);
  for (const s of [-1, 1]) b.box(0.05, 0.07, z * 2, s * x, 0.5, 0, paint);
  // Hoops at head and foot, with bars.
  for (const [ez, h] of [[-z, 1.08], [z, 0.86]] as const) {
    b.tube([[-x, 0.4, ez], [-x, h - 0.1, ez], [-x + 0.1, h, ez], [x - 0.1, h, ez], [x, h - 0.1, ez], [x, 0.4, ez]], 0.022, paint, 0.2, 8);
    for (let i = -2; i <= 2; i++) b.cylinder(0.011, h - 0.55, i * x * 0.34, (h + 0.55) / 2, ez, paint, 6);
  }
  b.surface = Surf.Fabric;
  b.rbox(w * 2 - 0.14, 0.14, z * 2 - 0.06, 0, 0.6, 0, '#b9b29c', 0.05, 2);
  b.rbox(w * 2 - 0.12, 0.05, z * 2 - 0.3, 0, 0.67, 0.08, '#d9dbd2', 0.02, 1);
  b.rbox(w * 1.2, 0.12, 0.34, (seed % 3 - 1) * 0.05, 0.74, -z + 0.32, '#e2e3da', 0.055, 3, -0.1, (seed % 5 - 2) * 0.08, 0);
  const wool = ['#8f3230', '#3f6f78', '#6f7a4e', '#7a5a78'][seed % 4]!;
  if (seed % 3) {
    b.rbox(w * 2 - 0.08, 0.08, z * 0.8, 0.02, 0.71, z * 0.5, wool, 0.035, 2, 0, 0.06, 0);
    b.rbox(0.05, 0.3, z * 0.66, w - 0.02, 0.56, z * 0.52, wool, 0.02, 1, 0, 0.05, 0.05);
  } else {
    // Dragged off, half on the floor.
    b.rbox(w * 1.3, 0.12, z * 0.5, w * 0.25, 0.72, z * 0.55, wool, 0.055, 3, 0.05, 0.5, 0.08);
    b.rbox(w * 0.7, 0.1, z * 0.5, w + 0.02, 0.06, z * 0.6, wool, 0.045, 3, 0, 0.3, 0);
  }
  b.surface = Surf.None;
  if (seed % 2) {
    // The drip on its stand by the pillow.
    b.cylinder(0.012, 1.75, w - 0.02, 0.87, -z + 0.1, '#aeb4b8', 7);
    b.box(0.3, 0.012, 0.012, w - 0.02, 1.74, -z + 0.1, '#aeb4b8');
    b.rbox(0.1, 0.2, 0.05, w - 0.14, 1.6, -z + 0.1, '#bcd2d0', 0.02, 1);
    b.tube([[w - 0.14, 1.5, -z + 0.1], [w - 0.2, 1.1, -z + 0.25], [w - 0.35, 0.74, -z + 0.55]], 0.006, '#d0dcda', 0.2, 5);
  }
  b.box(0.24, 0.32, 0.015, 0, 0.66, z + 0.03, '#d8d2bf');
  b.box(0.2, 0.25, 0.016, 0, 0.65, z + 0.034, '#f0ece0');
  b.surface = Surf.Generic;
}

/** A folding screen: green cloth laced on three tube frames, a panel hanging loose on some. */
function wardScreen(b: GeoBuilder, cx: number, cz: number, hw: number, seed: number): void {
  const w = (hw * 2) / 3;
  for (let i = 0; i < 3; i++) {
    const x = cx - hw + w * (i + 0.5);
    const a = (i % 2 ? 1 : -1) * 0.05;
    b.surface = Surf.None;
    for (const s of [-1, 1]) b.cylinder(0.014, 1.72, x + s * (w / 2 - 0.02), 0.88, cz - s * a * 0.5, '#cdd3cc', 6);
    for (const y of [0.24, 1.7]) b.box(w - 0.04, 0.022, 0.022, x, y, cz, '#cdd3cc', 0, a, 0);
    b.surface = Surf.Fabric;
    const torn = (seed + i) % 4 === 0;
    b.box(w - 0.07, torn ? 0.9 : 1.36, 0.016, x, torn ? 1.2 : 0.98, cz, i % 2 ? '#4f8272' : '#578b7a', torn ? 0.06 : 0, a, torn ? 0.12 : 0);
  }
  b.surface = Surf.Generic;
}

/** Steel almirahs in a row, one door swung open on empty shelves. */
function cupboards(b: GeoBuilder, w: number, d: number, seed: number): void {
  const n = Math.max(1, Math.round((w * 2) / 0.85));
  const each = (w * 2) / n;
  for (let i = 0; i < n; i++) {
    const x = -w + each * (i + 0.5);
    const col = ['#6f7f78', '#7a8a84', '#66757a'][(seed + i) % 3]!;
    const open = (seed + i) % 3 === 0;
    b.surface = Surf.None;
    b.rbox(each - 0.03, 1.9, d * 2 - 0.05, x, 1.0, -0.02, col, 0.02, 1);
    const f = d - 0.03;
    if (open) {
      b.box(each - 0.12, 1.74, 0.02, x, 1.02, f - 0.02, '#1c2022');
      for (let s = 0; s < 4; s++) {
        b.box(each - 0.14, 0.02, 0.1, x, 0.32 + s * 0.42, f, '#8a969a');
        for (let q = 0; q < 3; q++) if ((q * 5 + s * 3 + seed) % 4) b.rbox(0.1, 0.14, 0.07, x - each * 0.28 + q * 0.2, 0.4 + s * 0.42, f + 0.01, ['#d8d8cc', '#c86a4a', '#7aa0b0'][(q + s) % 3]!, 0.01, 1);
      }
      b.box(0.025, 1.76, each / 2, x - each / 2 + 0.03, 1.02, f + each / 4, col, 0, 0.28, 0);
    } else {
      b.box(0.012, 1.74, 0.012, x, 1.02, f + 0.018, '#30383a');
      for (const s of [-1, 1]) {
        b.rbox(each / 2 - 0.03, 1.78, 0.02, x + s * each * 0.245, 1.02, f + 0.008, col, 0.006, 1);
        b.box(0.02, 0.14, 0.03, x + s * 0.06, 1.05, f + 0.03, '#b8bec2');
      }
    }
    if ((seed + i) % 2) {
      b.surface = Surf.Wood;
      b.rbox(each * 0.6, 0.26, d * 1.3, x, 2.08, -0.03, '#a8854f', 0.015, 1, 0, 0.1, 0);
    }
  }
  b.surface = Surf.Generic;
}

/** The tunnel's control desk: a long sloped panel of switches, dead screens over it, the operator's chair. */
function controlDesk(b: GeoBuilder, glow: GeoBuilder, w: number, d: number): void {
  b.surface = Surf.None;
  b.rbox(w * 2, 0.74, d * 1.5, 0, 0.37, -d * 0.22, '#5d6a6e', 0.02, 1);
  b.box(w * 2, 0.05, d * 1.7, 0, 0.8, 0, '#8b979a', 0.2, 0, 0);
  for (let i = 0; i < 26; i++) {
    const x = -w + 0.18 + (i % 13) * ((w * 2 - 0.36) / 12);
    const z = i < 13 ? 0.02 : 0.2;
    const y = 0.835 - z * 0.2;
    const lit = (i * 7) % 11 === 0;
    if (lit) glow.box(0.045, 0.02, 0.045, x, y + 0.005, z, i % 2 ? '#e0402c' : '#e8a030');
    else b.cylinder(0.02, 0.04, x, y, z, ['#22262a', '#8f2a22', '#2f6a44'][i % 3]!, 8);
  }
  // Screens on the wall: one still hissing with snow, the rest dead.
  for (let i = 0; i < 4; i++) {
    const x = -w + (i + 0.5) * ((w * 2) / 4);
    b.rbox(w * 0.44, 0.52, 0.12, x, 1.62, -d + 0.1, '#22262a', 0.02, 1);
    if (i === 1) {
      glow.box(w * 0.38, 0.42, 0.01, x, 1.62, -d + 0.165, '#5f7f8a');
      for (let l = 0; l < 6; l++) glow.box(w * 0.38, 0.012, 0.012, x, 1.46 + l * 0.065, -d + 0.168, l % 2 ? '#8fb0ba' : '#46636c');
    } else b.box(w * 0.38, 0.42, 0.01, x, 1.62, -d + 0.165, '#0f1416');
  }
  // The desk telephone, a register, a tea glass.
  b.rbox(0.2, 0.08, 0.16, -w * 0.5, 0.88, -0.16, '#9c2f24', 0.02, 1);
  b.rbox(0.24, 0.05, 0.06, -w * 0.5, 0.95, -0.16, '#7d231b', 0.02, 1);
  b.box(0.3, 0.03, 0.22, w * 0.45, 0.84, 0.0, '#c9bd98', 0.2, 0.2, 0);
  b.cylinder(0.03, 0.09, w * 0.7, 0.88, -0.1, '#b9864a', 10, 0.036);
  b.surface = Surf.Generic;
}

/** The reception desk, or the nurses' in the middle of the ward: registers, a bell, a lamp still on. */
function wardDesk(k: PropKit, cx: number, cz: number, hw: number, hh: number, front: boolean): void {
  const { b, glow } = k;
  b.surface = Surf.None;
  b.rbox(hw * 2, 0.96, hh * 2 - 0.06, cx, 0.48, cz, '#b9b7a4', 0.03, 1);
  b.box(hw * 2 + 0.01, 0.2, hh * 2 - 0.04, cx, 0.62, cz, '#4f8272');
  b.surface = Surf.Wood;
  b.rbox(hw * 2 + 0.06, 0.05, hh * 2 + 0.04, cx, 0.99, cz, '#7a5a3c', 0.02, 1);
  b.surface = Surf.None;
  b.box(0.42, 0.05, 0.3, cx - hw * 0.4, 1.04, cz + 0.05, '#3a5f86', 0, 0.2, 0);
  b.box(0.38, 0.02, 0.27, cx - hw * 0.4, 1.075, cz + 0.05, '#ece6d4', 0, 0.2, 0);
  b.rbox(0.2, 0.08, 0.18, cx + hw * 0.1, 1.055, cz - 0.1, '#23262a', 0.02, 1);
  b.rbox(0.24, 0.05, 0.06, cx + hw * 0.1, 1.12, cz - 0.1, '#1a1c20', 0.02, 1);
  for (let i = 0; i < 5; i++) b.box(0.2, 0.005, 0.28, cx + hw * 0.4 + Math.sin(i * 3) * 0.16, 1.018 + i * 0.004, cz + Math.cos(i * 2) * 0.1, '#e8e2d0', 0, i * 0.7, 0);
  // A lamp on its bent neck.
  const lx = cx + hw * 0.76;
  b.cylinder(0.08, 0.03, lx, 1.03, cz, '#2f5a50', 12);
  b.tube([[lx, 1.03, cz], [lx, 1.3, cz], [lx - 0.12, 1.42, cz], [lx - 0.24, 1.38, cz]], 0.012, '#2f5a50', 0.2, 6);
  b.lathe([[0.1, -0.05], [0.05, 0.04], [0.01, 0.05]], lx - 0.26, 1.35, cz, '#2f5a50', 1, 14);
  glow.cylinder(0.08, 0.012, lx - 0.26, 1.305, cz, '#ffe9b8', 12);
  if (front) k.sign({ title: 'ENQUIRY', bg: '#2f5a50', fg: '#f2ecdc', w: 1.1, h: 0.24, x: cx, y: 0.62, z: cz + hh - 0.01 });
  b.surface = Surf.Generic;
}

/** The bench in the newborns' room: folded cloths, a steel bowl, a pair of scales. */
function changingTable(b: GeoBuilder, cx: number, cz: number, hw: number, hh: number): void {
  b.surface = Surf.Wood;
  b.rbox(hw * 2, 0.06, hh * 2, cx, 0.86, cz, '#c9b48c', 0.02, 1);
  b.surface = Surf.None;
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) b.box(0.05, 0.83, 0.05, cx + sx * (hw - 0.05), 0.415, cz + sz * (hh - 0.05), '#d8dcd2');
  b.box(hw * 2 - 0.1, 0.03, hh * 2 - 0.1, cx, 0.3, cz, '#d8dcd2');
  b.surface = Surf.Fabric;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) b.rbox(0.3, 0.05, 0.26, cx - hw * 0.72 + i * 0.36, 0.92 + j * 0.05, cz, ['#e8c8c0', '#c0d4e0', '#e8e0c0', '#cfe0c8'][(i + j) % 4]!, 0.022, 1, 0, (i * j) * 0.05, 0);
  b.surface = Surf.None;
  b.lathe([[0.001, 0], [0.1, 0.01], [0.17, 0.1]], cx + hw * 0.42, 0.89, cz, '#c2c8cc', 1, 16);
  b.lathe([[0.001, 0.004], [0.1, 0.016], [0.165, 0.1]], cx + hw * 0.42, 0.89, cz, '#8f989c', 1, 16, true);
  b.rbox(0.3, 0.16, 0.26, cx + hw * 0.78, 0.97, cz, '#d8d8cc', 0.03, 1);
  b.rbox(0.42, 0.04, 0.24, cx + hw * 0.78, 1.08, cz, '#b8bec2', 0.02, 1);
  b.surface = Surf.Generic;
}

const COACH = { blue: '#2c4f7c', pale: '#7f9fbf', cream: '#b9b49c' } as const;

/** One stretch of a coach's side: steel below, a row of barred windows, steel above. */
function coachSide(b: GeoBuilder, cx: number, cz: number, hh: number): void {
  const len = hh * 2;
  b.surface = Surf.None;
  b.box(0.16, 0.95, len, cx, 0.475, cz, COACH.blue);
  b.box(0.164, 0.09, len, cx, 0.86, cz, COACH.pale);
  if (len < 1.6) {
    b.box(0.16, 1.4, len, cx, 1.65, cz, COACH.blue);
    return;
  }
  b.box(0.16, 0.55, len, cx, 2.075, cz, COACH.blue);
  b.box(0.164, 0.05, len, cx, 1.86, cz, COACH.pale);
  const n = Math.max(1, Math.round(len / 1.05));
  const w = len / n;
  for (let i = 0; i <= n; i++) b.box(0.156, 0.86, 0.22, cx, 1.375, cz - hh + Math.min(len - 0.11, Math.max(0.11, i * w)), COACH.blue);
  for (let i = 0; i < n; i++) {
    const z = cz - hh + (i + 0.5) * w;
    for (const y of [1.08, 1.24, 1.4, 1.56, 1.72]) b.box(0.03, 0.016, w - 0.2, cx, y, z, '#9aa2a8');
    // Some shutters pulled down.
    if ((i * 5 + Math.round(cz)) % 3 === 0) b.box(0.04, 0.42, w - 0.22, cx, 1.6, z, '#8f988c');
  }
  b.surface = Surf.Generic;
}

/** The end of a coach either side of the way through. */
function coachEnd(b: GeoBuilder, cx: number, cz: number, hw: number): void {
  b.surface = Surf.None;
  b.box(hw * 2, 2.33, 0.156, cx, 1.165, cz, COACH.blue);
  b.box(hw * 2 - 0.2, 1.9, 0.17, cx, 1.15, cz, COACH.cream);
  b.box(hw * 2, 0.06, 0.18, cx, 0.9, cz, '#6a5a44');
  b.surface = Surf.Generic;
}

/** A coach's seats face its middle, not the tunnel's. */
function coachInward(k: PropKit, cx: number): number {
  const W = k.level.width;
  const mid = k.level.mirror ? W / 2 - (4.5 + 8.9) / 2 : (4.5 + 8.9) / 2 - W / 2;
  return cx < mid ? Math.PI / 2 : -Math.PI / 2;
}

/** Berths along the side: the long seat, its back, the upper one let down on chains, what people left on them. */
function berth(b: GeoBuilder, w: number, d: number, seed: number): void {
  const rng = new Rng(seed + 5);
  const rexine = '#2f5f7f';
  b.surface = Surf.None;
  b.box(w * 2, 0.36, d * 1.6, 0, 0.18, -d * 0.2, '#6f7670');
  b.surface = Surf.Fabric;
  b.rbox(w * 2 - 0.04, 0.12, d * 2 - 0.06, 0, 0.43, 0, rexine, 0.04, 2);
  b.rbox(w * 2 - 0.04, 0.46, 0.08, 0, 0.78, -d + 0.06, rexine, 0.03, 2, -0.1, 0, 0);
  // The upper berth.
  b.rbox(w * 2 - 0.04, 0.09, d * 1.7, 0, 1.78, -d * 0.1, rexine, 0.03, 1);
  b.surface = Surf.None;
  b.box(w * 2 - 0.02, 0.05, 0.03, 0, 1.73, d * 0.74, '#aab0b4');
  for (const s of [-1, 1]) b.cylinder(0.008, 0.62, s * (w - 0.1), 2.06, d * 0.7, '#aab0b4', 5);
  // Partitions at both ends.
  for (const s of [-1, 1]) b.box(0.05, 1.86, d * 1.7, s * (w - 0.01), 0.95, -d * 0.12, COACH.cream);
  // Bags, a bedroll, a sheet hanging down.
  b.surface = Surf.Fabric;
  for (let i = 0; i < 3; i++) {
    const x = rng.range(-w + 0.4, w - 0.4);
    const c = pick(rng, ['#7a3a34', '#8f7a3a', '#4a5a40', '#6a4a6a', '#8a8f94']);
    if (rng.chance(0.5)) b.rbox(rng.range(0.4, 0.6), 0.26, 0.3, x, i % 2 ? 0.62 : 1.95, 0, c, 0.09, 3, 0, rng.range(-0.3, 0.3), 0);
    else b.add(new THREE.CylinderGeometry(0.13, 0.13, 0.5, 12), c, x, i % 2 ? 0.62 : 1.95, 0, 0, 0, Math.PI / 2);
  }
  if (rng.chance(0.6)) b.rbox(0.5, 0.75, 0.025, rng.range(-w + 0.5, w - 0.5), 1.42, d * 0.76, '#b9b2a0', 0.01, 1, 0.04, 0, rng.range(-0.05, 0.05));
  b.surface = Surf.Generic;
}

/** The engine at the head of the train, its nose to the way in: only what stands above the platform. */
export function locomotive(k: Pick<PropKit, 'b' | 'glow' | 'sign'>, cx: number, cz: number, hw: number, hh: number): void {
  const { b, glow } = k;
  const red = '#7f2a26';
  const cream = '#c9bd98';
  const front = cz + hh;
  b.surface = Surf.None;
  b.rbox(hw * 2, 1.5, hh * 2 - 0.4, cx, 0.75, cz - 0.2, red, 0.08, 2);
  b.rbox(hw * 2 - 0.04, 1.2, hh * 2 - 0.9, cx, 2.0, cz - 0.4, red, 0.14, 2);
  b.box(hw * 2 + 0.012, 0.26, hh * 2 - 0.6, cx, 1.36, cz - 0.3, cream);
  b.rbox(hw * 2 - 0.3, 0.22, hh * 2 - 1.2, cx, 2.68, cz - 0.4, '#5a5e60', 0.09, 2);
  // The face: two raked panes, a lamp dead centre above them, one below each side, the number.
  b.rbox(hw * 2 - 0.1, 0.9, 0.5, cx, 2.0, front - 0.4, red, 0.1, 2, -0.2, 0, 0);
  for (const s of [-1, 1]) {
    b.box(hw * 0.78, 0.6, 0.04, cx + s * hw * 0.45, 2.06, front - 0.135, '#1a2228', -0.2, 0, 0);
    b.box(hw * 0.5, 0.03, 0.03, cx + s * hw * 0.42, 1.84, front - 0.06, '#101214', -0.2, 0, s * 0.35);
    b.add(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 16), '#c2c6c8', cx + s * hw * 0.62, 0.95, front - 0.03, Math.PI / 2, 0, 0);
    b.add(new THREE.CylinderGeometry(0.13, 0.13, 0.07, 16), '#d8d2b4', cx + s * hw * 0.62, 0.95, front - 0.025, Math.PI / 2, 0, 0);
    glow.add(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 10), '#e0402c', cx + s * hw * 0.62, 0.62, front + 0.01, Math.PI / 2, 0, 0);
    // Steps and handrails by the cab doors, on both sides.
    const x = cx + s * (hw + 0.012);
    b.box(0.03, 1.9, 0.8, x, 1.35, front - 1.6, '#6a211e');
    b.box(0.034, 0.5, 0.5, x, 1.95, front - 1.6, '#1a2228');
    for (const e of [-0.48, 0.48]) b.cylinder(0.018, 1.7, x + s * 0.05, 1.3, front - 1.6 + e, '#c9b04a', 7);
    // Louvres down the side.
    for (let i = 0; i < 5; i++) {
      const z = front - 3.4 - i * 1.45;
      b.box(0.02, 0.62, 1.1, x, 2.02, z, '#4a4e50');
      for (let j = 0; j < 5; j++) b.box(0.036, 0.03, 1.06, x, 1.79 + j * 0.115, z, '#6a6e70');
    }
  }
  b.rbox(0.5, 0.26, 0.2, cx, 2.62, front - 0.5, '#3a3d40', 0.05, 1);
  glow.add(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 14), '#ffe9b8', cx, 2.62, front - 0.39, Math.PI / 2, 0, 0);
  // Its back: a walkway each side of the hatches, two cooling fans under grilles, resistor boxes,
  // the arms folded down between their insulators, and the horns over the cab.
  const top = 2.79;
  for (const s of [-1, 1]) {
    b.box(0.34, 0.03, hh * 2 - 1.7, cx + s * (hw - 0.42), top - 0.02, cz - 0.4, '#6f7476');
    for (let z = cz - hh + 1.2; z < front - 1.4; z += 0.55) b.box(0.32, 0.012, 0.05, cx + s * (hw - 0.42), top, z, '#8b9092');
    b.add(new THREE.CylinderGeometry(0.035, 0.09, 0.34, 10), '#c9b04a', cx + s * 0.34, 2.72, front - 0.85, Math.PI / 2, 0, 0);
  }
  for (const q of [0.2, 0.42]) {
    const z = front - hh * 2 * q;
    b.cylinder(0.62, 0.1, cx, top + 0.02, z, '#4a4e50', 22);
    b.cylinder(0.54, 0.012, cx, top + 0.075, z, '#17191b', 22);
    for (let i = 0; i < 6; i++) b.box(0.13, 0.012, 0.5, cx + Math.sin((i / 6) * 6.283) * 0.27, top + 0.086, z + Math.cos((i / 6) * 6.283) * 0.27, '#5c6164', 0, (i / 6) * 6.283, 0.3);
    for (const r of [0.2, 0.36, 0.52]) b.add(new THREE.TorusGeometry(r, 0.011, 5, 22), '#8b9092', cx, top + 0.11, z, Math.PI / 2, 0, 0);
  }
  for (const q of [0.56, 0.86]) {
    const z = front - hh * 2 * q;
    b.rbox(0.95, 0.2, 1.3, cx, top + 0.08, z, '#6a6e70', 0.04, 1);
    for (let i = 0; i < 9; i++) b.box(0.8, 0.02, 0.05, cx, top + 0.19, z - 0.52 + i * 0.13, '#33373a');
  }
  {
    const z = front - hh * 2 * 0.71;
    for (const x of [-0.42, 0.42]) for (const e of [-0.72, 0.72]) for (let i = 0; i < 3; i++) b.cylinder(0.075 - i * 0.008, 0.05, cx + x, top + 0.04 + i * 0.06, z + e, '#7a4636', 10);
    for (const x of [-0.42, 0.42]) {
      b.box(0.05, 0.05, 1.6, cx + x, top + 0.22, z, '#9a3028');
      b.box(0.035, 0.035, 1.35, cx + x * 0.8, top + 0.29, z, '#b0b4b6', 0, x * 0.18, 0);
    }
    for (const e of [-0.62, -0.5, 0.2]) b.box(1.5, 0.03, 0.05, cx, top + 0.33, z + e, '#b0b4b6');
  }
  // Yellow and black across the nose.
  b.box(hw * 2 - 0.16, 0.24, 0.02, cx, 0.3, front + 0.004, '#1c1c1e');
  for (let i = 0; i < 10; i++) b.box(0.13, 0.22, 0.02, cx + (i - 4.5) * (hw * 0.19), 0.3, front + 0.01, '#c99a26', 0, 0, 0.42);
  for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(0.2, 0.2, 0.24, 14), '#2a2c2e', cx + s * hw * 0.55, 0.12, front - 0.06, Math.PI / 2, 0, 0);
  k.sign({ title: '21406', bg: '#7f2a26', fg: '#e8dfc4', w: 0.8, h: 0.2, x: cx, y: 1.68, z: front + 0.006 });
  b.surface = Surf.Generic;
}

/** The roof come down: boulders, broken lining, the bars out of it. */
function rockFall(b: GeoBuilder, cx: number, cz: number, hw: number, hh: number, seed: number): void {
  const rng = new Rng(seed + 91);
  b.surface = Surf.Rock;
  const cols = ['#57524a', '#645e54', '#4c4842', '#6e675b'];
  for (let row = 0; row < 4; row++) {
    const y = row * 0.85;
    const back = -hh + 0.25 + row * 0.12;
    for (let x = -hw + 0.4; x < hw; x += rng.range(0.95, 1.35)) {
      const r = rng.range(0.62, 0.95) * (1 - row * 0.06);
      b.rock(r, cx + x + rng.range(-0.25, 0.25), y + rng.range(0.1, 0.5), cz + (row === 0 ? hh - r * 0.95 : THREE.MathUtils.lerp(hh - r, back, (row + rng.next() * 0.6) / 4)), pick(rng, cols), 0.85, rng.int(0, 999), rng.range(0, 6));
    }
  }
  // Slabs of the lining, tipped, with their bars sticking out.
  b.surface = Surf.Concrete;
  for (let i = 0; i < 5; i++) {
    const x = cx - hw * 0.8 + (i / 4) * hw * 1.6;
    const [ry, rz] = [rng.range(-0.5, 0.5), rng.range(-0.7, 0.7)];
    b.box(rng.range(1.1, 1.9), 0.3, rng.range(0.8, 1.2), x, rng.range(0.6, 1.9), cz + hh * 0.35, '#8a8880', rng.range(0.3, 0.8), ry, rz);
    for (let q = 0; q < 3; q++) b.tube([[x + q * 0.2 - 0.2, 1.4, cz + hh * 0.4], [x + q * 0.24 - 0.2, 1.9, cz + hh * 0.6], [x + q * 0.34 - 0.3, 2.05, cz + hh * 0.8]], 0.012, '#7a4a30', 0.2, 5);
  }
  b.surface = Surf.Generic;
}

/** A jet fan off the roof, lying on its side with its brackets torn. */
function fallenFan(b: GeoBuilder, cx: number, cz: number, hw: number, hh: number): void {
  const r = hw * 0.92;
  b.surface = Surf.Metal;
  b.add(new THREE.CylinderGeometry(r, r, hh * 2 - 0.1, 20, 1, true), '#8f979c', cx, r, cz, Math.PI / 2, 0, 0);
  const inner = new THREE.CylinderGeometry(r - 0.04, r - 0.04, hh * 2 - 0.1, 20, 1, true);
  inner.scale(-1, 1, 1);
  const idx = inner.index!;
  for (let i = 0; i < idx.count; i += 3) {
    const t = idx.getX(i);
    idx.setX(i, idx.getX(i + 1));
    idx.setX(i + 1, t);
  }
  inner.computeVertexNormals();
  b.add(inner, '#3a3f42', cx, r, cz, Math.PI / 2, 0, 0);
  b.surface = Surf.None;
  for (const s of [-1, 1]) {
    b.add(new THREE.TorusGeometry(r - 0.015, 0.045, 8, 22), '#c99a26', cx, r, cz + s * (hh - 0.06));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      b.box(0.14, r * 0.78, 0.02, cx + Math.sin(a) * r * 0.45, r + Math.cos(a) * r * 0.45, cz + s * (hh - 0.3), '#5f676c', 0, 0.5, -a);
    }
    b.add(new THREE.CylinderGeometry(0.12, 0.12, 0.2, 12), '#3a3f42', cx, r, cz + s * (hh - 0.3), Math.PI / 2, 0, 0);
    b.box(0.08, 0.62, 0.08, cx + 0.1, r * 2 + 0.12, cz + s * hh * 0.5, '#6a7074', s * 0.3, 0, 0.7);
  }
  b.surface = Surf.Generic;
}

/** Jute sacks of grain, stacked and slumped, one split. */
function grainSacks(b: GeoBuilder, cx: number, cz: number, hw: number, hh: number, seed: number): void {
  b.surface = Surf.Fabric;
  const rng = new Rng(seed + 3);
  const nz = Math.max(2, Math.round((hh * 2) / 0.52));
  for (let l = 0; l < 3; l++) for (let i = 0; i < 2; i++) for (let j = 0; j < nz; j++) {
    if (l === 2 && rng.chance(0.4)) continue;
    const c = pick(rng, ['#a58a5c', '#9a8054', '#ae9466']);
    b.rbox(hw * 0.98, 0.3, (hh * 2) / nz, cx + (i - 0.5) * hw * (1 - l * 0.08), 0.15 + l * 0.27, cz - hh + ((j + 0.5) * hh * 2) / nz, c, 0.12, 3, rng.range(-0.05, 0.05), rng.range(-0.06, 0.06), rng.range(-0.05, 0.05));
  }
  b.surface = Surf.Sand;
  b.add(new THREE.ConeGeometry(0.3, 0.14, 14), '#c9a860', cx + hw * 0.4, 0.07, cz - hh - 0.12);
  b.surface = Surf.Generic;
}

/** A string cot along z: turned legs, a frame of round poles, the weave, a folded quilt. */
function stringCot(b: GeoBuilder, w: number, len: number, seed: number): void {
  stringCotAt(b, 0, 0, w, len, seed);
}
function stringCotAt(b: GeoBuilder, cx: number, cz: number, w: number, len: number, seed: number): void {
  b.surface = Surf.Wood;
  const [x, z] = [w - 0.05, len - 0.05];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.lathe([[0.035, 0], [0.05, 0.12], [0.034, 0.26], [0.052, 0.42], [0.03, 0.52]], cx + sx * x, 0, cz + sz * z, '#6f3f26', 1, 10);
  for (const s of [-1, 1]) {
    b.add(new THREE.CylinderGeometry(0.032, 0.032, z * 2, 9), '#8a5a36', cx + s * x, 0.43, cz, Math.PI / 2, 0, 0);
    b.add(new THREE.CylinderGeometry(0.032, 0.032, x * 2, 9), '#8a5a36', cx, 0.43, cz + s * z, 0, 0, Math.PI / 2);
  }
  // The weave: strings crossing over a sagging sheet.
  b.surface = Surf.Fabric;
  b.box(x * 2 - 0.04, 0.012, z * 2 - 0.04, cx, 0.4, cz, '#b8a478');
  for (let i = -6; i <= 6; i++) for (const s of [-1, 1]) {
    const at = (i / 6) * (z - 0.1);
    b.box(x * 2.1, 0.012, 0.022, cx, 0.41 + s * 0.004, cz + at * 0.94, i % 2 ? '#d8c79a' : '#9c3a30', 0, s * 0.16, 0);
  }
  const c = ['#8f3a4a', '#3a5f7a', '#b07a2a'][seed % 3]!;
  b.rbox(x * 1.6, 0.13, len * 0.5, cx, 0.49, cz + len * 0.5, c, 0.055, 3, 0, 0.05, 0);
  b.rbox(x * 1.3, 0.12, 0.26, cx, 0.49, cz - z + 0.22, '#d8d0b8', 0.055, 3);
  b.surface = Surf.Generic;
}

/** A tall wooden cupboard, or in the wrestlers' hall a case of cups and shields. */
function woodenCupboard(b: GeoBuilder, glow: GeoBuilder, w: number, d: number, level: FootLevel): void {
  const dark = level.look === 'villa' ? '#4f2a1c' : '#6a4028';
  b.surface = Surf.Wood;
  b.rbox(w * 2, 2.0, d * 2 - 0.06, 0, 1.02, -0.03, dark, 0.025, 1);
  b.rbox(w * 2 + 0.08, 0.1, d * 2, 0, 2.06, -0.01, dark, 0.03, 1);
  b.rbox(w * 2 + 0.06, 0.12, d * 2, 0, 0.06, -0.01, dark, 0.03, 1);
  const f = d - 0.055;
  if (level.look === 'hall') {
    for (let s = 0; s < 3; s++) {
      b.box(w * 2 - 0.14, 0.52, 0.02, 0, 0.5 + s * 0.6, f, '#2a1a12');
      b.box(w * 2 - 0.1, 0.03, 0.1, 0, 0.24 + s * 0.6, f + 0.02, '#8a5a36');
      b.surface = Surf.None;
      for (let i = 0; i < 5; i++) {
        const x = -w + 0.24 + i * ((w * 2 - 0.48) / 4);
        if ((i + s) % 3 === 2) b.ellipsoid(0.13, 0.15, 0.02, x, 0.46 + s * 0.6, f + 0.03, '#b98a2e', 14);
        else b.lathe([[0.06, 0], [0.02, 0.06], [0.03, 0.12], [0.085, 0.2], [0.09, 0.3]], x, 0.26 + s * 0.6, f + 0.05, (i + s) % 2 ? '#c9a24a' : '#b8bec2', 1, 12);
      }
      b.surface = Surf.Wood;
    }
  } else {
    for (const s of [-1, 1]) {
      b.rbox(w - 0.08, 1.78, 0.04, s * (w / 2 - 0.01), 1.04, f + 0.02, level.look === 'villa' ? '#5f3422' : '#7a4c30', 0.012, 1);
      for (const [y, h] of [[0.5, 0.56], [1.4, 0.8]] as const) b.rbox(w - 0.3, h, 0.02, s * (w / 2 - 0.01), y, f + 0.045, dark, 0.008, 1);
      b.surface = Surf.None;
      b.ellipsoid(0.022, 0.022, 0.022, s * 0.07, 1.02, f + 0.07, '#c9a24a', 10);
      b.surface = Surf.Wood;
    }
  }
  b.surface = Surf.None;
  // On top: a brass pot, or the family's small shrine with its wick lit.
  b.lathe([[0.001, 0], [0.09, 0.02], [0.13, 0.12], [0.07, 0.22], [0.09, 0.26]], -w * 0.5, 2.11, 0, '#b98a2e', 1, 16);
  b.lathe([[0.001, 0], [0.05, 0.01], [0.07, 0.04]], w * 0.35, 2.11, 0.06, '#b98a2e', 1, 12);
  glow.ellipsoid(0.014, 0.034, 0.014, w * 0.35, 2.18, 0.06, '#ffd070', 8);
  b.surface = Surf.Generic;
}

/** An upright piano, lid up, two candles on it. */
function piano(b: GeoBuilder, glow: GeoBuilder, w: number, d: number): void {
  const c = '#3a2018';
  b.surface = Surf.Wood;
  b.rbox(w * 2, 1.2, d * 0.95, 0, 0.6, -d * 0.5, c, 0.03, 2);
  b.rbox(w * 2 + 0.06, 0.05, d * 1.05, 0, 1.22, -d * 0.48, '#472a1e', 0.02, 1);
  b.rbox(w * 2, 0.16, d * 0.95, 0, 0.66, d * 0.42, c, 0.03, 1);
  for (const s of [-1, 1]) b.lathe([[0.05, 0], [0.035, 0.1], [0.055, 0.35], [0.04, 0.6]], s * (w - 0.08), 0, d * 0.72, c, 1, 12);
  b.surface = Surf.None;
  b.box(w * 2 - 0.2, 0.02, 0.2, 0, 0.75, d * 0.5, '#d8d0ba');
  for (let i = 0; i < 24; i++) if (![2, 6, 9, 13, 16, 20].includes(i)) b.box(0.03, 0.02, 0.12, -w + 0.16 + i * ((w * 2 - 0.32) / 23), 0.768, d * 0.44, '#141210');
  b.box(0.5, 0.34, 0.02, 0, 1.0, d * 0.04, '#d8cfb4', -0.16, 0, 0);
  for (const s of [-1, 1]) {
    b.cylinder(0.02, 0.18, s * w * 0.7, 1.33, -d * 0.4, '#e8e0c8', 9);
    glow.ellipsoid(0.013, 0.032, 0.013, s * w * 0.7, 1.45, -d * 0.4, '#ffd070', 8);
  }
  b.surface = Surf.Generic;
}

/** A cane sofa with flat cushions. */
function caneSofa(b: GeoBuilder, w: number, d: number): void {
  const cane = '#a5763f';
  b.surface = Surf.Wood;
  for (const s of [-1, 1]) {
    b.tube([[s * (w - 0.04), 0, d - 0.06], [s * (w - 0.04), 0.58, d - 0.06], [s * (w - 0.04), 0.62, 0], [s * (w - 0.04), 0.66, -d + 0.1]], 0.026, cane, 0.2, 8);
    b.cylinder(0.026, 0.95, s * (w - 0.04), 0.47, -d + 0.08, cane, 8);
    for (let i = 0; i < 5; i++) b.cylinder(0.009, 0.3, s * (w - 0.04), 0.46, -d + 0.2 + i * (d * 0.34), cane, 5);
  }
  b.box(w * 2 - 0.08, 0.06, d * 2 - 0.1, 0, 0.3, 0, cane);
  for (const y of [0.55, 0.92]) b.add(new THREE.CylinderGeometry(0.024, 0.024, w * 2 - 0.06, 8), cane, 0, y, -d + 0.08, 0, 0, Math.PI / 2);
  for (let i = 0; i < 12; i++) b.cylinder(0.008, 0.4, -w + 0.12 + i * ((w * 2 - 0.24) / 11), 0.73, -d + 0.08, cane, 5);
  b.surface = Surf.Fabric;
  const n = Math.max(2, Math.round(w * 2));
  const each = (w * 2 - 0.16) / n;
  for (let i = 0; i < n; i++) {
    const x = -w + 0.08 + each * (i + 0.5);
    b.rbox(each - 0.03, 0.13, d * 2 - 0.22, x, 0.39, 0.04, '#3f6a5a', 0.05, 2);
    b.rbox(each - 0.05, 0.4, 0.13, x, 0.64, -d + 0.2, '#4a7867', 0.055, 2, -0.18, 0, 0);
  }
  b.rbox(0.36, 0.34, 0.12, -w * 0.6, 0.6, -d + 0.36, '#c07a3a', 0.055, 3, -0.3, 0.2, 0.1);
  b.surface = Surf.Generic;
}

/** What the wrestlers train with: stone maces against a rail, ring stones, a pair of clubs. */
export function stoneWeights(b: GeoBuilder, w: number, d: number): void {
  b.surface = Surf.Wood;
  for (const s of [-1, 1]) b.box(0.07, 0.8, 0.07, s * (w - 0.1), 0.4, -d + 0.1, '#6a4028');
  b.box(w * 2 - 0.1, 0.07, 0.07, 0, 0.78, -d + 0.1, '#7a4c30');
  const n = Math.round(w * 2.2);
  for (let i = 0; i < n; i++) {
    const x = -w + 0.3 + i * ((w * 2 - 0.6) / Math.max(1, n - 1));
    if (i % 3 === 2) {
      // A ring stone lying flat.
      b.surface = Surf.Rock;
      b.add(new THREE.TorusGeometry(0.17, 0.085, 10, 18), '#7f7a70', x, 0.09, d * 0.1, Math.PI / 2, 0, 0);
      continue;
    }
    b.surface = Surf.Wood;
    b.add(new THREE.CylinderGeometry(0.02, 0.024, 1.15, 8), '#a8804a', x, 0.72, -d * 0.35, -0.26, 0, 0);
    b.surface = Surf.Rock;
    b.ellipsoid(0.17 + (i % 2) * 0.03, 0.17 + (i % 2) * 0.03, 0.17 + (i % 2) * 0.03, x, 0.19, -d * 0.35 + 0.15, i % 2 ? '#6a665e' : '#7a756b', 14);
  }
  b.surface = Surf.Generic;
}

/** A haystack round its pole. */
export function haystack(b: GeoBuilder, cx: number, cz: number, hw: number, hh: number, seed: number): void {
  b.surface = Surf.Grass;
  const cols = ['#a8894a', '#9c7d42', '#b59654'];
  b.lathe([[hw * 0.92, 0], [hw, 0.5], [hw * 0.94, 1.1], [hw * 0.66, 1.75], [hw * 0.28, 2.3], [0.05, 2.6]], cx, 0, cz, cols[0]!, hh / hw, 18);
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4 + seed;
    const y = 0.1 + ((i * 0.37) % 1) * 1.9;
    const r = hw * (y < 1.1 ? 0.98 : 0.98 - (y - 1.1) * 0.46);
    b.box(0.03, 0.4, 0.03, cx + Math.sin(a) * r, y, cz + Math.cos(a) * r * (hh / hw), cols[i % 3]!, Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35);
  }
  b.surface = Surf.Wood;
  b.cylinder(0.03, 0.7, cx, 2.8, cz, '#6a4a30', 6);
  b.surface = Surf.Generic;
}

/** The well: a ring of dressed stone, two posts, a pulley, the bucket left on the edge. */
export function well(b: GeoBuilder, cx: number, cz: number, r: number): void {
  b.surface = Surf.Rock;
  for (let row = 0; row < 3; row++) for (let i = 0; i < 12; i++) {
    const a = ((i + (row % 2) * 0.5) / 12) * Math.PI * 2;
    b.rbox(r * 0.5, 0.25, 0.22, cx + Math.sin(a) * (r - 0.11), 0.13 + row * 0.25, cz + Math.cos(a) * (r - 0.11), ['#7a7468', '#6c675c', '#857e70'][(i + row) % 3]!, 0.035, 1, 0, a, 0);
  }
  b.surface = Surf.None;
  b.cylinder(r - 0.2, 0.02, cx, 0.42, cz, '#0c1216', 20);
  b.surface = Surf.Wood;
  for (const s of [-1, 1]) b.cylinder(0.05, 1.9, cx + s * (r - 0.1), 0.95, cz, '#6a4a30', 8);
  b.add(new THREE.CylinderGeometry(0.045, 0.045, r * 2 + 0.1, 8), '#6a4a30', cx, 1.86, cz, 0, 0, Math.PI / 2);
  b.add(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 14), '#4a3626', cx, 1.72, cz, 0, 0, Math.PI / 2);
  b.surface = Surf.Fabric;
  b.cylinder(0.012, 1.3, cx + 0.12, 1.05, cz, '#b8a070', 5);
  b.surface = Surf.None;
  b.cylinder(0.12, 0.24, cx - r * 0.5, 0.9, cz + r * 0.72, '#8f979c', 14, 0.15);
  b.surface = Surf.Generic;
}

/** A bullock cart with its shafts on the ground, a load of cane on it. */
export function bullockCart(b: GeoBuilder, cx: number, cz: number, hw: number, hh: number): void {
  b.surface = Surf.Wood;
  const back = cz - hh * 0.35;
  b.box(hw * 1.3, 0.08, hh * 1.2, cx, 0.86, back, '#7a5636');
  for (const s of [-1, 1]) {
    b.box(0.07, 0.36, hh * 1.2, cx + s * hw * 0.64, 1.06, back, '#6a4a30');
    b.tube([[cx + s * hw * 0.5, 0.82, back + hh * 0.5], [cx + s * 0.3, 0.45, cz + hh * 0.6], [cx + s * 0.12, 0.08, cz + hh - 0.05]], 0.045, '#7a5636', 0, 8);
    // Spoked wheels with an iron tyre.
    const x = cx + s * (hw - 0.09);
    b.add(new THREE.TorusGeometry(0.62, 0.05, 8, 24), '#4a3626', x, 0.67, back, 0, Math.PI / 2, 0);
    b.add(new THREE.TorusGeometry(0.665, 0.018, 6, 24), '#3a3d40', x, 0.67, back, 0, Math.PI / 2, 0);
    b.add(new THREE.CylinderGeometry(0.1, 0.1, 0.18, 12), '#5a3f2a', x, 0.67, back, 0, 0, Math.PI / 2);
    for (let i = 0; i < 5; i++) b.box(0.045, 1.2, 0.06, x, 0.67, back, '#6a4a30', (i / 5) * Math.PI, 0, 0);
  }
  b.surface = Surf.Leaf;
  for (let i = 0; i < 16; i++) b.add(new THREE.CylinderGeometry(0.03, 0.035, hh * 1.5, 6), i % 3 ? '#7d8a45' : '#94864a', cx + ((i % 6) - 2.5) * hw * 0.2, 0.96 + Math.floor(i / 6) * 0.1, back + ((i * 7) % 5 - 2) * 0.05, Math.PI / 2, 0, ((i * 3) % 5 - 2) * 0.02);
  b.surface = Surf.Generic;
}

/** A stretcher on wheels, its sheet dragged half off. */
function stretcher(b: GeoBuilder, cx: number, cz: number, hw: number, hh: number, seed: number): void {
  b.surface = Surf.None;
  for (const sx of [-1, 1]) {
    b.box(0.03, 0.03, hh * 2 - 0.1, cx + sx * (hw - 0.05), 0.78, cz, '#b8bec2');
    b.add(new THREE.CylinderGeometry(0.013, 0.013, hh * 1.5, 7), '#b8bec2', cx + sx * (hw - 0.03), 0.98, cz, Math.PI / 2, 0, 0);
    for (const sz of [-1, 1]) {
      b.cylinder(0.015, 0.7, cx + sx * (hw - 0.07), 0.44, cz + sz * (hh - 0.25), '#9aa0a4', 7);
      b.add(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 12), '#23262a', cx + sx * (hw - 0.07), 0.075, cz + sz * (hh - 0.25), 0, 0, Math.PI / 2);
    }
  }
  b.box(hw * 1.6, 0.02, hh * 1.5, cx, 0.24, cz, '#9aa0a4');
  b.surface = Surf.Fabric;
  b.rbox(hw * 2 - 0.12, 0.09, hh * 2 - 0.16, cx, 0.84, cz, '#2f4a44', 0.035, 2);
  const s = seed % 2 ? 1 : -1;
  b.rbox(hw * 1.3, 0.03, hh * 1.2, cx + s * 0.1, 0.9, cz + 0.1, '#cfd0c6', 0.012, 1, 0, s * 0.12, 0);
  b.rbox(0.025, 0.7, hh * 0.9, cx + s * (hw + 0.005), 0.56, cz + 0.16, '#cfd0c6', 0.01, 1, 0, s * 0.05, s * 0.04);
  b.surface = Surf.Generic;
}

/** A luggage barrow piled with trunks and cases. */
function barrow(b: GeoBuilder, cx: number, cz: number, hw: number, hh: number, seed: number): void {
  const rng = new Rng(seed + 17);
  b.surface = Surf.Wood;
  b.box(hw * 2, 0.07, hh * 2 - 0.2, cx, 0.42, cz, '#7a5636');
  b.surface = Surf.None;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 14), '#2a2c2e', cx + sx * (hw - 0.06), 0.19, cz + sz * (hh - 0.4), 0, 0, Math.PI / 2);
  b.tube([[cx - hw + 0.08, 0.45, cz + hh - 0.1], [cx - hw + 0.1, 1.0, cz + hh], [cx + hw - 0.1, 1.0, cz + hh], [cx + hw - 0.08, 0.45, cz + hh - 0.1]], 0.02, '#8f2a22', 0.1, 7);
  let y = 0.46;
  for (let i = 0; i < 4; i++) {
    const h = rng.range(0.2, 0.34);
    const c = pick(rng, ['#6a3a2a', '#3a4a6a', '#5a5e4a', '#8a6a3a', '#7a2f3a']);
    b.rbox(hw * rng.range(1.2, 1.7), h, hh * rng.range(0.7, 1), cx + rng.range(-0.05, 0.05), y + h / 2, cz + (i % 2 ? 0.2 : -0.15) * hh, c, 0.03, 1, 0, rng.range(-0.2, 0.2), 0);
    y += i % 2 ? h : 0;
  }
  b.surface = Surf.Generic;
}

/** A newborn's cot: a clear tray on a trolley, a small blanket, a card with a name on it. */
function cradle(b: GeoBuilder, glow: GeoBuilder, cx: number, cz: number, hw: number, hh: number, seed: number): void {
  b.surface = Surf.None;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.cylinder(0.014, 0.72, cx + sx * (hw - 0.05), 0.4, cz + sz * (hh - 0.05), '#cdd3cc', 7);
    b.ellipsoid(0.035, 0.035, 0.035, cx + sx * (hw - 0.05), 0.035, cz + sz * (hh - 0.05), '#23262a', 8);
  }
  b.box(hw * 2 - 0.08, 0.02, hh * 2 - 0.08, cx, 0.34, cz, '#cdd3cc');
  b.rbox(hw * 2, 0.05, hh * 2, cx, 0.77, cz, '#d8e4e2', 0.02, 1);
  for (const s of [-1, 1]) {
    b.box(hw * 2, 0.22, 0.02, cx, 0.89, cz + s * (hh - 0.01), '#b8d0d0');
    b.box(0.02, 0.22, hh * 2, cx + s * (hw - 0.01), 0.89, cz, '#b8d0d0');
  }
  b.surface = Surf.Fabric;
  const c = ['#e0b0b8', '#a8c4dc', '#e0d4a0', '#b4d4b0'][seed % 4]!;
  b.rbox(hw * 1.7, 0.08, hh * 1.7, cx, 0.83, cz, '#eceae0', 0.035, 2);
  b.rbox(hw * 1.1, 0.09, hh * 1.5, cx + hw * 0.2, 0.89, cz, c, 0.04, 3, 0, 0.1, 0);
  b.surface = Surf.None;
  b.box(0.18, 0.12, 0.01, cx, 0.9, cz + hh + 0.006, '#f2ecdc');
  b.box(0.1, 0.05, 0.012, cx, 0.9, cz + hh + 0.008, c);
  // The warm lamp over it.
  b.tube([[cx - hw, 0.8, cz - hh], [cx - hw, 1.7, cz - hh], [cx - hw * 0.4, 1.86, cz - hh * 0.4], [cx, 1.82, cz]], 0.014, '#cdd3cc', 0.15, 6);
  b.rbox(0.42, 0.07, 0.18, cx, 1.79, cz, '#d8dcd2', 0.03, 1);
  glow.box(0.34, 0.012, 0.1, cx, 1.75, cz, seed % 3 ? '#ff9a50' : '#5a3a28');
  b.surface = Surf.Generic;
}

/** A post of the house, with a carved bracket under the beam. */
function post(b: GeoBuilder, cx: number, cz: number, hw: number, level: FootLevel): void {
  b.surface = level.look === 'villa' ? Surf.None : Surf.Wood;
  const c = level.look === 'villa' ? '#d8d0b8' : level.look === 'hall' ? '#6f3a24' : '#5f4028';
  b.rbox(hw * 2, 2.62, hw * 2, cx, 1.31, cz, c, 0.03, 1);
  b.rbox(hw * 2 + 0.1, 0.22, hw * 2 + 0.1, cx, 0.11, cz, '#6c675c', 0.03, 1);
  b.surface = Surf.Wood;
  for (const s of [-1, 1]) b.box(0.42, 0.09, hw * 1.4, cx + s * 0.28, 2.42, cz, c, 0, 0, s * 0.55);
  b.surface = Surf.Generic;
}

/** Steel chairs joined in a row, or a plain wooden bench where there is no steel. */
function waitingChairs(b: GeoBuilder, w: number, d: number, level: FootLevel, seed: number): void {
  if (level.layout === 'house') {
    b.surface = Surf.Wood;
    b.rbox(w * 2, 0.07, d * 2 - 0.1, 0, 0.44, 0, '#7a4c30', 0.02, 1);
    for (const x of [-w + 0.2, 0, w - 0.2]) b.box(0.08, 0.42, d * 1.5, x, 0.21, 0, '#5f3a24');
    b.surface = Surf.Fabric;
    b.rbox(0.5, 0.05, d * 1.4, -w * 0.4, 0.5, 0, '#c0a070', 0.02, 1, 0, 0.1, 0);
    b.surface = Surf.Generic;
    return;
  }
  b.surface = Surf.None;
  const n = Math.max(2, Math.round((w * 2) / 0.6));
  const each = (w * 2) / n;
  b.box(w * 2 - 0.1, 0.05, 0.05, 0, 0.38, -0.05, '#5a6064');
  for (const s of [-1, 1]) {
    b.box(0.05, 0.38, 0.05, s * (w - 0.3), 0.19, -0.05, '#5a6064');
    b.box(0.05, 0.03, d * 1.7, s * (w - 0.3), 0.02, 0, '#5a6064');
  }
  for (let i = 0; i < n; i++) {
    const x = -w + each * (i + 0.5);
    const c = level.layout === 'tunnel' ? '#8a5a2a' : '#7f979a';
    b.rbox(each - 0.07, 0.035, d * 1.3, x, 0.44, 0.05, c, 0.015, 1, -0.06, 0, 0);
    b.rbox(each - 0.07, 0.44, 0.035, x, 0.7, -d + 0.16, c, 0.015, 1, -0.2, 0, 0);
    if ((i + seed) % 4 === 1) {
      b.surface = Surf.Fabric;
      b.rbox(0.34, 0.24, 0.24, x, 0.59, 0.04, ['#8f3a3a', '#5a6a40', '#4a5a7a'][i % 3]!, 0.08, 3, 0, 0.3, 0);
      b.surface = Surf.None;
    }
  }
  b.surface = Surf.Generic;
}

/**
 * The white lorry with the siren on its roof, its back to the way in: both doors folded round against
 * its sides, a cold light inside over racks of grey cases, and no name on it anywhere but a number.
 */
function whiteLorry(k: PropKit, cx: number, cz: number, hw: number, hh: number): void {
  const { b, glow } = k;
  const was = b.surface;
  b.surface = Surf.None;
  const white = '#dfe3e2';
  const pale = '#c3c9c9';
  const w = hw - 0.16;
  const back = cz + hh;
  const nose = cz - hh;
  const cabL = 1.9;
  const boxL = hh * 2 - cabL - 0.25;
  const mid = back - boxL / 2;
  const [floor, top] = [1.02, 3.1];
  // The frame under it all, a battery case, a tank, the step at the back and its lamps.
  for (const s of [-1, 1]) b.box(0.12, 0.2, hh * 2 - 0.5, cx + s * 0.5, 0.78, cz, '#24272b');
  b.rbox(0.42, 0.4, 1.0, cx - w + 0.26, 0.66, mid + 0.7, '#3a3f44', 0.05, 2);
  b.box(w * 2 - 0.2, 0.09, 0.26, cx, 0.56, back - 0.14, '#33383d');
  for (const s of [-1, 1]) {
    b.box(0.08, 0.36, 0.06, cx + s * (w - 0.34), 0.74, back - 0.16, '#24272b');
    b.rbox(0.32, 0.12, 0.05, cx + s * (w - 0.22), 0.86, back + 0.005, '#7f1d18', 0.02, 1);
  }
  // The box: floor, roof, two sides, the wall behind the cab, a dark lining.
  b.box(w * 2, 0.12, boxL, cx, floor - 0.06, mid, '#6a7074');
  b.rbox(w * 2, 0.12, boxL, cx, top, mid, white, 0.05, 2);
  for (const s of [-1, 1]) {
    b.box(0.07, top - floor, boxL, cx + s * (w - 0.035), (top + floor) / 2, mid, white);
    b.box(0.012, top - floor - 0.1, boxL - 0.1, cx + s * (w - 0.08), (top + floor) / 2, mid, '#98a3a6');
    // A blue line down each side, rub rails, the doors folded right round on their hinges.
    b.box(0.014, 0.16, boxL - 0.1, cx + s * (w + 0.004), 1.72, mid, '#2c5f8f');
    b.box(0.03, 0.07, boxL, cx + s * w, floor + 0.05, mid, pale);
    b.rbox(0.05, top - floor - 0.12, w - 0.06, cx + s * (w + 0.05), (top + floor) / 2, back - (w - 0.06) / 2 - 0.03, pale, 0.02, 1);
    b.cylinder(0.014, top - floor - 0.3, cx + s * (w + 0.09), (top + floor) / 2, back - w + 0.2, '#7c8488', 8);
    for (const y of [floor + 0.3, (top + floor) / 2, top - 0.3]) b.box(0.07, 0.09, 0.07, cx + s * (w + 0.02), y, back - 0.02, '#7c8488');
    // The frame of the opening.
    b.box(0.09, top - floor, 0.06, cx + s * (w - 0.045), (top + floor) / 2, back - 0.02, pale);
  }
  b.box(w * 2, 0.14, 0.07, cx, top - 0.05, back - 0.02, pale);
  b.box(w * 2 - 0.1, top - floor, 0.06, cx, (top + floor) / 2, back - boxL + 0.05, '#8d989b');
  // Inside: a rack down each side, grey cases with a pale label on them, some gone, a tube of cold light.
  for (const s of [-1, 1]) for (let j = 0; j < 3; j++) {
    const y = floor + 0.12 + j * 0.62;
    b.box(0.5, 0.03, boxL - 0.5, cx + s * (w - 0.36), y, mid - 0.1, '#5a6266');
    for (let i = 0; i < 6; i++) {
      if ((i * 5 + j * 3 + (s > 0 ? 1 : 0)) % 7 === 0) continue;
      const z = back - 0.62 - i * 0.82;
      b.rbox(0.42, 0.42, 0.66, cx + s * (w - 0.36), y + 0.23, z, (i + j) % 3 ? '#b9c2c4' : '#aab5b8', 0.04, 1);
      b.box(0.012, 0.13, 0.2, cx + s * (w - 0.145 - 0.43), y + 0.24, z, '#2c5f8f');
    }
  }
  glow.box(0.09, 0.03, boxL - 0.9, cx, top - 0.09, mid, '#dff1ff');
  k.sign({ title: 'STATION 3', bg: white, fg: '#2c5f8f', w: 0.86, h: 0.2, x: cx, y: 0.915 + 0.03, z: back + 0.012 });
  // The cab, the other way: a rounded nose, one broad windscreen, side glass, lamps, mirrors.
  const cab = nose + cabL / 2;
  b.rbox(w * 2 - 0.06, 1.72, cabL, cx, 1.56, cab, white, 0.2, 4);
  b.rbox(w * 2 - 0.02, 0.26, 0.3, cx, 0.7, nose + 0.12, '#3a3f44', 0.07, 2);
  b.rbox(w * 2 - 0.36, 0.72, 0.05, cx, 1.86, nose + 0.012, '#1b2730', 0.02, 1);
  for (const s of [-1, 1]) {
    b.rbox(0.05, 0.6, 0.92, cx + s * (w - 0.042), 1.88, cab - 0.2, '#1b2730', 0.02, 1);
    b.rbox(0.34, 0.17, 0.05, cx + s * (w - 0.34), 1.05, nose + 0.012, '#d9dccf', 0.02, 1);
    b.box(0.09, 0.04, 0.04, cx + s * (w + 0.02), 2.1, nose + 0.2, '#24272b');
    b.rbox(0.05, 0.32, 0.17, cx + s * (w + 0.09), 1.98, nose + 0.2, '#24272b', 0.02, 1);
  }
  // On the roof: a mast with four horns, and the lamp that turns under them.
  const m = back - 1.5;
  b.box(0.6, 0.06, 0.6, cx, top + 0.09, m, '#5a6266');
  b.cylinder(0.05, 1.0, cx, top + 0.6, m, '#7c8488', 10);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const [sx, sz] = [Math.sin(a), Math.cos(a)];
    const horn = new THREE.CylinderGeometry(0.26, 0.06, 0.46, 18, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.36).rotateY(a);
    b.add(horn, '#c3392c', cx, top + 0.95, m);
    b.add(new THREE.CylinderGeometry(0.24, 0.05, 0.42, 18, 1, true).scale(-1, 1, 1).rotateX(Math.PI / 2).translate(0, 0, 0.36).rotateY(a), '#3a1512', cx, top + 0.95, m);
    b.add(new THREE.SphereGeometry(0.075, 10, 8), '#8f2a20', cx + sx * 0.12, top + 0.95, m + sz * 0.12);
  }
  glow.add(new THREE.SphereGeometry(0.13, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.3, 1), '#ff5a3a', cx, top + 1.14, m);
  // Wheels: one axle under the cab, twins at the back, mudguards over them.
  for (const [z, r] of [[nose + 0.95, 0.46], [back - 1.55, 0.46]] as const) for (const s of [-1, 1]) {
    richWheel(b, cx + s * (w - 0.17), r, z, r, 0.3, { side: s as 1 | -1, fixed: true, style: 'steel', rim: '#b9bfc2', lite: true });
    b.rbox(0.36, 0.05, 1.12, cx + s * (w - 0.18), r * 2 + 0.03, z, '#24272b', 0.02, 1);
  }
  b.surface = was;
}

/** Where they sat and watched: a folding table, two screens still on, three chairs, three cups. */
function watchersTable(b: GeoBuilder, glow: GeoBuilder, cx: number, cz: number, hw: number, hh: number): void {
  const was = b.surface;
  b.surface = Surf.None;
  const z = cz + hh - 0.36;
  b.rbox(hw * 2 - 0.1, 0.04, 0.66, cx, 0.74, z, '#c9cfcf', 0.015, 1);
  for (const s of [-1, 1]) for (const e of [-1, 1]) b.tube([[cx + s * (hw - 0.25), 0.72, z + e * 0.26], [cx + s * (hw - 0.4), 0.02, z - e * 0.26]], 0.016, '#6a7074', 0, 6);
  // Two screens in hard cases, their light on the chairs: a map of a fence, a row of numbers.
  for (const [x, a] of [[-0.72, 0.2], [0.1, -0.1]] as const) {
    b.rbox(0.56, 0.07, 0.38, cx + x, 0.795, z + 0.02, '#2b3136', 0.02, 1, 0, a, 0);
    b.rbox(0.56, 0.38, 0.04, cx + x + Math.sin(a) * 0.2, 0.99, z + 0.24, '#2b3136', 0.02, 1, -0.16, a, 0);
    glow.box(0.48, 0.3, 0.006, cx + x + Math.sin(a) * 0.17, 0.99, z + 0.212, '#4f93a8', -0.16, a, 0);
    for (let i = 0; i < 4; i++) glow.box(0.07 + ((i * 3) % 4) * 0.07, 0.016, 0.007, cx + x - 0.08 + Math.sin(a) * 0.17, 0.9 + i * 0.058, z + 0.206, i === 2 ? '#ff7a5a' : '#cfeef6', -0.16, a, 0);
  }
  // A flask, three steel cups, glasses on a strap, a clipboard.
  b.cylinder(0.055, 0.28, cx + 0.62, 0.9, z - 0.06, '#3f6b5a', 14);
  b.cylinder(0.045, 0.06, cx + 0.62, 1.07, z - 0.06, '#c9ced2', 14);
  for (const x of [-1.16, -0.32, 0.84]) {
    b.add(new THREE.CylinderGeometry(0.04, 0.032, 0.085, 14, 1, true), '#c9ced2', cx + x, 0.803, z - 0.2);
    b.add(new THREE.CircleGeometry(0.036, 14).rotateX(-Math.PI / 2), '#8a5a34', cx + x, 0.83, z - 0.2);
  }
  b.surface = Surf.Generic;
  for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(0.035, 0.045, 0.17, 12).rotateX(Math.PI / 2), '#1c1e22', cx + 1.12 + s * 0.045, 0.805, z + 0.04);
  b.box(0.22, 0.015, 0.31, cx + 0.52, 0.768, z + 0.16, '#6f4f2f', 0, 0.3, 0);
  b.box(0.2, 0.006, 0.28, cx + 0.52, 0.779, z + 0.16, '#e4e0d2', 0, 0.3, 0);
  // The chairs, one pushed back in a hurry.
  for (const [x, back, turn] of [[-1.05, 0.02, 0.1], [-0.1, 0, -0.06], [0.92, -0.1, 0.42]] as const) {
    const q = new GeoBuilder();
    q.surface = Surf.None;
    for (const s of [-1, 1]) {
      q.tube([[s * 0.22, 0.02, 0.2], [s * 0.22, 0.44, -0.12], [s * 0.22, 0.86, -0.2]], 0.013, '#5a6266', 0.4, 6);
      q.tube([[s * 0.2, 0.02, -0.2], [s * 0.2, 0.43, 0.18]], 0.013, '#5a6266', 0, 6);
    }
    q.surface = Surf.Fabric;
    q.rbox(0.44, 0.03, 0.4, 0, 0.445, 0.02, '#2c4a5f', 0.012, 1);
    q.rbox(0.44, 0.24, 0.025, 0, 0.74, -0.18, '#2c4a5f', 0.012, 1, -0.12);
    const g = q.build();
    b.addBuilt(g, new THREE.Matrix4().makeRotationY(turn).setPosition(cx + x, 0, cz - hh + 0.32 + back));
    g.dispose();
  }
  b.surface = was;
}
