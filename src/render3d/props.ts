import * as THREE from 'three';
import { Rng } from '../core/rng';
import { ALL_KINDS, ObstacleKind, OBSTACLES } from '../data/obstacles';
import { GeoBuilder } from './geo';
import { farShape } from './farShape';
import { HOLE_DRAWN } from './potholes';
import { Surf } from './surfaces';
import { Figure, zombieLook, type Extra, type Look, type TopStyle, type ZombieKind } from './rig';
import { boxTruck, cityBus } from './heavy';
import { commuterBody, scooterBody, sportsBody } from './bikes';
import { carShape, carSkin, frontSeat, glassInto, kaaliPeeli, plate, roundedBox, shapedCar, steeringWheel, type CarStyle, VAN_LEN } from './cars';
import { archWell, bodySurface, cabinSurface, cutArches, cutDeck, grid, ROOF_V, windowSpans, type Hatch, type LoftShape } from './loft';
import { BodySkin, disc, LAMP_COLOUR, lampInto, panel, type Lamp } from './panels';
import { CrowdBuilder, CrowdMode } from './crowd';
import { crowdBody, seatedBody } from './crowdBody';
import { seatFor } from './riders';
import type { SeatPose } from './seating';
import { roadCone } from './indoorSets';
import { roadWorks, words } from './roadSigns';
import { addWreck, type WreckOptions } from './wrecks';
import { bakeSpinningWheels, captureWheels, capturingWheels, pushWheel, richWheel, wheelTarget, type WheelLook } from './wheels';

/**
 * Low-poly obstacles and roadside vehicles, each built as one vertex-coloured geometry.
 * Vehicles point their nose to -z (the way the player drives) unless `dir` is +1.
 */

const GLASS = '#2f4458';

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

const taxiCache = new Map<number, THREE.BufferGeometry>();

export function parkedTaxi(b: GeoBuilder, x: number, z: number, side: number): void {
  const key = GeoBuilder.leafFine ? 1 : 2;
  let geo = taxiCache.get(key);
  if (!geo) {
    const own = new GeoBuilder();
    car(own, 0, 0, '#1d1d21', -1, true);
    geo = own.build();
    geo.userData.rough = farShape(geo, 0.14);
    taxiCache.set(key, geo);
  }
  b.addBuilt(geo, twM.makeRotationY(side < 0 ? 0 : Math.PI).setPosition(x, 0, z));
}

/** Red city bus, 9 m long. Variant 1 is a double-decker, as in Mumbai and London. */
function bus(b: GeoBuilder, variant: number): void {
  cityBus(b, variant === 0 ? '#c8281f' : '#b5361d', variant === 1 ? 2 : 1);
}

let riderless = false;

/** Runs `fn` with every ride left empty, for a rider added on top. */
export function withoutRider<T>(fn: () => T): T {
  const was = riderless;
  riderless = true;
  try {
    return fn();
  } finally {
    riderless = was;
  }
}

/** Bakes a seated rider into `b`: the same people as everywhere else, let down to a light mesh. `m` turns the ride. */
function rider(b: GeoBuilder, look: Look, seat: SeatPose, m = new THREE.Matrix4()): void {
  // The player's own rider is a real person added on top (riders.ts).
  if (riderless) return;
  const g = seatedBody(look, seat);
  b.addBuilt(g, m);
  g.dispose();
}

/** Someone sitting on a bench 0.6 m high, looking out toward `side` (-1 left, 1 right). */
export function benchSitter(b: GeoBuilder, rng: Rng, x: number, z: number, side: number): void {
  const one = (a: readonly string[]): string => a[rng.int(0, a.length)]!;
  const look: Look = {
    skin: one(['#8a5a3c', '#a06a48', '#7a4e34']), hair: '#1a1410', hairStyle: 'short', topStyle: 'office',
    top: one(['#e05a47', '#3f7fd0', '#f2c230']), legs: '#3a3f4c', shoes: '#2a2018',
  };
  const g = seatedBody(look, { x: 0, hipY: 0.7, hipZ: 0.05, lean: -0.05, hand: [0.14, 0.76, -0.32], foot: [0.12, 0.08, -0.46], splay: 0.15 });
  b.addBuilt(g, new THREE.Matrix4().makeRotationY(-side * Math.PI / 2).setPosition(x, 0, z));
  g.dispose();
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
  rider(b, riderLook(shirt, ['#2a2c33', '#c8281f', '#e8e4d8', '#2c6fb0'][(shirt.charCodeAt(2) ?? 0) % 4]!), seatFor('bike')!, m);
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

/** A fruit seller's cart left on the road: a plank bed on two spoked wheels, shafts, crates of fruit and a canvas shade. */
function handcart(b: GeoBuilder, variant: number): void {
  const plain = b.surface;
  const [wood, dark] = ['#8a6038', '#6d4a2b'];
  b.surface = Surf.Wood;
  for (let i = 0; i < 6; i++) b.rbox(0.2, 0.045, 1.9, -0.55 + i * 0.22, 0.88, 0, shade(wood, 0.9 + ((i * 5) % 4) * 0.07), 0.008);
  for (const s of [-1, 1]) {
    b.rbox(0.07, 0.1, 2.0, s * 0.5, 0.81, 0, dark, 0.012);
    b.rbox(0.045, 0.16, 1.9, s * 0.67, 0.97, 0, dark, 0.012);
    b.tube([[s * 0.42, 0.8, -0.9], [s * 0.38, 0.82, -1.5], [s * 0.36, 0.86, -1.85]], 0.03, dark, 0, 7);
  }
  for (const z of [-0.93, 0.93]) b.rbox(1.3, 0.16, 0.045, 0, 0.97, z, dark, 0.012);
  b.rbox(0.08, 0.72, 0.08, 0, 0.45, -0.86, dark, 0.012);
  // Cart wheels: a wooden rim with an iron tyre, spokes and a hub on a square axle.
  b.box(1.36, 0.07, 0.07, 0, 0.55, 0.15, dark);
  b.surface = Surf.None;
  for (const s of [-1, 1]) {
    const x = s * 0.76;
    b.add(new THREE.TorusGeometry(0.5, 0.032, 5, 18).rotateY(Math.PI / 2), '#5a3d24', x, 0.55, 0.15);
    b.add(new THREE.TorusGeometry(0.535, 0.018, 4, 18).rotateY(Math.PI / 2).scale(1.7, 1, 1), '#3a3632', x, 0.55, 0.15);
    for (let k = 0; k < 5; k++) b.add(new THREE.CylinderGeometry(0.018, 0.018, 0.98, 6), '#6a4a2e', x, 0.55, 0.15, (k / 5) * Math.PI);
    b.add(new THREE.CylinderGeometry(0.07, 0.07, 0.14, 10).rotateZ(Math.PI / 2), '#3a2c20', x, 0.55, 0.15);
  }
  // Fruit heaped in two rows of low crates.
  const loads = [['#c8452c', '#d98a2c', '#b23a28'], ['#4f8f3a', '#79ac48', '#3f7d32'], ['#e0b030', '#d99a28', '#e8c84a']][variant]!;
  const rng = new Rng(variant + 9);
  const fruit = (r: number, x: number, y: number, z: number, colour: string): void => b.add(new THREE.SphereGeometry(r, 7, 5), colour, x, y, z, rng.range(0, 3));
  for (const cx of [-0.32, 0.32]) for (const cz of [-0.6, 0, 0.6]) {
    b.surface = Surf.Wood;
    for (const s of [-1, 1]) {
      b.box(0.02, 0.13, 0.54, cx + s * 0.27, 0.975, cz, '#a5824f');
      b.box(0.56, 0.13, 0.02, cx, 0.975, cz + s * 0.27, '#a5824f');
    }
    b.surface = Surf.None;
    const r = variant === 1 ? 0.105 : 0.072;
    const n = variant === 1 ? 2 : 3;
    for (let ix = 0; ix < n; ix++) for (let iz = 0; iz < n; iz++) {
      fruit(r, cx + (ix - (n - 1) / 2) * r * 2.15 + rng.range(-0.012, 0.012), 1.0 + rng.range(0, 0.035), cz + (iz - (n - 1) / 2) * r * 2.15 + rng.range(-0.012, 0.012), loads[rng.int(0, 3)]!);
    }
    fruit(r, cx + rng.range(-0.05, 0.05), 1.0 + r * 1.5, cz + rng.range(-0.05, 0.05), loads[1]!);
  }
  // A canvas shade on two bamboo poles, sagging in the middle, with a scalloped edge.
  const cloth = ['#b8442f', '#2e6a9c', '#c9a03a'][variant]!;
  for (const s of [-1, 1]) b.cylinder(0.022, 1.45, s * 0.6, 1.6, 0.82, '#b59355', 7);
  const sheet = new THREE.PlaneGeometry(1.5, 1.35, 10, 8).rotateX(-Math.PI / 2);
  const p = sheet.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [u, v] = [p.getX(i) / 0.75, p.getZ(i) / 0.675];
    p.setY(i, -0.1 * (1 - u * u) + v * 0.16 + (Math.abs(v) > 0.99 ? -0.05 - 0.04 * Math.abs(Math.sin(u * 9)) : 0));
  }
  sheet.computeVertexNormals();
  b.add(sheet, cloth, 0, 2.3, 0.35);
  b.add(sheet.clone().scale(1, -1, 1).rotateX(0), shade(cloth, 0.6), 0, 2.294 - 0.1, 0.35);
  b.surface = plain;
}

/** Road blocks: the police's steel barricade on its castors, or two plastic water barriers with a lamp. */
function barricade(b: GeoBuilder, variant: number): void {
  const plain = b.surface;
  b.surface = Surf.None;
  if (variant === 0) {
    const steel = '#d9a51e';
    for (const y of [0.32, 1.12]) b.add(new THREE.CylinderGeometry(0.022, 0.022, 2.2, 8).rotateZ(Math.PI / 2), steel, 0, y, 0);
    for (const x of [-1.1, 0, 1.1]) b.cylinder(0.022, 0.84, x, 0.72, 0, steel, 8);
    // The two steel sheets: the force's name on one, red and white bars on the other.
    b.rbox(1.02, 0.52, 0.018, -0.55, 0.8, 0, '#1f3f86', 0.006);
    words(b, 'POLICE', -0.55, 0.74, 0.011, 0.16, 0.032, '#f2efe6');
    for (let i = 0; i < 4; i++) b.box(1.02, 0.13, 0.018, 0.55, 0.605 + i * 0.13, 0, i % 2 ? '#efe9da' : '#c0301f');
    for (const s of [-1, 1]) {
      b.tube([[s * 0.95, 0.1, -0.33], [s * 0.95, 0.34, 0], [s * 0.95, 0.1, 0.33]], 0.02, steel, 0, 7);
      for (const e of [-1, 1]) b.add(new THREE.CylinderGeometry(0.06, 0.06, 0.035, 12).rotateZ(Math.PI / 2), '#1c1c1e', s * 0.95, 0.06, e * 0.33);
    }
    b.cylinder(0.055, 0.1, -1.1, 1.2, 0, '#c8281f', 10);
  } else {
    // Jersey barriers: wide at the foot, waisted, with a slot for the fork lift and reflectors.
    const outline = new THREE.Shape([[-0.27, 0], [0.27, 0], [0.27, 0.1], [0.13, 0.32], [0.09, 0.86], [-0.09, 0.86], [-0.13, 0.32], [-0.27, 0.1]].map(([x, y]) => new THREE.Vector2(x, y)));
    for (const s of [-1, 1]) {
      const g = new THREE.ExtrudeGeometry(outline, { depth: 1.04, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.03, bevelSegments: 2 }).rotateY(Math.PI / 2);
      b.add(g, s < 0 ? '#d9601c' : '#e4dfd2', s * 0.56 - 0.52, 0.025, 0);
      for (const e of [-0.3, 0.3]) b.box(0.18, 0.08, 0.57, s * 0.56 + e, 0.055, 0, '#1b1b1d');
      for (const e of [-0.36, 0.36]) b.box(0.1, 0.05, 0.02, s * 0.56 + e, 0.66, 0.13, '#f2c230');
      b.cylinder(0.045, 0.04, s * 0.56, 0.93, 0, '#1b1b1d', 10);
    }
    b.cylinder(0.06, 0.12, -1.0, 0.95, 0, '#ffb020', 10);
  }
  b.surface = plain;
}

/**
 * Potholes and puddles are drawn by PotholeDecals (potholes.ts): one decal per hole that shows real
 * depth from any eye. Here only the loose bits of broken road lie round the lip, in 3D, so the
 * hole has something that stands up and catches the light.
 */
function looseBits(b: GeoBuilder, rx: number, rz: number, count: number, maxSize: number, seed: number): void {
  const rng = new Rng(seed);
  for (let i = 0; i < count; i++) {
    const a = rng.range(0, Math.PI * 2);
    const d = rng.range(1.0, 1.35);
    const sz = rng.range(0.04, maxSize);
    b.box(sz, sz * 0.45, sz * rng.range(0.7, 1.3), Math.cos(a) * rx * d, sz * 0.2, Math.sin(a) * rz * d, rng.chance(0.5) ? '#6f6c67' : '#45433f', 0, rng.range(0, 3), 0);
  }
}

function puddle(b: GeoBuilder, variant: number): void {
  const def = OBSTACLES[ObstacleKind.Puddle];
  looseBits(b, def.w / 2, def.h / 2, 3, 0.08, 500 + variant);
}

function pothole(b: GeoBuilder, large: boolean, variant: number): void {
  const def = OBSTACLES[large ? ObstacleKind.LargePothole : ObstacleKind.SmallPothole];
  looseBits(b, (def.w / 2) * HOLE_DRAWN, (def.h / 2) * HOLE_DRAWN, large ? 9 : 5, large ? 0.16 : 0.11, 900 + variant * 31 + (large ? 7 : 0));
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
  const was = b.surface;
  b.surface = Surf.None;
  boxTruck(b, box, cab);
  b.surface = was;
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
  cityBus(b, '#c8281f', 2, 9.8);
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
  // The frame: down from the head tube to the cranks, up to the saddle, back to the wheel, and the fork.
  const tube = (pts: Array<[number, number, number]>, r = 0.018): void => void b.tube(pts, r, frame, 0, 6);
  const [head, crank, post, axle] = [[0, 0.82, -0.36], [0, 0.34, 0.02], [0, 0.86, 0.2], [0, 0.36, 0.55]] as Array<[number, number, number]>;
  tube([head!, crank!], 0.022);
  tube([[0, 0.86, -0.34], [0, 0.8, 0.18]], 0.018);
  tube([crank!, post!], 0.02);
  tube([crank!, axle!], 0.012);
  tube([post!, axle!], 0.011);
  tube([[0, 0.98, -0.32], [0, 0.72, -0.42], [0, 0.36, -0.55]], 0.017);
  b.tube([[-0.25, 1.0, -0.36], [0, 1.0, -0.36], [0.25, 1.0, -0.36]], 0.013, '#2a2a2e', 0, 6);
  b.ellipsoid(0.075, 0.03, 0.13, 0, 0.9, 0.22, '#1c1c20', 8);
  for (const s of [-1, 1]) b.box(0.1, 0.02, 0.07, s * 0.09, 0.34 - s * 0.13, 0.02, '#2a2a2e');
  rider(b, { ...riderLook(jacket, '#f4f2ee'), sex: variant % 2 ? 'f' : 'm' }, { x: 0, hipY: 1.0, hipZ: 0.24, lean: 0.38, hand: [0.22, 1.045, -0.36], foot: [0.1, 0.38, 0.02], splay: 0.12 });
}

/** Men at work: a trench with its spoil heaped beside it, a shovel left in it, the board and cones all round. */
function roadworks(b: GeoBuilder, variant: number): void {
  const side = variant ? 1 : -1;
  b.rbox(1.9, 0.03, 1.5, 0, 0.012, 0, '#4e4136', 0.012);
  b.box(1.15, 0.02, 0.75, -side * 0.15, 0.022, 0.05, '#1f1813');
  for (const [x, z, r] of [[0.72, -0.25, 0.34], [0.62, 0.2, 0.38], [0.8, 0.5, 0.26]] as const) b.blob(r, side * x, 0.05, z, '#6a5440', 0.62);
  b.tube([[side * 0.66, 0.24, 0.05], [side * 0.5, 0.95, -0.12]], 0.018, '#a5824f', 0, 6);
  b.add(new THREE.TorusGeometry(0.06, 0.014, 5, 10), '#33353a', side * 0.485, 1.0, -0.135);
  // The board faces the traffic coming up to it.
  b.addBuilt(roadWorks(0, 0).build(), new THREE.Matrix4().setPosition(0, 0, 0.98));
  for (const [cx, cz] of [[-1.05, 0.75], [1.05, 0.75], [-1.05, -0.9], [1.05, -0.9]] as const) roadCone(b, cx, cz, 0, 1.1);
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

/** What a road zombie of variant `v` is. */
export function roadZombieKind(v: number): ZombieKind {
  return v % 5 === 4 ? 'brute' : v % 3 === 2 ? 'runner' : 'walker';
}

/** A road zombie as the ride first sees it, far off: part of the crowd (near by, see roadDead.ts). */
function zombie(crowd: CrowdBuilder, x: number, z: number, v: number): void {
  const kind = roadZombieKind(v);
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

/** Cars left where they stopped: a sedan burnt to its rims, a hatchback with a door hanging open, a taxi. */
const ROAD_WRECKS: ReadonlyArray<Pick<WreckOptions, 'style' | 'pose' | 'yaw' | 'door' | 'paint'>> = [
  { style: 'sedan', pose: 'burnt', yaw: 0.06, door: 0 },
  { style: 'hatch', pose: 'parked', yaw: -0.08, door: 1, paint: '#7a2a3a' },
  { style: 'taxi', pose: 'parked', yaw: 0.09, door: -1 },
];
function wreck(b: GeoBuilder, v: number): void {
  addWreck(b, new GeoBuilder(), new Rng(40 + v), 0, 0, { ...ROAD_WRECKS[v]!, night: false });
}

/** One zombie on its own (on-foot sections), facing +z. */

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
      richWheel(b, x + s * (hw - 0.22), rWheel, wz, rWheel, 0.34, { side: s as 1 | -1, fixed: true, style: 'steel', rim: '#4a5236', tread: 'chunky', lite: true });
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
  const was = b.surface;
  b.surface = Surf.None;
  const red = seed % 2 ? '#b8322a' : '#c23a2c';
  const cream = '#ece0c0';
  const hw = 1.25;
  const front = z + len / 2;
  const back = z - len / 2;
  const axles = [front - 1.4, back + 2.0];
  const rW = 0.52;
  // The body above the wheel arches, and the skirt below it in pieces between the arches, so the
  // wheels show in their openings instead of hiding behind a panel.
  b.rbox(hw * 2, 1.85, len, x, 2.03, z, red, 0.22, 3);
  const cuts = [back, axles[1]! - 0.68, axles[1]! + 0.68, axles[0]! - 0.68, axles[0]! + 0.68, front];
  for (let i = 0; i < cuts.length; i += 2) {
    const z0 = cuts[i]!;
    const z1 = cuts[i + 1]!;
    b.rbox(hw * 2, 0.62, z1 - z0, x, 0.85, (z0 + z1) / 2, '#3a3a3e', 0.06, 1);
  }
  // The arches' dark wells, inside the body behind each wheel.
  for (const wz of axles) b.box(hw * 2 - 0.5, 0.65, 1.3, x, 0.95, wz, '#141416');
  // A cream band under the windows with a thin line below it, rub rails, and the domed cream roof.
  b.box(hw * 2 + 0.03, 0.2, len - 0.3, x, 1.62, z, cream);
  b.box(hw * 2 + 0.026, 0.035, len - 0.3, x, 1.46, z, cream);
  for (const y of [1.2, 1.36]) b.box(hw * 2 + 0.03, 0.025, len - 0.3, x, y, z, shade(red, 0.78));
  b.rbox(hw * 2 - 0.06, 0.24, len - 0.3, x, 2.99, z, shade(cream, 0.94), 0.11, 3);
  for (let k = 1; k < 9; k++) b.box(hw * 2 - 0.3, 0.02, 0.03, x, 3.115, back + (k * len) / 9, shade(cream, 0.8));
  // The door stands open on the left behind the front wheel: a dark well with its steps and pole, the leaf folded back against the side.
  const door = front - 2.72;
  const winBack = back + 0.55;
  for (const s of [-1, 1]) {
    const face = x + s * (hw + 0.004);
    const winFront = s < 0 ? door - 0.55 : front - 0.75;
    const n = Math.round((winFront - winBack) / 0.95);
    const w = (winFront - winBack) / n;
    // Each window in its own rubber, some slid half open, with the three bars every state bus has.
    for (let k = 0; k < n; k++) {
      const wz = winBack + (k + 0.5) * w;
      const drop = (k * 7 + seed) % 4 === 0 ? 0.3 : 0;
      b.rbox(0.03, 0.8, w - 0.1, face, 2.22, wz, '#1a1b1d', 0.012, 1);
      b.box(0.036, 0.7 - drop, w - 0.2, face, 2.22 - drop / 2, wz, ['#33424e', '#2c3a45', '#3b4a55'][(k + seed) % 3]!);
      b.box(0.038, 0.22, w - 0.2, face, 2.45 - drop, wz, '#55656f');
      for (const y of [2.05, 2.2, 2.35]) b.box(0.05, 0.014, w - 0.16, face, y, wz, '#8f959a');
    }
    b.box(0.03, 0.05, len - 1.0, x + s * (hw + 0.012), 2.7, z, cream);
    b.box(0.05, 0.1, len - 1.4, x + s * (hw - 0.2), 3.17, z - 0.2, '#4a4e54');
  }
  for (let k = 0; k < 7; k++) b.box(hw * 2 - 0.4, 0.04, 0.05, x, 3.2, back + 0.6 + (k * (len - 1.6)) / 6, '#4a4e54');
  const side = x - hw;
  b.box(0.034, 2.02, 0.92, side - 0.004, 1.62, door, '#0f1113');
  for (let k = 0; k < 3; k++) {
    b.box(0.05, 0.1, 0.84, side - 0.006, 0.78 + k * 0.28, door, k % 2 ? '#3a3d42' : '#474b51');
    b.box(0.056, 0.018, 0.84, side - 0.008, 0.835 + k * 0.28, door, '#9aa0a6');
  }
  b.box(0.05, 1.15, 0.03, side - 0.012, 2.0, door + 0.06, '#c9b04a');
  for (const e of [-1, 1]) b.box(0.05, 2.1, 0.05, side - 0.012, 1.62, door + e * 0.48, shade(red, 0.7));
  b.box(0.05, 0.05, 1.0, side - 0.012, 2.66, door, shade(red, 0.7));
  // The leaf: red below, glazed above, hinged at the back edge and laid almost flat on the side.
  const lx = side - 0.12;
  b.rbox(0.05, 1.9, 0.8, lx, 1.62, door - 0.92, red, 0.02, 1, 0, 0.12, 0);
  for (const f of [-1, 1]) {
    b.box(0.02, 0.72, 0.58, lx + f * 0.024, 2.12, door - 0.92, '#33424e', 0, 0.12, 0);
    b.box(0.02, 0.12, 0.62, lx + f * 0.024, 1.5, door - 0.92, cream, 0, 0.12, 0);
  }
  b.box(0.05, 0.03, 0.34, lx - 0.05, 1.66, door - 0.92, '#c9ccd0', 0, 0.12, 0);
  // Front: split windscreen, the board, lamps, the bumper and the plate.
  for (const sx of [-1, 1]) {
    b.rbox(hw - 0.12, 1.08, 0.04, x + sx * (hw / 2 - 0.02), 2.18, front + 0.004, '#17181a', 0.015, 1);
    b.box(hw - 0.2, 0.98, 0.05, x + sx * (hw / 2 - 0.02), 2.18, front + 0.006, '#30404c');
    b.box(hw - 0.2, 0.3, 0.053, x + sx * (hw / 2 - 0.02), 2.5, front + 0.006, '#566771');
    b.box(0.56, 0.016, 0.02, x + sx * (hw / 2 - 0.02), 1.86, front + 0.035, '#141416', 0, 0, sx * 0.5);
  }
  b.box(0.08, 1.1, 0.06, x, 2.2, front + 0.01, red);
  b.rbox(1.9, 0.36, 0.06, x, 2.93, front + 0.005, '#1a1a1c', 0.02, 1);
  // Grille, headlamps in bright rims, mirrors on their arms.
  for (let k = 0; k < 5; k++) b.box(1.0, 0.03, 0.03, x, 1.0 + k * 0.075, front + 0.01, '#8a2219');
  for (const sx of [-1, 1]) {
    b.add(new THREE.CylinderGeometry(0.155, 0.155, 0.04, 16), '#b8bcc0', x + sx * (hw - 0.3), 1.05, front + 0.015, Math.PI / 2, 0, 0);
    b.tube([[x + sx * (hw - 0.08), 2.72, front - 0.05], [x + sx * (hw + 0.2), 2.74, front + 0.14], [x + sx * (hw + 0.22), 2.6, front + 0.16]], 0.016, '#1c1c1e', 0, 5);
    b.rbox(0.2, 0.34, 0.05, x + sx * (hw + 0.22), 2.42, front + 0.16, '#1c1c1e', 0.03, 1);
  }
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
    for (const s of [-1, 1]) richWheel(b, x + s * (hw - 0.2), rW, wz, rW, 0.32, { side: s as 1 | -1, fixed: true, style: 'steel', rim: '#c9ccd0', lite: true });
  }
  b.surface = was;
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

export function buildObstacleGeos(roadW: number, kinds: readonly ObstacleKind[] = ALL_KINDS): THREE.BufferGeometry[][] {
  const out: THREE.BufferGeometry[][] = [];
  for (const kind of kinds) {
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
        const { wheels } = captureWheels(draw, false);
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

/** Puts parts made in a car's own frame (front at +x) into a builder, nose to -z. */
function onCar(b: GeoBuilder): { add: (g: THREE.BufferGeometry, colour: string) => void; lit: (lamp: Lamp, g: THREE.BufferGeometry) => void } {
  return {
    add: (g, colour) => b.add(g, colour, 0, 0, 0, 0, Math.PI / 2),
    lit: (lamp, g) => lampInto(b, lamp).add(g, LAMP_COLOUR[lamp], 0, 0, 0, 0, Math.PI / 2),
  };
}

/** A delivery van, nose to -z: a short bonnet, a tall cargo body, and a courier's stripe round it. */
export function deliveryVan(b: GeoBuilder, body: string): void {
  shapedCar(b, 0, 0, { style: 'van', len: VAN_LEN, body });
  const { add } = onCar(b);
  const shape = carShape('van', VAN_LEN);
  const cabin = cabinSurface(shape);
  const win = windowSpans(shape);
  // The stripe is part of the side panel: it runs back from the door and round the rear corner.
  for (const [v0, v1, c] of [[0.3, 0.46, '#d8432f'], [0.2, 0.25, '#f2a01a']] as const) {
    for (const [a0, a1] of [[win.sideF[1] + 0.02, win.sideR[1] + 0.12], [2 * Math.PI - win.sideR[1] - 0.12, 2 * Math.PI - win.sideF[1] - 0.02]] as const) {
      add(grid(cabin, a0, a1, v0 * ROOF_V, v1 * ROOF_V, 16, 1, { lift: 0.005 }), c);
    }
  }
  // Sliding door rail, a roof vent and a rear step.
  const skin = carSkin('van', VAN_LEN);
  add(panel(skin.side(-1), -0.95, 1.06, 1.5, 0.03, { lift: 0.012, round: 0.4 }), '#2a2a2e');
  roundedBox(b, 0.52, 0.12, 0.52, 0, 2.23, 0.8, shade(body, 0.86), 0.05);
  roundedBox(b, 1.3, 0.05, 0.2, 0, 0.42, 2.5, '#3a3c42', 0.02);
}

let medic: THREE.BufferGeometry | null = null;
/**
 * An ambulance, nose to -z before it is turned by `ry`: the van's own body in white with a red band
 * right round it, a red cross on either side, and a light bar over the cab. Where the bar is, for a halo.
 */
export function ambulanceVan(b: GeoBuilder, glow: GeoBuilder, x: number, z: number, ry: number, lit: boolean): { x: number; y: number; z: number } {
  if (!medic) {
    const v = new GeoBuilder();
    shapedCar(v, 0, 0, { style: 'van', len: VAN_LEN, body: '#eeece4' });
    const { add } = onCar(v);
    const cabin = cabinSurface(carShape('van', VAN_LEN));
    const win = windowSpans(carShape('van', VAN_LEN));
    for (const [v0, v1] of [[0.2, 0.36], [0.42, 0.46]] as const) for (const [a0, a1] of [[win.sideF[1] + 0.02, win.sideR[1] + 0.12], [2 * Math.PI - win.sideR[1] - 0.12, 2 * Math.PI - win.sideF[1] - 0.02]] as const) {
      add(grid(cabin, a0, a1, v0 * ROOF_V, v1 * ROOF_V, 16, 1, { lift: 0.006 }), '#c8281f');
    }
    const skin = carSkin('van', VAN_LEN);
    for (const s of [-1, 1]) for (const [w, h] of [[0.5, 0.17], [0.17, 0.5]] as const) add(panel(skin.side(s), -1.0, 1.82, w, h, { lift: 0.014, round: 0.1 }), '#c8281f');
    roundedBox(v, 1.34, 0.09, 0.3, 0, 2.2, -0.62, '#3a3c42', 0.03);
    medic = v.build();
  }
  b.addBuilt(medic, new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z));
  const at = (u: number, v: number): [number, number] => [x + u * Math.cos(ry) + v * Math.sin(ry), z - u * Math.sin(ry) + v * Math.cos(ry)];
  for (const s of [-1, 1]) {
    const [px, pz] = at(s * 0.34, -0.62);
    (lit ? glow : b).rbox(0.58, 0.17, 0.26, px, 2.31, pz, s > 0 ? '#ff4030' : '#3a78ff', 0.05, 1, 0, ry, 0);
  }
  const [hx, hz] = at(0, -0.62);
  return { x: hx, y: 2.4, z: hz };
}

const JEEP: LoftShape = {
  halfL: 1.85, halfW: 0.8, base: 0.5, belt: 1.1, roof: 1.9, hoodEnd: 0.5, bootEnd: -1.8,
  gFront: 0.5, gRear: -1.8, rakeF: 0.1, rakeR: 0.1, hoodDrop: 0.07, bootDrop: 0.02,
};
let jeepSkin: BodySkin | null = null;

/** The jeep's driving seat (nose to -z): down in the tub, eyes just under the top of the screen. */
export const JEEP_SEAT = { x: 0.36, floor: 0.54, hipY: 0.82, hipZ: 0.24, recline: 0.16, wheelY: 1.2, wheelZ: -0.22, tilt: 0.45 } as const;
/** Where the tub is open: how far back and forward, and how wide. */
const JEEP_TUB: Hatch = { x0: -1.72, x1: 0.38, halfZ: 0.66, y: 0.95 };

/** An open-top jeep, nose to -z: slotted grille, folding screen, roll bar, a spare on the back. */
function openJeep(b: GeoBuilder, body: string): void {
  const { add, lit } = onCar(b);
  const skin = (jeepSkin ??= BodySkin.body(JEEP));
  const seam = shade(body, 0.35);
  const steel = '#26272b';
  const arches = [1.22, -1.2].map((x) => ({ x, y: 0.4, r: 0.465 }));
  add(cutDeck(cutArches(grid(bodySurface(JEEP), -Math.PI, Math.PI, 0, 1, 40, 12, { wrap: true }), arches, 0.5), JEEP_TUB), body);
  // The open tub: a steel floor and sides in the body's colour, with boxes over the rear wheels.
  const { floor } = JEEP_SEAT;
  const inner = shade(body, 0.62);
  const tubZ = (from: number, to: number): [number, number] => [to - from, -(from + to) / 2];
  const [tubL, tubMid] = tubZ(JEEP_TUB.x0, 0.7);
  b.box(1.38, 0.03, tubL, 0, floor - 0.015, tubMid, '#26272a');
  b.box(1.38, 1.1 - floor, 0.03, 0, (1.1 + floor) / 2, -0.7, '#141416');
  b.box(1.38, 1.1 - floor, 0.03, 0, (1.1 + floor) / 2, -JEEP_TUB.x0 + 0.015, inner);
  for (const s of [-1, 1]) {
    b.box(0.03, 1.1 - floor, tubL, s * (JEEP_TUB.halfZ + 0.015), (1.1 + floor) / 2, tubMid, inner);
    b.rbox(0.2, 0.9 - floor, 1.0, s * 0.58, (0.9 + floor) / 2, 1.22, inner, 0.04, 2);
  }
  for (const s of [-1, 1]) b.tube([[s * 0.7, 1.02, -0.43], [s * 0.7, 1.095, -0.36], [s * 0.7, 1.095, 1.66], [s * 0.7, 1.02, 1.74]], 0.032, body, 0.06, 8);
  // Bonnet: shut lines, a raised middle, latches, and vents by the screen.
  for (const s of [-1, 1]) {
    add(panel(skin.top, 1.1, s * 0.62, 1.15, 0.012, { lift: 0.002, flat: true, round: 0, nu: 5 }), seam);
    add(panel(skin.top, 0.85, s * 0.7, 0.05, 0.05, { lift: 0.014, dome: 0.006, round: 0.5 }), steel);
  }
  add(panel(skin.top, 1.12, 0, 1.05, 0.5, { lift: 0.022, dome: 0.012, round: 0.2, nu: 5, nv: 2 }), body);
  // Face: seven slots between round lamps, blinkers outboard, all let into the panel.
  const gy = 0.83;
  for (let i = -3; i <= 3; i++) add(panel(skin.front, i * 0.105, gy, 0.055, 0.27, { lift: 0.003, round: 0.8 }), '#121315');
  for (const s of [-1, 1]) {
    add(disc(skin.front, s * 0.54, gy + 0.03, 0.118, { inner: 0.09, lift: 0.018, dome: 0.008, seg: 18 }), CHROME_P);
    add(disc(skin.front, s * 0.54, gy + 0.03, 0.092, { lift: 0.008, seg: 18 }), '#b9bfc7');
    lit('head', disc(skin.front, s * 0.54, gy + 0.03, 0.09, { lift: 0.012, dome: 0.02, seg: 18 }));
    lit(s < 0 ? 'left' : 'right', disc(skin.front, s * 0.54, gy - 0.13, 0.036, { lift: 0.01, dome: 0.012, seg: 12 }));
    add(panel(skin.rear, s * 0.66, 0.82, 0.13, 0.26, { lift: 0.01, round: 0.35 }), '#1c1012');
    lit('tail', panel(skin.rear, s * 0.66, 0.875, 0.1, 0.12, { lift: 0.02, dome: 0.006, round: 0.4 }));
    lit(s < 0 ? 'left' : 'right', panel(skin.rear, s * 0.66, 0.755, 0.1, 0.06, { lift: 0.02, dome: 0.004, round: 0.4 }));
    const side = skin.side(s);
    // A cut-down door, its latch and strap, and black flares over the wheels.
    for (const x of [-0.4, 0.4]) add(panel(side, x, 0.82, 0.014, 0.44, { lift: 0.007, flat: true, round: 0, nv: 10 }), seam);
    add(panel(side, 0, 0.6, 0.81, 0.014, { lift: 0.007, flat: true, round: 0, nu: 5 }), seam);
    for (const y of [0.72, 0.95]) add(panel(side, 0.44, y, 0.1, 0.035, { lift: 0.02, dome: 0.004, round: 0.4 }), steel);
    add(panel(side, -0.26, 0.98, 0.13, 0.03, { lift: 0.022, dome: 0.006, round: 0.6 }), steel);
    for (const arch of arches) {
      const a = arch.x;
      add(archWell(arch, 0.5, 0.78, s, 0.515, 18), '#0c0c0e');
      add(new THREE.TorusGeometry(0.48, 0.045, 6, 16, Math.PI * 1.02).rotateZ(-Math.PI * 0.01).scale(1, 0.95, 2.4).translate(a, 0.4, s * 0.84), steel);
      wheel(b, s * 0.79, 0.4, -a, 0.4, 0.26, { side: s < 0 ? -1 : 1, tread: 'chunky', style: 'steel', rim: '#d8d4c8', dish: 0.05 });
    }
    frontSeat(b, s * JEEP_SEAT.x, JEEP_SEAT.hipY, JEEP_SEAT.hipZ, JEEP_SEAT.recline, floor, '#4a3f2e', false);
  }
  // A bench for two between the wheel boxes.
  b.rbox(0.94, 0.13, 0.42, 0, 0.86, 1.14, '#4a3f2e', 0.05, 2);
  b.rbox(0.94, 0.42, 0.1, 0, 1.08, 1.4, '#4a3f2e', 0.045, 2, 0.16);
  // Dashboard, wheel, folding screen in a tube frame, roll bar with back stays.
  b.rbox(1.3, 0.26, 0.12, 0, 1.06, -0.43, '#1f2023', 0.04, 2);
  for (const [dx, r] of [[-0.3, 0.046], [-0.39, 0.026], [-0.21, 0.026]] as const) b.add(new THREE.CylinderGeometry(r, r, 0.012, 16).rotateX(Math.PI / 2), '#d9d4c4', JEEP_SEAT.x + dx, 1.11, -0.366);
  steeringWheel(b, JEEP_SEAT.x, JEEP_SEAT.wheelY, JEEP_SEAT.wheelZ, 0.17, JEEP_SEAT.tilt);
  b.tube([[-0.68, 1.1, -0.5], [-0.66, 1.68, -0.36], [0.66, 1.68, -0.36], [0.68, 1.1, -0.5]], 0.026, body, 0.07, 7);
  glassInto(b).add(new THREE.PlaneGeometry(1.3, 0.5).rotateX(-0.235).rotateY(Math.PI), GLASS, 0, 1.41, -0.425);
  glassInto(b).add(new THREE.PlaneGeometry(1.3, 0.5).rotateX(0.235), GLASS, 0, 1.41, -0.42);
  b.tube([[-0.7, 1.08, 0.72], [-0.68, 1.92, 0.72], [0.68, 1.92, 0.72], [0.7, 1.08, 0.72]], 0.034, steel, 0.14, 8);
  for (const s of [-1, 1]) b.tube([[s * 0.68, 1.86, 0.74], [s * 0.7, 1.14, 1.62]], 0.026, steel, 0, 7);
  // Steel channel bumpers, a tow hook, plates.
  for (const [z, y] of [[-1.95, 0.56], [1.93, 0.56]] as const) roundedBox(b, 1.62, 0.15, 0.13, 0, y, z, steel, 0.03);
  for (const s of [-1, 1]) b.add(new THREE.TorusGeometry(0.045, 0.013, 6, 12), '#a8261c', s * 0.42, 0.53, -2.03, 0, Math.PI / 2, 0);
  plate(add, skin.front, 0.63, 0.01, '#f4f2ea', 0, 0.42);
  plate(add, skin.rear, 0.7, 0.01, '#f4f2ea', -0.36, 0.34);
  for (const s of [-1, 1]) {
    b.tube([[s * 0.7, 1.04, -0.46], [s * 0.76, 1.2, -0.47], [s * 0.91, 1.31, -0.482]], 0.019, steel, 0.05, 7);
    b.rbox(0.15, 0.11, 0.04, s * 0.93, 1.32, -0.48, steel, 0.018, 2);
    b.add(new THREE.PlaneGeometry(0.125, 0.085), '#8fa4b6', s * 0.93, 1.32, -0.458);
  }
  const spare = new GeoBuilder();
  richWheel(spare, 0, 0, 0, 0.36, 0.2, { side: 1, rim: '#d8d4c8', style: 'steel', dish: 0.05, tread: 'chunky', fixed: true });
  b.addBuilt(spare.build(), new THREE.Matrix4().compose(new THREE.Vector3(0.12, 0.98, 1.97), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.PI / 2, 0)), new THREE.Vector3(1, 1, 1)));
  // The canvas top, rolled up and strapped to the roll bar.
  b.add(new THREE.CylinderGeometry(0.1, 0.1, 1.24, 12), '#8a7d5a', 0, 2.03, 0.74, 0, 0, Math.PI / 2);
  for (const xx of [-0.45, 0.45]) b.add(new THREE.TorusGeometry(0.104, 0.014, 5, 14), '#3a3428', xx, 2.03, 0.74, 0, Math.PI / 2, 0);
  // Driver on the right.
  rider(b, { ...riderLook('#3f7fd0', '#000000', 'office'), hairStyle: 'short', helmet: undefined }, seatFor('jeep')!);
}

const RIG_LEN = 4.6;

/** The body a ride's scrapes and armour plates lie on, if it has panels to speak of. */
export function rideSkin(id: string): BodySkin | null {
  switch (id) {
    case 'hatch': return carSkin('hatch', 3.7);
    case 'suv': return carSkin('suv', 4.5);
    case 'rig': return carSkin('suv', RIG_LEN);
    case 'cab': return carSkin('classic', 4.05);
    case 'van': return carSkin('van', VAN_LEN);
    case 'jeep': return (jeepSkin ??= BodySkin.body(JEEP));
    // The auto's tub, whose flanks carry its scrapes.
    case 'auto': case 'eauto': return BodySkin.box(1.24, 0.7, 0.29, 0.58, 7, 5);
    default: return null;
  }
}

/**
 * Raj's SUV, field-armoured: steel plates bolted over the doors, guards over the lamps, weld mesh
 * on the side windows, a snorkel up the pillar, and the spare wheel on its back door.
 */
function rigArmour(b: GeoBuilder, body: string): void {
  const { add } = onCar(b);
  const skin = carSkin('suv', RIG_LEN);
  const plateC = shade(body, 0.7);
  for (const s of [-1, 1]) {
    const side = skin.side(s);
    // (One to a door, clear of the seams: they open.)
    for (const [x, w] of [[0.24, 1.26], [-0.69, 0.4]] as const) {
      add(panel(side, x, 0.76, w, 0.34, { lift: 0.024, round: 0.06, nu: 3 }), plateC);
      add(panel(side, x, 0.76, w - 0.1, 0.24, { lift: 0.029, dome: 0.002, round: 0.06, nu: 3 }), shade(body, 0.8));
      for (const dx of [-1, 1]) for (const dy of [-1, 1]) add(disc(side, x + dx * (w / 2 - 0.045), 0.76 + dy * 0.125, 0.016, { lift: 0.034, dome: 0.004, seg: 7 }), '#8e8f8a');
    }
    // Guards over the headlamps: thin bars bent round the wing.
    for (const d of [-0.055, 0, 0.055]) add(panel(skin.front, s * 0.7 + d, 0.93, 0.012, 0.25, { lift: 0.05, round: 0.2, nu: 1 }), '#1e1e20');
    add(panel(skin.front, s * 0.7, 0.93, 0.24, 0.012, { lift: 0.054, round: 0.2, nu: 3 }), '#1e1e20');
  }
  // Weld mesh over the side windows, standing off the glass and following its lean.
  const cabin = cabinSurface(carShape('suv', RIG_LEN));
  const win = windowSpans(carShape('suv', RIG_LEN));
  const v = new THREE.Vector3();
  for (const [a0, a1] of [win.sideF, win.sideR]) {
    const p0 = cabin(a0, 0.3, v).x;
    const p1 = cabin(a1, 0.3, v).x;
    const n = Math.max(3, Math.round(Math.abs(p1 - p0) / 0.15));
    for (const s of [-1, 1]) {
      const at = (x: number, k: number): [number, number, number] => {
        // The mesh is a flat sheet a finger's width outside the window, leaning in with it.
        const y = 1.22 + k * 0.52;
        return [s * (0.965 - k * 0.09), y, -x];
      };
      for (let i = 0; i <= n; i++) {
        const x = p0 + ((p1 - p0) * i) / n;
        b.tube([at(x, 0), at(x, 1)], 0.007, '#1e1e20', 0, 4);
      }
      for (const k of [0, 0.33, 0.66, 1]) b.tube([at(p0, k), at(p1, k)], k === 0 || k === 1 ? 0.012 : 0.007, '#1e1e20', 0, 4);
    }
  }
  // Snorkel: out of the left wing and up the windscreen pillar.
  b.tube([[-0.95, 1.02, -1.35], [-1.0, 1.16, -1.2], [-0.99, 1.24, -1.02], [-0.87, 1.9, -0.62]], 0.034, '#1c1d20', 0.07, 8);
  roundedBox(b, 0.09, 0.13, 0.11, -0.865, 1.96, -0.62, '#1c1d20', 0.03);
  // Spare wheel on the back door, on a bracket.
  const spare = new GeoBuilder();
  richWheel(spare, 0, 0, 0, 0.36, 0.22, { side: 1, rim: '#3a3e44', style: 'six', dish: 0.05, tread: 'chunky', fixed: true });
  b.addBuilt(spare.build(), new THREE.Matrix4().compose(new THREE.Vector3(0.12, 1.14, 2.46), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.PI / 2, 0)), new THREE.Vector3(1, 1, 1)));
  roundedBox(b, 0.4, 0.1, 0.08, 0.12, 1.14, 2.32, '#2a2a2e', 0.02);
}

/** The colour a ride is painted, or its stock colour. */
const paintOr = (paint: string | undefined, stock: string): string => paint ?? stock;

export function playerVehicleGeo(id: string, paint?: string): THREE.BufferGeometry {
  const b = new GeoBuilder();
  switch (id) {
    case 'van':
      deliveryVan(b, paintOr(paint, '#f2efe6'));
      break;
    case 'jeep':
      openJeep(b, paintOr(paint, '#5b6b3a'));
      break;
    case 'scooter':
      scooterBody(b, paintOr(paint, '#3fa7c9'));
      // Rider in a white kurta and a red helmet, feet on the board, hands on the bars.
      rider(b, riderLook('#f4f0e6', '#c8281f', 'kurta'), seatFor('scooter')!);
      break;
    case 'bike':
      motorbike(b, -1, '#2b4a8a', paintOr(paint, '#b8262b'), null);
      break;
    case 'sportsbike': {
      const sp = paintOr(paint, '#22a35a');
      sportsBody(b, sp, glassInto(b));
      // Rider tucked in, black leathers, yellow helmet.
      rider(b, { ...riderLook('#111114', '#f2c230'), legs: '#111114', top2: sp }, seatFor('sportsbike')!);
      break;
    }
    case 'hatch':
      shapedCar(b, 0, 0, { style: 'hatch', len: 3.7, body: paintOr(paint, '#d8432f') });
      break;
    case 'suv': {
      shapedCar(b, 0, 0, { style: 'suv', len: 4.5, body: paintOr(paint, '#e8e4da'), track: 0.06 });
      // Roof rails that rise out of the roof and run back.
      for (const s2 of [-1, 1]) b.tube([[s2 * 0.7, 1.8, -0.55], [s2 * 0.7, 1.9, -0.42], [s2 * 0.7, 1.91, 1.5], [s2 * 0.7, 1.8, 1.72]], 0.024, '#26272b', 0.12, 7);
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
      b.tube([[-0.72, 1.98, -0.85], [0.72, 1.98, -0.85]], 0.025, '#2a2a2e', 0, 6);
      // Four driving lamps on the front of the rack.
      for (const xx of [-0.54, -0.18, 0.18, 0.54]) {
        b.add(new THREE.CylinderGeometry(0.095, 0.06, 0.09, 14).rotateX(-Math.PI / 2), '#1a1b1e', xx, 2.1, -0.87);
        lampInto(b, 'head').add(new THREE.SphereGeometry(1, 12, 7).scale(0.083, 0.083, 0.022), LAMP_COLOUR.head, xx, 2.1, -0.915);
      }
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
      b.cylinder(0.32, 0.12, 0.35, 2.06, 0.05, '#2e3030', 18);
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
    hairStyle: woman ? pick(['bun', 'ponytail', 'long', 'braid', 'french', 'bangs'] as const) : pick(old ? (['short', 'bald', 'side'] as const) : (['short', 'short', 'messy', 'cap', 'bald', 'side'] as const)),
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

/** How many different people walk a city's streets. Each takes several milliseconds to make, once. */
const STREET_CAST = 12;
const castLook = (n: number, india: boolean): Look => passerbyLook(new Rng(7000 + n * 97), india);

/** Makes the people of the streets one at a time, a step each, while a menu is up: a road then opens sooner. `dead`: only those the story meets. */
export function* makeCast(dead: boolean): Generator<void> {
  if (!dead) for (let n = 0; n < STREET_CAST; n++) yield void crowdBody(castLook(n, true));
  for (let v = 0; v < 11; v++) yield void crowdBody(zombieLook(v % 4 === 3 ? 'brute' : 'walker', v));
}

/**
 * A passer-by on the footpath. Most walk up and down a stretch of footpath from `z` towards smaller
 * z (no more than `room` metres); the rest stand about, some on their phones. `toward` picks which
 * way a walker sets off. Returns how much footpath the walk takes (0 for someone standing).
 */
export function streetPerson(crowd: CrowdBuilder, rng: Rng, x: number, z: number, toward: boolean, india: boolean, room: number): number {
  const f = new Figure(castLook(rng.int(0, STREET_CAST), india), bakeMat, undefined, 'crowd');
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
  // Parked ones stand in rows and are passed in a moment: lighter, and lighter still on Low.
  const thin = GeoBuilder.leafFine ? 1 : 2;
  const key = `${kind}|${colour}|${extra}|${thin}`;
  // A player's bike is built with its wheels apart (to turn them), so it can't share the cache.
  const capture = capturingWheels();
  const hit = capture ? undefined : twoWheelCache.get(key);
  if (hit) return hit;
  const g = new GeoBuilder();
  const plateC = extra % 2 ? '#f2c230' : '#f4f0e6';
  const wasThin = GeoBuilder.thin;
  if (!capture) GeoBuilder.thin = thin;
  if (kind === 'scooter') scooterBody(g, colour, plateC);
  else commuterBody(g, colour, plateC);
  if (extra === 1) {
    // A helmet hanging off the mirror.
    g.ellipsoid(0.14, 0.13, 0.15, 0.27, 1.0, -0.4, '#e8e4d8', 12);
  } else if (extra === 2) {
    // A dusty cover over the seat.
    g.rbox(0.46, 0.26, 0.86, 0, 0.82, 0.3, '#6a6e66', 0.1, 2);
  }
  GeoBuilder.thin = wasThin;
  const geo = g.build(!capture);
  if (!capture) {
    geo.userData.rough = farShape(geo, 0.12);
    twoWheelCache.set(key, geo);
  }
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
