import * as THREE from 'three';
import { GeoBuilder } from './geo';
import type { Rng } from '../core/rng';
import { Surf } from './surfaces';

/**
 * Trees and plants for the open road and the city verges.
 *
 * Everything here is merged into the street block, so it costs triangles but no draw calls.
 * Leaves carry a sway weight; the block material uses that same weight to give them their soft
 * backlit glow (see leafGlow in renderer3d.ts), so foliage reads as lit from within at dusk and
 * night instead of as flat green boxes.
 */

const tmpA = new THREE.Color();
const tmpB = new THREE.Color();

function mix(a: string, b: string, t: number): string {
  return '#' + tmpA.set(a).lerp(tmpB.set(b), t).getHexString();
}

function pickR<T>(rng: Rng, a: readonly T[]): T {
  return a[Math.floor(rng.next() * a.length)]!;
}

/**
 * A strip of quads folded into a shallow V along its length: one palm frond segment or a blade
 * of grass. Seen from above (the game camera) it shows a lit side and a shaded side.
 */
function foldStrip(len: number, w0: number, w1: number, fold: number): THREE.BufferGeometry {
  // Spine runs from z=0 to z=-len; the two halves dip by `fold` at their outer edges.
  const p = [
    // left half
    0, 0, 0, -w0, -fold * w0, 0, -w1, -fold * w1, -len,
    0, 0, 0, -w1, -fold * w1, -len, 0, 0, -len,
    // right half
    0, 0, 0, 0, 0, -len, w1, -fold * w1, -len,
    0, 0, 0, w1, -fold * w1, -len, w0, -fold * w0, 0,
  ];
  // Both windings, so the strip shows from above and below (the block material culls back faces).
  const n = p.length / 9;
  for (let t = 0; t < n; t++) {
    const o = t * 9;
    p.push(p[o]!, p[o + 1]!, p[o + 2]!, p[o + 6]!, p[o + 7]!, p[o + 8]!, p[o + 3]!, p[o + 4]!, p[o + 5]!);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2));
  return g;
}

/**
 * A coconut palm: a curved, ringed trunk and a crown of arching fronds that brighten towards
 * their tips, with a cluster of coconuts.
 */
export function palm(b: GeoBuilder, rng: Rng, x: number, z: number, lean: number): void {
  const h = rng.range(6.5, 9.5);
  const segs = 5;
  const trunk = ['#7a6248', '#6e573f', '#86705a'];
  // Curved trunk: each segment leans a little more than the last.
  let px = x;
  let py = 0;
  // Its foot spreads where it goes into the ground.
  b.add(new THREE.CylinderGeometry(0.235, 0.36, 0.42, 7, 1, true).translate(0, 0.09, 0), '#5e4a38', x, 0, z);
  const bend = lean / segs;
  for (let i = 0; i < segs; i++) {
    const a = bend * (i + 1) * 1.15;
    const sl = h / segs;
    const r0 = 0.24 - i * 0.025;
    const g = new THREE.CylinderGeometry(r0 - 0.025, r0, sl * 1.04, 7);
    g.translate(0, sl / 2, 0);
    g.rotateZ(a);
    b.add(g, pickR(rng, trunk), px, py, z);
    // A darker ring where the old fronds fell.
    const ring = new THREE.CylinderGeometry(r0 + 0.02, r0 + 0.02, 0.08, 7, 1, true);
    ring.rotateZ(a);
    b.add(ring, '#544030', px, py + 0.02, z);
    px -= Math.sin(a) * sl;
    py += Math.cos(a) * sl;
  }
  const tx = px;
  const ty = py;
  // Coconuts and the frond bases.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.3;
    b.blob(0.17, tx + Math.cos(a) * 0.22, ty - 0.25, z + Math.sin(a) * 0.22, i % 2 ? '#6b5a2a' : '#7f6e30');
  }
  b.blob(0.32, tx, ty - 0.05, z, '#5f6a2e', 0.8);

  // Fronds: an arching rib with pointed leaflets hanging from both sides, darker at the base and
  // bright at the tip. The young ones in the middle stand up, the old ones droop to the trunk.
  const n = 11;
  const base = pickR(rng, ['#2f6b2e', '#3a7432', '#356b30']);
  const tip = pickR(rng, ['#8cc05a', '#9ccf62', '#7fb84e']);
  const f = new Leaves();
  for (let i = 0; i < n; i++) {
    const old = i % 3 === 0;
    const pitch = old ? rng.range(-0.25, 0.05) : i % 3 === 1 ? rng.range(0.25, 0.5) : rng.range(0.6, 0.95);
    f.frond(tx, ty + 0.05, z, (i / n) * Math.PI * 2 + rng.range(-0.2, 0.2), pitch, rng.range(2.7, 3.5) * (old ? 0.94 : 1), old ? mix(base, '#7a7a34', 0.35) : base, tip, GeoBuilder.leafFine ? 9 : 7);
  }
  f.into(b);
}

/** Leaves and fronds in one shape, each corner with its own colour, light and give in the wind. */
class Leaves {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  private readonly sway: number[] = [];

  tri(p: readonly number[], n: readonly number[], c: ReadonlyArray<THREE.Color>, sway: readonly [number, number, number]): void {
    this.pos.push(...p);
    this.nor.push(...n);
    for (const k of c) this.col.push(k.r, k.g, k.b);
    this.sway.push(...sway);
  }

  /** One arching frond from (x, y, z): `rows` leaflets a side, seen from above and from below. */
  frond(x: number, y: number, z: number, yaw: number, pitch0: number, len: number, base: string, tip: string, rows: number): void {
    const [ca, cb, cr] = [new THREE.Color(base), new THREE.Color(tip), new THREE.Color()];
    const [hx, hz] = [-Math.sin(yaw), -Math.cos(yaw)];
    const [sx, sz] = [Math.cos(yaw), -Math.sin(yaw)];
    let [px, py, pz, pitch] = [x, y, z, pitch0];
    const step = len / rows;
    for (let k = 0; k < rows; k++) {
      const u = (k + 0.5) / rows;
      const [cx, cz, up] = [hx * Math.cos(pitch), hz * Math.cos(pitch), Math.sin(pitch)];
      const [qx, qy, qz] = [px + cx * step * 1.25, py + up * step * 1.25, pz + cz * step * 1.25];
      // Leaflets are longest a third of the way out; they point outward along the rib and hang.
      const w = (0.3 + 0.62 * Math.sin(Math.min(1, u * 1.5 + 0.18) * Math.PI * 0.62)) * (1 - u * u * 0.55) * (len / 3.2);
      cr.copy(ca).lerp(cb, u * 0.75);
      const root = cr.clone().multiplyScalar(0.72);
      const end = cr.clone().lerp(cb, 0.45);
      const give = 0.35 + u * 0.95;
      for (const s of [-1, 1]) {
        const [ex, ey, ez] = [qx + sx * s * w + cx * w * 0.55, qy - w * (0.42 + u * 0.3), qz + sz * s * w + cz * w * 0.55];
        const nn = [sx * s * 0.45, 0.85, sz * s * 0.45];
        const [a, q, e] = [[px, py, pz], [qx, qy, qz], [ex, ey, ez]];
        const [top, low] = s > 0 ? [[a, e, q], [a, q, e]] : [[a, q, e], [a, e, q]];
        const cols = (o: number[][]): THREE.Color[] => o.map((v) => (v === e ? end : root));
        const sw: [number, number, number] = [give, give, give + 0.12].map((v) => Math.min(v, 1.35)) as [number, number, number];
        this.tri(top.flat(), [...nn, ...nn, ...nn], cols(top), sw);
        this.tri(low.flat(), [...nn, ...nn, ...nn].map((v) => -v * 0.6), cols(low), sw);
      }
      px += cx * step;
      py += up * step;
      pz += cz * step;
      pitch -= 1.25 / rows + u * 0.06;
    }
  }

  /** Pointed leaves standing off a crown's skin, so its edge is leaves and not a smooth ball. */
  tufts(rng: Rng, c: Crown, count: number, size: number): void {
    const [n, t, w, q, col, end] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Color(), new THREE.Color()];
    const fine = GeoBuilder.leafFine ? 1 : 0.45;
    for (let i = 0; i < count; i++) {
      // Even over the ball, few underneath.
      const y = 1 - 1.55 * ((i + rng.next() * 0.8) / count);
      const a = i * 2.39996 + rng.range(-0.3, 0.3);
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      n.set(Math.cos(a) * r, y, Math.sin(a) * r);
      const k = skin(n, c.seed);
      const [px, py, pz] = [c.x + n.x * c.rx * k * 0.95, c.y + n.y * c.ry * k * 0.95, c.z + n.z * c.rz * k * 0.95];
      // Each hangs along the skin and lifts off it at the point.
      t.set(rng.range(-1, 1), rng.range(-1.3, 0.35), rng.range(-1, 1)).addScaledVector(n, -t.dot(n)).normalize().addScaledVector(n, rng.range(0.35, 0.95)).normalize();
      w.crossVectors(t, n).normalize();
      const l = size * rng.range(0.7, 1.25);
      const b = l * 0.3;
      col.copy(c.low).lerp(c.top, Math.min(1, Math.max(0, 0.32 + n.y * 0.62))).offsetHSL(rng.range(-0.012, 0.012), 0, fine * rng.range(-0.035, 0.05));
      end.copy(col).lerp(c.top, 0.4);
      q.set(px, py, pz);
      const m = [px + t.x * l * 0.5, py + t.y * l * 0.5, pz + t.z * l * 0.5];
      const e = [px + t.x * l, py + t.y * l - l * 0.16, pz + t.z * l];
      const L = [m[0]! - w.x * b, m[1]! - w.y * b, m[2]! - w.z * b];
      const R = [m[0]! + w.x * b, m[1]! + w.y * b, m[2]! + w.z * b];
      const nn = [n.x, n.y + 0.25, n.z];
      const nor = [...nn, ...nn, ...nn];
      this.tri([px, py, pz, ...R, ...L], nor, [col, end, end], [1, 1.2, 1.2]);
      this.tri([...R, ...e, ...L], nor, [end, end, end], [1.2, 1.35, 1.2]);
    }
  }

  into(b: GeoBuilder): void {
    if (!this.pos.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('sway', new THREE.Float32BufferAttribute(this.sway, 1));
    b.addPainted(g);
  }
}

/** One clump of a crown: where it is, how big, and its colours in the shade and in the sky's light. */
interface Crown { x: number; y: number; z: number; rx: number; ry: number; rz: number; seed: number; low: THREE.Color; top: THREE.Color }

/** How far a crown's skin stands out in a direction: soft lumps, the same for its ball and its leaves. */
const skin = (n: THREE.Vector3, seed: number): number =>
  1 + 0.1 * Math.sin(n.x * 4.1 + seed) + 0.08 * Math.sin(n.y * 5.3 + n.z * 2.7 + seed * 1.7) + 0.07 * Math.sin(n.z * 6.1 - n.x * 3.3 + seed * 2.9);

/** The body of a clump: a lumpy ball, flat below, dark underneath and light where the sky reaches it. */
function clump(b: GeoBuilder, c: Crown): void {
  const g = new THREE.IcosahedronGeometry(1, GeoBuilder.leafFine && Math.max(c.rx, c.rz) > 1.55 ? 2 : 1);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const nor = g.getAttribute('normal') as THREE.BufferAttribute;
  const col = new Float32Array(p.count * 3);
  const [n, k] = [new THREE.Vector3(), new THREE.Color()];
  for (let i = 0; i < p.count; i++) {
    n.fromBufferAttribute(p, i).normalize();
    const r = skin(n, c.seed);
    p.setXYZ(i, c.x + n.x * r * c.rx, c.y + Math.max(n.y * r, -0.5) * c.ry, c.z + n.z * r * c.rz);
    k.copy(c.low).lerp(c.top, Math.min(1, Math.max(0, 0.3 + n.y * 0.62 + (r - 1) * 1.2)));
    col.set([k.r, k.g, k.b], i * 3);
    n.set(n.x / c.rx, n.y / c.ry, n.z / c.rz).normalize();
    nor.setXYZ(i, n.x, n.y, n.z);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  b.addPainted(g);
}

/** A trunk or a limb: round, thinning along a bent line, with roots spreading at its foot if `flare`. */
function bole(b: GeoBuilder, pts: ReadonlyArray<readonly [number, number, number]>, r0: number, r1: number, col: string, flare = 0, sides = 7): void {
  const [dark, light, c] = [new THREE.Color(col).multiplyScalar(0.62), new THREE.Color(col).lerp(tmpB.set('#b8a488'), 0.2), new THREE.Color()];
  const [pos, cols]: [number[], number[]] = [[], []];
  const last = pts.length - 1;
  const ring = pts.map(([x, y, z], i) => {
    const u = i / last;
    return Array.from({ length: sides }, (_, k) => {
      const a = (k / sides) * Math.PI * 2;
      const root = flare && i === 0 ? 1 + flare * (k % 2 ? 0.3 : 1.25) : 1;
      const r = (r0 + (r1 - r0) * u) * root * (1 + 0.07 * Math.sin(a * 3 + i * 1.9));
      return [x + Math.cos(a) * r, y, z + Math.sin(a) * r] as const;
    });
  });
  for (let i = 0; i < last; i++) for (let k = 0; k < sides; k++) {
    const [a, d] = [ring[i]!, ring[i + 1]!];
    const j = (k + 1) % sides;
    pos.push(...a[k]!, ...d[k]!, ...d[j]!, ...a[k]!, ...d[j]!, ...a[j]!);
    for (const [h, kk] of [[i, k], [i + 1, k], [i + 1, j], [i, k], [i + 1, j], [i, j]] as const) {
      c.copy(dark).lerp(light, Math.min(1, (h / last) * 0.7 + (kk % 2 ? 0.05 : 0.3)));
      cols.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.computeVertexNormals();
  b.addPainted(g);
}

/**
 * A broad shade tree (neem, mango, plane): a forked trunk and a layered crown, darker and denser
 * underneath and lighter on top where the sky reaches it. `bloom` scatters pale blossom that
 * catches the leaf glow.
 */
/** How soft the side of a crown is that grows against a wall. */
const PRESSED = 0.9;
/**
 * Draws a street tree whose crown keeps clear of the wall at `wall` (metres from the middle of the road, on
 * its own side): it leans out over the road from the fork up, as they do, and is flat on the side of the house.
 */
export function byTheWall(b: GeoBuilder, glow: GeoBuilder, wall: number, trunk: number, draw: () => void): void {
  const side = Math.sign(trunk);
  const room = Math.abs(wall) - Math.abs(trunk);
  const lean = Math.max(0, 1.7 - room) * 0.55;
  const move = (p: THREE.Vector3): void => {
    const u = side * p.x - lean * THREE.MathUtils.smoothstep(p.y, 1.2, 4.2);
    const free = Math.abs(wall) - PRESSED;
    p.x = side * (u > free ? free + PRESSED * (1 - Math.exp((free - u) / PRESSED)) : u);
  };
  // (Some have lamps in them.)
  b.reshape(() => glow.reshape(draw, move), move);
}

export function canopyTree(
  b: GeoBuilder, rng: Rng, leaf: readonly string[], trunkCol: string, x: number, z: number, side: number,
  scale = 1, bloom = 0,
): void {
  const s = scale;
  const fine = GeoBuilder.leafFine;
  const th = rng.range(2.5, 3.1) * s;
  const lean = rng.range(-0.22, 0.22) * s;
  // The fork, and the crown over it. A tree by the road grows a little away from it.
  const [fx, fz] = [x + lean, z + rng.range(-0.15, 0.15) * s];
  const was = b.surface;
  bole(b, [[x, 0, z], [x + lean * 0.1, 0.42 * s, z], [x + lean * 0.7, th * 0.6, z], [fx, th, fz]], 0.31 * s, 0.2 * s, trunkCol, 0.75, fine ? 8 : 6);
  const dark = pickR(rng, leaf);
  const light = mix(dark, '#c8e07a', 0.42);
  const low = new THREE.Color(mix(dark, '#0e2010', 0.42));
  const cx = fx - side * 0.25 * s;
  const cy = th + 1.75 * s;
  const crowns: Crown[] = [{ x: cx, y: cy + 0.35 * s, z: fz, rx: 1.75 * s, ry: 1.35 * s, rz: 1.75 * s, seed: x + z * 1.7, low, top: new THREE.Color(light) }];
  const around = 5;
  const spin = rng.range(0, 6);
  for (let i = 0; i < around; i++) {
    const a = spin + (i / around) * Math.PI * 2 + rng.range(-0.25, 0.25);
    const r = rng.range(1.45, 1.85) * s;
    const size = rng.range(0.95, 1.3) * s;
    crowns.push({
      x: cx + Math.cos(a) * r, y: cy + rng.range(-0.55, 0.45) * s, z: fz + Math.sin(a) * r, rx: size, ry: size * 0.78, rz: size, seed: i * 2.1 + x,
      low, top: new THREE.Color(mix(light, i % 2 ? dark : '#e2ec96', i % 2 ? 0.35 : 0.14)),
    });
  }
  // Limbs from the fork into three of the clumps, and thinner ones into the others.
  for (const [i, c] of crowns.entries()) {
    if (!i || (!fine && i > 3)) continue;
    const [mx, my, mz] = [fx + (c.x - fx) * 0.45, th + (c.y - th) * 0.62, fz + (c.z - fz) * 0.45];
    b.sway = i % 2 ? 0 : 0.12;
    bole(b, [[fx, th - 0.12 * s, fz], [mx, my, mz], [c.x, c.y, c.z]], (i % 2 ? 0.15 : 0.11) * s, 0.05 * s, trunkCol, 0, 5);
  }
  b.sway = 1;
  b.surface = Surf.Leaf;
  const leaves = new Leaves();
  for (const [i, c] of crowns.entries()) {
    clump(b, c);
    leaves.tufts(rng, c, fine ? (i ? 34 : 52) : i ? 22 : 30, (fine ? 0.52 : 0.62) * s);
  }
  // Leaf by leaf only from close by.
  b.surface = Surf.None;
  b.closeOnly = true;
  leaves.into(b);
  if (bloom > 0) {
    const c = pickR(rng, ['#ffd9e6', '#ffe9a8', '#f4823e', '#f4e8ff']);
    const n = new THREE.Vector3();
    for (let i = Math.round((fine ? 26 : 12) * bloom); i > 0; i--) {
      const k = pickR(rng, crowns);
      n.set(rng.range(-1, 1), rng.range(0.05, 1), rng.range(-1, 1)).normalize();
      const r = skin(n, k.seed) * 1.03;
      b.add(petals(0.17 * s), i % 3 ? c : mix(c, '#ffffff', 0.4), k.x + n.x * k.rx * r, k.y + n.y * k.ry * r, k.z + n.z * k.rz * r, n.z * 0.9, 0, -n.x * 0.9);
    }
  }
  b.closeOnly = false;
  b.surface = was;
  b.sway = 0;
}

/** Clumps on limbs from one fork: the crown of a tree, and the leaves that stand off it. */
function crownOn(b: GeoBuilder, rng: Rng, fork: readonly [number, number, number], crowns: readonly Crown[], trunkCol: string, limb: number, leafSize: number, tufts: number): void {
  const fine = GeoBuilder.leafFine;
  const was = b.surface;
  if (limb > 0) for (const [i, c] of crowns.entries()) {
    if (!fine && i > 2) break;
    b.sway = 0.1;
    bole(b, [fork, [(fork[0] + c.x) / 2 + rng.range(-0.1, 0.1), (fork[1] + c.y) / 2, (fork[2] + c.z) / 2], [c.x, c.y, c.z]], limb, limb * 0.4, trunkCol, 0, 5);
  }
  b.sway = 1;
  b.surface = Surf.Leaf;
  const leaves = new Leaves();
  for (const c of crowns) {
    clump(b, c);
    leaves.tufts(rng, c, fine ? tufts : Math.round(tufts * 0.55), leafSize);
  }
  b.surface = Surf.None;
  b.closeOnly = true;
  leaves.into(b);
  b.closeOnly = false;
  b.surface = was;
  b.sway = 0;
}

/** A London plane: a tall pale trunk with bark flaking off in patches, and a high, deep crown turning at its edges. */
export function planeTree(b: GeoBuilder, rng: Rng, x: number, z: number, side: number, s = 1): void {
  const bark = '#9a937c';
  const th = rng.range(3.5, 4.2) * s;
  const lean = rng.range(-0.12, 0.12);
  bole(b, [[x, 0, z], [x + lean * 0.3, th * 0.4, z], [x + lean, th, z]], 0.21 * s, 0.14 * s, bark, 0.5, GeoBuilder.leafFine ? 8 : 6);
  if (GeoBuilder.leafFine) for (let i = 0; i < 7; i++) {
    // Where the bark has come away: olive and cream.
    const [a, y] = [rng.range(0, 6.28), rng.range(0.5, th * 0.9)];
    const rr = (0.2 - 0.06 * (y / th)) * s;
    b.ellipsoid(0.07 * s, rng.range(0.1, 0.2) * s, 0.02, x + lean * (y / th) + Math.cos(a) * rr, y, z + Math.sin(a) * rr, i % 2 ? '#cfc7a6' : '#6e6f55', 6, 0, Math.PI / 2 - a);
  }
  const leaf = pickR(rng, ['#5c7a34', '#6d8436', '#4e7036']);
  const [low, top] = [new THREE.Color(mix(leaf, '#16240e', 0.45)), new THREE.Color(mix(leaf, '#d8c860', 0.4))];
  const crowns: Crown[] = [];
  const spin = rng.range(0, 6);
  for (let i = 0; i < 6; i++) {
    const a = spin + i * 2.2;
    const up = i / 5;
    const out = (0.75 - 0.5 * up) * s;
    const size = (1.0 - 0.25 * up) * s;
    crowns.push({ x: x + lean + Math.cos(a) * out - side * 0.15, y: th + (0.5 + up * 2.3) * s, z: z + Math.sin(a) * out, rx: size, ry: size * 0.95, rz: size, seed: i * 1.7 + z, low, top: i % 3 === 1 ? new THREE.Color(mix(leaf, '#d89a3a', 0.45)) : top });
  }
  crownOn(b, rng, [x + lean, th - 0.1, z], crowns, bark, 0.075 * s, 0.4 * s, 26);
}

/** A street tree in winter: bare limbs forking twice, snow along their tops, and strings of small warm lamps wound round it. */
export function winterTree(b: GeoBuilder, glow: GeoBuilder, rng: Rng, x: number, z: number, s = 1, lamps = true): void {
  const bark = '#4a4038';
  const fine = GeoBuilder.leafFine;
  const th = rng.range(2.1, 2.6) * s;
  bole(b, [[x, 0, z], [x + 0.04, th * 0.5, z], [x, th, z]], 0.13 * s, 0.095 * s, bark, 0.5, fine ? 7 : 5);
  const lamp = (p: readonly [number, number, number]): void => glow.box(0.05, 0.05, 0.05, p[0], p[1], p[2], '#ffd9a0');
  if (lamps) for (let i = 0; i < (fine ? 16 : 8); i++) {
    const [a, y] = [i * 1.25, 0.5 + (i / (fine ? 16 : 8)) * (th - 0.5)];
    lamp([x + Math.cos(a) * 0.15 * s, y, z + Math.sin(a) * 0.15 * s]);
  }
  const spin = rng.range(0, 6);
  const N = fine ? 6 : 4;
  for (let i = 0; i < N; i++) {
    const a = spin + (i / N) * Math.PI * 2;
    const [ox, oz] = [Math.cos(a), Math.sin(a)];
    const out = rng.range(0.9, 1.3) * s;
    const up = rng.range(1.2, 1.9) * s;
    const from = [x, th - 0.05, z] as const;
    const mid = [x + ox * out * 0.5, th + up * 0.4, z + oz * out * 0.5] as const;
    const tip = [x + ox * out, th + up, z + oz * out] as const;
    b.sway = 0.1;
    bole(b, [from, mid, tip], 0.06 * s, 0.018 * s, bark, 0, 5);
    // Snow lies where a limb runs flat enough to hold it.
    bole(b, [[mid[0], mid[1] + 0.045 * s, mid[2]], [(mid[0] + tip[0]) / 2, (mid[1] + tip[1]) / 2 + 0.04 * s, (mid[2] + tip[2]) / 2]], 0.032 * s, 0.018 * s, '#eef2f8', 0, 4);
    for (let k = 0; k < (fine ? 3 : 1); k++) {
      const u = 0.45 + k * 0.22;
      const at = [mid[0] + (tip[0] - mid[0]) * u, mid[1] + (tip[1] - mid[1]) * u, mid[2] + (tip[2] - mid[2]) * u] as const;
      const b2 = a + (k % 2 ? 0.9 : -0.9);
      const end = [at[0] + Math.cos(b2) * 0.5 * s, at[1] + rng.range(0.4, 0.75) * s, at[2] + Math.sin(b2) * 0.5 * s] as const;
      b.sway = 0.2;
      bole(b, [at, end], 0.022 * s, 0.007 * s, bark, 0, 3);
      if (lamps) lamp([(at[0] + end[0]) / 2, (at[1] + end[1]) / 2, (at[2] + end[2]) / 2]);
    }
    if (lamps) lamp(mid), lamp([(mid[0] + tip[0]) / 2, (mid[1] + tip[1]) / 2 - 0.03, (mid[2] + tip[2]) / 2]);
  }
  b.sway = 0;
}

/** The mast tree of every Mumbai lane (false ashoka): a tall narrow column of drooping leaves. */
export function mastTree(b: GeoBuilder, rng: Rng, x: number, z: number, s = 1): void {
  const h = rng.range(5.2, 7) * s;
  bole(b, [[x, 0, z], [x + 0.03, h * 0.5, z], [x, h * 0.92, z]], 0.12 * s, 0.04 * s, '#6d6152', 0.4, 6);
  const leaf = pickR(rng, ['#2f6a34', '#3a7836', '#2c5f36']);
  const [low, top] = [new THREE.Color(mix(leaf, '#0c1e10', 0.5)), new THREE.Color(mix(leaf, '#b8d86a', 0.38))];
  const crowns: Crown[] = Array.from({ length: 5 }, (_, i) => {
    const u = i / 4;
    const w = (0.62 - 0.36 * u) * s;
    return { x: x + rng.range(-0.05, 0.05), y: 1.55 * s + u * (h - 1.7 * s), z: z + rng.range(-0.05, 0.05), rx: w, ry: (h / 5) * 0.86, rz: w, seed: i * 2.3 + z, low, top };
  });
  crownOn(b, rng, [x, 1, z], crowns, '#6d6152', 0, 0.42 * s, 22);
}

/** A gulmohar in flower: a wide flat umbrella, more scarlet than green. */
export function gulmohar(b: GeoBuilder, rng: Rng, x: number, z: number, side: number, s = 1): void {
  const bark = '#7b6a58';
  const th = rng.range(2.6, 3.1) * s;
  const fx = x - side * 0.2 * s;
  bole(b, [[x, 0, z], [x + side * 0.05, th * 0.5, z], [fx, th, z]], 0.24 * s, 0.15 * s, bark, 0.8, GeoBuilder.leafFine ? 8 : 6);
  const green = new THREE.Color('#1f4a20');
  const crowns: Crown[] = [{ x: fx, y: th + 1.35 * s, z, rx: 1.35 * s, ry: 0.6 * s, rz: 1.35 * s, seed: z, low: green, top: new THREE.Color('#d8452a') }];
  const spin = rng.range(0, 6);
  for (let i = 0; i < 5; i++) {
    const a = spin + (i / 5) * Math.PI * 2;
    const size = rng.range(0.85, 1.1) * s;
    crowns.push({ x: fx + Math.cos(a) * 1.45 * s, y: th + rng.range(0.85, 1.2) * s, z: z + Math.sin(a) * 1.45 * s, rx: size, ry: size * 0.5, rz: size, seed: i * 2.7 + z, low: green, top: new THREE.Color(i % 3 === 0 ? '#5f9438' : i % 3 === 1 ? '#e2562c' : '#cf3a26') });
  }
  crownOn(b, rng, [fx, th - 0.08, z], crowns, bark, 0.09 * s, 0.4 * s, 28);
}

/**
 * An old banyan: a trunk of many stems grown together, a wide low crown, and roots let down from its
 * boughs that sway. It stands at temples and village squares, on a round stone seat.
 */
export function banyan(b: GeoBuilder, rng: Rng, x: number, z: number, s = 1): void {
  const fine = GeoBuilder.leafFine;
  const was = b.surface;
  const bark = '#5d4c3a';
  // The seat round its foot: two courses of black stone, limewashed on the rim.
  b.surface = Surf.Rock;
  b.add(new THREE.CylinderGeometry(1.72 * s, 1.78 * s, 0.5 * s, 18).translate(0, 0.25 * s, 0), '#6e675c', x, 0, z);
  b.surface = Surf.Plaster;
  b.add(new THREE.CylinderGeometry(1.84 * s, 1.84 * s, 0.09 * s, 18).translate(0, 0.53 * s, 0), '#d9cdb2', x, 0, z);
  b.surface = Surf.Wood;
  const foot = 0.5 * s;
  const fork = 2.5 * s;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const r = 0.3 * s;
    const twist = a + 1.1;
    bole(b, [[x + Math.cos(a) * r * 1.5, foot, z + Math.sin(a) * r * 1.5], [x + Math.cos(a) * r, foot + 0.5 * s, z + Math.sin(a) * r], [x + Math.cos(twist) * r * 0.95, fork, z + Math.sin(twist) * r * 0.95]], 0.3 * s, 0.2 * s, bark, 0.5, 6);
  }
  const low = new THREE.Color('#173a1c');
  const crowns: Crown[] = [{ x, y: 4.6 * s, z, rx: 2.1 * s, ry: 1.35 * s, rz: 2 * s, seed: x, low, top: new THREE.Color('#7fae50') }];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rng.range(-0.15, 0.15);
    const r = rng.range(2.1, 2.7) * s;
    const size = rng.range(1.15, 1.5) * s;
    crowns.push({ x: x + Math.cos(a) * r, y: rng.range(3.6, 4.3) * s, z: z + Math.sin(a) * r * 0.85, rx: size, ry: size * 0.72, rz: size, seed: i * 1.9, low, top: new THREE.Color(i % 2 ? '#6b9c46' : '#8bb858') });
  }
  for (const [i, c] of crowns.entries()) {
    if (!i) continue;
    const mid = [x + (c.x - x) * 0.55, fork + (c.y - fork) * 0.6, z + (c.z - z) * 0.55] as const;
    bole(b, [[x, fork - 0.2 * s, z], mid, [c.x, c.y, c.z]], 0.2 * s, 0.07 * s, bark, 0, 5);
    // Roots hang from the bough in the open air; a few have reached the ground and thickened.
    for (let k = 0; k < (fine ? 4 : 2); k++) {
      const u = rng.range(0.45, 0.95);
      const [hx, hz] = [x + (c.x - x) * u + rng.range(-0.12, 0.12) * s, z + (c.z - z) * u + rng.range(-0.12, 0.12) * s];
      const hy = fork + (c.y - fork) * u;
      const len = rng.range(0.9, 1.9) * s;
      // Each swings from its top end: only the lower half of it gives.
      b.sway = 0;
      bole(b, [[hx, hy, hz], [hx, hy - len * 0.45, hz]], 0.022 * s, 0.018 * s, '#7a6850', 0, 3);
      b.sway = 0.3;
      bole(b, [[hx, hy - len * 0.45, hz], [hx + 0.02, hy - len, hz]], 0.018 * s, 0.006 * s, '#8d7a5e', 0, 3);
      b.sway = 0;
    }
  }
  b.sway = 1;
  b.surface = Surf.Leaf;
  const leaves = new Leaves();
  for (const [i, c] of crowns.entries()) {
    clump(b, c);
    leaves.tufts(rng, c, fine ? (i ? 40 : 60) : i ? 22 : 30, (fine ? 0.44 : 0.58) * s);
  }
  b.surface = Surf.None;
  b.closeOnly = true;
  leaves.into(b);
  b.closeOnly = false;
  b.sway = 0;
  // Red and yellow threads, tied round the trunk by everyone who has wished for something here.
  for (let i = 0; i < 5; i++) b.add(new THREE.TorusGeometry(0.56 * s, 0.022 * s, 4, 14).rotateX(Math.PI / 2 + (i % 2 ? 0.05 : -0.04)), i % 2 ? '#d8a02a' : '#b8322a', x, foot + (0.62 + i * 0.075) * s, z);
  b.surface = was;
}

/** A low flowering shrub (bougainvillea, hibiscus): leafy mound with bright flower clusters. */
/** With `glow` (night), the flowers are self-lit and shine softly in the dark. */
export function shrub(b: GeoBuilder, rng: Rng, x: number, z: number, s = 1, glow?: GeoBuilder): void {
  const leaf = pickR(rng, ['#2f6b34', '#3f7d3a', '#356f30']);
  const flower = pickR(rng, ['#e0408a', '#f06a3a', '#f2c23a', '#f4f0e8', '#c04ad0']);
  b.sway = 0.35;
  const was = b.surface;
  b.surface = Surf.Leaf;
  const low = new THREE.Color(mix(leaf, '#0e2010', 0.45));
  const top = new THREE.Color(mix(leaf, '#b4d878', 0.36));
  const mounds: Crown[] = [
    { x, y: 0.3 * s, z, rx: 0.68 * s, ry: 0.6 * s, rz: 0.6 * s, seed: x + z, low, top },
    { x: x + 0.52 * s, y: 0.24 * s, z: z + 0.16 * s, rx: 0.46 * s, ry: 0.42 * s, rz: 0.44 * s, seed: x + 2, low, top },
    { x: x - 0.5 * s, y: 0.22 * s, z: z - 0.14 * s, rx: 0.42 * s, ry: 0.4 * s, rz: 0.42 * s, seed: x + 5, low, top: new THREE.Color(leaf) },
  ];
  const leaves = new Leaves();
  for (const [i, m] of mounds.entries()) {
    const g = new THREE.IcosahedronGeometry(1, 0);
    b.add(g.scale(m.rx * 0.9, m.ry * 0.9, m.rz * 0.9), `#${low.clone().lerp(top, 0.3).getHexString()}`, m.x, m.y, m.z);
    leaves.tufts(rng, m, GeoBuilder.leafFine ? (i ? 20 : 30) : i ? 15 : 22, (GeoBuilder.leafFine ? 0.36 : 0.4) * s);
  }
  b.surface = Surf.None;
  leaves.into(b);
  const n = new THREE.Vector3();
  for (let i = 0; i < 9; i++) {
    const m = mounds[i % 3]!;
    n.set(rng.range(-1, 1), rng.range(0.35, 1), rng.range(-0.4, 1)).normalize();
    const at = [m.x + n.x * m.rx * 1.12, m.y + n.y * m.ry * 1.12, m.z + n.z * m.rz * 1.12] as const;
    if (glow) glow.blob(0.07 * s, ...at, mix(flower, '#ffffff', 0.35));
    else b.add(petals(0.1 * s), i % 4 ? flower : mix(flower, '#ffffff', 0.3), ...at, n.z * 0.9, 0, -n.x * 0.9);
  }
  b.surface = was;
  b.sway = 0;
}

/**
 * Tufts of tall grass and wild flowers scattered over a strip of verge. Each tuft is three
 * crossed blades; the tips sway.
 */
export function verge(b: GeoBuilder, rng: Rng, x0: number, x1: number, z0: number, z1: number, count: number, dry = false, glow?: GeoBuilder): void {
  const greens = dry ? ['#9a8a4a', '#a8964e', '#7f7a40'] : ['#4f8a3a', '#5f9a40', '#3f7a34', '#6fa848'];
  const flowers = ['#f2c23a', '#f4f0e8', '#e0708a', '#b89af0', '#f08a3a'];
  for (let i = 0; i < count; i++) {
    const x = rng.range(Math.min(x0, x1), Math.max(x0, x1));
    const z = rng.range(Math.min(z0, z1), Math.max(z0, z1));
    const col = pickR(rng, greens);
    const h = rng.range(0.35, 0.7);
    b.sway = 0.5;
    for (let k = 0; k < 3; k++) {
      const g = foldStrip(h, 0.06, 0.01, 0.2);
      g.rotateX(Math.PI / 2 - rng.range(0.1, 0.45));
      g.rotateY((k / 3) * Math.PI * 2 + rng.range(0, 1));
      b.add(g, k === 0 ? col : mix(col, '#c8e07a', 0.25), x, 0, z);
    }
    if (rng.chance(0.35)) {
      // At night some wild flowers glow: pale cyan and peach points in the grass.
      if (glow && rng.chance(0.6)) glow.blob(0.08, x, h * 0.9, z, pickR(rng, ['#9ff4e4', '#ffe0b0', '#d8c8ff']));
      else {
        const [fx, col2] = [x + rng.range(-0.1, 0.1), pickR(rng, flowers)];
        b.add(petals(rng.range(0.055, 0.085)), col2, fx, h * 0.9, z, rng.range(-0.1, 0.5), rng.range(0, 6), rng.range(-0.3, 0.3));
        b.add(new THREE.ConeGeometry(0.022, 0.02, 5), col2 === '#f2c23a' ? '#8a5a1e' : '#f2c23a', fx, h * 0.9 + 0.022, z);
      }
    }
    b.sway = 0;
  }
}

/**
 * A sward of standing grass: single blades, dark at the root and pale at the tip, that bow to the
 * wind from the root up. Each is one triangle turned towards the oncoming traffic, lit from above like
 * the ground it stands on, so a field reads as one soft surface. They sink into the ground with
 * distance (a sway above 1 tells the street shader, see BLADE_SWAY) before the far view drops them.
 * `free` says whether a spot is clear of houses, wrecks and the like.
 */
export function sward(b: GeoBuilder, rng: Rng, x0: number, x1: number, z0: number, z1: number, count: number, ground: string, free: (x: number, z: number) => boolean): void {
  const pos: number[] = [];
  const col: number[] = [];
  const nor: number[] = [];
  const sway: number[] = [];
  const [root, tip, c] = [new THREE.Color(), new THREE.Color(), new THREE.Color()];
  // In clumps: a few blades from one spot, with bare earth between.
  for (let left = count; left > 0;) {
    const cx = x0 + (x1 - x0) * rng.next() ** 1.35;
    const cz = rng.range(z0, z1);
    const n = rng.int(5, 11);
    left -= n;
    if (!free(cx, cz)) continue;
    const tall = rng.range(0.24, 0.5) * (rng.chance(0.15) ? 1.45 : 1);
    root.set(ground).multiplyScalar(0.62);
    tip.set(ground).lerp(c.set(rng.chance(0.25) ? '#f0e08a' : '#c4e07c'), rng.range(0.3, 0.6));
    for (let k = 0; k < n; k++) {
      const [x, z] = [cx + rng.range(-0.24, 0.24), cz + rng.range(-0.24, 0.24)];
      const yaw = rng.range(-0.9, 0.9);
      const [h, w] = [tall * rng.range(0.6, 1.1), rng.range(0.022, 0.042)];
      const [dx, dz] = [Math.cos(yaw) * w, -Math.sin(yaw) * w];
      const lean = rng.range(-0.35, 0.35) * h;
      pos.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x + lean, h, z + rng.range(-0.2, 0.2) * h);
      col.push(root.r, root.g, root.b, root.r, root.g, root.b, tip.r, tip.g, tip.b);
      nor.push(0, 1, 0, 0, 1, 0, Math.sin(yaw) * 0.35, 1, Math.cos(yaw) * 0.35);
      sway.push(0, 0, BLADE_SWAY);
    }
  }
  if (!pos.length) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('sway', new THREE.Float32BufferAttribute(sway, 1));
  const was = b.surface;
  b.surface = Surf.Blade;
  b.closeOnly = true;
  b.addPainted(g);
  b.closeOnly = false;
  b.surface = was;
}

/** The sway of a grass blade's tip (over 1.4 to the street shader). Leaves and fronds stay under that; wires are 2. */
export const BLADE_SWAY = 1.5;

/** A wild flower's head: five petals round a point, cupped a little, seen from above and from behind. */
function petals(r: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const at = (i: number): [number, number, number] => {
    const a = (i / 10) * Math.PI * 2;
    const k = i % 2 ? r * 0.34 : r;
    return [Math.cos(a) * k, i % 2 ? 0.004 : r * 0.34, Math.sin(a) * k];
  };
  for (let i = 0; i < 10; i++) {
    const [p, q] = [at(i), at((i + 1) % 10)];
    pos.push(0, 0, 0, ...q, ...p, 0, -0.004, 0, ...p, ...q);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Hill pine colours: deep blue-green forest, and the bright lime of young pines in the sun. */
export const PINE_DEEP = ['#2c4f50', '#2a4a52', '#31574f', '#27454c'] as const;
export const PINE_LIME = ['#7aa83e', '#86b343', '#6f9c3a'] as const;

/**
 * A stylised hill pine: a red-brown trunk under tiers of drooping boughs, each tier smaller and
 * paler toward the sunlit tip. About 130 triangles, 50 on Low, far fewer than a leafy crown, so
 * forests of them stay cheap. `y` is the ground under it.
 */
export function conePine(b: GeoBuilder, rng: Rng, x: number, y: number, z: number, s = 1, palette: readonly string[] = PINE_DEEP): void {
  const was = b.surface;
  b.surface = Surf.Wood;
  const spin = rng.range(0, Math.PI);
  // Turned with the tiers, so two trunks side by side never share a face plane.
  b.add(new THREE.CylinderGeometry(0.07 * s, 0.13 * s, 1.1 * s, 5).translate(0, 0.55 * s, 0), '#7a4232', x, y, z, 0, spin, 0);
  const base = pickR(rng, palette);
  const tip = mix(base, palette === PINE_LIME ? '#d8ec7a' : '#9fc070', 0.42);
  // Low graphics (coarse leaves): fewer, plainer tiers.
  const low = !GeoBuilder.leafFine;
  const tiers = low ? 3 : s > 1.15 ? 6 : 5;
  const points = low ? 6 : 9;
  const [shade, lit, crest] = [new THREE.Color(), new THREE.Color(), new THREE.Color()];
  const f = new Leaves();
  let ty = y + 0.62 * s;
  const rise = (2.7 * s) / tiers;
  for (let i = 0; i < tiers; i++) {
    const k = i / (tiers - 1);
    // Every tier is a ring of drooping boughs: long points with a notch between, dark up by the
    // trunk where the next tier shades them and light at the ends.
    const r = (1.12 - k * 0.78) * s;
    const h = rise * (1.75 - k * 0.15);
    crest.set(mix(base, tip, 0.25 + k * 0.75));
    shade.copy(crest).multiplyScalar(0.5);
    lit.copy(crest).multiplyScalar(0.86);
    const a0 = spin + i * 0.61;
    const rim = Array.from({ length: points * 2 }, (_, j) => {
      const a = a0 + (j / (points * 2)) * Math.PI * 2;
      const out = j % 2 ? r * 0.66 : r * (0.94 + 0.12 * Math.sin(j * 5.1 + i * 2.3 + x));
      return { x: x + Math.cos(a) * out, y: ty - (j % 2 ? -0.1 : 0.12) * s, z: z + Math.sin(a) * out, a, point: j % 2 === 0 };
    });
    const top = [x, ty + h, z];
    const give = 0.25 + k * 0.75;
    for (const [j, p] of rim.entries()) {
      const q = rim[(j + 1) % rim.length]!;
      const nn = (a: number, u: number): number[] => [Math.cos(a) * 0.85, u, Math.sin(a) * 0.85];
      const [cp, cq] = [p.point ? crest : lit, q.point ? crest : lit];
      const m = (p.a + (q.a < p.a ? q.a + Math.PI * 2 : q.a)) / 2;
      f.tri([...top, q.x, q.y, q.z, p.x, p.y, p.z], [...nn(m, 0.75), ...nn(q.a, 0.6), ...nn(p.a, 0.6)], [i === tiers - 1 ? crest : shade, cq, cp], [give * 0.4, give, give]);
      // The dark underside of the lowest boughs, which is all that is seen of it from the ground.
      if (!i && !low) f.tri([x, ty + 0.25 * s, z, p.x, p.y, p.z, q.x, q.y, q.z], [0, -1, 0, 0, -1, 0, 0, -1, 0], [shade, shade, shade], [0, give, give]);
    }
    ty += rise;
  }
  b.surface = Surf.None;
  f.into(b);
  b.sway = 0;
  b.surface = was;
}
