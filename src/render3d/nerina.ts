import * as THREE from 'three';
import { Rng } from '../core/rng';
import { SHIP } from '../systems/beam';
import { signMesh } from './checkpoints';
import { CrowdBuilder, crowdMesh, CrowdMode } from './crowd';
import { GeoBuilder } from './geo';
import { container, CONTAINER } from './containers';
import { Figure } from './rig';
import { zombieLook, type ZombieKind } from './zombieRig';
import { Surf } from './surfaces';

/**
 * MV Nerina, the ship that brought it to Mumbai, adrift with no lights: a black hull with a red foot,
 * containers on deck, the bridge at the stern, and what is left of her crew along the rail. Built with
 * the bow towards -x, the way she drifts, her waterline at y = 0 and her middle at the origin.
 */

const L = SHIP.long;
const HALF = SHIP.wide / 2;
/** Months of salt and sun. */
const FADED = new THREE.Color('#7a746a');
/** Where a box went through the rail. */
const SLID = -3.4;
/** Her deck over the water, and the rail over the deck. */
export const DECK = 9.4;
const RAIL = 1.15;

/** Seconds the loose box takes from the first inch to the water. */
export const SLIP_SECS = 2.45;

/**
 * The loose box `s` seconds after it starts to go (before that it lies where it stopped, its end out
 * over the side): `y` and `z` of the middle of its floor, and how far it has tipped. It slides until
 * its weight is past the edge, tips over it, and falls.
 */
export function slip(s: number): { y: number; z: number; tip: number } {
  const [slide, over] = [1, 0.85];
  const w = THREE.MathUtils.clamp(s - slide, 0, over);
  const k = THREE.MathUtils.clamp(s, 0, slide);
  // How far its middle is past the edge, along its own floor.
  const d = -1.4 + 1.55 * k * k + 1.5 * w + 1.2 * w * w;
  const tip = 0.03 + 1.1 * w * w;
  const f = Math.max(0, s - slide - over);
  return { y: DECK + 0.05 - d * Math.sin(tip) - 5.4 * f - 4.9 * f * f, z: HALF + d * Math.cos(tip) + 2.3 * f, tip: tip + 1.2 * f };
}

/** Half her width at `u` (0 the stern, 1 the bow), at the deck or at the water. */
function half(u: number, low: boolean): number {
  const bow = low ? 1 - THREE.MathUtils.smoothstep(u, 0.7, 0.965) : Math.sqrt(Math.max(0, 1 - ((Math.max(u, 0.78) - 0.78) / 0.22) ** 2.2));
  const stern = low ? 0.62 + 0.38 * THREE.MathUtils.smoothstep(u, 0, 0.16) : 0.88 + 0.12 * THREE.MathUtils.smoothstep(u, 0, 0.08);
  return HALF * Math.max(0.006, bow) * stern;
}
const atX = (u: number): number => L / 2 - u * L;
/** The deck rises towards the bow. */
const sheer = (u: number): number => DECK + 3.4 * THREE.MathUtils.smoothstep(u, 0.8, 1) + 1.2 * (1 - THREE.MathUtils.smoothstep(u, 0, 0.1));
/** How far the bow reaches forward of its foot, at the deck. */
const bowLean = (u: number): number => 5 * THREE.MathUtils.smoothstep(u, 0.86, 1);
/** Where the rail towards the land runs, at a place along her. */
export const railAt = (x: number): { x: number; y: number; z: number } => {
  const u = 0.5 - x / L;
  return { x: x - bowLean(u), y: sheer(u), z: half(u, false) - 0.25 };
};

/** How far out her side stands at a height over the water, and how far forward the bow leans there. */
function side(u: number, k: number): { z: number; lean: number } {
  const [lo, hi] = [half(u, true), half(u, false)];
  return { z: k <= 0 ? lo * (1 + k * 0.4) : lo + (hi - lo) * k ** 1.5, lean: bowLean(u) * Math.max(0, k) };
}

/** A point on her side `u` along her and `k` up it, on the side `s` (+1 the land's). */
function shell(u: number, k: number, s: number): THREE.Vector3 {
  const o = side(u, k);
  return new THREE.Vector3(atX(u) - o.lean, k <= 0 ? k * 3 : sheer(u) * k, s * o.z);
}

/** Which way her side faces there, taken from the shape itself, so that light goes round her smoothly. */
function shellNormal(u: number, k: number, s: number): THREE.Vector3 {
  const [e, f] = [0.002, 0.02];
  const along = shell(Math.min(1, u + e), k, s).sub(shell(Math.max(0, u - e), k, s));
  const up = shell(u, k + f, s).sub(shell(u, k - f, s));
  return along.cross(up).multiplyScalar(-s).normalize();
}

/** One band of her side, between two heights (0 the water, 1 the deck; below 0 is under it), on both sides. */
function strake(from: number, to: number, rows: number, low: boolean): THREE.BufferGeometry {
  const [pos, nor]: [number[], number[]] = [[], []];
  const put = (u: number, k: number, s: number): void => {
    pos.push(...shell(u, k, s).toArray());
    nor.push(...shellNormal(u, k, s).toArray());
  };
  const N = low ? 40 : 84;
  // Closer together at the ends, where she curves.
  const cut = (j: number): number => 0.5 - 0.5 * Math.cos((j / N) * Math.PI);
  for (const s of [-1, 1]) for (let r = 0; r < rows; r++) {
    const [k0, k1] = [from + ((to - from) * r) / rows, from + ((to - from) * (r + 1)) / rows];
    for (let i = 0; i < N; i++) {
      const [u, v] = [cut(i), cut(i + 1)];
      const round: Array<[number, number]> = s > 0 ? [[u, k0], [u, k1], [v, k1], [u, k0], [v, k1], [v, k0]] : [[u, k0], [v, k1], [u, k1], [u, k0], [v, k0], [v, k1]];
      for (const [a, k] of round) put(a, k, s);
    }
  }
  // The flat of the stern.
  const [a, b, c, d] = [shell(0, from, -1), shell(0, from, 1), shell(0, to, 1), shell(0, to, -1)];
  for (const v of [a, c, b, a, d, c]) {
    pos.push(...v.toArray());
    nor.push(1, 0, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

/**
 * Her plating: steel sheets in rows, welded edge to edge, each a little out of true and out of colour,
 * with the grime of years drawn down them and a wet sheen where one looks along her.
 */
function plating(): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHull;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHull = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vHull;
float hHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float hNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hHash(i), hHash(i + vec2(1.0, 0.0)), f.x), mix(hHash(i + vec2(0.0, 1.0)), hHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  vec2 sheet = vHull.xy / vec2(7.2, 2.1);
  sheet.x += 0.5 * mod(floor(sheet.y), 2.0);
  vec2 edge = 0.5 - abs(fract(sheet) - 0.5);
  vec2 soft = fwidth(sheet) + vec2(0.0035, 0.012);
  float weld = max(1.0 - smoothstep(0.0, soft.x, edge.x), 1.0 - smoothstep(0.0, soft.y, edge.y));
  weld *= clamp(0.03 / max(soft.y, 0.001), 0.0, 1.0);
  float run = hNoise(vec2(vHull.x * 1.6, vHull.y * 0.12)) * 0.6 + hNoise(vec2(vHull.x * 6.0, vHull.y * 0.3)) * 0.4;
  diffuseColor.rgb *= (0.9 + 0.16 * hHash(floor(sheet))) * (0.84 + 0.3 * run) * (1.0 - 0.3 * weld);
  // Weed and rust where the sea has stood.
  float tide = smoothstep(2.6, 1.2, vHull.y + run * 1.6);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.105, 0.062, 0.042), tide * 0.4);`)
      .replace('#include <opaque_fragment>', `{
    float skim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
    outgoingLight += vec3(0.05, 0.075, 0.125) * skim * (0.5 + run);
  }
  #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'nerina-plating';
  return m;
}

export interface Nerina {
  group: THREE.Group;
  /** The dead at the rail as separate people, for close by: whoever poses them. */
  crew: Array<{ f: Figure; kind: ZombieKind; at: THREE.Vector3 }>;
  /** Puts the loose box where it is `s` seconds after it starts to go (0 or less: not yet). */
  slide(s: number): void;
}

/** An anchor drawn up into its pipe on her side `s`: the ring of the pipe, the shank, the crown and its two flukes. */
function anchor(b: GeoBuilder, u: number, k: number, s: number): void {
  const at = shell(u, k, s);
  const lie = new THREE.Matrix4().lookAt(new THREE.Vector3(), shellNormal(u, k, s).negate(), new THREE.Vector3(0, 1, 0)).setPosition(at);
  const a = new GeoBuilder();
  a.surface = Surf.Metal;
  a.add(new THREE.TorusGeometry(0.62, 0.16, 8, 20), '#2a2e35', 0, 0, 0.04);
  a.add(new THREE.CircleGeometry(0.56, 20), '#0c0d10', 0, 0, 0.05);
  a.box(0.24, 1.7, 0.22, 0, -0.75, 0.22, '#3b3f45');
  a.box(1.5, 0.36, 0.42, 0, -1.6, 0.26, '#3b3f45');
  for (const q of [-1, 1]) {
    a.box(0.3, 1.15, 0.24, q * 0.66, -1.12, 0.3, '#44484e', 0, 0, q * -0.16);
    a.box(0.42, 0.34, 0.1, q * 0.72, -0.66, 0.36, '#44484e', 0, 0, q * -0.16);
  }
  b.addBuilt(a.build(), lie);
}

/**
 * `near`: how many of the dead are whole figures (the cut scene sees them from her deck).
 * `working`: the night she came in to Mumbai: her lights on, her load whole, nobody dead at the rail.
 */
export function nerina(mat: THREE.Material, glowMat: THREE.Material, low: boolean, near: number, working = false): Nerina {
  const group = new THREE.Group();
  const b = new GeoBuilder();
  const glow = new GeoBuilder();
  const rng = new Rng(9009);
  // A window of the bridge: dark, or somebody still up behind it.
  const pane = (w: number, h: number, d: number, x: number, y: number, z: number): void => {
    const on = working && (x * 7.3 + y * 3.1 + z * 5.7) % 1 < 0.5;
    if (on) glow.box(w, h, d, x, y, z, '#ffd9a0');
    else b.box(w, h, d, x, y, z, '#161a20');
  };
  b.surface = Surf.None;
  const skin = new GeoBuilder();
  for (const [from, to, rows, hex] of [[-0.5, 0.02, 1, '#4e1f1a'], [0.02, 0.2, 1, '#74302a'], [0.2, 0.96, 5, '#343b45'], [0.96, 1, 1, '#8f8b80']] as const) skin.add(strake(from, to, rows, low), hex, 0, 0, 0);
  const hull = new THREE.Mesh(skin.build(), plating());
  hull.receiveShadow = true;
  hull.userData.ownsMaterial = true;
  group.add(hull);
  // Her deck.
  const pos: number[] = [];
  const N = 26;
  for (let i = 0; i < N; i++) {
    const [u, v] = [i / N, (i + 1) / N];
    const lean = (q: number): number => atX(q) - bowLean(q);
    const [a, c] = [[lean(u), sheer(u) - 0.05, half(u, false)], [lean(v), sheer(v) - 0.05, half(v, false)]] as const;
    pos.push(a[0], a[1], -a[2], a[0], a[1], a[2], c[0], c[1], c[2], a[0], a[1], -a[2], c[0], c[1], c[2], c[0], c[1], -c[2]);
  }
  const deck = new THREE.BufferGeometry();
  deck.setAttribute('position', new THREE.Float32BufferAttribute(pos.reverse(), 3));
  // (Turned round to face up: each corner's three numbers were turned round with it.)
  const p = deck.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getZ(i), p.getY(i), p.getX(i));
  deck.computeVertexNormals();
  deck.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.count * 2), 2));
  b.add(deck, '#5a3b34', 0, 0, 0);

  // Rust that has run down from the deck, thinning as it goes.
  const rust: number[] = [];
  for (let x = -50; x < 62; x += rng.range(1.6, 5)) {
    const u = 0.5 - x / L;
    const top = rng.chance(0.7) ? 0.95 : rng.range(0.4, 0.7);
    const long = rng.range(0.12, 0.5) * top;
    const wide = rng.range(0.04, 0.17) / L;
    const at = (q: number, k: number): [number, number, number] => {
      const o = side(q, k);
      return [atX(q) - o.lean, sheer(q) * k, o.z + 0.03];
    };
    for (let i = 0; i < 4; i++) {
      const [k0, k1] = [top - (long * i) / 4, top - (long * (i + 1)) / 4];
      const [w0, w1] = [wide * (1 - i * 0.2), wide * (0.8 - i * 0.2)];
      const [p, q, c, d] = [at(u - w0, k0), at(u + w0, k0), at(u + w1, k1), at(u - w1, k1)];
      rust.push(...p, ...q, ...c, ...p, ...c, ...d);
    }
  }
  const stain = new THREE.BufferGeometry();
  stain.setAttribute('position', new THREE.Float32BufferAttribute(rust, 3));
  stain.computeVertexNormals();
  stain.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((rust.length / 3) * 2), 2));
  b.add(stain, '#3c312e', 0, 0, 0);
  // The rail towards the land, and the one behind.
  for (const s of [-1, 1]) {
    const line: Array<readonly [number, number, number]> = [];
    for (let x = 64; x > -58; x -= 2.4) {
      const r = railAt(x);
      line.push([r.x, r.y, s * r.z]);
      if (!working && s > 0 && Math.abs(x - SLID) < 2) continue;
      b.box(0.07, RAIL, 0.07, r.x, r.y + RAIL / 2, s * r.z, '#8a8478');
    }
    for (const h of low ? [RAIL] : [0.42, 0.8, RAIL]) for (let i = 1; i < line.length; i++) {
      const [a, c] = [line[i - 1]!, line[i]!];
      if (!working && s > 0 && Math.abs((a[0] + c[0]) / 2 - SLID) < 2.6) continue;
      const len = Math.hypot(c[0] - a[0], c[2] - a[2]);
      b.box(len, 0.05, 0.05, (a[0] + c[0]) / 2, (a[1] + c[1]) / 2 + h, (a[2] + c[2]) / 2, '#98928a', 0, Math.atan2(-(c[2] - a[2]), c[0] - a[0]), Math.atan2(c[1] - a[1], len));
    }
  }

  // What she carries, in rows across her deck, some of it gone over the side.
  const box = new GeoBuilder();
  box.surface = Surf.None;
  if (low) box.box(2.4, 2.6, 5.9, 0, 1.3, 0, '#ffffff');
  else container(box, 0, 0, 0, '#ffffff');
  const load: Array<readonly [x: number, y: number, z: number, hex: string]> = [];
  for (let row = 0; row < 11; row++) for (let c = -3; c <= 3; c++) {
    const tall = !working && ((Math.abs(c) === 3 && row % 3 === 1) || (c === 3 && row === 5)) ? 0 : rng.int(row > 8 ? 0 : 1, 4);
    for (let k = 0; k < tall; k++) load.push([30 - row * 6.6, DECK + 0.3 + k * 2.62, c * 2.55, CONTAINER[rng.int(0, CONTAINER.length)]!]);
  }
  const boxes = new THREE.InstancedMesh(box.build(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), load.length + 1);
  const at = new THREE.Object3D();
  const worn = (hex: string): THREE.Color => (working ? new THREE.Color(hex).lerp(FADED, 0.38).multiplyScalar(0.72) : new THREE.Color(hex).lerp(FADED, 0.6).multiplyScalar(0.5));
  // One that slid when the others went, and took the rail with it. It has not gone yet.
  const loose = new THREE.Object3D();
  const slide = (s: number): void => {
    const { y, z, tip } = slip(s);
    loose.position.set(SLID, y, z);
    loose.rotation.set(tip, 0.2, 0);
    loose.updateMatrix();
    boxes.setMatrixAt(load.length, loose.matrix);
    boxes.instanceMatrix.needsUpdate = true;
  };
  if (!working) slide(0);
  else boxes.count = load.length;
  boxes.setColorAt(load.length, worn('#c86a2a'));
  at.rotation.y = Math.PI / 2;
  load.forEach(([x, y, z, hex], i) => {
    at.position.set(x, y, z);
    at.updateMatrix();
    boxes.setMatrixAt(i, at.matrix);
    boxes.setColorAt(i, worn(hex));
  });
  boxes.frustumCulled = false;
  group.add(boxes);

  // The bridge at the stern: five decks of dark windows, its wings, the funnel, the mast.
  b.surface = Surf.Concrete;
  const [hx, hy] = [47, DECK + 0.6];
  b.box(13, 13.5, 17, hx, hy + 6.75, 0, '#b9b4a6');
  b.box(9, 3, 21.4, hx - 1.5, hy + 15, 0, '#c4bfb1');
  b.box(9.4, 0.3, 21.9, hx - 1.5, hy + 16.6, 0, '#7d776c');
  b.surface = Surf.None;
  for (let k = 0; k < 4; k++) {
    b.box(13.4, 0.22, 17.5, hx, hy + 3.2 * (k + 1), 0, '#8d877a');
    for (let q = -3; q <= 3; q++) pane(0.12, 1, 1.1, hx - 6.5, hy + 1.9 + k * 3.2, q * 2.2);
    for (const s of [-1, 1]) for (let q = -2; q <= 2; q++) pane(1, 1, 0.12, hx + q * 2.3, hy + 1.9 + k * 3.2, s * 8.5);
  }
  const helm = working ? glow : b;
  helm.box(0.14, 1.25, 20.4, hx - 6.05, hy + 15.3, 0, working ? '#b9d2c8' : '#10141a');
  for (const s of [-1, 1]) helm.box(8, 1.25, 0.14, hx - 1.5, hy + 15.3, s * 10.72, working ? '#b9d2c8' : '#10141a');
  if (working) {
    // Portholes along her side, deck lamps on their posts, and the lights every ship shows at night.
    for (let x = 40; x > -30; x -= 3.4) {
      const o = side(0.5 - x / L, 0.76);
      const on = rng.chance(0.6);
      (on ? glow : b).add(new THREE.CylinderGeometry(0.27, 0.27, 0.08, 12).rotateX(Math.PI / 2), on ? '#ffd9a0' : '#14181e', x - o.lean, sheer(0.5 - x / L) * 0.76, o.z + 0.02);
    }
    for (let x = 38; x > -56; x -= 9.4) {
      const r = railAt(x);
      b.cylinder(0.05, 2.7, r.x, r.y + 1.35, r.z - 0.2, '#8a8478', 6);
      glow.rbox(0.5, 0.16, 0.3, r.x, r.y + 2.75, r.z - 0.05, '#ffe6b8', 0.05);
    }
    glow.box(0.5, 0.5, 0.3, hx - 3, hy + 15.3, 10.95, '#46e07a');
    for (const [x, y] of [[-52, DECK + 10.2], [hx - 2, hy + 25.6]] as const) glow.box(0.36, 0.36, 0.36, x, y, 0, '#fff6e0');
  }
  b.cylinder(2.1, 7, hx + 4, hy + 17, 0, '#7a2a22', 18, 1.8);
  b.cylinder(1.86, 1.2, hx + 4, hy + 20, 0, '#1c1d20', 18, 1.8);
  b.cylinder(0.16, 9, hx - 2, hy + 21, 0, '#8a8478', 6);
  b.box(0.2, 0.2, 5, hx - 2, hy + 23, 0, '#8a8478');
  // A davit with nothing on it: somebody got away, or tried to.
  for (const x of [36.6, 32.8]) b.tube([[x, DECK, 9.6], [x, DECK + 3.4, 9.8], [x, DECK + 4.4, 11.4]], 0.14, '#c8a040', 0.3, 6);
  for (const x of [36.6, 32.8]) b.box(0.05, 5.5, 0.05, x, DECK + 1.6, 11.4, '#3a3a3a');
  // The foremast, and her anchor.
  b.cylinder(0.24, 9, -52, DECK + 5.6, 0, '#8a8478', 8, 0.14);
  for (const s of [-1, 1]) anchor(b, 0.905, 0.7, s);

  if (working) {
    const lit = new THREE.Mesh(glow.build(), glowMat);
    lit.userData.backdrop = true;
    group.add(lit);
  }
  const rest = new THREE.Mesh(b.build(), mat);
  rest.receiveShadow = true;
  group.add(rest);
  const name = signMesh([
    { title: 'MV NERINA', x: -41, y: 7.2, z: half(0.8, false) + 0.02, w: 13, h: 2, bg: '#363d47', fg: '#d8d2c4', ry: -0.1, painted: true },
    { title: 'NERINA', x: L / 2 + 0.1, y: 7.4, z: 0, w: 9, h: 2, bg: '#363d47', fg: '#d8d2c4', ry: Math.PI / 2, painted: true },
  ]);
  if (name) group.add(name);
  if (working) return { group, crew: [], slide: () => undefined };

  // The dead, all along the rail, looking at the land.
  const kinds: ZombieKind[] = ['walker', 'walker', 'runner', 'walker', 'brute', 'walker'];
  const crowd = new CrowdBuilder();
  const crew: Nerina['crew'] = [];
  const spots: number[] = [];
  for (let x = 26; x > -46; x -= rng.range(1.1, 3.4)) if (Math.abs(x - SLID) > 3) spots.push(x);
  const cut = low ? 14 : 28;
  // (Where a row of her boxes is missing, so there is a way to see over their shoulders.)
  const nearBy = [23.5, 22.1, 24.8, 20.7, 26.2, 19.2].slice(0, near);
  for (const x of nearBy) {
    const kind = kinds[crew.length % kinds.length]!;
    const f = new Figure(zombieLook(kind, crew.length * 5 + 2), mat, glowMat);
    const r = railAt(x);
    group.add(f.root);
    crew.push({ f, kind, at: new THREE.Vector3(x, r.y, r.z - rng.range(0.5, 0.75)) });
  }
  spots.filter((x, i) => x < 18.4 && !(low && i % 2)).slice(0, cut).forEach((x, i) => {
    const r = railAt(x);
    crowd.add(new Figure(zombieLook(kinds[i % kinds.length]!, i * 3), mat, undefined, 'crowd'), x, r.z - rng.range(0.5, 0.9), rng.range(-0.4, 0.4), { mode: CrowdMode.ZombieIdle, seed: rng.next() }, r.y);
  });
  const many = crowdMesh(crowd.build());
  many.frustumCulled = false;
  group.add(many);
  return { group, crew, slide };
}
