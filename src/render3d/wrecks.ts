import * as THREE from 'three';
import type { Rng } from '../core/rng';
import { carOpenings, carProfile, carStations, kaaliPeeli, shapedCar, VAN_LEN, type CarStyle } from './cars';
import { farShape } from './farShape';
import { GeoBuilder } from './geo';
import { grid, ROOF_V, type Surface } from './loft';
import { LAMP_COLOUR, panel } from './panels';
import type { Footprint } from './placement';
import { deliveryTruck, deliveryVan } from './props';
import { Surf } from './surfaces';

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
const DUST = '#b4a68c';
const SMASHED = '#0d0f12';
const HOLE = '#08090b';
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
  // A car on its side lies across its own height (a van's, with the ribs of its roof). A truck's mirrors stand well out from its cab.
  const hw = pose === 'side' ? d.roof / 2 + (style === 'van' ? 0.05 : 0) : d.hw + 0.15;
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

/** The styles that are one of the smooth cars of cars.ts, by name and length: the ones with doors to open and windows to break. */
const CAR: Partial<Record<WreckStyle, readonly [CarStyle, number]>> = { hatch: ['hatch', CAR_LEN.hatch], sedan: ['sedan', CAR_LEN.sedan], taxi: ['classic', CAR_LEN.taxi], van: ['van', VAN_LEN] };

/** Adds to a car built with its nose to -z what is made with the nose to +x, as the car's own skin is. */
const onSkin = (b: GeoBuilder, g: THREE.BufferGeometry, colour: string): void => b.add(g, colour, 0, 0, 0, 0, Math.PI / 2);

/** A window put in: the dark of the cabin, and the glass that is left in the frame all round it. `lo` to `hi` round the cabin. */
function smashed(b: GeoBuilder, rng: Rng, cabin: Surface, lo: number, hi: number, shards: boolean): void {
  const [v0, v1] = [0.03, ROOF_V - 0.01];
  onSkin(b, grid(cabin, lo, hi, v0, v1, 8, 4, { lift: 0.007 }), HOLE);
  if (!shards) return;
  const at = (u: number, v: number): THREE.Vector3 => {
    const p = cabin(lo + (hi - lo) * u, v0 + (v1 - v0) * v, new THREE.Vector3());
    return p.add(new THREE.Vector3(0, 0.004, Math.sign(p.z) * 0.012));
  };
  // Round the frame, a tooth of glass at a time: long ones at the sill, small ones along the top.
  const teeth: number[] = [];
  const rim = (t: number): [number, number] => (t < 1 ? [t, 0] : t < 2 ? [1, t - 1] : t < 3 ? [3 - t, 1] : [0, 4 - t]);
  for (let t = 0; t < 4;) {
    const wide = rng.range(0.12, 0.3);
    const next = Math.min(4, t + wide);
    if (rng.chance(0.72)) {
      const [a, c] = [rim(t), rim(next - 0.001)];
      const mid = rim((t + next) / 2 + rng.range(-0.04, 0.04));
      const deep = rng.range(0.12, t < 1 ? 0.5 : 0.3);
      const tip = [mid[0] + (0.5 - mid[0]) * deep, mid[1] + (0.5 - mid[1]) * deep] as const;
      const [p, q, r] = [at(...a), at(...c), at(...tip)];
      teeth.push(...p.toArray(), ...q.toArray(), ...r.toArray(), ...p.toArray(), ...r.toArray(), ...q.toArray());
    }
    t = next;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(teeth, 3));
  g.computeVertexNormals();
  onSkin(b, g, SHARD);
}

/** The front door on side `s` swung out on its hinge by `open`, its empty window frame with it, and the way in that it left. */
function openDoor(b: GeoBuilder, rng: Rng, o: WreckOptions, paint: string, style: CarStyle, len: number, s: number, open: number): void {
  const { door, skin, cabin, windows } = carOpenings(style, len);
  const side = skin.side(s);
  const [mid, y, w, h] = [(door.front + door.back) / 2, (door.top + door.low) / 2, door.front - door.back, door.top - door.low];
  onSkin(b, panel(side, mid, y, w - 0.015, h, { lift: 0.006, flat: true, round: 0.12, nu: 4, nv: 6 }), HOLE);
  // The seat, just inside.
  onSkin(b, panel(side, mid - w * 0.14, y - h * 0.16, w * 0.5, h * 0.4, { lift: 0.011, flat: true, round: 0.5, nu: 3, nv: 3 }), '#2b2723');
  const [lo, hi] = s > 0 ? windows.sideF : [2 * Math.PI - windows.sideF[1], 2 * Math.PI - windows.sideF[0]];
  smashed(b, rng, cabin, lo, hi, false);
  // The hinge, on the skin at the door's front edge.
  const [hinge, out] = [new THREE.Vector3(), new THREE.Vector3()];
  side(door.front, y, hinge, out);
  const swing = new THREE.Matrix4().makeTranslation(hinge.x, 0, hinge.z).multiply(new THREE.Matrix4().makeRotationY(s * open)).multiply(new THREE.Matrix4().makeTranslation(-hinge.x, 0, -hinge.z));
  const hang = (g: THREE.BufferGeometry, colour: string): void => onSkin(b, g.applyMatrix4(swing), colour);
  const shell = (lift: number): THREE.BufferGeometry => panel(side, mid, y, w, h, { lift, dome: 0.004, round: 0.1, nu: 5, nv: 8 });
  hang(shell(0.05), o.style === 'taxi' ? '#18181b' : paint);
  // Its inner side: the same shape turned about, trimmed in cloth, with an armrest.
  const lining = shell(0.02);
  const ix = lining.index!.array as Uint16Array | Uint32Array;
  for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1]!, ix[i]!];
  const n = lining.getAttribute('normal');
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  hang(lining, '#3a3632');
  const inner = new THREE.Vector3();
  side(mid - w * 0.05, y + h * 0.1, inner, out);
  hang(new THREE.CapsuleGeometry(0.03, w * 0.42, 3, 8).rotateZ(Math.PI / 2).translate(inner.x, inner.y, inner.z - s * 0.02), '#201e1c');
  // The window's frame, standing up from the door, and the glass that is wound down into it.
  const loop: THREE.Vector3[] = [];
  for (const [u, v] of [[0, 0.02], [0, 0.5], [0, 0.96], [0.5, 0.99], [1, 0.96], [1, 0.5], [1, 0.02]] as const) loop.push(cabin(lo + (hi - lo) * u, v * ROOF_V, new THREE.Vector3()));
  const frame = new THREE.CatmullRomCurve3(loop, false, 'catmullrom', 0.15);
  hang(new THREE.TubeGeometry(frame, 18, 0.017, 6), '#1c1d20');
}

/** The damage, in the car's own frame. */
function damage(b: GeoBuilder, glow: GeoBuilder, rng: Rng, o: WreckOptions, d: Dims, paint: string): void {
  const burnt = o.pose === 'burnt';
  const car = CAR[o.style];
  if (car) {
    const { cabin, windows } = carOpenings(...car);
    if (o.door !== 0 && !burnt) openDoor(b, rng, o, paint, ...car, o.door, rng.range(0.7, 1.15));
    for (const s of [-1, 1]) for (const [i, span] of [windows.sideF, windows.sideR].entries()) {
      // (A van's load space has no windows, and an open door has taken its own with it.)
      if ((i === 1 && o.style === 'van') || (i === 0 && s === o.door) || !(burnt || rng.chance(0.34))) continue;
      const [lo, hi] = s > 0 ? span : [2 * Math.PI - span[1], 2 * Math.PI - span[0]];
      smashed(b, rng, cabin, lo, hi, !burnt);
    }
  }
  // A flat tyre: the rubber spread on the road under one wheel.
  if (!burnt && rng.chance(0.6)) b.ellipsoid(0.17, 0.045, d.wheelR * 0.68, (rng.chance(0.5) ? 1 : -1) * (d.hw - 0.12), 0.035, d.axles[0]!, '#141416', 12);
  if (burnt) {
    if (o.night) {
      // Embers still glowing in the cabin.
      glow.box(d.hw * 1.0, 0.05, d.len * 0.3, 0, d.base + 0.45, 0, '#c8401a');
      for (const [dx, dz, r, h] of [[0, 0, 0.18, 0.55], [0.12, 0.2, 0.12, 0.4], [-0.12, -0.15, 0.13, 0.45]] as Array<[number, number, number, number]>) {
        glow.cylinder(r, h, dx, d.base + 0.5 + h / 2, dz, '#ff7a1a', 5, 0.01);
      }
    }
  } else if (o.night && rng.chance(0.4)) {
    // Hazards still blinking on a battery that has not quite died.
    for (const s of [-1, 1]) glow.ellipsoid(0.07, 0.045, 0.03, s * (d.lampX + 0.08), d.lampY - 0.08, d.noseZ - 0.02, '#ffb020', 8);
  }
}

/**
 * What the weather did to it: dust on whatever faces up, mud thrown up from the road, the shine gone out
 * of the paint, and lamps that are dead or broken. On the painted parts rust comes through (Surf.Wreck).
 */
function weather(g: THREE.BufferGeometry, rng: Rng, d: Dims, burnt: boolean): void {
  const [pos, nor, col, surf] = (['position', 'normal', 'color', 'surf'] as const).map((n) => g.getAttribute(n).array as Float32Array) as [Float32Array, Float32Array, Float32Array, Float32Array];
  const rgb = (c: string): [number, number, number] => new THREE.Color(c).toArray() as [number, number, number];
  const lamp = rgb(LAMP_COLOUR.head);
  const [dead, out] = [rgb('#8f9088'), rgb('#15171a')];
  const broken = [rng.chance(0.5), rng.chance(0.5)];
  const [dust, mud] = [rgb(burnt ? '#5a4a3e' : DUST), rgb('#4a3a2a')];
  const seed = rng.range(0, 40);
  for (let i = 0, k = 0; k < surf.length; i += 3, k++) {
    if (surf[k] === Surf.Pane) continue;
    const [r, gr, bl] = [col[i]!, col[i + 1]!, col[i + 2]!];
    const [x, y, z] = [pos[i]!, pos[i + 1]!, pos[i + 2]!];
    if (Math.abs(r - lamp[0]) + Math.abs(gr - lamp[1]) + Math.abs(bl - lamp[2]) < 0.003) {
      col.set(burnt || broken[x < 0 ? 0 : 1] ? out : dead, i);
      continue;
    }
    const bright = r * 0.3 + gr * 0.6 + bl * 0.1;
    const hi = Math.max(r, gr, bl);
    // Rubber and the holes stay as they are; paint is anything with a colour or some light in it.
    const painted = burnt || bright > 0.055 || (hi > 0.03 && hi > Math.min(r, gr, bl) * 1.8);
    if (painted) surf[k] = Surf.Wreck;
    const fade = painted ? 0.16 : 0;
    const drift = 0.5 + 0.5 * Math.sin(x * 2.3 + seed) * Math.cos(z * 1.7 + seed * 1.3);
    const top = Math.max(0, nor[i + 1]! - 0.35) * (0.2 + 0.32 * drift) * (y > d.base ? 1 : 0.3);
    const low = Math.max(0, 1 - (y - 0.05) / (d.base + 0.3)) * (0.35 + 0.3 * drift);
    for (let q = 0; q < 3; q++) {
      let c = col[i + q]!;
      c += (bright - c) * fade;
      c += (dust[q]! - c) * top;
      col[i + q] = c + (mud[q]! - c) * low;
    }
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
  weather(g, rng, d, o.pose === 'burnt');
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
