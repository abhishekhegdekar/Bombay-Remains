import * as THREE from 'three';
import { HAIR_ATLAS, HAIR_MESH, HAIR_Q } from './hairData';
import { CLOTHES_ATLAS } from './clothesData';
import { SKIN_ATLAS } from './skinData';
import { brim, isHat, type Skull } from './hats';
import { HUMAN_BONES, type HumanBody } from './human';
import type { HairStyle, Look } from './rig';

/**
 * Real hair: MakeHuman's strand-textured styles (CC0, tools/bake-hair.mjs), hung on each body's own
 * skull. It is part of the figure's one mesh: hair vertices carry their picture coordinates shifted
 * by HAIR_UV, and the figure shader (rig.ts skinShading) reads the strands and cuts the soft edge
 * for those alone. Baked crowds drop the coordinates and show the same hair in plain colour.
 */

type Style = keyof typeof HAIR_MESH;
/** Added to u on hair vertices, so the shader can tell them from skin and cloth. */
export const HAIR_UV = 4;
/** Added to u on real clothes (clothes.ts). */
export const CLOTH_UV = 8;
/** Added to u on the front of a real face (dress.ts): the skin's detail, brows, lips and beard. */
export const SKIN_UV = 16;
/** Added to u on eyeballs, whose picture coordinates are the direction from the eye's middle. */
export const EYE_UV = 32;
/** Added to u on a scarf's loose ends; v runs from the knot (0) to the tip (1). They stream (faceMorph.ts). */
export const FLOW_UV = 64;
/** The shared picture's bands, top to bottom, as fractions of its height: where each starts, how tall it is. */
export const BAND = { shade: [0, 9 / 32], cover: [9 / 32, 9 / 32], cloth: [18 / 32, 8 / 32], skin: [26 / 32, 6 / 32] } as const;

/** Decodes a baked base64 chunk. */
export const buf = (s: string): ArrayBuffer => {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
};

/** The box of a skull above the eyes: half-width, back, front, crown and eye height. */
export function skull(hb: HumanBody): Skull {
  const eye = hb.joints.eyeL!.y;
  const headId = HUMAN_BONES.indexOf('head');
  const s = { rx: 0, z0: Infinity, z1: -Infinity, crown: -Infinity, eye };
  for (let i = 0; i < hb.n; i++) {
    if (hb.bone[i] !== headId || hb.feature[i] === 2) continue;
    const y = hb.pos[i * 3 + 1]!;
    if (y < eye + 0.02) continue;
    s.rx = Math.max(s.rx, Math.abs(hb.pos[i * 3]!));
    s.crown = Math.max(s.crown, y);
    s.z0 = Math.min(s.z0, hb.pos[i * 3 + 2]!);
    s.z1 = Math.max(s.z1, hb.pos[i * 3 + 2]!);
  }
  return s;
}

/** Which real style a look wears (under a hat, what shows below it), or null for a bare head and where a veil or a rider's helmet hides it all. */
export function hairFor(L: Look, kind: string): Style | null {
  const f = kind === 'woman' || kind === 'oldwoman' || kind === 'girl';
  const pick: Partial<Record<HairStyle, Style>> = f
    ? { side: 'bob', short: 'bob', messy: 'bob', bun: 'bun', ponytail: 'ponytail', long: 'long', braid: 'braid', braids: 'braids', french: 'french', bangs: 'bangs' }
    : { side: 'side', short: 'short', messy: 'curly' };
  if (isHat(L.hairStyle)) return L.hairStyle === 'veil' || (L.hairStyle === 'helmet' && L.helmet) ? null : f ? 'bun' : 'short';
  const style = pick[L.hairStyle] ?? null;
  // Under cloth that goes over the shoulders (a sari, a dupatta) hair is worn up: loose, it went straight through it.
  if (f && style && /^(long|ponytail|braid|braids|french)$/.test(style) && (L.topStyle === 'sari' || L.extras?.includes('dupatta'))) return 'bun';
  return style;
}

/** Hair drawn back off the face: its edge is a real hairline, on skin. */
export const SLEEK: ReadonlySet<string> = new Set(['bun', 'ponytail', 'braid', 'french']);

/** Loose corners, three to a triangle: positions, normals and picture coordinates. */
interface Soup { p: number[]; n: number[]; uv: number[] }
/** One separate piece of a style (a cap, a tail, a plait's strand), with the box it lies in. */
interface Piece extends Soup { y0: number; y1: number; z1: number; wide: number }

const pieces = new Map<string, Piece[]>();

/** A baked style on a kind of body, taken apart into the pieces that hang together. */
function piecesOf(style: Style, kind: string, low: boolean): Piece[] {
  const key = `${style}|${kind}|${low}`;
  const had = pieces.get(key);
  if (had) return had;
  const src = HAIR_MESH[style];
  const raw = (src.pos as Partial<Record<string, string>>)[kind];
  if (!raw) return [];
  const P = new Int16Array(buf(raw));
  const N = new Int8Array(buf(src.nor));
  const U = new Uint16Array(buf(src.uv));
  const I = new Uint16Array(buf(low ? src.indexLow : src.index));
  // Corners at one place are one point, however many pictures meet there.
  const seen = new Map<string, number>();
  const same = Array.from({ length: P.length / 3 }, (_, i) => {
    const k = `${P[i * 3]},${P[i * 3 + 1]},${P[i * 3 + 2]}`;
    if (!seen.has(k)) seen.set(k, i);
    return seen.get(k)!;
  });
  const up = same.map((_, i) => i);
  const root = (i: number): number => {
    while (up[i] !== i) i = up[i] = up[up[i]!]!;
    return i;
  };
  for (let t = 0; t < I.length; t += 3) for (const k of [1, 2]) up[root(same[I[t + k]!]!)] = root(same[I[t]!]!);
  const out = new Map<number, Piece>();
  const wide = new Map<number, [number, number]>();
  for (let t = 0; t < I.length; t += 3) {
    const r = root(same[I[t]!]!);
    let q = out.get(r);
    if (!q) out.set(r, (q = { p: [], n: [], uv: [], y0: Infinity, y1: -Infinity, z1: -Infinity, wide: 0 }));
    const w = wide.get(r) ?? [Infinity, -Infinity];
    for (let k = 0; k < 3; k++) {
      const v = I[t + k]!;
      const [x, y, z] = [P[v * 3]! / HAIR_Q, P[v * 3 + 1]! / HAIR_Q, P[v * 3 + 2]! / HAIR_Q];
      q.p.push(x, y, z);
      q.n.push(N[v * 3]! / 127, N[v * 3 + 1]! / 127, N[v * 3 + 2]! / 127);
      q.uv.push(U[v * 2]! / 65535, U[v * 2 + 1]! / 65535);
      q.y0 = Math.min(q.y0, y);
      q.y1 = Math.max(q.y1, y);
      q.z1 = Math.max(q.z1, z);
      w[0] = Math.min(w[0], x);
      w[1] = Math.max(w[1], x);
    }
    wide.set(r, w);
  }
  for (const [r, q] of out) q.wide = wide.get(r)![1] - wide.get(r)![0];
  const list = [...out.values()];
  pieces.set(key, list);
  return list;
}

const add = (to: Soup, from: Soup, move?: (p: THREE.Vector3, n: THREE.Vector3) => void): void => {
  if (!move) {
    for (const k of ['p', 'n', 'uv'] as const) for (const v of from[k]) to[k].push(v);
    return;
  }
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < from.p.length; i += 3) {
    p.fromArray(from.p, i);
    n.fromArray(from.n, i);
    move(p, n);
    to.p.push(p.x, p.y, p.z);
    to.n.push(n.x, n.y, n.z);
  }
  for (const v of from.uv) to.uv.push(v);
};

/**
 * Where the `bangs` picture frays out from solid hair into single strands, as fractions of the shared
 * picture: every loose end laid on by hand (a hairline, a wisp) is a slip of it.
 */
const FRAY = { u0: 0.503, u1: 0.668, v0: 0.86, v1: 0.997 } as const;

/** A ribbon of strands along `path` (root to tip), `w` wide at each point, lying square to `out`. */
function ribbon(to: Soup, path: THREE.Vector3[], w: (k: number) => number, out: (p: THREE.Vector3) => THREE.Vector3, u: number, uw: number, v0: number, v1: number = FRAY.v1): void {
  const row = path.map((p, i) => {
    const k = i / (path.length - 1);
    const n = out(p);
    const along = path[Math.min(path.length - 1, i + 1)]!.clone().sub(path[Math.max(0, i - 1)]!);
    const side = along.cross(n).setLength(w(k) / 2);
    return { a: p.clone().sub(side), b: p.clone().add(side), n, v: v0 + (v1 - v0) * k };
  });
  for (let i = 0; i + 1 < row.length; i++) {
    const [s, t] = [row[i]!, row[i + 1]!];
    for (const [q, r, uu] of [[s.a, s, u], [s.b, s, u + uw], [t.b, t, u + uw], [s.a, s, u], [t.b, t, u + uw], [t.a, t, u]] as const) {
      to.p.push(q.x, q.y, q.z);
      to.n.push(r.n.x, r.n.y, r.n.z);
      to.uv.push(uu, r.v);
    }
  }
}

/** Steady noise, 0 to 1. */
const noise = (i: number): number => {
  const v = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * A style as it is worn, put together from the baked ones: a plait hangs from hair combed back sleek,
 * a bun sits low at the back of the head, and where the hair is drawn off the face its edge is fine
 * strands growing out of the skin, with a wisp or two that got away. `wild` (the infected) is hair nobody
 * has combed for weeks: matted, and hanging over the face.
 */
function worn(style: Style, kind: string, low: boolean, wild: boolean): Soup {
  const out: Soup = { p: [], n: [], uv: [] };
  const old = kind === 'oldwoman';
  let top = -Infinity;
  if (!SLEEK.has(style)) {
    const all = piecesOf(style, kind, low);
    for (const q of all) top = Math.max(top, q.y1);
    // Two plaits: the cap was drawn as big as a helmet, so it is taken in towards the head.
    const mid = new THREE.Vector3(0, top - 0.1, 0.025);
    const cap = (p: THREE.Vector3): void => {
      const d = p.clone().sub(mid);
      const r = Math.hypot(d.x / 0.088, Math.max(0, d.y) / 0.098, d.z / 0.112);
      if (r > 1 && p.y > top - 0.27) p.copy(mid).add(d.multiplyScalar(1 - ((r - 1) / r) * 0.8));
    };
    for (const q of all) add(out, q, style === 'braids' && q.y0 > top - 0.27 ? cap : undefined);
    if (style === 'long' || style === 'bangs') ends(out, top);
    if (wild) {
      mat(out, top, 0.03);
      const under = piecesOf('ponytail', kind, true);
      if (under.length) loose(out, faceLine(capOf(under), Math.max(...under.map((q) => q.y1)), true), true);
    }
    return out;
  }
  const sleek = piecesOf('ponytail', kind, low);
  for (const q of sleek) top = Math.max(top, q.y1);
  const isTail = (q: Piece): boolean => q.z1 < -0.03;
  for (const q of sleek) if (!isTail(q) || style === 'ponytail') add(out, q);
  if (style === 'bun') {
    // Down from the crown to where a knot is pinned, tipped to lie against the head.
    const turn = new THREE.Matrix4().makeRotationX(0.42);
    const from = new THREE.Vector3(0, top - 0.075, -0.095);
    const to = new THREE.Vector3(0, top - 0.104, -0.083);
    for (const q of piecesOf('bun', kind, low)) if (isTail(q)) add(out, q, (p, n) => {
      p.sub(from).multiplyScalar(old ? 0.86 : 0.98).applyMatrix4(turn).add(to);
      n.applyMatrix4(turn);
    });
  } else if (style === 'braid' || style === 'french') {
    // From the tie at the back of the crown, or woven in all the way down the head.
    if (style === 'french') for (const q of piecesOf('french', kind, low)) if (q.wide < 0.12) add(out, q);
    if (style === 'braid') for (const q of piecesOf('braid', kind, low)) if (q.y1 < top - 0.17) add(out, q, (p) => {
      const k = THREE.MathUtils.clamp((top - 0.2 - p.y) / 0.34, 0, 1);
      p.y += 0.125 - 0.03 * k;
      // Out over the back of the head at the top, down its own weight below.
      p.z -= 0.034 * (1 - k) ** 2 + 0.008;
    });
  }
  const line = faceLine(capOf(sleek), top, low);
  hairline(out, line, top, old);
  if (wild) mat(out, top, 0.2);
  if (wild || (!old && !low)) loose(out, line, wild);
  return out;
}

/** The piece that covers the head. */
const capOf = (all: Piece[]): Piece => all.reduce((a, b) => (b.z1 > 0.05 && b.wide + (b.y1 - b.y0) > a.wide + (a.y1 - a.y0) ? b : a), all.find((q) => q.z1 > 0.05) ?? all[0]!);
/** How far round the head the hairline is followed, either way from the middle of the forehead. */
const TURN = 1.62;

const headMid = (top: number): THREE.Vector3 => new THREE.Vector3(0, top - 0.1, 0.022);
/** Straight out of the head there. */
const outOf = (p: THREE.Vector3, top: number): THREE.Vector3 => new THREE.Vector3(p.x / 0.0081, (p.y - (top - 0.1)) / 0.012, (p.z - 0.022) / 0.0121).normalize();

/** The edge of the hair round the face, from ear to ear. */
function faceLine(cap: Piece, top: number, low: boolean): THREE.Vector3[] {
  const mid = headMid(top);
  const N = low ? 25 : 49;
  const v = new THREE.Vector3();
  // The lowest of the cap at each turn round the head.
  const edge = Array.from({ length: N }, (_, i) => {
    const a = ((i / (N - 1)) * 2 - 1) * TURN;
    let best: THREE.Vector3 | null = null;
    for (const near of [0.09, 0.18, 0.5]) {
      for (let k = 0; k < cap.p.length; k += 3) {
        v.fromArray(cap.p, k);
        if (Math.abs(Math.atan2(v.x - mid.x, v.z - mid.z) - a) < near && (!best || v.y < best.y)) best = v.clone();
      }
      if (best) break;
    }
    return best ?? new THREE.Vector3(Math.sin(a) * 0.088, top - 0.05, mid.z + Math.cos(a) * 0.1);
  });
  // Evened out, so that it runs in one soft line.
  let line = edge;
  for (let r = 0; r < 4; r++) line = line.map((e, i) => (line[i - 1] ?? e).clone().add(e).add(e).add(line[i + 1] ?? e).multiplyScalar(0.25));
  return line;
}

/** Fine strands growing out of the skin along that line and swept back over the hair behind it. */
function hairline(to: Soup, line: THREE.Vector3[], top: number, old: boolean): void {
  const tie = new THREE.Vector3(0, top - 0.075, -0.1);
  const out = (p: THREE.Vector3): THREE.Vector3 => outOf(p, top);
  const wide = 2.6 * (line[0]!.distanceTo(line[1]!) + line[1]!.distanceTo(line[2]!)) / 2 + 0.004;
  line.forEach((e, i) => {
    const back = tie.clone().sub(e).normalize();
    const n = out(e);
    back.addScaledVector(n, -back.dot(n)).normalize();
    const reach = (0.009 + 0.003 * Math.sin(i * 0.9) + 0.003 * noise(i)) * (old ? 0.8 : 1);
    const over = e.clone().addScaledVector(back, 0.026).addScaledVector(n, 0.0006);
    const at = e.clone().addScaledVector(back, 0.006).addScaledVector(n, 0.0026);
    const tip = e.clone().addScaledVector(back, -reach).addScaledVector(n, 0.0004);
    ribbon(to, [over, at, tip], () => wide, out, FRAY.u0 + noise(i + 40) * 0.13, wide * 0.9, 0.9);
  });
}

/** Wisps that got away at the temples; `wild`, over the face of somebody long past caring. */
function loose(to: Soup, line: THREE.Vector3[], wild: boolean): void {
  const top = line[(line.length - 1) / 2]!.y + 0.045;
  const out = (p: THREE.Vector3): THREE.Vector3 => outOf(p, top);
  const wisps: Array<[turn: number, long: number, wide: number]> = wild
    ? [[-1.12, 0.19, 0.008], [-1.0, 0.17, 0.006], [-0.84, 0.18, 0.006], [-0.7, 0.14, 0.004], [-0.42, 0.09, 0.0035], [-0.2, 0.12, 0.003], [0.26, 0.075, 0.003], [0.5, 0.15, 0.0045], [0.72, 0.13, 0.005], [0.88, 0.17, 0.006], [1.02, 0.2, 0.007], [1.14, 0.17, 0.008]]
    : [[-1.0, 0.085, 0.0055], [-1.12, 0.06, 0.004], [1.03, 0.075, 0.005]];
  wisps.forEach(([a, long, w], i) => {
    const e = line[Math.round(((a / TURN + 1) / 2) * (line.length - 1))]!;
    const face = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
    const path = [0, 0.15, 0.32, 0.5, 0.68, 0.85, 1].map((k) => {
      const p = e.clone();
      p.y -= long * k * (0.7 + 0.3 * k);
      // Out over the brow and the cheekbone, then in under it: an S, never a rule.
      p.addScaledVector(face, 0.002 + (wild ? 0.021 : 0.006) * Math.sin(Math.min(1, k * 1.3) * Math.PI) + (wild ? 0.016 * k : 0));
      p.z += (wild ? 0.004 : 0.012) * Math.sin(k * 4.2 + i) * k - (wild ? 0 : 0.01 * k);
      p.x += (noise(i + 3) - 0.5) * (wild ? 0.05 : 0.008) * k;
      return p;
    });
    ribbon(to, path, (k) => w * (1 - 0.85 * k * k), out, FRAY.u0 + 0.019 * i, 0.012, FRAY.v0);
  });
}

/** Loose hair thins out into strands at its ends, longest in the middle of the back. */
function ends(to: Soup, top: number): void {
  const [N, WIDE] = [21, 0.2];
  const low = new Map<number, THREE.Vector3>();
  for (let i = 0; i < to.p.length; i += 3) {
    const [x, y, z] = [to.p[i]!, to.p[i + 1]!, to.p[i + 2]!];
    if (y > top - 0.26 || Math.abs(x) > WIDE / 2) continue;
    const k = Math.round((x / WIDE + 0.5) * (N - 1)) * 2 + (z > 0.02 ? 1 : 0);
    const was = low.get(k);
    if (!was || y < was.y) low.set(k, new THREE.Vector3(x, y, z));
  }
  const end = Math.min(...[...low.values()].map((p) => p.y));
  for (const [k, p] of low) if (p.y < end + 0.1) for (let layer = 0; layer < 2; layer++) {
    const face = new THREE.Vector3(p.x * 2, 0, k % 2 ? 1 : -1).normalize();
    const long = 0.02 + 0.05 * noise(k + layer * 31) - Math.abs(p.x) * 0.25;
    const path = [0, 0.3, 0.6, 0.85, 1].map((q) => p.clone().add(new THREE.Vector3((noise(k * 3 + layer) - 0.5) * 0.02 * q - p.x * 0.12 * q, 0.055 - (0.055 + long) * q, 0)).addScaledVector(face, 0.003 + layer * 0.002 - 0.006 * q));
    ribbon(to, path, (q) => 0.026 * (1 - q) ** 0.7 + 0.001, () => face, 0.006 + noise(k + layer * 7) * 0.04, 0.03, 0.56, 0.658);
  }
}

/** Matted and pulled about: locks swing and clump, more the further they hang (from `from` below the crown). */
function mat(s: Soup, top: number, from: number): void {
  for (let i = 0; i < s.p.length; i += 3) {
    const [x, y, z] = [s.p[i]!, s.p[i + 1]!, s.p[i + 2]!];
    const k = THREE.MathUtils.clamp((top - from - y) / 0.3, 0, 1);
    const lock = Math.round((x * 0.8 + z) * 70);
    s.p[i] = x + (Math.sin(y * 46 + lock * 2.1) * 0.007 + (noise(lock) - 0.5) * 0.016) * k;
    s.p[i + 1] = y + (noise(lock + 9) - 0.35) * 0.09 * k * k;
    s.p[i + 2] = z + Math.sin(y * 39 + lock) * 0.006 * k;
  }
}

const cache = new Map<string, THREE.BufferGeometry>();

/** The hair for this body, in the figure's frame (a fresh copy, painted). */
export function hairGeometry(style: Style, hb: HumanBody, plain: HumanBody, colour: string, low: boolean, wild = false, hat: HairStyle = 'bald'): THREE.BufferGeometry | null {
  const kind = hb.spec.kind;
  if (!(HAIR_MESH[style].pos as Partial<Record<string, string>>)[kind]) return null;
  const key = `${style}|${kind}|${low}|${wild}`;
  let base = cache.get(key);
  if (!base) {
    const s = worn(style, kind, low, wild);
    base = new THREE.BufferGeometry();
    base.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(s.p), 3));
    base.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(s.n), 3));
    // The hair fills the top of the shared picture (BAND), whose strands these coordinates name.
    base.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(s.uv, (v, i) => v + (i % 2 ? 0 : HAIR_UV)), 2));
    cache.set(key, base);
  }
  const g = base.clone();
  const count = g.getAttribute('position').count;
  const c = new THREE.Color(colour);
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) c.toArray(col, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('surf', new THREE.BufferAttribute(new Float32Array(count).fill(-1), 1));
  g.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(count), 1));
  // A heavier or leaner head than the plain body's: stretch the hair with it.
  const a = skull(plain);
  const b = skull(hb);
  const kx = b.rx / a.rx;
  const ky = (b.crown - b.eye) / (a.crown - a.eye);
  const kz = (b.z1 - b.z0) / (a.z1 - a.z0);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < count; i++) p.setXYZ(i, p.getX(i) * kx, b.eye + (p.getY(i) - a.eye) * ky, b.z0 + (p.getZ(i) - a.z0) * kz);
  if (isHat(hat)) {
    // Flat to the head under a hat, from a little below its edge up.
    const mid = new THREE.Vector3(0, b.eye, (b.z0 + b.z1) / 2);
    const v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      v.fromBufferAttribute(p, i).sub(mid);
      // A knot at the back goes below it.
      if (v.z + mid.z < b.z0 - 0.012) {
        p.setY(i, p.getY(i) - 0.045);
        continue;
      }
      const under = THREE.MathUtils.smoothstep(v.y + mid.y - brim(hat, b, v.z + mid.z), -0.016, 0.004);
      const r = Math.hypot(v.x / b.rx, Math.max(0, v.y) / (b.crown - b.eye), v.z / ((b.z1 - b.z0) / 2));
      if (under > 0 && r > 0.96) v.multiplyScalar(1 - under * (1 - 0.96 / r));
      // None of it hangs out over the forehead: there it is combed up inside.
      const brow = 1 - THREE.MathUtils.smoothstep(Math.atan2(Math.abs(v.x) / b.rx, v.z / ((b.z1 - b.z0) / 2)), 0.75, 1.15);
      if (brow > 0 && r > 0.88) v.multiplyScalar(1 - brow * (1 - 0.88 / r));
      p.setXYZ(i, v.x + mid.x, v.y + mid.y, v.z + mid.z);
    }
  }
  return g;
}

/**
 * One picture for hair, clothes and faces, so a dressed person still reads a single extra texture:
 * the strands' shade, their coverage, the clothes' folds (clothes.ts) and the faces' skin
 * (tools/bake-skin.mjs), in the bands of BAND. Grey and solid until it loads.
 */
export const hairAtlas: { value: THREE.Texture | null } = { value: null };
if (typeof Image !== 'undefined' && typeof document !== 'undefined') {
  const t = new THREE.Texture();
  const px = document.createElement('canvas');
  px.width = 1;
  px.height = 32;
  const x = px.getContext('2d');
  if (x) {
    x.fillStyle = '#808080';
    x.fillRect(0, 0, 1, 32);
  }
  t.image = px;
  t.flipY = false;
  t.anisotropy = 4;
  t.needsUpdate = true;
  hairAtlas.value = t;
  const load = (src: string): Promise<HTMLImageElement> =>
    new Promise((ok, no) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = no;
      img.src = src;
    });
  void Promise.all([load(HAIR_ATLAS), load(CLOTHES_ATLAS), load(SKIN_ATLAS)])
    .then(([hair, clothes, skin]) => {
      const c = document.createElement('canvas');
      c.width = hair.width;
      // 4096 tall: as large as every phone takes.
      c.height = Math.round(hair.height / BAND.cloth[0]);
      const g = c.getContext('2d');
      if (!g) return;
      g.drawImage(hair, 0, 0);
      g.drawImage(clothes, 0, c.height * BAND.cloth[0], c.width, c.height * BAND.cloth[1]);
      g.drawImage(skin, 0, c.height * BAND.skin[0], c.width, c.height * BAND.skin[1]);
      // A new size needs a new upload, so the small stand-in is let go first.
      t.dispose();
      t.image = c;
      t.needsUpdate = true;
    })
    // Without the picture people keep their plain colours.
    .catch(() => undefined);
}
