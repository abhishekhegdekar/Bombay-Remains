import * as THREE from 'three';
import type { GeoBuilder } from './geo';
import { Surf } from './surfaces';
import type { HairStyle, Look } from './rig';
import { shadeHex } from './tint';

/**
 * Hats, cloths and helmets, cut to the skull that wears them (its own figure's frame, +z ahead).
 * Each sits on real hair (hair.ts), which goes flat under it: `brim` is where a hat's edge runs.
 */
export interface Skull { rx: number; z0: number; z1: number; crown: number; eye: number }

type Hat = Extract<HairStyle, 'cap' | 'police' | 'topi' | 'gandhi' | 'beret' | 'headcloth' | 'turban' | 'veil' | 'helmet'>;

/** Height of a hat's edge, as shares of the way from the eyes to the crown: over the brow, and at the back. */
const EDGE: Record<Hat, readonly [front: number, back: number]> = {
  cap: [0.5, 0.2], police: [0.52, 0.34], topi: [0.66, 0.4], gandhi: [0.6, 0.4], beret: [0.56, 0.3],
  headcloth: [0.46, 0.1], turban: [0.42, 0.06], veil: [0.4, -2], helmet: [0.42, 0.1],
};
export const isHat = (h: HairStyle): h is Hat => h in EDGE;

/** How high the edge of a hat is at `z`, front to back. */
export function brim(hat: Hat, s: Skull, z: number): number {
  const [f, k] = EDGE[hat];
  const u = THREE.MathUtils.clamp((z - s.z0) / (s.z1 - s.z0), -0.2, 1.2);
  return s.eye + (s.crown - s.eye) * (k + (f - k) * u);
}

interface Ring {
  /** Up from the edge, metres. */
  up: number;
  /** Across and along, as multiples of the skull's own. */
  k: number;
  kz?: number;
  /** Pushed sideways and ahead. */
  x?: number;
  z?: number;
  colour?: string;
}

/** A soft closed shape through rings stacked from a hat's edge to its top. */
function loft(b: GeoBuilder, hat: Hat, s: Skull, rings: Ring[], colour: string, seg = 28, shape?: (a: number, r: number) => number): void {
  const c = (s.z0 + s.z1) / 2;
  const d = (s.z1 - s.z0) / 2;
  const pos: number[] = [];
  const at = (r: Ring, a: number, i: number): THREE.Vector3 => {
    const k = shape ? shape(a, i) : 1;
    const z = c + (r.z ?? 0) + Math.cos(a) * d * (r.kz ?? r.k) * k;
    // The tilt of the edge evens out towards the top.
    const level = brim(hat, s, c);
    const flat = i / (rings.length - 1);
    return new THREE.Vector3((r.x ?? 0) + Math.sin(a) * s.rx * r.k * k, THREE.MathUtils.lerp(brim(hat, s, z), level, flat * flat * 0.75) + r.up, z);
  };
  const by = new Map<string, number[]>();
  for (let i = 0; i + 1 < rings.length; i++) {
    const list = by.get(rings[i]!.colour ?? colour) ?? [];
    by.set(rings[i]!.colour ?? colour, list);
    for (let j = 0; j < seg; j++) {
      const [a0, a1] = [(j / seg) * Math.PI * 2, ((j + 1) / seg) * Math.PI * 2];
      const [p, q, r, t] = [at(rings[i]!, a0, i), at(rings[i]!, a1, i), at(rings[i + 1]!, a1, i + 1), at(rings[i + 1]!, a0, i + 1)];
      const n = pos.length / 3;
      for (const v of [p, q, r, p, r, t]) pos.push(v.x, v.y, v.z);
      list.push(n);
    }
  }
  const nor = softNormals(pos);
  for (const [col, quads] of by) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(quads.flatMap((n) => pos.slice(n * 3, n * 3 + 18)), 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(quads.flatMap((n) => nor.slice(n * 3, n * 3 + 18)), 3));
    b.add(g, col, 0, 0, 0);
  }
}

/** Normals that run smoothly over corners at one place. */
function softNormals(pos: number[]): number[] {
  const sum = new Map<string, THREE.Vector3>();
  const key = (i: number): string => `${Math.round(pos[i]! * 2e4)},${Math.round(pos[i + 1]! * 2e4)},${Math.round(pos[i + 2]! * 2e4)}`;
  const [a, e, f] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < pos.length; i += 9) {
    a.fromArray(pos, i);
    e.fromArray(pos, i + 3).sub(a);
    f.fromArray(pos, i + 6).sub(a);
    e.cross(f);
    for (const k of [i, i + 3, i + 6]) {
      const v = sum.get(key(k)) ?? new THREE.Vector3();
      sum.set(key(k), v.add(e));
    }
  }
  const out: number[] = [];
  for (let i = 0; i < pos.length; i += 3) {
    a.copy(sum.get(key(i))!).normalize();
    out.push(a.x, a.y, a.z);
  }
  return out;
}

/** A curved peak out over the eyes. */
function peak(b: GeoBuilder, hat: Hat, s: Skull, long: number, drop: number, colour: string, k = 1.1): void {
  const c = (s.z0 + s.z1) / 2;
  const d = (s.z1 - s.z0) / 2;
  const pos: number[] = [];
  const W = 12;
  const at = (j: number, r: number, y: number): THREE.Vector3 => {
    const a = ((j / W) * 2 - 1) * 1.02;
    const ahead = long * Math.cos((a / 1.02) * (Math.PI / 2)) ** 0.7;
    const z = c + Math.cos(a) * d * k + ahead * r;
    // It bows over from side to side and dips towards its lip.
    return new THREE.Vector3(Math.sin(a) * s.rx * k * (1 + 0.06 * r), brim(hat, s, c + Math.cos(a) * d * k) + 0.006 - drop * r * r - 0.012 * (a / 1.02) ** 2 * r + y, z);
  };
  for (const [y, over] of [[0.004, true], [0, false]] as const) for (let j = 0; j < W; j++) for (let i = 0; i < 3; i++) {
    const q = [at(j, i / 3, y), at(j, (i + 1) / 3, y), at(j + 1, (i + 1) / 3, y), at(j + 1, i / 3, y)];
    for (const n of over ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) pos.push(...q[n]!.toArray());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  b.add(g, colour, 0, 0, 0);
}

/** A point on a hat, `a` round from straight ahead (+ to the wearer's left), `up` over its edge, `k` out. */
function on(hat: Hat, s: Skull, a: number, up: number, k: number): [number, number, number] {
  const z = (s.z0 + s.z1) / 2 + (Math.cos(a) * (s.z1 - s.z0) * k) / 2;
  return [Math.sin(a) * s.rx * k, brim(hat, s, z) + up, z];
}

/** A length of twisted cloth round the head. `high` is how far up it rides at each turn. */
function wrap(b: GeoBuilder, hat: Hat, s: Skull, k: number, r: number, high: (a: number) => number, colour: string, low: boolean): void {
  const pts: Array<[number, number, number]> = [];
  const N = low ? 14 : 26;
  for (let i = 0; i <= N; i++) {
    // (The ends meet at the back.)
    const a = (i / N + 0.5) * Math.PI * 2;
    pts.push(on(hat, s, a, high(a), k));
  }
  b.tube(pts, r, colour, 0.02, low ? 6 : 9);
}

/** Draws what a look wears on its head. */
export function drawHat(b: GeoBuilder, L: Look, s: Skull, neck: { y: number; z: number }, low: boolean): void {
  const hat = L.hairStyle;
  if (!isHat(hat)) return;
  const was = b.surface;
  b.surface = Surf.Fabric;
  const seg = low ? 16 : 30;
  // The crown over the edge at the middle of the head.
  const h = s.crown - brim(hat, s, (s.z0 + s.z1) / 2);
  const dome = (k: number, lift: number, top: number, from = -0.004): Ring[] => {
    const out: Ring[] = [{ up: from, k: k * 0.97 }];
    const N = low ? 5 : 8;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      out.push({ up: (h + lift) * Math.sin((u * Math.PI) / 2), k: Math.max(0.001, k * (1 - u ** top) ** (1 / 2.1)) });
    }
    return out;
  };
  switch (hat) {
    case 'cap': {
      const c = L.cap ?? L.top2 ?? '#c8281f';
      loft(b, hat, s, dome(1.13, 0.02, 2.6), c, seg);
      wrap(b, hat, s, 1.135, 0.006, () => 0.006, shadeHex(c, 0.72), low);
      // Six panels sewn to a button.
      if (!low) for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI + Math.PI / 6;
        const pts: Array<[number, number, number]> = [];
        for (let q = 0; q <= 14; q++) {
          const u = (q / 14) * 2 - 1;
          const v = 1 - Math.abs(u);
          pts.push(on(hat, s, u < 0 ? a : a + Math.PI, (h + 0.0205) * Math.sin((v * Math.PI) / 2), Math.max(0.001, 1.132 * (1 - v ** 2.6) ** (1 / 2.1))));
        }
        // (Each point's height is from the edge under it: level it as the crown is levelled.)
        b.tube(pts.map(([x, y, z], q) => { const v = 1 - Math.abs((q / 14) * 2 - 1); const mid = brim(hat, s, (s.z0 + s.z1) / 2); return [x, y + (mid - brim(hat, s, z)) * v * v * 0.75, z] as [number, number, number]; }), 0.0016, shadeHex(c, 0.78), 0, 4);
      }
      b.ellipsoid(0.007, 0.004, 0.007, 0, s.crown + 0.021, (s.z0 + s.z1) / 2, shadeHex(c, 0.8), 8);
      peak(b, hat, s, 0.07, 0.016, shadeHex(c, 0.88), 1.13);
      break;
    }
    case 'police': {
      const c = L.cap ?? '#2a3450';
      // A stiff band, and the crown standing out over it, higher in front.
      loft(b, hat, s, [{ up: -0.004, k: 1.09 }, { up: 0, k: 1.11 }, { up: 0.032, k: 1.12 }, { up: 0.036, k: 1.13, colour: c }, { up: 0.058, k: 1.36, z: 0.004, colour: c }, { up: 0.067, k: 1.38, z: 0.004, colour: c }, { up: 0.076, k: 1.3, z: 0.002, colour: c }, { up: 0.082, k: 0.8, colour: c }, { up: 0.083, k: 0.001, colour: c }], shadeHex(c, 0.45), seg);
      b.surface = Surf.None;
      peak(b, hat, s, 0.052, 0.024, '#0f1014', 1.11);
      b.tube([-0.9, -0.5, 0, 0.5, 0.9].map((a) => on(hat, s, a, 0.009, 1.15)), 0.004, '#c9a24a', 0.02, 6);
      badge(b, on(hat, s, 0, 0.038, 1.2));
      break;
    }
    case 'topi': {
      const c = L.cap ?? '#f2efe6';
      loft(b, hat, s, [{ up: -0.003, k: 1.03 }, { up: 0, k: 1.07 }, { up: h * 0.55 + 0.008, k: 1.03 }, { up: h + 0.006, k: 0.9 }, { up: h + 0.015, k: 0.66 }, { up: h + 0.017, k: 0.001 }], c, seg);
      wrap(b, hat, s, 1.07, 0.0035, () => 0.003, shadeHex(c, 0.84), low);
      wrap(b, hat, s, 1.055, 0.0022, () => h * 0.32, shadeHex(c, 0.8), low);
      break;
    }
    case 'gandhi': {
      const c = L.cap ?? '#f2efe6';
      // Folded flat: upright sides that lean in to a creased top, a little higher over the brow and at the back.
      const c0 = (s.z0 + s.z1) / 2;
      const d = ((s.z1 - s.z0) / 2) * 1.1;
      const N = low ? 12 : 22;
      const pos: number[] = [];
      const at = (a: number, v: number): THREE.Vector3 => {
        const zz = Math.cos(a);
        const y = brim(hat, s, c0 + zz * d);
        const top = Math.max(s.crown + 0.012, y + 0.05) + 0.014 * zz * zz;
        // The last step is the crease between the two sides.
        const u = Math.min(1, v / 0.84);
        const wide = v > 0.99 ? 0.02 : 1 - 0.6 * u ** 2.6;
        return new THREE.Vector3(Math.sin(a) * s.rx * 1.1 * wide, THREE.MathUtils.lerp(y, top, u) - (v > 0.99 ? 0.012 : 0), c0 + zz * d * (1 + 0.03 * u - (v > 0.99 ? 0.05 : 0)));
      };
      for (let j = 0; j < N; j++) for (let i = 0; i < 6; i++) {
        const [a0, a1] = [(j / N) * Math.PI * 2, ((j + 1) / N) * Math.PI * 2];
        const q = [at(a0, i / 6), at(a1, i / 6), at(a1, (i + 1) / 6), at(a0, (i + 1) / 6)];
        for (const n of [0, 1, 2, 0, 2, 3]) pos.push(...q[n]!.toArray());
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(softNormals(pos), 3));
      b.add(g, c, 0, 0, 0);
      wrap(b, hat, s, 1.1, 0.0022, () => 0.004, shadeHex(c, 0.84), low);
      break;
    }
    case 'beret': {
      const c = L.cap ?? '#7a1f2b';
      // The band level round the head, the cloth pulled down over the right ear.
      loft(b, hat, s, [{ up: -0.004, k: 1.07 }, { up: 0, k: 1.09 }, { up: 0.015, k: 1.1 }, { up: 0.017, k: 1.12, colour: c }, { up: 0.032, k: 1.3, x: -0.01, z: -0.004, colour: c }, { up: h * 0.55 + 0.012, k: 1.33, x: -0.017, z: -0.006, colour: c }, { up: h + 0.008, k: 1.08, x: -0.013, z: -0.004, colour: c }, { up: h + 0.02, k: 0.6, x: -0.002, colour: c }, { up: h + 0.022, k: 0.001, colour: c }], shadeHex(c, 0.35), seg,
        // It stands up over the badge and hangs on the other side.
        (a, i) => (i < 4 ? 1 : 1 + 0.1 * Math.max(0, -Math.sin(a)) - 0.12 * Math.max(0, Math.sin(a))));
      badge(b, on(hat, s, 0.42, 0.035, 1.21));
      break;
    }
    case 'headcloth': {
      const c = L.cap ?? '#c8281f';
      loft(b, hat, s, dome(1.09, 0.012, 2.5), c, seg);
      // Rolled at the edge and twisted, knotted at the back with its ends hanging.
      wrap(b, hat, s, 1.1, 0.0125, (a) => 0.008 + 0.004 * Math.sin(a * 5), shadeHex(c, 0.9), low);
      wrap(b, hat, s, 1.1, 0.011, (a) => 0.021 - 0.004 * Math.sin(a * 5 + 0.8), shadeHex(c, 1.06), low);
      const k = on(hat, s, Math.PI, 0.012, 1.16);
      b.ellipsoid(0.02, 0.017, 0.015, k[0], k[1], k[2], shadeHex(c, 0.95), 10);
      for (const e of [-1, 1]) b.rbox(0.03, 0.085, 0.006, e * 0.017, k[1] - 0.05, k[2] - 0.004, shadeHex(c, e < 0 ? 0.86 : 1), 0.003, 1, 0.12, 0, e * 0.22);
      break;
    }
    case 'turban': {
      const c = L.cap ?? '#e07a1f';
      loft(b, hat, s, dome(1.2, 0.046, 2.6), shadeHex(c, 0.96), seg);
      // Wound round and round: the turns cross over the brow and lie parallel at the back.
      const turns = low ? 5 : 8;
      for (let i = 0; i < turns; i++) {
        const u = i / (turns - 1);
        const lean = i % 2 ? 1 : -1;
        const bulge = 1.12 + 0.17 * Math.sin((0.16 + u * 0.8) * Math.PI) - 0.1 * u * u;
        wrap(b, hat, s, bulge, low ? 0.021 : 0.0175, (a) => 0.008 + u * (h - 0.004) + lean * 0.017 * Math.sin(a) * Math.max(0.25, Math.cos(a)) + 0.012 * u * Math.max(0, Math.cos(a)), shadeHex(c, 0.94 + (i % 3) * 0.06), low);
      }
      break;
    }
    case 'veil': {
      const c = L.cap ?? '#2a3e6a';
      veil(b, s, neck, c, low);
      break;
    }
    case 'helmet':
      b.surface = Surf.None;
      if (L.helmet) rider(b, s, neck.y, L.helmet, low);
      else {
        // A site helmet: a hard shell with a ridge, a rolled rim and a short peak.
        const c = '#f2c230';
        loft(b, hat, s, dome(1.24, 0.034, 2.4), c, seg);
        wrap(b, hat, s, 1.25, 0.005, () => 0, shadeHex(c, 0.86), low);
        peak(b, hat, s, 0.04, 0.012, shadeHex(c, 0.94), 1.25);
        for (const x of [-0.016, 0, 0.016]) b.tube([-0.8, -0.4, 0, 0.4, 0.8].map((v) => [x, s.crown + 0.034 - 0.045 * v * v, (s.z0 + s.z1) / 2 + v * 0.085] as [number, number, number]), 0.0045, shadeHex(c, 0.95), 0.05, 5);
      }
      break;
  }
  b.surface = was;
}

/** A brass badge. */
function badge(b: GeoBuilder, [x, y, z]: [number, number, number]): void {
  const was = b.surface;
  b.surface = Surf.None;
  b.ellipsoid(0.011, 0.014, 0.004, x, y, z, '#d8b040', 10, 0, Math.atan2(x, z) * 0.8);
  b.ellipsoid(0.006, 0.008, 0.003, x * 1.03, y, z + 0.003, '#f0d27a', 8);
  b.surface = was;
}

/** A nun's veil: a white band across the brow, and the cloth over the crown, round the face and down onto the shoulders and back. */
function veil(b: GeoBuilder, s: Skull, neck: { y: number; z: number }, colour: string, low: boolean): void {
  const { smoothstep, clamp } = THREE.MathUtils;
  const c0 = (s.z0 + s.z1) / 2;
  const d = (s.z1 - s.z0) / 2;
  const cols = low ? 18 : 32;
  const rows = low ? 12 : 22;
  const brow = s.eye + (s.crown - s.eye) * 0.42;
  const sheet = (off: number): number[] => {
    const at = (j: number, i: number): THREE.Vector3 => {
      const v = i / rows;
      const up = Math.max(0, 1 - v / 0.45);
      const over = s.eye - 0.02 + (s.crown + 0.014 + off - s.eye + 0.02) * Math.sin((up * Math.PI) / 2);
      const fall = Math.max(0, (v - 0.45) / 0.55);
      // Whole over the crown; from the band down it opens round the face, and draws back as it falls.
      const open = 0.95 * Math.sqrt(clamp((brow + 0.026 - over) / 0.055, 0, 1)) + 0.25 * fall;
      const a = Math.PI + ((j / cols) * 2 - 1) * (Math.PI - open);
      // It ends on the shoulders at the sides, and hangs lower behind.
      const end = neck.y - 0.035 - 0.15 * smoothstep(-Math.cos(a), 0.05, 0.75);
      const y = fall ? s.eye - 0.02 - (s.eye - 0.02 - end) * fall : over;
      const round = Math.sqrt(Math.max(0, 1 - up ** 2.6));
      const fold = 1 + 0.045 * fall * Math.sin(a * 9);
      const ear = 0.013 * Math.exp(-(((y - s.eye + 0.008) / 0.05) ** 2)) * Math.abs(Math.sin(a));
      const wide = (s.rx * 1.17 + off) * round * fold * (1 + 0.42 * fall ** 1.5) + ear;
      const deep = (d * 1.15 + off) * round * fold * (1 + 0.22 * fall);
      return new THREE.Vector3(Math.sin(a) * wide, y, c0 + Math.cos(a) * deep - 0.022 * fall);
    };
    const pos: number[] = [];
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const q = [at(j, i), at(j + 1, i), at(j + 1, i + 1), at(j, i + 1)];
      for (const n of off ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) pos.push(...q[n]!.toArray());
    }
    return pos;
  };
  for (const off of [0.004, 0]) {
    const pos = sheet(off);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(softNormals(pos), 3));
    b.add(g, off ? colour : shadeHex(colour, 0.7), 0, 0, 0);
  }
  // The band: a flat strip that lies on the brow and goes in under the cloth.
  const strip: number[] = [];
  const on = (i: number, k: number): number[] => {
    const a = ((i / 20) * 2 - 1) * 1.35;
    return [Math.sin(a) * s.rx * (1.05 - k * 0.02), brow - 0.012 + k * 0.045, c0 + Math.cos(a) * d * (1.07 - k * 0.05)];
  };
  for (let i = 0; i < 20; i++) for (const [p, q] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) strip.push(...on(i + p, q));
  const band = new THREE.BufferGeometry();
  band.setAttribute('position', new THREE.Float32BufferAttribute(strip, 3));
  band.setAttribute('normal', new THREE.Float32BufferAttribute(softNormals(strip), 3));
  b.add(band, '#f2efe6', 0, 0, 0);
}

/** A rider's full helmet: a round shell, a chin guard and a dark visor. */
function rider(b: GeoBuilder, s: Skull, neck: number, colour: string, low: boolean): void {
  const n = low ? 0.5 : 1;
  const chin = s.eye - 0.115;
  const mid = (s.crown + 0.03 + Math.max(neck + 0.02, chin - 0.02)) / 2;
  const tall = s.crown + 0.03 - mid;
  const c0 = (s.z0 + s.z1) / 2 + 0.006;
  const part = (k: number, from: number, wide: number, top: number, high: number, c: string, seg: number): void => {
    const g = new THREE.SphereGeometry(1, Math.max(6, Math.round(seg * n)), Math.max(2, Math.round((high / Math.PI) * 22 * n)), from, wide, top, high);
    g.scale((s.rx + 0.036) * k, tall * k, ((s.z1 - s.z0) / 2 + 0.04) * k);
    b.add(g, c, 0, mid, c0);
  };
  // The front is at a quarter turn round the ball. A shell open at the neck and over the eyes.
  const F = Math.PI / 2;
  const gap = 1.12;
  part(1, 0, Math.PI * 2, 0, 1.2, colour, 30);
  part(1, F + gap, Math.PI * 2 - gap * 2, 1.2, 1.3, colour, 22);
  part(1.012, F - gap, gap * 2, 1.82, 0.68, colour, 14);
  part(1.012, F - gap, gap * 2, 1.2, 0.62, '#161c26', 14);
  for (const t of [1.17, 1.81]) part(1.02, F - gap, gap * 2, t, 0.035, '#0f1013', 14);
  part(1.018, 0, Math.PI * 2, 2.47, 0.05, shadeHex(colour, 0.45), 24);
}
