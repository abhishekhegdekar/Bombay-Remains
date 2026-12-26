import * as THREE from 'three';
import type { SignReq } from './checkpoints';
import { openTaxi } from './carDoors';
import { lane, paintedWall, PAINTS } from './footExits';
import { pillar, workbench } from './footProps';
import { GeoBuilder } from './geo';
import { car, twoWheeler } from './props';
import { Surf } from './surfaces';
import { Rng } from '../core/rng';

/**
 * The government staff parking behind Raj's building, built once for all three times it is seen:
 * on foot (foot3d.ts), in the talk round the Colonel's SUV (indoorSets.ts) and as they drive out of
 * it (escapeScene.ts). Everything is in the level's own frame: x across from the middle, z = minus
 * the metres into it, with the gate in the wall at the far end.
 */
export const LOT = { width: 22, depth: 34, from: 11, gate: 2, lintel: 2.75, height: 3.75, pillarX: 5.4, pillars: [15, 21, 27] } as const;
/** Where the SUV stands, nose to the gate wall. */
export const LOT_SUV = { x: 4, z: -(LOT.depth - 3.2) } as const;

export interface LotKit {
  b: GeoBuilder;
  glow: GeoBuilder;
  sign(q: SignReq): void;
}

/** Floor, painted bays and lane, the gate wall, the lamps and the signs: what the level itself has. */
export function parkingShell({ b, glow, sign }: LotKit): void {
  const { width: W, depth: D, from } = LOT;
  b.surface = Surf.Concrete;
  for (let x = 0; x < W; x += 1) for (let y = from; y < D; y += 1) b.box(1, 0.05, 1, -W / 2 + x + 0.5, -0.025, -(y + 0.5), (x * 3 + y * 5) % 7 < 3 ? '#6c6a66' : '#66645f');
  b.surface = Surf.Generic;
  // Bay lines, bay numbers (painted blocks), oil stains, a yellow walkway down the middle.
  for (const sx of [-1, 1]) for (let y = 12; y < D - 4; y += 4.8) {
    b.box(4.2, 0.01, 0.1, sx * (W / 2 - 2.2), 0.006, -y, '#e8e4d8');
    floorNumber(b, sx * (W / 2 - 3.75), -y - 2.4, Math.round((y - 12) / 4.8) * 2 + (sx > 0 ? 2 : 1), sx);
    // The stop at the head of the bay.
    b.rbox(0.18, 0.12, 1.9, sx * (W / 2 - 0.45), 0.06, -y - 2.4, '#8f8b80', 0.03, 1);
  }
  for (let i = 0; i < 10; i++) b.box(0.9, 0.01, 0.6, -W / 2 + 2.2 + (i % 2) * (W - 4.4), 0.008, -13 - i * 2.1, '#3a3836', 0, i, 0);
  for (const sx of [-1, 1]) b.box(0.12, 0.01, D - 13, sx * 2.6, 0.007, -(11 + (D - 13) / 2), '#d8b02a');
  for (const sx of [-1, 1]) paintedWall(b, PAINTS.apartment!, W / 2 - LOT.gate, 2.2, 0.3, sx * (W / 4 + LOT.gate / 2), -D - 0.15);
  b.surface = Surf.Generic;
  for (const sx of [-1, 1]) for (let k = 0; k < 9; k++) b.box(0.28, 0.3, 0.36, sx * (LOT.gate + 0.14), 0.15 + k * 0.3, -D - 0.15, k % 2 ? '#1f2022' : '#d8a92a');
  // Battens hung over the parking between the pillars and the lane: two of them still burn.
  for (const y of [14, 18, 24.5, 30]) for (const sx of [-1, 1]) {
    const on = lit(sx, y);
    b.box(1.4, 0.05, 0.14, sx * 3, 3.24, -y, '#b9bcbe');
    for (const e of [-1, 1]) b.box(0.012, 0.5, 0.012, sx * 3 + e * 0.5, 3.5, -y, '#4a4e54');
    (on ? glow : b).box(1.3, 0.045, 0.05, sx * 3, 3.2, -y, on ? '#e8f0ff' : '#9aa0a4');
  }
  b.surface = Surf.Generic;
  exitSign(b, glow, 0, LOT.lintel + 0.22, -D + 0.06);
  // Whose bay it is, on the wall between the gate and the bay.
  sign({ title: 'COL. RATHOD', sub: 'Reserved', bg: '#2f3a2a', fg: '#e8e4d8', w: 0.76, h: 0.34, x: LOT.gate + 0.68, y: 1.8, z: -D + 0.03 });
}

const lit = (sx: number, y: number): boolean => (y === 18 && sx < 0) || (y === 24.5 && sx > 0);

/** The lamps that burn: x and z. */
export const LOT_LAMPS: readonly (readonly [number, number])[] = [[-3, -18], [3, -24.5]];

export interface LotParts {
  /** The night lane beyond the gate, with its barrier. The escape has the whole street there instead. */
  lane: boolean;
  /** The right-hand side of it, where the cameras of the talk stand. */
  right: boolean;
}

/** The whole parking for a scene, with what the level keeps as things to walk round: `x`, `z` is where the level's origin goes. */
export function staffParking(k: LotKit & { shell: GeoBuilder }, x: number, z: number, parts: LotParts): void {
  const { width: W, depth: D, height: H } = LOT;
  const b = new GeoBuilder();
  const shell = new GeoBuilder();
  const glow = new GeoBuilder();
  const sign = (q: SignReq): void => k.sign({ ...q, x: x + q.x, z: z + q.z });
  parkingShell({ b: shell, glow, sign });
  const paint = PAINTS.apartment!;
  for (const sx of [-1, 1]) paintedWall(shell, paint, 0.4, H, D - LOT.from + 0.3, sx * (W / 2 + 0.2), -(D + LOT.from) / 2 - 0.15);
  // Over the gate and its walls, and the slab.
  shell.surface = Surf.Generic;
  for (const sx of [-1, 1]) shell.box(W / 2 - LOT.gate, H - 2.2, 0.3, sx * (W / 4 + LOT.gate / 2), (H + 2.2) / 2, -D - 0.15, paint.wall);
  shell.box(LOT.gate * 2, H - LOT.lintel, 0.3, 0, (H + LOT.lintel) / 2, -D - 0.15, paint.wall);
  shell.surface = Surf.Concrete;
  shell.box(W + 0.8, 0.2, D - LOT.from + 0.3, 0, H + 0.1, -(D + LOT.from) / 2 - 0.15, '#5c5e62');
  for (const y of LOT.pillars) shell.box(W, 0.4, 0.5, 0, H - 0.2, -y, '#6a6c70');
  // Pillars, but for the one the camera and the way out of the bay need gone; scooters; cars in the bays.
  const rng = new Rng(77);
  for (const sx of [-1, 1]) {
    if (sx > 0 && !parts.right) continue;
    for (const y of LOT.pillars) if (sx < 0 || y < 27) pillar({ b, sign, level: { layout: 'apartment' } }, sx * LOT.pillarX, -y, 0.4, 0.4);
    for (const y of [18, 24]) for (const dz of [-0.7, 0.1]) twoWheeler(b, rng, sx * LOT.pillarX, -y + dz, Math.PI / 2 + (sx > 0 ? Math.PI : 0), 0.1);
  }
  if (parts.right) {
    // The way in from the lobby, its shutter half up.
    for (const sx of [-1, 1]) paintedWall(shell, paint, W / 2 - 3, H, 0.3, sx * (W / 4 + 1.5), -LOT.from);
    shell.surface = Surf.Generic;
    shell.box(6, H - 3.4, 0.3, 0, (H + 3.4) / 2, -LOT.from, paint.wall);
    b.box(6, 0.9, 0.12, 0, 2.95, -LOT.from, '#8a8e96');
    for (let i = 0; i < 4; i++) b.box(6, 0.04, 0.14, 0, 2.55 + i * 0.22, -LOT.from, '#6a6e76');
    glow.box(8, 3.4, 0.1, 0, 1.7, -LOT.from + 0.6, '#0b0e13');
    car(b, -8.8, -19.2, '#e8e4d8', 1);
    // Raj's taxi, its bonnet still up: the battery is in the SUV now.
    b.addBuilt(openTaxi(), new THREE.Matrix4().makeTranslation(-8.8, 0, -24));
    car(b, 8.8, -19.2, '#d98e04', -1);
    car(b, 8.8, -14.4, '#e8e4d8', 1);
  }
  workbench(b, W / 2 - 0.6, -(D - 7.5), 0.5, 1.4);
  if (parts.lane) lane({ b, glow, sign }, W, D);
  const m = new THREE.Matrix4().makeTranslation(x, 0, z);
  for (const [from, to] of [[b, k.b], [shell, k.shell], [glow, k.glow]] as const) {
    const g = from.build();
    if (g.getAttribute('position')?.count) to.addBuilt(g, m);
    g.dispose();
  }
}

/** A stencilled board on a post at the tail of the SUV, in the SUV's own frame. */
export function govtSign(): THREE.Group {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const x = c.getContext('2d');
  const grp = new THREE.Group();
  if (x) {
    x.fillStyle = '#2f3a2a';
    x.fillRect(0, 0, 256, 128);
    x.strokeStyle = '#e8e4d8';
    x.lineWidth = 6;
    x.strokeRect(6, 6, 244, 116);
    x.fillStyle = '#f2c230';
    x.font = 'bold 30px sans-serif';
    x.textAlign = 'center';
    x.fillText('GOVT. STAFF', 128, 48);
    x.fillText('PARKING', 128, 82);
    x.fillStyle = '#e8e4d8';
    x.font = 'bold 15px sans-serif';
    x.fillText('AUTHORISED VEHICLES ONLY', 128, 110);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), new THREE.MeshBasicMaterial({ map: tex, color: '#b8b4a8' }));
    board.position.set(1.5, 1.75, 3.15);
    board.rotation.x = -0.35;
    board.userData.ownsMaterial = true;
    grp.add(board);
  }
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.5, 0.08), new THREE.MeshLambertMaterial({ color: '#3a3c42' }));
  post.position.set(1.5, 0.75, 3.1);
  post.userData.ownsMaterial = true;
  grp.add(post);
  return grp;
}

/** A number stencilled on the floor, 0.6 m tall, read from the middle of the building. */
export function floorNumber(b: GeoBuilder, x: number, z: number, n: number, side: number): void {
  // The strokes of each digit: top, upper left, upper right, middle, lower left, lower right, bottom.
  const on = ['1110111', '0010010', '1011101', '1011011', '0111010', '1101011', '1101111', '1010010', '1111111', '1111011'];
  const strokes: Array<[number, number, number, number]> = [[0, 1, 1, 0], [-0.5, 0.5, 0, 1], [0.5, 0.5, 0, 1], [0, 0, 1, 0], [-0.5, -0.5, 0, 1], [0.5, -0.5, 0, 1], [0, -1, 1, 0]];
  const digits = String(n);
  for (let i = 0; i < digits.length; i++) strokes.forEach(([u, v, w, h], k) => {
    if (on[+digits[i]!]![k] !== '1') return;
    const across = u * 0.3 + (i - (digits.length - 1) / 2) * 0.45;
    const up = v * 0.28;
    b.box(h ? 0.24 : 0.07, 0.006, w ? 0.28 : 0.07, x + side * up, 0.006, z + side * across, '#d8b02a');
  });
}

/** A lit exit sign: a small dark-green box with a white arrow pointing down through the door. */
export function exitSign(b: GeoBuilder, g: GeoBuilder, x: number, y: number, z: number, face = 1): void {
  b.box(0.86, 0.3, 0.07, x, y, z, '#22262c');
  g.box(0.78, 0.22, 0.02, x, y, z + face * 0.035, '#0f6a3c');
  const f = z + face * 0.05;
  g.box(0.035, 0.12, 0.01, x + 0.24 * face, y + 0.015, f, '#dff5e6');
  for (const s of [-1, 1]) g.box(0.03, 0.08, 0.01, x + 0.24 * face + s * 0.022, y - 0.045, f, '#dff5e6', 0, 0, s * -0.75);
  // E X I T, in plain strokes.
  const w = (dx: number, dy: number, sx: number, sy: number, r = 0): void => {
    g.box(sx, sy, 0.01, x + (dx - 0.1) * face, y + dy, f, '#dff5e6', 0, 0, r * face);
  };
  w(-0.2, 0, 0.018, 0.12);
  for (const q of [-0.05, 0, 0.05]) w(-0.17, q, 0.06, 0.018);
  for (const r of [-0.55, 0.55]) w(-0.07, 0, 0.018, 0.135, r);
  w(0.02, 0, 0.018, 0.12);
  w(0.1, 0.05, 0.085, 0.018);
  w(0.1, 0, 0.018, 0.12);
}
