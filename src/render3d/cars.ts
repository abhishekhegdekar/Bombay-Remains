import * as THREE from 'three';
import { Surf } from './surfaces';
import { richWheel } from './wheels';
import { GeoBuilder } from './geo';
import { archWell, bodySurface, boxSurface, cabinSurface, cutArches, cutDeck, exponentFor, grid, ROOF_V, windowSpans, type Hatch, type LoftShape } from './loft';
import { BodySkin, disc, LAMP_COLOUR, lampInto, panel, type Face, type Lamp } from './panels';

/**
 * Rounded cars. Each body and glasshouse is a smooth lofted shell (loft.ts) shaped by the style's
 * profile, with flush glass cut from the cabin surface. Noses point to -z when `dir` is -1.
 */

/** The delivery van's length. */
export const VAN_LEN = 4.8;

const GLASS = '#2a3e52';
const CHROME = '#d4d8dc';
const TRIM = '#232327';
/** Inside a lamp: the dark bowl, and the bright reflector in it. */
const BOWL = '#101114';
const REFLECTOR = '#b9bfc7';

export type CarStyle = 'classic' | 'sedan' | 'hatch' | 'suv' | 'london' | 'van';

/**
 * While set, cars built with shapedCar put their windows here instead of in the body, and get an
 * open cabin with seats, a dashboard and a steering wheel behind them. The player's ride uses it,
 * so its glass can be drawn see-through with reflections (see finish.ts).
 */
let glassSink: GeoBuilder | null = null;

/** Builds a car with its windows split out: the body as `result`, the glass as its own geometry. */
export function captureGlass<T>(fn: () => T): { result: T; glass: THREE.BufferGeometry | null } {
  const prev = glassSink;
  const g = new GeoBuilder();
  glassSink = g;
  try {
    const result = fn();
    return { result, glass: g.partCounts().length ? g.build() : null };
  } finally {
    glassSink = prev;
  }
}

/** While set, a car's cabin goes here, without its door cards: the ride whose doors open (carDoors.ts). */
let cabinSink: GeoBuilder | null = null;

/** Builds a car taken apart: the body, its glass, and what is inside. */
export function captureCabin(fn: () => THREE.BufferGeometry): { body: THREE.BufferGeometry; glass: THREE.BufferGeometry; cabin: THREE.BufferGeometry } {
  const prev = cabinSink;
  const g = (cabinSink = new GeoBuilder());
  try {
    const { result, glass } = captureGlass(fn);
    return { body: result, glass: glass!, cabin: g.build() };
  } finally {
    cabinSink = prev;
  }
}

/** Where window panes go: the glass builder while capturing, otherwise the body. */
export function glassInto(b: GeoBuilder): GeoBuilder {
  return glassSink ?? b;
}

export interface Profile {
  /** Height of the body's bottom edge, beltline and roof. */
  base: number;
  belt: number;
  roof: number;
  /** Shares of the length taken by the bonnet and the boot (0 for a hatch). */
  hood: number;
  boot: number;
  /** How far the windscreen and rear glass lean in, metres. */
  rakeF: number;
  rakeR: number;
  width: number;
  wheelR: number;
  /** Corner softness. */
  bevel: number;
}

export const PROFILES: Record<CarStyle, Profile> = {
  // 1960s Mumbai taxi: tall rounded cabin, short bonnet and boot, narrow body.
  classic: { base: 0.34, belt: 0.92, roof: 1.5, hood: 0.27, boot: 0.22, rakeF: 0.42, rakeR: 0.38, width: 1.62, wheelR: 0.31, bevel: 0.12 },
  sedan: { base: 0.3, belt: 0.86, roof: 1.4, hood: 0.245, boot: 0.135, rakeF: 0.58, rakeR: 0.5, width: 1.76, wheelR: 0.32, bevel: 0.1 },
  hatch: { base: 0.3, belt: 0.88, roof: 1.42, hood: 0.26, boot: 0.04, rakeF: 0.6, rakeR: 0.22, width: 1.7, wheelR: 0.31, bevel: 0.1 },
  suv: { base: 0.44, belt: 1.18, roof: 1.86, hood: 0.24, boot: 0.03, rakeF: 0.42, rakeR: 0.12, width: 1.94, wheelR: 0.42, bevel: 0.1 },
  // A delivery van: a short bonnet running up into a tall cargo body.
  van: { base: 0.36, belt: 1.16, roof: 2.2, hood: 0.15, boot: 0, rakeF: 0.74, rakeR: 0.05, width: 1.9, wheelR: 0.36, bevel: 0.1 },
  london: { base: 0.34, belt: 0.98, roof: 1.78, hood: 0.24, boot: 0.1, rakeF: 0.3, rakeR: 0.2, width: 1.74, wheelR: 0.35, bevel: 0.12 },
};

function shadeK(hex: string, k: number): string {
  return `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;
}

export interface CarOptions {
  style: CarStyle;
  len: number;
  body: string;
  /** Roof and upper cabin colour (the Mumbai taxi's yellow top). Defaults to the body. */
  roof?: string;
  dir?: -1 | 1;
  /** Round headlights and chrome bumpers (older cars). */
  vintage?: boolean;
  roofSign?: string | null;
  /** Luggage carrier on the roof. */
  carrier?: boolean;
  /** Road dirt: 0 clean, 1 mud up the sills and arches with scratches in the paint (the rig). */
  grime?: number;
  /** Wheels pushed out under fender flares (off-roaders), metres; they show from the high camera. */
  track?: number;
  /** Window colour: smashed-out or soot-black glass on wrecks. */
  glass?: string;
  /** A van only: open at the back, for load doors that stand open (see cargoBox). */
  openTail?: boolean;
}

/** The measurements of a body style, for things that dress a car after it is built (wreck damage). */
export function carProfile(style: CarStyle): Readonly<Profile> {
  return PROFILES[style];
}

/**
 * Where the glasshouse and the doors sit along a car of this style and length, in the car's own
 * frame (front at +x of the profile, which is -z in the world when `dir` is -1).
 */
export function carStations(style: CarStyle, len: number): { hoodEnd: number; bootEnd: number; gFront: number; gRear: number; mid: number } {
  const p = PROFILES[style];
  const h = len / 2;
  const hoodEnd = h - p.bevel - len * p.hood;
  const bootEnd = -h + p.bevel + len * p.boot;
  const gFront = hoodEnd - 0.02;
  const gRear = bootEnd + 0.02;
  return { hoodEnd, bootEnd, gFront, gRear, mid: (gFront + gRear) / 2 };
}

/**
 * A number plate lying on a face, with made-up characters: dark marks, too small to read as a real
 * registration. `lift` is how far whatever it is fixed to stands proud of the skin.
 */
export function plate(add: (g: THREE.BufferGeometry, colour: string) => void, face: Face, y: number, lift: number, colour = '#f4f2ea', p = 0, w = 0.5): void {
  add(panel(face, p, y, w + 0.03, 0.135, { lift, round: 0.12, nu: 2 }), '#1c1d20');
  add(panel(face, p, y, w, 0.108, { lift: lift + 0.006, round: 0.1, nu: 2 }), colour);
  const marks = [0.6, 1, 1, 0.6, 1, 1, 1, 1];
  const step = (w * 0.84) / marks.length;
  marks.forEach((m, i) => add(panel(face, p - w * 0.42 + step * (i + 0.5), y, step * 0.6, 0.06 * m, { lift: lift + 0.0085, flat: true, round: 0 }), '#22252b'));
}

/** Where the front seats and the steering wheel are, in the car's own frame (`at` is forward of its middle). */
export interface DriverPlace {
  /** The driver's middle, right of the car's. */
  x: number;
  /** How big a person the cabin is built for, 1 for a tall one. */
  size: number;
  /** The hip joints, and how far the back leans back. */
  hip: { y: number; at: number };
  recline: number;
  /** The middle of the wheel, its radius, and how far its top leans away from the driver. */
  wheel: { y: number; at: number; r: number; tilt: number };
  floor: number;
}

/**
 * The driver sits on the floor of the car, not on its beltline: hips well below the window sill,
 * the wheel in front of the chest with its rim under the chin, and the eyes looking over it.
 */
export function driverPlace(style: CarStyle, len: number): DriverPlace {
  const s = carShape(style, len);
  const van = style === 'van';
  const size = style === 'hatch' ? 0.92 : style === 'classic' ? 0.95 : 1;
  // From the hips to the top of the head is 0.88 m on a person of size 1.
  const y = Math.min(s.belt - (van ? 0.16 : 0.3), s.roof - 0.1 - 0.88 * size);
  const at = s.gFront - 0.5;
  return {
    x: s.halfW * 0.44, size, hip: { y, at: at - 0.45 * size }, recline: 0.2,
    wheel: { y: y + 0.36 * size, at, r: 0.17, tilt: 0.45 },
    // A van's driver sits over the front wheels; in a car the feet go down between them.
    floor: van ? 2 * PROFILES.van.wheelR + 0.08 : s.base + 0.03,
  };
}

/**
 * The rear bench, in the car's own frame: the top of the cushion, its front edge, and where the backs
 * stand (a second row in a long car). In a short car with a boot, such as the old taxi, there is one
 * back close to the front seats, and the cushion is low enough for a head to clear the roof.
 */
export function rearBench(style: CarStyle, len: number): { y: number; edge: number; backs: number[]; short: boolean } {
  const s = carShape(style, len);
  const end = cabinHatch(s, false).x0;
  const y = PROFILES[style].wheelR * 2 + 0.095;
  const long = [s.gFront - 2.02, s.gFront - 2.87].filter((r) => -r < -end + 0.02);
  if (long.length) return { y, edge: s.gFront - 1.46, backs: long, short: false };
  const { size } = driverPlace(style, len);
  return { y: Math.min(y, s.roof - 0.1 - 0.965 * size), edge: end + 0.5, backs: [end + 0.1], short: true };
}

/** A steering wheel facing the driver (+z) with its column running down and away under the dash. */
export function steeringWheel(b: GeoBuilder, x: number, y: number, z: number, r: number, tilt: number, column = 0.3): void {
  const w = new GeoBuilder();
  w.surface = b.surface;
  w.add(new THREE.TorusGeometry(r, 0.0145, 8, 32), '#17171a', 0, 0, 0);
  for (const a of [0.12, Math.PI - 0.12, -Math.PI / 2]) {
    w.add(new THREE.CapsuleGeometry(0.013, r - 0.05, 3, 6).rotateZ(Math.PI / 2).scale(1, 1, 0.6), '#33353a', (Math.cos(a) * r) / 2, (Math.sin(a) * r) / 2, -0.008, 0, 0, a);
  }
  w.add(new THREE.SphereGeometry(1, 14, 8).scale(0.056, 0.05, 0.026), '#232428', 0, 0, -0.006);
  w.add(new THREE.CylinderGeometry(0.024, 0.036, column, 10).rotateX(Math.PI / 2), '#1b1b1e', 0, 0, -0.02 - column / 2);
  for (const s of [-1, 1]) w.add(new THREE.CapsuleGeometry(0.007, 0.09, 3, 6).rotateZ(Math.PI / 2), '#1b1b1e', s * 0.085, 0.01, -0.06, 0, 0, s * 0.15);
  b.addBuilt(w.build(), new THREE.Matrix4().makeRotationX(-tilt).setPosition(x, y, z));
}

/**
 * A front seat for hips at (y, z), facing -z: a cushion rising to the knees, a padded back leaning
 * `recline` with bolsters down its sides, and a headrest on two posts.
 */
export function frontSeat(b: GeoBuilder, x: number, y: number, z: number, recline: number, floor: number, colour: string, headrest = true, size = 1): void {
  const top = y - 0.075;
  const thick = Math.max(0.06, Math.min(0.15, top - floor));
  b.rbox(0.47, thick, 0.5, x, top - thick / 2, z - 0.13, colour, 0.045, 2, 0.05);
  if (top - thick > floor + 0.02) b.box(0.36, top - thick - floor, 0.4, x, (top - thick + floor) / 2, z - 0.1, '#141416');
  const s = new GeoBuilder();
  s.surface = b.surface;
  const high = 0.67 * size;
  s.rbox(0.45, high, 0.11, 0, high / 2 - 0.05, 0, colour, 0.05, 2);
  for (const e of [-1, 1]) s.rbox(0.07, high * 0.72, 0.13, e * 0.205, high * 0.4 - 0.05, -0.035, shadeK(colour, 0.8), 0.032, 2);
  if (headrest) {
    for (const e of [-1, 1]) s.box(0.012, 0.1, 0.012, e * 0.05, high - 0.02, 0, '#8d9096');
    s.rbox(0.25, 0.15, 0.09, 0, high + 0.09, -0.012, colour, 0.04, 2);
  }
  b.addBuilt(s.build(), new THREE.Matrix4().makeRotationX(recline).setPosition(x, y - 0.03, z + 0.135));
}

const SEATS: Record<CarStyle, string> = { classic: '#6a4632', sedan: '#3a3536', hatch: '#3b3a40', suv: '#5c4c3b', van: '#3d4249', london: '#2f3136' };

/** The opening under a car's windows that its cabin sits in (see cutDeck). */
function cabinHatch(s: LoftShape, van: boolean): Hatch {
  return { x0: van ? (s.gFront + s.gRear) / 2 + 0.09 : s.gRear + 0.16, x1: s.gFront - 0.16, halfZ: s.halfW - 0.146, y: s.base + (s.belt - s.base) * 0.6 };
}

/**
 * The inside of a car whose windows are see-through (the pillars are in the cabin shell): a tub let
 * down through the body with door cards and a firewall, front seats on its floor (right-hand
 * drive), rear benches between the wheel arches, a dashboard and the steering wheel.
 */
function openCabin(into: GeoBuilder, style: CarStyle, len: number, x: number, z: number, dir: number, archFront: number): void {
  // Built nose to -z, and turned to suit at the end.
  const b = new GeoBuilder();
  b.surface = into.surface;
  const s = carShape(style, len);
  const van = style === 'van';
  const hatch = cabinHatch(s, van);
  const seat = driverPlace(style, len);
  const { floor } = seat;
  const cloth = SEATS[style];
  const card = '#24252a';
  const hw = hatch.halfZ;
  // The firewall stands clear of the front arches, under the bonnet.
  const nose = Math.min(s.gFront + 0.04, van ? 9 : archFront - 0.02);
  const long = nose - hatch.x0;
  const midZ = -(nose + hatch.x0) / 2;
  b.box(hw * 2 + 0.06, 0.03, long, 0, floor - 0.015, midZ, '#17171a');
  b.box(hw * 2 + 0.06, s.belt - floor, 0.03, 0, (s.belt + floor) / 2, -nose, '#121214');
  if (!cabinSink) for (const e of [-1, 1]) {
    b.box(0.03, s.belt - floor, long, e * (hw + 0.015), (s.belt + floor) / 2, midZ, card);
    // The sill rolls over from the door card to meet the glass.
    b.rbox(0.09, 0.055, hatch.x1 - hatch.x0, e * (hw + 0.028), s.belt + 0.012, -(hatch.x1 + hatch.x0) / 2, card, 0.022, 2);
    b.rbox(0.035, 0.045, 0.3, e * (hw - 0.015), s.belt - 0.13, -(seat.hip.at + 0.2), '#35363c', 0.015, 1);
  }
  // Dashboard under the windscreen, with the instrument hood on the driver's side.
  b.rbox(hw * 2, 0.3, 0.26, 0, s.belt - 0.055, -(s.gFront - 0.19), '#1f2024', 0.05, 2);
  b.rbox(0.36, 0.08, 0.17, seat.x, s.belt + 0.115, -(s.gFront - 0.21), '#17171a', 0.035, 2);
  steeringWheel(b, seat.x, seat.wheel.y, -seat.wheel.at, seat.wheel.r, seat.wheel.tilt);
  const bench = rearBench(style, len);
  // With little room behind, the front passenger's seat is pushed forward for the knees on the bench.
  for (const e of [-1, 1]) frontSeat(b, e * seat.x, seat.hip.y, -seat.hip.at - (bench.short && e < 0 ? 0.15 : 0), seat.recline, floor, cloth, true, seat.size);
  // Gear lever and handbrake between them.
  b.rbox(0.14, 0.12, 0.62, 0, floor + 0.06, -(seat.hip.at + 0.24), '#1b1b1e', 0.03, 1);
  b.tube([[0, floor + 0.1, -(seat.hip.at + 0.42)], [0, floor + 0.3, -(seat.hip.at + 0.36)]], 0.008, '#8d9096', 0, 5);
  b.add(new THREE.SphereGeometry(0.024, 8, 6), '#17171a', 0, floor + 0.31, -(seat.hip.at + 0.36));
  const back = -hatch.x0;
  if (van) {
    // A steel bulkhead between the driver and the parcels.
    b.rbox(s.halfW * 2 - 0.16, s.roof - floor - 0.16, 0.03, 0, (s.roof - 0.16 + floor) / 2, back - 0.02, '#8b8f95', 0.012, 1);
    for (const e of [-1, 0, 1]) b.rbox(0.05, s.roof - s.belt - 0.35, 0.012, e * 0.45, (s.roof + s.belt) / 2 - 0.05, back - 0.041, '#7b7f85', 0.005, 1);
  } else {
    // The rear bench spans the wheel arches, with a shelf or a second bench behind it.
    const front = -bench.edge;
    const { y } = bench;
    b.rbox(hw * 2, y - floor, back - front, 0, (y + floor) / 2, (back + front) / 2, cloth, 0.05, 2);
    for (const pz of bench.backs) {
      b.rbox(hw * 2 - 0.04, 0.56, 0.12, 0, y + 0.24, -pz, cloth, 0.05, 2, 0.2);
      for (const e of [-1, 1]) {
        b.box(0.012, 0.1, 0.012, e * hw * 0.52, y + 0.53, 0.055 - pz, '#8d9096', 0.2);
        b.rbox(0.23, 0.13, 0.08, e * hw * 0.52, y + 0.6, 0.07 - pz, cloth, 0.036, 2, 0.2);
      }
    }
    b.box(hw * 2 + 0.06, s.belt - y, 0.03, 0, (s.belt + y) / 2, back + 0.015, card);
  }
  into.addBuilt(b.build(), new THREE.Matrix4().makeRotationY(dir < 0 ? 0 : Math.PI).setPosition(x, 0, z));
}

/** The lofted shape of a car of this style and length (see loft.ts). */
export function carShape(style: CarStyle, len: number): LoftShape {
  const p = PROFILES[style];
  const st = carStations(style, len);
  return {
    // 4 mm inside the nominal width, so trim and props laid flush on W/2 never share its plane.
    halfL: len / 2, halfW: p.width / 2 - 0.004, base: p.base, belt: p.belt, roof: p.roof,
    hoodEnd: st.hoodEnd, bootEnd: st.bootEnd, gFront: st.gFront, gRear: st.gRear, rakeF: p.rakeF, rakeR: p.rakeR,
    hoodDrop: style === 'suv' || style === 'london' ? 0.1 : style === 'van' ? 0.2 : 0.16,
    bootDrop: p.boot > 0.1 ? 0.14 : style === 'van' ? 0.02 : style === 'suv' ? 0.07 : 0.1,
    lean: style === 'van' ? 0.05 : undefined,
  };
}

const skins = new Map<string, BodySkin>();
/** The skin of that car's lower body, for laying parts on it (see panels.ts). */
export function carSkin(style: CarStyle, len: number): BodySkin {
  const key = `${style}|${len}`;
  let k = skins.get(key);
  if (!k) skins.set(key, (k = BodySkin.body(carShape(style, len))));
  return k;
}

/** The driver's and passenger's doors: hinge and back edge along the car (nose at +x), and how far up they go. */
export interface DoorSpan { front: number; back: number; low: number; top: number }

/** Where the front doors are cut into a car's sides (see the seams in shapedCar), with the shapes that they and the windows lie on. */
export function carOpenings(style: CarStyle, len: number): { door: DoorSpan; skin: BodySkin; cabin: ReturnType<typeof cabinSurface>; windows: ReturnType<typeof windowSpans> } {
  const p = PROFILES[style];
  const shape = carShape(style, len);
  const mid = (shape.gFront + shape.gRear) / 2;
  const van = style === 'van';
  return {
    door: { front: shape.gFront - (van ? 0.1 : 0.16), back: mid + (van ? 0.55 : 0.03), low: p.base + 0.13, top: p.belt - 0.03 },
    skin: carSkin(style, len), cabin: cabinSurface(shape), windows: windowSpans(shape),
  };
}

const paneLow = new THREE.Color('#0f151b');
const paneHigh = new THREE.Color('#4b6171');

/**
 * Gives a closed window the look of glass without seeing through it: the dark of the cabin at the
 * sill, the sky in it towards the roof, and a soft slanting reflection. For traffic and parked cars.
 */
function shadePane(g: THREE.BufferGeometry, belt: number, roof: number): THREE.BufferGeometry {
  const pos = g.getAttribute('position');
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, Math.min(1, (pos.getY(i) - belt) / (roof - belt)));
    const slant = 0.5 + 0.5 * Math.sin((pos.getX(i) - pos.getY(i) * 0.9) * 3.1 + 0.6);
    c.copy(paneLow).lerp(paneHigh, Math.min(1, t * t * 0.8 + slant * slant * 0.26));
    c.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** Builds one rounded car at (x, z). */
export function shapedCar(b: GeoBuilder, x: number, z: number, o: CarOptions): void {
  const p = PROFILES[o.style];
  const L = o.len;
  const dir = o.dir ?? -1;
  const ry = dir < 0 ? Math.PI / 2 : -Math.PI / 2;
  const roof = o.roof ?? o.body;
  const W = p.width;
  const glassC = o.glass ?? GLASS;
  // Pressed, painted steel: no grain of plaster or brick on it.
  const wasSurf = b.surface;
  b.surface = Surf.None;

  // Lower body and glasshouse: smooth lofted shells (loft.ts), not extruded slabs.
  const shape = carShape(o.style, L);
  const { gFront, gRear } = shape;
  // The player's ride (glass split out) is seen up close; traffic gets a coarser shell.
  // On Low (leafFine off) traffic drops to 24 segments; it is small on screen there.
  const hero = glassSink !== null;
  const segs = hero ? 44 : GeoBuilder.leafFine ? 32 : 24;
  const rows = hero ? 5 : GeoBuilder.leafFine ? 4 : 3;
  const axle = L * 0.33;
  const axles = [axle, -axle * 0.95];
  const track = o.track ?? 0;
  // Wheel arches are cut right through the shell, with a dark well behind each.
  const openings = axles.map((a) => ({ x: a, y: p.wheelR, r: p.wheelR + 0.065 }));
  const wellIn = W / 2 - 0.34;
  // A van with its load doors open has no tail to its shell either.
  const round = Math.PI - (o.openTail ? 0.42 : 0);
  const shell = cutArches(grid(bodySurface(shape), -round, round, 0, 1, segs, hero ? 12 : GeoBuilder.leafFine ? 9 : 7, { wrap: !o.openTail }), openings, wellIn, hero ? 36 : 20);
  b.add(hero ? cutDeck(shell, cabinHatch(shape, o.style === 'van')) : shell, o.body, x, 0, z, 0, ry);
  const cabin = cabinSurface(shape);
  const win = windowSpans(shape);
  const V0 = 0.02;
  const V1 = ROOF_V;
  // The roof, and a thin seal along the belt, all the way round.
  b.add(grid(cabin, -Math.PI, Math.PI, V1, 1, segs, rows - 1, { wrap: true }), roof, x, 0, z, 0, ry);
  b.add(grid(cabin, -Math.PI, Math.PI, 0, V0, segs, 1, { wrap: true }), roof, x, 0, z, 0, ry);
  // Windows and pillars between them, round the cabin from the windscreen (θ = 0, the nose).
  const panes: Array<[number, number]> = [
    [-win.screen, win.screen],
    win.sideF, win.sideR,
    [Math.PI - win.rear, Math.PI + win.rear],
    [-win.sideR[1], -win.sideR[0]], [-win.sideF[1], -win.sideF[0]],
  ];
  const order: Array<[number, number]> = [
    [win.screen, win.sideF[0]], [win.sideF[1], win.sideR[0]], [win.sideR[1], Math.PI - win.rear],
    [Math.PI + win.rear, 2 * Math.PI - win.sideR[1]], [2 * Math.PI - win.sideR[0], 2 * Math.PI - win.sideF[1]], [2 * Math.PI - win.sideF[0], 2 * Math.PI - win.screen],
  ];
  const steps = (a0: number, a1: number): number => Math.max(2, Math.round(((a1 - a0) / (2 * Math.PI)) * segs));
  for (const [a0, a1] of order) b.add(grid(cabin, a0, a1, V0, V1, steps(a0, a1), rows), roof, x, 0, z, 0, ry);
  const van = o.style === 'van';
  panes.forEach(([a0, a1], i) => {
    // A van's load space has no side windows: the same panel in paint.
    if (van && (i === 2 || i === 4)) {
      b.add(grid(cabin, a0, a1, V0, V1, steps(a0, a1), rows), roof, x, 0, z, 0, ry);
      return;
    }
    // Its back is the load box's (see cargoBox).
    if (van && i === 3) return;
    const pane = grid(cabin, a0, a1, V0, V1, steps(a0, a1), rows, { lift: 0.004 });
    if (hero || o.glass || GeoBuilder.lowDetail) glassInto(b).add(pane, glassC, x, 0, z, 0, ry);
    else {
      b.surface = Surf.Pane;
      b.addPainted(shadePane(pane, p.belt, p.roof).rotateY(ry).translate(x, 0, z));
      b.surface = Surf.None;
    }
  });
  if (hero) openCabin(cabinSink ?? b, o.style, L, x, z, dir, axle - p.wheelR - 0.065);

  // Everything else lies on the body's own skin (panels.ts), so it follows the car round its
  // corners. `add` puts a part in place; `lit` sends lamps to the ride's lamp materials.
  const skin = carSkin(o.style, L);
  const add = (g: THREE.BufferGeometry, colour: string): void => b.add(g, colour, x, 0, z, 0, ry);
  const lit = (lamp: Lamp, g: THREE.BufferGeometry): void => lampInto(b, lamp).add(g, LAMP_COLOUR[lamp], x, 0, z, 0, ry);
  const fine = hero || GeoBuilder.leafFine;
  const seg = hero ? 16 : fine ? 12 : 8;
  const hw = W / 2;
  const mid = (gFront + gRear) / 2;
  const seam = shadeK(o.body, 0.32);

  // Wipers lie on the glass itself.
  if (!o.glass) {
    for (const s of [-1, 1]) {
      const pts = [0.03, 0.12, 0.2].map((v, i) => {
        const q = cabin(s * win.screen * (0.02 + 0.03 * i) ** 1.4 * 4, v, new THREE.Vector3());
        return new THREE.Vector3(q.x + 0.018, q.y + 0.01, q.z - s * 0.05 + i * 0.2 - 0.25 * (s > 0 ? 0 : 1));
      });
      if (hero) add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 4, 0.009, 4), '#141416');
    }
  }

  // Sides: sills, a pressed waist line, door seams, handles, wheel arches.
  for (const s of [-1, 1]) {
    const side = skin.side(s);
    const doorTop = p.belt - 0.03;
    const doorLow = p.base + 0.13;
    add(panel(side, (axles[0]! + axles[1]!) / 2, p.base + 0.05, axles[0]! - axles[1]! - p.wheelR * 2 - 0.16, 0.12, { lift: 0.022, round: 0.1, nu: 1 }), TRIM);
    add(panel(side, 0, p.belt - 0.16, L * 0.8, o.vintage ? 0.03 : 0.045, { lift: o.vintage ? 0.012 : 0.008, round: 0, nu: hero ? 6 : 3 }), o.vintage ? CHROME : shadeK(o.body, 0.72));
    const doors = van ? [gFront - 0.1, mid + 0.55] : [gFront - 0.16, mid + 0.03, mid - Math.min(L * 0.22, 0.95)];
    if (fine) for (const d of doors) add(panel(side, d, (doorTop + doorLow) / 2, 0.012, doorTop - doorLow, { lift: hero ? 0.007 : 0.0025, flat: true, round: 0, nv: hero ? 10 : 1 }), seam);
    if (hero && !van) add(panel(side, (doors[0]! + doors[2]!) / 2, doorLow, doors[0]! - doors[2]!, 0.012, { lift: 0.007, flat: true, round: 0, nu: 6 }), seam);
    for (const h of doors.slice(1).map((d) => d + 0.14)) {
      if (hero) add(panel(side, h, p.belt - 0.235, 0.21, 0.075, { lift: 0.002, round: 0.6 }), seam);
      add(panel(side, h, p.belt - 0.232, 0.16, 0.03, { lift: 0.022, dome: 0.008, round: 0.6 }), o.vintage ? CHROME : hero ? shadeK(o.body, 0.9) : TRIM);
    }
    // Mirror: a body-coloured shell on a short arm from the foot of the A pillar, glass facing back.
    const mx = gFront - 0.2;
    const my = p.belt + 0.1;
    const mz = s * (hw + 0.1);
    // The arm grows out of a foot on the door's shoulder and runs right into the shell.
    const from = new THREE.Vector3(mx, p.belt - 0.03, s * (hw - 0.07));
    const to = new THREE.Vector3(mx, my - 0.01, mz - s * 0.035);
    add(new THREE.CylinderGeometry(0.017, 0.026, from.distanceTo(to), fine ? 8 : 5).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())).translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2), TRIM);
    add(new THREE.SphereGeometry(1, fine ? 10 : 6, fine ? 6 : 4).scale(0.075, 0.03, 0.045).translate(mx, p.belt - 0.002, s * (hw - 0.07)), TRIM);
    add(new THREE.SphereGeometry(1, fine ? 10 : 7, fine ? 8 : 5).scale(0.055, 0.062, 0.095).translate(mx, my, mz), o.vintage ? CHROME : shadeK(o.body, 0.95));
    add(new THREE.CircleGeometry(1, fine ? 12 : 8).scale(0.082, 0.052, 1).rotateY(-Math.PI / 2).translate(mx - 0.056, my, mz), '#8fa4b6');
    axles.forEach((a, i) => {
      add(archWell(openings[i]!, wellIn, hw - 0.012, s, p.base + 0.015, hero ? 18 : 8), '#0c0c0e');
      // A rolled lip round the opening: painted on a car, a black flare on an off-roader.
      if (track > 0) {
        const R = p.wheelR + 0.09;
        const arch = new THREE.TorusGeometry(R, 0.05, fine ? 6 : 4, hero ? 22 : 10, Math.PI * 1.06);
        arch.rotateZ(-Math.PI * 0.03).scale(1, 0.94, (track + 0.13) / 0.1).translate(a, p.wheelR, s * (hw + track / 2 - 0.02));
        add(arch, TRIM);
      } else {
        add(disc(side, a, p.wheelR, p.wheelR + 0.115, { inner: p.wheelR + 0.055, lift: 0.02, dome: 0.004, seg: hero ? 24 : seg, from: -0.1, arc: Math.PI + 0.2 }), o.vintage ? o.body : shadeK(o.body, 0.94));
      }
      // The tyre's widest point is level with the body side.
      richWheel(b, x + s * (hw - 0.12 + track), p.wheelR, z + dir * a, p.wheelR, 0.24 + track * 0.5, {
        side: s < 0 ? -1 : 1, dish: 0.07,
        ...(o.vintage ? { style: 'hubcap', rim: '#c3c7cc' } : track > 0.08 ? { style: 'six', rim: '#6b7077', tread: 'chunky' } : track > 0 ? { style: 'six', tread: 'chunky' } : van ? { style: 'steel', rim: '#c9ccd0' } : { style: 'twin' }),
      });
    });
  }
  if (hero) add(disc(skin.side(1), -L * 0.36, p.belt - 0.24, 0.075, { lift: 0.003, seg: 14 }), shadeK(o.body, 0.86));

  // Bonnet and boot: shut lines, and a pressed crease either side of the middle.
  if (fine) {
    const nose = L / 2 - 0.16;
    for (const s of [-1, 1]) {
      add(panel(skin.top, (shape.hoodEnd + nose) / 2, s * hw * 0.8, nose - shape.hoodEnd, 0.012, { lift: 0.002, flat: true, round: 0, nu: 5 }), seam);
      if (hero && !o.vintage) add(panel(skin.top, (shape.hoodEnd + nose) / 2, s * hw * 0.42, nose - shape.hoodEnd - 0.1, 0.07, { lift: 0.007, dome: 0.004, round: 0.3, nu: 5 }), o.body);
    }
    add(panel(skin.top, shape.hoodEnd + 0.03, 0, 0.1, W * 0.78, { lift: 0.004, round: 0.1, nv: 4, nu: 1 }), TRIM);
  }

  // Nose and tail: moulded bumpers that wrap the corners, a grille between lamps let into the wings.
  // They stop short of the wheel arches.
  const wrap = (a: number): number => hw + Math.min(o.style === 'suv' ? 0.16 : 0.26, L / 2 - a - p.wheelR - 0.135);
  const by = p.base + 0.13;
  const bh = o.vintage ? 0.13 : 0.25;
  const bl = o.vintage ? 0.05 : 0.035;
  const bd = o.vintage ? 0.022 : 0.016;
  const moulded = o.vintage ? CHROME : o.style === 'suv' || van ? '#2b2c30' : o.body;
  const nb = hero ? 22 : fine ? 16 : 12;
  for (const [face, a] of [[skin.front, axle], [skin.rear, axle * 0.95]] as const) add(panel(face, 0, by, wrap(a) * 2, bh, { lift: bl, dome: bd, round: 0.12, nu: nb, nv: fine ? 2 : 1 }), moulded);
  const on = bl + bd * 0.9;
  if (o.vintage) {
    // Overriders on the chrome.
    for (const face of [skin.front, skin.rear]) for (const s of [-1, 1]) add(panel(face, s * 0.42, by, 0.06, 0.19, { lift: on + 0.012, dome: 0.012, round: 0.6 }), CHROME);
  } else {
    add(panel(skin.front, 0, by - 0.015, W * 0.5, 0.1, { lift: on + 0.002, round: 0.3 }), BOWL);
    add(panel(skin.rear, 0, by - 0.07, W * 0.62, 0.07, { lift: on + 0.002, round: 0.3 }), TRIM);
    if (fine) for (const s of [-1, 1]) {
      add(disc(skin.front, s * (hw - 0.3), by, 0.062, { lift: on + 0.001, seg: 12 }), BOWL);
      add(disc(skin.front, s * (hw - 0.3), by, 0.042, { lift: on + 0.004, dome: 0.008, seg: 10 }), '#e8e4d0');
      add(panel(skin.rear, s * (hw - 0.22), by + 0.03, 0.2, 0.03, { lift: on + 0.002, round: 0.4 }), '#8a1a12');
    }
  }
  const ly = p.belt - (van ? 0.34 : o.vintage ? 0.26 : o.style === 'suv' ? 0.25 : 0.235);
  if (o.vintage) {
    // An upright chrome mouth of a grille with dark gaps between its bars.
    add(panel(skin.front, 0, ly - 0.01, W * 0.5, 0.24, { lift: 0.018, dome: 0.006, round: 0.45, nu: 4 }), CHROME);
    add(panel(skin.front, 0, ly - 0.01, W * 0.45, 0.19, { lift: 0.027, round: 0.4, nu: 4 }), '#1a1b1e');
    const bars = hero ? 9 : 5;
    for (let i = 0; i < bars; i++) add(panel(skin.front, ((i + 0.5) / bars - 0.5) * W * 0.43, ly - 0.01, 0.016, 0.175, { lift: 0.033, flat: true, round: 0 }), CHROME);
    for (const s of [-1, 1]) {
      const u = s * (hw - 0.24);
      add(disc(skin.front, u, ly + 0.005, 0.135, { inner: 0.098, lift: 0.02, dome: 0.012, seg }), CHROME);
      add(disc(skin.front, u, ly + 0.005, 0.1, { lift: 0.006, seg }), REFLECTOR);
      lit('head', disc(skin.front, u, ly + 0.005, 0.098, { lift: 0.012, dome: 0.022, seg }));
      lit(s < 0 ? 'left' : 'right', disc(skin.front, u, ly - 0.155, 0.036, { lift: 0.008, dome: 0.012, seg: 10 }));
    }
  } else if (van) {
    // Upright and plain: a wide black mouth with three bars, tall square lamps with the indicator under each.
    const lw = 0.27;
    const between = W - 2 * lw - 0.3;
    add(panel(skin.front, 0, ly - 0.02, between, 0.27, { lift: 0.008, round: 0.18, nu: fine ? 8 : 4 }), '#1a1b1e');
    for (const dy of [-0.085, -0.02, 0.045]) add(panel(skin.front, 0, ly + dy, between - 0.08, 0.024, { lift: 0.016, dome: 0.004, round: 0.4, nu: 4 }), hero ? '#6f757c' : '#3a3c42');
    add(disc(skin.front, 0, ly - 0.02, 0.06, { lift: 0.024, dome: 0.006, seg: 14 }), CHROME);
    for (const s of [-1, 1]) {
      const u = s * (hw - lw / 2 - 0.1);
      add(panel(skin.front, u, ly - 0.02, lw, 0.3, { lift: 0.006, round: 0.22, nu: 3 }), BOWL);
      add(panel(skin.front, u, ly + 0.03, lw - 0.045, 0.165, { lift: 0.011, round: 0.25, nu: 3 }), REFLECTOR);
      lit('head', panel(skin.front, u, ly + 0.03, lw - 0.075, 0.135, { lift: 0.017, dome: 0.012, round: 0.35, nu: 3 }));
      lit(s < 0 ? 'left' : 'right', panel(skin.front, u, ly - 0.115, lw - 0.05, 0.06, { lift: 0.013, dome: 0.005, round: 0.3, nu: 3 }));
    }
  } else if (o.style === 'hatch') {
    // A small friendly face: big drop-shaped lamps, a slit with the maker's badge, and the air let in low down.
    add(panel(skin.front, 0, ly - 0.03, W - 1.02, 0.045, { lift: 0.005, round: 0.4, nu: fine ? 5 : 3 }), BOWL);
    add(disc(skin.front, 0, ly - 0.03, 0.05, { lift: 0.012, dome: 0.008, seg: 14 }), CHROME);
    add(panel(skin.front, 0, by + 0.01, W * 0.6, 0.15, { lift: on + 0.003, round: 0.55, nu: fine ? 6 : 3 }), '#17181b');
    if (fine) for (const dy of [-0.03, 0.02]) add(panel(skin.front, 0, by + 0.01 + dy, W * 0.5, 0.009, { lift: on + 0.007, round: 0, flat: true, nu: 4 }), '#4b4e54');
    for (const s of [-1, 1]) {
      const u = s * (hw - 0.24);
      const sk = 0.12;
      const up = (d: number): number => ly - 0.02 + d * sk;
      add(panel(skin.front, u, ly - 0.02, 0.42, 0.17, { lift: 0.004, round: 0.95, skew: s * sk, nu: fine ? 7 : 4, nv: 2 }), BOWL);
      add(disc(skin.front, u - s * 0.03, up(-0.03), 0.076, { lift: 0.008, seg }), REFLECTOR);
      lit('head', disc(skin.front, u - s * 0.03, up(-0.03), 0.062, { lift: 0.013, dome: 0.02, seg }));
      lit(s < 0 ? 'left' : 'right', disc(skin.front, u + s * 0.11, up(0.11), 0.042, { lift: 0.01, dome: 0.01, seg: 10 }));
      if (hero) glassInto(b).add(panel(skin.front, u, ly - 0.02, 0.41, 0.16, { lift: 0.024, dome: 0.01, round: 0.95, skew: s * sk, nu: 6, nv: 2 }), '#aebccb', x, 0, z, 0, ry);
    }
  } else if (o.style === 'suv') {
    // One dark face from wing to wing, as on the old army-style SUVs: slotted grille, round lamps.
    add(panel(skin.front, 0, ly, W * 0.93, 0.27, { lift: 0.008, round: 0.3, nu: fine ? 10 : 6 }), '#17181b');
    const slots = hero ? 7 : 5;
    for (let i = 0; i < slots; i++) add(panel(skin.front, ((i + 0.5) / slots - 0.5) * W * 0.42, ly, 0.05, 0.19, { lift: 0.014, dome: 0.003, round: 0.7 }), '#3b3d43');
    for (const s of [-1, 1]) {
      const u = s * (hw - 0.27);
      add(disc(skin.front, u, ly, 0.122, { inner: 0.094, lift: 0.022, dome: 0.008, seg }), CHROME);
      add(disc(skin.front, u, ly, 0.096, { lift: 0.014, seg }), REFLECTOR);
      lit('head', disc(skin.front, u, ly, 0.094, { lift: 0.018, dome: 0.018, seg }));
      lit(s < 0 ? 'left' : 'right', panel(skin.front, s * (hw - 0.085), ly, 0.09, 0.15, { lift: 0.014, dome: 0.006, round: 0.5 }));
    }
  } else {
    // Lamps swept back round the corner: two bowls behind clear glass, a running light under them,
    // the indicator at the outer end, and the grille let in between.
    const w = 0.5;
    const h = 0.16;
    const sk = 0.1;
    add(panel(skin.front, 0, ly - 0.015, W - 2 * w + 0.1, h * 0.8, { lift: 0.005, round: 0.2, nu: fine ? 5 : 3 }), BOWL);
    for (const dy of [-0.033, 0, 0.033]) add(panel(skin.front, 0, ly - 0.015 + dy, W - 2 * w + 0.04, 0.012, { lift: 0.012, round: 0, nu: 3, flat: !hero }), hero ? '#8d939b' : '#3a3c42');
    if (hero) add(disc(skin.front, 0, ly - 0.012, 0.045, { lift: 0.016, dome: 0.006, seg: 14 }), CHROME);
    for (const s of [-1, 1]) {
      const u = s * (hw - w / 2 + 0.05);
      const up = (d: number): number => ly + 0.01 + d * sk;
      add(panel(skin.front, u, ly + 0.01, w, h, { lift: 0.004, round: 0.45, skew: s * sk, nu: fine ? 5 : 3 }), BOWL);
      for (const [d, r] of [[-0.13, 0.055], [0.0, 0.048]] as const) {
        add(disc(skin.front, u + s * d, up(d) + 0.012, r, { lift: 0.007, seg: fine ? 14 : 9 }), REFLECTOR);
        lit('head', disc(skin.front, u + s * d, up(d) + 0.012, r * 0.74, { lift: 0.011, dome: 0.012, seg: fine ? 12 : 8 }));
      }
      lit('head', panel(skin.front, u - s * 0.05, up(-0.05) - h * 0.36, w * 0.68, 0.016, { lift: 0.011, round: 0.3, skew: s * sk, nu: 3 }));
      lit(s < 0 ? 'left' : 'right', panel(skin.front, u + s * w * 0.36, up(w * 0.36), 0.09, h * 0.62, { lift: 0.011, dome: 0.003, round: 0.4 }));
      if (hero) glassInto(b).add(panel(skin.front, u, ly + 0.01, w - 0.01, h - 0.01, { lift: 0.022, dome: 0.008, round: 0.45, skew: s * sk, nu: 5, nv: 2 }), '#aebccb', x, 0, z, 0, ry);
    }
  }
  // Tail lamps round the corners: brake, a reversing lamp, an indicator, all in one red-black glass.
  const th = o.vintage ? 0.25 : o.style === 'suv' ? 0.33 : 0.17;
  const ty = p.belt - shape.bootDrop - 0.03 - th / 2;
  if (!van) for (const s of [-1, 1]) {
    const blink = s < 0 ? 'left' : 'right';
    if (o.vintage) {
      const u = s * (hw - 0.17);
      add(panel(skin.rear, u, ty, 0.17, 0.25, { lift: 0.012, dome: 0.006, round: 0.5 }), CHROME);
      lit('tail', panel(skin.rear, u, ty + 0.035, 0.12, 0.13, { lift: 0.022, dome: 0.01, round: 0.5 }));
      lit(blink, panel(skin.rear, u, ty - 0.065, 0.12, 0.055, { lift: 0.022, dome: 0.008, round: 0.4 }));
    } else if (o.style === 'suv') {
      const u = s * (hw - 0.13);
      add(panel(skin.rear, u, ty, 0.19, 0.33, { lift: 0.008, round: 0.3 }), '#1c1012');
      lit('tail', panel(skin.rear, u, ty + 0.075, 0.15, 0.14, { lift: 0.018, dome: 0.006, round: 0.35 }));
      lit(blink, panel(skin.rear, u, ty - 0.035, 0.15, 0.06, { lift: 0.018, dome: 0.004, round: 0.35 }));
      add(panel(skin.rear, u, ty - 0.11, 0.15, 0.06, { lift: 0.018, dome: 0.004, round: 0.35 }), '#e4e2dc');
    } else {
      const u = s * (hw - 0.14);
      add(panel(skin.rear, u, ty, 0.46, 0.17, { lift: 0.006, round: 0.45, skew: s * 0.06, nu: fine ? 5 : 3 }), '#2a0c0c');
      lit('tail', panel(skin.rear, u + s * 0.05, ty + 0.03, 0.3, 0.065, { lift: 0.014, dome: 0.004, round: 0.4, skew: s * 0.06, nu: 3 }));
      lit(blink, panel(skin.rear, u + s * 0.1, ty - 0.035, 0.17, 0.036, { lift: 0.014, round: 0.4, skew: s * 0.06, nu: 2 }));
      add(panel(skin.rear, u - s * 0.09, ty - 0.03, 0.1, 0.045, { lift: 0.014, round: 0.4 }), '#e4e2dc');
    }
  }
  // Shut lines of the boot or tailgate.
  if (fine && !van) {
    const gw = o.style === 'suv' ? hw - 0.3 : hw - 0.4;
    const lo = p.base + 0.27;
    const hi = p.belt - shape.bootDrop - 0.02;
    for (const s of [-1, 1]) add(panel(skin.rear, s * gw, (lo + hi) / 2, 0.012, hi - lo, { lift: 0.0025, flat: true, round: 0 }), seam);
    add(panel(skin.rear, 0, lo, gw * 2, 0.012, { lift: 0.0025, flat: true, round: 0, nu: 4 }), seam);
  }
  plate(add, skin.front, by + (o.vintage ? 0.0 : 0.03), on + 0.006);
  if (!o.vintage && fine && !van) add(panel(skin.rear, 0, p.base + 0.375, 0.64, 0.17, { lift: 0.003, round: 0.2 }), seam);
  if (!van) plate(add, skin.rear, p.base + (o.vintage ? 0.3 : 0.37), 0.006, o.vintage ? '#f2c230' : '#f4f2ea');
  if (o.grime) {
    // Pale scratches in the paint, along the doors.
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
      add(panel(skin.side(s), k * 0.35 - 0.6, p.base + 0.34 + k * 0.08, 0.3 + k * 0.08, 0.008, { lift: 0.003, flat: true, round: 0, skew: 0.05 * (k - 2), nu: 2 }), '#a9a698');
    }
  }
  if (o.carrier) {
    // Roof carrier: two rails on short legs with cross bars.
    const span = (gFront - p.rakeF) - (gRear + p.rakeR) - 0.1;
    const c = (gFront - p.rakeF + gRear + p.rakeR) / 2;
    for (const s of [-1, 1]) b.box(0.05, 0.05, span, x + s * (W / 2 - 0.22), p.roof + 0.12, z + dir * c, '#2a2a2e');
    for (const t of [-0.4, -0.13, 0.13, 0.4]) b.box(W - 0.4, 0.04, 0.04, x, p.roof + 0.14, z + dir * (c + t * span), '#2a2a2e');
    for (const s of [-1, 1]) for (const t of [-0.45, 0.45]) b.box(0.04, 0.12, 0.04, x + s * (W / 2 - 0.22), p.roof + 0.06, z + dir * (c + t * span), '#2a2a2e');
  }
  if (o.roofSign) b.box(0.7, 0.22, 0.3, x, p.roof + 0.11, z + dir * ((gFront - p.rakeF + gRear + p.rakeR) / 2), o.roofSign);
  b.surface = wasSurf;
}

/** Mumbai's black-and-yellow taxi: a rounded 1960s sedan, black body, yellow roof, roof carrier. */
export function kaaliPeeli(b: GeoBuilder, x: number, z: number, dir: -1 | 1 = -1): void {
  shapedCar(b, x, z, { style: 'classic', len: 4.05, body: '#18181b', roof: '#f3c316', dir, vintage: true, carrier: true });
}

/** The load box of a delivery van of this length: where its middle is (front at +x), and its half sizes. */
export function vanBox(len: number): { x: number; l: number; w: number; h: number; y: number; skin: BodySkin } {
  const { mid } = carStations('van', len);
  const [front, back] = [mid - 0.05, -len / 2 - 0.03];
  const box = { x: (front + back) / 2, l: (front - back) / 2, w: PROFILES.van.width / 2 + 0.012, h: 0.87, y: 1.37 };
  return { ...box, skin: BodySkin.box(box.l, box.w, box.h, box.y, 15, 15) };
}

/**
 * The load box behind a van's cab, nose to -z: one tall pressing with ribs down its sides, two hinged doors
 * with a window in each at the back, and the tail lamps up its corners. `open`: the doors are off
 * their catch, so there is a hold to look into (hang the leaves yourself).
 */
export function cargoBox(b: GeoBuilder, len: number, body: string, open = false): void {
  const v = vanBox(len);
  const wasSurf = b.surface;
  b.surface = Surf.None;
  const fine = glassSink !== null || GeoBuilder.leafFine;
  const seam = shadeK(body, 0.32);
  const put = (g: THREE.BufferGeometry, colour: string): void => b.add(g, colour, 0, 0, -v.x, 0, Math.PI / 2);
  const lit = (lamp: Lamp, g: THREE.BufferGeometry): void => lampInto(b, lamp).add(g, LAMP_COLOUR[lamp], 0, 0, -v.x, 0, Math.PI / 2);
  const p = PROFILES.van;
  const round = Math.PI - (open ? 0.24 : 0);
  const arch = { x: -len * 0.33 * 0.95, y: p.wheelR, r: p.wheelR + 0.065 };
  const shell = grid(boxSurface(v.l, v.w, v.h, 15, 15), -round, round, 0, 1, fine ? 40 : 28, fine ? 12 : 8, { wrap: !open }).translate(v.x, 0, 0).translate(0, v.y, 0);
  b.add(cutArches(shell, [arch], v.w - 0.34, fine ? 30 : 18), body, 0, 0, 0, 0, Math.PI / 2);
  for (const s of [-1, 1]) {
    const side = v.skin.side(s);
    // Swages pressed into the panel, a rubbing strip, and the sliding door's rail on the kerb side.
    for (const y of [1.98, 1.24]) put(panel(side, 0, y, v.l * 1.6, 0.05, { lift: 0.004, dome: 0.006, round: 0.5, nu: 4 }), shadeK(body, 0.94));
    put(panel(side, 0, 0.98, v.l * 1.66, 0.05, { lift: 0.006, dome: 0.008, round: 0.3, nu: 4 }), TRIM);
    if (s < 0) put(panel(side, -0.1, 1.17, v.l * 1.5, 0.028, { lift: 0.01, round: 0.4, nu: 3 }), '#2a2a2e');
  }
  const back = v.skin.rear;
  const [lo, hi] = [0.68, 2.1];
  const lamps = v.w - 0.085;
  for (const s of [-1, 1]) {
    put(panel(back, s * lamps, 1.12, 0.12, 0.52, { lift: 0.006, round: 0.3 }), '#1c1012');
    lit('tail', panel(back, s * lamps, 1.25, 0.09, 0.22, { lift: 0.014, dome: 0.006, round: 0.3 }));
    lit(s < 0 ? 'left' : 'right', panel(back, s * lamps, 1.06, 0.09, 0.1, { lift: 0.014, dome: 0.005, round: 0.3 }));
    put(panel(back, s * lamps, 0.94, 0.09, 0.08, { lift: 0.014, dome: 0.004, round: 0.3 }), '#e4e2dc');
    if (open) continue;
    const mid = s * 0.385;
    for (const y of [lo, hi]) put(panel(back, mid, y, 0.76, 0.014, { lift: 0.003, flat: true, round: 0, nu: 3 }), seam);
    put(panel(back, s * 0.765, (lo + hi) / 2, 0.014, hi - lo, { lift: 0.003, flat: true, round: 0 }), seam);
    put(panel(back, mid, 1.72, 0.62, 0.5, { lift: 0.005, round: 0.2, nu: 3 }), '#17181b');
    put(panel(back, mid, 1.72, 0.56, 0.44, { lift: 0.009, round: 0.18, nu: 3 }), GLASS);
    put(panel(back, mid, 1.13, 0.56, 0.42, { lift: 0.004, dome: 0.006, round: 0.15, nu: 3 }), shadeK(body, 0.95));
    for (const y of [0.86, 1.4, 1.98]) put(panel(back, s * 0.775, y, 0.07, 0.09, { lift: 0.012, dome: 0.008, round: 0.4 }), '#2a2b2f');
  }
  if (!open) {
    put(panel(back, 0, (lo + hi) / 2, 0.016, hi - lo, { lift: 0.004, flat: true, round: 0 }), seam);
    put(panel(back, 0.07, 1.36, 0.05, 0.24, { lift: 0.02, dome: 0.008, round: 0.5 }), '#202125');
    plate(put, back, 0.8, 0.012, '#f2c230', -0.385);
  }
  b.surface = wasSurf;
}

/**
 * A box with soft rounded edges (bus, van, truck and scooter panels), as one smooth shell
 * (loft.ts boxSurface): rounded corners in plan and over the top, smooth shading across them.
 * Centre at (x, y, z), length along z.
 */
export function roundedBox(b: GeoBuilder, w: number, h: number, d: number, x: number, y: number, z: number, colour: string, bevel = 0.14): void {
  const hl = d / 2;
  const hw = w / 2;
  const hh = h / 2;
  const n = exponentFor(bevel, Math.min(hl, hw));
  const m = exponentFor(bevel, Math.min(hh, Math.min(hl, hw)));
  // Big panels get more segments round their corners; small parts stay cheap.
  const big = Math.max(w, d) > 1.2;
  b.add(grid(boxSurface(hl, hw, hh, n, m), -Math.PI, Math.PI, 0, 1, big ? (GeoBuilder.leafFine ? 24 : 16) : 12, big ? 6 : 4, { wrap: true }), colour, x, y, z, 0, Math.PI / 2);
}
