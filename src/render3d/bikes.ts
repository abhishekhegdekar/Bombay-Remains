import * as THREE from 'three';
import { GeoBuilder } from './geo';
import { hull as fullHull, sliceAt, type Station } from './loft';
import { disc, LAMP_COLOUR, lampInto, panel, type Face, type Lamp } from './panels';
import { richWheel } from './wheels';

/**
 * Two-wheelers, nose to -z, wheels on y = 0: a step-through scooter, a commuter bike and a faired
 * sports bike. Bodywork is smooth hulls drawn through slices (loft.ts), frames and bars are bent
 * tube, and lamps are glass let into the shells. The same three stand parked, ride in traffic and
 * carry the player.
 */
const CHROME = '#c2c7ce';
const DARK = '#232428';
const SEAT = '#1b1716';
const METAL = '#8a8e96';
const ENGINE = '#3a3c42';

const shadeK = (hex: string, k: number): string => `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;

/** A shell through slices, with fewer sides when it is one of a row parked by the road. */
function hull(st: readonly Station[], n?: number, sides = 20, per = 4): THREE.BufferGeometry {
  const t = GeoBuilder.thin;
  // Low graphics: the same shape with fewer sides.
  if (!t && !GeoBuilder.leafFine) return fullHull(st, n, Math.min(sides, 14), Math.min(per, 2));
  return fullHull(st, n, t === 2 ? 6 : t ? 8 : sides, t ? (t === 1 && st.length < 5 ? 2 : 1) : per);
}

/**
 * The outside of a hull as faces to lay parts on, so a lamp follows the nose it sits in. `end` looks
 * at it from the front (-1) or the back (1): across, height. `flank` from a side: along, height.
 */
function skinOf(st: readonly Station[], n: number): { end: (dir: -1 | 1) => Face; flank: (s: number) => Face } {
  const z0 = st[0]![0];
  const z1 = st[st.length - 1]![0];
  const width = (z: number, y: number): number => {
    const q = sliceAt(st, z);
    if (!q) return 0;
    const [, w, lo, hi] = q;
    const k = Math.abs((2 * y - lo - hi) / Math.max(1e-6, hi - lo));
    return k >= 1 ? 0 : w * (1 - k ** n) ** (1 / n);
  };
  const face = (point: (p: number, y: number, v: THREE.Vector3) => void, out0: THREE.Vector3): Face => {
    const [a, b, c, d] = [0, 0, 0, 0].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
    return (p, y, v, out) => {
      point(p, y, v);
      point(p - 0.008, y, a);
      point(p + 0.008, y, b);
      point(p, y - 0.008, c);
      point(p, y + 0.008, d);
      out.copy(b.sub(a)).cross(d.sub(c)).normalize();
      if (out.dot(out0) < 0) out.negate();
    };
  };
  return {
    end: (dir) => face((x, y, v) => {
      // Walk in from that end until the slice is wide enough to reach x.
      const from = dir < 0 ? z0 : z1;
      const step = ((z1 - z0) / 90) * -dir;
      let z = from;
      for (let i = 0; i < 90 && width(z, y) < Math.abs(x); i++) z += step;
      let [out, inn] = [z - step, z];
      for (let i = 0; i < 12; i++) {
        const m = (out + inn) / 2;
        if (width(m, y) < Math.abs(x)) out = m;
        else inn = m;
      }
      v.set(x, y, z === from ? from : inn);
    }, new THREE.Vector3(0, 0, dir)),
    flank: (s) => face((z, y, v) => v.set(s * width(z, y), y, z), new THREE.Vector3(s, 0, 0)),
  };
}

/**
 * A mudguard: an arc of `r` about the axle at (wheelY, z), from `a0` to `a1` (0 = straight up, + =
 * back), arched across its half width `w` with sides `skirt` deep. Closed underneath, so its thickness shows.
 */
function guard(g: GeoBuilder, r: number, wheelY: number, z: number, w: number, a0: number, a1: number, colour: string, skirt = 0.035): void {
  const n = GeoBuilder.thin ? 6 : 16;
  const m = GeoBuilder.thin === 2 ? 2 : GeoBuilder.thin ? 4 : 8;
  const sheet = (shrink: number, side: 1 | -1): void => {
    const pos: number[] = [];
    const nor: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      for (let k = 0; k <= m; k++) {
        const t = -Math.PI / 2 + (Math.PI * k) / m;
        // Squarer than a half circle: flat on top, sides that hang down.
        const [u, h] = [Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** 0.7, Math.cos(t) ** 0.6];
        const q = r - skirt + skirt * h - shrink;
        pos.push(u * (w - shrink), wheelY + Math.cos(a) * q, z + Math.sin(a) * q);
        const up = Math.cos(t) + 0.15;
        const l = Math.hypot(Math.sin(t), up) * side;
        nor.push(Math.sin(t) / l, (Math.cos(a) * up) / l, (Math.sin(a) * up) / l);
      }
    }
    for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) {
      const p = i * (m + 1) + k;
      if (side > 0) idx.push(p, p + m + 1, p + 1, p + 1, p + m + 1, p + m + 2);
      else idx.push(p, p + 1, p + m + 1, p + 1, p + m + 2, p + m + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setIndex(idx);
    g.add(geo, side > 0 ? colour : DARK, 0, 0, 0);
  };
  sheet(0, 1);
  if (!GeoBuilder.thin) sheet(0.004, -1);
}

/** A coil-over shock from `a` (the axle end) to `b`. */
function shock(g: GeoBuilder, a: readonly [number, number, number], b: readonly [number, number, number], colour: string): void {
  if (GeoBuilder.thin) {
    g.tube([a, b], 0.026, colour, 0, 6);
    return;
  }
  const [A, B] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  const at = (t: number): [number, number, number] => A.clone().lerp(B, t).toArray();
  g.tube([a, b], 0.011, CHROME, 0, 7);
  g.tube([at(0.02), at(0.34)], 0.021, DARK, 0, 10);
  for (const t of [0.3, 0.9]) g.tube([at(t), at(t + 0.025)], 0.034, METAL, 0, 12);
  const dir = B.clone().sub(A).normalize();
  const u = new THREE.Vector3(1, 0, 0).cross(dir).normalize();
  const v = dir.clone().cross(u);
  const turns = GeoBuilder.leafFine ? 6 : 4;
  const pts = Array.from({ length: turns * 8 + 1 }, (_, i) => {
    const w = (i / 8) * Math.PI * 2;
    return A.clone().lerp(B, 0.32 + (0.58 * i) / (turns * 8)).addScaledVector(u, Math.cos(w) * 0.028).addScaledVector(v, Math.sin(w) * 0.028);
  });
  g.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), turns * 8, 0.0055, 3), colour, 0, 0, 0);
}

const lit = (g: GeoBuilder, lamp: Lamp, geo: THREE.BufferGeometry, x: number, y: number, z: number): void => lampInto(g, lamp).add(geo, LAMP_COLOUR[lamp], x, y, z);
const ball = (rx: number, ry: number, rz: number, seg = 10): THREE.BufferGeometry => {
  const n = GeoBuilder.thin === 2 ? 6 : GeoBuilder.thin ? Math.min(seg, 8) : seg;
  return new THREE.SphereGeometry(1, n, GeoBuilder.thin ? Math.max(4, n >> 1) : Math.max(5, seg - 3)).scale(rx, ry, rz);
};

/** Blinkers on short stalks either side at (y, z). */
function blinkers(g: GeoBuilder, x: number, y: number, z: number): void {
  for (const s of [-1, 1]) {
    g.tube([[s * x * 0.4, y, z], [s * x, y, z]], 0.008, DARK, 0, 5);
    lit(g, s < 0 ? 'left' : 'right', ball(0.032, 0.022, 0.026, 8), s * (x + 0.015), y, z);
  }
}

/** Round mirrors on bent stalks, clamped to whatever is at (±x, y, z). */
function mirrors(g: GeoBuilder, x: number, y: number, z: number): void {
  for (const s of [-1, 1]) {
    if (!GeoBuilder.thin) g.add(ball(0.02, 0.02, 0.02, 9), DARK, s * x, y, z);
    g.tube([[s * x, y - 0.005, z], [s * (x + 0.02), y + 0.1, z - 0.012], [s * (x + 0.075), y + 0.16, z - 0.004]], 0.0085, DARK, 0.05, 7);
    g.add(ball(0.062, 0.043, 0.022, 16), DARK, s * (x + 0.095), y + 0.175, z);
    g.add(new THREE.CircleGeometry(1, GeoBuilder.thin ? 8 : 18).scale(0.053, 0.035, 1), '#8fa4b6', s * (x + 0.095), y + 0.175, z + 0.0225);
  }
}

/** Handlebar with rubber grips and brake levers. */
function bars(g: GeoBuilder, half: number, y: number, z: number, back: number, drop = 0): void {
  g.tube([[-half, y - drop, z + back], [-half * 0.55, y, z], [half * 0.55, y, z], [half, y - drop, z + back]], 0.013, DARK, 0.1, 6);
  for (const s of [-1, 1]) {
    g.tube([[s * half * 0.72, y - drop * 0.4, z + back * 0.45], [s * (half + 0.015), y - drop, z + back * 1.05]], 0.021, '#141416', 0, 7);
    g.tube([[s * half * 0.6, y + 0.005, z - 0.02], [s * half * 0.98, y - drop, z + back - 0.055]], 0.006, CHROME, 0, 4);
  }
}

function numberPlate(g: GeoBuilder, y: number, z: number, colour: string, tilt = 0): void {
  g.rbox(0.21, 0.12, 0.012, 0, y, z, colour, 0.005, 1, tilt);
  if (!GeoBuilder.thin) for (let i = 0; i < 4; i++) for (const dy of [-0.025, 0.025]) g.box(0.022, 0.032, 0.004, -0.06 + i * 0.04, y + dy, z + 0.007, '#22252b', tilt);
}

/**
 * The front of a scooter in one pressing: the leg shield, rolled back at its edges, curving at its
 * foot into the floorboard. Painted outside, a darker shade inside, with a rubber beading round it.
 */
function legShield(g: GeoBuilder, colour: string, inner: string): void {
  // Down the middle: height, place along, half width, how far the edges roll back.
  const line: ReadonlyArray<readonly [number, number, number, number]> = [
    [1.0, -0.475, 0.085, 0.02], [0.975, -0.485, 0.13, 0.035], [0.9, -0.497, 0.18, 0.06], [0.74, -0.51, 0.208, 0.075], [0.56, -0.516, 0.208, 0.07],
    [0.43, -0.505, 0.198, 0.05], [0.36, -0.465, 0.192, 0.025], [0.33, -0.395, 0.19, 0.006], [0.325, -0.2, 0.19, 0], [0.325, 0.02, 0.18, 0],
  ];
  const m = GeoBuilder.thin ? 4 : 12;
  const at = (j: number, u: number, off: number): THREE.Vector3 => {
    const [y, z, w, roll] = line[j]!;
    const [y0, z0] = line[Math.max(0, j - 1)]!;
    const [y1, z1] = line[Math.min(line.length - 1, j + 1)]!;
    const l = Math.hypot(y1 - y0, z1 - z0);
    // Square to the line, forward and down: that is the painted side.
    const [ny, nz] = [-(z1 - z0) / l, (y1 - y0) / l];
    const back = -roll * Math.abs(u) ** 2.4 + off;
    return new THREE.Vector3(u * w, y + ny * back, z + nz * back);
  };
  const sheet = (off: number, out: 1 | -1, c: string): void => {
    const pos: number[] = [];
    const idx: number[] = [];
    line.forEach((_, j) => {
      for (let k = 0; k <= m; k++) pos.push(...at(j, -1 + (2 * k) / m, off).toArray());
    });
    for (let j = 0; j + 1 < line.length; j++) for (let k = 0; k < m; k++) {
      const p = j * (m + 1) + k;
      if (out > 0) idx.push(p, p + 1, p + m + 1, p + 1, p + m + 2, p + m + 1);
      else idx.push(p, p + m + 1, p + 1, p + 1, p + m + 1, p + m + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    g.add(geo, c, 0, 0, 0);
  };
  sheet(0.007, 1, colour);
  sheet(-0.007, -1, inner);
  const edge = (s: number): Array<[number, number, number]> => line.map((_, j) => at(j, s, 0).toArray());
  if (!GeoBuilder.thin) g.tube([...edge(-1).reverse(), ...edge(1)], 0.0115, '#d9d6cc', 0.03, 6);
}

/** A step-through scooter in the old Indian style: rolled leg shield, side cowls over a small wheel. */
export function scooterBody(g: GeoBuilder, colour: string, plateColour = '#f4f0e6'): void {
  const deep = shadeK(colour, 0.8);
  const fine = !GeoBuilder.thin;
  for (const z of [-0.62, 0.56]) richWheel(g, 0, 0.23, z, 0.23, 0.1, { style: 'pressed', rim: '#e9e4d6', rimShare: 0.62, whitewall: true });
  legShield(g, colour, deep);
  // Rubber strips along the floor.
  g.rbox(0.33, 0.012, 0.36, 0, 0.338, -0.17, '#26272b', 0.005, 1);
  if (fine) for (let i = -3; i <= 3; i++) g.rbox(0.014, 0.01, 0.34, i * 0.045, 0.348, -0.17, '#3b3c41', 0.004, 1);
  // The body: a spine under the seat running back to the tail lamp, and a cowl bulging out each side.
  const spine: Station[] = [[-0.06, 0.1, 0.31, 0.62], [0.0, 0.135, 0.315, 0.74], [0.16, 0.15, 0.4, 0.785], [0.45, 0.14, 0.5, 0.79], [0.72, 0.105, 0.5, 0.775], [0.86, 0.07, 0.52, 0.735], [0.9, 0.045, 0.56, 0.7]];
  g.add(hull(spine, 3), colour, 0, 0, 0);
  const cowl: Station[] = [[0.08, 0.02, 0.4, 0.58], [0.15, 0.062, 0.32, 0.67], [0.32, 0.09, 0.27, 0.72], [0.54, 0.094, 0.265, 0.725], [0.72, 0.076, 0.31, 0.7], [0.83, 0.045, 0.39, 0.64], [0.87, 0.012, 0.47, 0.57]];
  const cowlSkin = skinOf(cowl, 2.7);
  for (const s of [-1, 1]) {
    g.add(hull(cowl, 2.7), colour, s * 0.135, 0, 0);
    if (!fine) continue;
    // A bright flash along the cowl, and louvres for the engine behind it, lying in its skin.
    const face = cowlSkin.flank(s);
    g.add(panel(face, 0.44, 0.585, 0.5, 0.013, { lift: 0.005, dome: 0.004, round: 0.8, nu: 8 }), CHROME, s * 0.135, 0, 0);
    for (let i = 0; i < 4; i++) g.add(panel(face, 0.36 + i * 0.045, 0.45, 0.014, 0.09, { lift: 0.002, round: 0.8, nv: 3 }), '#17181a', s * 0.135, 0, 0);
  }
  // Seat: one long saddle on the spine, with a grab rail round its tail.
  g.add(hull([[-0.1, 0.085, 0.77, 0.835], [0.04, 0.14, 0.765, 0.868], [0.2, 0.15, 0.77, 0.868], [0.38, 0.145, 0.77, 0.89], [0.56, 0.135, 0.77, 0.895], [0.7, 0.09, 0.775, 0.87]], 3.4), SEAT, 0, 0, 0);
  g.tube([[-0.12, 0.765, 0.5], [-0.135, 0.84, 0.74], [0.135, 0.84, 0.74], [0.12, 0.765, 0.5]], 0.012, CHROME, 0.06, 7);
  // Fork: a stem down through the shield, a link either side of the wheel, a deep mudguard on it.
  g.tube([[0, 0.98, -0.5], [0, 0.5, -0.57]], 0.032, deep, 0, 10);
  for (const s of [-1, 1]) {
    g.tube([[s * 0.02, 0.53, -0.565], [s * 0.078, 0.46, -0.58], [s * 0.078, 0.23, -0.62]], 0.017, METAL, 0.05, 8);
    if (fine) g.add(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 10).rotateZ(Math.PI / 2), CHROME, s * 0.09, 0.23, -0.62);
  }
  guard(g, 0.262, 0.23, -0.62, 0.092, -1.15, 1.35, colour, 0.075);
  // Headset: the lamp, the clock and the bars in one casting on top of the stem.
  const head: Station[] = [[-0.665, 0.052, 1.03, 1.13], [-0.64, 0.078, 1.005, 1.15], [-0.57, 0.088, 0.985, 1.165], [-0.49, 0.082, 0.98, 1.16], [-0.43, 0.05, 1.0, 1.13]];
  g.add(hull(head, 2.3), colour, 0, 0, 0);
  g.add(new THREE.TorusGeometry(0.066, 0.01, 8, fine ? 26 : 12), CHROME, 0, 1.08, -0.655);
  lit(g, 'head', ball(0.064, 0.064, 0.026, 18), 0, 1.08, -0.655);
  if (fine) g.add(new THREE.CylinderGeometry(0.036, 0.038, 0.012, 18).rotateX(0.5), '#17181b', 0, 1.158, -0.5);
  for (const s of [-1, 1]) g.tube([[s * 0.05, 1.085, -0.52], [s * 0.2, 1.1, -0.5]], 0.026, colour, 0, 10);
  bars(g, 0.31, 1.1, -0.51, 0.09);
  mirrors(g, 0.2, 1.115, -0.5);
  // Blinkers let into the shield's shoulders.
  for (const s of [-1, 1]) lit(g, s < 0 ? 'left' : 'right', ball(0.032, 0.022, 0.016, 12), s * 0.12, 0.9, -0.485);
  // Tail lamp and blinkers in the tail; the plate hangs on the rear mudguard, which hangs on the spine.
  const tail = skinOf(spine, 3).end(1);
  if (fine) g.add(panel(tail, 0, 0.655, 0.105, 0.062, { lift: 0.004, round: 0.5, nu: 3, nv: 2 }), CHROME, 0, 0, 0);
  lit(g, 'tail', fine ? panel(tail, 0, 0.655, 0.088, 0.046, { lift: 0.012, dome: 0.008, round: 0.6, nu: 3, nv: 2 }) : ball(0.045, 0.024, 0.02, 8), 0, fine ? 0 : 0.65, fine ? 0 : 0.885);
  for (const s of [-1, 1]) lit(g, s < 0 ? 'left' : 'right', ball(0.024, 0.017, 0.018, 10), s * 0.085, 0.6, 0.86);
  guard(g, 0.262, 0.23, 0.56, 0.075, -0.4, 1.5, DARK, 0.05);
  g.tube([[0, 0.55, 0.84], [0, 0.42, 0.835]], 0.022, DARK, 0, 8);
  numberPlate(g, 0.435, 0.868, plateColour, -0.12);
  // Engine: a casing beside the wheel that swings from under the body, its fan cover, the silencer.
  g.add(hull([[0.08, 0.04, 0.24, 0.37], [0.22, 0.05, 0.17, 0.4], [0.42, 0.05, 0.15, 0.4], [0.58, 0.04, 0.16, 0.32], [0.64, 0.02, 0.19, 0.27]], 3), ENGINE, -0.105, 0, 0);
  g.add(hull([[0.06, 0.06, 0.25, 0.36], [0.2, 0.09, 0.2, 0.4], [0.32, 0.06, 0.22, 0.4]], 3), ENGINE, 0.01, 0, 0);
  g.add(new THREE.CylinderGeometry(0.022, 0.022, 0.24, 12).rotateZ(Math.PI / 2), METAL, 0, 0.23, 0.56);
  g.tube([[0.05, 0.27, 0.22], [0.125, 0.2, 0.28], [0.125, 0.19, 0.4]], 0.017, METAL, 0.05, 8);
  g.add(hull([[0.36, 0.02, 0.175, 0.215], [0.41, 0.046, 0.145, 0.24], [0.68, 0.046, 0.155, 0.25], [0.74, 0.024, 0.18, 0.228]], 2.2, 14, 3), '#5d6168', 0.13, 0, 0);
  g.tube([[0.13, 0.203, 0.72], [0.13, 0.203, 0.79]], 0.013, '#2a2b2f', 0, 8);
  // The stand, folded up under the floor.
  if (fine) g.tube([[-0.11, 0.31, 0.0], [-0.12, 0.17, 0.16], [0.12, 0.17, 0.16], [0.11, 0.31, 0.0]], 0.01, DARK, 0.03, 6);
}

/** A commuter bike: teardrop tank, long seat, wire wheels, a finned engine in a tube frame. */
export function commuterBody(g: GeoBuilder, colour: string, plateColour = '#f4f0e6'): void {
  const fine = !GeoBuilder.thin;
  for (const z of [-0.66, 0.62]) richWheel(g, 0, 0.3, z, 0.3, 0.092, { style: 'wire', rim: '#d8dce2', rimShare: 0.8 });
  // Frame: a backbone under the tank, a cradle round the engine, rails under the seat, the swingarm.
  g.tube([[0, 0.95, -0.43], [0, 0.84, -0.1], [0, 0.79, 0.2]], 0.028, DARK, 0.1, 8);
  g.tube([[0, 0.92, -0.43], [0, 0.4, -0.3], [0, 0.27, -0.12], [0, 0.28, 0.16], [0, 0.78, 0.24]], 0.022, DARK, 0.08, 8);
  for (const s of [-1, 1]) {
    g.tube([[s * 0.03, 0.8, 0.12], [s * 0.095, 0.79, 0.34], [s * 0.085, 0.8, 0.8]], 0.016, DARK, 0.08, 7);
    g.tube([[s * 0.05, 0.36, 0.14], [s * 0.088, 0.32, 0.3], [s * 0.088, 0.3, 0.64]], 0.019, DARK, 0.08, 8);
    shock(g, [s * 0.112, 0.31, 0.6], [s * 0.112, 0.775, 0.42], CHROME);
    // Telescopic fork: slim stanchions in thicker sliders.
    g.tube([[s * 0.08, 0.28, -0.665], [s * 0.08, 0.62, -0.552]], 0.026, METAL, 0, 10);
    g.tube([[s * 0.08, 0.6, -0.558], [s * 0.08, 1.05, -0.408]], 0.0175, CHROME, 0, 9);
    // Footrests.
    g.tube([[s * 0.05, 0.33, 0.08], [s * 0.23, 0.33, 0.1]], 0.014, '#141416', 0, 7);
  }
  // Clamps joining the fork to the frame above and below the headstock, and the axles.
  for (const [y, z] of [[1.035, -0.415], [0.87, -0.468]] as const) g.rbox(0.21, 0.03, 0.065, 0, y, z, DARK, 0.012, 1, 0.33);
  g.tube([[0, 1.05, -0.4], [0, 0.85, -0.465]], 0.03, DARK, 0, 9);
  for (const z of [-0.66, 0.62]) g.add(new THREE.CylinderGeometry(0.013, 0.013, 0.24, 10).rotateZ(Math.PI / 2), METAL, 0, 0.3, z);
  // Engine: crankcase and covers, a barrel standing on it with fins round it, the head, a carburettor.
  g.add(hull([[-0.24, 0.05, 0.31, 0.42], [-0.16, 0.1, 0.27, 0.48], [0.0, 0.115, 0.26, 0.51], [0.13, 0.11, 0.27, 0.49], [0.24, 0.06, 0.31, 0.44]], 3.4), ENGINE, 0, 0, 0);
  g.rbox(0.13, 0.27, 0.14, 0, 0.6, -0.105, '#4a4d54', 0.02, 1, -0.22);
  for (let k = 0; k < 7; k += fine ? 1 : 2) g.rbox(0.205 - Math.abs(k - 3) * 0.006, 0.011, 0.2, 0, 0.51 + k * 0.03, -0.085 - k * 0.0068, '#878c94', 0.004, 1, -0.22);
  g.rbox(0.17, 0.06, 0.16, 0, 0.735, -0.137, ENGINE, 0.022, 2, -0.22);
  g.tube([[0, 0.69, -0.06], [0, 0.67, 0.12]], 0.034, '#2b2d32', 0, 9);
  for (const s of [-1, 1]) {
    g.add(new THREE.CylinderGeometry(0.082, 0.094, 0.035, fine ? 24 : 10).rotateZ((s * -Math.PI) / 2), METAL, s * 0.122, 0.385, 0.04);
    if (fine) g.add(new THREE.CylinderGeometry(0.03, 0.034, 0.012, 16).rotateZ((s * -Math.PI) / 2), CHROME, s * 0.145, 0.385, 0.04);
  }
  // Tank with a chrome cap and knee pads; side panels and tail in one line under the seat.
  const tank: Station[] = [[-0.43, 0.06, 0.87, 0.96], [-0.36, 0.115, 0.82, 1.01], [-0.22, 0.146, 0.79, 1.035], [-0.05, 0.135, 0.79, 1.0], [0.06, 0.1, 0.8, 0.925], [0.12, 0.07, 0.81, 0.88]];
  g.add(hull(tank, 2.5), colour, 0, 0, 0);
  g.add(new THREE.CylinderGeometry(0.033, 0.036, 0.014, fine ? 18 : 8), CHROME, 0, 1.034, -0.22);
  const side: Station[] = [[0.03, 0.055, 0.66, 0.78], [0.12, 0.1, 0.57, 0.82], [0.27, 0.112, 0.575, 0.83], [0.42, 0.108, 0.68, 0.835], [0.6, 0.1, 0.745, 0.845], [0.78, 0.08, 0.765, 0.862], [0.88, 0.05, 0.785, 0.862]];
  g.add(hull(side, 3.2), colour, 0, 0, 0);
  const [tankSkin, sideSkin] = [skinOf(tank, 2.5), skinOf(side, 3.2)];
  for (const s of fine ? [-1, 1] : []) {
    g.add(panel(tankSkin.flank(s), -0.2, 0.925, 0.34, 0.03, { lift: 0.003, round: 0.7, skew: -0.12, taper: 0.4, nu: 6 }), '#f0ece0', 0, 0, 0);
    g.add(panel(tankSkin.flank(s), -0.02, 0.87, 0.14, 0.1, { lift: 0.004, dome: 0.004, round: 0.7, nu: 3, nv: 2 }), '#1c1c1f', 0, 0, 0);
    g.add(panel(sideSkin.flank(s), 0.25, 0.7, 0.2, 0.026, { lift: 0.003, round: 0.7, skew: 0.12, taper: 0.4, nu: 4 }), '#f0ece0', 0, 0, 0);
  }
  g.add(hull([[0.02, 0.075, 0.835, 0.9], [0.1, 0.11, 0.825, 0.905], [0.24, 0.138, 0.825, 0.905], [0.42, 0.138, 0.828, 0.935], [0.66, 0.122, 0.838, 0.945], [0.79, 0.075, 0.85, 0.92]], 3.6), SEAT, 0, 0, 0);
  g.tube([[-0.1, 0.83, 0.56], [-0.125, 0.905, 0.85], [0.125, 0.905, 0.85], [0.1, 0.83, 0.56]], 0.012, CHROME, 0.06, 7);
  // Mudguards on stays; the rear one is bolted up under the tail and carries the plate and blinkers.
  guard(g, 0.328, 0.3, -0.66, 0.066, -0.75, 1.2, colour, 0.035);
  if (fine) for (const s of [-1, 1]) g.tube([[s * 0.06, 0.52, -0.42], [s * 0.078, 0.3, -0.655]], 0.006, CHROME, 0, 5);
  guard(g, 0.335, 0.3, 0.62, 0.075, -0.75, 1.3, DARK, 0.045);
  g.add(hull([[0.6, 0.05, 0.6, 0.78], [0.76, 0.05, 0.58, 0.79], [0.86, 0.035, 0.56, 0.79], [0.9, 0.02, 0.58, 0.76]], 3, 12, 2), DARK, 0, 0, 0);
  numberPlate(g, 0.64, 0.91, plateColour, -0.12);
  blinkers(g, 0.13, 0.74, 0.86);
  const tailEnd = skinOf(side, 3.2).end(1);
  lit(g, 'tail', fine ? panel(tailEnd, 0, 0.823, 0.088, 0.05, { lift: 0.014, dome: 0.01, round: 0.6, nu: 3, nv: 2 }) : ball(0.045, 0.026, 0.025, 8), 0, fine ? 0 : 0.823, fine ? 0 : 0.875);
  // Exhaust: out of the head, down past the case, back in one bend to a long silencer.
  g.tube([[0.03, 0.69, -0.2], [0.07, 0.62, -0.31], [0.13, 0.3, -0.24], [0.14, 0.24, -0.05], [0.14, 0.255, 0.26]], 0.019, CHROME, 0.09, 9);
  g.add(hull([[0.2, 0.02, 0.236, 0.276], [0.3, 0.045, 0.215, 0.305], [0.7, 0.047, 0.255, 0.349], [0.84, 0.03, 0.28, 0.34]], 2, 16, 3), CHROME, 0.15, 0, 0);
  g.tube([[0.15, 0.31, 0.82], [0.15, 0.314, 0.87]], 0.017, '#1b1c1f', 0, 9);
  g.tube([[0.125, 0.3, 0.44], [0.095, 0.34, 0.44]], 0.01, DARK, 0, 5);
  // Chain case from the engine to the hub, a crash bar round the front, the side stand.
  g.add(hull([[0.05, 0.014, 0.33, 0.44], [0.14, 0.02, 0.29, 0.43], [0.54, 0.02, 0.25, 0.36], [0.68, 0.018, 0.25, 0.355], [0.71, 0.01, 0.28, 0.33]], 3, 12, 3), '#2c2d32', -0.122, 0, 0);
  if (fine) g.tube([[0, 0.72, -0.385], [-0.25, 0.68, -0.4], [-0.27, 0.42, -0.36], [0, 0.35, -0.27]], 0.0115, CHROME, 0.06, 7);
  if (fine) g.tube([[0, 0.72, -0.385], [0.25, 0.68, -0.4], [0.27, 0.42, -0.36], [0, 0.35, -0.27]], 0.0115, CHROME, 0.06, 7);
  g.tube([[-0.06, 0.29, 0.14], [-0.15, 0.2, 0.32]], 0.01, DARK, 0, 6);
  // Headlamp in a painted shell held between the fork legs, clocks above it, bars.
  const shell: Station[] = [[-0.6, 0.092, 0.885, 1.075], [-0.57, 0.1, 0.878, 1.082], [-0.5, 0.085, 0.895, 1.07], [-0.44, 0.04, 0.94, 1.03]];
  g.add(hull(shell, 2), colour, 0, 0, 0);
  g.tube([[-0.09, 0.98, -0.5], [0.09, 0.98, -0.5]], 0.014, DARK, 0, 7);
  g.add(new THREE.TorusGeometry(0.09, 0.011, 8, fine ? 30 : 12), CHROME, 0, 0.98, -0.6);
  lit(g, 'head', ball(0.087, 0.087, 0.028, 20), 0, 0.98, -0.6);
  g.rbox(0.17, 0.03, 0.07, 0, 1.075, -0.465, DARK, 0.012, 1, 0.5);
  for (const s of [-1, 1]) {
    g.add(new THREE.CylinderGeometry(0.036, 0.032, 0.045, fine ? 18 : 8).rotateX(0.6), DARK, s * 0.045, 1.1, -0.465);
    if (fine) g.add(new THREE.CircleGeometry(0.029, 16).rotateX(-Math.PI / 2 + 0.6), '#e8ecef', s * 0.045, 1.1194, -0.4517);
  }
  for (const s of [-1, 1]) g.tube([[s * 0.05, 1.03, -0.415], [s * 0.05, 1.1, -0.425]], 0.013, DARK, 0, 6);
  bars(g, 0.34, 1.1, -0.43, 0.08);
  mirrors(g, 0.2, 1.11, -0.42);
  blinkers(g, 0.15, 0.95, -0.52);
}

/** A sports bike: full fairing, a hunched tank, a kicked-up tail. `glass` takes the screen. */
export function sportsBody(g: GeoBuilder, colour: string, glass: GeoBuilder): void {
  const deep = shadeK(colour, 0.72);
  richWheel(g, 0, 0.31, -0.74, 0.31, 0.13, { style: 'cast', rim: '#3d4047', rimShare: 0.72 });
  richWheel(g, 0, 0.31, 0.7, 0.31, 0.185, { style: 'cast', rim: '#3d4047', rimShare: 0.7 });
  // Fairing: a pointed nose, flanks that narrow to the tank, and a lower half round the engine.
  const nose: Station[] = [[-1.02, 0.03, 0.79, 0.85], [-0.97, 0.085, 0.745, 0.915], [-0.86, 0.145, 0.69, 0.985], [-0.7, 0.18, 0.62, 1.02], [-0.5, 0.186, 0.53, 1.0], [-0.32, 0.17, 0.5, 0.93], [-0.2, 0.14, 0.53, 0.84]];
  g.add(hull(nose, 2.6, 26), colour, 0, 0, 0);
  const lower: Station[] = [[-0.45, 0.1, 0.4, 0.78], [-0.38, 0.16, 0.27, 0.8], [-0.2, 0.18, 0.18, 0.73], [0.04, 0.166, 0.165, 0.59], [0.22, 0.12, 0.18, 0.44], [0.38, 0.06, 0.21, 0.34], [0.44, 0.02, 0.24, 0.3]];
  g.add(hull(lower, 3, 24), colour, 0, 0, 0);
  const [ns, ls] = [skinOf(nose, 2.6), skinOf(lower, 3)];
  for (const s of [-1, 1]) {
    // A pale flash, and dark vents let into the flank.
    g.add(panel(ns.flank(s), -0.56, 0.83, 0.56, 0.05, { lift: 0.002, round: 0.6, skew: -0.16, taper: 0.35, nu: 9, nv: 2 }), '#f2f0e8', 0, 0, 0);
    g.add(panel(ls.flank(s), -0.12, 0.27, 0.5, 0.075, { lift: 0.002, round: 0.5, skew: -0.05, taper: 0.5, nu: 8, nv: 2 }), '#f2f0e8', 0, 0, 0);
    for (let i = 0; i < 3; i++) g.add(panel(ls.flank(s), -0.22 + i * 0.075, 0.55 - i * 0.02, 0.034, 0.17 - i * 0.025, { lift: 0.003, round: 0.7, nv: 4 }), '#121316', 0, 0, 0);
  }
  // Lamps slanting back from the nose, each in a dark socket cut in the shell, and an air intake.
  const face = ns.end(-1);
  for (const s of [-1, 1]) {
    g.add(panel(face, s * 0.075, 0.865, 0.105, 0.062, { lift: 0.002, round: 0.7, skew: s * 0.3, nu: 6, nv: 3 }), '#0f1012', 0, 0, 0);
    lit(g, 'head', panel(face, s * 0.073, 0.866, 0.078, 0.034, { lift: 0.008, dome: 0.006, round: 0.8, skew: s * 0.3, nu: 5, nv: 2 }), 0, 0, 0);
    lit(g, s < 0 ? 'left' : 'right', panel(ns.flank(s), -0.66, 0.735, 0.09, 0.022, { lift: 0.006, dome: 0.005, round: 0.8, nu: 3 }), 0, 0, 0);
  }
  g.add(panel(face, 0, 0.8, 0.07, 0.03, { lift: 0.002, round: 0.7, nu: 3 }), '#0f1012', 0, 0, 0);
  // Screen: a bubble that rises out of the nose.
  glass.add(new THREE.SphereGeometry(1, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.13, 0.17, 0.25).rotateX(0.3), '#2a3e52', 0, 0.96, -0.66);
  // Tank, seat and tail in one line, on a frame that shows between them and the engine.
  g.add(hull([[-0.38, 0.07, 0.82, 0.96], [-0.28, 0.135, 0.76, 1.03], [-0.13, 0.155, 0.73, 1.045], [0.02, 0.135, 0.74, 0.99], [0.13, 0.09, 0.76, 0.905], [0.18, 0.06, 0.78, 0.875]], 2.7, 22), colour, 0, 0, 0);
  g.add(new THREE.CylinderGeometry(0.036, 0.038, 0.01, 18), '#2a2c31', 0, 1.043, -0.16);
  const tail: Station[] = [[0.02, 0.09, 0.67, 0.8], [0.14, 0.12, 0.68, 0.835], [0.34, 0.125, 0.74, 0.86], [0.5, 0.12, 0.79, 0.945], [0.66, 0.1, 0.84, 0.985], [0.82, 0.065, 0.89, 1.005], [0.92, 0.03, 0.93, 0.995]];
  g.add(hull(tail, 2.8, 20), colour, 0, 0, 0);
  g.add(hull([[0.1, 0.075, 0.81, 0.875], [0.2, 0.125, 0.81, 0.885], [0.36, 0.128, 0.815, 0.895], [0.48, 0.1, 0.84, 0.94], [0.52, 0.07, 0.87, 0.95]], 3.2, 18), SEAT, 0, 0, 0);
  g.add(hull([[0.54, 0.05, 0.94, 0.975], [0.6, 0.082, 0.945, 0.998], [0.72, 0.066, 0.96, 1.012], [0.8, 0.03, 0.98, 1.01]], 3, 14), SEAT, 0, 0, 0);
  // Engine behind the fairing, frame spars to the pivot, a braced swingarm, chain and shock.
  g.add(hull([[-0.14, 0.1, 0.3, 0.74], [0.04, 0.125, 0.27, 0.74], [0.2, 0.1, 0.3, 0.7], [0.28, 0.06, 0.36, 0.62]], 3.2), ENGINE, 0, 0, 0);
  for (const s of [-1, 1]) {
    g.tube([[s * 0.1, 0.86, -0.34], [s * 0.152, 0.76, 0.0], [s * 0.128, 0.6, 0.2], [s * 0.1, 0.4, 0.26]], 0.03, '#a7abb2', 0.12, 10);
    g.tube([[s * 0.1, 0.7, 0.12], [s * 0.095, 0.8, 0.42]], 0.016, DARK, 0, 7);
    // Swingarm: a deep beam to the axle, with a brace over it.
    g.add(hull([[0.2, 0.024, 0.36, 0.48], [0.34, 0.024, 0.32, 0.45], [0.66, 0.02, 0.28, 0.345], [0.76, 0.016, 0.285, 0.335]], 4, 12, 3), '#8d9199', s * 0.125, 0, 0);
    // Upside-down fork: gold uppers into slim sliders, a caliper on each disc.
    g.tube([[s * 0.098, 0.29, -0.748], [s * 0.098, 0.5, -0.67]], 0.021, METAL, 0, 9);
    g.tube([[s * 0.098, 0.47, -0.681], [s * 0.098, 0.9, -0.522]], 0.029, '#c89a3a', 0, 11);
    g.rbox(0.03, 0.09, 0.055, s * 0.082, 0.375, -0.655, '#a8261c', 0.012, 1, 0.4);
    g.tube([[s * 0.13, 0.42, 0.24], [s * 0.21, 0.43, 0.3]], 0.012, '#141416', 0, 7);
  }
  for (const z of [-0.74, 0.7]) g.add(new THREE.CylinderGeometry(0.017, 0.017, z < 0 ? 0.24 : 0.3, 12).rotateZ(Math.PI / 2), METAL, 0, 0.31, z);
  shock(g, [0, 0.42, 0.34], [0, 0.73, 0.2], '#a8261c');
  g.add(hull([[0.18, 0.006, 0.4, 0.47], [0.26, 0.008, 0.38, 0.47], [0.62, 0.008, 0.35, 0.4], [0.7, 0.006, 0.36, 0.385]], 4, 8, 2), '#1c1d20', -0.158, 0, 0);
  guard(g, 0.338, 0.31, -0.74, 0.082, -0.85, 0.95, colour, 0.05);
  guard(g, 0.335, 0.31, 0.7, 0.1, -0.85, 0.15, DARK, 0.04);
  for (const s of [-1, 1]) g.tube([[s * 0.09, 0.31 + 0.335 * Math.cos(-0.5) - 0.03, 0.7 - 0.335 * Math.sin(0.5)], [s * 0.122, 0.37, 0.52]], 0.012, DARK, 0, 6);
  // Exhaust: out from under the engine to a short can slung beside the wheel.
  g.tube([[0.05, 0.2, 0.14], [0.13, 0.215, 0.27], [0.185, 0.3, 0.36], [0.19, 0.38, 0.44]], 0.022, METAL, 0.08, 10);
  g.add(hull([[0.4, 0.024, 0.335, 0.39], [0.45, 0.046, 0.325, 0.44], [0.68, 0.05, 0.42, 0.55], [0.75, 0.042, 0.46, 0.555]], 2.6, 18, 3), '#4b4e55', 0.19, 0, 0);
  g.add(disc((p, y, v, n) => { v.set(p, y, 0.752); n.set(0, 0, 1); }, 0, 0.508, 0.032, { lift: 0.002, seg: 14 }), '#0c0d0e', 0.19, 0, 0);
  g.tube([[0.17, 0.47, 0.58], [0.1, 0.79, 0.44]], 0.011, DARK, 0, 6);
  // Clip-on bars on the fork tops, mirrors on the fairing's shoulders.
  g.rbox(0.23, 0.028, 0.07, 0, 0.93, -0.51, DARK, 0.012, 1, 0.36);
  bars(g, 0.29, 0.98, -0.48, 0.1, 0.03);
  for (const s of [-1, 1]) g.tube([[s * 0.098, 0.88, -0.53], [s * 0.098, 0.985, -0.485]], 0.02, DARK, 0, 8);
  mirrors(g, 0.125, 0.975, -0.7);
  // Tail lamp in the tail's end; under it an arm that carries the plate and blinkers.
  const end = skinOf(tail, 2.8).end(1);
  lit(g, 'tail', panel(end, 0, 0.958, 0.085, 0.03, { lift: 0.006, dome: 0.006, round: 0.7, nu: 5, nv: 2 }), 0, 0, 0);
  g.add(hull([[0.66, 0.045, 0.8, 0.9], [0.78, 0.04, 0.74, 0.92], [0.88, 0.03, 0.66, 0.84], [0.93, 0.016, 0.63, 0.74]], 3, 12, 3), DARK, 0, 0, 0);
  blinkers(g, 0.12, 0.79, 0.87);
  numberPlate(g, 0.7, 0.938, '#f4f0e6', -0.3);
  g.add(hull([[-0.3, 0.05, 0.19, 0.24], [-0.1, 0.11, 0.15, 0.24], [0.14, 0.1, 0.15, 0.24], [0.3, 0.04, 0.18, 0.24]], 3, 16, 3), deep, 0, 0, 0);
}
