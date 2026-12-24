import * as THREE from 'three';
import { Rng } from '../core/rng';
import type { SetKit } from './checkpoints';
import { banyan, shrub, verge } from './flora';
import { GeoBuilder } from './geo';
import { Surf } from './surfaces';

/**
 * What stands and lies about a hill temple, on foot and at the story's stops: the paved yard with its
 * lighter way to the steps, rangoli, flower beds along the walls, tulsi in its painted pedestal, tall lamp
 * towers, saffron flags on bamboo and clay lamps along the way.
 */

const STONE = ['#8f8676', '#988f7e', '#857c6c', '#a0967f', '#8a8272'] as const;
const WAY = ['#b3a78e', '#bcb097', '#aa9e86'] as const;

/** Flat stones, one shape: each a rectangle lying at `y`, its corners cut a little. */
class Slabs {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];
  private readonly c = new THREE.Color();

  add(x: number, z: number, w: number, l: number, y: number, col: string, shade = 1): void {
    this.c.set(col).multiplyScalar(shade);
    const [a, b, k] = [w / 2, l / 2, Math.min(w, l) * 0.09];
    const ring: Array<[number, number]> = [[-a + k, -b], [a - k, -b], [a, -b + k], [a, b - k], [a - k, b], [-a + k, b], [-a, b - k], [-a, -b + k]];
    for (let i = 1; i < 7; i++) {
      this.pos.push(x + ring[0]![0], y, z + ring[0]![1], x + ring[i + 1]![0], y, z + ring[i + 1]![1], x + ring[i]![0], y, z + ring[i]![1]);
      for (let q = 0; q < 3; q++) this.col.push(this.c.r, this.c.g, this.c.b);
    }
  }

  into(b: GeoBuilder): void {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(this.pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    b.addPainted(g);
  }
}

/** Courses of stones over x0..x1, z0..z1 (z0 the further), the joints of each course off the last one's. */
function pave(s: Slabs, rng: Rng, x0: number, x1: number, z0: number, z1: number, size: number, y: number, cols: readonly string[], there: (x: number, z: number) => boolean = () => true): void {
  const rows = Math.max(1, Math.round((z1 - z0) / (size * 0.72)));
  const l = (z1 - z0) / rows;
  for (let r = 0; r < rows; r++) {
    const z = z0 + (r + 0.5) * l;
    for (let x = x0 - (r % 2 ? size * 0.5 : 0); x < x1 - 0.05;) {
      const w = size * rng.range(0.78, 1.25);
      const [a, e] = [Math.max(x, x0), Math.min(x + w, x1)];
      x += w;
      const mid = (a + e) / 2;
      if (e - a < 0.14 || !there(mid, z)) continue;
      s.add(mid, z, e - a - 0.045, l - 0.045, y + rng.range(0, 0.004), cols[Math.floor(rng.next() * cols.length)]!, rng.range(0.9, 1.06));
    }
  }
}

/** A rangoli: rings of petals in coloured powder, laid flat. */
export function rangoli(b: GeoBuilder, x: number, z: number, r: number, y: number, turn = 0): void {
  const was = b.surface;
  b.surface = Surf.None;
  const petal = (len: number, wide: number, col: string, a: number, from: number, up: number): void => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.quadraticCurveTo(wide, len * 0.55, 0, len);
    s.quadraticCurveTo(-wide, len * 0.55, 0, 0);
    b.add(new THREE.ShapeGeometry(s, 3).rotateX(-Math.PI / 2).translate(0, 0, -from).rotateY(a), col, x, y + up, z);
  };
  const ring = (at: number, w: number, col: string, up: number): void => b.add(new THREE.RingGeometry(at - w, at, 28).rotateX(-Math.PI / 2), col, x, y + up, z);
  ring(r, r * 0.05, '#efe8d8', 0.001);
  for (let i = 0; i < 12; i++) petal(r * 0.42, r * 0.17, i % 2 ? '#d8743a' : '#c84a68', turn + (i / 12) * Math.PI * 2, r * 0.5, 0.002);
  ring(r * 0.5, r * 0.05, '#efe8d8', 0.003);
  for (let i = 0; i < 8; i++) petal(r * 0.36, r * 0.16, i % 2 ? '#e8b838' : '#f0e2c0', turn + ((i + 0.5) / 8) * Math.PI * 2, r * 0.1, 0.004);
  b.add(new THREE.CircleGeometry(r * 0.12, 12).rotateX(-Math.PI / 2), '#c84a3a', x, y + 0.005, z);
  b.surface = was;
}

/** A clay lamp on the ground with its small flame. */
export function diya(b: GeoBuilder, glow: GeoBuilder, x: number, y: number, z: number, s = 1): void {
  b.lathe([[0.001, 0.004], [0.034, 0.002], [0.062, 0.03], [0.052, 0.034], [0.03, 0.014], [0.001, 0.012]], x, y, z, '#a8562e', s, 9);
  glow.add(new THREE.SphereGeometry(0.014 * s, 6, 5).scale(1, 2.1, 1), '#ffcf72', x + 0.03 * s, y + 0.055 * s, z);
}

/** Tulsi, in the painted pedestal every courtyard has: four niches, a cornice, the plant on top and a lamp before it. */
export function tulsi(b: GeoBuilder, glow: GeoBuilder, x: number, z: number, ry = 0): void {
  const [t, g] = [new GeoBuilder(), new GeoBuilder()];
  t.surface = Surf.Rock;
  t.rbox(1.12, 0.16, 1.12, 0, 0.08, 0, '#7a7266', 0.03, 1);
  t.rbox(0.92, 0.14, 0.92, 0, 0.23, 0, '#8a8272', 0.03, 1);
  t.surface = Surf.Plaster;
  t.rbox(0.62, 0.74, 0.62, 0, 0.67, 0, '#c8502e', 0.03, 1);
  t.rbox(0.8, 0.09, 0.8, 0, 1.08, 0, '#f0e2c0', 0.02, 1);
  t.rbox(0.7, 0.14, 0.7, 0, 1.19, 0, '#d8862a', 0.02, 1);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const [nx, nz] = [Math.sin(a), Math.cos(a)];
    t.add(new THREE.BoxGeometry(0.34, 0.46, 0.02), '#f0e2c0', nx * 0.315, 0.68, nz * 0.315, 0, a, 0);
    t.add(new THREE.CircleGeometry(0.12, 14), '#e8a02e', nx * 0.328, 0.7, nz * 0.328, 0, a, 0);
    t.add(new THREE.CircleGeometry(0.06, 10), '#b8322a', nx * 0.331, 0.7, nz * 0.331, 0, a, 0);
    for (const s of [-1, 1]) t.rbox(0.09, 0.2, 0.09, (nx * 0.31 + nz * s * 0.31) * (s > 0 ? 1 : 0), 1.32, (nz * 0.31 - nx * s * 0.31) * (s > 0 ? 1 : 0), '#f0e2c0', 0.02, 1);
  }
  t.surface = Surf.Generic;
  t.cylinder(0.27, 0.04, 0, 1.27, 0, '#4a3526', 12);
  const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z);
  diya(t, g, 0.12, 0.3, 0.4, 1.2);
  // The plant itself: a small dense bush on a woody stem.
  const p = new GeoBuilder();
  shrub(p, new Rng(77), 0, 0, 0.5);
  t.cylinder(0.02, 0.25, 0, 1.38, 0, '#5a4a34', 6);
  b.addBuilt(t.build(), m);
  b.addBuilt(p.build(), new THREE.Matrix4().makeTranslation(x, 1.36, z));
  glow.addBuilt(g.build(), m);
}

/** A deepstambha: a tall tapering tower of dressed stone with brackets for lamps all the way up, `lit` or not. */
export function lampTower(b: GeoBuilder, glow: GeoBuilder, x: number, z: number, h: number, lit: boolean): void {
  const was = b.surface;
  b.surface = Surf.Rock;
  b.rbox(1.0, 0.24, 1.0, x, 0.12, z, '#7a7266', 0.03, 1);
  b.add(new THREE.CylinderGeometry(0.42, 0.48, 0.3, 8).translate(0, 0.39, 0), '#8a8272', x, 0, z);
  const [r0, r1] = [0.32, 0.17];
  b.add(new THREE.CylinderGeometry(r1, r0, h - 0.54, 8).translate(0, h / 2 + 0.27, 0), '#8f8676', x, 0, z);
  const rows = Math.round((h - 1.1) / 0.42);
  for (let i = 0; i < rows; i++) {
    const y = 0.95 + i * 0.42;
    const r = r0 + ((r1 - r0) * (y - 0.54)) / (h - 0.54);
    b.add(new THREE.CylinderGeometry(r + 0.03, r + 0.04, 0.05, 8), '#7d7464', x, y - 0.1, z);
    for (let k = 0; k < 8; k++) {
      const a = ((k + (i % 2) * 0.5) / 8) * Math.PI * 2;
      const [px, pz] = [x + Math.sin(a) * (r + 0.09), z + Math.cos(a) * (r + 0.09)];
      b.add(new THREE.BoxGeometry(0.1, 0.045, 0.17), '#a0967f', px, y, pz, 0, a, 0);
      if (lit) glow.add(new THREE.SphereGeometry(0.02, 5, 4).scale(1, 2.2, 1), k % 3 ? '#ffc45e' : '#ffd98a', px + Math.sin(a) * 0.03, y + 0.065, pz + Math.cos(a) * 0.03);
    }
  }
  b.add(new THREE.CylinderGeometry(0.3, r1 + 0.02, 0.16, 8), '#a0967f', x, h + 0.06, z);
  b.add(new THREE.SphereGeometry(0.14, 10, 7), '#c8963a', x, h + 0.24, z);
  b.surface = was;
}

/** A long saffron pennant on a bent bamboo, out in the wind. */
export function flagPole(b: GeoBuilder, x: number, z: number, h: number, seed = 0): void {
  const was = b.surface;
  b.surface = Surf.Wood;
  const lean = Math.sin(seed * 5.1) * 0.12;
  b.tube([[x, 0, z], [x + lean * 0.3, h * 0.5, z], [x + lean, h, z]], 0.034, '#b0905a', 0.4, 6);
  b.surface = Surf.Fabric;
  // Split at the tail; each stretch of it gives more to the wind than the last.
  const [pos, sway]: [number[], number[]] = [[], []];
  const n = 7;
  const at = (i: number, top: boolean): [number, number, number] => {
    const u = i / n;
    const tall = 0.62 * (1 - u * 0.35);
    return [x + lean + 0.03 + u * 1.55, h - 0.12 - (top ? 0 : tall) - u * u * 0.22 + (top ? 0 : 0), z + Math.sin(u * 7 + seed) * 0.09 * u];
  };
  const tri = (p: ReadonlyArray<[number, number, number]>, w: readonly number[]): void => {
    for (const o of [[0, 1, 2], [0, 2, 1]]) for (const i of o) {
      pos.push(...p[i]!);
      sway.push(w[i]!);
    }
  };
  for (let i = 0; i < n; i++) {
    const [a, c] = [(i / n) * 1.3, ((i + 1) / n) * 1.3];
    if (i === n - 1) {
      const mid: [number, number, number] = [at(i, true)[0], (at(i, true)[1] + at(i, false)[1]) / 2, at(i, true)[2]];
      tri([at(i, true), mid, at(n, true)], [a, a, c]);
      tri([mid, at(i, false), at(n, false)], [a, a, c]);
      continue;
    }
    tri([at(i, true), at(i, false), at(i + 1, false)], [a, a, c]);
    tri([at(i, true), at(i + 1, false), at(i + 1, true)], [a, c, c]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const c = new THREE.Color(seed % 3 === 1 ? '#f0941e' : '#e8641e');
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => [c.r, c.g, c.b][i % 3]!), 3));
  g.setAttribute('sway', new THREE.Float32BufferAttribute(sway, 1));
  b.addPainted(g);
  b.surface = was;
}

/** Petals and leaves that have come to lie round a spot. */
export function strewn(b: GeoBuilder, rng: Rng, x: number, z: number, r: number, n: number, y: number, cols: readonly string[]): void {
  const was = b.surface;
  b.surface = Surf.None;
  for (let i = 0; i < n; i++) {
    const [a, d, s] = [rng.range(0, Math.PI * 2), Math.sqrt(rng.next()) * r, rng.range(0.035, 0.065)];
    b.add(new THREE.CircleGeometry(s, 5).scale(1, 0.6, 1).rotateX(-Math.PI / 2), cols[Math.floor(rng.next() * cols.length)]!, x + Math.cos(a) * d, y + rng.range(0, 0.004), z + Math.sin(a) * d, 0, rng.range(0, 6), 0);
  }
  b.surface = was;
}

const FALLEN = ['#f0941e', '#f4c430', '#d8602a', '#c8a03a', '#7a8a3a'] as const;

/** A stone trough with marigolds, or a broad urn, where a boulder would look like a boulder. */
export function planter(b: GeoBuilder, rng: Rng, x: number, z: number, hw: number): void {
  const was = b.surface;
  b.surface = Surf.Rock;
  b.lathe([[hw * 0.62, 0], [hw * 0.7, 0.05], [hw * 0.55, 0.12], [hw * 0.92, 0.42], [hw, 0.52], [hw * 0.88, 0.54], [hw * 0.8, 0.46], [0.001, 0.45]], x, 0, z, '#a0967f', 1, 14);
  b.surface = Surf.Generic;
  const p = new GeoBuilder();
  shrub(p, rng, 0, 0, hw * 1.25);
  b.addBuilt(p.build(), new THREE.Matrix4().makeTranslation(x, 0.4, z));
  b.surface = was;
}

/** The yard of the on-foot temple, `W` x `D` from the road at z = 0: paving, the way in, beds, flags and lamps. */
export function templeGround(b: GeoBuilder, glow: GeoBuilder, W: number, D: number): void {
  const rng = new Rng(W * 31 + D);
  const fine = GeoBuilder.leafFine;
  const half = W / 2;
  const [bed, way] = [1.15, 2.15];
  // Earth and moss show between the stones.
  b.surface = Surf.Sand;
  b.box(W, 0.04, D, 0, -0.03, -D / 2, '#4f5136');
  b.surface = Surf.Concrete;
  const s = new Slabs();
  const [far, near] = [-D + 0.3, 0];
  // Here and there a stone has gone, and grass has the place.
  const bare: Array<[number, number]> = [];
  const there = (x: number, z: number): boolean => {
    if (Math.abs(Math.sin(x * 12.9 + z * 78.2) * 43758.5) % 1 > 0.035) return true;
    bare.push([x, z]);
    return false;
  };
  for (const side of [-1, 1]) {
    const [a, e] = side < 0 ? [-half + bed, -way - 0.28] : [way + 0.28, half - bed];
    pave(s, rng, a, e, far + bed, near, 1.25, 0.003, STONE, there);
  }
  // The way from the gate to the steps: paler, finer stones between two kerbs.
  pave(s, rng, -way, way, -D + 9.4, near, 0.86, 0.006, WAY);
  pave(s, rng, -way, way, far + bed, -D + 9.4, 1.25, 0.003, STONE);
  s.into(b);
  b.surface = Surf.Rock;
  for (const side of [-1, 1]) {
    for (let z = 2.9; z < D - 9.5; z += 1.3) b.rbox(0.2, 0.09, 1.24, side * (way + 0.13), 0.025, -z - 0.6, '#c2b69c', 0.025, 1);
    // A bed along each wall, edged in brick set on its corner.
    for (let z = 0.6; z < D - 1.2; z += 1.05) b.rbox(0.13, 0.16, 1.0, side * (half - bed), 0.03, -z - 0.5, z % 2.1 < 1.05 ? '#a86a48' : '#9a6042', 0.02, 1);
  }
  b.surface = Surf.Grass;
  for (const side of [-1, 1]) b.box(bed - 0.1, 0.05, D - 1, side * (half - bed / 2 + 0.04), 0, -D / 2, '#54602f');
  b.box(W, 0.05, bed - 0.2, 0, 0, -D + bed / 2 - 0.05, '#54602f');
  b.surface = Surf.Generic;
  for (const side of [-1, 1]) {
    for (let z = 3; z < D - 2; z += fine ? 2.6 : 4.2) shrub(b, rng, side * (half - bed * 0.45), -z - rng.range(0, 1.2), rng.range(0.55, 0.8));
    verge(b, rng, side * (half - bed + 0.15), side * (half - 0.15), -1, -D + 1, fine ? 46 : 18);
  }
  for (let x = -half + 2; x < half - 1; x += fine ? 2.3 : 3.6) if (Math.abs(x) > 3.4) shrub(b, rng, x, -D + 0.62, rng.range(0.55, 0.85));
  verge(b, rng, -half + 1, half - 1, -D + 0.25, -D + 1, fine ? 30 : 12);
  // Grass and small flowers have come up where the stones have gone.
  for (const [x, z] of bare) verge(b, rng, x - 0.42, x + 0.42, z - 0.32, z + 0.32, fine ? 11 : 6);
  // Flags on tall bamboo by the piers of both walls.
  for (const [i, z] of [5.5, 12.5, 19.5, 26.5].entries()) if (z < D - 3) for (const side of [-1, 1]) flagPole(b, side * (half - 0.35), -z, 4.6 + ((i * 3 + (side > 0 ? 1 : 0)) % 3) * 0.35, i * 2 + side);
  // Rangoli on the way in and before the steps, clay lamps along the kerbs, what the last worshippers dropped.
  rangoli(b, 0, -5.3, 1.35, 0.014);
  rangoli(b, 0, -D + 10.9, 1.7, 0.014, 0.2);
  for (let z = 4; z < D - 9.8; z += 2.3) for (const side of [-1, 1]) diya(b, glow, side * (way + 0.13), 0.07, -z, 1.25);
  strewn(b, rng, 0, -D + 9.6, 2.6, fine ? 90 : 30, 0.016, FALLEN);
  for (const z of [11, 16, 21]) strewn(b, rng, rng.range(-1, 1), -z, 1.8, fine ? 34 : 12, 0.016, FALLEN);
}

/** What stands round the temple at a story's stop (the temple itself is hillTemple, at x 5.6, z -13.2). */
export function templeStop(k: SetKit): void {
  const { b, glow } = k;
  const rng = new Rng(4242);
  const fine = GeoBuilder.leafFine;
  b.surface = Surf.Concrete;
  const s = new Slabs();
  pave(s, rng, -3.4, 9.6, -11.9, -9.15, 0.95, 0.012, STONE);
  pave(s, rng, 2.75, 8.6, -9.1, -8.25, 0.8, 0.016, WAY);
  s.into(b);
  b.surface = Surf.Generic;
  rangoli(b, 5.05, -8.72, 0.42, 0.022);
  strewn(b, rng, 5.2, -9.0, 1.7, fine ? 50 : 18, 0.022, FALLEN);
  // The banyan's shade beside it, with its seat; k.hold keeps wrecks and grass out of its roots.
  banyan(b, rng, -1.7, -13.6, 0.95);
  k.hold(-1.7, -13.6, 1.8, 1.8, 'banyan');
  tulsi(b, glow, 9.15, -10.1, 0.2);
  k.hold(9.15, -10.1, 0.6, 0.6, 'tulsi');
  flagPole(b, 1.75, -10.4, 5.4, 2);
  flagPole(b, 9.9, -12.2, 5.8, 4);
  // Saffron pennants from pole to pole, over the porch.
  b.surface = Surf.Fabric;
  for (const [i, u] of Array.from({ length: 21 }, (_, i) => [i, (i + 0.5) / 21] as const)) {
    const [x, z] = [1.75 + 8.15 * u, -10.4 - 1.8 * u];
    b.sway = 0.5;
    b.add(new THREE.CylinderGeometry(0.17, 0.17, 0.006, 3).rotateX(Math.PI / 2).rotateZ(Math.PI).scale(0.8, 1.15, 1), i % 2 ? '#e86a1a' : '#f0a020', x, 4.72 + u * 0.3 - Math.sin(u * Math.PI) * 0.5, z, 0, 0.21, 0);
    b.sway = 0;
  }
  b.tube(Array.from({ length: 12 }, (_, i) => {
    const u = i / 11;
    return [1.75 + 8.15 * u, 4.86 + u * 0.3 - Math.sin(u * Math.PI) * 0.5, -10.4 - 1.8 * u] as [number, number, number];
  }), 0.009, '#6a5434', 0, 4);
  b.surface = Surf.Generic;
  // A coping on the low wall, and lamps along it when the light goes.
  b.surface = Surf.Rock;
  for (const [x0, x1] of [[-3.6, 2.6], [8.8, 15]] as const) b.rbox(x1 - x0 + 0.1, 0.07, 0.52, (x0 + x1) / 2, 0.6, -8.9, '#a0967f', 0.02, 1);
  b.surface = Surf.Generic;
  for (const x of [-3.1, -1.9, -0.7, 0.5, 1.7, 2.45, 9.0, 10.2, 11.4]) diya(b, glow, x, 0.637, -8.86, 1.3);
  for (const [x, z] of [[-3.0, -10.6], [0.9, -9.8], [10.4, -9.9], [-4.6, -9.4]] as const) shrub(b, rng, x, z, 0.75);
}
