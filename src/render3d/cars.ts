import * as THREE from 'three';
import { richWheel } from './wheels';
import { GeoBuilder } from './geo';
import { bodySurface, boxSurface, cabinSurface, exponentFor, grid, ROOF_V, windowSpans, type LoftShape } from './loft';

/**
 * Rounded cars. Each body and glasshouse is a smooth lofted shell (loft.ts) shaped by the style's
 * profile, with flush glass cut from the cabin surface. Noses point to -z when `dir` is -1.
 */

const GLASS = '#2a3e52';
const CHROME = '#d4d8dc';
const HEAD = '#fff3c4';
const TAIL = '#d8321f';
const TRIM = '#232327';

export type CarStyle = 'classic' | 'sedan' | 'hatch' | 'suv' | 'london';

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

/** Where window panes go: the glass builder while capturing, otherwise the body. */
export function glassInto(b: GeoBuilder): GeoBuilder {
  return glassSink ?? b;
}

/** True while glass is being split out (an open cabin is wanted). */
export const capturingGlass = (): boolean => glassSink !== null;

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

const PROFILES: Record<CarStyle, Profile> = {
  // 1960s Mumbai taxi: tall rounded cabin, short bonnet and boot, narrow body.
  classic: { base: 0.34, belt: 0.92, roof: 1.5, hood: 0.27, boot: 0.22, rakeF: 0.42, rakeR: 0.38, width: 1.62, wheelR: 0.31, bevel: 0.12 },
  sedan: { base: 0.3, belt: 0.86, roof: 1.38, hood: 0.3, boot: 0.22, rakeF: 0.62, rakeR: 0.48, width: 1.76, wheelR: 0.32, bevel: 0.1 },
  hatch: { base: 0.3, belt: 0.88, roof: 1.42, hood: 0.26, boot: 0.04, rakeF: 0.6, rakeR: 0.22, width: 1.7, wheelR: 0.31, bevel: 0.1 },
  suv: { base: 0.44, belt: 1.18, roof: 1.86, hood: 0.24, boot: 0.03, rakeF: 0.42, rakeR: 0.12, width: 1.94, wheelR: 0.42, bevel: 0.1 },
  london: { base: 0.34, belt: 0.98, roof: 1.78, hood: 0.24, boot: 0.1, rakeF: 0.3, rakeR: 0.2, width: 1.74, wheelR: 0.35, bevel: 0.12 },
};

function shadeK(hex: string, k: number): string {
  return `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;
}

/**
 * A wheel seen from outside `side` (+1 right, -1 left): a rounded tyre with a lighter sidewall,
 * a dished rim with five spokes and a centre cap.
 */
function wheel(b0: GeoBuilder, x0: number, y0: number, z0: number, r: number, w: number, chrome: boolean, side = 1, offroad = false): void {
  richWheel(b0, x0, y0, z0, r, w, { side: side < 0 ? -1 : 1, rim: chrome ? '#eceff2' : '#d3d8de', tread: offroad ? 'chunky' : undefined });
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

/** Made-up registration characters on a plate: dark marks, too small to read as a real number. */
function plateText(b: GeoBuilder, x: number, y: number, z: number, faceZ: number, w: number): void {
  const marks = [0.6, 1, 1, 0.6, 1, 1, 1, 1];
  const step = (w * 0.84) / marks.length;
  for (let i = 0; i < marks.length; i++) {
    b.box(step * 0.6, 0.065 * marks[i]!, 0.012, x - w * 0.42 + step * (i + 0.5), y, z + faceZ, '#22252b');
  }
}

/**
 * The inside of a car whose windows are see-through (the pillars are in the cabin shell): a dark
 * floor at the beltline, front seats (right-hand drive, so the wheel is on the right), a rear bench
 * when the cabin is long enough, a dashboard and the steering wheel. Only what shows above the
 * doors is built.
 */
function openCabin(b: GeoBuilder, p: Profile, x: number, z: number, dir: number, W: number, gFront: number, gRear: number): void {
  const at = (pz: number): number => z + dir * pz;
  // The pillars are part of the lofted cabin shell (loft.ts).
  // The floor of the cabin, at the tops of the doors, in dark trim.
  b.box(W - 0.22, 0.02, gFront - gRear - 0.1, x, p.belt - 0.005, at((gFront + gRear) / 2), '#1a1a1d');
  // Dashboard under the windscreen, with the instrument hood on the driver's side.
  b.box(W - 0.3, 0.12, 0.32, x, p.belt + 0.05, at(gFront - 0.22), '#1c1c1f');
  b.box(0.42, 0.08, 0.16, x + W * 0.22, p.belt + 0.14, at(gFront - 0.3), '#141416');
  b.add(new THREE.TorusGeometry(0.16, 0.022, 5, 14), '#121214', x + W * 0.22, p.belt + 0.2, at(gFront - 0.5), -dir * 0.5, 0, 0);
  b.box(0.04, 0.04, 0.2, x + W * 0.22, p.belt + 0.14, at(gFront - 0.42), '#121214', -dir * 0.5);
  const seat = '#2c2824';
  const rows = [gFront - 1.05, gFront - 2.0, gFront - 2.85].filter((r) => r > gRear + 0.25);
  rows.forEach((pz, i) => {
    if (i === 0) {
      for (const s of [-1, 1]) {
        b.box(0.48, 0.56, 0.12, x + s * W * 0.22, p.belt + 0.1, at(pz), seat, dir * 0.12);
        b.box(0.26, 0.16, 0.1, x + s * W * 0.22, p.belt + 0.46, at(pz + dir * 0.0 - 0.03), seat);
      }
    } else {
      b.box(W - 0.4, 0.5, 0.12, x, p.belt + 0.08, at(pz), seat, dir * 0.12);
      for (const s of [-1, 1]) b.box(0.24, 0.14, 0.1, x + s * W * 0.24, p.belt + 0.4, at(pz - 0.03), seat);
    }
  });
}

/** Builds one rounded car at (x, z). */
export function shapedCar(b: GeoBuilder, x: number, z: number, o: CarOptions): void {
  const p = PROFILES[o.style];
  const L = o.len;
  const h = L / 2;
  const dir = o.dir ?? -1;
  const ry = dir < 0 ? Math.PI / 2 : -Math.PI / 2;
  const roof = o.roof ?? o.body;
  const W = p.width;
  const glassC = o.glass ?? GLASS;

  // Lower body and glasshouse: smooth lofted shells (loft.ts), not extruded slabs.
  const front = h - p.bevel;
  const rear = -h + p.bevel;
  const hoodEnd = front - L * p.hood;
  const bootEnd = rear + L * p.boot;
  const gFront = hoodEnd - 0.02;
  const gRear = bootEnd + 0.02;
  const shape: LoftShape = {
    // 4 mm inside the nominal width, so trim and props laid flush on W/2 never share its plane.
    halfL: h, halfW: W / 2 - 0.004, base: p.base, belt: p.belt, roof: p.roof,
    hoodEnd, bootEnd, gFront, gRear, rakeF: p.rakeF, rakeR: p.rakeR,
    hoodDrop: o.style === 'suv' || o.style === 'london' ? 0.1 : 0.16,
    bootDrop: p.boot > 0.1 ? 0.14 : 0.2,
  };
  // The player's ride (glass split out) is seen up close; traffic gets a coarser shell.
  // On Low (leafFine off) traffic drops to 24 segments; it is small on screen there.
  const hero = glassSink !== null;
  const segs = hero ? 44 : GeoBuilder.leafFine ? 32 : 24;
  const rows = hero ? 5 : GeoBuilder.leafFine ? 4 : 3;
  b.add(grid(bodySurface(shape), -Math.PI, Math.PI, 0, 1, segs, hero ? 12 : GeoBuilder.leafFine ? 9 : 7, { wrap: true }), o.body, x, 0, z, 0, ry);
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
  for (const [a0, a1] of panes) {
    glassInto(b).add(grid(cabin, a0, a1, V0, V1, steps(a0, a1), rows, { lift: 0.004 }), glassC, x, 0, z, 0, ry);
  }
  const see = glassSink !== null;
  if (see) openCabin(b, p, x, z, dir, W, gFront, gRear);
  // Wipers resting at the base of the windscreen.
  if (!o.glass) for (const sx of [-0.28, 0.22]) b.box(0.5, 0.025, 0.025, x + sx, p.belt + 0.06, z + dir * (gFront - 0.08), '#1a1a1c', 0, 0, 0.12);
  // Side skirts under the doors.
  for (const s of [-1, 1]) b.box(0.04, 0.08, L * 0.42, x + s * (W / 2 + 0.01), p.base + 0.05, z, TRIM);

  const mid = (gFront + gRear) / 2;
  // A thin waist line and door seams.
  for (const s of [-1, 1]) {
    b.box(0.02, 0.05, L * 0.8, x + s * (W / 2 + 0.005), p.belt - 0.12, z, o.vintage ? CHROME : TRIM);
    for (const at of [mid + 0.05, mid - L * 0.22]) b.box(0.02, p.belt - p.base - 0.15, 0.025, x + s * (W / 2 + 0.005), (p.belt + p.base) / 2, z + dir * at, TRIM);
    // Door handles and mirrors.
    b.box(0.03, 0.04, 0.14, x + s * (W / 2 + 0.02), p.belt - 0.2, z + dir * (mid + 0.25), CHROME);
    // Mirror on a short stalk from the base of the A pillar.
    b.box(0.1, 0.025, 0.03, x + s * (W / 2 - 0.05), p.belt + 0.05, z + dir * (gFront - 0.12), TRIM);
    b.add(new THREE.SphereGeometry(0.065, 8, 6).scale(0.7, 0.75, 1.2), o.vintage ? CHROME : shadeK(o.body, 0.92), x + s * (W / 2 + 0.03), p.belt + 0.08, z + dir * (gFront - 0.13));
  }

  // Wheel arches and wheels.
  const axle = L * 0.33;
  for (const s of [-1, 1]) for (const a of [axle, -axle * 0.95]) {
    b.add(new THREE.CylinderGeometry(p.wheelR + 0.07, p.wheelR + 0.07, 0.04, 14, 1, false, 0, Math.PI), TRIM, x + s * (W / 2 + 0.005), p.wheelR, z + dir * a, 0, 0, Math.PI / 2);
    // The tyre stands 1 cm proud of the body side: flush, its face would z-fight with the panel.
    const out = o.track ?? 0;
    wheel(b, x + s * (W / 2 - 0.11 + out), p.wheelR, z + dir * a, p.wheelR, 0.24 + out * 0.5, !!o.vintage, s, out > 0);
    if (out > 0) {
      // Black fender flares over the pushed-out wheels: one smooth moulded arch each, wide and flat.
      const R = p.wheelR + 0.1;
      const arch = new THREE.TorusGeometry(R, 0.06, 4, 10, Math.PI * 0.8);
      arch.rotateZ(Math.PI * 0.1);
      arch.rotateY(Math.PI / 2);
      arch.scale((out + 0.12) / 0.12, 0.85, 1);
      b.add(arch, TRIM, x + s * (W / 2 + out / 2 - 0.02), p.wheelR, z + dir * a);
    }
  }

  // Nose and tail: bumpers, grille, lights, number plates.
  const fz = z + dir * (h + 0.02);
  const rz = z - dir * (h + 0.02);
  const bumper = o.vintage ? CHROME : TRIM;
  b.box(W + 0.04, 0.14, 0.12, x, p.base + 0.08, fz, bumper);
  b.box(W + 0.04, 0.14, 0.12, x, p.base + 0.08, rz, bumper);
  b.box(W * 0.46, 0.2, 0.04, x, p.base + 0.32, fz, o.vintage ? CHROME : '#141416');
  if (!o.vintage) {
    // Grille slats, a badge-less centre bar, and fog lamps in the bumper.
    for (const dy of [-0.06, 0, 0.06]) b.box(W * 0.44, 0.02, 0.05, x, p.base + 0.32 + dy, fz, '#3a3c42');
    for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 8), '#e8e4d0', x + s * (W / 2 - 0.3), p.base + 0.09, fz + dir * 0.05, Math.PI / 2, 0, 0);
  }
  if (o.vintage) for (let i = -2; i <= 2; i++) b.box(0.02, 0.18, 0.05, x + i * 0.12, p.base + 0.32, fz, '#3a3a3e');
  for (const s of [-1, 1]) {
    if (o.vintage) {
      b.add(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 12), HEAD, x + s * (W / 2 - 0.26), p.belt - 0.24, fz, Math.PI / 2, 0, 0);
      b.add(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 12), CHROME, x + s * (W / 2 - 0.26), p.belt - 0.24, fz - dir * 0.02, Math.PI / 2, 0, 0);
    } else if (o.style === 'suv') {
      // Round lamps in a dark housing with a chrome bezel, as on the old army-style SUVs.
      const hx = x + s * (W / 2 - 0.3);
      const hy = p.belt - 0.18;
      b.box(0.36, 0.26, 0.05, hx, hy, fz - dir * 0.005, '#16171a');
      b.add(new THREE.CylinderGeometry(0.115, 0.115, 0.04, 12), CHROME, hx, hy, fz + dir * 0.012, Math.PI / 2, 0, 0);
      b.add(new THREE.CylinderGeometry(0.092, 0.092, 0.04, 12), HEAD, hx, hy, fz + dir * 0.022, Math.PI / 2, 0, 0);
      b.box(0.06, 0.05, 0.03, hx + s * 0.15, hy - 0.08, fz + dir * 0.01, '#e8a020');
    } else {
      // A dark housing with a projector lens, a running-light strip and an amber indicator at its
      // outer corner, instead of a plain white slab.
      const hx = x + s * (W / 2 - 0.3);
      const hy = p.belt - 0.18;
      b.box(0.42, 0.15, 0.05, hx, hy, fz, '#1a1b1e');
      b.add(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 10), HEAD, hx - s * 0.06, hy + 0.005, fz + dir * 0.02, Math.PI / 2, 0, 0);
      b.box(0.3, 0.022, 0.03, hx + s * 0.02, hy - 0.05, fz + dir * 0.012, '#fffbe8');
      b.box(0.07, 0.07, 0.03, hx + s * 0.16, hy + 0.01, fz + dir * 0.012, '#e8a020');
    }
    b.box(o.vintage ? 0.14 : 0.32, o.vintage ? 0.2 : 0.13, 0.05, x + s * (W / 2 - 0.24), p.belt - 0.2, rz, TAIL);
    if (!o.vintage) {
      // A reversing lamp and an amber indicator in each tail light.
      b.box(0.07, 0.06, 0.02, x + s * (W / 2 - 0.36), p.belt - 0.2, rz - dir * 0.03, '#e8e4dc');
      b.box(0.06, 0.06, 0.02, x + s * (W / 2 - 0.12), p.belt - 0.2, rz - dir * 0.03, '#e88a20');
    }
  }
  b.box(0.5, 0.12, 0.03, x, p.base + 0.26, fz + dir * 0.03, '#f4f2ea');
  b.box(0.5, 0.12, 0.03, x, p.base + 0.3, rz - dir * 0.03, o.vintage ? '#f2c230' : '#f4f2ea');
  plateText(b, x, p.base + 0.26, fz, dir * 0.05, 0.5);
  plateText(b, x, p.base + 0.3, rz, -dir * 0.05, 0.5);
  // Lamp detail: a bright bulb inside each headlamp, a darker band across each tail light.
  for (const s of [-1, 1]) {
    if (!o.vintage) b.box(0.3, 0.03, 0.02, x + s * (W / 2 - 0.24), p.belt - 0.2, rz - dir * 0.03, '#7a1410');
  }
  b.add(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 10), shadeK(o.body, 0.8), x + (W / 2 + 0.008), p.belt - 0.22, z - dir * L * 0.3, 0, 0, Math.PI / 2);
  if (o.grime) {
    // Mud thrown up the sills and round the arches, thickest low down, and pale scratches in the paint.
    const mud = '#5a4632';
    const dust = '#7d6a52';
    for (const s of [-1, 1]) {
      const sx = x + s * (W / 2 + 0.012);
      b.box(0.012, 0.16, L * 0.86, sx, p.base + 0.1, z, mud);
      b.box(0.012, 0.1, L * 0.7, sx, p.base + 0.24, z, dust);
      for (const a of [axle, -axle * 0.95]) {
        for (let k = 0; k < 5; k++) {
          const ang = Math.PI * (0.15 + k * 0.17);
          b.box(0.014, 0.08, 0.16, sx, p.wheelR + Math.sin(ang) * (p.wheelR + 0.12), z + dir * a + Math.cos(ang) * (p.wheelR + 0.12), k % 2 ? mud : dust, ang);
        }
      }
      for (let k = 0; k < 4; k++) {
        b.box(0.014, 0.012, 0.3 + k * 0.08, sx + s * 0.002, p.base + 0.4 + k * 0.09, z + dir * (k * 0.35 - 0.6), '#b8b4a8', 0.05 * (k - 2));
      }
    }
    b.box(W * 0.9, 0.012, 0.3, x, p.base + 0.02, rz - dir * 0.02, mud);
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
}

/** Mumbai's black-and-yellow taxi: a rounded 1960s sedan, black body, yellow roof, roof carrier. */
export function kaaliPeeli(b: GeoBuilder, x: number, z: number, dir: -1 | 1 = -1): void {
  shapedCar(b, x, z, { style: 'classic', len: 4.05, body: '#18181b', roof: '#f3c316', dir, vintage: true, carrier: true });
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
