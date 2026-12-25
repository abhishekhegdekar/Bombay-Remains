import * as THREE from 'three';
import { DOG_BONES, DOG_CLIPS, DOG_MESH, DOG_PARENT, DOG_Q, DOG_REST, DOG_SLIDES } from './dogData';
import { addFace, JAW_AT, type SkinSoup } from './dogFace';
import { GeoBuilder } from './geo';

/**
 * Sheru's body: Quaternius's animated Shiba (CC0), reshaped into a lean Indian street dog and baked
 * by tools/bake-dog.mjs. This file builds the skinned mesh, paints the coat and plays the clips;
 * what he does and when is in rig.ts (`Dog`) and systems/sheru.ts.
 */

type ClipName = keyof typeof DOG_CLIPS;
type BoneName = (typeof DOG_BONES)[number];

const bytes = (s: string): ArrayBuffer => {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
};
const i16 = (s: string): Int16Array => new Int16Array(bytes(s));

interface Clip {
  n: number;
  loop: boolean;
  duration: number;
  q: Int16Array;
  p: Int16Array;
}
let clipCache: Record<ClipName, Clip> | null = null;
function clips(): Record<ClipName, Clip> {
  if (!clipCache) {
    clipCache = {} as Record<ClipName, Clip>;
    for (const k of Object.keys(DOG_CLIPS) as ClipName[]) {
      const c = DOG_CLIPS[k];
      clipCache[k] = { n: c.n, loop: c.loop, duration: c.duration, q: i16(c.q), p: i16(c.p) };
    }
  }
  return clipCache;
}

/** Coat, pale parts, and the darker wash along the back. */
export interface DogCoat {
  coat: string;
  light: string;
  saddle: string;
  /** Big patches of this colour, as many street dogs have. */
  patch?: string;
  /** Ear tips fold over (0 to 1), left and right apart. */
  fold?: readonly [number, number];
  /** How far the tail hangs instead of curling over the back, 0 to 1. */
  drop?: number;
  /** Leaner, with a longer nose. */
  lean?: boolean;
  /** Belongs to nobody: no collar. */
  stray?: boolean;
}

const NB = DOG_BONES.length;
/** The jaw comes after the baked bones. */
const JAW = NB;
const geoCache = new Map<string, THREE.BufferGeometry>();

/** The painted, skinned geometry (one per coat and level of detail; callers clone nothing). */
function dogGeometry(coat: DogCoat, low: boolean): THREE.BufferGeometry {
  const key = `${coat.coat}|${coat.light}|${coat.saddle}|${coat.patch}|${coat.lean}|${low}`;
  const hit = geoCache.get(key);
  if (hit) return hit;
  const src = i16(DOG_MESH.pos);
  const n = src.length / 3;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < src.length; i++) pos[i] = src[i]! / DOG_Q;
  const paint = new Uint8Array(bytes(DOG_MESH.paint));
  const index = new Uint16Array(bytes(low ? DOG_MESH.indexLow : DOG_MESH.index));
  const smooth = new THREE.BufferGeometry();
  smooth.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  smooth.setIndex(new THREE.BufferAttribute(index, 1));
  smooth.computeVertexNormals();
  const N = smooth.getAttribute('normal');
  const col = new Float32Array(n * 3);
  const cCoat = new THREE.Color(coat.coat);
  const cLight = new THREE.Color(coat.light);
  const cSaddle = new THREE.Color(coat.saddle);
  const cPatch = new THREE.Color(coat.patch ?? coat.coat);
  const c = new THREE.Color();
  const parts = [new THREE.Color('#15110f'), new THREE.Color('#1b120c'), new THREE.Color('#8a4f1e'), new THREE.Color('#080605')];
  for (let i = 0; i < n; i++) {
    const code = paint[i]!;
    if (code >= 250) c.copy(parts[code - 252]!);
    else {
      const x = pos[i * 3]!;
      const y = pos[i * 3 + 1]!;
      const z = pos[i * 3 + 2]!;
      // Fur lies in soft streaks: a little darker and lighter along the body.
      const streak = Math.sin(z * 46 + Math.sin(y * 31) * 2.2) * Math.sin(y * 58 + z * 9) * 0.5 + 0.5;
      const back = THREE.MathUtils.smoothstep(N.getY(i), 0.25, 0.95) * (z < 0.42 ? 1 : 0.35);
      c.copy(cCoat).lerp(cSaddle, back * 0.62 + streak * 0.12);
      // Socks rather than white legs: the pale stops above the paw, but for the inside of the leg.
      const leg = THREE.MathUtils.smoothstep(y, 0.09, 0.17) * (1 - THREE.MathUtils.smoothstep(y, 0.3, 0.38));
      const m = THREE.MathUtils.smoothstep(code / 200, 0.36, 1) * (1 - leg * 0.72);
      c.lerp(cLight, m * 0.94);
      // Dust on the paws and up the legs, a darker muzzle end, shade between the legs.
      const dust = THREE.MathUtils.smoothstep(0.12 - y, 0, 0.12);
      c.lerp(cSaddle, dust * 0.22);
      if (z > 0.6) c.lerp(cSaddle, THREE.MathUtils.smoothstep(z, 0.62, 0.72) * 0.35);
      if (coat.patch) {
        // Over one eye and ear, a saddle, the root of the tail: with ragged edges, never the same both sides.
        const rag = Math.sin(z * 41 + x * 23) * 0.014 + Math.sin(y * 37 - x * 31) * 0.012;
        const spot = (px: number, py: number, pz: number, r: number): number => THREE.MathUtils.smoothstep(r - Math.hypot(x - px, (y - py) * 0.8, z - pz) + rag, -0.028, 0.03);
        const k = Math.max(spot(0.06, 0.83, 0.52, 0.1), spot(-0.09, 0.6, 0.12, 0.17), spot(0.1, 0.62, -0.2, 0.15), spot(0, 0.72, -0.42, 0.13), spot(-0.08, 0.86, 0.46, 0.05));
        c.lerp(cPatch, k * 0.95 * (z > 0.63 ? 0 : 1));
      }
      // The fur is dark round the eyes.
      const eye = Math.hypot(Math.abs(x) - 0.047, y - 0.789, z - 0.578);
      if (code / 200 > 0.36 || eye < 0.02) c.lerp(cSaddle, 0.85 * (1 - THREE.MathUtils.smoothstep(eye, 0.014, 0.034)));
      const inner = Math.max(0, -N.getY(i)) * (y < 0.45 && y > 0.2 && Math.abs(x) < 0.09 ? 0.2 : 0);
      c.multiplyScalar(1 - inner - streak * 0.05);
    }
    c.toArray(col, i * 3);
  }
  smooth.dispose();
  const soup: SkinSoup = {
    pos: Array.from(pos), col: Array.from(col), index: Array.from(index),
    joints: Array.from(new Uint8Array(bytes(DOG_MESH.joints))), weights: Array.from(new Uint8Array(bytes(DOG_MESH.weights)), (w) => w / 255),
  };
  addFace(soup, paint, DOG_BONES.indexOf('Head'), JAW, low, `#${cCoat.clone().lerp(cSaddle, 0.7).getHexString()}`);
  const count = soup.pos.length / 3;
  if (coat.lean) for (let i = 0; i < count; i++) {
    const [y, z] = [soup.pos[i * 3 + 1]!, soup.pos[i * 3 + 2]!];
    const chest = THREE.MathUtils.smoothstep(y, 0.3, 0.45) * (1 - THREE.MathUtils.smoothstep(z, 0.3, 0.42));
    soup.pos[i * 3]! *= 1 - 0.14 * chest;
    if (y > 0.36 && y < 0.56 && z > -0.3 && z < 0.2) soup.pos[i * 3 + 1]! += (0.56 - y) * 0.22;
    if (z > 0.6) soup.pos[i * 3 + 2]! += (z - 0.6) * 0.3;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(soup.pos, 3));
  g.setIndex(soup.index);
  g.computeVertexNormals();
  g.setAttribute('color', new THREE.Float32BufferAttribute(soup.col, 3));
  g.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(count), 1));
  g.setAttribute('surf', new THREE.BufferAttribute(new Float32Array(count), 1));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(soup.joints, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(soup.weights, 4));
  geoCache.set(key, g);
  return g;
}

/** One clip at a time (seconds, or a 0..1 phase of it) and how much of it. */
export interface Layer {
  clip: ClipName;
  /** Position in the clip, 0..1; loops wrap. */
  u: number;
  w: number;
}

const turnX = new THREE.Quaternion();
const ACROSS = new THREE.Vector3(1, 0, 0);

export class DogBody {
  readonly root: THREE.Group;
  readonly bones: THREE.Bone[] = [];
  readonly mesh: THREE.SkinnedMesh;
  private readonly by: Record<string, THREE.Bone> = {};
  private readonly acc = new Float32Array(NB * 4);
  private readonly offs = new Float32Array(DOG_SLIDES.length * 3);
  private readonly restP: Float32Array;
  private readonly jaw = new THREE.Bone();
  private readonly jawRest = new THREE.Quaternion();

  constructor(mat: THREE.Material, coat: DogCoat, collar: THREE.BufferGeometry | null, low = !GeoBuilder.leafFine) {
    this.root = new THREE.Group();
    const rq = i16(DOG_REST.q);
    const rp = i16(DOG_REST.p);
    this.restP = Float32Array.from(rp, (x) => x / DOG_Q);
    DOG_BONES.forEach((name, i) => {
      const b = new THREE.Bone();
      b.quaternion.set(rq[i * 4]!, rq[i * 4 + 1]!, rq[i * 4 + 2]!, rq[i * 4 + 3]!).normalize();
      b.position.fromArray(this.restP, i * 3);
      this.bones.push(b);
      this.by[name] = b;
      const p = DOG_PARENT[i]!;
      (p < 0 ? this.root : this.bones[p]!).add(b);
    });
    this.root.updateMatrixWorld(true);
    const head = this.by.Head!;
    head.getWorldQuaternion(this.jawRest).invert();
    this.jaw.position.copy(head.worldToLocal(JAW_AT.clone()));
    this.jaw.quaternion.copy(this.jawRest);
    head.add(this.jaw);
    this.jaw.updateMatrixWorld(true);
    this.bones.push(this.jaw);
    let geo = dogGeometry(coat, low);
    if (collar) geo = withCollar(geo, collar, DOG_BONES.indexOf('Neck1'), DOG_BONES.indexOf('Neck2'));
    this.mesh = new THREE.SkinnedMesh(geo, mat);
    this.mesh.castShadow = true;
    // Bones move him well outside the rest bounds (a leap, a sit), and he is small: a loose sphere.
    this.mesh.boundingSphere = geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.4, 0.1), 1.2);
    this.mesh.bind(new THREE.Skeleton(this.bones), new THREE.Matrix4());
    this.root.add(this.mesh);
  }

  /** Opens the mouth, radians. */
  gape(open: number): void {
    this.jaw.quaternion.copy(this.jawRest).multiply(turnX.setFromAxisAngle(ACROSS, open));
  }

  bone(name: BoneName): THREE.Bone {
    return this.by[name]!;
  }

  /** Blends the layers into the skeleton. Weights need not add up to one. */
  play(layers: ReadonlyArray<Layer>): void {
    const all = clips();
    const acc = this.acc.fill(0);
    const offs = this.offs.fill(0);
    let sum = 0;
    for (const { clip, u, w } of layers) {
      if (w <= 0.001) continue;
      const c = all[clip];
      sum += w;
      const f = c.loop ? (((u % 1) + 1) % 1) * c.n : Math.max(0, Math.min(1, u)) * (c.n - 1);
      const a = Math.floor(f) % c.n;
      const b = c.loop ? (a + 1) % c.n : Math.min(c.n - 1, a + 1);
      const k = f - Math.floor(f);
      for (const [fr, fw] of [[a, w * (1 - k)], [b, w * k]] as const) {
        if (fw <= 0) continue;
        const o = fr * NB * 4;
        for (let i = 0; i < NB * 4; i += 4) {
          const q = c.q;
          // Same side of the sphere as what is there already.
          const dot = acc[i]! * q[o + i]! + acc[i + 1]! * q[o + i + 1]! + acc[i + 2]! * q[o + i + 2]! + acc[i + 3]! * q[o + i + 3]!;
          const s = (dot < 0 ? -fw : fw) / 32767;
          acc[i]! += q[o + i]! * s;
          acc[i + 1]! += q[o + i + 1]! * s;
          acc[i + 2]! += q[o + i + 2]! * s;
          acc[i + 3]! += q[o + i + 3]! * s;
        }
        const po = fr * offs.length;
        for (let i = 0; i < offs.length; i++) offs[i]! += (c.p[po + i]! * fw) / DOG_Q;
      }
    }
    if (sum <= 0) return;
    for (let i = 0; i < NB; i++) this.bones[i]!.quaternion.set(acc[i * 4]!, acc[i * 4 + 1]!, acc[i * 4 + 2]!, acc[i * 4 + 3]!).normalize();
    DOG_SLIDES.forEach((b, i) => this.bones[b]!.position.set(offs[i * 3]! / sum, offs[i * 3 + 1]! / sum, offs[i * 3 + 2]! / sum));
  }

  dispose(): void {
    this.mesh.skeleton.dispose();
    if (!geoIsShared(this.mesh.geometry)) this.mesh.geometry.dispose();
  }
}

const geoIsShared = (g: THREE.BufferGeometry): boolean => [...geoCache.values()].includes(g);
const collarCache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

/** Adds a small rigid part (the collar) to the skinned mesh, held between two neck bones. */
function withCollar(dog: THREE.BufferGeometry, collar: THREE.BufferGeometry, a: number, b: number): THREE.BufferGeometry {
  const hit = collarCache.get(dog);
  if (hit) return hit;
  const g = new THREE.BufferGeometry();
  const n0 = dog.getAttribute('position').count;
  const flat = collar.index ? collar.toNonIndexed() : collar;
  const n1 = flat.getAttribute('position').count;
  for (const name of ['position', 'normal', 'color', 'sway', 'surf', 'uv', 'skinIndex', 'skinWeight']) {
    const src = dog.getAttribute(name);
    const k = src.itemSize;
    const out = new Float32Array((n0 + n1) * k);
    out.set(src.array as Float32Array);
    const add = flat.getAttribute(name);
    if (add) out.set((add.array as Float32Array).subarray(0, n1 * k), n0 * k);
    else if (name === 'skinIndex') for (let i = 0; i < n1; i++) out.set([a, b, 0, 0], (n0 + i) * 4);
    else if (name === 'skinWeight') for (let i = 0; i < n1; i++) out.set([0.5, 0.5, 0, 0], (n0 + i) * 4);
    g.setAttribute(name, name === 'skinIndex' ? new THREE.Uint16BufferAttribute(Array.from(out), 4) : new THREE.BufferAttribute(out, k));
  }
  const idx = Array.from(dog.index!.array);
  for (let i = 0; i < n1; i++) idx.push(n0 + i);
  g.setIndex(idx);
  collarCache.set(dog, g);
  geoCache.set(`collar:${g.id}`, g);
  return g;
}
