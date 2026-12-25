import * as THREE from 'three';
import { HUMAN_DATA, HUMAN_META } from './humanData';

/**
 * Real human bodies for full-detail people (v4). The shapes come from the MakeHuman base mesh and
 * its shape targets (CC0), baked by tools/bake-human.mjs into humanData.ts: six body types (man,
 * woman, boy, girl, old man, old woman) on one shared mesh, heavier / leaner / more muscular
 * builds as deltas, and face shapes (brows, smile, frown, jaw, blink) as morphs.
 *
 * This module rebuilds a body for a look, measures it (so clothes and kit can be laid on its real
 * surface), and paints and puffs its clothes: the body is one skinned mesh, so a dressed person
 * stays one draw call.
 */

export type BodyKind = 'man' | 'woman' | 'boy' | 'girl' | 'oldman' | 'oldwoman';
/** The game's joint groups, in the order the bake numbers them. */
export const HUMAN_BONES = HUMAN_META.bones as readonly string[];
/** Face shapes, in the order Figure drives them: browUp, browKnit, smile, frown, open, blink. */
export const HUMAN_MORPHS = ['browUp', 'browKnit', 'smile', 'frown', 'open', 'blink'] as const;
/** Vertex features from the bake. */
export const Feature = { Skin: 0, Lips: 1, Eye: 2, Brow: 3 } as const;

type Chunk = Int16Array | Uint16Array | Uint8Array;
let chunks: Map<string, Chunk> | null = null;

function decode(): Map<string, Chunk> {
  if (chunks) return chunks;
  const bin = atob(HUMAN_DATA);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const out = new Map<string, Chunk>();
  for (const [name, [off, n, type]] of Object.entries(HUMAN_META.offsets) as Array<[string, readonly [number, number, string]]>) {
    const buf = bytes.buffer.slice(off, off + n * (type === 'Uint8Array' ? 1 : 2));
    out.set(name, type === 'Int16Array' ? new Int16Array(buf) : type === 'Uint16Array' ? new Uint16Array(buf) : new Uint8Array(buf));
  }
  chunks = out;
  return out;
}

const vec = (a: readonly number[]): THREE.Vector3 => new THREE.Vector3(a[0], a[1], a[2]);

/** How a body is built: the type, and how much heavier, leaner or more muscular than average. */
export interface BodySpec {
  kind: BodyKind;
  /** 0..1, up to 1.8 for a brute. */
  heavy: number;
  /** 0..1 */
  lean: number;
  /** 0..1, men only. */
  muscle: number;
  /** A grown woman's waist and hips, 0..1: a little narrower and wider than the average the bodies were baked on. */
  shape?: number;
  /** Which of FACE_SHAPES. */
  face?: number;
  /** The coarse mesh (Low quality): same vertices, about 2.4k body triangles instead of 5.5k. */
  low?: boolean;
}

/**
 * Faces of different shapes, drawn out of the one face each body was baked with. Jaw, cheek, nose and
 * mouth are parts of their width, chin and nose length are metres.
 */
export const FACE_SHAPES: ReadonlyArray<{ jaw: number; cheek: number; chin: number; nose: number; tip: number; bridge: number; mouth: number; brow: number }> = [
  { jaw: 0, cheek: 0, chin: 0, nose: 0, tip: 0, bridge: 0, mouth: 0, brow: 0 },
  // Broad and square.
  { jaw: 0.1, cheek: 0.05, chin: -0.002, nose: 0.16, tip: -0.001, bridge: -0.001, mouth: 0.08, brow: 0.002 },
  // Long and narrow, a fine straight nose.
  { jaw: -0.07, cheek: -0.05, chin: 0.008, nose: -0.14, tip: 0.0035, bridge: 0.003, mouth: -0.05, brow: 0 },
  // Round, with a small nose.
  { jaw: 0.05, cheek: 0.09, chin: -0.005, nose: 0.05, tip: -0.003, bridge: -0.002, mouth: -0.08, brow: -0.001 },
  // Heart-shaped: wide at the cheeks, a pointed chin, a full mouth.
  { jaw: -0.1, cheek: 0.05, chin: 0.004, nose: 0.02, tip: 0.001, bridge: 0, mouth: 0.1, brow: -0.001 },
  // A strong curved nose and a firm chin.
  { jaw: 0.03, cheek: -0.03, chin: 0.005, nose: 0.08, tip: 0.002, bridge: 0.005, mouth: 0.02, brow: 0.003 },
  // Wide mouth, high cheeks, a flat broad nose.
  { jaw: 0.02, cheek: 0.08, chin: 0.001, nose: 0.24, tip: -0.002, bridge: -0.003, mouth: 0.14, brow: 0.001 },
  // Lean, hollow below the cheekbones.
  { jaw: -0.05, cheek: -0.09, chin: 0.006, nose: 0, tip: 0.003, bridge: 0.002, mouth: 0.04, brow: 0.003 },
];

/** Moves the front of the head into one of FACE_SHAPES. The skull and the eyes keep their place, for hair, hats and glasses. */
function shapeFace(pos: Float32Array, eye: THREE.Vector3, headZ: number, feature: Uint8Array, face: number): void {
  const F = FACE_SHAPES[face % FACE_SHAPES.length]!;
  const bump = (d: number, w: number): number => Math.exp(-((d / w) ** 2));
  let my = 0;
  let n = 0;
  for (let i = 0; i < feature.length; i++) if (feature[i] === Feature.Lips) [my, n] = [my + pos[i * 3 + 1]!, n + 1];
  my = my / Math.max(1, n) - eye.y;
  for (let i = 0; i < pos.length; i += 3) {
    const [x, d] = [pos[i]!, pos[i + 1]! - eye.y];
    if (d < -0.17 || d > 0.05 || Math.abs(x) > 0.11 || feature[i / 3] === Feature.Eye) continue;
    const front = THREE.MathUtils.smoothstep(pos[i + 2]!, headZ + 0.02, headZ + 0.075);
    const near = THREE.MathUtils.smoothstep(pos[i + 2]!, headZ - 0.03, headZ + 0.03);
    let kx = 1 + F.jaw * bump(d + 0.088, 0.03) * near + F.cheek * bump(d + 0.036, 0.024) * near;
    kx += F.nose * bump(x, 0.024) * bump(d + 0.043, 0.013) * front;
    kx += F.mouth * bump(x, 0.036) * bump(d - my, 0.014) * front;
    pos[i] = x * kx;
    pos[i + 1]! -= F.chin * THREE.MathUtils.smoothstep(-d, 0.066, 0.108) * near * (1 - THREE.MathUtils.smoothstep(-d, 0.135, 0.17));
    pos[i + 2]! += (F.tip * bump(x, 0.015) * bump(d + 0.041, 0.013) + F.bridge * bump(x, 0.012) * bump(d + 0.016, 0.016) + F.brow * bump(Math.abs(x) - 0.026, 0.022) * bump(d - 0.018, 0.012)) * front;
  }
}

/**
 * A body in its rest pose (standing, arms at the sides), in a figure's own frame: feet at y 0,
 * crown at 1.78, facing +z. Shared by every figure built with the same spec.
 */
export class HumanBody {
  readonly n: number;
  readonly pos: Float32Array;
  readonly normal: Float32Array;
  readonly index: Uint16Array;
  readonly skinIndex: Uint8Array;
  readonly skinWeight: Float32Array;
  /** The bone with the most weight on each vertex. */
  readonly bone: Uint8Array;
  readonly feature: Uint8Array;
  readonly morphs: Float32Array[];
  /** The head's place in the skin pictures (skin.ts); 0, 0 off the head. */
  readonly uv: Float32Array;
  /** The face shapes packed for the GPU, shared by every body of this kind. */
  readonly face: FaceData;
  readonly joints: Record<string, THREE.Vector3>;
  /** The build shapes mixed in, with their weights (clothes take the same). */
  readonly builds: ReadonlyArray<readonly [string, number]>;
  /** A girl's front is straight from the collar to the belly: how far her body, and what she wears, comes out to be so. */
  private readonly straight: StraightFront | null = null;
  private maps = new Map<string, DepthMap>();

  constructor(readonly spec: BodySpec) {
    const c = decode();
    const Q = HUMAN_META.quant;
    const base = c.get('body:' + spec.kind) as Int16Array;
    this.n = base.length / 3;
    const pos = new Float32Array(this.n * 3);
    for (let i = 0; i < pos.length; i++) pos[i] = base[i]! / Q;
    const male = spec.kind === 'man' || spec.kind === 'oldman' || spec.kind === 'boy';
    const adult = spec.kind !== 'boy' && spec.kind !== 'girl';
    // Builds were baked on young adults; children and elders take them at half strength.
    const k = adult ? (spec.kind === 'man' || spec.kind === 'woman' ? 1 : 0.6) : 0.4;
    const builds: Array<[string, number]> = [
      [male ? 'heavyM' : 'heavyF', spec.heavy * k],
      [male ? 'leanM' : 'leanF', spec.lean * k],
      ['muscleM', male ? spec.muscle * k : 0],
    ];
    this.builds = builds;
    const joints: Record<string, THREE.Vector3> = {};
    for (const [name, v] of Object.entries(HUMAN_META.joints[spec.kind] as Record<string, readonly number[]>)) joints[name] = vec(v);
    for (const [name, w] of builds) {
      if (w <= 0) continue;
      const d = c.get('build:' + name) as Int16Array;
      for (let i = 0; i < pos.length; i++) pos[i]! += (d[i]! / Q) * w;
      const dj = (HUMAN_META.buildJoints as Record<string, Record<string, readonly number[]>>)[name]!;
      for (const [j, v] of Object.entries(dj)) joints[j]!.addScaledVector(vec(v), w);
    }
    // Where a handle runs through each fist.
    joints.holdL = vec(HUMAN_META.hold[spec.kind].L);
    joints.holdR = vec(HUMAN_META.hold[spec.kind].R);
    this.pos = pos;
    this.joints = joints;
    this.index = c.get(spec.low ? 'indexLow' : 'index') as Uint16Array;
    this.skinIndex = c.get('skinIndex') as Uint8Array;
    const sw = c.get('skinWeight') as Uint8Array;
    this.skinWeight = new Float32Array(sw.length);
    for (let i = 0; i < sw.length; i++) this.skinWeight[i] = sw[i]! / 255;
    this.bone = new Uint8Array(this.n);
    for (let i = 0; i < this.n; i++) this.bone[i] = this.skinIndex[i * 4]!;
    this.feature = c.get('feature') as Uint8Array;
    this.morphs = HUMAN_MORPHS.map((m) => {
      const d = c.get('morph:' + m) as Int16Array;
      const f = new Float32Array(d.length);
      // Children's faces are smaller: scale the shapes with the head.
      const s = adult ? 1 : 0.85;
      for (let i = 0; i < d.length; i++) f[i] = (d[i]! / Q) * s;
      return f;
    });
    if (spec.face) shapeFace(pos, joints.eyeL!, joints.head!.z, this.feature, spec.face);
    const uv = c.get('uv') as Uint16Array;
    this.uv = Float32Array.from(uv, (v) => v / 65535);
    this.face = faceData(spec.kind, this.morphs, base, Q);
    if (spec.kind === 'girl') {
      this.straight = new StraightFront(new DepthMap(this, new Set(['hips', 'torso'].map((b) => HumanBody.boneId(b)))));
    }
    this.straighten(pos);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(this.index, 1));
    g.computeVertexNormals();
    this.normal = (g.getAttribute('normal') as THREE.BufferAttribute).array as Float32Array;
    g.dispose();
  }

  /** Lays points of the body, or of clothes on it, along its straight front, or draws them in at the waist. */
  straighten(pos: Float32Array): void {
    const shape = this.spec.kind === 'woman' ? this.spec.shape ?? 0 : 0;
    if (shape) {
      for (let i = 0; i < pos.length; i += 3) {
        const [x, y] = [Math.abs(pos[i]!), pos[i + 1]!];
        const waist = Math.exp(-(((y - 1.1) / 0.075) ** 2));
        const hips = Math.exp(-(((y - 0.92) / 0.1) ** 2));
        // The hands hang beside the hips and stay where they are.
        const k = shape * (1 - THREE.MathUtils.smoothstep(x, 0.2, 0.25));
        pos[i]! *= 1 + (0.06 * hips - 0.055 * waist) * k;
        pos[i + 2]! *= 1 + (0.05 * hips - 0.03 * waist) * k;
      }
    }
    if (!this.straight) return;
    for (let i = 0; i < pos.length; i += 3) {
      const z = pos[i + 2]!;
      if (z > 0) pos[i + 2] = z + this.straight.at(pos[i]!, pos[i + 1]!) * Math.min(1, z / 0.04);
    }
  }

  /** Index of a game joint group in HUMAN_BONES. */
  static boneId(name: string): number {
    return HUMAN_BONES.indexOf(name);
  }

  /**
   * Front and back depth of the body seen along z, for the vertices whose main bone is in `bones`:
   * where clothes, straps and badges lie. Cached per bone set.
   */
  depth(bones: readonly string[]): DepthMap {
    const key = bones.join(',');
    let m = this.maps.get(key);
    if (!m) {
      m = new DepthMap(this, new Set(bones.map((b) => HumanBody.boneId(b))));
      this.maps.set(key, m);
    }
    return m;
  }
}

/** Where a child's front runs straight: this far either side of the middle, from the belly up to the collar. */
const STRAIGHT = { x: 0.13, low: 0.98, high: 1.42 } as const;

/** What lies between a body's front and one with no hollows in it, seen from the side. */
class StraightFront {
  private readonly rows = Math.round((STRAIGHT.high - STRAIGHT.low) / DepthMap.CELL) + 1;
  private readonly cols = Math.round((2 * STRAIGHT.x) / DepthMap.CELL) + 1;
  private readonly out: Float32Array;

  constructor(body: DepthMap) {
    const { rows, cols } = this;
    this.out = new Float32Array(rows * cols);
    for (let c = 0; c < cols; c++) {
      const x = -STRAIGHT.x + c * DepthMap.CELL;
      const z = Array.from({ length: rows }, (_, r) => body.frontAt(x, STRAIGHT.low + r * DepthMap.CELL, 0));
      // A string pulled tight from top to bottom touches only what stands out.
      const string: number[] = [];
      for (let r = 0; r < rows; r++) {
        while (string.length > 1) {
          const [a, b] = [string[string.length - 2]!, string[string.length - 1]!];
          if ((z[b]! - z[a]!) * (r - a) > (z[r]! - z[a]!) * (b - a)) break;
          string.pop();
        }
        string.push(r);
      }
      // (Nothing at the sides, where the front turns away.)
      const k = Math.min(1, (STRAIGHT.x - Math.abs(x)) / 0.03);
      for (let i = 0; i + 1 < string.length; i++) {
        const [a, b] = [string[i]!, string[i + 1]!];
        for (let r = a; r <= b; r++) this.out[r * cols + c] = Math.max(0, z[a]! + ((z[b]! - z[a]!) * (r - a)) / (b - a) - z[r]!) * k;
      }
    }
  }

  at(x: number, y: number): number {
    const [u, v] = [(x + STRAIGHT.x) / DepthMap.CELL, (y - STRAIGHT.low) / DepthMap.CELL];
    if (u <= 0 || v <= 0 || u >= this.cols - 1 || v >= this.rows - 1) return 0;
    const [c, r] = [Math.floor(u), Math.floor(v)];
    const row = (q: number): number => this.out[q * this.cols + c]! * (1 - u + c) + this.out[q * this.cols + c + 1]! * (u - c);
    return row(r) * (1 - v + r) + row(r + 1) * (v - r);
  }
}

/** A 1 cm grid over x and y holding the body's front-most and back-most z. */
export class DepthMap {
  static readonly CELL = 0.01;
  readonly x0: number;
  readonly y0: number;
  readonly w: number;
  readonly h: number;
  readonly front: Float32Array;
  readonly back: Float32Array;

  constructor(body: HumanBody, bones: Set<number>) {
    const C = DepthMap.CELL;
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    const P = body.pos;
    for (let i = 0; i < body.n; i++) {
      if (!bones.has(body.bone[i]!) || body.feature[i] === Feature.Eye) continue;
      x0 = Math.min(x0, P[i * 3]!);
      x1 = Math.max(x1, P[i * 3]!);
      y0 = Math.min(y0, P[i * 3 + 1]!);
      y1 = Math.max(y1, P[i * 3 + 1]!);
    }
    // Room all round for the clothes laid over it (copy, then raster).
    const M = 8;
    this.x0 = (Math.floor(x0 / C) - M) * C;
    this.y0 = (Math.floor(y0 / C) - M) * C;
    this.w = Math.ceil((x1 - this.x0) / C) + M;
    this.h = Math.ceil((y1 - this.y0) / C) + M;
    this.front = new Float32Array(this.w * this.h).fill(-Infinity);
    this.back = new Float32Array(this.w * this.h).fill(Infinity);
    const I = body.index;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    for (let t = 0; t < I.length; t += 3) {
      const i0 = I[t]!;
      const i1 = I[t + 1]!;
      const i2 = I[t + 2]!;
      if (!bones.has(body.bone[i0]!) || !bones.has(body.bone[i1]!) || !bones.has(body.bone[i2]!)) continue;
      if (body.feature[i0] === Feature.Eye) continue;
      a.fromArray(P, i0 * 3);
      b.fromArray(P, i1 * 3);
      c.fromArray(P, i2 * 3);
      this.raster(a, b, c);
    }
  }

  /** A map of its own with the same depths, to lay clothes over. */
  copy(): DepthMap {
    const m = Object.create(DepthMap.prototype) as DepthMap;
    return Object.assign(m, this, { front: this.front.slice(), back: this.back.slice() });
  }

  /** Lays one triangle in. */
  raster(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): void {
    const C = DepthMap.CELL;
    const minX = Math.max(0, Math.floor((Math.min(a.x, b.x, c.x) - this.x0) / C));
    const maxX = Math.min(this.w - 1, Math.ceil((Math.max(a.x, b.x, c.x) - this.x0) / C));
    const minY = Math.max(0, Math.floor((Math.min(a.y, b.y, c.y) - this.y0) / C));
    const maxY = Math.min(this.h - 1, Math.ceil((Math.max(a.y, b.y, c.y) - this.y0) / C));
    const d = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y);
    if (Math.abs(d) < 1e-12) return;
    for (let gy = minY; gy <= maxY; gy++) {
      const py = this.y0 + gy * C;
      for (let gx = minX; gx <= maxX; gx++) {
        const px = this.x0 + gx * C;
        const l0 = ((b.y - c.y) * (px - c.x) + (c.x - b.x) * (py - c.y)) / d;
        const l1 = ((c.y - a.y) * (px - c.x) + (a.x - c.x) * (py - c.y)) / d;
        const l2 = 1 - l0 - l1;
        if (l0 < -0.02 || l1 < -0.02 || l2 < -0.02) continue;
        const z = l0 * a.z + l1 * b.z + l2 * c.z;
        const k = gy * this.w + gx;
        if (z > this.front[k]!) this.front[k] = z;
        if (z < this.back[k]!) this.back[k] = z;
      }
    }
  }

  private sample(arr: Float32Array, x: number, y: number, fallback: number): number {
    const C = DepthMap.CELL;
    const fx = (x - this.x0) / C;
    const fy = (y - this.y0) / C;
    const gx = Math.max(0, Math.min(this.w - 2, Math.floor(fx)));
    const gy = Math.max(0, Math.min(this.h - 2, Math.floor(fy)));
    const tx = Math.max(0, Math.min(1, fx - gx));
    const ty = Math.max(0, Math.min(1, fy - gy));
    let s = 0;
    let wsum = 0;
    for (const [ox, oy, w] of [[0, 0, (1 - tx) * (1 - ty)], [1, 0, tx * (1 - ty)], [0, 1, (1 - tx) * ty], [1, 1, tx * ty]] as const) {
      const v = arr[(gy + oy) * this.w + gx + ox]!;
      if (Number.isFinite(v) && w > 0) {
        s += v * w;
        wsum += w;
      }
    }
    return wsum > 0 ? s / wsum : fallback;
  }

  /** The body's front at (x, y); `fallback` off the body. */
  frontAt(x: number, y: number, fallback = 0): number {
    return this.sample(this.front, x, y, fallback);
  }

  backAt(x: number, y: number, fallback = 0): number {
    return this.sample(this.back, x, y, fallback);
  }

  /** Half the body's width at height y (the widest covered cell either side of the middle). */
  halfWidth(y: number): number {
    const C = DepthMap.CELL;
    const gy = Math.max(0, Math.min(this.h - 1, Math.round((y - this.y0) / C)));
    let r = 0;
    for (let gx = 0; gx < this.w; gx++) if (Number.isFinite(this.front[gy * this.w + gx]!)) r = Math.max(r, Math.abs(this.x0 + gx * C));
    return r;
  }

  /**
   * The body's outline at height y as radii from (0, y, cz) over `n` angles (0 = +x, turning to
   * +z): the farthest covered point along each ray. For skirts and coat tails that hang round it.
   */
  ring(y: number, cz: number, n: number): number[] {
    const out: number[] = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      let best = 0.02;
      for (let r = 0.01; r < 0.5; r += 0.005) {
        const x = dx * r;
        const z = cz + dz * r;
        const f = this.frontAt(x, y, -Infinity);
        const b = this.backAt(x, y, Infinity);
        if (z <= f + 1e-4 && z >= b - 1e-4) best = r;
      }
      out.push(best);
    }
    return out;
  }
}

const bodies = new Map<string, HumanBody>();
/** The shared body for a spec (builds rounded so similar people share one). */
/**
 * The face shapes and hand poses of one body type, packed once for the GPU. Only the vertices they
 * move get a column (`slot`, 1-based, 0 for none); each shape is a row of xyz deltas. After the face
 * shapes come the hands: half closed and closed, then the turn of the normals for each. Every
 * person of that type reads the same small texture, so a crowd of faces costs one texture per type,
 * not one per person (which is what three's own morph targets would cost: a texture per mesh).
 */
export interface FaceData {
  readonly kind: BodyKind;
  /** Base vertex -> column + 1, or 0 where no face shape moves it. */
  readonly slot: Int32Array;
  /** Column -> the finger that moves it: 1 thumb, 2 index, 3 the rest, plus 3 on the left; 0 on a face. */
  readonly digit: Uint8Array;
  /** Columns: vertices that move. */
  readonly count: number;
  /** Row k, column c at ((k * count) + c) * 3. */
  readonly deltas: Float32Array;
  texture(): THREE.DataTexture;
}

const faces = new Map<BodyKind, FaceData>();

/** The first of the four hand rows, after the face shapes. */
export const HAND_ROW = HUMAN_MORPHS.length;

function faceData(kind: BodyKind, morphs: Float32Array[], base: Int16Array, Q: number): FaceData {
  const had = faces.get(kind);
  if (had) return had;
  const n = morphs[0]!.length / 3;
  const c = decode();
  const handAt = c.get('handAt') as Uint16Array;
  const moved = c.get('digit') as Uint8Array;
  const slot = new Int32Array(n);
  let count = 0;
  for (let i = 0; i < n; i++) {
    if (moved[i] || morphs.some((m) => m[i * 3] !== 0 || m[i * 3 + 1] !== 0 || m[i * 3 + 2] !== 0)) slot[i] = ++count;
  }
  const rows = morphs.length + 4;
  const deltas = new Float32Array(rows * count * 3);
  const digit = new Uint8Array(count);
  {
    // The hands: each pose's moves, and how far its normals turn.
    const index = c.get('index') as Uint16Array;
    const normals = (p: Float32Array): Float32Array => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      g.setIndex(new THREE.BufferAttribute(index, 1));
      g.computeVertexNormals();
      return g.getAttribute('normal').array as Float32Array;
    };
    const open = Float32Array.from(base, (v) => v / Q);
    const n0 = normals(open);
    ['half', 'fist'].forEach((pose, k) => {
      const d = c.get(`${pose}:${kind}`) as Int16Array;
      const p = open.slice();
      handAt.forEach((i, h) => {
        for (let a = 0; a < 3; a++) p[i * 3 + a]! += d[h * 3 + a]! / Q;
      });
      const n1 = normals(p);
      handAt.forEach((i, h) => {
        const at = slot[i]! - 1;
        digit[at] = moved[i]!;
        for (let a = 0; a < 3; a++) {
          deltas[((HAND_ROW + k) * count + at) * 3 + a] = d[h * 3 + a]! / Q;
          deltas[((HAND_ROW + 2 + k) * count + at) * 3 + a] = n1[i * 3 + a]! - n0[i * 3 + a]!;
        }
      });
    });
  }
  for (let i = 0; i < n; i++) {
    const at = slot[i]! - 1;
    if (at < 0) continue;
    morphs.forEach((m, k) => deltas.set(m.subarray(i * 3, i * 3 + 3), (k * count + at) * 3));
  }
  let tex: THREE.DataTexture | null = null;
  const fd: FaceData = {
    kind,
    slot,
    digit,
    count,
    deltas,
    texture: () => {
      if (tex) return tex;
      const data = new Float32Array(Math.max(1, count) * rows * 4);
      for (let t = 0; t < rows * count; t++) {
        data.set(deltas.subarray(t * 3, t * 3 + 3), t * 4);
        data[t * 4 + 3] = digit[t % count]!;
      }
      tex = new THREE.DataTexture(data, Math.max(1, count), rows, THREE.RGBAFormat, THREE.FloatType);
      tex.needsUpdate = true;
      return tex;
    },
  };
  faces.set(kind, fd);
  return fd;
}

export function humanBody(spec: BodySpec): HumanBody {
  // Up to 1 is an ordinary person; brutes go past it.
  const r = (v: number): number => Math.round(Math.max(0, Math.min(1.8, v)) * 10) / 10;
  const s: BodySpec = { kind: spec.kind, heavy: r(spec.heavy), lean: r(spec.lean), muscle: r(spec.muscle), shape: r(spec.shape ?? 0), face: spec.face ?? 0, low: !!spec.low };
  const key = `${s.kind}|${s.heavy}|${s.lean}|${s.muscle}|${s.shape}|${s.face}|${s.low}`;
  let b = bodies.get(key);
  if (!b) {
    b = new HumanBody(s);
    bodies.set(key, b);
  }
  return b;
}
