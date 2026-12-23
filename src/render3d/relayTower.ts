import * as THREE from 'three';
import { around, deckHalf, DECKS, DISH, GAP, LADDERS, TOP, towerHalf } from '../systems/climb';
import { GeoBuilder } from './geo';
import { Surf } from './surfaces';

type P3 = readonly [number, number, number];
const RED = '#b9482f';
const WHITE = '#dcd9cf';
const STEEL = '#8d9298';
const WORN = '#6f655c';

/** How far the rungs stand out from the tower's face, and Raj from the rungs. */
export const LADDER_OUT = 0.34;
export const RUNG = 0.3;

function strut(b: GeoBuilder, a: P3, c: P3, r: number, colour: string, sides = 5): void {
  b.tube([a, c], r, colour, 0, sides);
}

const corner = (y: number, i: number): P3 => {
  const w = towerHalf(y);
  return [i === 0 || i === 3 ? -w : w, y, i < 2 ? w : -w];
};

/** The place `out` metres off the tower's face, round it at u. */
export function offFace(u: number, y: number, out: number): THREE.Vector3 {
  const p = around(u, towerHalf(y) + out);
  return new THREE.Vector3(p.x, y, p.z);
}

/**
 * The old relay tower: four legs and their bracing in worn red and white, a ladder on each side in
 * turn, decks of steel planks with a rail, a mast on top with drums that have been deaf for years.
 * `far`: the same tower in a few hundred faces, for the skyline of the camp.
 */
export function relayTower(b: GeoBuilder, far = false): void {
  b.surface = Surf.None;
  const bays: number[] = [0];
  // Each bay about as tall as the tower is wide there.
  while (bays[bays.length - 1]! < TOP - 1.4) bays.push(Math.min(TOP, bays[bays.length - 1]! + Math.max(far ? 5.5 : 2.9, towerHalf(bays[bays.length - 1]!) * (far ? 2 : 1.25))));
  if (TOP - bays[bays.length - 1]! > 0.01) bays[bays.length - 1] = TOP;
  bays.forEach((y0, s) => {
    const y1 = bays[s + 1];
    if (y1 === undefined) return;
    const paint = Math.floor((y0 / TOP) * 7) % 2 ? WHITE : RED;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      strut(b, corner(y0, i), corner(y1, i), 0.16 - 0.08 * (y0 / TOP), paint, far ? 4 : 6);
      strut(b, corner(y1, i), corner(y1, j), 0.055, paint, 4);
      strut(b, corner(y0, i), corner(y1, j), 0.045, paint, 4);
      if (!far || s % 2) strut(b, corner(y0, j), corner(y1, i), 0.045, paint, 4);
    }
  });
  // The mast.
  strut(b, [0, TOP - 2, 0], [0, TOP + 15, 0], 0.13, RED, 7);
  for (let i = 0; i < 4; i++) strut(b, corner(TOP, i), [0, TOP + 6, 0], 0.05, WHITE, 4);
  if (far) {
    b.surface = Surf.Generic;
    return;
  }
  for (const [y, w, turn] of [[TOP + 9.4, 2.2, 0.3], [TOP + 11, 1.8, 0.3], [TOP + 12.5, 1.3, 1.6]] as const) strut(b, [-Math.cos(turn) * w * 0.5, y, Math.sin(turn) * w * 0.5], [Math.cos(turn) * w * 0.5, y, -Math.sin(turn) * w * 0.5], 0.03, STEEL, 5);
  // Feet: blocks of concrete the grass has grown over.
  b.surface = Surf.Concrete;
  for (let i = 0; i < 4; i++) {
    const [x, , z] = corner(0, i);
    b.rbox(1.7, 0.9, 1.7, x, 0.1, z, '#9a948a', 0.08, 1);
  }
  b.surface = Surf.None;

  // Ladders, each up a side of its own, with a cable for the harness beside it.
  LADDERS.forEach((u, i) => {
    const [y0, y1] = [DECKS[i]!, DECKS[i + 1]!];
    const at = (y: number, side: number, out = LADDER_OUT): P3 => {
      const p = around(u, towerHalf(y) + out);
      return [p.x + Math.cos(p.yaw) * side, y, p.z - Math.sin(p.yaw) * side];
    };
    const steps = 6;
    for (const s of [-0.24, 0.24]) {
      const rail: P3[] = [];
      for (let k = 0; k <= steps; k++) rail.push(at(y0 + ((y1 + 1.05 - y0) * k) / steps, s));
      for (let k = 0; k < steps; k++) strut(b, rail[k]!, rail[k + 1]!, 0.028, STEEL, 5);
    }
    for (let y = Math.ceil((y0 + 0.2) / RUNG) * RUNG; y < y1 + 0.9; y += RUNG) strut(b, at(y, -0.24), at(y, 0.24), 0.016, WORN, 5);
    for (let y = y0 + 1.6; y < y1; y += 3.2) for (const s of [-0.24, 0.24]) strut(b, at(y, s), at(y, s, -0.05), 0.02, STEEL, 4);
    strut(b, at(y0 + 0.2, 0.42), at(y1 + 1.4, 0.42), 0.008, '#c8ccd0', 4);
  });

  for (let i = 1; i < DECKS.length; i++) deck(b, i);
}

/** A walkway of steel planks round the tower, its brackets and its rail. */
function deck(b: GeoBuilder, i: number): void {
  const y = DECKS[i]!;
  const mid = deckHalf(i);
  const inner = mid - 0.5;
  const rim = mid + 0.5;
  // The way up comes through a hole; the ladder below stands clear of the planks.
  const hole = LADDERS[i - 1]!;
  const missing = (u: number): boolean => (i === GAP.deck && near(u, (GAP.from + GAP.to) / 2) < (GAP.to - GAP.from) / 2) || near(u, hole) * 2 * mid < 0.42;
  for (let side = 0; side < 4; side++) {
    const yaw = (side * Math.PI) / 2;
    const n = Math.round((2 * mid) / 0.31);
    for (let k = 0; k < n; k++) {
      const u = side - 0.5 + (k + 0.5) / n;
      if (missing(u)) continue;
      const p = around(u, mid);
      const wide = (2 * mid) / n - 0.035;
      const old = ((k * 7 + side * 5 + i * 3) % 11) / 11;
      b.box(wide, 0.05, 1, p.x, y - 0.03 - (old > 0.85 ? 0.02 : 0), p.z, old > 0.7 ? '#7c5a44' : old > 0.4 ? '#7d8186' : '#6c7075', 0, yaw, 0);
    }
    // The corner the planks leave open.
    const c = around(side + 0.4999, mid);
    b.box(1, 0.05, 1, c.x, y - 0.034, c.z, '#6c7075');
    // Beams under it, and the brackets back to the legs.
    for (const h of [inner + 0.08, rim - 0.08]) {
      const [p, q] = [around(side - 0.4999, h), around(side + 0.4999, h)];
      strut(b, [p.x, y - 0.11, p.z], [q.x, y - 0.11, q.z], 0.045, RED, 4);
    }
    for (const a of [-0.36, 0.36]) {
      const [p, q] = [around(side + a, rim - 0.1), around(side + a * 0.94, towerHalf(y - 1.2))];
      strut(b, [p.x, y - 0.12, p.z], [q.x, y - 1.2, q.z], 0.03, STEEL, 4);
    }
    // The rail, broken off at the gap.
    const posts = Math.max(3, Math.round((2 * rim) / 1.3));
    for (let k = 0; k <= posts; k++) {
      const u = side - 0.5 + k / posts;
      const [uL, uR] = [u, u + 1 / posts];
      const cut = i === GAP.deck && near((uL + uR) / 2, (GAP.from + GAP.to) / 2) < (GAP.to - GAP.from) / 2 + 0.5 / posts;
      const p = around(Math.min(side + 0.4999, u), rim);
      if (k < posts) strut(b, [p.x, y - 0.1, p.z], [p.x, y + 1.08, p.z], 0.022, STEEL, 5);
      if (k === posts || cut) continue;
      const q = around(Math.min(side + 0.4999, uR), rim);
      for (const [h, r] of [[1.06, 0.024], [0.55, 0.016]] as const) strut(b, [p.x, y + h, p.z], [q.x, y + h, q.z], r, h > 1 ? '#c9a23a' : STEEL, 5);
    }
  }
}

/** How far apart two places round the tower are, the short way. */
function near(a: number, b: number): number {
  const d = Math.abs(a - b) % 4;
  return Math.min(d, 4 - d);
}

/** A relay box on the tower's face: a steel cabinet, its door hanging, cables down the leg. Its lamp is at (0, 0.62, 0.2) of it. */
export function relayBox(b: GeoBuilder, u: number, y: number): void {
  const p = around(u, towerHalf(y + 1.2) + 0.12);
  const at = (x: number, h: number, z: number): P3 => [p.x + Math.cos(p.yaw) * x + Math.sin(p.yaw) * z, y + h, p.z - Math.sin(p.yaw) * x + Math.cos(p.yaw) * z];
  const box = (w: number, h: number, d: number, x: number, up: number, z: number, hex: string, turn = 0): void => b.box(w, h, d, ...at(x, up, z), hex, 0, p.yaw + turn, 0);
  box(0.74, 0.96, 0.3, 0, 1.28, 0, '#7b8a80');
  box(0.62, 0.82, 0.02, 0, 1.28, 0.152, '#23282a');
  // The door, open against the rail of the box.
  box(0.02, 0.94, 0.62, -0.38, 1.28, 0.42, '#8a988e', 0.35);
  // What is inside: boards, breakers and wires.
  for (let k = 0; k < 4; k++) box(0.5, 0.07, 0.03, -0.02, 1 + k * 0.17, 0.17, k % 2 ? '#3f6a55' : '#4a5660');
  for (let k = 0; k < 5; k++) box(0.045, 0.09, 0.05, -0.18 + k * 0.09, 1.6, 0.18, '#1c1f22');
  for (const [x, hex] of [[-0.2, '#b8432f'], [-0.08, '#d6a530'], [0.12, '#3b6ea8']] as const) strut(b, at(x, 0.98, 0.18), at(x + 0.08, 1.5, 0.2), 0.012, hex, 4);
  for (const x of [-0.2, 0.05, 0.24]) strut(b, at(x, 0.8, 0), at(x * 0.6, -1.6, -0.05), 0.022, '#2a2c30', 4);
}

/** Where a relay box's lamp shines. */
export function boxLamp(u: number, y: number): THREE.Vector3 {
  const p = around(u, towerHalf(y + 1.2) + 0.12);
  return new THREE.Vector3(p.x + Math.sin(p.yaw) * 0.18 + Math.cos(p.yaw) * 0.26, y + 1.86, p.z + Math.cos(p.yaw) * 0.18 - Math.sin(p.yaw) * 0.26);
}

/** The big dish, facing +z: a bowl with its ribs and the horn on three legs. Its hub is at the origin. */
export function bigDish(b: GeoBuilder): void {
  const R = 1.55;
  const bowl: Array<[number, number]> = [];
  for (let k = 0; k <= 8; k++) bowl.push([Math.max(0.001, (R * k) / 8), 0.22 * (k / 8) ** 2 * R]);
  const shape = (inside: boolean): THREE.BufferGeometry => {
    const g = new THREE.LatheGeometry(bowl.map(([r, z]) => new THREE.Vector2(r, z + (inside ? 0.02 : 0))), 30);
    g.rotateX(Math.PI / 2);
    if (inside) return g;
    // The back of it, seen from behind.
    const i = g.index!;
    for (let k = 0; k < i.count; k += 3) {
      const a = i.getX(k);
      i.setX(k, i.getX(k + 1));
      i.setX(k + 1, a);
    }
    g.computeVertexNormals();
    return g;
  };
  const front = shape(true);
  front.computeVertexNormals();
  // (Which way a lathe faces depends on how its line runs: both sides are laid, one each way.)
  b.add(front, '#e4e2da', 0, 0, 0);
  b.add(shape(false), '#a9aca8', 0, 0, 0);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.5;
    strut(b, [Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86, 0.27], [0, 0, 1.12], 0.018, STEEL, 5);
  }
  b.lathe([[0.001, 0.16], [0.07, 0.15], [0.1, 0.02], [0.05, 0]], 0, 0, 1.08, '#4c5258', 1, 10);
  b.box(0.42, 0.42, 0.3, 0, 0, -0.18, '#5b6168');
}

/** The post the dish turns on, at the rail of the top deck. Returns where the dish's hub goes. */
export function dishPost(b: GeoBuilder): THREE.Vector3 {
  const p = around(DISH.u, deckHalf(5) + 0.42);
  strut(b, [p.x, TOP - 0.1, p.z], [p.x, TOP + 2.6, p.z], 0.09, STEEL, 8);
  const q = around(DISH.u, towerHalf(TOP));
  strut(b, [q.x, TOP + 2.3, q.z], [p.x, TOP + 2.5, p.z], 0.05, RED, 5);
  return new THREE.Vector3(p.x, TOP + 2.95, p.z);
}
