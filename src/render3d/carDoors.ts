import * as THREE from 'three';
import { captureCabin, kaaliPeeli } from './cars';
import { GeoBuilder } from './geo';
import { playerVehicleGeo } from './props';
import { shadeHex } from './tint';

/**
 * The SUV with doors that open: its own body, cut along the seams of its four doors, each hung on
 * its front edge with a lining, an armrest and a window frame, and the cabin they open onto. Nose to
 * -z; `side` is 1 for its right (the driver's), -1 for its left.
 */
export interface Door { side: 1 | -1; rear: boolean; hinge: THREE.Vector3; body: THREE.BufferGeometry; glass: THREE.BufferGeometry }
export interface OpenRide { shell: THREE.BufferGeometry; glass: THREE.BufferGeometry; cabin: THREE.BufferGeometry; doors: Door[];
  /** The bonnet, from its hinge, and what is under it. */
  bonnet: THREE.BufferGeometry; bay: THREE.BufferGeometry }

/** Where the doors are cut: along the car, and up. */
export const DOOR = {
  front: { from: -0.916, to: 0.453 },
  rear: { from: 0.453, to: 1.42 },
  low: 0.57, belt: 1.17, top: 1.762,
} as const;
/** How far out the hinges are. */
const HINGE_X = 0.925;
/** The rear door is cut away over the wheel: heights along it. */
const ARCH: ReadonlyArray<readonly [z: number, y: number]> = [[0.9, 0.6], [1.02, 0.805], [1.15, 0.9], [1.42, 0.965]];
/** The outside of the glasshouse at a height. */
const lean = (y: number): number => (y < 1.63 ? 0.94 - ((y - 1.19) / 0.44) * 0.08 : 0.86 - ((y - 1.63) / 0.21) * 0.13);
/** The front edge of the front door's window, which leans back with the windscreen pillar. */
const pillar = (y: number): number => -0.935 + ((y - DOOR.belt) / (DOOR.top - DOOR.belt)) * 0.42;

/** The bonnet: its hinge line by the windscreen, its front edge, half its width, and how high it lies along the car. */
export const BONNET = { hinge: -1.045, front: -2.13, half: 0.755, y: 1.19 } as const;
const under = (z: number): number => 1.135 + (z - BONNET.hinge) * 0.068;

/** Keeps what is on the side of a plane where a·x + b·y + c·z >= d. */
type Plane = readonly [a: number, b: number, c: number, d: number];
type Cell = Plane[];

/** The space a door takes up, in convex pieces. */
function cellsOf(side: 1 | -1, rear: boolean): Cell[] {
  const over = (x: number): Plane => [side, 0, 0, x];
  const from = (z: number): Plane => [0, 0, 1, z];
  const to = (z: number): Plane => [0, 0, -1, -z];
  const above = (y: number): Plane => [0, 1, 0, y];
  const below = (y: number): Plane => [0, -1, 0, -y];
  /** Above the line through two points of (z, y). */
  const line = ([z0, y0]: readonly [number, number], [z1, y1]: readonly [number, number]): Plane => {
    const m = (y1 - y0) / (z1 - z0);
    return [0, 1, -m, y0 - m * z0];
  };
  const { low, belt, top } = DOOR;
  if (!rear) {
    const m = (pillar(top) - pillar(belt)) / (top - belt);
    return [
      [over(0.7), from(DOOR.front.from), to(DOOR.front.to), above(low), below(belt)],
      [over(0.6), [0, -m, 1, pillar(belt) - m * belt], to(DOOR.front.to), above(belt), below(top)],
    ];
  }
  return [
    [over(0.7), from(DOOR.rear.from), to(ARCH[0]![0]), above(low), below(belt)],
    ...ARCH.slice(1).map((q, i): Cell => [over(0.7), from(ARCH[i]![0]), to(q[0]), line(ARCH[i]!, q), below(belt)]),
    [over(0.6), from(DOOR.rear.from), to(DOOR.rear.to), above(belt), below(top)],
  ];
}

/** The space the bonnet takes up. */
const bonnetCell: Cell = [
  [1, 0, 0, -BONNET.half], [-1, 0, 0, -BONNET.half], [0, 0, 1, BONNET.front], [0, 0, -1, -BONNET.hinge], [0, 1, -0.068, under(0)],
];

/** Under the bonnet: a dark well with the engine in it, the battery (just fitted, or its rusty tray where it is somebody's load), hoses, and the rod that holds the lid. */
function engineBay(battery = true): GeoBuilder {
  const b = new GeoBuilder();
  const [z0, z1, w, floor] = [BONNET.front + 0.03, BONNET.hinge - 0.02, BONNET.half - 0.02, 0.78];
  const mid = (z0 + z1) / 2;
  const dark = '#1d1f22';
  b.box(w * 2, 0.02, z1 - z0, 0, floor, mid, dark);
  for (const s of [-1, 1]) b.box(0.02, 0.36, z1 - z0, s * w, 0.94, mid, '#2c2f31');
  b.box(w * 2, 0.36, 0.02, 0, 0.96, z1, '#2c2f31');
  b.box(w * 2, 0.32, 0.02, 0, 0.92, z0, '#2c2f31');
  // Block, rocker cover with its bolts, the air filter's drum, the radiator and its fan.
  b.rbox(0.42, 0.24, 0.6, 0.02, 0.9, mid + 0.08, '#5b5f63', 0.03, 1);
  b.rbox(0.26, 0.08, 0.56, 0.02, 1.05, mid + 0.08, '#8a2f24', 0.025, 2);
  for (const z of [-0.2, 0, 0.2]) b.cylinder(0.016, 0.02, 0.02, 1.095, mid + 0.08 + z, '#c9ccd0', 8);
  b.cylinder(0.14, 0.1, 0.44, 1.02, mid + 0.18, '#22252a', 16);
  b.cylinder(0.05, 0.02, 0.44, 1.08, mid + 0.18, '#c9ccd0', 10);
  b.tube([[0.34, 1.02, mid + 0.18], [0.24, 1.06, mid + 0.14], [0.12, 1.02, mid + 0.1]], 0.04, '#2f3338', 0.4, 8);
  b.rbox(1.0, 0.28, 0.06, 0, 0.93, z0 + 0.08, '#3a3d40', 0.01, 1);
  for (let i = 0; i < 9; i++) b.box(0.95, 0.008, 0.066, 0, 0.82 + i * 0.027, z0 + 0.08, '#55595d');
  b.cylinder(0.035, 0.03, 0.2, 1.075, z0 + 0.08, '#c9ccd0', 10);
  b.tube([[-0.3, 1.04, z0 + 0.1], [-0.34, 1.05, mid - 0.12], [-0.14, 0.98, mid + 0.0]], 0.026, '#17181a', 0.4, 7);
  if (battery) {
    // The taxi's battery, red to red and black to black.
    b.rbox(0.2, 0.18, 0.28, -0.52, 0.89, mid - 0.16, '#26303c', 0.012, 1);
    b.box(0.21, 0.03, 0.29, -0.52, 0.965, mid - 0.16, '#d8d2c2');
    for (const [z, c] of [[-0.09, '#b3271e'], [0.09, '#141518']] as const) {
      b.cylinder(0.018, 0.035, -0.52, 1.0, mid - 0.16 + z, '#aeb2b6', 8);
      b.tube([[-0.52, 1.015, mid - 0.16 + z], [-0.5, 1.07, mid + z], [-0.36, 0.98, mid + 0.2 + z]], 0.012, c, 0.5, 6);
    }
  } else b.box(0.24, 0.012, 0.32, -0.52, 0.8, mid - 0.16, '#6a5038');
  b.rbox(0.16, 0.14, 0.2, -0.56, 0.9, mid + 0.28, '#c8ccc4', 0.02, 1);
  b.tube([[0.66, 1.08, z0 + 0.06], [0.64, 1.86, BONNET.hinge - 0.62]], 0.007, '#9aa0a4', 0, 6);
  return b;
}

/** The lining of the lid: ribs, and the latch at its front. In the car's frame, shut. */
function lidLining(paint: string): GeoBuilder {
  const b = new GeoBuilder();
  const [z0, z1] = [BONNET.front, BONNET.hinge];
  const mid = (z0 + z1) / 2;
  const tilt = -Math.atan(0.068);
  const edge = shadeHex(paint, 0.55);
  b.box(BONNET.half * 2 - 0.02, 0.012, z1 - z0 - 0.02, 0, under(mid) + 0.004, mid, edge, tilt);
  for (const x of [-0.4, 0, 0.4]) b.box(0.07, 0.03, z1 - z0 - 0.14, x, under(mid) - 0.008, mid, shadeHex(paint, 0.45), tilt);
  for (const z of [z0 + 0.09, z1 - 0.07]) b.box(BONNET.half * 2 - 0.1, 0.03, 0.07, 0, under(z) - 0.008, z, shadeHex(paint, 0.45), tilt);
  b.box(0.05, 0.05, 0.03, 0, under(z0) - 0.02, z0 + 0.05, '#b8bcc0');
  return b;
}

const NAMES = ['position', 'normal', 'color', 'sway', 'surf', 'uv'] as const;
/** One corner with everything it carries, in the order of NAMES. */
type Corner = Float32Array;

/** Cuts loose triangles by cells: what falls in each group, and what is left. */
function carve(g: THREE.BufferGeometry, groups: Cell[][]): { inside: THREE.BufferGeometry[]; rest: THREE.BufferGeometry } {
  const attrs = NAMES.map((n) => g.getAttribute(n) as THREE.BufferAttribute);
  const sizes = attrs.map((a) => a.itemSize);
  const width = sizes.reduce((a, b) => a + b, 0);
  const n = attrs[0]!.count;
  const out: number[][] = groups.map(() => []);
  const rest: number[] = [];
  const put = (to: number[], poly: Corner[]): void => {
    for (let i = 1; i + 1 < poly.length; i++) for (const c of [poly[0]!, poly[i]!, poly[i + 1]!]) for (let k = 0; k < width; k++) to.push(c[k]!);
  };
  /** Splits a polygon at a plane. */
  const split = (poly: Corner[], [a, b, c, d]: Plane): [Corner[], Corner[]] => {
    const s = poly.map((p) => a * p[0]! + b * p[1]! + c * p[2]! - d);
    const [yes, no]: [Corner[], Corner[]] = [[], []];
    poly.forEach((p, i) => {
      const j = (i + 1) % poly.length;
      (s[i]! >= 0 ? yes : no).push(p);
      if (s[i]! >= 0 !== s[j]! >= 0) {
        const t = s[i]! / (s[i]! - s[j]!);
        const m = p.map((v, k) => v + (poly[j]![k]! - v) * t);
        yes.push(m);
        no.push(m);
      }
    });
    return [yes, no];
  };
  for (let t = 0; t < n; t += 3) {
    const tri: Corner[] = [0, 1, 2].map((q) => {
      const v = new Float32Array(width);
      let at = 0;
      attrs.forEach((a, k) => {
        for (let e = 0; e < sizes[k]!; e++) v[at++] = a.array[(t + q) * sizes[k]! + e]!;
      });
      return v;
    });
    let left: Corner[][] = [tri];
    groups.forEach((cells, gi) => {
      for (const cell of cells) {
        const next: Corner[][] = [];
        for (const poly of left) {
          let inside: Corner[] = poly;
          const cut: Corner[][] = [];
          for (const plane of cell) {
            const [yes, no] = split(inside, plane);
            if (no.length > 2) cut.push(no);
            inside = yes;
            if (inside.length < 3) break;
          }
          // Untouched triangles stay whole.
          if (inside.length > 2) {
            put(out[gi]!, inside);
            next.push(...cut);
          } else next.push(poly);
        }
        left = next;
      }
    });
    for (const poly of left) put(rest, poly);
  }
  const build = (v: number[]): THREE.BufferGeometry => {
    const count = v.length / width;
    const o = new THREE.BufferGeometry();
    let at = 0;
    NAMES.forEach((name, k) => {
      const a = new Float32Array(count * sizes[k]!);
      for (let i = 0; i < count; i++) for (let e = 0; e < sizes[k]!; e++) a[i * sizes[k]! + e] = v[i * width + at + e]!;
      o.setAttribute(name, new THREE.BufferAttribute(a, sizes[k]!));
      at += sizes[k]!;
    });
    return o;
  };
  return { inside: out.map(build), rest: build(rest) };
}

/** What a door is behind its skin: its thickness, the lining, an armrest and pull, and the frame round its window. */
function inner(side: 1 | -1, rear: boolean, paint: string): GeoBuilder {
  const b = new GeoBuilder();
  const s = side;
  const span = rear ? DOOR.rear : DOOR.front;
  const card = '#4a4238';
  const dark = '#24252a';
  const edge = shadeHex(paint, 0.62);
  // In upright slices, so that the rear one follows the cut over the wheel.
  const cuts: Array<[number, number, number]> = rear
    ? [[span.from, 0.9, DOOR.low], [0.9, 1.02, 0.74], [1.02, 1.15, 0.86], [1.15, span.to, 0.94]]
    : [[span.from, span.to, DOOR.low]];
  for (const [z0, z1, y0] of cuts) {
    const [h, l] = [DOOR.belt - y0, z1 - z0];
    b.box(0.07, h - 0.012, l - (rear ? 0 : 0.012), s * 0.885, (y0 + DOOR.belt) / 2, (z0 + z1) / 2, edge);
    b.box(0.014, h - 0.06, l - (rear ? 0 : 0.05), s * 0.843, (y0 + DOOR.belt) / 2 + 0.008, (z0 + z1) / 2, dark);
  }
  const z1 = rear ? 0.99 : span.to;
  const mid = (span.from + z1) / 2;
  const long = z1 - span.from;
  b.rbox(0.02, 0.2, long * 0.78, s * 0.83, 1.02, mid, card, 0.008, 1);
  b.rbox(0.075, 0.045, long * 0.42, s * 0.8, 0.9, mid + long * 0.06, dark, 0.018, 2);
  b.rbox(0.016, 0.028, 0.1, s * 0.815, 1.09, span.from + 0.2, '#b8bcc0', 0.007, 1);
  if (!rear) b.rbox(0.05, 0.12, long * 0.5, s * 0.815, 0.66, mid, '#1b1b1e', 0.02, 1);
  // The sill under the window, and the frame.
  b.rbox(0.09, 0.05, (rear ? span.to : span.to) - span.from - 0.02, s * 0.872, DOOR.belt + 0.012, (span.from + span.to) / 2, dark, 0.02, 1);
  const at = (y: number, z: number): [number, number, number] => [s * (lean(y) - 0.018), y, z];
  const [b0, t0] = [DOOR.belt + 0.02, DOOR.top - 0.022];
  const start: Array<[number, number, number]> = rear
    ? [at(b0, span.from + 0.02), at(1.4, span.from + 0.03), at(t0, span.from + 0.05)]
    : [at(b0, pillar(b0) + 0.022), at(1.45, pillar(1.45) + 0.022), at(t0, pillar(t0) + 0.024)];
  b.tube([...start, at(t0, (start[2]![2] + span.to) / 2), at(t0, span.to - 0.025), at(1.45, span.to - 0.02), at(b0, span.to - 0.02)], 0.017, '#17181b', 0.03, 6);
  return b;
}

/** What the doors shut against: sills, pillars, the cover over the back wheels, the lining of the roof. */
function frame(paint: string): GeoBuilder {
  const b = new GeoBuilder();
  const edge = shadeHex(paint, 0.55);
  const trim = '#3a3834';
  for (const s of [-1, 1]) {
    b.box(0.13, 0.1, 1.86, s * 0.87, 0.51, 0.0, edge);
    b.box(0.1, 0.02, 1.8, s * 0.86, 0.567, 0.0, '#17171a');
    b.box(0.1, 0.62, 0.07, s * 0.87, 0.87, DOOR.front.from - 0.04, edge);
    b.box(0.075, 0.62, 0.075, s * 0.862, 0.87, DOOR.rear.from, edge);
    b.box(0.09, 0.24, 0.07, s * 0.865, 1.06, DOOR.rear.to + 0.04, edge);
    // Behind the back doors the lining runs on to the tail.
    b.box(0.014, 0.28, 0.55, s * 0.84, 1.04, 1.7, '#24252a');
    const at = (y: number, z: number): [number, number, number] => [s * (lean(y) - 0.045), y, z];
    b.tube([at(1.16, -0.95), at(1.45, -0.76), at(1.79, -0.5)], 0.032, trim, 0.05, 6);
    b.tube([at(1.16, DOOR.rear.from), at(1.79, DOOR.rear.from + 0.03)], 0.034, trim, 0, 6);
    b.tube([at(1.16, 1.46), at(1.79, 1.46)], 0.03, trim, 0, 6);
    b.tube([at(1.16, 1.88), at(1.79, 1.72)], 0.034, trim, 0, 6);
    // The wheel's housing, seen from the cabin.
    const pos: number[] = [];
    const [cz, cy, r] = [1.442, 0.42, 0.497];
    for (let i = 0; i < 9; i++) {
      const p = [i, i + 1].map((k) => { const a = Math.PI * (1 - k / 9); return [cy + Math.sin(a) * r, cz + Math.cos(a) * r] as const; });
      const [x0, x1] = [s * 0.6, s * 0.93];
      const q = [[x0, ...p[0]!], [x1, ...p[0]!], [x1, ...p[1]!], [x0, ...p[1]!]];
      for (const n of s > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) pos.push(...q[n]!);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    b.add(g, '#1b1c1f', 0, 0, 0);
  }
  return b;
}

/** The inside of the roof with its lamp, and pedals and mats on the floor. */
function furnish(): GeoBuilder {
  const b = new GeoBuilder();
  b.rbox(1.36, 0.03, 2.34, 0, 1.775, 0.72, '#8d877a', 0.012, 1);
  b.rbox(0.2, 0.02, 0.1, 0, 1.757, 0.1, '#fff3d6', 0.008, 1);
  for (const x of [-0.425, 0.425]) b.rbox(0.42, 0.015, 0.5, x, 0.482, -0.55, '#2a2722', 0.006, 1);
  for (const [x, w] of [[0.32, 0.06], [0.42, 0.06], [0.53, 0.04]] as const) b.rbox(w, 0.07, 0.015, x, 0.57, -0.86, '#5a5d62', 0.005, 1, -0.5);
  // The radio under the dashboard, whose handset hangs on its curly lead.
  b.rbox(0.24, 0.09, 0.1, 0, 1.0, -0.72, '#3f4a38', 0.01, 1);
  b.box(0.07, 0.04, 0.012, -0.05, 1.01, -0.668, '#ffb84a');
  b.rbox(0.045, 0.09, 0.03, 0.09, 0.99, -0.655, '#1b1b1e', 0.01, 1);
  for (const s of [-1, 1]) b.rbox(0.2, 0.05, 0.02, s * 0.36, 1.69, -0.33, '#7d776a', 0.01, 1, 0.5);
  return b;
}

/** Lights the cabin by its roof lamp, once and for good: it is drawn unlit. */
function lampLight(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const [p, n, c] = ['position', 'normal', 'color'].map((k) => g.getAttribute(k) as THREE.BufferAttribute);
  const lamps = [new THREE.Vector3(0, 1.74, 0.1), new THREE.Vector3(0, 1.5, -0.9)];
  const [q, m, d] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < p!.count; i++) {
    q.fromBufferAttribute(p!, i);
    m.fromBufferAttribute(n!, i);
    let k = 0.42 + 0.12 * m.y;
    lamps.forEach((l, j) => {
      d.copy(l).sub(q);
      const r = d.length();
      k += (Math.max(0, d.dot(m) / r) * (j ? 0.12 : 0.85)) / (0.35 + r * r);
    });
    // The lamp's own glass shines.
    if (q.y > 1.744 && q.y < 1.77 && Math.abs(q.x) < 0.11 && Math.abs(q.z - 0.1) < 0.06) k = 1.3;
    const warm = [1.06, 1, 0.86];
    c!.setXYZ(i, c!.getX(i) * k * warm[0]!, c!.getY(i) * k * warm[1]!, c!.getZ(i) * k * warm[2]!);
  }
  return g;
}

/** Joins two geometries that carry the same things. */
function join(a: THREE.BufferGeometry, b: THREE.BufferGeometry): THREE.BufferGeometry {
  const o = new THREE.BufferGeometry();
  for (const name of NAMES) {
    const [x, y] = [a.getAttribute(name) as THREE.BufferAttribute, b.getAttribute(name) as THREE.BufferAttribute | undefined];
    const all = new Float32Array(x.array.length + b.getAttribute('position').count * x.itemSize);
    all.set(x.array as Float32Array);
    if (y) all.set(y.array as Float32Array, x.array.length);
    o.setAttribute(name, new THREE.BufferAttribute(all, x.itemSize));
  }
  a.dispose();
  b.dispose();
  return o;
}

const kept = new Map<string, OpenRide>();

/** Raj's SUV in a colour, taken apart; the last one is kept, and shared by every place it is parked in. */
export function openRide(paint: string): OpenRide {
  const had = kept.get(paint);
  if (had) return had;
  const car = captureCabin(() => playerVehicleGeo('rig', paint));
  const which = ([1, -1] as const).flatMap((side) => [false, true].map((rear) => ({ side, rear })));
  const cells = [...which.map((w) => cellsOf(w.side, w.rear)), [bonnetCell]];
  const body = carve(car.body, cells);
  const glass = carve(car.glass, cells);
  car.body.dispose();
  car.glass.dispose();
  const doors = which.map(({ side, rear }, i): Door => {
    const hinge = new THREE.Vector3(side * HINGE_X, 0, rear ? DOOR.rear.from : DOOR.front.from);
    const home = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.translate(-hinge.x, 0, -hinge.z);
    return { side, rear, hinge, body: home(join(body.inside[i]!, inner(side, rear, paint).build())), glass: home(glass.inside[i]!) };
  });
  const ride = { shell: join(body.rest, frame(paint).build()), glass: glass.rest, cabin: lampLight(join(car.cabin, furnish().build())), doors, bonnet: join(body.inside[4]!, lidLining(paint).build()).translate(0, -BONNET.y, -BONNET.hinge), bay: engineBay().build() };
  kept.clear();
  kept.set(paint, ride);
  return ride;
}

/** A kaali-peeli's bonnet, in the taxi's own frame: hinge line, front edge, half its width, and the least height of its skin. */
const TAXI = { hinge: -1.0, front: -1.86, half: 0.56, low: 0.8, y: 0.93, lid: 1.05 } as const;
let taxi: THREE.BufferGeometry | null = null;

/** Raj's kaali-peeli with its bonnet propped open and the battery not in it: that one is carried off (footTasks3d.ts). Nose to -z. */
export function openTaxi(): THREE.BufferGeometry {
  if (taxi) return taxi;
  const whole = new GeoBuilder();
  kaaliPeeli(whole, 0, 0, -1);
  const car = whole.build();
  const { hinge, front, half, low, y, lid } = TAXI;
  const cut = carve(car.index ? car.toNonIndexed() : car, [[[[1, 0, 0, -half], [-1, 0, 0, -half], [0, 0, 1, front], [0, 0, -1, -hinge], [0, 1, 0, low]]]]);
  const b = new GeoBuilder();
  b.addBuilt(cut.rest, new THREE.Matrix4());
  const up = new THREE.Matrix4().makeTranslation(0, y, hinge).multiply(new THREE.Matrix4().makeRotationX(lid)).multiply(new THREE.Matrix4().makeTranslation(0, -y, -hinge));
  b.addBuilt(cut.inside[0]!, up);
  const lining = new GeoBuilder();
  const mid = (front + hinge) / 2;
  lining.box(half * 2 - 0.02, 0.012, hinge - front - 0.03, 0, 0.862, mid, '#101012');
  for (const x of [-0.3, 0, 0.3]) lining.box(0.06, 0.03, hinge - front - 0.12, x, 0.85, mid, '#1c1c1f');
  b.addBuilt(lining.build(), up);
  // The same engine as every car of its age, made to fit.
  const [w, l] = [half / BONNET.half, (hinge - front) / (BONNET.hinge - BONNET.front)];
  b.addBuilt(engineBay(false).build(), new THREE.Matrix4().makeTranslation(0, -0.31, hinge - BONNET.hinge * l).multiply(new THREE.Matrix4().makeScale(w, 1, l)));
  taxi = b.build();
  return taxi;
}
