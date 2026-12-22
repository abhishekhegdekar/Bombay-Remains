import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeoBuilder } from './geo';
import { Surf } from './surfaces';

/**
 * Wheels that turn. Vehicle models are built as one merged geometry, which can't spin a wheel, so
 * while the player's vehicle is being built its wheels are captured instead: each goes into its
 * own builder, centred on its axle, and `WheelRig` turns them into meshes that roll with the
 * vehicle's real speed, steer the front ones into lane changes, and keep the tyres on the road while
 * the body heaves, pitches and rolls on its springs above them.
 */
export interface WheelSpot {
  /** Axle centre in the vehicle's frame (nose to -z). */
  x: number;
  y: number;
  z: number;
  /** Rolling radius, metres. */
  r: number;
  geo: GeoBuilder;
  /** Where the speed blur goes (see WheelRig.blur); set by richWheel. */
  face?: WheelFace;
}

/** The rim as the speed blur needs it. */
export interface WheelFace {
  /** Distance of the rim's face from the middle of the wheel, and the radius the blur covers. */
  x: number;
  r: number;
  colour: string;
  /** Spokes with air between them (a bike), which blur to a haze you can see through. */
  open: boolean;
}

let sink: WheelSpot[] | null = null;
/** Whether the wheels being captured are the player's own, seen close, or traffic's. */
let near = true;

/**
 * Runs `fn` (which builds a vehicle) and collects its wheels separately from the body. `close` is
 * false for traffic, which gets plainer wheels; a capture inside another one follows it.
 */
export function captureWheels<T>(fn: () => T, close = sink ? near : true): {
  result: T;
  wheels: WheelSpot[];
} {
  const prev = sink;
  const wasNear = near;
  near = close;
  const list: WheelSpot[] = [];
  sink = list;
  try {
    return { result: fn(), wheels: list };
  } finally {
    sink = prev;
    near = wasNear;
  }
}

/** True while a vehicle's wheels are being captured. */
export const capturingWheels = (): boolean => sink !== null;

/**
 * Where a wheel with its axle at (x, y, z) should be drawn: straight into `b` normally, or into a
 * builder of its own centred on the axle while capturing.
 */
export function wheelTarget(b: GeoBuilder, x: number, y: number, z: number, r: number): { b: GeoBuilder; x: number; y: number; z: number } {
  if (!sink) return { b, x, y, z };
  const geo = new GeoBuilder();
  sink.push({ x, y, z, r, geo });
  return { b: geo, x: 0, y: 0, z: 0 };
}

/** The kinds of rim. */
export type RimStyle = 'twin' | 'six' | 'steel' | 'hubcap' | 'wire' | 'cast' | 'pressed';

export interface WheelLook {
  /** Which face shows: +1 right, -1 left, 0 both (bikes, the auto's lone front wheel). */
  side?: -1 | 0 | 1;
  /** Rim colour: light metal by default, chrome on older cars, black on the rig. */
  rim?: string;
  /**
   * Cars: five split spokes (`twin`), six broad ones (`six`), a pressed steel disc with slots
   * (`steel`), or that under a chrome cap (`hubcap`). Two-wheelers, with a round tyre: laced wire
   * spokes (`wire`), slim cast ones and brake discs (`cast`), a small pressed disc (`pressed`).
   */
  style?: RimStyle;
  /** Chunky tread blocks round the tyre (off-road tyres). */
  tread?: 'road' | 'chunky';
  /** How far the rim sinks in behind the tyre, metres. Only where nothing stands behind it: a car's
   *  arches are cut open, a bus's are painted on, so its wheels stay shallow. */
  dish?: number;
  /** Bikes: how much of the radius is rim. */
  rimShare?: number;
  /** A pale band round the sidewall. */
  whitewall?: boolean;
  /** A wheel that never turns (a spare on a door): drawn straight into the builder, never captured. */
  fixed?: boolean;
  /** A parked wheel only ever seen from the walking camera above: fewer sides, no tread. */
  lite?: boolean;
}

const TREAD_C = '#1f1f22';
const GROOVE_C = '#0a0a0b';
const WALL_C = '#292a2e';
const BEAD_C = '#36373c';
const WELL_C = '#0f1012';
const BARREL_C = '#2b2d32';
const DISC_C = '#7c8087';

type Vec = [number, number, number];

/** A mesh drawn round the x axis, face by face, each face with a colour of its own. */
class Turned {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  private readonly rgb = new Map<string, THREE.Color>();
  /** -1 draws the far face of the wheel: everything turned half round. */
  face: 1 | -1 = 1;

  private tri(p: readonly [Vec, Vec, Vec], n: readonly [Vec, Vec, Vec], c: THREE.Color): void {
    const [a, b, d] = p;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]] as const;
    const g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const;
    if (Math.hypot(...g) < 1e-10) return;
    // Wound to face the way its normals point.
    const order = g[0] * n[0][0] + g[1] * n[0][1] + g[2] * n[0][2] < 0 ? [0, 2, 1] : [0, 1, 2];
    const f = this.face;
    for (const i of order) {
      this.pos.push(p[i]![0] * f, p[i]![1], p[i]![2] * f);
      this.nor.push(n[i]![0] * f, n[i]![1], n[i]![2] * f);
      this.col.push(c.r, c.g, c.b);
    }
  }

  /** A four-sided face; one normal for a flat one, or four. */
  quad(p: readonly [Vec, Vec, Vec, Vec], n: readonly Vec[], colour: string): void {
    let c = this.rgb.get(colour);
    if (!c) this.rgb.set(colour, (c = new THREE.Color(colour)));
    const at = (i: number): Vec => n[i] ?? n[0]!;
    this.tri([p[0], p[1], p[2]], [at(0), at(1), at(2)], c);
    this.tri([p[0], p[2], p[3]], [at(0), at(2), at(3)], c);
  }

  /** A flat face whose normal leans towards `out`. */
  flat(p: readonly [Vec, Vec, Vec, Vec], out: Vec, colour: string): void {
    const u = p[2].map((q, i) => q - p[0][i]!) as Vec;
    const v = p[3].map((q, i) => q - p[1][i]!) as Vec;
    const n: Vec = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = (Math.hypot(...n) || 1) * (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? -1 : 1);
    this.quad(p, [[n[0] / l, n[1] / l, n[2] / l]], colour);
  }

  /**
   * Turns a profile of (x, radius) points round the axle. It faces outward where x falls along the
   * profile and towards +x where the radius grows. Gentle corners are smoothed, sharp ones kept.
   * `colour` picks each cell's by profile step and by column.
   */
  turn(profile: ReadonlyArray<readonly [number, number]>, cols: number | readonly number[], colour: string | ((step: number, col: number) => string)): void {
    const at = typeof cols === 'number' ? Array.from({ length: cols }, (_, i) => (i / cols) * Math.PI * 2) : cols;
    const dirs = profile.slice(1).map(([x, r], i) => {
      const dx = x - profile[i]![0];
      const dr = r - profile[i]![1];
      const l = Math.hypot(dx, dr) || 1;
      return [dr / l, -dx / l] as const;
    });
    const join = (i: number, j: number): readonly [number, number] => {
      const a = dirs[i]!;
      const b = dirs[j];
      if (!b || a[0] * b[0] + a[1] * b[1] < 0.6) return a;
      const l = Math.hypot(a[0] + b[0], a[1] + b[1]);
      return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
    };
    dirs.forEach((_, i) => {
      const [x0, r0] = profile[i]!;
      const [x1, r1] = profile[i + 1]!;
      const n0 = join(i, i - 1);
      const n1 = join(i, i + 1);
      at.forEach((a, k) => {
        const e = k + 1 < at.length ? at[k + 1]! : at[0]! + Math.PI * 2;
        const [c0, s0, c1, s1] = [Math.cos(a), Math.sin(a), Math.cos(e), Math.sin(e)];
        this.quad(
          [[x0, c0 * r0, s0 * r0], [x1, c0 * r1, s0 * r1], [x1, c1 * r1, s1 * r1], [x0, c1 * r0, s1 * r0]],
          [[n0[0], c0 * n0[1], s0 * n0[1]], [n1[0], c0 * n1[1], s0 * n1[1]], [n1[0], c1 * n1[1], s1 * n1[1]], [n0[0], c1 * n0[1], s1 * n0[1]]],
          typeof colour === 'string' ? colour : colour(i, k),
        );
      });
    });
  }

  /**
   * A cast spoke from (angle, radius, x) to another: a flat top `w0` to `w1` wide with its edges
   * bevelled down by `t`. `both` closes it behind, for a wheel seen from either side.
   */
  spoke(a0: number, r0: number, x0: number, a1: number, r1: number, x1: number, w0: number, w1: number, t: number, colour: string, both = false): void {
    const ends = [[a0, r0, x0, w0], [a1, r1, x1, w1]].map(([a, r, x, w]) => {
      const c = Math.cos(a!);
      const s = Math.sin(a!);
      return [[-0.5, -t], [-0.28, 0], [0.28, 0], [0.5, -t]].map(([k, d]): Vec => [x! + d!, c * r! - s * w! * k!, s * r! + c * w! * k!]);
    });
    const [p, q] = ends as [Vec[], Vec[]];
    const mid = (a0 + a1) / 2;
    for (let i = 0; i < 3; i++) this.flat([p[i]!, p[i + 1]!, q[i + 1]!, q[i]!], [0.6, -Math.sin(mid) * (i - 1), Math.cos(mid) * (i - 1)], colour);
    if (both) this.flat([p[0]!, p[3]!, q[3]!, q[0]!], [-1, 0, 0], colour);
  }

  /** A thin wire, three-sided. */
  wire(a: Vec, b: Vec, r: number, colour: string): void {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const u = new THREE.Vector3(1, 0, 0).cross(d).normalize();
    const v = d.clone().cross(u);
    const ring = [0, 1, 2].map((i) => u.clone().multiplyScalar(Math.cos((i * Math.PI * 2) / 3)).addScaledVector(v, Math.sin((i * Math.PI * 2) / 3)));
    const off = (p: Vec, n: THREE.Vector3): Vec => [p[0] + n.x * r, p[1] + n.y * r, p[2] + n.z * r];
    ring.forEach((n, i) => {
      const m = ring[(i + 1) % 3]!;
      const [N, M]: [Vec, Vec] = [[n.x, n.y, n.z], [m.x, m.y, m.z]];
      this.quad([off(a, n), off(a, m), off(b, m), off(b, n)], [N, M, M, N], colour);
    });
  }

  into(b: GeoBuilder, x: number, y: number, z: number): void {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3).applyMatrix4(new THREE.Matrix4().makeTranslation(x, y, z)));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    const was = b.surface;
    b.surface = Surf.None;
    b.addPainted(g);
    b.surface = was;
  }
}

/** How finely a wheel is made: 3 the player's own, 2 that on Low, 1 traffic, 0 rows of parked ones. */
type Detail = 0 | 1 | 2 | 3;

/** Angles that split a turn into `n` parts, each cut again at `share` of its length. */
const cuts = (n: number, share: number): number[] => Array.from({ length: n * 2 }, (_, i) => ((Math.floor(i / 2) + (i % 2 ? share : 0)) / n) * Math.PI * 2);

/** A car or truck tyre: bulging sidewalls, rounded shoulders cut into blocks, grooves round the tread. */
function carTyre(m: Turned, r: number, w: number, bead: number, sinks: number, d: Detail, look: WheelLook): void {
  const h = r - bead;
  const chunky = look.tread === 'chunky' && d > 0;
  // Off-road blocks stand on a carcass a little smaller, so they are what touches the road.
  const lug = chunky ? Math.min(0.022, r * 0.05) : 0;
  const R = r - lug;
  const X = 0.5 * w;
  const lip = sinks > 0.02 ? 0.84 : 0.95;
  if (d < 3) {
    const cols = [12, GeoBuilder.leafFine ? 18 : 14, 28][d]!;
    m.turn(
      [[X * lip, bead], [X, bead + h * 0.5], [X * 0.88, bead + h * 0.92], [X * 0.66, R], [-X * 0.66, R], [-X, bead + h * 0.55]], cols,
      (i) => (i < 2 ? WALL_C : TREAD_C),
    );
  } else {
    m.turn(
      [
        [X * lip, bead], [X * 0.955, bead + h * 0.2], [X, bead + h * 0.5], [X * 0.975, bead + h * 0.76], [X * 0.88, bead + h * 0.93],
        [X * 0.7, R * 0.996], [X * 0.42, R], [X * 0.33, R], [X * 0.06, R], [-X * 0.06, R], [-X * 0.33, R], [-X * 0.42, R],
        [-X * 0.7, R * 0.996], [-X * 0.9, bead + h * 0.9], [-X, bead + h * 0.5], [-X * 0.84, bead],
      ],
      cuts(chunky ? 15 : 26, 0.84),
      (i, k) => {
        if (i === 0) return BEAD_C;
        if (i === 6 || i === 8 || i === 10) return GROOVE_C;
        const block = i >= 3 && i <= 12 && i !== 7 && i !== 9;
        if (block && k % 2) return GROOVE_C;
        return i < 4 || i > 11 ? WALL_C : TREAD_C;
      },
    );
  }
  if (!chunky) return;
  const n = d === 1 ? 12 : 18;
  const step = (Math.PI * 2) / n;
  const along = (xs: ReadonlyArray<readonly [number, number]>, a: number, b: number): void => {
    // A block that follows the tread's profile, with its four sides.
    const P = (x: number, q: number, t: number): Vec => [x, Math.cos(t) * q, Math.sin(t) * q];
    const mid = (a + b) / 2;
    for (let i = 0; i + 1 < xs.length; i++) {
      const [x0, q0] = xs[i]!;
      const [x1, q1] = xs[i + 1]!;
      m.flat([P(x0, q0 + lug, a), P(x1, q1 + lug, a), P(x1, q1 + lug, b), P(x0, q0 + lug, b)], [(x0 + x1) * 0.2, Math.cos(mid), Math.sin(mid)], TREAD_C);
      for (const [t, s] of [[a, -1], [b, 1]] as const) m.flat([P(x0, q0 - 0.004, t), P(x1, q1 - 0.004, t), P(x1, q1 + lug, t), P(x0, q0 + lug, t)], [0, -Math.sin(t) * s, Math.cos(t) * s], WALL_C);
    }
    for (const [x, q, s] of [[...xs[0]!, 1], [...xs[xs.length - 1]!, -1]] as const) m.flat([P(x, q - 0.004, a), P(x, q - 0.004, b), P(x, q + lug, b), P(x, q + lug, a)], [s, 0, 0], WALL_C);
  };
  for (let i = 0; i < n; i++) {
    const a = i * step;
    for (const s of [1, -1]) {
      const o = a + (s > 0 ? 0 : step / 2);
      const shoulder: Array<[number, number]> = [[X * 1.0, bead + h * 0.72], [X * 0.88, bead + h * 0.92], [X * 0.52, R]];
      along(s > 0 ? shoulder : shoulder.map(([x, q]): [number, number] => [-x, q]).reverse(), o, o + step * 0.62);
      if (d > 1) along(s > 0 ? [[X * 0.42, R], [X * 0.05, R]] : [[-X * 0.05, R], [-X * 0.42, R]], o + step * 0.3, o + step * 0.95);
    }
  }
}

/** A two-wheeler's tyre: round in section, so it can lean, with staggered cuts either side of the middle. */
function bikeTyre(m: Turned, r: number, w: number, bead: number, d: Detail, white: boolean): void {
  const h = r - bead;
  const X = 0.5 * w;
  const half: Array<[number, number]> = d < 2
    ? [[X * 0.7, bead], [X, bead + h * 0.5], [X * 0.62, bead + h * 0.9]]
    : [[X * 0.7, bead], [X * 0.93, bead + h * 0.25], [X, bead + h * 0.5], [X * 0.9, bead + h * 0.74], [X * 0.64, bead + h * 0.91], [X * 0.3, bead + h * 0.985]];
  const prof = [...half, ...(d < 2 ? [[0, r] as [number, number]] : [[X * 0.06, r], [-X * 0.06, r]] as Array<[number, number]>), ...half.map(([x, q]): [number, number] => [-x, q]).reverse()];
  const last = prof.length - 2;
  m.turn(prof, d === 3 ? cuts(30, 0.74) : [10, 16, 28][d]!, (i, k) => {
    const e = Math.min(i, last - i);
    if (white && (d < 2 ? e === 0 : e === 1)) return '#e6e1d4';
    if (d === 3) {
      if (e === 3 || e === 4) return (i < last / 2 ? k % 4 === 1 : k % 4 === 3) ? GROOVE_C : TREAD_C;
      if (i === last / 2) return GROOVE_C;
    }
    return e < (d < 2 ? 1 : 3) ? WALL_C : TREAD_C;
  });
}

/** The metal inside a car's tyre, on the +x face. Returns where its blur goes. */
function carRim(m: Turned, w: number, R: number, dish: number, style: RimStyle, rim: string, d: Detail): number {
  const deep = dish > 0.02;
  const f = 0.5 * w * (deep ? 0.9 : 0.985);
  const back = f - dish;
  const cols = [12, GeoBuilder.leafFine ? 18 : 12, 24, 40][d]!;
  const alloy = style === 'twin' || style === 'six';
  // The lip, and the barrel going in behind it.
  if (d > 1) m.turn([[back, R * 0.87], [f - 0.01, R * 0.9], [f, R * 0.925], [f, R * 0.985], [f - 0.012, R * 1.015]], cols, (i) => (i === 0 && alloy ? BARREL_C : rim));
  else m.turn([[back, R * 0.88], [f, R * 0.91], [f, R * 1.01]], cols, (i) => (i === 0 && alloy ? BARREL_C : rim));
  if (alloy) {
    m.turn([[back, 0], [back, R * 0.88]], d > 1 ? 24 : cols, WELL_C);
    if (d > 1 && deep) m.turn([[back + 0.012, R * 0.2], [back + 0.012, R * 0.66], [back, R * 0.67]], 28, DISC_C);
    // Spokes run in from the lip to a hub set back a little.
    const hub = f - Math.min(0.03, dish * 0.4);
    const end = f - 0.008;
    const t = Math.min(0.022, dish * 0.4);
    const n = style === 'six' ? 6 : 5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      if (style === 'six') m.spoke(a, R * 0.16, hub, a, R * 0.92, end, R * 0.24, R * 0.3, t, rim);
      else for (const s of [-1, 1]) m.spoke(a + s * 0.34, R * 0.14, hub, a + s * 0.17, R * 0.92, end, R * 0.17, R * 0.17, t, rim);
    }
    m.turn([[hub + 0.01, 0], [hub + 0.008, R * 0.11], [hub + 0.002, R * 0.15], [hub - t, R * 0.27]], d > 1 ? 20 : 10, (i) => (i === 0 ? '#4a4d54' : rim));
    if (d === 3) for (let i = 0; i < 5; i++) {
      const a = ((i + 0.5) / 5) * Math.PI * 2;
      m.spoke(a, R * 0.17, hub + 0.004, a, R * 0.215, hub - 0.001, R * 0.05, R * 0.05, 0.006, '#33363c');
    }
  } else {
    // A pressed disc: a raised middle that takes the nuts, a slope with slots cut through it.
    const cap = style === 'hubcap';
    const nose = cap ? f - 0.004 : f - dish * 0.3;
    if (d < 2) {
      // From across the road: the raised middle, the slope with its slots, the edge.
      const mid = cap ? '#eef1f4' : rim;
      const n = d ? 14 : 10;
      m.turn([[nose, 0], [nose, R * 0.4], [back + dish * 0.4, R * 0.56], [back, R * 0.88]], n, (i, k) => (i === 2 && k % 2 ? WELL_C : i < 2 ? mid : rim));
      return f - 0.003;
    }
    const slots = 10;
    const at = Array.from({ length: slots * 3 }, (_, i) => ((Math.floor(i / 3) + [0, 0.36, 0.68][i % 3]!) / slots) * Math.PI * 2);
    const face: Array<[number, number]> = cap
      ? [[nose, 0], [nose - 0.003, R * 0.2], [nose - 0.014, R * 0.42], [back + dish * 0.35, R * 0.56], [back + dish * 0.4, R * 0.66], [back + dish * 0.15, R * 0.8], [back, R * 0.88]]
      : [[nose + 0.012, 0], [nose + 0.01, R * 0.17], [nose, R * 0.2], [nose, R * 0.4], [back + dish * 0.45, R * 0.52], [back + dish * 0.15, R * 0.78], [back, R * 0.88]];
    m.turn(face, at, (i, k) => (i === 4 && k % 3 === 0 ? WELL_C : cap && i < 3 ? '#eef1f4' : !cap && i < 2 ? '#5b5f66' : rim));
    if (!cap) for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      m.spoke(a, R * 0.27, nose + 0.008, a, R * 0.33, nose + 0.008, R * 0.07, R * 0.07, 0.008, '#4a4e56');
    }
  }
  return f - 0.003;
}

/** A two-wheeler's rim, hub and spokes: open, and the same from both sides. */
function bikeRim(m: Turned, w: number, R: number, style: RimStyle, rim: string, d: Detail): number {
  const X = 0.5 * w * 0.74;
  const cols = [10, 16, 28, 44][d]!;
  if (style === 'pressed') {
    for (const s of [1, -1] as const) {
      m.face = s;
      carRim(m, X * 2.2, R, Math.min(0.03, X * 0.8), 'steel', rim, d);
    }
    m.face = 1;
    return X * 1.08;
  }
  // The rim is a channel: two edges and the bed between them, seen from inside the wheel.
  m.turn([[-X * 0.92, R * 1.02], [-X, R * 0.96], [-X * 0.55, R * 0.9], [X * 0.55, R * 0.9], [X, R * 0.96], [X * 0.92, R * 1.02]], cols, rim);
  if (style === 'wire') {
    const hub = 0.062;
    m.turn([[hub, 0], [hub, 0.03], [hub * 0.75, 0.066], [-hub * 0.75, 0.066], [-hub, 0.03], [-hub, 0]], d > 1 ? 18 : 8, '#a4a9b1');
    const n = [6, 12, 20, 32][d]!;
    for (let i = 0; i < n; i++) {
      const s = i % 2 ? 1 : -1;
      const a = (i / n) * Math.PI * 2;
      // Laced: neighbours lean opposite ways, so the spokes cross.
      const e = a + (i % 4 < 2 ? 0.42 : -0.42);
      m.wire([s * hub * 0.7, Math.cos(a) * 0.06, Math.sin(a) * 0.06], [s * X * 0.25, Math.cos(e) * R * 0.91, Math.sin(e) * R * 0.91], d > 1 ? 0.0032 : 0.005, '#c6cbd2');
    }
    return X * 0.7;
  }
  const hub = 0.045;
  m.turn([[hub, 0], [hub, R * 0.16], [hub * 0.7, R * 0.22], [-hub * 0.7, R * 0.22], [-hub, R * 0.16], [-hub, 0]], d > 1 ? 18 : 8, rim);
  for (const s of [1, -1] as const) {
    m.face = s;
    for (let i = 0; i < 5; i++) {
      // The far face runs its angles the other way: mirror them, so both halves make one spoke.
      const a = (i / 5) * Math.PI * 2 * s;
      m.spoke(a, R * 0.18, hub * 0.7, a, R * 0.55, X * 0.42, R * 0.17, R * 0.13, hub * 0.7, rim);
      for (const e of [-1, 1]) m.spoke(a, R * 0.5, X * 0.42, a + e * 0.2, R * 0.92, X * 0.5, R * 0.1, R * 0.08, X * 0.42, rim);
    }
  }
  m.face = 1;
  return X * 0.75;
}

/** Brake discs either side of a bike's hub; they turn with the wheel. */
function brakeDiscs(m: Turned, R: number, d: Detail): void {
  const n = d > 1 ? 30 : 12;
  for (const s of [1, -1] as const) {
    m.face = s;
    const x = 0.06;
    // Drilled: every third cell of the middle band is a hole.
    m.turn([[x, R * 0.36], [x, R * 0.41], [x, R * 0.47], [x, R * 0.54], [x - 0.006, R * 0.54]], n, (i, k) => (i === 1 && k % 3 === 0 ? '#2c2e33' : '#8f949b'));
    m.turn([[x - 0.02, R * 0.16], [x, R * 0.36]], n, '#3a3d43');
  }
  m.face = 1;
}

/**
 * A wheel built to be read from the driving camera and to hold up close: a tyre with bulging
 * sidewalls, rounded shoulders and a cut tread, and a real rim inside it, set back from the
 * sidewall with spokes, hub and brake disc at their own depths. Goes into its own builder when the
 * vehicle's wheels are being captured (see wheelTarget).
 */
export function richWheel(b0: GeoBuilder, x0: number, y0: number, z0: number, r: number, w: number, look: WheelLook = {}): void {
  const { b, x, y, z } = look.fixed ? { b: b0, x: x0, y: y0, z: z0 } : wheelTarget(b0, x0, y0, z0, r);
  const spot = look.fixed ? undefined : sink?.[sink.length - 1];
  const rim = look.rim ?? '#d3d8de';
  const style = look.style ?? 'twin';
  const close = look.fixed ? !look.lite : capturingWheels() && near;
  const d: Detail = look.lite || GeoBuilder.thin ? 0 : close ? (GeoBuilder.leafFine ? 3 : 2) : 1;
  const m = new Turned();
  if (style === 'wire' || style === 'cast' || style === 'pressed') {
    const R = r * (look.rimShare ?? 0.76);
    bikeTyre(m, r, w, R, d, !!look.whitewall);
    const at = bikeRim(m, w, R, style, rim, d);
    if (style === 'cast') brakeDiscs(m, R, d);
    if (spot) spot.face = { x: at, r: R * 0.9, colour: rim, open: style !== 'pressed' };
  } else {
    const R = r * (style === 'steel' || style === 'hubcap' ? 0.62 : 0.68);
    const dish = look.dish ?? 0.012;
    let at = 0;
    const sides = look.side ? [look.side] : ([1, -1] as const);
    m.face = sides[0]!;
    carTyre(m, r, w, R, dish, d, look);
    for (const s of sides) {
      m.face = s;
      at = carRim(m, w, R, dish, style, rim, d);
    }
    if (spot) spot.face = { x: at, r: R * 0.92, colour: rim, open: false };
  }
  m.into(b, x, y, z);
}

/** How far each kind of suspension can droop or compress, metres. */
export function wheelTravel(id: string): number {
  if (id === 'scooter' || id === 'bike' || id === 'sportsbike') return 0.05;
  if (id === 'suv' || id === 'rig' || id === 'jeep' || id === 'van') return 0.1;
  return 0.07;
}

interface Wheel {
  steer: THREE.Group;
  spin: THREE.Mesh;
  /** Speed blur over the rim faces (see WheelRig.blur). */
  blur: THREE.Mesh[];
  x: number;
  y: number;
  z: number;
  r: number;
  front: boolean;
}

/** The body's motion this frame, as applied to the vehicle group. */
export interface BodyPose {
  lift: number;
  pitch: number;
  roll: number;
}

/** Angular speeds (rad/s) between which the spokes give way to the blurred rim. */
export const BLUR_FROM = 13;
export const BLUR_FULL = 30;

const blurTextures: Array<THREE.CanvasTexture | undefined> = [];

/**
 * What a rim looks like turning fast: a light hub, a grey blur where the spokes and the dark well
 * average out, and faint rings from the spoke edges. An `open` one (a bike's, with air between
 * the spokes) is a haze.
 */
function blurTex(open: boolean): THREE.CanvasTexture | null {
  const have = blurTextures[+open];
  if (have) return have;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  if (!g) return null;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  const k = open ? 0.34 : 1;
  grd.addColorStop(0, `rgba(236,238,241,${k})`);
  grd.addColorStop(0.2, `rgba(214,218,223,${k})`);
  grd.addColorStop(0.27, `rgba(142,147,155,${k})`);
  grd.addColorStop(0.8, `rgba(118,123,131,${k})`);
  grd.addColorStop(0.97, `rgba(98,103,111,${k})`);
  grd.addColorStop(1, 'rgba(98,103,111,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  g.globalAlpha = open ? 0.1 : 0.18;
  g.strokeStyle = '#e4e7eb';
  for (const rr of [26, 36, 45, 53]) {
    g.beginPath();
    g.arc(64, 64, rr, 0, Math.PI * 2);
    g.lineWidth = 1.2;
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  blurTextures[+open] = t;
  return t;
}

export class WheelRig {
  readonly group = new THREE.Group();
  private readonly blurMat: THREE.MeshLambertMaterial;
  private blurNow = 0;
  private readonly wheels: Wheel[] = [];
  /** Distance between the front and rear axles, metres. */
  readonly wheelbase: number;
  private steerAngle = 0;
  private lastYaw: number | null = null;
  /** The wheel whose tyre is flat (rear left), or null while all four hold air. */
  private flat: Wheel | null = null;

  constructor(
    spots: WheelSpot[],
    material: THREE.Material,
    private readonly travel: number,
  ) {
    const look = spots[0]?.face;
    // Lit and coloured like the rim it stands in for, or dark rims turn silver and wheels glow at night.
    this.blurMat = new THREE.MeshLambertMaterial({
      map: blurTex(!!look?.open), color: look?.colour ?? '#ffffff', transparent: true, opacity: 0, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const minZ = Math.min(...spots.map((s) => s.z));
    const maxZ = Math.max(...spots.map((s) => s.z));
    this.wheelbase = Math.max(0.5, maxZ - minZ);
    for (const s of spots) {
      const steer = new THREE.Group();
      steer.position.set(s.x, s.y, s.z);
      const spin = new THREE.Mesh(s.geo.build(), material);
      // A car's shadow already covers its wheels' (they sit under the arches), so it skips a shadow
      // draw per wheel; a bike or the auto would float above its own shadow without them.
      spin.castShadow = spots.length < 4;
      spin.receiveShadow = true;
      steer.add(spin);
      // Blur discs just in front of each rim face that shows (both faces when the wheel is centred).
      const centred = Math.abs(s.x) < 0.05;
      const blur: THREE.Mesh[] = [];
      for (const f of centred ? [-1, 1] : [Math.sign(s.x)]) {
        const disc = new THREE.Mesh(new THREE.CircleGeometry(s.face?.r ?? s.r * 0.6, 28), this.blurMat);
        disc.rotation.y = (f * Math.PI) / 2;
        disc.position.x = f * (s.face?.x ?? 0.1);
        disc.visible = false;
        disc.renderOrder = 2;
        steer.add(disc);
        blur.push(disc);
      }
      this.group.add(steer);
      this.wheels.push({
        steer,
        spin,
        blur,
        x: s.x,
        y: s.y,
        z: s.z,
        r: s.r,
        front: s.z < minZ + 0.3,
      });
    }
  }

  get count(): number {
    return this.wheels.length;
  }

  /**
   * Advances the wheels by `dt` seconds. `speed` is the forward speed (m/s, negative in reverse),
   * `yaw` the body's heading as drawn this frame (rad, + to the left), `pose` what the body springs
   * did. Rolls each wheel through speed / radius, steers the front ones to the angle that turns the
   * body at the rate it is turning, and holds each wheel on the road under the moving body, within
   * its suspension travel.
   */
  update(dt: number, speed: number, yaw: number, pose: BodyPose): void {
    // Kinematic bicycle model: a body turning at yaw rate r at speed v has its front wheels at
    // atan(L·r / v). The wheels lead the turn in and unwind as the body straightens.
    const rate = dt > 0 && this.lastYaw !== null ? (yaw - this.lastYaw) / dt : 0;
    this.lastYaw = yaw;
    const v = Math.max(3, Math.abs(speed));
    const want = Math.abs(speed) < 0.3 ? 0 : Math.max(-0.5, Math.min(0.5, Math.atan((this.wheelbase * rate) / v)));
    // A steering rack can't snap: follow the wanted angle quickly but smoothly.
    if (dt > 0) this.steerAngle += (want - this.steerAngle) * (1 - Math.exp(-dt * 16));
    // Speed blur, eased so it never pops: by BLUR_FULL the spokes are a smooth grey disc.
    const omega = this.wheels.length ? Math.abs(speed) / this.wheels[0]!.r : 0;
    const k = Math.max(0, Math.min(1, (omega - BLUR_FROM) / (BLUR_FULL - BLUR_FROM)));
    const blurWant = k * k * (3 - 2 * k) * 0.94;
    if (dt > 0) this.blurNow += (blurWant - this.blurNow) * (1 - Math.exp(-dt * 10));
    this.blurMat.opacity = this.blurNow;
    for (const w of this.wheels) {
      for (const d of w.blur) {
        d.visible = this.blurNow > 0.02;
        // The blur turns a little, so the rings shimmer like a real spinning rim.
        d.rotation.x -= (speed / w.r) * dt * 0.05;
      }
      w.spin.rotation.x -= (speed / w.r) * dt;
      // Keep the angle small so it doesn't lose precision over a long run.
      if (Math.abs(w.spin.rotation.x) > 1000) w.spin.rotation.x %= Math.PI * 2;
      w.steer.rotation.y = w.front ? this.steerAngle : 0;
      // Where the body's heave, pitch and roll would carry this axle, and the spring taking it back.
      const carried = pose.lift - w.z * Math.sin(pose.pitch) + w.x * Math.sin(pose.roll);
      w.steer.position.y = w.y - Math.max(-this.travel, Math.min(this.travel, carried));
      // A flat tyre sits squashed on its rim.
      if (w === this.flat) w.steer.position.y -= w.r * 0.14;
    }
  }

  /**
   * Lets the air out of the rear left tyre (heavy damage), or pumps it back up. The wheel squashes
   * top to bottom; it keeps rolling, since the squash is applied outside its spin.
   */
  setFlat(on: boolean): void {
    const want = on ? this.wheels.filter((w) => !w.front).sort((a, b) => a.x - b.x)[0] ?? null : null;
    if (want === this.flat) return;
    if (this.flat) this.flat.steer.scale.y = 1;
    this.flat = want;
    if (want) want.steer.scale.y = 0.86;
  }

  /** True while a tyre is flat, for tests. */
  get isFlat(): boolean {
    return this.flat !== null;
  }

  /** Front wheel steering angle (rad, + to the left). */
  get steering(): number {
    return this.steerAngle;
  }

  /** How strongly the rims are blurred now (0 to about 1), for tests. */
  get blurAmount(): number {
    return this.blurNow;
  }

  /** How far each wheel spun so far (rad), for tests. */
  spins(): number[] {
    return this.wheels.map((w) => w.spin.rotation.x);
  }

  dispose(): void {
    for (const w of this.wheels) {
      w.spin.geometry.dispose();
      for (const d of w.blur) d.geometry.dispose();
    }
    this.blurMat.dispose();
  }
}

/** Adds a wheel built elsewhere (a part placed with a transform) to the wheels being captured. */
export function pushWheel(spot: WheelSpot): void {
  sink?.push(spot);
}

/**
 * Traffic: moving vehicles share one geometry per model, so their wheels can't be meshes of their
 * own. Instead each wheel vertex carries its axle and how fast it turns per metre the player
 * drives (traffic moves at a fixed fraction of the player's speed, `motion`), and the traffic
 * material spins it in the vertex shader from the distance driven. Returns the body and wheels
 * merged into one geometry.
 */
export function bakeSpinningWheels(body: THREE.BufferGeometry, wheels: WheelSpot[], motion: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const spinAttr = (g: THREE.BufferGeometry, y: number, z: number, rate: number): void => {
    const n = g.getAttribute('position')?.count ?? 0;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      a[i * 3] = y;
      a[i * 3 + 1] = z;
      a[i * 3 + 2] = rate;
    }
    g.setAttribute('aSpin', new THREE.BufferAttribute(a, 3));
  };
  if (body.getAttribute('position')) {
    spinAttr(body, 0, 0, 0);
    parts.push(body);
  }
  for (const w of wheels) {
    const g = w.geo.build();
    if (!g.getAttribute('position')) continue;
    g.translate(w.x, w.y, w.z);
    spinAttr(g, w.y, w.z, motion / w.r);
    parts.push(g);
  }
  if (parts.length < 2) return body;
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('Could not merge traffic wheels');
  merged.computeBoundingSphere();
  return merged;
}

/** Total distance the player has driven (m), which turns every traffic wheel. */
export const roadDistance = { value: 0 };

/** The traffic material: `base`'s look, with wheels that spin (see bakeSpinningWheels). */
export function trafficMaterial(base: THREE.MeshLambertMaterial): THREE.MeshLambertMaterial {
  const m = base.clone();
  m.onBeforeCompile = (s) => {
    s.uniforms.uRoad = roadDistance;
    s.vertexShader = s.vertexShader
      .replace(
        'void main() {',
        `attribute vec3 aSpin;
uniform float uRoad;
vec3 spinWheel(vec3 p) {
  if (aSpin.z == 0.0) return p;
  // Moving forward (-z) rolls the top of the wheel forward: a negative turn about x.
  float a = -mod(uRoad * aSpin.z, 6.2832);
  float c = cos(a), s = sin(a);
  vec2 q = p.yz - aSpin.xy;
  return vec3(p.x, aSpin.x + q.x * c - q.y * s, aSpin.y + q.x * s + q.y * c);
}
void main() {`,
      )
      // The light must stay put on a turning tyre, so its normals turn too.
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
  if (aSpin.z != 0.0) objectNormal = vec3(objectNormal.x, (spinWheel(vec3(0.0, objectNormal.yz + aSpin.xy)) - vec3(0.0, aSpin.xy)).yz);`)
      .replace('#include <begin_vertex>', 'vec3 transformed = spinWheel(vec3(position));');
  };
  m.customProgramCacheKey = () => 'traffic-wheels';
  return m;
}
