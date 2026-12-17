import * as THREE from 'three';
import { Rng } from '../core/rng';
import { ALL_KINDS, ObstacleKind, OBSTACLES } from '../data/obstacles';
import { GeoBuilder } from './geo';
import { Surf } from './surfaces';
import { bakeFigure, Figure, zombieLook, type Extra, type Look, type TopStyle, type ZombieKind } from './rig';
import { captureGlass, kaaliPeeli, roundedBox, shapedCar, type CarStyle } from './cars';
import { CrowdBuilder, CrowdMode } from './crowd';
import { bakeSpinningWheels, captureWheels, capturingWheels, pushWheel, richWheel, WheelRig, wheelTarget, wheelTravel, type WheelLook } from './wheels';

/**
 * Low-poly obstacles and roadside vehicles, each built as one vertex-coloured geometry.
 * Vehicles point their nose to -z (the way the player drives) unless `dir` is +1.
 */

const GLASS = '#2f4458';
const HEAD = '#fff3c4';
const TAIL = '#d8321f';

const CHROME_P = '#c9ced4';

/** A wheel on the outside of a body at x (or centred, for bikes). `look` picks the rim and tread. */
function wheel(b: GeoBuilder, x: number, y: number, z: number, r: number, w: number, look: WheelLook = {}): void {
  richWheel(b, x, y, z, r, w, { side: x > 0.05 ? 1 : x < -0.05 ? -1 : 0, ...look });
}

/** A car in traffic. With `taxi`, Mumbai's black-and-yellow taxi. */
export function car(b: GeoBuilder, x: number, z: number, body: string, dir: -1 | 1 = -1, taxi = false, len = 3.9, roofSign: string | null = null, style: CarStyle = 'sedan'): void {
  if (taxi) {
    kaaliPeeli(b, x, z, dir);
    return;
  }
  shapedCar(b, x, z, { style, len, body, dir, roofSign });
}

export function parkedTaxi(b: GeoBuilder, x: number, z: number, side: number): void {
  car(b, x, z, '#1d1d21', side < 0 ? -1 : 1, true);
}

/** Red city bus, 9 m long. */
function bus(b: GeoBuilder, variant: number): void {
  const red = variant === 0 ? '#c8281f' : '#b5361d';
  // Variant 1 is a double-decker, as the city buses in Mumbai (and London) are.
  const deck = variant === 1;
  const H = deck ? 3.9 : 2.5;
  roundedBox(b, 2.45, H, 8.9, 0, 0.4 + H / 2, 0, red, 0.2);
  b.box(2.47, 0.35, 8.92, 0, 0.55, 0, '#3a3a3e');
  b.box(2.5, 0.2, 8.95, 0, 1.55, 0, '#f2efe6');
  // Window band down both sides, windscreen and the route board.
  for (const s of [-1, 1]) b.box(0.05, 0.9, 7.6, s * 1.23, 2.25, 0.3, GLASS);
  b.box(2.2, 1.2, 0.06, 0, 2.15, -4.47, GLASS);
  const top = 0.4 + H;
  const boardY = deck ? top - 0.25 : 2.95;
  b.box(1.6, 0.3, 0.06, 0, boardY, -4.47, '#ffb020');
  b.box(0.4, 0.3, 0.07, 0.6, boardY, -4.48, '#ff7a1a');
  b.box(2.3, 0.25, 0.06, 0, boardY, 4.47, '#1d1d21');
  b.box(2.0, 0.6, 0.06, 0, 2.2, 4.47, GLASS);
  if (deck) {
    // Upper deck: its own window band, the wide front window, a cream line between the decks.
    for (const s of [-1, 1]) b.box(0.05, 0.85, 8.0, s * 1.23, 3.45, 0.1, GLASS);
    b.box(2.2, 0.75, 0.06, 0, 3.35, -4.47, GLASS);
    b.box(2.0, 0.6, 0.06, 0, 3.35, 4.47, GLASS);
    b.box(2.49, 0.12, 8.93, 0, 2.85, 0, '#f2efe6');
  }
  // Doors on the kerb side (left), dark and folded open, with steps.
  for (const dz of [-3.3, 0.6]) {
    b.box(0.06, 1.9, 1.0, -1.24, 1.4, dz, '#2a2c30');
    b.box(0.3, 0.12, 1.0, -1.15, 0.5, dz, '#5d6266');
  }
  // Mirrors on stalks at the front corners.
  for (const s of [-1, 1]) {
    b.box(0.5, 0.05, 0.05, s * 1.4, 2.6, -4.3, '#1d1d21');
    b.box(0.08, 0.45, 0.22, s * 1.62, 2.4, -4.3, '#1d1d21');
  }
  for (const s of [-1, 1]) {
    b.box(0.3, 0.18, 0.06, s * 0.9, 0.9, -4.48, HEAD);
    b.box(0.25, 0.3, 0.06, s * 1.0, 1.0, 4.48, TAIL);
  }
  b.box(2.3, 0.15, 7.5, 0, top + 0.05, 0.3, '#d4d0c6');
  for (const s of [-1, 1]) for (const zz of [-3, 2.6]) wheel(b, s * 1.05, 0.5, zz, 0.5, 0.35, { spokes: 0, rim: '#c9ccd0' });
}

/** How a rider sits: thighs, knees, torso lean, arms to the bars. */
interface RidePose {
  seat: number;
  thigh: number;
  knee: number;
  lean: number;
  arm: number;
}

const RIDE: Record<'scooter' | 'bike' | 'sports', RidePose> = {
  scooter: { seat: 0.9, thigh: -1.1, knee: 1.1, lean: 0.3, arm: -1.25 },
  bike: { seat: 0.93, thigh: -0.95, knee: 1.25, lean: 0.32, arm: -1.25 },
  sports: { seat: 0.99, thigh: -1.0, knee: 1.75, lean: 0.85, arm: -1.55 },
};

/** Bakes a seated rider into `b`, hips at (x, z), facing -z (dir -1) or +z. */
function rider(b: GeoBuilder, look: Look, pose: RidePose, x: number, z: number, dir: -1 | 1): void {
  const f = new Figure({ ...look, rightArm: true }, bakeMat, undefined, true);
  f.pose({ phase: 0, stride: 0, time: 0 });
  // Seated square on the saddle: none of the standing weight shift.
  f.hips.position.x = 0;
  f.hips.rotation.set(0, 0, 0);
  f.torso.rotation.set(0, 0, 0);
  f.head.rotation.set(0, 0, 0);
  for (const leg of [f.legL, f.legR]) leg.rotation.x = pose.thigh;
  for (const shin of [f.shinL, f.shinR]) shin.rotation.x = pose.knee;
  f.legL.rotation.z = 0.12;
  f.legR.rotation.z = -0.12;
  f.torso.rotation.x = pose.lean;
  f.head.rotation.x = -pose.lean * 0.6;
  f.armL.rotation.set(pose.arm, 0, 0.18);
  f.armR.rotation.set(pose.arm, 0, -0.18);
  f.foreL.rotation.x = -0.3;
  f.foreR.rotation.x = -0.3;
  f.root.position.y = pose.seat + 0.1 - 0.84;
  bakeFigure(f, b, x, z, dir < 0 ? Math.PI : 0);
}

const riderLook = (top: string, helmet: string, topStyle: TopStyle = 'jacket'): Look => ({
  skin: '#a06a48', hair: '#1a1410', hairStyle: 'helmet', helmet, top, top2: shade(top, 0.75), topStyle,
  legs: '#2c3140', shoes: '#2a2018', longSleeves: true,
});

/** Motorbike with a rider in a helmet; `box` adds a delivery box on the back. */
function motorbike(b: GeoBuilder, dir: -1 | 1, shirt: string, bike: string, box: string | null): void {
  const f = dir;
  const m = new THREE.Matrix4().makeRotationY(dir < 0 ? 0 : Math.PI);
  if (capturingWheels()) {
    // The bike is built facing -z and turned round: turn its wheels' axles round with it.
    const { result, wheels } = captureWheels(() => twoWheelerGeo('bike', bike, 0));
    b.addBuilt(result, m);
    result.dispose();
    for (const w of wheels) {
      const at = new THREE.Vector3(w.x, w.y, w.z).applyMatrix4(m);
      pushWheel({ ...w, x: at.x, y: at.y, z: at.z });
    }
  } else {
    b.addBuilt(twoWheelerGeo('bike', bike, 0), m);
  }
  rider(b, riderLook(shirt, ['#2a2c33', '#c8281f', '#e8e4d8', '#2c6fb0'][(shirt.charCodeAt(2) ?? 0) % 4]!), RIDE.bike, 0, -f * 0.18, dir);
  if (box) {
    b.box(0.55, 0.5, 0.5, 0, 1.15, -f * 0.62, box);
    b.box(0.57, 0.08, 0.52, 0, 1.42, -f * 0.62, shade(box, 0.75));
  }
}

/** Coats: white with black patches, a brown, a grey. Variants 3 to 5 are the same cows lying down. */
const COW_COATS = ['#ecebe6', '#b48a5f', '#8f8d88'];
/** Festive back cloths and horn paint, as cows wear for a festival. */
const COW_CLOTH = ['#c8281f', '#2f8a4a', '#a8327a'];
const HORN_PAINT = [['#c8281f', '#2e6fb7'], ['#f2a01a', '#c8281f'], ['#2e6fb7', '#f2c230']];

const cowLying = (v: number): boolean => v >= 3;

/** The cow's body, without the head and tail (those move). A brown cow sometimes has a calf. */
function cow(b: GeoBuilder, variant: number): void {
  const v = variant % 3;
  const lying = cowLying(variant);
  const coat = COW_COATS[v]!;
  const dark = shade(coat, 0.7);
  const y0 = lying ? -0.62 : 0;
  // Barrel of the body, the zebu hump, the dewlap hanging under the neck.
  b.box(0.85, 0.8, 1.6, 0, 1.15 + y0, 0.05, coat);
  b.box(0.8, 0.12, 1.5, 0, 0.72 + y0, 0.05, shade(coat, 0.9));
  b.blob(0.3, 0, 1.6 + y0, -0.48, shade(coat, 0.95), 0.9);
  b.box(0.45, 0.45, 0.5, 0, 1.35 + y0, -0.8, coat, 0.35);
  b.box(0.1, 0.42, 0.45, 0, 0.9 + y0, -0.82, shade(coat, 0.92), -0.2);
  if (v === 0) {
    // Black patches on the white cow.
    b.box(0.87, 0.36, 0.5, 0, 1.25 + y0, 0.35, '#2e2a26');
    b.box(0.87, 0.28, 0.3, 0, 1.05 + y0, -0.35, '#2e2a26');
  }
  // A festival cloth over the back with a gold border and little mirrors.
  const cloth = COW_CLOTH[v]!;
  b.box(0.92, 0.55, 0.95, 0, 1.33 + y0, 0.2, cloth);
  b.box(0.93, 0.07, 0.96, 0, 1.08 + y0, 0.2, '#f2c230');
  for (const s of [-1, 1]) for (const z of [-0.1, 0.2, 0.5]) b.box(0.012, 0.07, 0.07, s * 0.47, 1.3 + y0, z, '#e8f2ff');
  // Rope collar with a brass bell, and a marigold garland.
  b.box(0.5, 0.06, 0.5, 0, 1.18 + y0, -0.95, '#c8281f', 0.35);
  b.cylinder(0.08, 0.14, 0, 0.98 + y0, -1.06, '#d8a530', 8, 0.05);
  for (let i = 0; i < 7; i++) {
    const a = (i / 6) * Math.PI;
    b.blob(0.06, Math.cos(a) * 0.27, 1.1 + y0 - Math.sin(a) * 0.16, -0.98, i % 2 ? '#f2a01a' : '#f6c21a');
  }
  if (lying) {
    // Legs folded under, hooves showing.
    for (const s of [-1, 1]) {
      b.box(0.18, 0.16, 0.7, s * 0.5, 0.1, -0.35, dark, 0, s * 0.3, 0);
      b.box(0.18, 0.16, 0.6, s * 0.48, 0.1, 0.55, dark, 0, -s * 0.2, 0);
      b.box(0.17, 0.1, 0.12, s * 0.62, 0.06, -0.72, '#2a2420');
    }
  } else {
    for (const [sx, sz] of [[-0.28, -0.6], [0.28, -0.6], [-0.28, 0.62], [0.28, 0.62]] as const) {
      b.box(0.15, 0.7, 0.15, sx, 0.4, sz, dark);
      b.box(0.17, 0.09, 0.18, sx, 0.045, sz - 0.01, '#2a2420');
    }
    b.box(0.22, 0.14, 0.2, 0, 0.7, 0.45, '#e0a8a0');
  }
  if (v === 1) {
    // A calf at her side.
    const c = new GeoBuilder();
    c.box(0.42, 0.4, 0.8, 0, 0.62, 0, '#c8a070');
    c.box(0.26, 0.28, 0.34, 0, 0.82, -0.5, '#c8a070', 0.2);
    c.box(0.18, 0.12, 0.14, 0, 0.74, -0.68, '#e0b8a8');
    for (const s of [-1, 1]) c.box(0.12, 0.06, 0.08, s * 0.17, 0.92, -0.45, '#9a7450');
    for (const [sx, sz] of [[-0.13, -0.28], [0.13, -0.28], [-0.13, 0.3], [0.13, 0.3]] as const) c.box(0.08, 0.44, 0.08, sx, 0.22, sz, '#9a7450');
    c.box(0.03, 0.3, 0.03, 0, 0.6, 0.42, '#9a7450', -0.3);
    const m = new THREE.Matrix4().makeRotationY(lying ? 0.5 : -0.25).setPosition(lying ? 0.7 : 0.62, 0, lying ? -0.2 : 0.75);
    b.addBuilt(c.build(), m);
  }
}

/** The head, built around the neck pivot (it turns and chews). Painted horns, ears, a pink muzzle. */
export function cowHead(variant: number): THREE.BufferGeometry {
  const v = variant % 3;
  const coat = COW_COATS[v]!;
  const b = new GeoBuilder();
  b.box(0.4, 0.4, 0.52, 0, -0.02, -0.25, v === 0 ? '#2e2a26' : coat, 0.25);
  b.box(0.34, 0.24, 0.24, 0, -0.16, -0.52, '#d9b4a2', 0.25);
  for (const s of [-1, 1]) {
    b.box(0.05, 0.05, 0.02, s * 0.07, -0.16, -0.645, '#3a2420');
    b.box(0.07, 0.07, 0.03, s * 0.21, 0.06, -0.33, '#1c1612');
    b.box(0.25, 0.08, 0.13, s * 0.3, 0.06, -0.12, shade(coat, 0.75), 0, 0, s * -0.3);
    // Painted horns: two bands of colour and a gold tip.
    const [c1, c2] = HORN_PAINT[v]!;
    b.box(0.07, 0.14, 0.07, s * 0.14, 0.24, -0.12, c1!, 0, 0, s * -0.45);
    b.box(0.065, 0.12, 0.065, s * 0.2, 0.36, -0.12, c2!, 0, 0, s * -0.35);
    b.box(0.05, 0.08, 0.05, s * 0.24, 0.46, -0.12, '#f2c230', 0, 0, s * -0.2);
  }
  b.box(0.2, 0.04, 0.06, 0, 0.17, -0.42, '#c8281f');
  return b.build();
}

/** The tail, hanging from its pivot at the rump (it swishes). */
export function cowTail(variant: number): THREE.BufferGeometry {
  const coat = COW_COATS[variant % 3]!;
  const b = new GeoBuilder();
  b.box(0.05, 0.7, 0.05, 0, -0.35, 0.03, shade(coat, 0.8));
  b.box(0.1, 0.16, 0.1, 0, -0.74, 0.03, '#2a2420');
  return b.build();
}

/** Where the head and tail hang on the body. */
export function cowPivots(variant: number): { head: [number, number, number]; tail: [number, number, number] } {
  const y0 = cowLying(variant) ? -0.62 : 0;
  return { head: [0, 1.48 + y0, -1.02], tail: [0, 1.45 + y0, 0.86] };
}

function handcart(b: GeoBuilder, variant: number): void {
  b.box(1.3, 0.12, 1.9, 0, 0.85, 0, '#8a6038');
  for (const s of [-1, 1]) b.box(0.08, 0.2, 1.9, s * 0.65, 0.97, 0, '#6d4a2b');
  for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 14), '#5a3d24', s * 0.72, 0.55, 0.15, 0, 0, Math.PI / 2);
  b.box(0.06, 0.06, 1.0, -0.3, 0.8, -1.4, '#6d4a2b');
  b.box(0.06, 0.06, 1.0, 0.3, 0.8, -1.4, '#6d4a2b');
  b.box(0.1, 0.75, 0.1, 0, 0.45, 0.9, '#6d4a2b');
  const loads = [['#e0412c', '#f08a24', '#e0412c'], ['#4f9a3a', '#7cbc4a', '#3f7d32'], ['#f2c230', '#e8a020', '#f6d84a']][variant]!;
  const rng = new Rng(variant + 9);
  for (let i = 0; i < 14; i++) {
    b.blob(0.17, rng.range(-0.45, 0.45), 1.05 + rng.range(0, 0.2), rng.range(-0.75, 0.75), loads[i % 3]!, 0.9);
  }
  // Canvas shade on a pole.
  b.box(0.05, 1.4, 0.05, 0.5, 1.6, 0.7, '#3a3632');
  b.box(1.2, 0.05, 1.1, 0.2, 2.3, 0.4, variant === 1 ? '#2e6fb7' : '#d8432f', 0.15);
}

function barricade(b: GeoBuilder, variant: number): void {
  const a = variant === 0 ? '#2d5fa8' : '#f07a1a';
  for (const s of [-1, 1]) {
    b.box(0.08, 1.1, 0.5, s * 1.05, 0.55, 0, '#3a3a3e', 0.35);
    b.box(0.08, 1.1, 0.5, s * 1.05, 0.55, 0, '#3a3a3e', -0.35);
  }
  for (let i = 0; i < 8; i++) {
    b.box(0.28, 0.32, 0.06, -0.98 + i * 0.28, 0.95, 0, i % 2 ? '#f4f2ee' : a);
    b.box(0.28, 0.2, 0.06, -0.98 + i * 0.28, 0.55, 0, i % 2 ? a : '#f4f2ee');
  }
  b.box(0.18, 0.18, 0.18, -1.05, 1.22, 0, '#ff5a1f');
}

function puddle(b: GeoBuilder, variant: number): void {
  const rng = new Rng(500 + variant);
  const shape = (rx: number, rz: number, y: number, col: string): void => {
    const s = new THREE.Shape();
    const n = 16;
    const pts = Array.from({ length: n }, () => rng.range(0.82, 1));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = Math.cos(a) * rx * pts[i]!;
      const z = Math.sin(a) * rz * pts[i]!;
      if (i === 0) s.moveTo(x, z);
      else s.lineTo(x, z);
    }
    const g = new THREE.ShapeGeometry(s);
    g.rotateX(-Math.PI / 2);
    b.add(g, col, 0, y, 0);
  };
  shape(1.15, 0.95, 0.012, '#5b5246');
  shape(1.0, 0.82, 0.02, '#6f8796');
  shape(0.55, 0.42, 0.026, '#91a9b6');
  shape(0.32, 0.22, 0.03, '#2b2722');
}

/** Flat irregular blob on the road, as one shape. `pts` sets the wobble of the edge. */
function flatBlob(b: GeoBuilder, rx: number, rz: number, pts: number[], y: number, col: string, ox = 0, oz = 0): void {
  const s = new THREE.Shape();
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = Math.cos(a) * rx * pts[i]! + ox;
    const z = Math.sin(a) * rz * pts[i]! + oz;
    if (i === 0) s.moveTo(x, -z);
    else s.lineTo(x, -z);
  }
  const g = new THREE.ShapeGeometry(s);
  // Lay it flat facing up; shape y was flipped above so `oz` and `z` keep their road meaning.
  g.rotateX(-Math.PI / 2);
  b.add(g, col, 0, y, 0);
}

/**
 * A pothole: a ragged rim of broken asphalt, a sunlit far wall, a dark floor, loose gravel,
 * hairline cracks running out from it, and sometimes muddy water at the bottom.
 */
function pothole(b: GeoBuilder, large: boolean, variant: number): void {
  const def = OBSTACLES[large ? ObstacleKind.LargePothole : ObstacleKind.SmallPothole];
  const rng = new Rng(900 + variant * 31 + (large ? 7 : 0));
  const scale = rng.range(0.86, 1);
  const rx = (def.w / 2) * scale * (large ? 0.92 : 1);
  const rz = (def.h / 2) * scale;
  const n = 26;
  // Edge noise: a few big lumps plus small chips, so no two holes match.
  const lumps = [rng.range(0, 6.28), rng.range(0, 6.28), rng.range(0, 6.28)];
  const edge = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return 0.86 + 0.08 * Math.sin(a * 2 + lumps[0]!) + 0.05 * Math.sin(a * 3 + lumps[1]!) + rng.range(-0.06, 0.06);
  });
  const chips = edge.map((e) => e + rng.range(0.04, 0.2));
  // Cracked, lighter asphalt around the hole, then the broken lip.
  flatBlob(b, rx * 1.25, rz * 1.32, chips.map((c) => c + rng.range(-0.05, 0.08)), 0.008, '#525358');
  flatBlob(b, rx * 1.08, rz * 1.1, chips, 0.012, '#66645f');
  // The hole: far wall catches light, floor is dark, near wall falls into shadow.
  flatBlob(b, rx, rz, edge, 0.016, '#5d5145');
  flatBlob(b, rx * 0.93, rz * 0.84, edge, 0.02, '#342c25', 0, rz * 0.1);
  flatBlob(b, rx * 0.78, rz * 0.62, edge, 0.024, '#211b16', 0, rz * 0.2);
  if (rng.chance(large ? 0.6 : 0.35)) {
    flatBlob(b, rx * 0.55, rz * 0.38, edge.map((e) => e * rng.range(0.85, 1.05)), 0.028, '#5f6a6e', rng.range(-0.1, 0.1), rz * 0.25);
    flatBlob(b, rx * 0.3, rz * 0.16, edge, 0.031, '#8f9ea3', rng.range(-0.1, 0.1), rz * 0.18);
  }
  // Loose gravel and chunks of broken road around the rim.
  const bits = large ? 16 : 9;
  for (let i = 0; i < bits; i++) {
    const a = rng.range(0, Math.PI * 2);
    const d = rng.range(0.7, 1.4);
    const sz = rng.range(0.05, large ? 0.2 : 0.14);
    b.box(sz, sz * 0.5, sz * rng.range(0.7, 1.3), Math.cos(a) * rx * d, sz * 0.25, Math.sin(a) * rz * d, rng.chance(0.5) ? '#77746e' : '#4c4a47', 0, rng.range(0, 3), 0);
  }
  // Hairline cracks running out from the edge.
  const cracks = rng.int(3, large ? 7 : 5);
  for (let i = 0; i < cracks; i++) {
    let a = rng.range(0, Math.PI * 2);
    let x = Math.cos(a) * rx * 0.95;
    let z = Math.sin(a) * rz * 0.95;
    const segs = rng.int(2, 4);
    for (let k = 0; k < segs; k++) {
      a += rng.range(-0.6, 0.6);
      const len = rng.range(0.18, large ? 0.5 : 0.3);
      const nx = x + Math.cos(a) * len;
      const nz = z + Math.sin(a) * len;
      const g = new THREE.PlaneGeometry(0.035, len);
      g.rotateX(-Math.PI / 2);
      g.rotateY(-Math.atan2(nz - z, nx - x) + Math.PI / 2);
      b.add(g, '#26272b', (x + nx) / 2, 0.01, (z + nz) / 2);
      x = nx;
      z = nz;
    }
  }
}

function speedBreaker(b: GeoBuilder, roadW: number): void {
  const n = Math.round(roadW / 0.75);
  const w = roadW / n;
  for (let i = 0; i < n; i++) {
    const x = -roadW / 2 + (i + 0.5) * w;
    b.box(w, 0.13, 0.9, x, 0.065, 0, i % 2 ? '#f2c230' : '#1d1d21');
    b.box(w, 0.06, 0.5, x, 0.16, 0, i % 2 ? '#f2c230' : '#1d1d21');
  }
}

/** New York steam stack: an orange-and-white striped chimney over a manhole. */
function steamVent(b: GeoBuilder, variant: number): void {
  b.cylinder(0.62, 0.04, 0, 0.02, 0, '#2e2f33', 16);
  b.cylinder(0.5, 0.05, 0, 0.04, 0, '#3e4045', 16);
  const h = variant === 0 ? 1.6 : 1.2;
  for (let i = 0; i < 5; i++) {
    const r0 = 0.36 - i * 0.025;
    b.cylinder(r0, h / 5, 0, (i + 0.5) * (h / 5), 0, i % 2 ? '#f4f2ee' : '#f07a1a', 12, r0 - 0.025);
  }
}

export function deliveryTruck(b: GeoBuilder, variant: number): void {
  const box = ['#f4f2ee', '#d9d4c8', '#c9d6df'][variant]!;
  const cab = ['#2b4a8a', '#c8281f', '#3a3a3e'][variant]!;
  roundedBox(b, 2.3, 2.6, 4.6, 0, 1.75, 0.9, box, 0.08);
  roundedBox(b, 2.2, 1.9, 1.7, 0, 1.4, -2.3, cab, 0.18);
  b.box(2.0, 0.8, 0.06, 0, 1.85, -3.16, GLASS);
  b.box(2.3, 0.4, 6.4, 0, 0.45, -0.1, '#2a2a2e');
  for (const s of [-1, 1]) {
    b.box(0.3, 0.16, 0.05, s * 0.85, 0.9, -3.18, HEAD);
    b.box(0.2, 0.3, 0.05, s * 1.0, 0.9, 3.22, TAIL);
    b.box(0.05, 0.6, 0.6, s * 1.16, 1.9, 0.9, cab);
  }
  // Hazard lights on: it is double-parked.
  b.box(0.18, 0.12, 0.05, -0.85, 1.2, 3.22, '#ffb020');
  for (const s of [-1, 1]) for (const zz of [-2.3, 1.6, 2.5]) wheel(b, s * 1.0, 0.45, zz, 0.45, 0.3, { spokes: 0, rim: '#c9ccd0' });
}

/** Someone standing in the road: half of them looking at a phone, the rest looking about. */
function jaywalker(crowd: CrowdBuilder, variant: number): void {
  const shirts = ['#c8281f', '#2b4a8a', '#e8e4da', '#2f9e74'];
  const look = passerbyLook(new Rng(4100 + variant * 31), true);
  look.top = shirts[variant]!;
  look.legs = '#2c3140';
  if (variant === 3) look.extras = [...(look.extras ?? []).filter((e) => e !== 'satchel'), 'backpack'];
  const f = new Figure(look, bakeMat, undefined, 'crowd');
  crowd.add(f, 0, 0, variant % 2 ? 0 : Math.PI, { mode: variant % 2 === 0 ? CrowdMode.Phone : CrowdMode.Idle, seed: 0.2 + variant * 0.21 });
}

function doubleDecker(b: GeoBuilder): void {
  const red = '#c8281f';
  roundedBox(b, 2.5, 4.2, 9.8, 0, 2.4, 0, red, 0.22);
  b.box(2.52, 0.3, 9.82, 0, 0.45, 0, '#2a2a2e');
  for (const s of [-1, 1]) {
    b.box(0.05, 0.9, 8.6, s * 1.26, 1.9, 0.3, GLASS);
    b.box(0.05, 0.9, 9.0, s * 1.26, 3.65, 0.1, GLASS);
  }
  b.box(2.2, 1.0, 0.06, 0, 1.9, -4.92, GLASS);
  b.box(2.2, 0.9, 0.06, 0, 3.65, -4.92, GLASS);
  b.box(1.6, 0.3, 0.06, 0, 4.25, -4.92, '#ffb020');
  b.box(2.52, 0.12, 9.82, 0, 4.55, 0, '#a52019');
  for (const s of [-1, 1]) {
    b.box(0.3, 0.18, 0.06, s * 0.9, 0.85, -4.93, HEAD);
    b.box(0.25, 0.35, 0.06, s * 1.0, 1.0, 4.93, TAIL);
  }
  for (const s of [-1, 1]) for (const zz of [-3.4, 3.0]) wheel(b, s * 1.05, 0.5, zz, 0.5, 0.35, { spokes: 0, rim: '#c9ccd0' });
}

/** Bicycle with a rider; same way as the player. */
function cyclist(b: GeoBuilder, variant: number): void {
  const frame = ['#2f9e74', '#c8281f', '#202226', '#3f7fd0'][variant]!;
  const jacket = ['#f2c230', '#e8e4da', '#3f7fd0', '#f07a1a'][variant]!;
  for (const zz of [-0.55, 0.55]) {
    const t = wheelTarget(b, 0, 0.36, zz, 0.36);
    t.b.add(new THREE.TorusGeometry(0.33, 0.035, 6, 16), '#18181b', t.x, t.y, t.z, 0, Math.PI / 2, 0);
    // Spokes and hub, so you can see the wheels go round.
    for (let k = 0; k < 3; k++) t.b.box(0.012, 0.62, 0.012, t.x, t.y, t.z, '#b8bec4', (k * Math.PI) / 3);
    t.b.box(0.05, 0.06, 0.06, t.x, t.y, t.z, '#8a8e96');
  }
  b.box(0.05, 0.05, 1.1, 0, 0.6, 0, frame, 0.25);
  b.box(0.05, 0.55, 0.05, 0, 0.62, 0.15, frame);
  b.box(0.5, 0.04, 0.04, 0, 1.0, -0.5, '#2a2a2e');
  b.box(0.36, 0.6, 0.28, 0, 1.25, 0.05, jacket, 0.45);
  b.box(0.3, 0.35, 0.45, 0, 0.92, 0.1, '#2c3140');
  b.blob(0.18, 0, 1.68, -0.15, '#f4f2ee', 0.9);
  for (const s of [-1, 1]) b.box(0.09, 0.09, 0.5, s * 0.2, 1.2, -0.3, jacket, 0.6);
}

/** Cones, a red-and-white barrier and a dug-up patch of road. */
function roadworks(b: GeoBuilder, variant: number): void {
  b.box(2.0, 0.02, 1.6, 0, 0.012, 0, '#5a4a3a');
  b.box(1.2, 0.03, 0.8, 0.2, 0.02, 0.1, '#3a2e24');
  for (const [cx, cz] of [[-1.05, -0.95], [1.05, -0.95], [-1.05, 0.95], [1.05, 0.95]] as const) {
    b.cylinder(0.2, 0.7, cx, 0.36, cz, '#f07a1a', 10, 0.04);
    b.cylinder(0.14, 0.12, cx, 0.42, cz, '#f4f2ee', 10, 0.12);
    b.box(0.42, 0.05, 0.42, cx, 0.025, cz, '#2a2a2e');
  }
  const bar = variant === 0 ? '#c8281f' : '#f07a1a';
  for (let i = 0; i < 7; i++) b.box(0.3, 0.22, 0.05, -0.9 + i * 0.3, 0.85, -1.0, i % 2 ? '#f4f2ee' : bar);
  for (const s of [-1, 1]) b.box(0.06, 0.9, 0.06, s * 0.95, 0.45, -1.0, '#3a3a3e');
  b.box(0.2, 0.15, 0.2, 0.95, 1.0, -1.0, '#ffb020');
}

const CAR_COLOURS = ['#c9ccd2', '#9a2b2b', '#2b4a8a', '#e8e4da', '#3c3f45'];
const SHIRTS = ['#e05a47', '#3f7fd0', '#f2c230', '#2f9e74', '#7a4fb3'];
const BIKES = ['#b8262b', '#202226', '#2c5c9e', '#d8d4cc'];
const DELIVERY = ['#f07a1a', '#2f9e74', '#d8432f'];

/** One geometry per obstacle kind and variant. Potholes are drawn separately and get an empty slot. */

/**
 * A shambling zombie: hunched, head tilted, arms reaching toward the player (+z).
 * Torn, faded clothes and grey-green skin. No blood.
 */
const bakeMat = new THREE.MeshBasicMaterial();

/** A road zombie, posed mid-shamble and baked into the obstacle mesh. */
function zombie(crowd: CrowdBuilder, x: number, z: number, v: number): void {
  const kind: ZombieKind = v % 5 === 4 ? 'brute' : v % 3 === 2 ? 'runner' : 'walker';
  const f = new Figure(zombieLook(kind, v), bakeMat, undefined, 'crowd');
  // Road zombies face the oncoming SUV (+z) and shuffle on the spot towards it.
  crowd.add(f, x, z, (v % 3) * 0.25 - 0.25, { mode: CrowdMode.ZombieShuffle, seed: (v * 0.618 + 0.13) % 1 });
}

/**
 * A zombie on a Story footpath: most stand swaying, facing a random way; some shamble up and down
 * a few metres of footpath, from `z` towards smaller z. Returns how much footpath that takes.
 */
export function footpathZombie(crowd: CrowdBuilder, rng: Rng, x: number, z: number, room: number): number {
  const v = rng.int(0, 11);
  const kind: ZombieKind = v % 4 === 3 ? 'brute' : 'walker';
  const f = new Figure(zombieLook(kind, v), bakeMat, undefined, 'crowd');
  const seed = rng.range(0, 6) / 6;
  rng.range(0, 10);
  const ry = rng.range(-Math.PI, Math.PI);
  const range = v % 3 === 0 ? Math.min(room, 1.5 + seed * 2) : 0;
  if (range >= 1.2) {
    crowd.add(f, x, z - range, 0, { mode: CrowdMode.ZombieWalk, seed, speed: 0.32 + seed * 0.2, range });
    return range;
  }
  crowd.add(f, x, z, ry, { mode: CrowdMode.ZombieIdle, seed });
  return 0;
}

function horde(crowd: CrowdBuilder, v: number): void {
  zombie(crowd, -1.15, 0.15, v);
  zombie(crowd, 0.05, -0.3, v + 2);
  zombie(crowd, 1.15, 0.25, v + 4);
}

/** Burnt-out car: scorched paint, rust, broken glass, a flat tyre. */
function wreck(b: GeoBuilder, v: number): void {
  const paint = ['#3a3430', '#4a3a2e', '#33383c'][v]!;
  b.box(1.8, 0.6, 4.0, 0, 0.55, 0, paint, 0, 0, v === 1 ? 0.06 : -0.04);
  b.box(1.6, 0.55, 2.1, 0, 1.12, 0.2, shade(paint, 0.85), 0, 0, v === 1 ? 0.06 : -0.04);
  b.box(1.5, 0.45, 0.05, 0, 1.12, -0.86, '#1a1a1c', 0.4);
  for (const s of [-1, 1]) b.box(0.05, 0.4, 1.8, s * 0.81, 1.13, 0.2, '#1c1c1e');
  // Rust and scorch patches.
  b.box(0.7, 0.04, 0.9, 0.3, 0.87, -1.3, '#7a3f22');
  b.box(0.5, 0.04, 0.6, -0.4, 1.41, 0.5, '#6b3a20');
  b.box(0.9, 0.05, 0.5, -0.2, 0.86, 1.5, '#1e1a18');
  // Crumpled bonnet up at an angle.
  b.box(1.6, 0.06, 1.0, 0, 0.98, -1.55, shade(paint, 1.1), -0.35);
  for (const sx of [-1, 1]) for (const zz of [1.3, -1.3]) {
    const flat = sx === 1 && zz > 0;
    wheel(b, sx * 0.82, flat ? 0.26 : 0.34, zz, 0.34, 0.24, { rim: '#7a6a5c' });
  }
  if (v === 2) b.box(0.4, 0.3, 0.4, -1.2, 0.15, 1.6, '#5a5048');
}

/** One zombie on its own (on-foot sections), facing +z. */

/** The swing sweeps a held weapon towards -x, so a blade's edge and a bat's face look that way. */
function bladeShape(pts: Array<[number, number]>): THREE.Shape {
  const sh = new THREE.Shape();
  sh.moveTo(pts[0]![0], pts[0]![1]);
  for (const [x, y] of pts.slice(1)) sh.lineTo(x, y);
  sh.closePath();
  return sh;
}

/** A flat piece cut from an outline drawn in (x across, z along), `t` thick, centred on y = 0. */
function plate(b: GeoBuilder, pts: Array<[number, number]>, t: number, colour: string, bevel = 0): void {
  const g = new THREE.ExtrudeGeometry(bladeShape(pts.map(([x, z]) => [x, -z])), {
    depth: t, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 4,
  });
  g.translate(0, 0, -t / 2);
  // Outline drawn in x/y (y = -z), extruded along z: turn it so the outline lies in x/z.
  b.add(g, colour, 0, 0, 0, -Math.PI / 2, 0, 0);
}

/**
 * The weapon Raj holds, with the grip at the origin and the weapon running along +z. It is carried
 * in his right hand (see foot3d), so the hand that holds it is his own.
 */
export function weaponGeo(id: 'bat' | 'machete' | 'axe'): THREE.BufferGeometry {
  const b = new GeoBuilder();
  const was = GeoBuilder.soft;
  GeoBuilder.soft = true;
  const rod = (r0: number, r1: number, len: number, z: number, col: string, seg = 10): void =>
    b.add(new THREE.CylinderGeometry(r1, r0, len, seg), col, 0, 0, z, Math.PI / 2, 0, 0);
  if (id === 'bat') {
    // A cricket bat: a rubber-gripped cane handle spliced into a willow blade with a ridged back.
    rod(0.017, 0.018, 0.34, 0.02, '#c9a06a');
    rod(0.021, 0.022, 0.26, 0.0, '#1f2024', 12);
    for (const z of [-0.1, -0.05, 0, 0.05, 0.1]) rod(0.0225, 0.0225, 0.012, z, '#34363c', 12);
    b.ellipsoid(0.023, 0.023, 0.014, 0, 0, -0.135, '#1f2024', 10);
    // Blade: the face looks along -x, so the width runs in y and the thickness in x.
    const z0 = 0.19, len = 0.56;
    b.rbox(0.03, 0.108, len, 0.004, 0, z0 + len / 2, '#dcc08c', 0.01, 2);
    // The ridged back, thickest a third of the way down, and the shoulders where the handle goes in.
    b.ellipsoid(0.024, 0.04, 0.24, 0.018, 0, z0 + len * 0.58, '#d3b580', 12);
    b.ellipsoid(0.02, 0.054, 0.045, 0.006, 0, z0 + 0.02, '#cfb07a', 10);
    // Grain lines down the face, a maker's sticker and a scuffed toe.
    for (const y of [-0.03, 0.0, 0.035]) b.box(0.002, 0.003, len * 0.9, -0.0115, y, z0 + len * 0.52, '#c6a674');
    b.box(0.002, 0.08, 0.11, -0.0118, 0, z0 + 0.12, '#1d3f78');
    b.box(0.0022, 0.06, 0.02, -0.012, 0, z0 + 0.1, '#e8e2d2');
    b.rbox(0.032, 0.11, 0.05, 0.004, 0, z0 + len - 0.03, '#b89a68', 0.012, 2);
  } else if (id === 'axe') {
    // Fire axe: a long oval hickory haft, a red head with a ground steel edge and a pick at the back.
    b.add(new THREE.CylinderGeometry(0.022, 0.026, 0.86, 10), '#8f6236', 0, 0, 0.33, Math.PI / 2, 0, 0);
    rod(0.028, 0.028, 0.16, -0.02, '#2a2a2e', 12);
    b.ellipsoid(0.03, 0.03, 0.02, 0, 0, -0.1, '#2a2a2e', 10);
    const hz = 0.72;
    plate(b, [[0.04, hz - 0.05], [-0.1, hz - 0.08], [-0.17, hz - 0.11], [-0.18, hz + 0.08], [-0.1, hz + 0.05], [0.04, hz + 0.05], [0.18, hz + 0.01], [0.18, hz - 0.01]], 0.028, '#c4271d', 0.004);
    plate(b, [[-0.15, hz - 0.1], [-0.185, hz - 0.115], [-0.195, hz + 0.088], [-0.16, hz + 0.075]], 0.03, '#dfe3e8');
    rod(0.03, 0.03, 0.1, hz, '#2a2a2e', 10);
  } else {
    // Machete: riveted black handle, a short guard and a long blade that widens before its tip.
    b.rbox(0.028, 0.022, 0.15, 0, 0, 0.0, '#1c1c1f', 0.008, 2);
    for (const z of [-0.04, 0.02]) b.cylinder(0.006, 0.026, 0, -0.013, z, '#b8bcc0', 6);
    b.rbox(0.05, 0.026, 0.018, -0.008, 0, 0.085, '#2a2a2e', 0.006, 1);
    plate(b, [[0.012, 0.09], [-0.03, 0.09], [-0.046, 0.3], [-0.058, 0.52], [-0.05, 0.6], [-0.02, 0.65], [0.012, 0.6]], 0.006, '#b4bac0');
    plate(b, [[-0.03, 0.095], [-0.042, 0.095], [-0.058, 0.52], [-0.05, 0.6], [-0.04, 0.59], [-0.046, 0.52], [-0.034, 0.3]], 0.0064, '#e6eaee');
    b.box(0.01, 0.007, 0.48, 0.006, 0, 0.36, '#8e959c');
  }
  GeoBuilder.soft = was;
  return b.build();
}

/**
 * A service pistol, gripped at the origin with the barrel along +z: a dark slide with serrations
 * and sights over a polymer frame, a trigger guard and a textured grip raked back.
 */
export function pistolGeo(): THREE.BufferGeometry {
  const b = new GeoBuilder();
  const was = GeoBuilder.soft;
  GeoBuilder.soft = true;
  b.rbox(0.03, 0.034, 0.19, 0, 0.058, 0.07, '#2b2d32', 0.006, 2);
  for (let i = 0; i < 5; i++) b.box(0.031, 0.022, 0.003, 0, 0.06, -0.015 + i * 0.008, '#1c1d21');
  b.rbox(0.026, 0.026, 0.16, 0, 0.03, 0.075, '#202226', 0.005, 1);
  b.box(0.006, 0.008, 0.008, 0, 0.078, 0.155, '#d8d8d0');
  b.box(0.022, 0.008, 0.01, 0, 0.078, -0.012, '#1c1d21');
  b.cylinder(0.006, 0.01, 0, 0.058, 0.166, '#0c0c0e', 8);
  b.add(new THREE.CylinderGeometry(0.006, 0.006, 0.012, 8), '#0c0c0e', 0, 0.058, 0.166, Math.PI / 2, 0, 0);
  // Grip, raked back, with a darker textured panel; trigger and its guard.
  b.rbox(0.028, 0.11, 0.045, 0, -0.025, -0.005, '#26282c', 0.008, 2, 0.28, 0, 0);
  b.rbox(0.03, 0.07, 0.03, 0, -0.03, -0.01, '#18191c', 0.006, 1, 0.28, 0, 0);
  b.box(0.006, 0.006, 0.05, 0, 0.0, 0.055, '#202226');
  b.box(0.006, 0.03, 0.006, 0, 0.012, 0.08, '#202226');
  b.box(0.005, 0.022, 0.005, 0, 0.012, 0.05, '#3a3c40');
  GeoBuilder.soft = was;
  return b.build();
}

/**
 * An army truck left at a roadblock, olive drab, nose to +z: a square cab with a split windscreen,
 * grille, bumper and lamps in the wings, mudguards over every wheel, a steel-sided bed under an
 * arched canvas tilt with its hoops showing, a spare wheel and jerrycans. `len` is bumper to tailgate.
 */
export function armyTruck(b: GeoBuilder, x: number, z: number, len: number, seed: number, halfWidth = 1.2): void {
  const olive = seed % 2 ? '#4f5a3c' : '#56603f';
  const dark = '#2c3024';
  const canvas = seed % 2 ? '#6a6a4a' : '#626646';
  // The mirrors stick out past the body: the body leaves room for them inside its footprint.
  const hw = halfWidth - 0.12;
  const front = z + len / 2;
  const back = z - len / 2;
  const cabL = 2.0;
  const bedL = len - cabL - 0.3;
  const bedZ = front - cabL - 0.3 - bedL / 2;
  const rWheel = 0.52;
  // Frame rails and the fuel tank under the cab.
  for (const s of [-1, 1]) b.box(0.14, 0.22, len - 0.6, x + s * 0.55, 0.78, z, dark);
  b.rbox(0.5, 0.4, 0.9, x - hw + 0.3, 0.75, front - cabL + 0.1, '#3a4030', 0.08, 1);
  // Cab: body, the bonnet's slope, windscreen in two panes, doors with windows, roof.
  b.rbox(hw * 2, 1.45, cabL, x, 1.6, front - cabL / 2, olive, 0.1, 2);
  b.rbox(hw * 2 - 0.1, 0.55, 0.9, x, 1.1, front - 0.25, olive, 0.08, 2);
  for (const s of [-1, 1]) b.box(hw - 0.2, 0.62, 0.05, x + s * (hw / 2 - 0.02), 1.95, front + 0.01, '#33465a');
  b.box(0.08, 0.66, 0.06, x, 1.95, front + 0.02, dark);
  for (const s of [-1, 1]) {
    b.box(0.05, 0.55, 0.85, x + s * (hw + 0.01), 1.95, front - 0.8, '#33465a');
    b.box(0.04, 0.04, 1.6, x + s * (hw + 0.03), 1.25, front - 1.0, dark);
    // Mirror on an arm, a wing lamp, a mudguard over the front wheel.
    b.box(0.12, 0.04, 0.04, x + s * (hw + 0.06), 2.1, front - 0.15, dark);
    b.box(0.05, 0.28, 0.16, x + s * (hw + 0.12), 2.0, front - 0.15, '#1c1e22');
    b.add(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12), '#e8e2c4', x + s * (hw - 0.3), 1.0, front + 0.33, Math.PI / 2, 0, 0);
    b.rbox(0.42, 0.12, 1.25, x + s * (hw - 0.12), 1.12, front - 0.55, olive, 0.05, 1);
  }
  // Grille slats, the bumper, the tow hooks and the unit's number on the bumper.
  for (let i = 0; i < 6; i++) b.box(0.9, 0.04, 0.03, x, 0.92 + i * 0.075, front + 0.2, dark);
  b.rbox(hw * 2 + 0.1, 0.22, 0.22, x, 0.62, front + 0.28, '#2a2e22', 0.04, 1);
  for (const s of [-1, 1]) b.box(0.08, 0.08, 0.12, x + s * 0.7, 0.62, front + 0.42, '#b02a20');
  b.box(0.36, 0.11, 0.01, x - 0.6, 0.64, front + 0.395, '#e8e4d0');
  b.box(hw * 2 - 0.1, 0.08, cabL - 0.2, x, 2.36, front - cabL / 2, shade(olive, 0.85));
  // The bed: steel sides with ribs, then the canvas tilt over hoops.
  b.box(hw * 2, 0.12, bedL, x, 1.02, bedZ, dark);
  for (const s of [-1, 1]) {
    b.box(0.06, 0.6, bedL, x + s * hw, 1.38, bedZ, olive);
    for (let k = 0; k <= 4; k++) b.box(0.08, 0.6, 0.06, x + s * (hw + 0.02), 1.38, bedZ - bedL / 2 + 0.1 + (k * (bedL - 0.2)) / 4, shade(olive, 0.8));
    b.box(0.05, 1.0, bedL - 0.04, x + s * (hw - 0.01), 2.15, bedZ, canvas);
  }
  const arch = new THREE.CylinderGeometry(hw, hw, bedL, 14, 1, true, -Math.PI / 2, Math.PI);
  b.add(arch, canvas, x, 2.62, bedZ, -Math.PI / 2, 0, 0);
  for (let k = 0; k <= 3; k++) {
    const hz = bedZ - bedL / 2 + 0.15 + (k * (bedL - 0.3)) / 3;
    b.add(new THREE.TorusGeometry(hw + 0.015, 0.025, 4, 14, Math.PI), shade(canvas, 0.78), x, 2.62, hz, 0, 0, 0);
  }
  b.box(hw * 2, 0.95, 0.04, x, 2.15, bedZ + bedL / 2 - 0.02, canvas);
  // The back: tailgate with its chains, the flap rolled up, a spare wheel and jerrycans.
  b.box(hw * 2, 0.6, 0.08, x, 1.38, bedZ - bedL / 2, olive);
  b.rbox(hw * 2 - 0.1, 0.18, 0.18, x, 2.95, bedZ - bedL / 2 - 0.02, shade(canvas, 0.9), 0.08, 1, 0, 0, Math.PI / 2);
  for (const s of [-1, 1]) {
    b.box(0.12, 0.12, 0.06, x + s * (hw - 0.25), 1.15, bedZ - bedL / 2 - 0.06, '#b02a20');
    b.rbox(0.26, 0.42, 0.18, x + s * (hw - 0.45), 1.42, bedZ - bedL / 2 - 0.15, '#4a5236', 0.04, 1);
  }
  // A tool box slung under the bed.
  b.rbox(0.36, 0.34, 0.9, x - hw + 0.25, 0.78, bedZ + bedL / 2 - 0.6, '#3a4030', 0.04, 1);
  // Wheels: one axle at the front, two at the back with mudguards over them.
  for (const wz of [front - 0.75, back + 0.8, back + 1.9]) {
    for (const s of [-1, 1]) {
      richWheel(b, x + s * (hw - 0.22), rWheel, wz, rWheel, 0.34, { side: s as 1 | -1, fixed: true, spokes: 0, rim: '#4a5236', tread: 'chunky', lite: true });
      if (wz < front - 1) b.rbox(0.42, 0.08, 1.2, x + s * (hw - 0.22), rWheel * 2 + 0.06, wz, dark, 0.03, 1);
    }
  }
}

/**
 * A state transport bus, red with a cream band, stalled with its door open; nose to +z. Rounded
 * body, a window band down both sides with pillars, a two-pane windscreen with the destination
 * board above, roof rack, bumpers, lamps, and proper wheels in arches.
 */
export function stBus(b: GeoBuilder, x: number, z: number, len: number, seed: number): void {
  const red = seed % 2 ? '#b8322a' : '#c23a2c';
  const cream = '#ece0c0';
  const hw = 1.25;
  const front = z + len / 2;
  const back = z - len / 2;
  const axles = [front - 1.4, back + 2.0];
  const rW = 0.52;
  // The body above the wheel arches, and the skirt below it in pieces between the arches, so the
  // wheels show in their openings instead of hiding behind a panel.
  b.rbox(hw * 2, 1.85, len, x, 2.03, z, red, 0.22, 2);
  const cuts = [back, axles[1]! - 0.68, axles[1]! + 0.68, axles[0]! - 0.68, axles[0]! + 0.68, front];
  for (let i = 0; i < cuts.length; i += 2) {
    const z0 = cuts[i]!;
    const z1 = cuts[i + 1]!;
    b.rbox(hw * 2, 0.62, z1 - z0, x, 0.85, (z0 + z1) / 2, '#3a3a3e', 0.06, 1);
  }
  // The arches' dark wells, inside the body behind each wheel.
  for (const wz of axles) b.box(hw * 2 - 0.5, 0.65, 1.3, x, 0.95, wz, '#141416');
  b.box(hw * 2 + 0.03, 0.16, len - 0.2, x, 1.62, z, cream);
  b.rbox(hw * 2 - 0.1, 0.16, len - 0.5, x, 3.0, z, shade(cream, 0.92), 0.06, 1);
  for (const s of [-1, 1]) {
    // Windows with pillars between, a few of them broken out.
    b.box(0.04, 0.78, len - 1.6, x + s * (hw + 0.005), 2.2, z - 0.3, '#24313e');
    for (let k = 0; k <= 9; k++) b.box(0.05, 0.8, 0.09, x + s * (hw + 0.01), 2.2, back + 0.5 + (k * (len - 1.6)) / 9, red);
    b.box(0.03, 0.06, len - 1.6, x + s * (hw + 0.02), 2.62, z - 0.3, cream);
    // Roof rack rails.
    b.box(0.05, 0.12, len - 1.2, x + s * (hw - 0.15), 3.16, z, '#2a2a2e');
  }
  // The door, open, on the left behind the front wheel.
  b.box(0.04, 1.9, 0.95, x - hw - 0.01, 1.4, front - 1.7, '#1a1e24');
  b.box(0.08, 1.8, 0.45, x - hw - 0.3, 1.4, front - 2.1, '#24313e', 0, 0.9, 0);
  // Front: split windscreen, the board, lamps, the bumper and the plate.
  for (const sx of [-1, 1]) b.box(hw - 0.15, 1.05, 0.05, x + sx * (hw / 2 - 0.02), 2.2, front + 0.005, '#2c3e50');
  b.box(0.08, 1.1, 0.06, x, 2.2, front + 0.01, red);
  b.box(1.9, 0.32, 0.05, x, 2.92, front + 0.01, '#1a1a1c');
  b.box(1.3, 0.16, 0.06, x, 2.92, front + 0.02, '#f2a020');
  for (const sx of [-1, 1]) {
    b.add(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 12), '#f4efd8', x + sx * (hw - 0.3), 1.05, front + 0.02, Math.PI / 2, 0, 0);
    b.box(0.26, 0.3, 0.05, x + sx * (hw - 0.3), 1.0, back - 0.01, '#d8321f');
  }
  b.rbox(hw * 2 + 0.08, 0.24, 0.2, x, 0.68, front + 0.08, '#2a2a2e', 0.05, 1);
  b.rbox(hw * 2 + 0.08, 0.24, 0.2, x, 0.68, back - 0.08, '#2a2a2e', 0.05, 1);
  b.box(0.5, 0.14, 0.02, x, 0.86, front + 0.11, '#f2c230');
  // Back: the rear window and the ladder to the roof.
  b.box(hw * 2 - 0.4, 0.7, 0.04, x, 2.25, back - 0.005, '#24313e');
  for (let k = 0; k < 6; k++) b.box(0.4, 0.04, 0.05, x + 0.7, 1.0 + k * 0.35, back - 0.06, '#2a2a2e');
  // Wheels in their arches.
  for (const wz of axles) {
    for (const s of [-1, 1]) richWheel(b, x + s * (hw - 0.2), rW, wz, rW, 0.32, { side: s as 1 | -1, fixed: true, spokes: 0, rim: '#c9ccd0', lite: true });
  }
}

/** A red jerrycan: the fuel pickup in Story Mode. */
export type TentStyle = 'army' | 'relief' | 'medical' | 'mess';

/**
 * A relief-camp tent, door to +z before `ry` turns it: canvas walls, a pitched roof whose fly
 * overhangs the walls, stitched seams, a mud-stained skirt, the door flap rolled up over a dark
 * doorway, net windows down the sides and guy ropes to pegs. The mess tent is open-sided: the
 * fly on poles over the tables. Some tents carry a blue tarpaulin thrown over the roof for rain.
 * Stays inside w by d (plus the overhang and ropes, under half a metre).
 */
export function campTent(b: GeoBuilder, x: number, z: number, w: number, d: number, ry: number, style: TentStyle, seed: number): void {
  const t = new GeoBuilder();
  t.surface = Surf.Fabric;
  // On Low, the shape and the doorway only: no windows, seams, ropes or tied flap.
  const fine = !GeoBuilder.lowDetail;
  const canvas = style === 'medical' ? '#e4e0d4' : style === 'relief' ? '#cfc6a8' : ['#5f6a48', '#66704c', '#59633f'][seed % 3]!;
  const roof = shade(canvas, 0.9);
  const seam = shade(canvas, 0.72);
  const wh = style === 'mess' ? 2.1 : 1.35;
  const rise = Math.min(1.5, w * 0.34);
  const rh = wh + rise;
  const hw = w / 2 - 0.25;
  const hd = d / 2 - 0.25;
  if (style === 'mess') {
    // Poles at the corners and down the middle of each side, and the ridge poles at the ends.
    for (const sx of [-1, 1]) for (const sz of [-1, 0, 1]) t.cylinder(0.05, wh, sx * hw, wh / 2, sz * hd, '#7a6a4a', 6);
    for (const sz of [-1, 1]) t.cylinder(0.05, rh, 0, rh / 2, sz * hd, '#7a6a4a', 6);
    // A short valance hanging from the eaves.
    for (const sx of [-1, 1]) t.box(0.03, 0.25, hd * 2 + 0.5, sx * (hw + 0.12), wh - 0.1, 0, seam);
  } else {
    // Walls, a little in from the eaves, with the bottom dark from mud splash.
    t.box(hw * 2, wh, hd * 2, 0, wh / 2, 0, canvas);
    t.surface = Surf.Generic;
    t.box(hw * 2 + 0.02, 0.2, hd * 2 + 0.02, 0, 0.1, 0, '#4a3e2e');
    t.surface = Surf.Fabric;
    // The gable ends.
    const tri = new THREE.Shape();
    tri.moveTo(-hw, 0);
    tri.lineTo(hw, 0);
    tri.lineTo(0, rise);
    tri.closePath();
    const gable = new THREE.ExtrudeGeometry(tri, { depth: hd * 2, bevelEnabled: false });
    gable.translate(0, 0, -hd);
    t.add(gable, canvas, 0, wh, 0);
    // Doorway: dark, the flap rolled up above it and tied.
    t.surface = Surf.Generic;
    t.box(0.95, 1.75, 0.03, 0, 0.875, hd + 0.01, '#16140f');
    t.surface = Surf.Fabric;
    t.add(new THREE.CylinderGeometry(0.1, 0.1, 1.1, 8), seam, 0, 1.86, hd + 0.08, 0, 0, Math.PI / 2);
    if (fine) for (const sx of [-1, 1]) t.box(0.04, 0.25, 0.04, sx * 0.38, 1.82, hd + 0.17, '#d8d0b8');
    // Net windows with their flaps rolled up, down each side.
    const nWin = fine ? Math.max(1, Math.floor((hd * 2) / 1.6)) : 0;
    for (const sx of [-1, 1])
      for (let i = 0; i < nWin; i++) {
        const wz = -hd + ((i + 0.5) * hd * 2) / nWin;
        t.surface = Surf.Generic;
        t.box(0.03, 0.42, 0.62, sx * (hw + 0.01), 0.98, wz, '#2a2c26');
        t.surface = Surf.Fabric;
        t.add(new THREE.CylinderGeometry(0.06, 0.06, 0.7, 6), seam, sx * (hw + 0.05), 1.24, wz, Math.PI / 2);
      }
    if (style === 'medical') {
      // A green first-aid cross on a white panel up in the gable over the door.
      const cy = wh + rise * 0.6;
      t.surface = Surf.Generic;
      t.box(0.56, 0.56, 0.03, 0, cy, hd + 0.02, '#f6f4ee');
      t.box(0.4, 0.12, 0.04, 0, cy, hd + 0.03, '#2f9e5a');
      t.box(0.12, 0.4, 0.04, 0, cy, hd + 0.03, '#2f9e5a');
      t.surface = Surf.Fabric;
    }
  }
  // The fly: two panels from the ridge, overhanging the walls and the ends, with seams.
  const a = Math.atan2(rise, hw);
  const L = hw / Math.cos(a) + 0.4;
  for (const s of [-1, 1]) {
    const cx = s * Math.cos(a) * (L / 2);
    const cy = rh + 0.04 - Math.sin(a) * (L / 2);
    t.box(L, 0.05, hd * 2 + 0.5, cx, cy, 0, roof, 0, 0, -s * a);
    if (fine) for (const sz of [-1, 1]) t.box(L, 0.06, 0.05, cx, cy + 0.005, sz * hd * 0.34, seam, 0, 0, -s * a);
    // Guy ropes from the eaves out to pegs, two to a side.
    const ex = s * (Math.cos(a) * L);
    const ey = rh + 0.04 - Math.sin(a) * L;
    for (const sz of fine ? [-1, 1] : []) {
      const pz = sz * hd * 0.6;
      const px = ex + s * 0.45;
      const len = Math.hypot(px - ex, ey);
      t.surface = Surf.Generic;
      t.box(0.02, len, 0.02, (ex + px) / 2, ey / 2, pz, '#d8d0b8', 0, 0, Math.atan2(s * 0.45, ey));
      t.box(0.05, 0.12, 0.05, px, 0.06, pz, '#5a4a32');
      t.surface = Surf.Fabric;
    }
  }
  t.box(0.08, 0.08, hd * 2 + 0.55, 0, rh + 0.06, 0, seam);
  if (style === 'medical') {
    // And on the roof, for anyone looking down.
    const k = L * 0.45;
    const cx = Math.cos(a) * k;
    const cy = rh + 0.075 - Math.sin(a) * k;
    t.surface = Surf.Generic;
    t.box(1.1, 0.02, 1.1, cx, cy, 0, '#f6f4ee', 0, 0, -a);
    t.box(0.8, 0.03, 0.22, cx, cy + 0.01, 0, '#2f9e5a', 0, 0, -a);
    t.box(0.22, 0.03, 0.8, cx, cy + 0.01, 0, '#2f9e5a', 0, 0, -a);
  }
  // A blue tarpaulin thrown over one side of the roof against the rain, roped down.
  if (style !== 'medical' && seed % 3 === 0) {
    const s = seed % 2 ? 1 : -1;
    t.box(L * 0.85, 0.06, hd * 1.3, s * Math.cos(a) * L * 0.45, rh + 0.08 - Math.sin(a) * L * 0.45, hd * 0.15, '#2f68a8', 0.03, 0, -s * a);
  }
  const geo = t.build();
  const m = new THREE.Matrix4().makeRotationY(ry);
  m.setPosition(x, 0, z);
  b.addBuilt(geo, m);
  geo.dispose();
}

export function fuelCanGeo(): THREE.BufferGeometry {
  const b = new GeoBuilder();
  b.box(0.62, 0.78, 0.3, 0, 0, 0, '#c8281f');
  b.box(0.64, 0.06, 0.32, 0, -0.2, 0, '#9a1d16');
  b.box(0.64, 0.06, 0.32, 0, 0.16, 0, '#9a1d16');
  b.box(0.36, 0.1, 0.12, -0.08, 0.46, 0, '#2a2a2e');
  b.cylinder(0.07, 0.16, 0.2, 0.46, 0, '#e8c33a', 8);
  return b.build();
}

/** Obstacles that are people or zombies: their geometry is a crowd, drawn with the animated crowd material. */
export const ANIMATED_KINDS: ReadonlySet<ObstacleKind> = new Set([ObstacleKind.Zombie, ObstacleKind.Horde, ObstacleKind.Jaywalker]);
/** Obstacles that drive along the road: drawn with the traffic material, which turns their wheels. */
export const TRAFFIC_KINDS: ReadonlySet<ObstacleKind> = new Set(ALL_KINDS.filter((k) => OBSTACLES[k].motion !== 0));

export function buildObstacleGeos(roadW: number): THREE.BufferGeometry[][] {
  const out: THREE.BufferGeometry[][] = [];
  for (const kind of ALL_KINDS) {
    const list: THREE.BufferGeometry[] = [];
    for (let v = 0; v < OBSTACLES[kind].variants; v++) {
      const b = new GeoBuilder();
      const crowd = new CrowdBuilder();
      const draw = (): void => {
        switch (kind) {
          case ObstacleKind.SmallPothole: pothole(b, false, v); break;
          case ObstacleKind.LargePothole: pothole(b, true, v); break;
          case ObstacleKind.Puddle: puddle(b, v); break;
          case ObstacleKind.Cow: cow(b, v); break;
          case ObstacleKind.Handcart: handcart(b, v); break;
          case ObstacleKind.SpeedBreaker: speedBreaker(b, roadW); break;
          case ObstacleKind.Barricade: barricade(b, v); break;
          case ObstacleKind.Biker: motorbike(b, 1, SHIRTS[v % SHIRTS.length]!, BIKES[v % BIKES.length]!, null); break;
          case ObstacleKind.Bus: bus(b, v); break;
          case ObstacleKind.Taxi: car(b, 0, 0, '#1d1d21', -1, true); break;
          case ObstacleKind.DeliveryBike: motorbike(b, -1, SHIRTS[(v + 2) % SHIRTS.length]!, '#2a2c30', DELIVERY[v % DELIVERY.length]!); break;
          case ObstacleKind.StoppedCar: car(b, 0, 0, CAR_COLOURS[v % CAR_COLOURS.length]!, -1, false, v % 2 ? 3.7 : 4.1, null, v % 2 ? 'hatch' : 'sedan'); break;
          case ObstacleKind.SteamVent: steamVent(b, v); break;
          case ObstacleKind.DeliveryTruck: deliveryTruck(b, v); break;
          case ObstacleKind.Jaywalker: jaywalker(crowd, v); break;
          case ObstacleKind.YellowCab: car(b, 0, 0, v ? '#f2b705' : '#f6c21a', -1, false, 4.6, '#f4f2ee'); break;
          case ObstacleKind.Cyclist: cyclist(b, v); break;
          case ObstacleKind.DoubleDecker: doubleDecker(b); break;
          case ObstacleKind.Roadworks: roadworks(b, v); break;
          case ObstacleKind.BlackCab: shapedCar(b, 0, 0, { style: 'london', len: 4.4, body: '#141416', roofSign: '#ffb020', vintage: true }); break;
          case ObstacleKind.Zombie: zombie(crowd, 0, 0, v); break;
          case ObstacleKind.Horde: horde(crowd, v); break;
          case ObstacleKind.Wreck: wreck(b, v); break;
          default: break;
        }
      };
      const motion = OBSTACLES[kind].motion;
      if (ANIMATED_KINDS.has(kind)) {
        draw();
        list.push(crowd.build());
      } else if (motion !== 0) {
        // Moving traffic: wheels turn with the distance it covers (see wheels.ts).
        const { wheels } = captureWheels(draw);
        list.push(bakeSpinningWheels(b.build(), wheels, motion));
      } else {
        draw();
        list.push(b.build());
      }
    }
    out[kind] = list;
  }
  return out;
}

function shade(hex: string, k: number): string {
  const c = new THREE.Color(hex);
  c.multiplyScalar(k);
  return `#${c.getHexString()}`;
}

/** Player vehicles other than the auto, as one geometry each (nose to -z, wheels on y = 0). */
/** A boxy delivery van, nose to -z: short bonnet, tall cargo body, sliding door line. */
export function deliveryVan(b: GeoBuilder, body: string): void {
  roundedBox(b, 1.9, 1.78, 3.5, 0, 1.31, 0.62, body, 0.14);
  roundedBox(b, 1.86, 0.78, 1.0, 0, 0.82, -1.82, body, 0.16);
  // Sloped windscreen between the bonnet and the roof, and cab side windows.
  b.box(1.66, 0.78, 0.05, 0, 1.62, -1.2, GLASS, 0.55);
  for (const s of [-1, 1]) {
    b.box(0.04, 0.5, 0.7, s * 0.96, 1.66, -0.78, GLASS);
    b.box(0.02, 1.2, 0.02, s * 0.96, 1.05, 0.2, shade(body, 0.7));
    b.box(0.03, 0.22, 1.6, s * 0.955, 1.05, 1.2, shade(body, 0.82));
  }
  b.box(1.96, 0.24, 0.16, 0, 0.44, -2.34, '#2a2a2e');
  b.box(1.96, 0.24, 0.16, 0, 0.44, 2.4, '#2a2a2e');
  b.box(1.2, 0.18, 0.04, 0, 0.82, -2.33, '#1c1c20');
  for (const s of [-1, 1]) b.box(0.32, 0.16, 0.05, s * 0.66, 1.02, -2.33, HEAD);
  // Rear doors with their windows, handles and lights, a step, a roof vent and a livery stripe.
  b.box(0.02, 1.4, 0.02, 0, 1.24, 2.38, shade(body, 0.7));
  for (const s2 of [-1, 1]) {
    b.box(0.6, 0.36, 0.03, s2 * 0.45, 1.78, 2.385, GLASS);
    b.box(0.05, 0.14, 0.04, s2 * 0.1, 1.24, 2.4, '#2a2a2e');
    b.box(0.14, 0.3, 0.04, s2 * 0.86, 1.0, 2.39, TAIL);
    b.box(0.03, 0.16, 3.3, s2 * 0.955, 1.42, 0.65, '#d8432f');
    b.box(0.03, 0.05, 3.3, s2 * 0.955, 1.28, 0.65, '#f2a01a');
  }
  b.box(1.2, 0.06, 0.24, 0, 0.36, 2.5, '#3a3c42');
  b.box(0.5, 0.1, 0.5, 0, 2.24, 0.8, shade(body, 0.85));
  for (const s of [-1, 1]) for (const zz of [-1.55, 1.6]) wheel(b, s * 0.86, 0.36, zz, 0.36, 0.26);
  for (const dy of [-0.05, 0.03]) b.box(1.1, 0.025, 0.03, 0, 0.82 + dy, -2.355, '#3a3c42');
  for (const s of [-1, 1]) b.box(0.05, 0.08, 0.16, s * 0.975, 0.92, -1.6, '#ff9d1c');
  rideFittings(b, 1.9, 1.62, -1.15, 1.28, -1.32, [0.5, -2.43], [0.5, 2.49]);
}

/** An open-top jeep, nose to -z: flat bonnet, roll bar, two seats, a spare wheel on the back. */
function openJeep(b: GeoBuilder, body: string): void {
  for (const s of [-1, 1]) for (const zz of [-1.25, 1.2]) wheel(b, s * 0.78, 0.38, zz, 0.38, 0.28, { tread: 'chunky', spokes: 0, rim: '#d8d4c8' });
  roundedBox(b, 1.7, 0.7, 3.7, 0, 0.78, 0, body, 0.1);
  roundedBox(b, 1.5, 0.24, 1.25, 0, 1.18, -1.15, body, 0.08);
  b.box(1.2, 0.46, 0.05, 0, 0.86, -1.87, '#1c1c20');
  for (const x of [-0.3, -0.1, 0.1, 0.3]) b.box(0.05, 0.4, 0.04, x, 0.86, -1.9, shade(body, 0.7));
  for (const s of [-1, 1]) {
    b.box(0.22, 0.22, 0.05, s * 0.5, 0.95, -1.89, HEAD);
    // Flares over the wheels, seats, and the roll bar's posts.
    for (const zz of [-1.25, 1.2]) b.box(0.22, 0.08, 0.92, s * 0.86, 1.15, zz, '#2a2a2e');
    b.box(0.5, 0.12, 0.5, s * 0.4, 1.18, 0.15, '#2a2a30');
    b.box(0.5, 0.5, 0.1, s * 0.4, 1.46, 0.42, '#2a2a30');
    b.box(0.07, 0.86, 0.07, s * 0.78, 1.55, 0.62, '#2a2a2e');
    b.box(0.06, 0.6, 0.06, s * 0.78, 1.45, -0.55, '#2a2a2e');
  }
  b.box(1.62, 0.07, 0.07, 0, 1.97, 0.62, '#2a2a2e');
  b.box(1.6, 0.06, 0.06, 0, 1.75, -0.55, '#2a2a2e');
  b.box(1.5, 0.5, 0.03, 0, 1.48, -0.55, GLASS, -0.15);
  // Driver on the right, in a blue shirt.
  b.box(0.42, 0.52, 0.28, 0.4, 1.5, 0.08, '#3f7fd0');
  b.box(0.24, 0.26, 0.24, 0.4, 1.9, 0.06, '#a06a48');
  b.box(0.26, 0.08, 0.26, 0.4, 2.04, 0.06, '#1e1712');
  b.add(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 10), '#1c1c20', 0.4, 1.5, -0.32, Math.PI / 2 - 0.5, 0, 0);
  b.box(1.82, 0.16, 0.14, 0, 0.45, -1.93, '#2a2a2e');
  b.box(1.82, 0.16, 0.14, 0, 0.45, 1.9, '#2a2a2e');
  const spare = new GeoBuilder();
  richWheel(spare, 0, 0, 0, 0.34, 0.2, { side: 1, rim: '#d8d4c8', spokes: 0, tread: 'chunky', fixed: true });
  b.addBuilt(spare.build(), new THREE.Matrix4().compose(new THREE.Vector3(0, 1.05, 1.96), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.PI / 2, 0)), new THREE.Vector3(1, 1, 1)));
  // The canvas top, rolled up and strapped behind the roll bar.
  b.add(new THREE.CylinderGeometry(0.14, 0.14, 1.5, 12), '#8a7d5a', 0, 1.98, 0.78, 0, 0, Math.PI / 2);
  for (const xx of [-0.45, 0.45]) b.add(new THREE.TorusGeometry(0.15, 0.02, 4, 10), '#3a3428', xx, 1.98, 0.78, 0, Math.PI / 2, 0);
  rideFittings(b, 1.7, 1.42, -0.62, 1.27, -0.6, [0.62, -1.99], [0.62, 1.94]);
}

/**
 * Raj's SUV, field-armoured: steel plates welded over the doors with rivets and weld beads, mesh
 * over the headlamps, and the spare wheel on its back door.
 */
function rigArmour(b: GeoBuilder, body: string): void {
  const plate = shade(body, 0.74);
  const weld = '#8a8678';
  for (const s of [-1, 1]) {
    const x = s * 0.985;
    for (const [z, d] of [[-0.48, 0.95], [0.62, 0.95]] as const) {
      b.box(0.03, 0.42, d, x, 0.82, z, plate);
      b.box(0.034, 0.025, d, x, 1.03, z, weld);
      b.box(0.034, 0.025, d, x, 0.61, z, weld);
      // Rivets at the plate's corners (the middle ones never showed from the road camera).
      for (const dz of [-0.4, 0.4]) for (const yy of [0.68, 0.96]) b.box(0.04, 0.035, 0.035, x + s * 0.004, yy, z + dz * (d / 0.95), '#3e4038');
    }
  }
  // Mesh guards over the headlamps.
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.box(0.025, 0.18, 0.025, s * 0.67 + (i - 1.5) * 0.08, 0.99, -2.33, '#1e1e20');
  // Spare wheel on the back door, on a bracket.
  const spare = new GeoBuilder();
  richWheel(spare, 0, 0, 0, 0.3, 0.24, { side: 1, rim: '#3a3e44', spokes: 4, fixed: true });
  b.addBuilt(spare.build(), new THREE.Matrix4().compose(new THREE.Vector3(0.2, 1.12, 2.46), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.PI / 2, 0)), new THREE.Vector3(1, 1, 1)));
  b.box(0.5, 0.08, 0.06, 0.2, 1.12, 2.34, '#2a2a2e');
}

/** Side mirrors, wipers and plates for the boxy rides that don't come from shapedCar. */
function rideFittings(b: GeoBuilder, w: number, mirrorY: number, mirrorZ: number, wiperY: number, wiperZ: number, plateFront: [number, number], plateRear: [number, number]): void {
  for (const s of [-1, 1]) {
    b.box(0.03, 0.03, 0.14, s * (w / 2 + 0.05), mirrorY - 0.02, mirrorZ, '#2a2a2e');
    roundedBox(b, 0.08, 0.13, 0.17, s * (w / 2 + 0.12), mirrorY, mirrorZ, '#232327', 0.03);
    b.box(0.012, 0.1, 0.13, s * (w / 2 + 0.12) + s * 0.04, mirrorY, mirrorZ, '#7e98b0');
  }
  for (const sx of [-0.3, 0.25]) b.box(0.5, 0.025, 0.025, sx, wiperY, wiperZ, '#1a1a1c', 0, 0, 0.12);
  for (const [y, z, f] of [[plateFront[0], plateFront[1], -1], [plateRear[0], plateRear[1], 1]] as const) {
    b.box(0.5, 0.12, 0.03, 0, y, z, '#f4f2ea');
    for (let i = 0; i < 8; i++) b.box(0.032, i % 3 === 0 ? 0.04 : 0.065, 0.012, -0.2 + i * 0.057, y, z + f * 0.02, '#22252b');
  }
}

/** The colour a ride is painted, or its stock colour. */
const paintOr = (paint: string | undefined, stock: string): string => paint ?? stock;

/**
 * A player ride as meshes: the body in `mat`, and its windows split out in `glass` (see-through,
 * with the cabin and passengers' seats behind them) when the ride has proper glass.
 */
export function vehicleMeshes(id: string, paint: string | undefined, mat: THREE.Material, glass: THREE.Material): THREE.Mesh[] {
  const cap = captureGlass(() => playerVehicleGeo(id, paint));
  const out = [new THREE.Mesh(cap.result, mat)];
  if (cap.glass) {
    const pane = new THREE.Mesh(cap.glass, glass);
    pane.renderOrder = 3;
    // Scenes free the glass with the set (each scene makes its own, lit for its time of day).
    pane.userData.ownsMaterial = true;
    out.push(pane);
  }
  return out;
}

/**
 * A player vehicle for a cut scene that drives it: the body and glass as meshes, and its wheels apart
 * in a `WheelRig` (add `rig.group` to the same parent) so they can roll with the distance the
 * scene moves it. `vehicleMeshes` bakes the wheels into the body, which is right for a parked one.
 */
export function vehicleRig(id: string, paint: string | undefined, mat: THREE.Material, glass: THREE.Material): { meshes: THREE.Mesh[]; rig: WheelRig } {
  const { result: cap, wheels } = captureWheels(() => captureGlass(() => playerVehicleGeo(id, paint)));
  const meshes = [new THREE.Mesh(cap.result, mat)];
  if (cap.glass) {
    const pane = new THREE.Mesh(cap.glass, glass);
    pane.renderOrder = 3;
    pane.userData.ownsMaterial = true;
    meshes.push(pane);
  }
  return { meshes, rig: new WheelRig(wheels, mat, wheelTravel(id)) };
}

export function playerVehicleGeo(id: string, paint?: string): THREE.BufferGeometry {
  const b = new GeoBuilder();
  switch (id) {
    case 'van':
      deliveryVan(b, paintOr(paint, '#f2efe6'));
      break;
    case 'jeep':
      openJeep(b, paintOr(paint, '#5b6b3a'));
      break;
    case 'scooter': {
      // Step-through scooter: rounded side panels, a floorboard, apron and handlebar cowl.
      wheel(b, 0, 0.26, -0.62, 0.26, 0.12);
      wheel(b, 0, 0.26, 0.58, 0.26, 0.14);
      const sc = paintOr(paint, '#3fa7c9');
      roundedBox(b, 0.52, 0.42, 0.82, 0, 0.56, 0.3, sc, 0.16);
      b.box(0.36, 0.06, 0.5, 0, 0.36, -0.2, '#2a2a2e');
      roundedBox(b, 0.44, 0.74, 0.18, 0, 0.72, -0.52, sc, 0.08);
      roundedBox(b, 0.46, 0.13, 0.62, 0, 0.83, 0.3, '#1c1c20', 0.06);
      b.box(0.08, 0.06, 0.4, 0, 0.6, 0.62, CHROME_P);
      roundedBox(b, 0.3, 0.16, 0.16, 0, 1.06, -0.6, sc, 0.06);
      b.box(0.64, 0.04, 0.04, 0, 1.12, -0.58, '#2a2a2e');
      for (const sx of [-1, 1]) {
        b.box(0.04, 0.16, 0.04, sx * 0.24, 1.22, -0.6, '#2a2a2e');
        b.box(0.1, 0.06, 0.03, sx * 0.26, 1.31, -0.6, '#9aa2aa');
      }
      b.add(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 14), CHROME_P, 0, 1.06, -0.69, Math.PI / 2, 0, 0);
      b.add(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 14), HEAD, 0, 1.06, -0.71, Math.PI / 2, 0, 0);
      // Rear shock absorber with its spring, and a chrome trim strip along the side panels.
      b.add(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 6), CHROME_P, -0.2, 0.42, 0.52, -0.35, 0, 0);
      for (let k = 0; k < 4; k++) b.add(new THREE.TorusGeometry(0.045, 0.012, 4, 8), '#c8281f', -0.2, 0.32 + k * 0.06, 0.48 + k * 0.022, Math.PI / 2 - 0.35, 0, 0);
      for (const sx of [-1, 1]) b.box(0.012, 0.03, 0.7, sx * 0.265, 0.5, 0.3, CHROME_P);
      b.box(0.24, 0.08, 0.05, 0, 0.66, 0.72, TAIL);
      b.add(new THREE.CylinderGeometry(0.04, 0.05, 0.4, 6), '#55585e', 0.18, 0.32, 0.45, Math.PI / 2, 0, 0);
      // Rider in a white kurta and a red helmet, feet on the board, hands on the bars.
      rider(b, riderLook('#f4f0e6', '#c8281f', 'kurta'), RIDE.scooter, 0, 0.18, -1);
      break;
    }
    case 'bike':
      motorbike(b, -1, '#2b4a8a', paintOr(paint, '#b8262b'), null);
      break;
    case 'sportsbike': {
      const sp = paintOr(paint, '#22a35a');
      // Faired sports bike: low nose, tank, tail hump, rider tucked in.
      wheel(b, 0, 0.32, -0.76, 0.32, 0.16);
      wheel(b, 0, 0.32, 0.72, 0.32, 0.22);
      b.box(0.06, 0.06, 0.5, 0, 0.42, 0.45, '#55585e', 0.3);
      roundedBox(b, 0.42, 0.42, 1.0, 0, 0.62, -0.15, sp, 0.14);
      roundedBox(b, 0.44, 0.32, 0.56, 0, 0.8, -0.6, sp, 0.12);
      b.box(0.3, 0.2, 0.04, 0, 1.04, -0.76, GLASS, -0.7);
      roundedBox(b, 0.4, 0.22, 0.42, 0, 0.96, -0.2, shade(sp, 0.85), 0.1);
      roundedBox(b, 0.3, 0.14, 0.5, 0, 0.92, 0.34, '#1c1c20', 0.06);
      roundedBox(b, 0.3, 0.18, 0.36, 0, 0.96, 0.6, sp, 0.08);
      b.box(0.36, 0.06, 0.6, 0, 0.5, -0.1, '#e8e4d8');
      // Engine under the fairing, the chain run to the rear sprocket, and the swingarm.
      b.box(0.26, 0.24, 0.4, 0, 0.42, 0.02, '#2e3036');
      b.add(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 14), '#6a6e76', -0.1, 0.32, 0.72, 0, 0, Math.PI / 2);
      for (const yy of [0.41, 0.24]) b.box(0.02, 0.02, 0.62, -0.1, yy, 0.42, '#1e1e22');
      for (const sx of [-1, 1]) b.box(0.04, 0.06, 0.6, sx * 0.12, 0.34, 0.45, '#3a3c42', 0.08);
      for (const sx of [-1, 1]) b.box(0.12, 0.08, 0.05, sx * 0.09, 0.84, -0.9, HEAD);
      b.box(0.18, 0.06, 0.05, 0, 1.0, 0.79, TAIL);
      b.add(new THREE.CylinderGeometry(0.06, 0.07, 0.5, 8), CHROME_P, 0.16, 0.58, 0.45, Math.PI / 2 - 0.25, 0, 0);
      // Rider tucked in, black leathers, yellow helmet.
      rider(b, { ...riderLook('#111114', '#f2c230'), legs: '#111114', top2: sp }, RIDE.sports, 0, 0.3, -1);
      break;
    }
    case 'hatch':
      shapedCar(b, 0, 0, { style: 'hatch', len: 3.7, body: paintOr(paint, '#d8432f') });
      break;
    case 'suv': {
      shapedCar(b, 0, 0, { style: 'suv', len: 4.5, body: paintOr(paint, '#e8e4da'), track: 0.06 });
      for (const s2 of [-1, 1]) b.box(0.06, 0.08, 2.2, s2 * 0.72, 1.92, 0.3, '#2a2a2e');
      b.box(1.9, 0.22, 0.16, 0, 0.62, -2.3, '#2a2a2e');
      break;
    }
    case 'cab':
      kaaliPeeli(b, 0, 0);
      break;
    case 'rig': {
      // Raj's SUV: dark olive, mesh over the windows, ram bar, roof gun and spare cans.
      const body = paint ?? '#5f6a4c';
      shapedCar(b, 0, 0, { style: 'suv', len: 4.6, body, grime: 1, track: 0.1 });
      rigArmour(b, body);
      // Wire mesh over the side windows.
      for (const s2 of [-1, 1]) for (const zz of [-0.7, -0.2, 0.3, 0.8, 1.3]) b.box(0.03, 0.56, 0.03, s2 * 0.91, 1.5, zz, '#1e1e20');
      // Ram bar: a bent steel bull bar, a hoop round the nose with a crossbar and two uprights
      // guarding the winch, over a skid plate.
      const bar = '#666b70';
      b.tube([[-1.04, 0.42, -2.36], [-1.06, 1.04, -2.46], [1.06, 1.04, -2.46], [1.04, 0.42, -2.36]], 0.065, bar, 0.16);
      b.tube([[-1.05, 0.62, -2.48], [1.05, 0.62, -2.48]], 0.06, bar, 0, 6);
      for (const xx of [-0.34, 0.34]) b.tube([[xx, 0.42, -2.42], [xx, 1.0, -2.47]], 0.05, shade(bar, 0.9), 0, 6);
      b.box(1.3, 0.12, 0.42, 0, 0.36, -2.34, '#34363a', -0.25);
      // A winch between the ram bar's middle posts: the drum wound with cable, a roller fairlead
      // and the hook hanging off it.
      b.add(new THREE.CylinderGeometry(0.1, 0.1, 0.46, 8), '#2e3032', 0, 0.8, -2.36, 0, 0, Math.PI / 2);
      b.add(new THREE.CylinderGeometry(0.115, 0.115, 0.36, 8, 1, true), '#5a5852', 0, 0.8, -2.36, 0, 0, Math.PI / 2);
      for (const xx of [-0.25, 0.25]) b.box(0.04, 0.26, 0.24, xx, 0.8, -2.36, '#3a3c40');
      b.box(0.3, 0.08, 0.06, 0, 0.82, -2.53, '#9aa0a6');
      b.box(0.04, 0.2, 0.05, 0, 0.68, -2.57, '#b8862a');
      // Roll bar: a hoop over the back of the roof, braced to the rack, and a light bar up front.
      b.tube([[-0.8, 1.9, 1.55], [-0.8, 2.4, 1.55], [0.8, 2.4, 1.55], [0.8, 1.9, 1.55]], 0.04, '#2a2a2e', 0.14, 6);
      for (const s2 of [-1, 1]) b.tube([[s2 * 0.8, 2.36, 1.55], [s2 * 0.76, 2.0, 1.05]], 0.028, '#2a2a2e');
      b.box(1.3, 0.1, 0.12, 0, 2.1, -0.95, '#1e1e20');
      for (const xx of [-0.32, 0.32]) b.box(0.5, 0.07, 0.03, xx, 2.1, -1.02, '#fff3c4');
      // Roof rack, spare cans and the gun turret.
      // Tube rails with rounded ends turning down into their feet, and tube crossbars.
      for (const s2 of [-1, 1]) b.tube([[s2 * 0.72, 1.86, -0.85], [s2 * 0.72, 1.98, -0.85], [s2 * 0.72, 1.98, 1.55], [s2 * 0.72, 1.86, 1.55]], 0.035, '#2a2a2e', 0.1, 6);
      for (const zz of [-0.55, 0.0, 0.55, 1.1]) b.tube([[-0.72, 2.0, zz], [0.72, 2.0, zz]], 0.025, '#2a2a2e', 0, 6);
      for (const xx of [-0.5, -0.16]) {
        roundedBox(b, 0.3, 0.42, 0.5, xx, 2.24, 1.15, '#a8261c', 0.04);
        b.box(0.08, 0.06, 0.1, xx, 2.48, 1.0, '#1e1e20');
      }
      // A rolled tarp strapped across the rack.
      b.add(new THREE.CylinderGeometry(0.13, 0.13, 1.1, 10), '#6f6a4e', -0.25, 2.16, 0.55, 0, 0, Math.PI / 2);
      for (const xx of [-0.6, 0.1]) b.box(0.04, 0.28, 0.3, xx, 2.16, 0.55, '#2a2a2e');
      // The roof gun: a ring mount, the receiver, a barrel with a flash hider, and a raked shield.
      b.cylinder(0.32, 0.12, 0.35, 2.06, 0.05, '#2e3030', 14);
      b.cylinder(0.2, 0.18, 0.35, 2.2, 0.05, '#3a3d3c', 10);
      roundedBox(b, 0.3, 0.24, 0.56, 0.35, 2.36, 0.02, '#3c403c', 0.05);
      b.add(new THREE.CylinderGeometry(0.035, 0.035, 0.95, 8), '#1a1a1c', 0.35, 2.38, -0.72, Math.PI / 2, 0, 0);
      b.add(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 8), '#141416', 0.35, 2.38, -1.2, Math.PI / 2, 0, 0);
      b.box(0.08, 0.16, 0.22, 0.47, 2.3, 0.05, '#232526');
      b.box(0.62, 0.42, 0.05, 0.35, 2.42, -0.36, '#4c5248', -0.25);
      for (const sx of [-1, 1]) b.box(0.05, 0.42, 0.18, 0.35 + sx * 0.31, 2.42, -0.28, '#4c5248', -0.25, sx * 0.5);
      b.box(0.12, 0.1, 0.05, 0.35, 2.5, -0.39, '#1a1a1c', -0.25);
      break;
    }
    default:
      break;
  }
  return b.build();
}

const SKINS = ['#8a5a3c', '#a06a48', '#6e4630', '#c08a64', '#5a3a26'];

/** What a passer-by wears and looks like. */
export function passerbyLook(rng: Rng, india: boolean): Look {
  const pick = <T>(a: readonly T[]): T => a[rng.int(0, a.length - 1)]!;
  const woman = rng.chance(0.45);
  // About one in six is getting on in years: grey hair, a little shorter.
  const old = rng.chance(0.17);
  const tops: Array<[string, TopStyle]> = india
    ? woman
      ? [['#c2185b', 'sari'], ['#2e7d6b', 'kurta'], ['#f2c230', 'kurta'], ['#7a4fb3', 'sari'], ['#e8e4d8', 'office'], ['#e07a3a', 'sari'], ['#3a8ac0', 'kurta'], ['#f2efe6', 'shirt'], ['#a03050', 'kurta'], ['#2a6a4a', 'sari']]
      : [['#f4f0e6', 'shirt'], ['#3f7fd0', 'checked'], ['#e05a47', 'tshirt'], ['#dcd2b8', 'kurta'], ['#2f3e5a', 'office'], ['#b49a62', 'shirt'], ['#6a3a8a', 'tshirt'], ['#f2efe6', 'kurta'], ['#2a6a4a', 'checked'], ['#e8e4d8', 'vest']]
    : woman
      ? [['#2b2f3a', 'jacket'], ['#a03050', 'jacket'], ['#d9d4c7', 'office'], ['#3a8ac0', 'tshirt'], ['#e8c040', 'shirt']]
      : [['#2b2f3a', 'jacket'], ['#7a2f2f', 'jacket'], ['#d9d4c7', 'office'], ['#3f7fd0', 'tshirt'], ['#4a5a3a', 'jacket']];
  const [top, topStyle] = pick(tops);
  return {
    sex: woman ? 'f' : 'm',
    skin: india ? pick(SKINS) : pick(['#e0b89a', '#c08a64', '#8a5a3c', '#f0cdb0']),
    hair: old ? pick(['#c8c4bc', '#a8a49c', '#e0dcd4']) : pick(['#1e1712', '#2a1d14', '#3a2a1a', '#5a4a3a']),
    hairStyle: woman ? pick(['bun', 'ponytail', 'long', 'bun'] as const) : pick(old ? (['short', 'bald', 'side'] as const) : (['short', 'short', 'messy', 'cap', 'bald', 'side'] as const)),
    top,
    top2: pick(['#f2c230', '#e8e4d8', '#1e1712', '#b03a2e']),
    topStyle,
    legs: pick(['#2b2f3a', '#3b3a45', '#5a4a3a', '#d9d4c7', '#1e2a44']),
    shoes: pick(['#1e1712', '#3a2a1a', '#8a8070']),
    height: (woman ? rng.range(0.9, 0.96) : rng.range(0.96, 1.04)) * (old ? 0.97 : 1),
    build: rng.range(0.9, 1.15),
    extras: [
      ...(rng.chance(0.3) ? [pick(['satchel', 'backpack'] as const)] : []),
      ...(rng.chance(0.2) ? (['glasses'] as const) : []),
      ...(india && woman && rng.chance(0.5) ? (['bindi', 'dupatta'] as const) : []),
      ...(india && !woman && rng.chance(0.4) ? (['moustache'] as const) : []),
      ...(!woman && rng.chance(old ? 0.5 : 0.15) ? (['beard'] as const) : []),
      ...(old && rng.chance(0.5) ? (['glasses'] as const) : []),
    ] as Extra[],
    longSleeves: !india,
  };
}

/**
 * A passer-by on the footpath. Most walk up and down a stretch of footpath from `z` towards smaller
 * z (no more than `room` metres); the rest stand about, some on their phones. `toward` picks which
 * way a walker sets off. Returns how much footpath the walk takes (0 for someone standing).
 */
export function streetPerson(crowd: CrowdBuilder, rng: Rng, x: number, z: number, toward: boolean, india: boolean, room: number): number {
  const f = new Figure(passerbyLook(rng, india), bakeMat, undefined, 'crowd');
  const walking = rng.chance(0.6);
  const seed = rng.range(0, 6) / 6;
  rng.range(0, 10);
  const range = walking ? Math.min(room, 2.5 + seed * 3.5) : 0;
  if (range >= 1.5) {
    // Setting off towards +z starts from the far end of the stretch.
    crowd.add(f, x, toward ? z - range : z, toward ? 0 : Math.PI, { mode: CrowdMode.Walk, seed, speed: 1.05 + ((seed * 13) % 1) * 0.4, range });
    return range;
  }
  crowd.add(f, x, z, toward ? 0 : Math.PI, { mode: CrowdMode.Idle, seed });
  return 0;
}



const twoWheelCache = new Map<string, THREE.BufferGeometry>();

/**
 * A parked scooter or motorbike, built along -z (front) at the origin, cached per kind and colour.
 * Wheels, seat, mirrors, lights and a made-up number plate.
 */
function twoWheelerGeo(kind: 'scooter' | 'bike', colour: string, extra: number): THREE.BufferGeometry {
  const key = `${kind}|${colour}|${extra}`;
  // A player's bike is built with its wheels apart (to turn them), so it can't share the cache.
  const capture = capturingWheels();
  const hit = capture ? undefined : twoWheelCache.get(key);
  if (hit) return hit;
  const g = new GeoBuilder();
  const chrome = '#b8bcc4';
  const dark = '#2a2a2e';
  if (kind === 'scooter') {
    for (const z of [-0.52, 0.5]) richWheel(g, 0, 0.2, z, 0.2, 0.12, { side: 0, rim: '#c4c9d0' });
    g.box(0.3, 0.07, 0.56, 0, 0.3, 0.02, dark); // floorboard
    roundedBox(g, 0.4, 0.34, 0.66, 0, 0.52, 0.3, colour, 0.12); // rear body
    g.box(0.32, 0.09, 0.56, 0, 0.74, 0.28, '#1e1712'); // seat
    g.box(0.06, 0.12, 0.08, 0, 0.76, 0.6, '#c0392b'); // tail light
    g.box(0.2, 0.1, 0.02, 0, 0.48, 0.64, extra % 2 ? '#f2c230' : '#f4f0e6'); // number plate
    g.box(0.36, 0.6, 0.1, 0, 0.62, -0.32, colour, -0.22); // front apron
    g.box(0.16, 0.06, 0.32, 0, 0.42, -0.52, colour); // front mudguard
    g.cylinder(0.035, 0.42, 0, 0.98, -0.42, chrome);
    g.box(0.66, 0.05, 0.06, 0, 1.18, -0.42, dark); // handlebar
    g.box(0.24, 0.12, 0.1, 0, 1.14, -0.47, colour); // headset
    g.box(0.12, 0.08, 0.03, 0, 1.13, -0.53, '#fff6d8'); // headlight
    for (const s of [-1, 1]) {
      g.cylinder(0.012, 0.2, s * 0.24, 1.28, -0.42, chrome);
      g.box(0.1, 0.06, 0.02, s * 0.25, 1.39, -0.42, dark);
      g.box(0.08, 0.06, 0.07, s * 0.33, 1.18, -0.42, '#1e1712'); // grips
    }
  } else {
    for (const z of [-0.62, 0.6]) richWheel(g, 0, 0.29, z, 0.29, 0.13, { side: 0, rim: '#d8dce2', tread: 'chunky' });
    g.box(0.24, 0.26, 0.42, 0, 0.5, -0.02, '#3a3c42'); // engine
    for (let k = 0; k < 4; k++) g.box(0.3, 0.025, 0.3, 0, 0.6 + k * 0.05, -0.12, '#6a6e76', -0.35); // cylinder fins
    g.add(new THREE.CylinderGeometry(0.08, 0.08, 0.03, 12).rotateZ(Math.PI / 2), '#8a8e96', -0.13, 0.42, 0.1); // clutch cover
    // Chain from the front sprocket to the rear one, on the left.
    g.add(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 14).rotateZ(Math.PI / 2), '#5a5e66', -0.09, 0.29, 0.6);
    for (const yy of [0.37, 0.21]) g.box(0.02, 0.02, 0.62, -0.09, yy + (yy > 0.3 ? 0.02 : 0.03), 0.3, '#2a2a2e', yy > 0.3 ? -0.06 : 0.02);
    roundedBox(g, 0.3, 0.2, 0.46, 0, 0.84, -0.16, colour, 0.08); // tank
    g.box(0.28, 0.09, 0.56, 0, 0.84, 0.32, '#1e1712'); // seat
    g.box(0.22, 0.16, 0.34, 0, 0.66, 0.3, colour); // side panel
    g.add(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 8).rotateX(Math.PI / 2), chrome, 0.17, 0.38, 0.26); // exhaust
    g.box(0.18, 0.04, 0.34, 0, 0.62, 0.66, colour, 0.25); // rear mudguard
    g.box(0.18, 0.1, 0.02, 0, 0.56, 0.84, extra % 2 ? '#f2c230' : '#f4f0e6');
    g.box(0.06, 0.06, 0.04, 0, 0.66, 0.84, '#c0392b');
    for (const s of [-1, 1]) g.box(0.04, 0.62, 0.04, s * 0.08, 0.62, -0.58, chrome, 0.32); // forks
    g.box(0.7, 0.05, 0.05, 0, 1.06, -0.48, dark); // handlebar
    g.add(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 12).rotateX(Math.PI / 2), '#fff6d8', 0, 0.96, -0.62); // headlight
    for (const s of [-1, 1]) {
      g.cylinder(0.012, 0.2, s * 0.26, 1.16, -0.48, chrome);
      g.blob(0.05, s * 0.27, 1.27, -0.48, dark);
    }
  }
  if (extra === 1) {
    // A helmet hanging off the mirror.
    g.blob(0.15, 0.3, 1.1, -0.36, '#e8e4d8', 0.9);
  } else if (extra === 2) {
    // A dusty cover over the seat.
    g.box(0.44, 0.22, 0.78, 0, 0.8, 0.26, '#6a6e66');
  }
  const geo = g.build();
  if (!capture) twoWheelCache.set(key, geo);
  return geo;
}

const twM = new THREE.Matrix4();
const twQ = new THREE.Quaternion();
const twE = new THREE.Euler(0, 0, 0, 'YXZ');

/** Parks a scooter or motorbike at (x, z), turned by ry and leaning on its side stand by lean (radians). */
export function twoWheeler(b: GeoBuilder, rng: Rng, x: number, z: number, ry: number, lean: number): void {
  const kind = rng.chance(0.6) ? 'scooter' : 'bike';
  const colour = ['#c0392b', '#2c6fb0', '#e8e4d8', '#222428', '#d98e04', '#5a6e3a', '#8a8e96'][rng.int(0, 6)]!;
  const extra = rng.chance(0.25) ? 1 : rng.chance(0.15) ? 2 : 0;
  twE.set(0, ry, lean);
  twQ.setFromEuler(twE);
  twM.compose(new THREE.Vector3(x, 0, z), twQ, new THREE.Vector3(1, 1, 1));
  b.addBuilt(twoWheelerGeo(kind, colour, extra), twM);
}
