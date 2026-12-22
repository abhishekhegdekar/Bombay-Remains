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

/**
 * A closed shell drawn through slices along z (a fuel tank, a scooter's tail, a fairing): each slice
 * is a superellipse of exponent `n` (2 round, higher squarer), and the shell runs through them in one
 * smooth curve, closing to a point at both ends.
 */
export function hull(stations: readonly Station[], n = 2.6, sides = 14, per = 3): THREE.BufferGeometry {
  const pos: number[] = [];
  const rows: Station[] = [];
  const last = stations.length - 1;
  const s = (i: number, k: number): number => stations[Math.max(0, Math.min(last, i))]![k]!;
  for (let i = 0; i < last; i++) {
    for (let q = 0; q < per; q++) {
      const t = q / per;
      rows.push([0, 1, 2, 3].map((k) => {
        // Catmull-Rom through the slices.
        const [a, b, c, d] = [s(i - 1, k), s(i, k), s(i + 1, k), s(i + 2, k)];
        return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      }) as unknown as Station);
    }
  }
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
