import * as THREE from 'three';
import { GeoBuilder } from './geo';
import { beltAt, squircle, type LoftShape } from './loft';

/**
 * Parts that belong to a car's skin.
 *
 * Lamps, grilles, bumpers, seams and plates used to be boxes standing on the body, so they read as
 * stuck on, and round a corner they stood off it. Here each part is a patch of the body's own
 * surface: it is laid out in metres along the panel (round the nose, down a side), takes the panel's
 * curve, rises a few millimetres and rolls back into the paint at its edges, the way a lamp glass
 * or a moulded bumper sits in a real car.
 */

/** A place on a skin: `p` metres along the panel, `y` height; gives the point and the way out. */
export type Face = (p: number, y: number, at: THREE.Vector3, out: THREE.Vector3) => void;

export interface PanelOptions {
  /** How far the part stands proud of the skin (m), and how much more in its middle. */
  lift?: number;
  dome?: number;
  /** 0 square corners .. 1 a full oval. */
  round?: number;
  /** Rises this much per metre along the panel (a lamp swept up towards the wing). */
  skew?: number;
  /** Height at the far end as a share of the near end (`p` running up). */
  taper?: number;
  /** Cells along and up. */
  nu?: number;
  nv?: number;
  /** A bare decal: no rolled edge (plate letters, seams). */
  flat?: boolean;
}

const at = new THREE.Vector3();
const out = new THREE.Vector3();
/** Width of the rolled edge, metres. */
const EDGE = 0.012;

/** Turns a grid of points into a geometry facing the way of `n0`, with smooth normals. */
function sheet(pos: number[], cols: number, rows: number, n0: THREE.Vector3): THREE.BufferGeometry {
  const idx: number[] = [];
  const P = (i: number): THREE.Vector3 => new THREE.Vector3(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!);
  const mid = Math.floor((rows - 1) / 2) * cols + Math.floor((cols - 1) / 2);
  const a = P(mid);
  const flip = P(mid + 1).sub(a).cross(P(mid + cols).sub(a)).dot(n0) < 0;
  for (let j = 0; j + 1 < rows; j++) {
    for (let i = 0; i + 1 < cols; i++) {
      const q = j * cols + i;
      // The hub of a disc is one point many times over: only the outer half of those cells is real.
      if (pos[q * 3] === pos[q * 3 + 3] && pos[q * 3 + 1] === pos[q * 3 + 4] && pos[q * 3 + 2] === pos[q * 3 + 5]) {
        if (flip) idx.push(q + 1, q + cols, q + cols + 1);
        else idx.push(q + 1, q + cols + 1, q + cols);
        continue;
      }
      if (flip) idx.push(q, q + cols, q + 1, q + 1, q + cols, q + cols + 1);
      else idx.push(q, q + 1, q + cols, q + 1, q + cols + 1, q + cols);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Steps from -1 to 1 with a narrow rolled edge at each end. */
function steps(n: number, half: number, flat: boolean): number[] {
  if (flat) return Array.from({ length: n + 1 }, (_, i) => -1 + (2 * i) / n);
  const e = Math.min(0.35, EDGE / half);
  return [-1, ...Array.from({ length: n + 1 }, (_, i) => (-1 + (2 * i) / n) * (1 - e)), 1];
}

/** A moulded part `w` by `h` metres, centred at (p, y) on a face. */
export function panel(face: Face, p: number, y: number, w: number, h: number, o: PanelOptions = {}): THREE.BufferGeometry {
  const flat = !!o.flat;
  const lift = o.lift ?? 0.004;
  const dome = o.dome ?? 0;
  const k = (o.round ?? 0.25) * 0.5;
  const us = steps(o.nu ?? Math.max(1, Math.round(w / 0.16)), w / 2, flat);
  const vs = steps(o.nv ?? 1, h / 2, flat);
  const pos: number[] = [];
  const n0 = new THREE.Vector3();
  for (const b of vs) {
    for (const a of us) {
      // Square to rounded: corners pull in, edges stay put.
      const ua = a * Math.sqrt(1 - k * b * b);
      const vb = b * Math.sqrt(1 - k * a * a);
      const across = ua * (w / 2);
      const tall = 1 + ((o.taper ?? 1) - 1) * (ua * 0.5 + 0.5);
      face(p + across, y + vb * (h / 2) * tall + across * (o.skew ?? 0), at, out);
      const edge = !flat && (Math.abs(a) === 1 || Math.abs(b) === 1);
      const l = edge ? -0.004 : lift + dome * (1 - a * a) * (1 - b * b);
      n0.add(out);
      pos.push(at.x + out.x * l, at.y + out.y * l, at.z + out.z * l);
    }
  }
  return sheet(pos, us.length, vs.length, n0);
}

/** A round part (a lamp glass, a bowl, a badge); `inner` leaves a hole, for a bezel. `arc` in radians from `from`. */
export function disc(face: Face, p: number, y: number, r: number, o: { lift?: number; dome?: number; inner?: number; seg?: number; from?: number; arc?: number } = {}): THREE.BufferGeometry {
  const seg = o.seg ?? 14;
  const lift = o.lift ?? 0.004;
  const dome = o.dome ?? 0;
  const r0 = o.inner ?? 0;
  const from = o.from ?? 0;
  const arc = o.arc ?? Math.PI * 2;
  // A ring rises in its middle; a disc domes over its centre.
  const rings: Array<[number, number]> = r0 > 0
    ? [[r0, -0.004], [r0 + (r - r0) * 0.3, lift + dome], [r0 + (r - r0) * 0.7, lift + dome], [r, -0.004]]
    : [[0, lift + dome], [r * 0.62, lift + dome * 0.62], [r * 0.93, lift], [r, -0.004]];
  const pos: number[] = [];
  const n0 = new THREE.Vector3();
  for (const [q, l] of rings) {
    for (let i = 0; i <= seg; i++) {
      const a = from + (i / seg) * arc;
      face(p + Math.cos(a) * q, y + Math.sin(a) * q, at, out);
      n0.add(out);
      pos.push(at.x + out.x * l, at.y + out.y * l, at.z + out.z * l);
    }
  }
  // The middle rings, not the shrunken centre, say which way is out.
  return sheet(pos, seg + 1, rings.length, n0);
}

/** A ragged patch lying on a skin: scraped paint, a dent, a splash. `seed` picks its outline. */
export function scuff(face: Face, p: number, y: number, w: number, h: number, seed: number, lift = 0.003): THREE.BufferGeometry {
  const seg = 20;
  const pos: number[] = [];
  const n0 = new THREE.Vector3();
  for (const q of [0, 0.55, 1]) {
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      // Whole waves round the patch, so its outline closes; a little fine raggedness on top.
      const r = q * (0.84 + 0.12 * Math.sin(a * 2 + seed * 1.7) + 0.09 * Math.sin(a * 3 + seed * 4.1) + 0.06 * Math.sin(a * 7 + seed * 2.3));
      face(p + (Math.cos(a) * r * w) / 2, y + (Math.sin(a) * r * h) / 2, at, out);
      n0.add(out);
      pos.push(at.x + out.x * lift, at.y + out.y * lift, at.z + out.z * lift);
    }
  }
  return sheet(pos, seg + 1, 3, n0);
}

/** The plan of a body: a squircle, walked by distance. */
class Plan {
  private readonly len: number[] = [0];
  private readonly px: number[] = [];
  private readonly pz: number[] = [];
  private static readonly N = 160;

  constructor(private readonly n: number, halfL: number, halfW: number) {
    for (let i = 0; i <= Plan.N; i++) {
      const [x, z] = squircle(this.angle(i / Plan.N), n);
      this.px.push(x);
      this.pz.push(z);
      if (i) this.len.push(this.len[i - 1]! + Math.hypot((x - this.px[i - 1]!) * halfL, (z - this.pz[i - 1]!) * halfW));
    }
  }

  /** Even steps along the squircle crowd its corners; this spreads them over the flats too. */
  private angle(t: number): number {
    const a = t ** (this.n / 2);
    const b = (1 - t) ** (this.n / 2);
    return (Math.PI / 2) * (a / (a + b));
  }

  /** The unit plan point `d` metres round from the middle of an end. */
  byLength(d: number): [number, number] {
    return this.find(this.len, d);
  }

  private find(list: number[], d: number): [number, number] {
    let lo = 0;
    let hi = list.length - 1;
    if (d >= list[hi]!) return [this.px[hi]!, this.pz[hi]!];
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (list[m]! <= d) lo = m;
      else hi = m;
    }
    const t = (d - list[lo]!) / Math.max(1e-9, list[hi]! - list[lo]!);
    return [this.px[lo]! + (this.px[hi]! - this.px[lo]!) * t, this.pz[lo]! + (this.pz[hi]! - this.pz[lo]!) * t];
  }
}

/** Gives the skin point for a unit plan point at a height. */
type Skin = (px: number, pz: number, y: number, v: THREE.Vector3) => THREE.Vector3;

const e1 = new THREE.Vector3();
const e2 = new THREE.Vector3();
const e3 = new THREE.Vector3();
const e4 = new THREE.Vector3();

/** The faces of a body, for `panel` and `disc`. Local frame: front at +x, y up, z across. */
export class BodySkin {
  private readonly plan: Plan;

  constructor(private readonly n: number, private readonly halfL: number, halfW: number, private readonly skin: Skin, private readonly topAt: (x: number, z: number) => number) {
    this.plan = new Plan(n, halfL, halfW);
  }

  /** The skin of a lofted lower body (see bodySurface in loft.ts). */
  static body(s: LoftShape): BodySkin {
    const section = (hf: number): number => {
      const k = Math.abs(2 * hf - 1);
      const m = hf > 0.5 ? 5 : 9;
      const sp = Math.min(1, k ** (m / 2));
      return Math.max(0, 1 - sp * sp) ** (1 / m);
    };
    return new BodySkin(8, s.halfL, s.halfW, (px, pz, y, v) => {
      let x = px * s.halfL;
      let wf = 1;
      // The top edge falls towards the nose, so where along it we are and how high agree in two goes.
      for (let k = 0; k < 2; k++) {
        const hf = Math.min(0.999, Math.max(0.001, (y - s.base) / (beltAt(s, x) - s.base)));
        wf = section(hf);
        x = px * s.halfL * (0.985 + 0.015 * wf);
      }
      return v.set(x, y, pz * s.halfW * wf);
    }, (x, z) => {
      const cp = Math.min(1, Math.abs(z) / s.halfW) ** 2.5;
      const hf = (1 + Math.sqrt(Math.max(0, 1 - cp * cp)) ** 0.4) / 2;
      return s.base + hf * (beltAt(s, x) - s.base);
    });
  }

  /** The skin of a rounded box centred at (0, cy, 0) (see boxSurface in loft.ts). */
  static box(halfL: number, halfW: number, halfH: number, cy: number, n: number, m: number): BodySkin {
    const width = (y: number): number => {
      const sp = Math.min(1, Math.abs((y - cy) / halfH) ** (m / 2));
      return Math.max(0, 1 - sp * sp) ** (1 / m);
    };
    return new BodySkin(n, halfL, halfW, (px, pz, y, v) => {
      const wf = width(y);
      return v.set(px * halfL * wf, y, pz * halfW * wf);
    }, () => cy + halfH);
  }

  private face(plan: (p: number) => [number, number]): Face {
    const point = (p: number, y: number, v: THREE.Vector3): THREE.Vector3 => {
      const [px, pz] = plan(p);
      return this.skin(px, pz, y, v);
    };
    return (p, y, v, n) => {
      point(p, y, v);
      point(p - 0.012, y, e1);
      point(p + 0.012, y, e2);
      point(p, y - 0.01, e3);
      point(p, y + 0.01, e4);
      n.copy(e2.sub(e1)).cross(e4.sub(e3)).normalize();
      if (n.x * v.x + n.z * v.z < 0) n.negate();
    };
  }

  /** Round the nose: p from the middle, positive towards +z, on round the corners and down the sides. */
  readonly front: Face = this.face((p) => {
    const [x, z] = this.plan.byLength(Math.abs(p));
    return [x, p < 0 ? -z : z];
  });

  /** Round the tail, the same way. */
  readonly rear: Face = this.face((p) => {
    const [x, z] = this.plan.byLength(Math.abs(p));
    return [-x, p < 0 ? -z : z];
  });

  /** Down one side (s = 1 for +z): p is x along the car, positive towards the nose. */
  side(s: number): Face {
    return this.face((p) => {
      const f = Math.min(1, Math.abs(p) / this.halfL);
      return [Math.sign(p) * f, s * (1 - f ** this.n) ** (1 / this.n)];
    });
  }

  /** Over the bonnet or boot: p is x along the car, the second number is z across it. */
  readonly top: Face = (x, z, v, n) => {
    v.set(x, this.topAt(x, z), z);
    e1.set(0.04, this.topAt(x + 0.02, z) - this.topAt(x - 0.02, z), 0);
    e2.set(0, this.topAt(x, z + 0.02) - this.topAt(x, z - 0.02), 0.04);
    n.copy(e2).cross(e1).normalize();
    if (n.y < 0) n.negate();
  };
}

/** The lit parts of a ride, each its own material on the player's car. */
export type Lamp = 'head' | 'tail' | 'left' | 'right';
export type LampSet = Record<Lamp, THREE.BufferGeometry | null>;
let sinks: Record<Lamp, GeoBuilder> | null = null;

/** Builds a ride with its lamps split out, so they can light, brake and blink. */
export function captureLamps<T>(fn: () => T): { result: T; lamps: LampSet } {
  const prev = sinks;
  const mine = { head: new GeoBuilder(), tail: new GeoBuilder(), left: new GeoBuilder(), right: new GeoBuilder() };
  sinks = mine;
  try {
    const result = fn();
    const done = (b: GeoBuilder): THREE.BufferGeometry | null => (b.partCounts().length ? b.build() : null);
    return { result, lamps: { head: done(mine.head), tail: done(mine.tail), left: done(mine.left), right: done(mine.right) } };
  } finally {
    sinks = prev;
  }
}

/** Where a lamp's lit part goes: its own builder while capturing, otherwise the body. */
export function lampInto(b: GeoBuilder, lamp: Lamp): GeoBuilder {
  return sinks ? sinks[lamp] : b;
}

/** True while lamps are being split out. */
export const capturingLamps = (): boolean => sinks !== null;

export const LAMP_COLOUR: Record<Lamp, string> = { head: '#fff3cf', tail: '#d8281a', left: '#e88a1c', right: '#e88a1c' };
