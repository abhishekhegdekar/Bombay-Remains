import * as THREE from 'three';
import { COW_INDEX, COW_INDEX_LOW, COW_MARKS, COW_POSITION, COW_Q } from './cowData';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeoBuilder } from './geo';
import { Surf } from './surfaces';

/**
 * Cows. One body (tools/bake-cow.mjs) in every coat, standing or lying down, with a calf or as Sarja the
 * bullock; painted corner by corner, dressed in what they wear for a festival, and moved in the shader:
 * she looks round, chews, and her tail keeps the flies off. So a cow is one draw.
 */

/** What a corner is made of, as the bake wrote it. */
const Part = { hide: 0, horn: 1, hoof: 2, muzzle: 3, eye: 4, ear: 5, udder: 6, tuft: 7 } as const;

export interface CowLook {
  coat: string;
  /** Patches of a second colour, and where the hide darkens over the shoulders and hump. */
  patch?: string;
  shoulder?: string;
  muzzle: string;
  /** Two bands and a tip on the horns; plain horn without. */
  horns?: readonly [string, string];
  garland?: boolean;
  /** Cloth over the back, with its border. */
  cloth?: readonly [string, string];
  lying?: boolean;
  calf?: boolean;
  bullock?: boolean;
}

/** The three of the road: a white one with a grey shoulder, a red one with her calf, a black and white one. */
export const COWS: readonly CowLook[] = [
  { coat: '#e9e3d6', shoulder: '#a9a49b', muzzle: '#3d3532', horns: ['#c8281f', '#2e6fb7'], garland: true },
  { coat: '#a8663c', patch: '#d9b48c', shoulder: '#8a4f2e', muzzle: '#c98f7c' },
  { coat: '#e6e1d8', patch: '#463e38', muzzle: '#d9a396', horns: ['#f2a01a', '#c8281f'], cloth: ['#a8327a', '#f2c230'], garland: true },
];
export const SARJA: CowLook = { coat: '#e4ddcd', shoulder: '#b7b0a2', muzzle: '#4a403a', horns: ['#b8623a', '#b8623a'], bullock: true };

const bytes = (s: string): ArrayBuffer => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer as ArrayBuffer;
let data: { p: Float32Array; m: Uint8Array; fine: Uint16Array; low: Uint16Array } | null = null;
const cowData = (): NonNullable<typeof data> => {
  if (!data) {
    const q = new Int16Array(bytes(COW_POSITION));
    data = { p: Float32Array.from(q, (v) => v / COW_Q), m: new Uint8Array(bytes(COW_MARKS)), fine: new Uint16Array(bytes(COW_INDEX)), low: new Uint16Array(bytes(COW_INDEX_LOW)) };
  }
  return data;
};

const ease = THREE.MathUtils.smoothstep;
const bump = (x: number, m: number, w: number): number => Math.exp(-(((x - m) / w) ** 2));

/** Down on the ground: how far she sinks. Her standing legs go up inside her; the folded ones are made by `folded`. */
const DOWN = 0.64;
function lie(x: number, y: number, z: number, part: number): [number, number, number] {
  if (part === Part.tuft || (z > 1.05 && y < 1.2 && Math.abs(x) < 0.06)) {
    // The tail lies on the ground behind her.
    const drop = Math.max(0, 0.72 - y);
    return [x + drop * 0.35, Math.max(y, 0.67) - DOWN, z - 0.02 + drop * 0.45];
  }
  if (part === Part.udder) return [x, Math.max(y, 0.75) - DOWN, z];
  // The dewlap spreads on the ground; everything lower at the sides is a leg.
  if (Math.abs(x) < 0.07 && z < 0) return [x, Math.max(y, 0.67) - DOWN, z];
  return [y < 0.8 ? x * 0.85 : x, Math.max(y, 0.74) - DOWN, z];
}

type Ring = readonly [x: number, y: number, z: number, r: number, hoof?: boolean];
/** A leg folded on the ground, as rings from the body down to the hoof. */
const FOLDED: readonly (readonly Ring[])[] = [
  [[0.17, 0.3, -0.12, 0.05], [0.2, 0.26, -0.22, 0.095], [0.235, 0.16, -0.45, 0.072], [0.25, 0.085, -0.6, 0.066], [0.25, 0.07, -0.655, 0.045], [0.25, 0.066, -0.66, 0.01]],
  [[0.25, 0.09, -0.6, 0.02], [0.27, 0.06, -0.56, 0.05], [0.295, 0.048, -0.38, 0.037], [0.3, 0.05, -0.27, 0.045], [0.3, 0.052, -0.23, 0.05, true], [0.3, 0.045, -0.14, 0.045, true], [0.3, 0.045, -0.135, 0.01, true]],
  [[0.13, 0.4, 0.44, 0.05], [0.17, 0.35, 0.52, 0.14], [0.23, 0.28, 0.67, 0.16], [0.3, 0.18, 0.83, 0.11], [0.32, 0.1, 0.95, 0.07], [0.32, 0.09, 1.0, 0.05], [0.32, 0.09, 1.01, 0.01]],
  [[0.33, 0.1, 1.0, 0.02], [0.345, 0.07, 0.95, 0.055], [0.37, 0.05, 0.72, 0.04], [0.38, 0.052, 0.55, 0.047], [0.38, 0.054, 0.51, 0.053, true], [0.38, 0.046, 0.41, 0.046, true], [0.38, 0.046, 0.405, 0.01, true]],
];

/** A cow facing -z with her feet on y = 0. `aCow`: how far a corner goes with her head, her tail and her jaw. */
export function cowGeo(look: CowLook, low = false): THREE.BufferGeometry {
  const { p, m, fine, low: coarse } = cowData();
  const n = p.length / 3;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const move = new Float32Array(n * 3);
  const [coat, patch, shoulder, muzzle] = [look.coat, look.patch ?? look.coat, look.shoulder ?? look.coat, look.muzzle].map((c) => new THREE.Color(c));
  const [h1, h2, tip, horn, hoof, eye, pink, dark] = [look.horns?.[0] ?? '#6b5a48', look.horns?.[1] ?? '#857258', look.horns ? '#f2c230' : '#3a3029', '#8d7a62', '#2b2520', '#120d0a', '#d79a90', '#2e2824'].map((c) => new THREE.Color(c));
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    let [x, y, z] = [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!];
    const part = m[i * 3 + 2]!;
    const pale = m[i * 3 + 1]! / 255;
    const [ox, oy, oz] = [x, y, z];
    // Paint.
    if (part === Part.horn) {
      const t = (y - 1.46) / 0.36;
      if (t < 0.12) c.copy(horn!);
      else c.copy(t < 0.45 ? h1! : t < 0.8 ? h2! : tip!);
    } else if (part === Part.hoof) c.copy(hoof!);
    else if (part === Part.eye) c.copy(eye!);
    else if (part === Part.muzzle) c.copy(muzzle!).lerp(coat!, ease(z, -1.2, -1.12) * 0.7);
    else if (part === Part.udder) c.copy(pink!).lerp(coat!, 0.4);
    else if (part === Part.tuft) c.copy(dark!);
    else {
      c.copy(coat!).lerp(patch!, look.patch ? ease(pale, 0.35, 0.65) : 0);
      // Darker over the neck, the shoulders and the hump; paler under the belly and down the legs.
      const k = bump(z, -0.32, 0.3) * ease(y, 0.75, 1.35);
      c.lerp(shoulder!, k * (0.75 + 0.25 * bump(z, -0.2, 0.16)));
      c.lerp(dark!, 0.55 * bump(y, 0.17, 0.07) * (look.patch ? 0.2 : 0.5));
      if (part === Part.ear) c.lerp(pink!, z < -0.79 ? 0.45 : 0.05);
      // Round the eyes and along the nose.
      c.lerp(dark!, 0.55 * bump(Math.hypot(Math.abs(x) - 0.15, y - 1.355, (z + 0.965) * 0.8), 0, 0.045));
    }
    c.multiplyScalar(part === Part.eye ? 1 : 0.62 + 0.42 * (m[i * 3]! / 255));
    // Her calf: a big head on long legs, no horns yet, no hump.
    if (look.calf) {
      if (part === Part.horn) [x, y, z] = [0.12 * Math.sign(x), 1.47, -0.88];
      if (y > 1.42 && z > -0.6 && z < 0.2) y = 1.42 + (y - 1.42) * 0.25;
      if (part === Part.udder) y += 0.12;
      y -= 0.12 * bump(z, -0.45, 0.2) * (1 - ease(y, 0.6, 1)) * -1;
      const k = 1 - ease(z, -0.95, -0.7);
      [x, y, z] = [x * (1 + 0.25 * k), 1.2 + (y - 1.2) * (1 + 0.18 * k), z + 0.1 * k];
      y = y < 0.7 ? y * 1.12 : y + 0.084;
      x *= 0.92;
    }
    if (look.bullock) {
      if (part === Part.udder) y = Math.max(y, 0.8);
      if (z > -0.6 && z < 0.2 && y > 1.45) y += (y - 1.45) * 0.3;
      if (part === Part.horn) y += (y - 1.46) * 0.35;
      x *= 1.05;
    }
    // What moves with what.
    move[i * 3] = 1 - ease(oz, -0.92, -0.55);
    move[i * 3 + 1] = oz > 1.02 && oy < 1.38 && Math.abs(ox) < 0.12 ? ease(1.42 - oy, 0.05, 0.9) : 0;
    move[i * 3 + 2] = oz < -0.98 && oy < 1.1 ? ease(1.1 - oy, 0, 0.05) * ease(-oz, 0.98, 1.15) : 0;
    if (look.lying) [x, y, z] = lie(x, y, z, part);
    pos.set([x, y, z], i * 3);
    col.set([c.r, c.g, c.b], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aCow', new THREE.BufferAttribute(move, 3));
  g.setIndex(new THREE.BufferAttribute(low ? coarse : fine, 1));
  g.computeVertexNormals();
  if (look.cloth || look.garland || look.lying) return dressed(g, look);
  return g;
}

/** Folds her legs under her if she lies; puts on the cloth, cut from her own back and lifted off it, and the flowers round her neck. */
function dressed(g: THREE.BufferGeometry, look: CowLook): THREE.BufferGeometry {
  const at = g.getAttribute('position');
  const y0 = look.lying ? DOWN : 0;
  const parts = ['position', 'normal', 'color', 'aCow'].map((k) => Array.from(g.getAttribute(k)!.array)) as [number[], number[], number[], number[]];
  const idx = Array.from(g.index!.array);
  let next = at.count;
  const add = (x: number, y: number, z: number, nx: number, ny: number, nz: number, c: THREE.Color, head: number): number => {
    parts[0].push(x, y, z);
    parts[1].push(nx, ny, nz);
    parts[2].push(c.r, c.g, c.b);
    parts[3].push(head, 0, 0);
    return next++;
  };
  const ray = new THREE.Raycaster();
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const [from, dir] = [new THREE.Vector3(), new THREE.Vector3()];
  /** How far out her hide is from a point inside her. */
  const hide = (d: number): number => {
    ray.set(from, dir);
    return ray.intersectObject(mesh)[0]?.distance ?? d;
  };
  if (look.cloth) {
    // Laid over her as a sheet: rays from inside the barrel out to the hide, a finger above it.
    const [main, edge] = look.cloth.map((c) => new THREE.Color(c)) as [THREE.Color, THREE.Color];
    const [rows, cols, z0, z1] = [9, 16, 0.1, look.lying ? 0.46 : 0.66];
    const grid: number[][] = [];
    for (let r = 0; r < rows; r++) {
      const z = z0 + ((z1 - z0) * r) / (rows - 1);
      const row: number[] = [];
      for (let k = 0; k < cols; k++) {
        const a = -1.95 + (3.9 * k) / (cols - 1);
        dir.set(Math.sin(a), Math.cos(a), 0);
        from.set(0, 1.12 - y0, z);
        const d = hide(0.3) + 0.016 + 0.012 * Math.abs(Math.sin(a * 5 + z * 7)) * ease(Math.abs(a), 1.1, 1.9);
        const rim = r === 0 || r === rows - 1 || k <= 1 || k >= cols - 2;
        row.push(add(dir.x * d, 1.12 - y0 + dir.y * d, z, dir.x, dir.y, 0, rim ? edge : main, 0));
      }
      grid.push(row);
    }
    for (let r = 0; r < rows - 1; r++) for (let k = 0; k < cols - 1; k++) {
      const [a, b, c, d] = [grid[r]![k]!, grid[r]![k + 1]!, grid[r + 1]![k + 1]!, grid[r + 1]![k]!];
      idx.push(a, c, b, a, d, c);
    }
  }
  if (look.garland) {
    // A loop that lies on the nape and hangs under the throat: a red cord, marigolds along it, a brass bell.
    const b = new GeoBuilder();
    b.surface = Surf.None;
    const spot = (a: number): [number, number, number] => {
      from.set(0, 1.22 - y0, -0.64);
      dir.set(Math.sin(a), Math.cos(a), Math.cos(a) * 0.22).normalize();
      // It hangs a little free under her throat.
      const d = hide(0.25) + 0.012 + 0.03 * Math.max(0, -Math.cos(a));
      return [dir.x * d, 1.22 - y0 + dir.y * d, -0.64 + dir.z * d];
    };
    b.tube(Array.from({ length: 19 }, (_, i) => spot((i / 18) * Math.PI * 2)), 0.014, '#c8281f', 0, 5);
    for (let i = 0; i < 17; i++) b.blob(0.034, ...spot(0.8 + (i / 16) * (Math.PI * 2 - 1.6)), ['#f2a01a', '#f6c21a', '#e8741e'][i % 3]!);
    const [bx, by, bz] = spot(Math.PI);
    b.cylinder(0.035, 0.08, bx, by - 0.07, bz, '#d8a530', 9, 0.05);
    const f = b.build().toNonIndexed();
    const [fp, fn, fc] = ['position', 'normal', 'color'].map((k) => f.getAttribute(k)!);
    const c = new THREE.Color();
    for (let i = 0; i < fp!.count; i++) idx.push(add(fp!.getX(i), fp!.getY(i), fp!.getZ(i), fn!.getX(i), fn!.getY(i), fn!.getZ(i), c.setRGB(fc!.getX(i), fc!.getY(i), fc!.getZ(i)), 0.42));
    f.dispose();
  }
  if (look.lying) {
    const [skin, hoof] = [new THREE.Color(look.patch && look.patch < '#8' ? look.patch : look.coat).multiplyScalar(0.84), new THREE.Color('#2b2520')];
    const SIDES = 9;
    const [p, q, along] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (const s of [-1, 1]) for (const leg of FOLDED) {
      const rings = leg.map(([x, y, z, r, foot], i) => {
        const [before, after] = [leg[Math.max(0, i - 1)]!, leg[Math.min(leg.length - 1, i + 1)]!];
        along.set(after[0] - before[0], after[1] - before[1], after[2] - before[2]).normalize();
        p.set(1, 0, 0).addScaledVector(along, -along.x).normalize();
        q.crossVectors(along, p);
        // Rounded off where a ring closes the end.
        const cap = r < 0.03 ? (i ? 1 : -1) : 0;
        return Array.from({ length: SIDES }, (_, k) => {
          const [c, d] = [Math.cos((k / SIDES) * Math.PI * 2), Math.sin((k / SIDES) * Math.PI * 2)];
          const n = [p.x * c + q.x * d + along.x * cap, p.y * c + q.y * d + along.y * cap, p.z * c + q.z * d + along.z * cap] as const;
          return add(s * (x + (p.x * c + q.x * d) * r), y + (p.y * c + q.y * d) * r, z + (p.z * c + q.z * d) * r, s * n[0], n[1], n[2], foot ? hoof : skin, 0);
        });
      });
      for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < SIDES; k++) {
        const [a, b, c, d] = [rings[i]![k]!, rings[i]![(k + 1) % SIDES]!, rings[i + 1]![(k + 1) % SIDES]!, rings[i + 1]![k]!];
        if (s > 0) idx.push(a, b, c, a, c, d);
        else idx.push(a, c, b, a, d, c);
      }
    }
  }
  (mesh.material as THREE.Material).dispose();
  const out = new THREE.BufferGeometry();
  (['position', 'normal', 'color', 'aCow'] as const).forEach((k, i) => out.setAttribute(k, new THREE.Float32BufferAttribute(parts[i]!, 3)));
  out.setIndex(idx);
  g.dispose();
  return out;
}

/** The cows of the road: variants 0 to 2 stand, 3 to 5 are the same three lying down. The red one has her calf by her. */
export function roadCow(variant: number, low: boolean): THREE.BufferGeometry {
  const lying = variant >= 3;
  const look = COWS[variant % 3]!;
  const g = cowGeo({ ...look, lying }, low);
  if (variant % 3 !== 1) return g;
  const calf = cowGeo({ ...look, coat: '#c08a5c', patch: '#e2c39c', shoulder: '#b07a50', calf: true }, true);
  // Her neck is not where her mother's is, so she only flicks her tail and chews.
  const move = calf.getAttribute('aCow');
  for (let i = 0; i < move.count; i++) move.setX(i, 0);
  calf.applyMatrix4(new THREE.Matrix4().makeRotationY(lying ? 0.7 : -0.3).scale(new THREE.Vector3(0.52, 0.52, 0.52)).setPosition(lying ? 1.0 : 0.72, 0, lying ? -0.35 : 0.5));
  const both = mergeGeometries([g, calf])!;
  g.dispose();
  calf.dispose();
  return both;
}

/** Sarja for a story picture, in the shape GeoBuilder takes. */
export function sarja(low: boolean): THREE.BufferGeometry {
  const g = cowGeo(SARJA, low);
  g.deleteAttribute('aCow');
  const flat = g.toNonIndexed();
  g.dispose();
  const n = flat.getAttribute('position').count;
  // What everything a GeoBuilder merges has.
  for (const [name, size] of [['uv', 2], ['sway', 1], ['surf', 1]] as const) flat.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * size), size));
  return flat;
}

/** The herd's clock, for the shader. */
export const cowTime = { value: 0 };

/** She looks round slowly, chews, and flicks her tail; each to her own time, by where she stands. */
export function addCowMove(mat: THREE.Material): void {
  const prev = mat.onBeforeCompile.bind(mat);
  const prevKey = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (s, r) => {
    prev(s, r);
    s.uniforms.uCowTime = cowTime;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec3 aCow;
uniform float uCowTime;
vec3 cowTurn(vec3 p, vec3 joint, float yaw, float nod) {
  p -= joint;
  p = vec3(p.x * cos(yaw) + p.z * sin(yaw), p.y, p.z * cos(yaw) - p.x * sin(yaw));
  return vec3(p.x, p.y * cos(nod) - p.z * sin(nod), p.z * cos(nod) + p.y * sin(nod)) + joint;
}
vec2 cowLook() {
  float t = uCowTime + modelMatrix[3].z * 0.37 + modelMatrix[3].x;
  return vec2(sin(t * 0.5) * 0.42 + sin(t * 0.23) * 0.2, sin(t * 0.31) * 0.1 - 0.04);
}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
vec2 cowHead = cowLook() * aCow.x;
objectNormal = cowTurn(objectNormal, vec3(0.0), cowHead.x, cowHead.y);`)
      .replace('#include <begin_vertex>', `vec3 transformed = position;
{
  float t = uCowTime + modelMatrix[3].z * 0.37 + modelMatrix[3].x;
  // The jaw goes round, sideways as much as down.
  transformed += vec3(sin(t * 6.2) * 0.012, -max(0.0, cos(t * 6.2)) * 0.016, 0.0) * aCow.z;
  transformed = cowTurn(transformed, vec3(0.0, 1.25, -0.6), cowHead.x, cowHead.y);
  float flick = sin(t * 3.1) * max(0.0, sin(t * 0.7)) + 0.12 * sin(t * 1.3);
  transformed.x += flick * 0.42 * aCow.y;
  transformed.y += abs(flick) * 0.12 * aCow.y;
}`);
  };
  mat.customProgramCacheKey = () => `${prevKey()}-cow`;
}
