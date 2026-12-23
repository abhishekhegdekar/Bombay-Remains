import * as THREE from 'three';
import { Rng } from '../core/rng';
import { CABIN, PYLONS, SPAN } from '../systems/ride';
import { setLowHaze } from './air';
import { forest, landPaint, landSheet, type LandPlan, type TreeSpot } from './country';
import { GeoBuilder } from './geo';
import { valueNoise } from './peaks';

/**
 * Tiger Point above Lonavala, on a morning when the whole Konkan lies under cloud: the black rim of the
 * ghats round a valley filled to 34 metres below the station, table mountains standing out of the white
 * like islands, and waterfalls that the wind blows back up over the edge. The wire runs from the station
 * at z 0 straight out, to z -430; the light comes from behind it.
 */

const smooth = THREE.MathUtils.smoothstep;
const lerp = THREE.MathUtils.lerp;
const C = (hex: string): THREE.Color => new THREE.Color(hex);

/** The level the cloud lies at. */
export const CLOUD = -34;

/** What the wire hangs from: along it, how high, and how far the stretch after it sags. */
const HELD = [[0, 4.6, 0.9], [PYLONS[0], 8.5, 1.2], [PYLONS[1], 6.5, 12], [SPAN, 9, 0]] as const;

/** The wire's height, `s` metres out along it. */
export function wireY(s: number): number {
  for (let i = HELD.length - 2; i >= 0; i--) {
    const [a, y, sag] = HELD[i]!;
    if (s < a && i > 0) continue;
    const [b, y1] = HELD[i + 1]!;
    const k = Math.max(0, Math.min(1, (s - a) / (b - a)));
    return lerp(y, y1, k) - 4 * sag * k * (1 - k);
  }
  return HELD[0][1];
}

/** The bowl the rim bends round: its middle, and half its width and depth. */
const BOWL = { z: -235, a: 170, b: 235 } as const;

/** How far on to the plateau a place is; below 0, how far out over the valley. */
export function onRim(x: number, z: number): number {
  const out = BOWL.z - z;
  const d = out < 0 ? (Math.hypot(x / BOWL.a, out / BOWL.b) - 1) * BOWL.a : Math.abs(x) - BOWL.a - out * 0.42;
  const loose = smooth(Math.hypot(x, z), 16, 96);
  return d + loose * ((valueNoise(x / 41 + 9, z / 41, 5) - 0.5) * 30 + (valueNoise(x / 120, z / 120 + 4, 9) - 0.5) * 62);
}

/** The table mountains that stand out of the cloud: where, how wide on top, and how high. The first carries the far station. */
const TABLES = [
  { x: 0, z: -SPAN - 22, r: 27, h: 5 },
  { x: -128, z: -640, r: 40, h: 64 },
  { x: 196, z: -820, r: 86, h: 38 },
  { x: -360, z: -1290, r: 170, h: 128 },
  { x: 90, z: -1480, r: 74, h: 82 },
  { x: 520, z: -1840, r: 230, h: 176 },
  { x: -70, z: -2500, r: 260, h: 150 },
  { x: -900, z: -2700, r: 330, h: 240 },
] as const;

/** Metres out from a table mountain's edge, its bays and corners counted. */
const offTable = (o: (typeof TABLES)[number], x: number, z: number): number => {
  const a = Math.atan2(x - o.x, z - o.z);
  return Math.hypot(x - o.x, z - o.z) - o.r * (0.8 + 0.42 * valueNoise(Math.sin(a) * 1.7 + 3, Math.cos(a) * 1.7 + o.r, 41));
};

/** The plateau, wherever it is asked about. */
function topAt(x: number, z: number): number {
  const d = Math.max(0, onRim(x, z));
  const wide = smooth(Math.abs(x), 46, 190);
  const n = valueNoise(x / 58, z / 58, 21);
  const far = valueNoise(x / 260, z / 260, 23);
  return wide * (10 + 26 * n) + smooth(d, 12, 150) * 15 * n + smooth(d, 130, 900) * 210 * smooth(far, 0.3, 0.8);
}

/** The rim itself is a mesh of its own, finer than the wide sheet can be, and so is every table mountain: the sheet drops away well behind it. */
const landAt = (x: number, z: number): number => lerp(-130, topAt(x, z), smooth(onRim(x, z), 18, 44));

const PAINT = { grass: C('#66893f'), lush: C('#487238'), dry: C('#9c955a'), wood: C('#37593a'), rock: C('#57504a'), pale: C('#8b8071') };

const woods = (x: number, z: number): number => {
  if (Math.abs(x) < 26 && z > -14 && z < 40) return 0;
  return smooth(valueNoise(x / 74, z / 74, 61) * 0.7 + valueNoise(x / 23, z / 23, 67) * 0.3, 0.4, 0.62);
};

const PLAN: LandPlan = {
  at: landAt,
  woods,
  rim: 3600,
  mid: [0, -30],
  paint(x, z, h, steep, out) {
    const n = valueNoise(x / 17, z / 17, 71);
    out.copy(PAINT.grass).lerp(PAINT.lush, valueNoise(x / 60, z / 60, 73)).lerp(PAINT.dry, 0.5 * smooth(n, 0.5, 0.9));
    out.lerp(PAINT.wood, 0.7 * woods(x, z));
    out.lerp(PAINT.rock, 0.92 * smooth(steep, 0.6, 1.2));
    out.lerp(PAINT.pale, 0.5 * smooth(steep, 0.6, 1.2) * smooth(valueNoise(h / 5, x / 90, 77), 0.5, 0.8));
    out.multiplyScalar(0.84 + 0.28 * n);
  },
  steps: (x, z, steep) => 0.6 * smooth(steep, 0.14, 0.32) * (1 - smooth(steep, 0.7, 1)) * smooth(Math.hypot(x, z), 260, 480),
};

export interface RimPoint { x: number; z: number; /** Out over the valley. */ nx: number; nz: number; /** Metres along the rim. */ at: number }

/** The edge, from far away on the left round the head of the valley to far away on the right. */
function rimLine(step: number): RimPoint[] {
  const pts: Array<[number, number]> = [];
  const cross = (f: (r: number) => [number, number], lo: number, hi: number): [number, number] => {
    // The first edge there is, going out from the middle; there may be a second behind a hollow.
    for (let r = lo; r < hi; r += 4) if (onRim(...f(r)) > 0) {
      [lo, hi] = [r - 4, r];
      break;
    }
    for (let i = 0; i < 14; i++) {
      const m = (lo + hi) / 2;
      if (onRim(...f(m)) > 0) hi = m;
      else lo = m;
    }
    return f(lo);
  };
  const side = (s: number): Array<[number, number]> => {
    const out: Array<[number, number]> = [];
    for (let z = BOWL.z; z > -1700; z -= step * (1 + (BOWL.z - z) / 160)) out.push(cross((r) => [s * r, z], 30, 1500));
    return out;
  };
  pts.push(...side(-1).reverse());
  const n = Math.round(640 / step);
  for (let i = 1; i < n; i++) {
    const a = Math.PI * (i / n);
    // Closer together at the head of the valley, where the eye is.
    pts.push(cross((r) => [-Math.cos(a) * r, BOWL.z + Math.sin(a) * r], 40, 420));
  }
  pts.push(...side(1));
  let at = 0;
  return pts.map(([x, z], i) => {
    const [ax, az] = pts[Math.max(0, i - 1)]!;
    const [bx, bz] = pts[Math.min(pts.length - 1, i + 1)]!;
    const len = Math.hypot(bx - ax, bz - az) || 1;
    if (i) at += Math.hypot(x - pts[i - 1]![0], z - pts[i - 1]![1]);
    return { x, z, nx: (bz - az) / len, nz: -(bx - ax) / len, at };
  });
}

/** How far the rock stands out from the edge at a height: beds of black lava one on the other, each with a grassy step on top. */
function standsOut(p: RimPoint, y: number, top: number): number {
  const bed = 12.5;
  const lift = y / bed + 0.35 * valueNoise(p.at / 60, 3, 91);
  const f = lift - Math.floor(lift);
  const step = (Math.ceil(top / bed + 1) - Math.floor(lift) - f) * 1.4 + 2.6 * (1 - smooth(f, 0, 0.2));
  const down = smooth(top - y, 0, 9);
  const buttress = (valueNoise(p.at / 23, Math.floor(lift) * 0.4, 93) - 0.5) * 9 + (valueNoise(p.at / 7.5, Math.floor(lift) * 1.7, 95) - 0.5) * 4;
  return 0.4 + down * (step + buttress) + 0.05 * (top - y);
}

const ROCK = [C('#3f3a37'), C('#4e4741'), C('#5f554b'), C('#46403f')];

/**
 * The face of a cliff: one sheet of rock, from the land behind its edge down into the cloud. `back` is how
 * far behind the edge its first rows lie, `skirt` how far the scree runs out at the foot of it for each metre down.
 */
function scarp(line: readonly RimPoint[], tall: number, back: (p: RimPoint) => readonly number[], skirt: number, height: (x: number, z: number) => number): THREE.BufferGeometry {
  const behind = back(line[0]!).length;
  const rows = behind + tall;
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  const v: Array<Array<readonly [number, number, number]>> = line.map((p) => {
    const top = height(p.x, p.z);
    const all: Array<readonly [number, number, number]> = back(p).map((d) => [p.x - p.nx * d, height(p.x - p.nx * d, p.z - p.nz * d) + 0.05, p.z - p.nz * d] as const);
    for (let j = 0; j < tall; j++) {
      const y = lerp(top, CLOUD - 24, Math.pow(j / (tall - 1), 1.12));
      const o = j ? standsOut(p, y, top) + skirt * Math.max(0, top - y - 0.3 * (top - CLOUD)) : 0;
      all.push([p.x + p.nx * o, y, p.z + p.nz * o]);
    }
    return all;
  });
  const [e1, e2, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const tri = (a: readonly number[], b: readonly number[], q: readonly number[], i: number, j: number): void => {
    e1.set(b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!);
    e2.set(q[0]! - a[0]!, q[1]! - a[1]!, q[2]! - a[2]!);
    n.crossVectors(e1, e2).normalize();
    const y = (a[1]! + b[1]! + q[1]!) / 3;
    const p = line[i]!;
    const grain = valueNoise(p.at / 5, y / 2.4, 97);
    c.copy(ROCK[Math.floor(valueNoise(p.at / 40, y / 12.5, 99) * 3.99)]!).multiplyScalar(0.8 + 0.5 * grain);
    // Streaks of rust and of wet black down the face; grass on whatever is flat enough to hold it.
    c.lerp(PAINT.pale, 0.35 * smooth(valueNoise(p.at / 9, y / 60, 101), 0.62, 0.86));
    c.lerp(PAINT.lush, smooth(n.y, 0.3, 0.62) * (0.75 + 0.25 * grain));
    if (j < behind) PLAN.paint((a[0]! + b[0]! + q[0]!) / 3, (a[2]! + b[2]! + q[2]!) / 3, y, 0.1, c);
    for (const q1 of [a, b, q]) pos.push(q1[0]!, q1[1]!, q1[2]!), col.push(c.r, c.g, c.b);
  };
  for (let i = 0; i < line.length - 1; i++) for (let j = 0; j < rows - 1; j++) {
    const [a, b, p, q] = [v[i]![j]!, v[i + 1]![j]!, v[i]![j + 1]!, v[i + 1]![j + 1]!];
    if ((i + j) % 2) tri(a, b, p, i, j), tri(b, q, p, i, j);
    else tri(a, q, p, i, j), tri(a, b, q, i, j);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** The flat top of a table mountain. */
const tableTop = (o: (typeof TABLES)[number], x: number, z: number): number => o.h * (0.88 + 0.24 * valueNoise(x / (o.r * 0.7), z / (o.r * 0.7), 47));

/** A table mountain from the middle of its top to the cloud. */
function table(o: (typeof TABLES)[number], sides: number, tall: number): THREE.BufferGeometry {
  let at = 0;
  const line: RimPoint[] = [];
  for (let i = 0; i <= sides; i++) {
    const a = -((i % sides) / sides) * Math.PI * 2;
    let [lo, hi] = [0, o.r * 2];
    for (let k = 0; k < 18; k++) {
      const m = (lo + hi) / 2;
      if (offTable(o, o.x + Math.sin(a) * m, o.z + Math.cos(a) * m) > 0) hi = m;
      else lo = m;
    }
    const p = { x: o.x + Math.sin(a) * lo, z: o.z + Math.cos(a) * lo, nx: Math.sin(a), nz: Math.cos(a), at: 0 };
    const last = line[line.length - 1];
    if (last) at += Math.hypot(p.x - last.x, p.z - last.z);
    // (Bigger mountains, bigger features: they are farther off.)
    line.push({ ...p, at: at / Math.max(1, o.r / 60) });
  }
  return scarp(line, tall, (p) => [0.99, 0.66, 0.34, 0.1].map((k) => k * Math.hypot(p.x - o.x, p.z - o.z)), 0.75, (x, z) => tableTop(o, x, z));
}

// ------------------------------------------------------------------ the cloud

/** One picture of cloud tops, that repeats: which way they lean (r, g), how high they stand (b), and torn edges (a). */
function cloudTops(n: number): THREE.DataTexture {
  const h = new Float32Array(n * n);
  const rag = new Float32Array(n * n);
  const rnd = (x: number, y: number, seed: number): number => {
    const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const turn = (a: number, per: number): number => ((a % per) + per) % per;
  /** Smooth noise whose lattice comes round again after `per` cells. */
  const soft = (x: number, y: number, per: number, seed: number): number => {
    const [ix, iy] = [Math.floor(x), Math.floor(y)];
    const [fx, fy] = [x - ix, y - iy];
    const [ux, uy] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
    const at = (a: number, b: number): number => rnd(turn(a, per), turn(b, per), seed);
    return lerp(lerp(at(ix, iy), at(ix + 1, iy), ux), lerp(at(ix, iy + 1), at(ix + 1, iy + 1), ux), uy);
  };
  /** Heads of cloud: round on top, creased where two of them meet. */
  const heads = (x: number, y: number, per: number, seed: number): number => {
    const [ix, iy] = [Math.floor(x), Math.floor(y)];
    let best = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const [cx, cy] = [turn(ix + i, per), turn(iy + j, per)];
      const [dx, dy] = [ix + i + rnd(cx, cy, seed) - x, iy + j + rnd(cy, cx, seed + 9) - y];
      // (Some stand higher than others.)
      best = Math.min(best, dx * dx + dy * dy + 0.45 * rnd(cx, cy, seed + 4));
    }
    return Math.max(0, 1 - best);
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const [u, v] = [i / n, j / n];
    const [bu, bv] = [(soft(u * 6, v * 6, 6, 5) - 0.5) * 0.07, (soft(u * 6, v * 6, 6, 6) - 0.5) * 0.07];
    let sum = 0;
    let all = 0;
    for (const [f, a, seed] of [[4, 1, 1], [9, 0.55, 2], [20, 0.3, 3], [43, 0.14, 4]] as const) {
      sum += a * heads((u + bu) * f, (v + bv) * f, f, seed);
      all += a;
    }
    h[j * n + i] = sum / all;
    rag[j * n + i] = 0.6 * soft(u * 11, v * 11, 11, 7) + 0.4 * soft(u * 29, v * 29, 29, 8);
  }
  const px = new Uint8Array(n * n * 4);
  const b = (k: number): number => Math.max(0, Math.min(255, Math.round(k * 255)));
  const at = (i: number, j: number): number => h[((j + n) % n) * n + ((i + n) % n)]!;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const sx = (at(i + 1, j) - at(i - 1, j)) * n * 0.012;
    const sz = (at(i, j + 1) - at(i, j - 1)) * n * 0.012;
    px.set([b(0.5 + sx), b(0.5 + sz), b(at(i, j)), b(rag[j * n + i]!)], (j * n + i) * 4);
  }
  const t = new THREE.DataTexture(px, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** The sheet the cloud is drawn on, each corner knowing how far it is from the nearest rock. */
function cloudSheet(rings: number, sides: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const free: number[] = [];
  const mid = -96;
  const put = (x: number, z: number): void => {
    let d = -onRim(x, z) - 9;
    for (const o of TABLES) d = Math.min(d, offTable(o, x, z) - o.r * 0.5);
    pos.push(x, 0, z);
    free.push(Math.max(-30, Math.min(90, d)));
  };
  put(0, mid);
  for (let j = 0; j < rings; j++) {
    const r = 5 + 5000 * Math.pow(j / (rings - 1), 3.1) + j * 1.1;
    for (let i = 0; i < sides; i++) {
      const a = ((i + (j % 2) * 0.5) / sides) * Math.PI * 2;
      put(Math.sin(a) * r, mid + Math.cos(a) * r);
    }
  }
  const idx: number[] = [];
  const tri = (a: number, b: number, c: number): void => {
    if (Math.max(free[a]!, free[b]!, free[c]!) > -12) idx.push(a, b, c);
  };
  for (let i = 0; i < sides; i++) tri(0, 1 + i, 1 + ((i + 1) % sides));
  for (let j = 0; j < rings - 1; j++) for (let i = 0; i < sides; i++) {
    const k = (i + 1) % sides;
    const [a, b, p, q] = [1 + j * sides + i, 1 + j * sides + k, 1 + (j + 1) * sides + i, 1 + (j + 1) * sides + k];
    if (j % 2) tri(a, q, b), tri(a, p, q);
    else tri(a, p, b), tri(b, p, q);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('free', new THREE.Float32BufferAttribute(free, 1));
  g.setIndex(idx);
  return g;
}

/** What hangs over the cloud and throws its shadow on it. */
export interface Shade { x: number; y: number; z: number; r: number }

const CLOUD_VERT = /* glsl */ `
attribute float free;
uniform sampler2D uTops; uniform float uTime; uniform float uLevel; uniform vec3 uHole;
varying vec3 vW; varying float vFree;
float sq(float x) { return x * x; }
#include <fog_pars_vertex>
void main() {
  vFree = free;
  vec3 p = (modelMatrix * vec4(position, 1.0)).xyz;
  float far = distance(p.xz, cameraPosition.xz);
  vec2 q = p.xz + vec2(0.35, 1.0) * uTime * 1.6;
  float big = textureLod(uTops, q / 520.0, 3.0).b;
  float mid = textureLod(uTops, q / 190.0 + 0.37, 2.0).b;
  // Piled up in the open; it lies lower where it laps at the rock.
  p.y = uLevel + ((big - 0.45) * 20.0 + (mid - 0.42) * 23.0 * (1.0 - smoothstep(260.0, 900.0, far))) * smoothstep(-6.0, 46.0, free) - 4.0;
  // Where something fell in: pushed down, and a ring that goes out from there.
  float hr = distance(p.xz, uHole.xy);
  p.y += uHole.z > 0.0 ? (-6.0 * exp(-hr * hr / 40.0) + 3.2 * exp(-sq((hr - uHole.z * 7.0) / 5.0))) * exp(-uHole.z * 0.35) * min(1.0, uHole.z * 5.0) : 0.0;
  vW = p;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;

const cloudFrag = (fine: boolean): string => /* glsl */ `
uniform sampler2D uTops; uniform float uTime; uniform vec3 uSun; uniform vec3 uLit; uniform vec3 uDark;
uniform vec3 uShade[3]; uniform vec4 uPole[2]; uniform vec3 uRing; uniform vec3 uHole; uniform float uLevel;
varying vec3 vW; varying float vFree;
#include <fog_pars_fragment>
float sq(float x) { return x * x; }
float band(float r, float at, float w) { float k = (r - at) / w; return exp(-k * k); }
void main() {
  vec2 q = vW.xz + vec2(0.35, 1.0) * uTime * 1.6;
  vec4 a = texture2D(uTops, q / 520.0);
  vec4 b = texture2D(uTops, q / 190.0 + 0.37);
  vec4 c = texture2D(uTops, (q + uTime * 0.9) / 61.0);
  vec2 lean = (a.rg - 0.5) * 0.9 + (b.rg - 0.5) * 2.0 + (c.rg - 0.5) * 1.1;
  float high = a.b * 0.2 + b.b * 0.5 + c.b * 0.3;
${fine ? `  vec4 d = texture2D(uTops, (q.yx - uTime * 0.7) / 23.0);
  lean += (d.gr - 0.5) * 0.4;
  high += (d.b - 0.4) * 0.09;
  // Heaps throw their own shade on what is behind them.
  float over = texture2D(uTops, (q + uSun.xz * 26.0) / 190.0 + 0.37).b - b.b;` : '  float over = 0.0;'}
  vec3 n = normalize(vec3(-lean.x * 1.65, 1.0, -lean.y * 1.65));
  float sun = clamp(dot(n, uSun) * 0.82 + 0.24, 0.0, 1.0) * (1.0 - 0.5 * smoothstep(0.08, 0.5, over));
  float hollow = smoothstep(0.2, 0.66, high);
  // The shadows of what hangs above: soft, for they fall a long way.
  float shade = 1.0;
  for (int i = 0; i < 3; i++) shade *= 1.0 - 0.62 * uShade[i].z / (uShade[i].z + 1.0) * exp(-dot(vW.xz - uShade[i].xy, vW.xz - uShade[i].xy) / max(0.1, uShade[i].z * uShade[i].z));
  for (int i = 0; i < 2; i++) {
    vec2 ab = uPole[i].zw - uPole[i].xy;
    vec2 ap = vW.xz - uPole[i].xy;
    float k = clamp(dot(ap, ab) / dot(ab, ab), 0.0, 1.0);
    float off = length(ap - ab * k);
    shade *= 1.0 - 0.4 * exp(-off * off / 5.0) * smoothstep(1.02, 0.9, k);
  }
  vec3 col = mix(uDark, uLit, sun * mix(0.36, 1.0, hollow) * shade);
  vec3 ray = normalize(vW - cameraPosition);
  // Against the light the thin edges burn.
  float into = max(dot(ray, uSun), 0.0);
  col += uLit * pow(into, 5.0) * (0.2 + 0.5 * smoothstep(0.55, 0.85, high)) * 0.55;
  // Rings of colour round the shadow, which is how a cloud shows it is made of drops.
  // (They stand round an angle, not on the heaps, so they stay round.)
  float r = length(vW.xz + ray.xz * ((uLevel - vW.y) / min(ray.y, -0.08)) - uRing.xy);
  vec3 bow = vec3(band(r, 10.6, 1.5) + 0.42 * band(r, 19.4, 2.2), band(r, 9.2, 1.4) + 0.42 * band(r, 17.2, 2.1), band(r, 7.7, 1.6) + 0.42 * band(r, 15.0, 2.2));
  col = mix(col, col * (0.86 + bow * 0.5) + bow * vec3(0.17, 0.15, 0.2) + 0.12 * band(r, 0.0, 6.4), uRing.z);
  if (uHole.z > 0.0) {
    float hr = length(vW.xz - uHole.xy) + (c.a - 0.5) * 3.0;
    float left = exp(-uHole.z * 0.22);
    col = mix(col, uDark * 0.8, 0.85 * left * smoothstep(5.2, 1.6, hr));
    col += uLit * 0.16 * left * exp(-sq((hr - uHole.z * 7.0) / 4.0));
  }
  // It comes apart against the rock.
  float alpha = smoothstep(-2.0, 15.0, vFree + (a.a + c.a - 1.0) * 26.0);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(min(col, vec3(1.0)), alpha);
#include <fog_fragment>
}`;

// ------------------------------------------------------------------ the falls

/** Water over the edge, and what the wind makes of it: `aFall` is across, down (above 0: thrown up), seed and how tall that part is. */
function blownFalls(line: readonly RimPoint[], near: ReadonlyArray<readonly [x: number, z: number, w: number]>): THREE.BufferGeometry {
  const pos: number[] = [];
  const fall: number[] = [];
  near.forEach(([x, z, w], f) => {
    let i = 1;
    line.forEach((p, k) => {
      if (k && k < line.length - 1 && Math.hypot(p.x - x, p.z - z) < Math.hypot(line[i]!.x - x, line[i]!.z - z)) i = k;
    });
    const p = line[i]!;
    const top = topAt(p.x, p.z) - 0.4;
    const deep = top - CLOUD + 8;
    const up = 17 + 2 * w;
    const at = (u: number, v: number): [number, number, number] => {
      // Down the face, clear of every step in it; or up in a sheet that leans back over the land and spreads.
      const o = v < 0 ? 3 + 13 * Math.pow(-v, 0.7) : 3 - 17 * v * v;
      const y = v < 0 ? top + v * deep : top + up * v * (1.25 - 0.3 * v);
      const side = u * w * (v < 0 ? 1 - 0.28 * v : 1 + 2.1 * v);
      return [p.x + p.nx * o - p.nz * side, y, p.z + p.nz * o + p.nx * side];
    };
    const cuts = [-1, -0.8, -0.6, -0.42, -0.26, -0.12, -0.04, 0, 0.14, 0.32, 0.55, 0.8, 1];
    for (let j = 0; j < cuts.length - 1; j++) for (let k = 0; k < 4; k++) {
      const [u0, u1] = [-1 + k * 0.5, -0.5 + k * 0.5];
      for (const [u, v] of [[u0, cuts[j]!], [u1, cuts[j]!], [u1, cuts[j + 1]!], [u0, cuts[j]!], [u1, cuts[j + 1]!], [u0, cuts[j + 1]!]] as const) {
        pos.push(...at(u, v));
        fall.push(u, v, f * 3.7 + w, v < 0 ? deep / 26 : up / 26);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aFall', new THREE.Float32BufferAttribute(fall, 4));
  return g;
}

const FALL_FRAG = /* glsl */ `
uniform sampler2D uTops; uniform float uRun; uniform float uBlow; uniform vec3 uLit; uniform vec3 uDark;
varying vec4 vFall;
#include <fog_pars_fragment>
void main() {
  float u = vFall.x, v = vFall.y;
  // Laid out by how long each drop has been falling, so the strands lengthen on the way.
  float t = v < 0.0 ? sqrt(-v * vFall.w) : -v * vFall.w;
  vec2 p = vec2(u * 0.16 + vFall.z * 0.31, t * 0.42 - uRun * 0.2);
  float strand = texture2D(uTops, vec2(p.x * 1.9, p.y * 0.5)).a * 0.62 + texture2D(uTops, p * vec2(4.1, 1.1) + 0.3).a * 0.38;
  float edge = 1.0 - smoothstep(0.5, 1.0, abs(u) + (strand - 0.5) * 0.7);
  float a;
  if (v < 0.0) a = smoothstep(0.36 - 0.1 * uBlow + 0.26 * smoothstep(0.1, 1.0, -v), 0.72, strand + 0.1) * mix(1.0, 0.34, uBlow * smoothstep(0.02, 0.5, -v)) * (1.0 - 0.45 * smoothstep(0.3, 1.0, -v));
  else a = smoothstep(0.34 + 0.3 * v, 0.8, strand + 0.16) * (1.0 - v * v) * (0.14 + 0.86 * uBlow);
  a *= edge;
  if (a < 0.01) discard;
  gl_FragColor = vec4(mix(uDark, uLit, 0.66 + 0.34 * strand), a * 0.95);
#include <fog_fragment>
}`;

// ------------------------------------------------------------------

/** What lights the cloud, as the screen shows it: its lit side, its shaded one, and towards the sun. */
export interface RopeAir { lit: THREE.Color; dark: THREE.Color; sun: THREE.Vector3 }

export class RopeSite {
  readonly group = new THREE.Group();
  readonly rim: readonly RimPoint[];
  private readonly tops: THREE.DataTexture;
  private readonly cloud: THREE.ShaderMaterial;
  private readonly falls: THREE.ShaderMaterial;
  private blown = 0;

  /** `fine`: not Low graphics. */
  constructor(fine: boolean) {
    this.rim = rimLine(fine ? 5 : 9);
    const land = new THREE.Mesh(fine ? landSheet(PLAN, 96, 176) : landSheet(PLAN, 60, 108), landPaint());
    land.userData.backdrop = land.userData.ownsMaterial = true;
    land.receiveShadow = true;
    const b = new GeoBuilder();
    b.addPainted(scarp(this.rim, fine ? 24 : 15, () => [58, 40, 24, 11, 3], 0, topAt));
    TABLES.forEach((o, i) => b.addPainted(table(o, fine ? 64 : 34, i ? 13 : 18)));
    const rock = new THREE.Mesh(b.build(), land.material);
    rock.receiveShadow = true;
    rock.userData.backdrop = true;

    this.tops = cloudTops(fine ? 256 : 128);
    const shared = { uTops: { value: this.tops }, uLit: { value: new THREE.Color() }, uDark: { value: new THREE.Color() } };
    this.cloud = new THREE.ShaderMaterial({
      transparent: true,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
      vertexShader: CLOUD_VERT,
      fragmentShader: cloudFrag(fine),
    });
    Object.assign(this.cloud.uniforms, shared, {
      uTime: { value: 0 }, uLevel: { value: CLOUD }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uRing: { value: new THREE.Vector3(0, 0, 0) }, uHole: { value: new THREE.Vector3(0, 0, 0) },
      uShade: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] }, uPole: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    });
    const sheet = new THREE.Mesh(fine ? cloudSheet(118, 168) : cloudSheet(60, 100), this.cloud);
    sheet.renderOrder = 1;
    this.falls = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
      vertexShader: /* glsl */ `
attribute vec4 aFall; varying vec4 vFall;
#include <fog_pars_vertex>
void main() { vFall = aFall; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
      fragmentShader: FALL_FRAG,
    });
    Object.assign(this.falls.uniforms, shared, { uRun: { value: 0 }, uBlow: { value: 0 } });
    const water = new THREE.Mesh(blownFalls(this.rim, FALLS), this.falls);
    water.renderOrder = 2;
    for (const m of [sheet, water]) {
      m.frustumCulled = false;
      m.userData.backdrop = m.userData.ownsMaterial = true;
    }
    this.group.add(land, rock, sheet, water, ...this.trees(fine));
  }

  private trees(fine: boolean): THREE.InstancedMesh[] {
    const rng = new Rng(616);
    const spots: TreeSpot[] = [];
    const want = fine ? 2100 : 640;
    for (let tries = 0; spots.length < want && tries < want * 20; tries++) {
      // Along the edge mostly, where they show against the cloud.
      const p = this.rim[rng.int(0, this.rim.length - 1)]!;
      const d = 3 + 130 * Math.pow(rng.next(), 2.2);
      const [x, z] = [p.x - p.nx * d + rng.range(-6, 6), p.z - p.nz * d + rng.range(-6, 6)];
      if (onRim(x, z) > 2 && rng.next() < woods(x, z)) spots.push([x, z, Math.hypot(x, z)]);
    }
    for (const o of TABLES.slice(0, 6)) for (let i = 0; i < (fine ? 34 : 12); i++) {
      const [a, r] = [rng.range(0, 6.28), o.r * Math.sqrt(rng.next())];
      const [x, z] = [o.x + Math.sin(a) * r, o.z + Math.cos(a) * r];
      if (offTable(o, x, z) < -4 && !(o === TABLES[0] && Math.abs(x) < 10)) spots.push([x, z, 900]);
    }
    return forest({ ...PLAN, at: (x, z) => {
      const o = TABLES.find((q) => offTable(q, x, z) < 0);
      return o ? tableTop(o, x, z) : topAt(x, z);
    } }, spots, rng, fine ? 190 : 90);
  }

  /** The place on the cloud under the sun's line through a place in the air. */
  static fall(p: THREE.Vector3, sun: THREE.Vector3): readonly [number, number] {
    const k = (p.y - CLOUD) / Math.max(0.1, sun.y);
    return [p.x - sun.x * k, p.z - sun.z * k];
  }

  /** Something has fallen in here, `age` seconds ago; 0 for nothing. */
  hole(x: number, z: number, age: number): void {
    (this.cloud.uniforms.uHole!.value as THREE.Vector3).set(x, z, age);
  }

  /** `shades`: what hangs over it; `ring`: whose shadow has the colours round it, and how strong; `blow`: the wind. */
  update(t: number, dt: number, air: RopeAir, shades: readonly THREE.Vector4[], ring: { at: THREE.Vector3; k: number }, blow: number): void {
    setLowHaze(CLOUD + 15, 0.8);
    const u = this.cloud.uniforms;
    u.uTime!.value = t;
    (u.uSun!.value as THREE.Vector3).copy(air.sun);
    (u.uLit!.value as THREE.Color).copy(air.lit);
    (u.uDark!.value as THREE.Color).copy(air.dark);
    const list = u.uShade!.value as THREE.Vector3[];
    list.forEach((v, i) => {
      const s = shades[i];
      if (!s) return void v.set(0, 0, 0);
      const [x, z] = RopeSite.fall(at.set(s.x, s.y, s.z), air.sun);
      v.set(x, z, s.w);
    });
    PYLONS.forEach((s, i) => {
      const [x, z] = RopeSite.fall(at.set(i ? 3.2 : -3.2, wireY(s) + 1.5, -s), air.sun);
      (u.uPole!.value as THREE.Vector4[])[i]!.set(i ? 3.2 : -3.2, -s, x, z);
    });
    const [x, z] = RopeSite.fall(ring.at, air.sun);
    (u.uRing!.value as THREE.Vector3).set(x, z, ring.k);
    this.blown += (blow - this.blown) * Math.min(1, dt * 1.5);
    const f = this.falls.uniforms;
    f.uBlow!.value = this.blown;
    // Down in still air; in a strong wind it goes the other way.
    f.uRun!.value += dt * (1 - 1.9 * this.blown);
  }

  dispose(): void {
    this.tops.dispose();
  }
}
const at = new THREE.Vector3();

/** Where the water comes over: near which place of the rim, and half how wide. */
const FALLS = [[-112, -96, 3.4], [-172, -262, 5.2], [128, -120, 5], [172, -286, 6.5], [214, -420, 8], [-262, -470, 5], [52, -14, 1.8], [-58, -34, 2.2]] as const;

/** The middle of what the eye rests on while nobody is out there. */
export const OUT_THERE = new THREE.Vector3(0, wireY(CABIN), -CABIN);
