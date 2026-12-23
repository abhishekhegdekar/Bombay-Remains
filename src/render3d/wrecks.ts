import * as THREE from 'three';
import type { Rng } from '../core/rng';
import { carProfile, carStations, kaaliPeeli, shapedCar, type CarStyle } from './cars';
import { farShape } from './farShape';
import { GeoBuilder } from './geo';
import { deliveryTruck, deliveryVan } from './props';
import type { Footprint } from './placement';

/**
 * Cars left behind by the outbreak, built from the game's real vehicle models (not stand-in
 * boxes) and then damaged: a door hanging open on its hinge, glass smashed out, a headlamp
 * broken, a tyre gone flat, rust and dust over the paint. The whole car is built at the origin
 * and then turned and set down as one piece, so the wheels, doors and body always line up.
 *
 * Poses: parked where it stopped, nose down in the ditch, on its side, on its roof, or burnt out.
 */
export type WreckStyle = 'hatch' | 'sedan' | 'taxi' | 'van' | 'truck';
export type WreckPose = 'parked' | 'ditch' | 'side' | 'roof' | 'burnt';

export const WRECK_STYLES: readonly WreckStyle[] = ['hatch', 'sedan', 'taxi', 'van', 'truck'];

const PAINT = ['#c0392b', '#e8e4d8', '#2c6fb0', '#3d3f44', '#d98e04', '#6a7a5a', '#8a8f96', '#7a2a3a', '#d8d2c4'];
const BAG = ['#c8281f', '#2e6fb7', '#f2c230', '#3f9e5a', '#8b3fa8', '#e0602a', '#5a3e26'];
const RUST = ['#7a4426', '#8a5430', '#6a3a22'];
const DUST = '#b4a68c';
const SMASHED = '#0d0f12';
const SOOT = '#2a2420';
const SHARD = '#a8bccb';

/** Body measurements per style, in the car's own frame (nose to -z, centred on the origin). */
interface Dims {
  len: number;
  /** Half width of the body. */
  hw: number;
  /** Bottom of the body, beltline (door top) and roof. */
  base: number;
  belt: number;
  roof: number;
  wheelR: number;
  /** Axle positions along z. */
  axles: number[];
  /** Front door: its hinge (front edge) along z, and its length. */
  doorZ: number;
  doorLen: number;
  /** Headlamps: height and how far out from the middle, and the nose's z. */
  lampY: number;
  lampX: number;
  noseZ: number;
}

const CAR_LEN: Record<'hatch' | 'sedan' | 'taxi', number> = { hatch: 3.7, sedan: 4.3, taxi: 4.05 };

function dims(style: WreckStyle): Dims {
  if (style === 'van') {
    return { len: 4.95, hw: 0.95, base: 0.3, belt: 1.25, roof: 2.2, wheelR: 0.36, axles: [-1.55, 1.6], doorZ: -1.55, doorLen: 0.72, lampY: 1.02, lampX: 0.66, noseZ: -2.36 };
  }
  if (style === 'truck') {
    return { len: 6.5, hw: 1.15, base: 0.4, belt: 1.5, roof: 3.05, wheelR: 0.45, axles: [-2.3, 1.6, 2.5], doorZ: -3.0, doorLen: 1.05, lampY: 0.9, lampX: 0.85, noseZ: -3.2 };
  }
  const cs: CarStyle = style === 'taxi' ? 'classic' : style;
  const p = carProfile(cs);
  const len = CAR_LEN[style];
  const st = carStations(cs, len);
  // The car's own frame has its front at +x of the profile; with the nose to -z that is z = -x.
  const doorFront = st.mid + 0.05 + len * 0.22;
  return {
    len, hw: p.width / 2, base: p.base, belt: p.belt, roof: p.roof + (style === 'taxi' ? 0.2 : 0), wheelR: p.wheelR,
    axles: [-len * 0.33, len * 0.33 * 0.95], doorZ: -doorFront, doorLen: len * 0.22, lampY: p.belt - 0.18, lampX: p.width / 2 - 0.3, noseZ: -(len / 2 + 0.02),
  };
}

/** How much ground a wreck takes, for the placer. Turn it with the same yaw the wreck gets. */
export function wreckSize(style: WreckStyle, pose: WreckPose): { hw: number; hl: number } {
  const d = dims(style);
  // A car on its side lies across its own height. A truck's mirrors stand well out from its cab.
  const hw = pose === 'side' ? d.roof / 2 : d.hw + 0.15;
  return { hw: style === 'truck' ? hw + 0.15 : hw, hl: d.len / 2 + (pose === 'ditch' ? 0.4 : 0.1) };
}

export interface WreckOptions {
  style: WreckStyle;
  pose: WreckPose;
  /** Rotation about y, as on a Three.js object (0 = nose to -z). */
  yaw: number;
  /** Which side's front door hangs open: -1 left, 1 right, 0 shut. */
  door: -1 | 0 | 1;
  night: boolean;
  paint?: string;
}

/** Builds the vehicle itself, undamaged, at the origin with its nose to -z. */
function body(b: GeoBuilder, o: WreckOptions, paint: string): void {
  const burnt = o.pose === 'burnt';
  if (o.style === 'van') deliveryVan(b, burnt ? SOOT : paint);
  else if (o.style === 'truck') deliveryTruck(b, burnt ? 2 : paint === PAINT[0] ? 1 : 0);
  else if (o.style === 'taxi' && !burnt) kaaliPeeli(b, 0, 0, -1);
  else {
    const style: CarStyle = o.style === 'taxi' ? 'classic' : o.style;
    shapedCar(b, 0, 0, { style, len: CAR_LEN[o.style], body: burnt ? SOOT : paint, dir: -1, vintage: o.style === 'taxi', glass: burnt ? SMASHED : undefined, grime: 1 });
  }
}

/** The damage, in the car's own frame. */
function damage(b: GeoBuilder, glow: GeoBuilder, rng: Rng, o: WreckOptions, d: Dims, paint: string): void {
  const burnt = o.pose === 'burnt';
  const out = d.hw + 0.016;
  // A door swung out on its front hinge, and the dark doorway it left.
  if (o.door !== 0 && !burnt) {
    const s = o.door;
    const open = rng.range(0.55, 1.15);
    const h = d.belt - d.base - 0.06;
    const hx = s * (d.hw + 0.02);
    // Closed, the door runs back (+z) from the hinge; open, it swings out to side s.
    const cx = hx + s * Math.sin(open) * (d.doorLen / 2);
    const cz = d.doorZ + Math.cos(open) * (d.doorLen / 2);
    b.box(0.06, h, d.doorLen, cx, d.base + 0.03 + h / 2, cz, o.style === 'taxi' ? '#18181b' : paint, 0, s * open, 0);
    // The door's window frame, glass gone.
    const fh = Math.max(0.2, (d.roof - d.belt) * 0.7);
    for (const zz of [-0.45, 0.45]) {
      const lz = zz * d.doorLen * 0.92;
      b.box(0.04, fh, 0.04, hx + s * Math.sin(open) * (d.doorLen / 2 + lz), d.belt + fh / 2, d.doorZ + Math.cos(open) * (d.doorLen / 2 + lz), '#232327', 0, s * open, 0);
    }
    b.box(0.04, 0.04, d.doorLen, cx, d.belt + fh, cz, '#232327', 0, s * open, 0);
    b.box(0.012, h * 0.92, d.doorLen * 0.94, s * out, d.base + 0.03 + h / 2, d.doorZ + d.doorLen / 2, '#141518');
  }
  // Smashed side windows: black holes with a few pale shards still in the frame.
  const glassH = Math.max(0.2, (d.roof - d.belt) * 0.55);
  for (const s of [-1, 1]) {
    if (burnt || rng.chance(0.55)) {
      const zc = d.doorZ + d.doorLen * rng.range(0.4, 1.4);
      b.box(0.012, glassH, d.doorLen * 0.7, s * (out + 0.004), d.belt + glassH * 0.6, zc, SMASHED);
      if (!burnt) for (let k = 0; k < 3; k++) b.box(0.014, 0.12 + k * 0.04, 0.02, s * (out + 0.008), d.belt + 0.08 + k * 0.05, zc - 0.2 + k * 0.17, SHARD);
    }
  }
  // A broken headlamp, and sometimes both.
  for (const s of [-1, 1]) if (burnt || rng.chance(0.5)) b.box(0.36, 0.14, 0.03, s * d.lampX, d.lampY, d.noseZ - 0.035, SMASHED);
  // Rust breaking through low on the doors and round the arches; dust settled on the roof and bonnet.
  for (let k = 0; k < 6; k++) {
    const s = k % 2 ? 1 : -1;
    const zz = rng.range(-d.len * 0.4, d.len * 0.4);
    b.box(0.012, rng.range(0.08, 0.2), rng.range(0.15, 0.5), s * (out + 0.006), d.base + rng.range(0.06, 0.3), zz, RUST[k % RUST.length]!);
  }
  if (!burnt) {
    b.box(d.hw * 1.2, 0.012, d.len * 0.22, 0, d.roof + 0.008, rng.range(-0.3, 0.3), DUST);
    b.box(d.hw * 1.1, 0.012, 0.5, rng.range(-0.2, 0.2), d.belt + 0.035, d.noseZ + 0.6, DUST);
  }
  // A flat tyre: the rubber spread on the road under one wheel.
  if (!burnt && rng.chance(0.6)) {
    const s = rng.chance(0.5) ? 1 : -1;
    b.box(0.3, 0.05, d.wheelR * 1.4, s * (d.hw - 0.08), 0.025, d.axles[0]!, '#141416');
  }
  // Burnt out: the paint gone to rust and soot, embers still glowing in the cabin after dark.
  if (burnt) {
    b.box(d.hw * 1.7, 0.012, d.len * 0.35, 0, d.belt + 0.03, d.noseZ + d.len * 0.2, '#6a3a22');
    if (o.night) {
      glow.box(d.hw * 1.0, 0.05, d.len * 0.3, 0, d.base + 0.45, 0, '#c8401a');
      for (const [dx, dz, r, h] of [[0, 0, 0.18, 0.55], [0.12, 0.2, 0.12, 0.4], [-0.12, -0.15, 0.13, 0.45]] as Array<[number, number, number, number]>) {
        glow.cylinder(r, h, dx, d.base + 0.5 + h / 2, dz, '#ff7a1a', 5, 0.01);
      }
    }
  } else if (o.night && rng.chance(0.4)) {
    // Hazards still blinking on a battery that has not quite died.
    for (const s of [-1, 1]) glow.box(0.16, 0.09, 0.04, s * (d.lampX + 0.08), d.lampY - 0.08, d.noseZ - 0.04, '#ffb020');
  }
}

/**
 * Builds one wreck into `b` (body) and `glow` (fire and hazard lights), centred at (x, z).
 * Returns the ground it covers.
 */
export function addWreck(b: GeoBuilder, glow: GeoBuilder, rng: Rng, x: number, z: number, o: WreckOptions): Footprint {
  const d = dims(o.style);
  const paint = o.paint ?? PAINT[rng.int(0, PAINT.length)]!;
  const car = new GeoBuilder();
  const fire = new GeoBuilder();
  body(car, o, paint);
  damage(car, fire, rng, o, d, paint);
  // Turn and set down the whole car: build-frame centre at mid height, then the pose.
  const cy = d.roof / 2;
  let y = cy;
  let pitch = 0;
  let roll = 0;
  switch (o.pose) {
    case 'ditch':
      pitch = -0.2;
      roll = rng.range(-0.08, 0.08);
      y = cy - 0.28;
      break;
    case 'side':
      roll = (rng.chance(0.5) ? 1 : -1) * (Math.PI / 2 - 0.04);
      // A truck rests on its mirrors, pressed into the earth.
      y = d.hw + (o.style === 'truck' ? 0.1 : 0.02);
      break;
    case 'roof':
      roll = Math.PI;
      y = cy + 0.02;
      break;
    case 'burnt':
      // Tyres burnt away: it sits on its rims.
      y = cy - 0.12;
      roll = rng.range(-0.03, 0.03);
      break;
    default:
      // Settled on a flat or two.
      roll = rng.range(-0.04, 0.04);
      pitch = rng.range(-0.03, 0.03);
  }
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, o.yaw, roll, 'YXZ')),
    new THREE.Vector3(1, 1, 1),
  ).multiply(new THREE.Matrix4().makeTranslation(0, -cy, 0));
  const g = car.build();
  const rough = farShape(g, 0.14);
  g.userData.rough = rough;
  b.addBuilt(g, m);
  g.dispose();
  rough.dispose();
  const fg = fire.build();
  if (fg.getAttribute('position')) glow.addBuilt(fg, m);
  fg.dispose();
  // Round it on the ground: glass, a suitcase dropped by the open door, soot under a burnt one, a
  // heap of earth at the nose of one in the ditch.
  const c = Math.cos(o.yaw);
  const sn = Math.sin(o.yaw);
  const at = (lx: number, lz: number): [number, number] => [x + lx * c + lz * sn, z - lx * sn + lz * c];
  for (let k = 0; k < 5; k++) {
    const [gx, gz] = at(rng.range(-d.hw - 0.8, d.hw + 0.8), rng.range(-d.len / 2, d.len / 2));
    b.box(rng.range(0.08, 0.2), 0.012, rng.range(0.06, 0.14), gx, 0.008, gz, SHARD, 0, rng.range(0, 3), 0);
  }
  if (o.door !== 0 && o.pose === 'parked') {
    const [sx, sz] = at(o.door * (d.hw + 0.95), d.doorZ + 1.1);
    const colour = BAG[rng.int(0, BAG.length)]!;
    suitcase(b, sx, sz, rng.range(0, 3), colour);
  }
  if (o.pose === 'burnt') {
    const [sx, sz] = at(0, 0);
    b.box(d.hw * 2 + 1, 0.01, d.len + 0.9, sx, 0.006, sz, '#1e1c1a', 0, o.yaw, 0);
  }
  if (o.pose === 'ditch') {
    const [sx, sz] = at(0, -d.len / 2 - 0.1);
    b.blob(0.9, sx, -0.25, sz, '#5a4a36', 0.5);
  }
  const size = wreckSize(o.style, o.pose);
  return { x, z, hw: size.hw, hl: size.hl, yaw: o.yaw };
}

/** A suitcase dropped on its side: rounded, strapped, with its handle, corners and a label. */
export function suitcase(b: GeoBuilder, x: number, z: number, yaw: number, colour: string): void {
  const c = new GeoBuilder();
  const paint = `#${new THREE.Color(colour).lerp(new THREE.Color('#4a4034'), 0.35).getHexString()}`;
  c.rbox(0.48, 0.24, 0.7, 0, 0.13, 0, paint, 0.045, 2);
  c.box(0.485, 0.012, 0.705, 0, 0.13, 0, '#2a2622');
  for (const e of [-0.2, 0.2]) c.box(0.49, 0.248, 0.045, 0, 0.13, e, '#4a3524');
  c.tube([[0.24, 0.13, -0.09], [0.3, 0.13, -0.07], [0.3, 0.13, 0.07], [0.24, 0.13, 0.09]], 0.012, '#2a2622', 0, 5);
  c.box(0.1, 0.004, 0.07, -0.05, 0.256, 0.02, '#e4dcc4', 0, 0.3, 0);
  b.addBuilt(c.build(), new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z));
}

/** A random wreck for a stretch of roadside: mostly cars, the odd van or truck, mostly parked. */
export function randomWreck(rng: Rng, night: boolean, heavy = false): Omit<WreckOptions, 'yaw' | 'door'> {
  const r = rng.next();
  const style: WreckStyle = r < 0.3 ? 'hatch' : r < 0.58 ? 'sedan' : r < 0.74 ? 'taxi' : r < 0.9 || !heavy ? 'van' : 'truck';
  const q = rng.next();
  const pose: WreckPose = q < 0.5 ? 'parked' : q < 0.66 ? 'ditch' : q < 0.78 ? 'burnt' : q < 0.9 ? 'roof' : 'side';
  return { style, pose: style === 'truck' && (pose === 'roof' || pose === 'side') ? 'parked' : pose, night };
}
