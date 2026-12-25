import * as THREE from 'three';
import { CLOTHES_HIDE, CLOTHES_Q, GARMENTS } from './clothesData';
import { buf, CLOTH_UV } from './hair';
import { DepthMap, HUMAN_BONES, type HumanBody } from './human';
import type { Look } from './rig';

/**
 * Real clothes: MakeHuman's garments (CC0, tools/bake-clothes.mjs), hung on each body and build. A
 * garment is cloth of its own standing off the skin, with a collar, folds and seams, and the skin
 * it covers is left out. Dressing (dress.ts) dyes it, cuts it to length and adds it to the
 * person's one mesh, its picture coordinates shifted by CLOTH_UV for the figure shader.
 */
export type Garment = keyof typeof GARMENTS;
export const GARMENT_LIST = Object.keys(GARMENTS) as Garment[];

/** What a look wears of the real clothes. Anything missing is painted on the body (dress.ts). */
export interface Outfit {
  top: Garment | null;
  /** Under a bib: the shirt below the dungarees. */
  under: Garment | null;
  legs: Garment | null;
  shoes: boolean;
}

export function outfitFor(L: Look, female: boolean): Outfit {
  const tee: Garment = female ? 'blouse' : 'tee';
  const s = L.topStyle;
  const skirt = s === 'sari' || s === 'habit';
  if (s === 'overalls') return { top: 'dungarees', under: tee, legs: null, shoes: true };
  return {
    // (Schoolgirls wear a skirt and the boys trousers.)
    // A sari's blouse and a nun's habit fit close: those stay painted.
    top: skirt ? null : s === 'tshirt' || s === 'vest' ? tee : 'shirt',
    under: null,
    legs: skirt || L.extras?.includes('dhoti') || (s === 'school' && female) ? null : 'jeans',
    shoes: !L.extras?.includes('dhoti'),
  };
}

/** A garment hung on one body: shared points, with a vertex per point and picture coordinate. */
export interface Hung {
  pos: Float32Array;
  uv: Float32Array;
  weld: Uint16Array;
  skinIndex: Uint8Array;
  skinWeight: Uint8Array;
  index: Uint16Array;
}

const raw = new Map<Garment, { uv: Float32Array; weld: Uint16Array; skinIndex: Uint8Array; skinWeight: Uint8Array; index: Uint16Array; indexLow: Uint16Array }>();
function data(name: Garment): NonNullable<ReturnType<typeof raw.get>> {
  let d = raw.get(name);
  if (!d) {
    const g = GARMENTS[name];
    d = {
      uv: Float32Array.from(new Uint16Array(buf(g.uv)), (v, i) => v / 65535 + (i % 2 ? 0 : CLOTH_UV)),
      weld: new Uint16Array(buf(g.weld)),
      skinIndex: new Uint8Array(buf(g.skinIndex)),
      skinWeight: new Uint8Array(buf(g.skinWeight)),
      index: new Uint16Array(buf(g.index)),
      indexLow: new Uint16Array(buf(g.indexLow)),
    };
    raw.set(name, d);
  }
  return d;
}

const hung = new WeakMap<HumanBody, Map<string, Hung>>();

/** The garment on this body, in the figure's frame. Shared: copy before changing it. */
export function hang(name: Garment, hb: HumanBody, low: boolean): Hung {
  let mine = hung.get(hb);
  if (!mine) hung.set(hb, (mine = new Map()));
  const key = `${name}|${low}`;
  let h = mine.get(key);
  if (!h) {
    const d = data(name);
    const at = GARMENTS[name].pos as Record<string, string>;
    const pos = Float32Array.from(new Int16Array(buf(at[hb.spec.kind]!)), (v) => v / CLOTHES_Q);
    for (const [build, w] of hb.builds) {
      if (w <= 0) continue;
      const b = new Int16Array(buf(at[build]!));
      for (let i = 0; i < pos.length; i++) pos[i]! += (b[i]! / CLOTHES_Q) * w;
    }
    hb.straighten(pos);
    h = { pos, uv: d.uv, weld: d.weld, skinIndex: d.skinIndex, skinWeight: d.skinWeight, index: low ? d.indexLow : d.index };
    mine.set(key, h);
  }
  return h;
}

let hides: Uint8Array | null = null;
/** Whether a garment covers a body vertex for good, so its skin need not be drawn. */
export function covers(name: Garment, vertex: number): boolean {
  hides ??= new Uint8Array(buf(CLOTHES_HIDE));
  return ((hides[vertex]! >> GARMENT_LIST.indexOf(name)) & 1) === 1;
}

/** Cloth triangles being cut and dyed: one entry per corner-sharing vertex. */
export class Cloth {
  readonly p: number[] = [];
  readonly uv: number[] = [];
  /** Dense joint weights, HUMAN_BONES.length per vertex. */
  readonly w: number[] = [];
  /** Vertices at the same point of cloth share a number, for smooth normals across seams. */
  readonly weld: number[] = [];
  tris: number[];
  private nextWeld: number;

  constructor(h: Hung) {
    this.p = Array.from(h.pos);
    this.uv = Array.from(h.uv);
    this.weld = Array.from(h.weld);
    this.tris = Array.from(h.index);
    const n = this.weld.length;
    const NB = HUMAN_BONES.length;
    this.w = new Array<number>(n * NB).fill(0);
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) this.w[i * NB + h.skinIndex[i * 4 + k]!]! += h.skinWeight[i * 4 + k]! / 255;
    this.nextWeld = 1 + this.weld.reduce((a, b) => Math.max(a, b), 0);
  }

  at(i: number, out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(this.p[i * 3]!, this.p[i * 3 + 1]!, this.p[i * 3 + 2]!);
  }

  /** The joint that moves a vertex most. */
  bone(i: number): string {
    const NB = HUMAN_BONES.length;
    let b = 0;
    for (let k = 1; k < NB; k++) if (this.w[i * NB + k]! > this.w[i * NB + b]!) b = k;
    return HUMAN_BONES[b]!;
  }

  /**
   * Cuts a `size` grid into the cloth near the zero line of `field`, from (x0, y0) to (x1, y1), so
   * a curved cut that follows runs smoothly over coarse cloth.
   */
  refine(field: (p: THREE.Vector3, bone: string) => number, size: number, [x0, y0, x1, y1]: readonly [number, number, number, number]): void {
    const near = (p: THREE.Vector3, bone: string): boolean => Math.abs(field(p, bone)) < size * 2.5;
    for (let x = x0; x <= x1; x += size) this.cut((p, bone) => (near(p, bone) ? p.x - x : Number.NaN));
    for (let y = y0; y <= y1; y += size) this.cut((p, bone) => (near(p, bone) ? p.y - y : Number.NaN));
  }

  /**
   * Cuts along the zero line of `field` (NaN leaves a triangle whole). With `drop`, cloth on the
   * positive side is thrown away: a sleeve cut short, a neck cut low.
   */
  cut(field: (p: THREE.Vector3, bone: string) => number, drop = false): void {
    const n0 = this.weld.length;
    const val: number[] = [];
    for (let i = 0; i < n0; i++) val.push(field(this.at(i), this.bone(i)));
    const NB = HUMAN_BONES.length;
    const made = new Map<number, number>();
    const welds = new Map<number, number>();
    const mid = (a: number, b: number): number => {
      if (a > b) [a, b] = [b, a];
      const key = a * 65536 + b;
      let id = made.get(key);
      if (id !== undefined) return id;
      const t = val[a]! / (val[a]! - val[b]!);
      id = this.weld.length;
      for (let c = 0; c < 3; c++) this.p.push(this.p[a * 3 + c]! + (this.p[b * 3 + c]! - this.p[a * 3 + c]!) * t);
      for (let c = 0; c < 2; c++) this.uv.push(this.uv[a * 2 + c]! + (this.uv[b * 2 + c]! - this.uv[a * 2 + c]!) * t);
      for (let c = 0; c < NB; c++) this.w.push(this.w[a * NB + c]! + (this.w[b * NB + c]! - this.w[a * NB + c]!) * t);
      const [wa, wb] = [Math.min(this.weld[a]!, this.weld[b]!), Math.max(this.weld[a]!, this.weld[b]!)];
      const wk = wa * 65536 + wb;
      if (!welds.has(wk)) welds.set(wk, this.nextWeld++);
      this.weld.push(welds.get(wk)!);
      made.set(key, id);
      return id;
    };
    const out: number[] = [];
    const T = this.tris;
    for (let t = 0; t < T.length; t += 3) {
      let [a, b, c] = [T[t]!, T[t + 1]!, T[t + 2]!];
      const f = [val[a]!, val[b]!, val[c]!];
      if (f.some((v) => Number.isNaN(v))) {
        if (!drop || !f.some((v) => v > 0)) out.push(a, b, c);
        continue;
      }
      const [sa, sb, sc] = f.map((v) => v >= 0) as [boolean, boolean, boolean];
      if (sa === sb && sb === sc) {
        if (!drop || !sa) out.push(a, b, c);
        continue;
      }
      if (sb !== sa && sb !== sc) [a, b, c] = [b, c, a];
      else if (sc !== sa && sc !== sb) [a, b, c] = [c, a, b];
      const ab = mid(a, b);
      const ac = mid(a, c);
      const lone = val[a]! >= 0;
      if (!drop || !lone) out.push(a, ab, ac);
      if (!drop || lone) out.push(ab, b, c, ab, c, ac);
    }
    this.tris = out;
  }

  /** Smooth normals, joined across the picture's seams. */
  normals(): Float32Array {
    const sum = new Float32Array(this.nextWeld * 3);
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let t = 0; t < this.tris.length; t += 3) {
      const ids = [this.tris[t]!, this.tris[t + 1]!, this.tris[t + 2]!];
      this.at(ids[0]!, a);
      this.at(ids[1]!, b).sub(a);
      this.at(ids[2]!, c).sub(a);
      b.cross(c);
      for (const i of ids) {
        const k = this.weld[i]! * 3;
        sum[k]! += b.x;
        sum[k + 1]! += b.y;
        sum[k + 2]! += b.z;
      }
    }
    const out = new Float32Array(this.weld.length * 3);
    for (let i = 0; i < this.weld.length; i++) {
      a.fromArray(sum, this.weld[i]! * 3).normalize();
      a.toArray(out, i * 3);
    }
    return out;
  }

  /** Lays this cloth's trunk into a depth map, so kit lies on the clothes and not inside them. */
  into(map: DepthMap): void {
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const trunk = Array.from({ length: this.weld.length }, (_, i) => /^(torso|hips|leg|shin)/.test(this.bone(i)));
    for (let t = 0; t < this.tris.length; t += 3) {
      const [i, j, k] = [this.tris[t]!, this.tris[t + 1]!, this.tris[t + 2]!];
      if (trunk[i] || trunk[j] || trunk[k]) map.raster(this.at(i, a), this.at(j, b), this.at(k, c));
    }
  }
}
