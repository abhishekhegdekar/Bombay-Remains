import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeoBuilder } from './geo';
import { Rng } from '../core/rng';
import { Surf } from './surfaces';

/**
 * Tanvi's workshop, where the garage shows each ride. The ride turns on a low steel turntable in
 * the middle; behind it the shutter is rolled up on a Mumbai evening, so the ride always has a cool
 * bright shape at its back and warm lamps in front. The workbench stands to one side, tyres and
 * drums to the other, a painted sign and a marigold string over the doorway.
 *
 * The camera stands on the +z side and only sways (see Renderer3D.placeCamera): the ride turns, not
 * the room. So everything here is arranged for that one view, and the space between the camera and
 * the turntable stays empty.
 */
export interface ShowroomGeometry {
  /** Walls, roof, bench and everything standing about (vertex colours, surfaces). */
  main: THREE.BufferGeometry;
  /** The polished floor, apart so it can mirror the ride (see floorMirror.ts). */
  floor: THREE.BufferGeometry;
  /** Turntable: turns with the ride, casts and takes shadows. */
  table: THREE.BufferGeometry;
  /** Lamps, bulbs and lit strips (unlit, full brightness). */
  glow: THREE.BufferGeometry;
  /** Painted things: the evening outside, the sign, the wall painting. UVs into `paintShowroomArt`. */
  art: THREE.BufferGeometry;
}

/** The room reaches no further than this from the middle in any direction, metres. */
export const ROOM = 12;
/** Turntable radius and height (the ride stands on top). */
export const TABLE_R = 2.9;
export const TABLE_H = 0.08;
/** Where Tanvi stands, by her bench, and which way she looks. */
export const TANVI_AT = { x: -3.75, z: -3.55, yaw: 0.75 } as const;

const HALF_W = 8.2;
const BACK = -5.6;
const FRONT = 11.5;
const WALL_H = 4.9;
/** The doorway in the back wall. */
const DOOR = { x: 0.5, w: 5.6, h: 2.8 } as const;
/** Middle of the painted sign over it. */
const SIGN_Y = 3.86;

const WALL = '#b7a78e';
const WALL_LOW = '#4c7472';
const TRIM = '#c9a24a';
const STEEL = '#8c939b';
const STEEL_DK = '#4a4f56';
const DARK = '#24262a';
const WOOD = '#8a6440';
const TYRE = '#18181b';
const RED = '#a8291f';

const pick = <T>(rng: Rng, of: readonly T[]): T => of[rng.int(0, of.length - 1)]!;

/** The sheet the painted things are cut from: u0, v0, u1, v1 with v up. */
const ART = {
  evening: [0, 0.5, 1, 1],
  sign: [0, 0.3, 0.5, 0.5],
  mural: [0.5, 0.18, 1, 0.5],
  poster: [0, 0, 0.18, 0.3],
  calendar: [0.18, 0, 0.32, 0.3],
} as const;

function artPlane(cut: readonly [number, number, number, number], w: number, h: number, at: THREE.Vector3Tuple, ry = 0): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, cut[0] + uv.getX(i) * (cut[2] - cut[0]), cut[1] + uv.getY(i) * (cut[3] - cut[1]));
  g.rotateY(ry);
  g.translate(...at);
  return g;
}

/** A tyre: a real rounded section with a tread face, on its side unless turned. */
function tyre(b: GeoBuilder, r: number, w: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): void {
  const h = w / 2;
  const pts = [[r * 0.6, -h * 0.7], [r * 0.7, -h], [r * 0.9, -h], [r, -h * 0.62], [r, h * 0.62], [r * 0.9, h], [r * 0.7, h], [r * 0.6, h * 0.7]].map(([a, c]) => new THREE.Vector2(a, c));
  b.add(new THREE.LatheGeometry(pts, 20), TYRE, x, y, z, rx, ry, rz);
}

/** An oil drum with its rolled hoops, lid and bung. */
function drum(b: GeoBuilder, x: number, z: number, colour: string, seed: number): void {
  const r = 0.29;
  b.lathe([[0.001, 0.86], [r - 0.03, 0.86], [r - 0.02, 0.89], [r, 0.885], [r, 0.62], [r + 0.012, 0.6], [r, 0.58], [r, 0.32], [r + 0.012, 0.3], [r, 0.28], [r, 0.02], [r - 0.02, 0]], x, 0, z, colour, 1, 22);
  b.cylinder(0.035, 0.03, x + Math.cos(seed) * 0.17, 0.875, z + Math.sin(seed) * 0.17, STEEL, 10);
}

/** A roller cabinet: rounded steel box, drawers with proud fronts and pulls, castors. */
function cabinet(b: GeoBuilder, x: number, z: number, w: number, h: number, ry: number, colour: string, drawers: number): void {
  const at = (dx: number, dz: number): [number, number] => [x + dx * Math.cos(ry) + dz * Math.sin(ry), z - dx * Math.sin(ry) + dz * Math.cos(ry)];
  b.rbox(w, h, 0.5, x, 0.1 + h / 2, z, colour, 0.03, 2, 0, ry, 0);
  b.rbox(w + 0.02, 0.03, 0.52, x, 0.115 + h, z, DARK, 0.012, 1, 0, ry, 0);
  const step = (h - 0.08) / drawers;
  for (let i = 0; i < drawers; i++) {
    const y = 0.14 + step * (i + 0.5);
    const [fx, fz] = at(0, 0.255);
    b.rbox(w - 0.08, step - 0.025, 0.02, fx, y, fz, colour, 0.008, 1, 0, ry, 0);
    const [px, pz] = at(0, 0.275);
    b.rbox(w - 0.24, 0.022, 0.025, px, y + step * 0.28, pz, '#c8ccd0', 0.01, 1, 0, ry, 0);
  }
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    const [cx, cz] = at((dx * (w - 0.14)) / 2, dz * 0.18);
    b.add(new THREE.CylinderGeometry(0.05, 0.05, 0.035, 12), DARK, cx, 0.05, cz, Math.PI / 2, ry, 0);
  }
}

export function buildShowroom(): ShowroomGeometry {
  const rng = new Rng(4242);
  const b = new GeoBuilder();
  const table = new GeoBuilder();
  const floor = new GeoBuilder();
  const glow = new GeoBuilder();

  buildShell(b, floor);
  buildDoorway(b, glow, rng);
  buildBench(b, glow, rng);
  buildStores(b, rng);
  buildLamps(b, glow);
  buildTable(table, glow);

  const art = mergeGeometries([
    // The evening, a little way beyond the door so it slides behind the frame as the view sways.
    artPlane(ART.evening, 15, 7.5, [DOOR.x, 2.55, -10.6]),
    artPlane(ART.sign, 4.2, 0.84, [DOOR.x, SIGN_Y, BACK + 0.13]),
    artPlane(ART.mural, 4.6, 1.47 * 1.0, [-HALF_W + 0.03, 3.0, -1.4], Math.PI / 2),
    artPlane(ART.poster, 0.72, 0.9, [4.35, 2.35, BACK + 0.05]),
    artPlane(ART.calendar, 0.42, 0.68, [-3.0, 2.75, BACK + 0.05]),
  ]);
  if (!art) throw new Error('garage art failed to merge');
  return { main: b.build(), floor: floor.build(), table: table.build(), glow: glow.build(), art };
}

/** Floor, walls and roof. */
function buildShell(b: GeoBuilder, floor: GeoBuilder): void {
  floor.surface = Surf.Concrete;
  const slab = new THREE.PlaneGeometry(HALF_W * 2, FRONT - BACK, 1, 1);
  slab.rotateX(-Math.PI / 2);
  floor.add(slab, '#6f6a63', 0, 0, (FRONT + BACK) / 2);

  const face = (w: number, h: number, x: number, y: number, z: number, ry: number, c: string): void => b.add(new THREE.PlaneGeometry(w, h), c, x, y, z, 0, ry, 0);
  const depth = FRONT - BACK;
  const midZ = (FRONT + BACK) / 2;
  b.surface = Surf.Generic;
  for (const s of [-1, 1]) {
    face(depth, WALL_H - 1.25, s * HALF_W, 1.25 + (WALL_H - 1.25) / 2, midZ, (-s * Math.PI) / 2, WALL);
    face(depth, 1.25, s * HALF_W, 0.625, midZ, (-s * Math.PI) / 2, WALL_LOW);
    b.box(0.04, 0.05, depth, s * (HALF_W - 0.02), 1.25, midZ, TRIM);
  }
  // The back wall, round the doorway.
  const l = DOOR.x - DOOR.w / 2;
  const r = DOOR.x + DOOR.w / 2;
  for (const [x0, x1] of [[-HALF_W, l], [r, HALF_W]] as const) {
    face(x1 - x0, WALL_H - 1.25, (x0 + x1) / 2, 1.25 + (WALL_H - 1.25) / 2, BACK, 0, WALL);
    face(x1 - x0, 1.25, (x0 + x1) / 2, 0.625, BACK, 0, WALL_LOW);
    b.box(x1 - x0, 0.05, 0.04, (x0 + x1) / 2, 1.25, BACK + 0.02, TRIM);
  }
  face(DOOR.w, WALL_H - DOOR.h, DOOR.x, (WALL_H + DOOR.h) / 2, BACK, 0, WALL);
  b.surface = Surf.None;

  // Roof: corrugated sheet on steel, running away over the camera.
  b.surface = Surf.Metal;
  const sheet = new THREE.PlaneGeometry(HALF_W * 2, depth, 72, 1);
  const pos = sheet.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.cos(pos.getX(i) * 13.8) * 0.03);
  sheet.rotateX(Math.PI / 2);
  sheet.computeVertexNormals();
  b.add(sheet, '#4d4a46', 0, WALL_H, midZ);
  b.surface = Surf.None;
  for (let z = BACK + 1.4; z < FRONT; z += 2.6) {
    b.box(HALF_W * 2, 0.05, 0.16, 0, WALL_H - 0.32, z, STEEL_DK);
    b.box(HALF_W * 2, 0.16, 0.03, 0, WALL_H - 0.24, z, '#3b3f45');
  }
  // Painted bay lines on the floor and a drain grating before the door.
  for (const x of [-4.1, 4.9]) b.box(0.09, 0.006, 6.6, x, 0.004, 1.4, '#b8923c');
  b.box(DOOR.w, 0.012, 0.26, DOOR.x, 0.004, BACK + 0.55, '#1d1e20');
  for (let x = l + 0.08; x < r; x += 0.12) b.box(0.05, 0.012, 0.22, x, 0.011, BACK + 0.55, STEEL_DK);
}

/** The rolled-up shutter, the lane outside, the sign's frame and the marigold string. */
function buildDoorway(b: GeoBuilder, glow: GeoBuilder, rng: Rng): void {
  const l = DOOR.x - DOOR.w / 2;
  const r = DOOR.x + DOOR.w / 2;
  // Frame, guide rails, the drum in its box, the last slats hanging out of it.
  for (const x of [l, r]) {
    b.rbox(0.18, DOOR.h + 0.1, 0.3, x, DOOR.h / 2, BACK + 0.02, '#58605f', 0.02, 1);
    b.box(0.05, DOOR.h, 0.06, x + (x < DOOR.x ? 0.11 : -0.11), DOOR.h / 2, BACK + 0.12, DARK);
  }
  b.rbox(DOOR.w + 0.36, 0.46, 0.46, DOOR.x, DOOR.h + 0.26, BACK + 0.2, '#58605f', 0.06, 2);
  for (let i = 0; i < 5; i++) b.rbox(DOOR.w - 0.12, 0.1, 0.05, DOOR.x, DOOR.h - 0.02 - i * 0.105, BACK + 0.1, i % 2 ? '#868d92' : '#7a8187', 0.022, 1);
  b.rbox(DOOR.w - 0.1, 0.09, 0.08, DOOR.x, DOOR.h - 0.56, BACK + 0.1, STEEL_DK, 0.02, 1);
  for (const s of [-1, 1]) b.rbox(0.18, 0.05, 0.07, DOOR.x + s * 1.1, DOOR.h - 0.64, BACK + 0.12, DARK, 0.02, 1);

  // The wet lane outside: a ramp, kerb, a bollard pair.
  b.surface = Surf.Asphalt;
  b.box(16, 0.04, 5, DOOR.x, -0.03, BACK - 2.5, '#33363d');
  b.surface = Surf.None;
  b.box(16, 0.14, 0.3, DOOR.x, 0.05, BACK - 3.9, '#7a7a78');
  for (const x of [l + 0.5, r - 0.5]) {
    b.cylinder(0.07, 0.75, x, 0.37, BACK - 0.9, '#c8982a', 14);
    b.cylinder(0.072, 0.12, x, 0.5, BACK - 0.9, DARK, 14);
  }

  // Frame round the painted sign, and the little bulbs along it.
  const sw = 4.36;
  for (const y of [SIGN_Y - 0.47, SIGN_Y + 0.47]) b.rbox(sw, 0.06, 0.08, DOOR.x, y, BACK + 0.12, WOOD, 0.015, 1);
  for (const s of [-1, 1]) b.rbox(0.06, 1.0, 0.08, DOOR.x + (s * sw) / 2, SIGN_Y, BACK + 0.12, WOOD, 0.015, 1);
  for (let i = 0; i <= 14; i++) glow.ellipsoid(0.028, 0.034, 0.028, DOOR.x - sw / 2 + (i / 14) * sw, SIGN_Y + 0.53, BACK + 0.18, i % 2 ? '#ffdf9a' : '#ffb457', 8);

  // Marigolds and mango leaves strung across the doorway.
  const n = 54;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const x = l + 0.12 + u * (DOOR.w - 0.24);
    const y = DOOR.h - 0.62 - Math.abs(Math.sin(u * Math.PI * 4)) * 0.2;
    b.puff(0.045, x, y, BACK + 0.24, i % 3 === 0 ? '#f0b21e' : '#e8741a', 0.85, i);
    if (i % 9 === 4) for (let k = 1; k < 5; k++) b.puff(0.036, x, y - k * 0.075, BACK + 0.24, k % 2 ? '#f0b21e' : '#e8741a', 0.85, i + k);
    if (i % 9 === 0) b.ellipsoid(0.035, 0.12, 0.008, x, y - 0.13, BACK + 0.23, '#3f6b2c', 8, 0, 0, rng.range(-0.2, 0.2));
  }
}

/** Tanvi's bench: tools on the board, a vice, the radio, a kettle and two glasses of chai. */
function buildBench(b: GeoBuilder, glow: GeoBuilder, rng: Rng): void {
  const cx = -5.4;
  const bz = BACK + 0.42;
  b.surface = Surf.Wood;
  b.rbox(4.6, 0.09, 0.78, cx, 0.92, bz, WOOD, 0.02, 1);
  b.rbox(4.3, 0.05, 0.62, cx, 0.3, bz, '#6f5236', 0.015, 1);
  b.box(4.4, 1.35, 0.03, cx, 2.35, BACK + 0.03, '#a5845a');
  b.surface = Surf.None;
  for (const x of [cx - 2.15, cx, cx + 2.15]) for (const z of [bz - 0.3, bz + 0.3]) b.rbox(0.08, 0.88, 0.08, x, 0.44, z, STEEL_DK, 0.012, 1);
  // Spanners in order of size, each with its ring and jaw.
  for (let i = 0; i < 9; i++) {
    const x = cx - 2.0 + i * 0.19;
    const s = 0.62 + i * 0.07;
    const y = 2.6;
    b.rbox(0.028 * s, 0.34 * s, 0.014, x, y, BACK + 0.07, '#b4bac0', 0.006, 1);
    b.add(new THREE.TorusGeometry(0.03 * s, 0.011, 6, 14), '#b4bac0', x, y - 0.19 * s, BACK + 0.07);
    b.add(new THREE.TorusGeometry(0.032 * s, 0.013, 6, 12, Math.PI * 1.35), '#b4bac0', x, y + 0.19 * s, BACK + 0.07, 0, 0, Math.PI * 0.85);
  }
  // Hammer, two screwdrivers, a hacksaw, a coil of hose, pliers.
  b.cylinder(0.016, 0.36, cx + 0.05, 2.5, BACK + 0.08, '#9a6a3a', 10);
  b.rbox(0.16, 0.05, 0.05, cx + 0.05, 2.69, BACK + 0.08, STEEL_DK, 0.015, 1);
  for (let i = 0; i < 3; i++) {
    const x = cx + 0.32 + i * 0.13;
    b.limb(0.02, 0.016, 0.12, x, 2.72, BACK + 0.08, ['#d8a020', RED, '#2f6b9a'][i]!, 1, 10);
    b.cylinder(0.006, 0.2, x, 2.5, BACK + 0.08, '#c0c4c8', 8);
  }
  b.add(new THREE.TorusGeometry(0.21, 0.022, 8, 28), '#2b4a66', cx + 1.05, 2.5, BACK + 0.09);
  b.add(new THREE.TorusGeometry(0.17, 0.022, 8, 28), '#2b4a66', cx + 1.06, 2.49, BACK + 0.12);
  b.tube([[cx + 1.42, 2.72, BACK + 0.08], [cx + 1.42, 2.84, BACK + 0.08], [cx + 1.94, 2.84, BACK + 0.08], [cx + 1.94, 2.66, BACK + 0.08]], 0.011, STEEL, 0.05, 8);
  b.box(0.5, 0.02, 0.006, cx + 1.68, 2.71, BACK + 0.08, '#c0c4c8');
  // Fan belts and gaskets on nails.
  for (let i = 0; i < 4; i++) b.add(new THREE.TorusGeometry(0.1 + i * 0.012, 0.009, 6, 24), DARK, cx - 1.9 + i * 0.27, 2.04, BACK + 0.07 + i * 0.002);

  // On the bench: vice, engine head, jars, radio, kettle, chai.
  const top = 0.965;
  b.rbox(0.18, 0.12, 0.3, cx + 1.85, top + 0.06, bz + 0.12, '#2f5a7a', 0.03, 2);
  for (const dz of [-0.06, 0.1]) b.rbox(0.2, 0.11, 0.05, cx + 1.85, top + 0.17, bz + 0.12 + dz, '#2f5a7a', 0.015, 1);
  b.cylinder(0.012, 0.26, cx + 1.85, top + 0.08, bz + 0.42, STEEL, 8);
  b.rbox(0.6, 0.16, 0.24, cx + 0.75, top + 0.08, bz, '#7d838a', 0.03, 2);
  for (let i = 0; i < 4; i++) b.cylinder(0.045, 0.05, cx + 0.53 + i * 0.147, top + 0.185, bz, STEEL_DK, 14);
  for (let i = 0; i < 6; i++) {
    b.cylinder(0.05, 0.12, cx - 0.55 + i * 0.13, top + 0.06, bz - 0.24, ['#9a5a2a', '#6d7a82', '#b08a3a'][i % 3]!, 14);
    b.cylinder(0.052, 0.022, cx - 0.55 + i * 0.13, top + 0.13, bz - 0.24, RED, 14);
  }
  b.rbox(0.46, 0.26, 0.14, cx - 1.2, top + 0.13, bz - 0.14, '#7a3a28', 0.03, 2);
  b.add(new THREE.CircleGeometry(0.085, 20), '#2a2320', cx - 1.3, top + 0.12, bz - 0.066);
  glow.box(0.16, 0.05, 0.006, cx - 1.09, top + 0.18, bz - 0.066, '#ffcf7a');
  b.tube([[cx - 1.02, top + 0.26, bz - 0.16], [cx - 0.86, top + 0.62, bz - 0.2]], 0.004, STEEL, 0.05, 6);
  b.lathe([[0.001, 0.2], [0.03, 0.2], [0.045, 0.185], [0.075, 0.17], [0.105, 0.1], [0.11, 0.05], [0.095, 0]], cx - 1.72, top, bz + 0.02, '#b9bec2', 1, 22);
  b.tube([[cx - 1.62, top + 0.07, bz + 0.02], [cx - 1.54, top + 0.12, bz + 0.02], [cx - 1.52, top + 0.18, bz + 0.02]], 0.014, '#b9bec2', 0.03, 8);
  for (const x of [cx - 1.42, cx - 1.34]) {
    b.cylinder(0.024, 0.07, x, top + 0.04, bz + 0.16, '#a8623a', 12, 0.028);
  }
  // Under the bench: tins, a toolbox, rags.
  for (let i = 0; i < 5; i++) b.cylinder(0.085, 0.2, cx - 1.7 + i * 0.23, 0.425, bz + rng.range(-0.06, 0.06), ['#c9a227', '#3b6b58', '#7a3a28', '#c8c2b4', '#2f5a7a'][i]!, 16);
  b.rbox(0.56, 0.2, 0.26, cx + 0.2, 0.43, bz, RED, 0.03, 2);
  b.rbox(0.5, 0.03, 0.03, cx + 0.2, 0.57, bz, DARK, 0.012, 1);
  // A tube light over the board.
  b.rbox(2.6, 0.06, 0.1, cx, 3.32, BACK + 0.16, '#d8d4ca', 0.02, 1);
  glow.add(new THREE.CapsuleGeometry(0.02, 2.4, 4, 10), '#f2f6ff', cx, 3.26, BACK + 0.18, 0, 0, Math.PI / 2);
  cabinet(b, -2.85, BACK + 0.75, 0.7, 0.84, 0.12, RED, 6);
}

/** Tyres on their rack, drums, jerry cans, a trolley jack, shelves of parts along the walls. */
function buildStores(b: GeoBuilder, rng: Rng): void {
  // Right of the door: a two-rail tyre rack on the wall.
  for (const y of [1.62, 2.9]) {
    if (y > 2) for (const dz of [0.1, 0.42]) b.add(new THREE.CylinderGeometry(0.02, 0.02, 2.9, 8), STEEL, 6.55, y - 0.36, BACK + dz, 0, 0, Math.PI / 2);
    else for (const dz of [0.1, 0.42]) b.add(new THREE.CylinderGeometry(0.02, 0.02, 2.9, 8), STEEL, 6.55, y - 0.36, BACK + dz, 0, 0, Math.PI / 2);
    for (let i = 0; i < 8; i++) tyre(b, 0.33, 0.2, 5.32 + i * 0.35, y, BACK + 0.3, 0, 0, Math.PI / 2 + rng.range(-0.04, 0.04));
  }
  for (const x of [5.1, 8.0]) b.rbox(0.07, 3.1, 0.07, x, 1.72, BACK + 0.45, '#2f5a7a', 0.012, 1);
  // Below it a stack lying flat, drums, jerry cans.
  for (let k = 0; k < 4; k++) tyre(b, 0.34, 0.21, 4.35 + rng.range(-0.02, 0.02), 0.11 + k * 0.212, BACK + 0.85, 0, rng.range(0, 3), 0);
  drum(b, 5.6, BACK + 0.75, '#2c5f8c', 1);
  drum(b, 6.3, BACK + 0.95, '#3f6b4a', 2.4);
  drum(b, 7.05, BACK + 0.72, '#a8762a', 4);
  for (let i = 0; i < 3; i++) {
    const x = 5.35 + i * 0.26;
    b.rbox(0.17, 0.42, 0.33, x, 0.21, BACK + 1.6, ['#4a5a36', RED, '#4a5a36'][i]!, 0.045, 2, 0, 0.1 * i, 0);
    b.tube([[x, 0.42, BACK + 1.48], [x, 0.49, BACK + 1.53], [x, 0.49, BACK + 1.67], [x, 0.42, BACK + 1.72]], 0.014, DARK, 0.03, 8);
  }
  // A trolley jack, handle up, parked by the bay line.
  b.rbox(0.3, 0.12, 0.74, 5.6, 0.13, -2.3, RED, 0.04, 2, 0, 0.5, 0);
  b.cylinder(0.07, 0.05, 5.5, 0.22, -2.5, STEEL_DK, 16);
  b.tube([[5.75, 0.17, -2.0], [5.98, 1.05, -1.6]], 0.02, STEEL, 0.05, 8);
  for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 14), DARK, 5.6 + s * 0.16, 0.06, -2.05, 0, 0.5, Math.PI / 2);

  // Side walls: steel shelving with boxes and tins, a compressor, a fan.
  for (const [side, z] of [[1, -2.6], [1, 0.6], [-1, 2.2]] as const) {
    const x = side * (HALF_W - 0.32);
    for (const y of [0.35, 1.05, 1.75, 2.45]) {
      b.rbox(0.56, 0.035, 2.5, x, y, z, STEEL, 0.01, 1);
      let u = z - 1.15;
      while (u < z + 1.05) {
        const w = rng.range(0.16, 0.42);
        const h = rng.range(0.16, 0.42);
        if (rng.chance(0.3)) b.cylinder(0.09, 0.22, x - side * 0.05, y + 0.13, u + 0.1, pick(rng, ['#c9a227', '#3b6b58', '#7a3a28', '#c8c2b4']), 14);
        else b.rbox(0.36, h, w, x - side * rng.range(0, 0.06), y + 0.02 + h / 2, u + w / 2, pick(rng, ['#a8814f', '#8f6b3f', '#5b6a72', '#b89a68', '#6d2f28']), 0.012, 1);
        u += w + 0.07;
      }
    }
    for (const dz of [-1.22, 1.22]) for (const dx of [-0.25, 0.25]) b.rbox(0.04, 2.6, 0.04, x + dx, 1.3, z + dz, '#2f5a7a', 0.008, 1);
  }
  // The compressor under the painting on the left wall.
  b.add(new THREE.CapsuleGeometry(0.24, 0.8, 6, 18), RED, -HALF_W + 0.5, 0.42, -1.4, Math.PI / 2, 0, 0);
  b.rbox(0.3, 0.26, 0.42, -HALF_W + 0.5, 0.78, -1.3, STEEL_DK, 0.04, 2);
  for (const dz of [-0.35, 0.35]) b.rbox(0.36, 0.2, 0.06, -HALF_W + 0.5, 0.1, -1.4 + dz, DARK, 0.02, 1);
  tyre(b, 0.36, 0.22, -HALF_W + 0.24, 0.35, -0.3, 0, 0, Math.PI / 2 - 0.22);
}

/** Enamel lamps on their flex, warm inside. */
function buildLamps(b: GeoBuilder, glow: GeoBuilder): void {
  for (const [x, z, y] of [[-2.6, -1.2, 4.1], [3.2, -1.2, 4.1], [0.4, 3.6, 4.35], [-5.6, 1.5, 4.2], [6.2, 1.5, 4.2]] as const) {
    b.cylinder(0.008, WALL_H - y - 0.2, x, (WALL_H + y + 0.2) / 2, z, DARK, 6);
    b.lathe([[0.04, 0.24], [0.06, 0.22], [0.075, 0.14], [0.2, 0.1], [0.34, 0], [0.345, -0.015]], x, y, z, '#2f5148', 1, 24);
    b.lathe([[0.335, -0.012], [0.19, 0.088], [0.06, 0.13]], x, y, z, '#f4e6c4', 1, 24, true);
    glow.ellipsoid(0.07, 0.09, 0.07, x, y + 0.03, z, '#fff0c8', 12);
  }
}

/** The turntable: brushed steel with a brass rim, a line of light under its lip. */
function buildTable(t: GeoBuilder, glow: GeoBuilder): void {
  const R = TABLE_R;
  t.surface = Surf.Metal;
  t.lathe([[0.001, TABLE_H], [R - 0.16, TABLE_H], [R - 0.15, TABLE_H + 0.004]], 0, 0, 0, '#34373c', 1, 72);
  t.surface = Surf.None;
  t.lathe([[R - 0.15, TABLE_H + 0.004], [R - 0.02, TABLE_H + 0.004], [R, TABLE_H - 0.01], [R, 0.05], [R - 0.05, 0.045]], 0, 0, 0, '#b08a42', 1, 72);
  t.lathe([[R - 0.05, 0.045], [R - 0.06, 0]], 0, 0, 0, '#17181a', 1, 72);
  // Low rings and spokes: enough to see it turn.
  for (const r of [0.55, 1.15, 1.75, 2.35]) t.lathe([[r - 0.02, TABLE_H], [r - 0.012, TABLE_H + 0.006], [r + 0.012, TABLE_H + 0.006], [r + 0.02, TABLE_H]], 0, 0, 0, '#5a5f67', 1, 56);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    for (const [r, len] of i % 2 ? ([[2.05, 0.5], [2.52, 0.26]] as const) : ([[0.85, 0.5], [1.45, 0.5], [2.05, 0.5], [2.52, 0.26]] as const)) t.box(len, 0.005, 0.022, Math.cos(a) * r, TABLE_H + 0.0025, Math.sin(a) * r, '#5a5f67', 0, -a, 0);
  }
  glow.lathe([[R - 0.045, 0.028], [R - 0.045, 0.044]], 0, 0, 0, '#ffb65a', 1, 72);
}

/**
 * Paints the sheet behind `art`: an evening over the city after rain, Tanvi's hand-lettered
 * sign, the truck-art wall painting, a poster and a calendar. All drawn here, nothing downloaded.
 */
export function paintShowroomArt(): HTMLCanvasElement {
  const W = 1536;
  const H = 1536;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const rng = new Rng(77);
  const cut = (r: readonly [number, number, number, number], draw: (w: number, h: number) => void): void => {
    g.save();
    g.beginPath();
    g.rect(r[0] * W, (1 - r[3]) * H, (r[2] - r[0]) * W, (r[3] - r[1]) * H);
    g.clip();
    g.translate(r[0] * W, (1 - r[3]) * H);
    draw((r[2] - r[0]) * W, (r[3] - r[1]) * H);
    g.restore();
  };

  cut(ART.evening, (w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h * 0.72);
    sky.addColorStop(0, '#1d2b57');
    sky.addColorStop(0.45, '#5a5a92');
    sky.addColorStop(0.75, '#d98a7c');
    sky.addColorStop(1, '#ffc98a');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      const x = rng.range(0, w);
      const y = rng.range(h * 0.2, h * 0.6);
      const r = rng.range(40, 170);
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, rng.chance(0.5) ? 'rgba(255,190,160,0.22)' : 'rgba(120,110,170,0.25)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.save();
      g.translate(0, y * 0.62);
      g.scale(1, 0.38);
      g.fillRect(x - r, y - r, r * 2, r * 2);
      g.restore();
    }
    // Rows of buildings, the near ones darker; their windows come on.
    for (const [base, lo, hi, col, lit] of [[0.72, 0.2, 0.42, '#8a6f8f', 0.12], [0.76, 0.12, 0.34, '#4d4a70', 0.3], [0.82, 0.08, 0.2, '#262a46', 0.42]] as const) {
      let x = -20;
      while (x < w) {
        const bw = rng.range(46, 130);
        const bh = h * rng.range(lo, hi);
        const y = h * base - bh;
        g.fillStyle = col;
        g.fillRect(x, y, bw, h - y);
        if (rng.chance(0.4)) g.fillRect(x + bw * 0.3, y - 14, bw * 0.22, 16);
        for (let wy = y + 12; wy < h * base; wy += 17) {
          for (let wx = x + 8; wx < x + bw - 10; wx += 15) {
            if (!rng.chance(lit)) continue;
            g.fillStyle = rng.chance(0.75) ? '#ffd58a' : '#bfe0ff';
            g.globalAlpha = rng.range(0.4, 0.95);
            g.fillRect(wx, wy, 7, 9);
            g.globalAlpha = 1;
          }
        }
        x += bw + rng.range(-6, 14);
      }
    }
    // Palms.
    g.lineCap = 'round';
    for (const [px, top, s] of [[w * 0.33, h * 0.36, 1], [w * 0.64, h * 0.42, 0.85], [w * 0.69, h * 0.5, 0.6]] as const) {
      g.strokeStyle = g.fillStyle = '#151a2c';
      g.lineWidth = 9 * s;
      g.beginPath();
      g.moveTo(px + 14 * s, h * 0.86);
      g.quadraticCurveTo(px + 22 * s, h * 0.6, px, top);
      g.stroke();
      for (let i = 0; i < 11; i++) {
        const a = -Math.PI * 1.15 + (i / 10) * Math.PI * 1.3;
        const L = 88 * s;
        const ex = px + Math.cos(a) * L;
        const ey = top + Math.sin(a) * L * 0.7 + 26 * s;
        for (let k = 0; k <= 16; k++) {
          const u = k / 16;
          const bx = px + (ex - px) * u;
          const by = top + (ey - top) * u - Math.sin(u * Math.PI) * 22 * s;
          g.lineWidth = 2.4 * s;
          g.beginPath();
          g.moveTo(bx, by);
          g.lineTo(bx + Math.cos(a) * 8 * s, by + 24 * s * (1 - u * 0.6));
          g.stroke();
        }
      }
    }
    // The street: shopfront glow, soft discs of light, their streaks on the wet road.
    g.fillStyle = '#1b1f30';
    g.fillRect(0, h * 0.82, w, h * 0.18);
    for (let i = 0; i < 46; i++) {
      const x = rng.range(0, w);
      const y = h * rng.range(0.68, 0.81);
      const r = rng.range(5, 18);
      const col = pick(rng, ['255,190,96', '255,120,70', '255,225,170', '120,220,200', '255,90,110']);
      g.fillStyle = `rgba(${col},${rng.range(0.35, 0.8).toFixed(2)})`;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      const st = g.createLinearGradient(0, h * 0.82, 0, h * 0.99);
      st.addColorStop(0, `rgba(${col},0.4)`);
      st.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = st;
      g.fillRect(x - r * 0.45, h * 0.82, r * 0.9, h * 0.17);
    }
  });

  const flower = (x: number, y: number, r: number, petal: string, heart: string): void => {
    g.fillStyle = petal;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.beginPath();
      g.ellipse(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.45, r * 0.27, a, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = heart;
    g.beginPath();
    g.arc(x, y, r * 0.32, 0, Math.PI * 2);
    g.fill();
  };
  const letters = (text: string, x: number, y: number, size: number, fill: string, drop: string, max: number, face = '900'): void => {
    g.font = `${face} ${size}px Georgia, 'Times New Roman', serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = drop;
    for (let i = 6; i > 0; i--) g.fillText(text, x + i, y + i, max);
    g.fillStyle = fill;
    g.fillText(text, x, y, max);
  };

  cut(ART.sign, (w, h) => {
    g.fillStyle = '#7d1f1c';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#e8b548';
    g.lineWidth = 7;
    g.strokeRect(14, 14, w - 28, h - 28);
    g.lineWidth = 2;
    g.strokeRect(24, 24, w - 48, h - 48);
    flower(74, h / 2, 40, '#f0b21e', '#7d1f1c');
    flower(w - 74, h / 2, 40, '#f0b21e', '#7d1f1c');
    letters('TANVI MOTORS', w / 2, h * 0.42, 96, '#ffe7b0', '#2a0c0a', w - 250);
    letters('REPAIR · TYRES · JUGAAD', w / 2, h * 0.76, 34, '#f0c25a', '#2a0c0a', w - 260, '700');
  });

  cut(ART.mural, (w, h) => {
    g.fillStyle = '#1f6a63';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#e8b548';
    g.fillRect(0, 0, w, 16);
    g.fillRect(0, h - 16, w, 16);
    for (let i = 0; i < 24; i++) {
      g.fillStyle = i % 2 ? '#c8402c' : '#f0e2bc';
      g.beginPath();
      g.moveTo(i * 32, 16);
      g.lineTo(i * 32 + 32, 16);
      g.lineTo(i * 32 + 16, 46);
      g.fill();
    }
    flower(96, h * 0.6, 62, '#e8567a', '#ffd76a');
    flower(w - 96, h * 0.6, 62, '#e8567a', '#ffd76a');
    letters('HORN OK', w / 2, h * 0.36, 118, '#ffe7b0', '#0d2f2c', w - 240);
    letters('PLEASE', w / 2, h * 0.66, 118, '#ffc23a', '#0d2f2c', w - 320);
    // Years of hands and oil.
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(30,24,18,${rng.range(0.03, 0.12).toFixed(2)})`;
      g.fillRect(rng.range(0, w), rng.range(0, h), rng.range(4, 60), rng.range(2, 12));
    }
  });

  cut(ART.poster, (w, h) => {
    const s = g.createLinearGradient(0, 0, 0, h);
    s.addColorStop(0, '#f2b45a');
    s.addColorStop(1, '#d2553c');
    g.fillStyle = s;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffe9bc';
    g.beginPath();
    g.arc(w * 0.5, h * 0.42, w * 0.24, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#43305a';
    g.beginPath();
    g.moveTo(0, h * 0.62);
    g.lineTo(w * 0.22, h * 0.4);
    g.lineTo(w * 0.42, h * 0.6);
    g.lineTo(w * 0.68, h * 0.34);
    g.lineTo(w, h * 0.62);
    g.lineTo(w, h);
    g.lineTo(0, h);
    g.fill();
    letters('LONAVALA', w / 2, h * 0.78, 40, '#ffe9bc', '#2a1c3a', w - 30);
    letters('by road', w / 2, h * 0.89, 24, '#f2b45a', '#2a1c3a', w - 30, 'italic 700');
  });

  cut(ART.calendar, (w, h) => {
    g.fillStyle = '#f1e8d2';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#c8402c';
    g.fillRect(0, 0, w, h * 0.42);
    flower(w / 2, h * 0.21, 56, '#ffc23a', '#7d1f1c');
    g.fillStyle = '#4a4036';
    g.font = '700 20px Georgia, serif';
    g.textAlign = 'center';
    for (let i = 0; i < 30; i++) g.fillText(String(i + 1), w * (0.13 + (i % 7) * 0.123), h * (0.53 + Math.floor(i / 7) * 0.1));
  });
  return c;
}
