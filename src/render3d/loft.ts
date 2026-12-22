import * as THREE from 'three';

/**
 * Smooth car shells.
 *
 * The old cars were side profiles pushed out sideways: slab sides, a flat roof and a box nose,
 * faceted at every bevel. Here a body is a surface S(θ, v): at each height v it is a rounded
 * rectangle in plan (a superellipse, so the corners round off the way pressed steel does), whose
 * length, width and height follow the car's profile. Stacking those rings gives one closed shell
 * with smooth normals: a nose that rounds in plan and over the top, a windscreen that wraps into
 * the pillars, sides that lean in toward the roof (tumblehome).
 *
 * Glass is cut from the same surface: a patch of it over the window's span, lifted a few
 * millimetres along the normal, so the panes sit flush in the body instead of being boxes on it.
 *
 * Local frame: x along the car (front at +x), y up, z across. shapedCar turns it into place.
 */
/** Plan squareness of the glasshouse: tight enough that the windscreen meets the pillars at a corner. */
const CABIN_N = 6;

export type Surface = (theta: number, v: number, out: THREE.Vector3) => THREE.Vector3;

/** Superellipse in plan: unit circle point at angle θ squared off by exponent n. */
export function squircle(theta: number, n: number): [number, number] {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  return [Math.sign(c) * Math.abs(c) ** (2 / n), Math.sign(s) * Math.abs(s) ** (2 / n)];
}

/** The angle at which a squircle of exponent n reaches fraction `f` (0 to 1) of its half-length. */
export function thetaAt(f: number, n: number): number {
  return Math.acos(Math.min(1, Math.max(0, f)) ** (n / 2));
}

/**
 * A grid over S for θ in [t0, t1] and v in [v0, v1], with smooth normals. `wrap` closes the θ seam
 * (a full ring); `lift` pushes every point that far along its normal (glass over a body). `capTop`
 * closes a full ring at v1 with a fan to its centre.
 */
export function grid(
  S: Surface, t0: number, t1: number, v0: number, v1: number, nt: number, nv: number,
  opts: { wrap?: boolean; lift?: number; capTop?: boolean; capBottom?: boolean } = {},
): THREE.BufferGeometry {
  const wrap = !!opts.wrap;
  const cols = wrap ? nt : nt + 1;
  const pos: number[] = [];
  const p = new THREE.Vector3();
  for (let j = 0; j <= nv; j++) {
    const v = v0 + ((v1 - v0) * j) / nv;
    for (let i = 0; i < cols; i++) {
      const t = t0 + ((t1 - t0) * i) / nt;
      S(t, v, p);
      pos.push(p.x, p.y, p.z);
    }
  }
  const idx: number[] = [];
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nt; i++) {
      const a = j * cols + i;
      const b = j * cols + ((i + 1) % cols);
      const c = (j + 1) * cols + i;
      const d = (j + 1) * cols + ((i + 1) % cols);
      // Counter-clockwise seen from outside for θ running anticlockwise seen from above.
      idx.push(a, c, b, b, c, d);
    }
  }
  const cap = (row: number, up: boolean): void => {
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let i = 0; i < cols; i++) {
      cx += pos[(row * cols + i) * 3]!;
      cy += pos[(row * cols + i) * 3 + 1]!;
      cz += pos[(row * cols + i) * 3 + 2]!;
    }
    const centre = pos.length / 3;
    pos.push(cx / cols, cy / cols, cz / cols);
    for (let i = 0; i < nt; i++) {
      const a = row * cols + i;
      const b = row * cols + ((i + 1) % cols);
      if (up) idx.push(a, b, centre);
      else idx.push(a, centre, b);
    }
  };
  if (wrap && opts.capTop) cap(nv, true);
  if (wrap && opts.capBottom) cap(0, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (opts.lift) {
    const P = g.getAttribute('position') as THREE.BufferAttribute;
    const N = g.getAttribute('normal') as THREE.BufferAttribute;
    for (let i = 0; i < P.count; i++) {
      P.setXYZ(i, P.getX(i) + N.getX(i) * opts.lift, P.getY(i) + N.getY(i) * opts.lift, P.getZ(i) + N.getZ(i) * opts.lift);
    }
  }
  return g;
}

/** What a lofted car needs to know about its shape. Lengths in metres, x from the car's centre. */
export interface LoftShape {
  /** Half length and half width of the lower body. */
  halfL: number;
  halfW: number;
  base: number;
  belt: number;
  roof: number;
  /** Where the bonnet starts (the base of the windscreen) and the boot ends, along x. */
  hoodEnd: number;
  bootEnd: number;
  /** Base and top of the glasshouse along x (front and rear), and its rakes. */
  gFront: number;
  gRear: number;
  rakeF: number;
  rakeR: number;
  /** How far the bonnet and boot drop toward the nose and tail. */
  hoodDrop: number;
  bootDrop: number;
  /** How far the sides lean in by the roof, as a share of the width (0.12 unless given). */
  lean?: number;
}

/** Height of the top of the lower body at x: flat along the doors, falling over bonnet and boot. */
export function beltAt(s: LoftShape, x: number): number {
  if (x > s.hoodEnd) {
    const t = Math.min(1, (x - s.hoodEnd) / Math.max(0.05, s.halfL - s.hoodEnd));
    return s.belt + 0.02 - s.hoodDrop * (0.35 * t + 0.65 * t ** 3);
  }
  if (x < s.bootEnd) {
    const t = Math.min(1, (s.bootEnd - x) / Math.max(0.05, s.bootEnd + s.halfL));
    return s.belt + 0.02 - s.bootDrop * (0.3 * t + 0.7 * t ** 3);
  }
  return s.belt + 0.02;
}

/**
 * The lower body: plan exponent 8 (corners round in the last 15 cm), sides close to upright for
 * most of their height (so lamps, handles and trim sit on them), rounding over at the shoulder and
 * tucking under at the sill.
 */
export function bodySurface(s: LoftShape): Surface {
  return (theta, v, out) => {
    // v: 0 under the sill, 1 on the top centre line. The section is a squircle in (width, height).
    const phi = -Math.PI / 2 + Math.PI * v;
    const sp = Math.sin(phi);
    const cp = Math.cos(phi);
    const top = sp > 0;
    const m = top ? 5 : 9;
    const hf = (1 + Math.sign(sp) * Math.abs(sp) ** (2 / m)) / 2;
    const wf = Math.abs(cp) ** (2 / m);
    const [px, pz] = squircle(theta, 8);
    // Length shrinks a touch with height, so the nose and tail lean back as they rise.
    const lenK = 0.985 + 0.015 * wf;
    const x = px * s.halfL * lenK;
    const z = pz * s.halfW * wf;
    const y = s.base + hf * (beltAt(s, x) - s.base);
    return out.set(x, y, z);
  };
}

/** Where the roof's rounded edge begins, in the cabin's v, and in its height. */
export const ROOF_V = 0.82;
const ROOF_H = 0.9;

/**
 * The glasshouse: raked at both ends, leaning in toward the roof. v runs up the sides evenly to
 * ROOF_V (where the windows end), then over the rounded roof edge to the centre of the roof.
 */
export function cabinSurface(s: LoftShape): Surface {
  const bw = s.halfW - 0.03;
  const inward = s.lean ?? 0.12;
  return (theta, v, out) => {
    let hf: number;
    let wf: number;
    if (v <= ROOF_V) {
      hf = (v / ROOF_V) * ROOF_H;
      wf = 1;
    } else {
      const phi = ((v - ROOF_V) / (1 - ROOF_V)) * (Math.PI / 2);
      hf = ROOF_H + (1 - ROOF_H) * Math.sin(phi);
      wf = Math.cos(phi) ** 0.45;
    }
    const x0 = s.gRear + s.rakeR * hf;
    const x1 = s.gFront - s.rakeF * hf;
    const cx = (x0 + x1) / 2;
    const a = (x1 - x0) / 2;
    const [px, pz] = squircle(theta, CABIN_N);
    const lean = 1 - inward * hf;
    const x = cx + px * a * wf;
    const z = pz * bw * lean * wf;
    const y = s.belt + 0.01 + hf * (s.roof - s.belt - 0.01);
    return out.set(x, y, z);
  };
}

/** θ ranges of the windows on a cabin of this shape (for the patches of glass), on the +z side. */
export function windowSpans(s: LoftShape): { screen: number; rear: number; sideF: [number, number]; sideR: [number, number] } {
  const n = CABIN_N;
  // The cabin's half length at mid height: pillars are a fixed width in metres, so a share of it.
  const a = Math.max(0.4, ((s.gFront - s.rakeF * 0.5) - (s.gRear + s.rakeR * 0.5)) / 2);
  const acrossAt = (f: number): number => Math.asin(Math.min(1, f ** (n / 2)));
  return {
    // Windscreen and rear screen: out to 88% / 84% of the cabin's half width.
    screen: acrossAt(0.88),
    rear: acrossAt(0.84),
    // Side windows: from behind the A pillar to the B pillar, and from there to the C pillar.
    // The B pillar is about 9 cm wide, just ahead of the middle.
    sideF: [thetaAt(1 - 0.12 / a, n), thetaAt(0.0 + 0.1 / a, n)],
    sideR: [Math.PI - thetaAt(0.0 + 0.01 / a, n), Math.PI - thetaAt(1 - 0.17 / a, n)],
  };
}

/**
 * A box with rounded edges as one smooth shell: a superellipse in plan (exponent n) swept up a
 * superellipse section (exponent m), so vertical and top edges round like pressed panels.
 * Centred on the origin, `halfL` along x, `halfW` along z, `halfH` up and down.
 */
export function boxSurface(halfL: number, halfW: number, halfH: number, n: number, m: number): Surface {
  return (theta, v, out) => {
    const phi = -Math.PI / 2 + Math.PI * v;
    const sp = Math.sin(phi);
    const cp = Math.cos(phi);
    const hf = Math.sign(sp) * Math.abs(sp) ** (2 / m);
    const wf = Math.abs(cp) ** (2 / m);
    const [px, pz] = squircle(theta, n);
    return out.set(px * halfL * wf, hf * halfH, pz * halfW * wf);
  };
}

/** Superellipse exponent for a corner of radius r on a side of half size h. */
export function exponentFor(r: number, h: number): number {
  return Math.min(16, Math.max(2.6, (2.2 * h) / Math.max(0.01, r)));
}

/** One slice of a hull: where along z, half width, bottom and top height. */
export type Station = readonly [z: number, halfW: number, lo: number, hi: number];

/** The slice a share `t` of the way from slice `i` to the next: Catmull-Rom through them all. */
function sliceBetween(stations: readonly Station[], i: number, t: number): Station {
  const last = stations.length - 1;
  const s = (j: number, k: number): number => stations[Math.max(0, Math.min(last, j))]![k]!;
  const at = (k: number): number => {
    const [a, b, c, d] = [s(i - 1, k), s(i, k), s(i + 1, k), s(i + 2, k)];
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  };
  return [at(0), at(1), at(2), at(3)];
}

/** The slice of a hull at `z` (its slices run in order of z), or null beyond its ends. */
export function sliceAt(stations: readonly Station[], z: number): Station | null {
  for (let i = 0; i + 1 < stations.length; i++) {
    if (z < stations[i]![0] || z > stations[i + 1]![0]) continue;
    let [lo, hi] = [0, 1];
    for (let k = 0; k < 16; k++) {
      const t = (lo + hi) / 2;
      if (sliceBetween(stations, i, t)[0] < z) lo = t;
      else hi = t;
    }
    return sliceBetween(stations, i, (lo + hi) / 2);
  }
  return null;
}

/**
 * A closed shell drawn through slices along z (a fuel tank, a scooter's tail, a fairing): each slice
 * is a superellipse of exponent `n` (2 round, higher squarer), and the shell runs through them in one
 * smooth curve, closing to a point at both ends.
 */
export function hull(stations: readonly Station[], n = 2.6, sides = 14, per = 3): THREE.BufferGeometry {
  const pos: number[] = [];
  const rows: Station[] = [];
  const last = stations.length - 1;
  for (let i = 0; i < last; i++) for (let q = 0; q < per; q++) rows.push(sliceBetween(stations, i, q / per));
  rows.push(stations[last]!);
  for (const [z, w, lo, hi] of rows) {
    for (let k = 0; k < sides; k++) {
      const [cx, cy] = squircle((k / sides) * Math.PI * 2, n);
      pos.push(cx * w, (lo + hi) / 2 + (cy * (hi - lo)) / 2, z);
    }
  }
  const idx: number[] = [];
  for (let j = 0; j + 1 < rows.length; j++) {
    for (let k = 0; k < sides; k++) {
      const a = j * sides + k;
      const b = j * sides + ((k + 1) % sides);
      idx.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  const cap = (j: number, front: boolean): void => {
    const [z, , lo, hi] = rows[j]!;
    const c = pos.length / 3;
    pos.push(0, (lo + hi) / 2, z);
    for (let k = 0; k < sides; k++) {
      const a = j * sides + k;
      const b = j * sides + ((k + 1) % sides);
      if (front) idx.push(c, b, a);
      else idx.push(c, a, b);
    }
  };
  cap(0, true);
  cap(rows.length - 1, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A round opening in the side of a shell: a wheel arch. */
export interface Opening {
  x: number;
  y: number;
  r: number;
}

/** A corner being cut: position, then normal. */
type Corner = readonly number[];

/** Splits a polygon by the sign of `f`: [where f >= 0, where f < 0]. */
function split(poly: Corner[], f: (v: Corner) => number): [Corner[], Corner[]] {
  const a: Corner[] = [];
  const b: Corner[] = [];
  poly.forEach((v, i) => {
    const w = poly[(i + 1) % poly.length]!;
    const [fv, fw] = [f(v), f(w)];
    (fv >= 0 ? a : b).push(v);
    if (fv >= 0 !== fw >= 0) {
      const t = fv / (fv - fw);
      const c = v.map((q, k) => q + (w[k]! - q) * t);
      a.push(c);
      b.push(c);
    }
  });
  return [a, b];
}

/** Runs every triangle of a shell through `cut`, which hands back the pieces to keep. */
function carve(geo: THREE.BufferGeometry, cut: (tri: Corner[], keep: (poly: Corner[]) => void) => void): THREE.BufferGeometry {
  const src = geo.index ? geo.toNonIndexed() : geo;
  const P = src.getAttribute('position');
  const N = src.getAttribute('normal');
  const pos: number[] = [];
  const nor: number[] = [];
  const keep = (poly: Corner[]): void => {
    for (let i = 1; i + 1 < poly.length; i++) for (const v of [poly[0]!, poly[i]!, poly[i + 1]!]) {
      pos.push(v[0]!, v[1]!, v[2]!);
      nor.push(v[3]!, v[4]!, v[5]!);
    }
  };
  for (let i = 0; i < P.count; i += 3) cut([0, 1, 2].map((k) => [P.getX(i + k), P.getY(i + k), P.getZ(i + k), N.getX(i + k), N.getY(i + k), N.getZ(i + k)]), keep);
  if (src !== geo) src.dispose();
  geo.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

/**
 * Cuts wheel arches out of a car shell (x along, y up, z across). Everything further out than
 * `depth` from the middle and inside a circle goes, cut cleanly along the circle, so the wheel
 * stands in a real hole instead of in front of a dark patch. `sides` is how round the circle is.
 */
export function cutArches(geo: THREE.BufferGeometry, holes: readonly Opening[], depth: number, sides = 36): THREE.BufferGeometry {
  return carve(geo, (tri, keep) => {
    let rest = tri;
    const hole = holes.find((h) => Math.min(...rest.map((v) => v[0]!)) < h.x + h.r && Math.max(...rest.map((v) => v[0]!)) > h.x - h.r && Math.min(...rest.map((v) => v[1]!)) < h.y + h.r);
    if (!hole || rest.every((v) => Math.abs(v[2]!) < depth)) {
      keep(rest);
      return;
    }
    // The part near the middle of the car stays; the rest is carved one side of the circle at a time.
    for (const s of [1, -1]) {
      const [outer, inner] = split(rest, (v) => v[2]! * s - depth);
      rest = inner;
      let left = outer;
      for (let k = 0; k < sides && left.length > 2; k++) {
        const a = ((k + 0.5) / sides) * Math.PI * 2;
        const [c, q] = [Math.cos(a), Math.sin(a)];
        const [out, within] = split(left, (v) => (v[0]! - hole.x) * c + (v[1]! - hole.y) * q - hole.r * Math.cos(Math.PI / sides));
        keep(out);
        left = within;
      }
    }
    keep(rest);
  });
}

/** A square opening in the top of a shell: from `x0` to `x1` along it, `halfZ` either side, above `y`. */
export interface Hatch {
  x0: number;
  x1: number;
  halfZ: number;
  y: number;
}

/** Opens the top of a car shell, so there is a real cabin below the windows and not a lid. */
export function cutDeck(geo: THREE.BufferGeometry, h: Hatch): THREE.BufferGeometry {
  const sides: Array<(v: Corner) => number> = [(v) => h.x0 - v[0]!, (v) => v[0]! - h.x1, (v) => v[2]! - h.halfZ, (v) => -h.halfZ - v[2]!];
  return carve(geo, (tri, keep) => {
    let left = tri;
    if (tri.every((v) => v[1]! > h.y)) {
      for (const f of sides) {
        const [out, within] = split(left, f);
        keep(out);
        left = within;
      }
    } else keep(left);
  });
}

/** The inside of an arch on side `s`: a dark tunnel from the skin at `out` in to a wall at `depth`, down to height `floor`. */
export function archWell(h: Opening, depth: number, out: number, s: number, floor: number, seg = 16): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const from = Math.asin(Math.max(-0.9, Math.min(0.9, (floor - h.y) / h.r)));
  const at = (k: number): [number, number] => {
    const a = from + (k / seg) * (Math.PI - 2 * from);
    return [Math.cos(a), Math.sin(a)];
  };
  for (let k = 0; k < seg; k++) {
    const [c0, s0] = at(k);
    const [c1, s1] = at(k + 1);
    const p = (c: number, q: number, z: number): number[] => [h.x + c * h.r, h.y + q * h.r, z * s];
    const [a, b, c, d] = [p(c0, s0, out), p(c1, s1, out), p(c1, s1, depth), p(c0, s0, depth)];
    const mid = [h.x, h.y, depth * s];
    for (const [t, n] of [[[a, b, c], null], [[a, c, d], null], [[mid, d, c], [0, 0, s]]] as Array<[number[][], number[] | null]>) {
      for (const v of s > 0 ? t : [t[0]!, t[2]!, t[1]!]) {
        pos.push(...v);
        nor.push(...(n ?? [(h.x - v[0]!) / h.r, (h.y - v[1]!) / h.r, 0]));
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
