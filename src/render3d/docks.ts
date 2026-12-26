import * as THREE from 'three';
import { Rng } from '../core/rng';
import { HaloLayer } from './atmosphere';
import { LightBeam } from './beam';
import { ParticleCloud } from './cloud';
import { container, CONTAINER } from './containers';
import { GeoBuilder } from './geo';
import { nerina, railAt, type Nerina } from './nerina';
import { Figure, type Look } from './rig';
import { zombiePose } from './zombieRig';
import { Surf } from './surfaces';

/**
 * The Mumbai docks, three nights before the sirens: the Nerina coming alongside under the cranes with
 * her lights on, the wet quay and the harbour full of their reflections, the city across the water;
 * then the cold container out of hold four, its doors open and the frost rolling out of it.
 *
 * Axes: the quay runs along z with its edge at `EDGE`; the water is on the -x side, 2.4 m below.
 */

const EDGE = -20;
const WATER = -2.4;
/** The cold container: the middle of its floor, and its open end towards +z. */
const COLD = { x: -7.5, z: -9, end: -6 } as const;
/** The camera's cut from the ship to the container, seconds. */
export const DOCKS_CUT = 5.6;
/** Where the ship's middle is when she has stopped, and how far she still has to come. */
const BERTH = { x: EDGE - 13, z: -46, run: 15 } as const;

/** How many lamps the wet stone and the water show. */
const LAMPS = 10;

/**
 * Light on a wet or moving surface: each lamp draws out into a long broken streak towards the eye, as
 * it does on any harbour at night. The surface leans about a little; it only has to lean the right way
 * for a lamp to flash, and it is let lean more towards the viewer than across.
 */
const GLITTER = /* glsl */ `
uniform vec4 uL[${LAMPS}];
uniform vec3 uC[${LAMPS}];
uniform float uT;
float dkHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float dkNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(dkHash(i), dkHash(i + vec2(1.0, 0.0)), f.x), mix(dkHash(i + vec2(0.0, 1.0)), dkHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 glitter(vec3 p, vec3 v, vec2 lean, float along, float across) {
  vec2 az = normalize(v.xz + 1e-5);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${LAMPS}; i++) {
    vec3 d = uL[i].xyz - p;
    float far = length(d);
    vec3 h = v + d / far;
    vec2 tilt = h.xz / max(h.y, 0.02) - lean;
    float a = dot(tilt, az) / along;
    float c = dot(tilt, vec2(-az.y, az.x)) / across;
    sum += uC[i] * exp(-a * a - c * c) / (1.0 + far * far * uL[i].w);
  }
  return sum;
}
`;

/** The people working that night. */
const DOCKER: Look = {
  sex: 'm', skin: '#8a5a3e', hair: '#1a1410', hairStyle: 'cap', top: '#e0702a', top2: '#f2c230', topStyle: 'jacket',
  legs: '#2a3450', shoes: '#1c1c1e', extras: ['reflective', 'stubble'], longSleeves: true,
};
const SUIT: Look = {
  sex: 'm', skin: '#b98a68', hair: '#1a1410', hairStyle: 'helmet', helmet: '#b9c1c0', top: '#b3bbba', top2: '#8f9a99', topStyle: 'jacket',
  legs: '#aab3b2', shoes: '#8f9896', longSleeves: true,
};

/** Everyone on the quay, by what they are there for. */
export const QUAY = {
  signal: { ...DOCKER, top: '#f2c230', top2: '#e0702a', extras: ['reflective', 'moustache'] },
  docker: DOCKER,
  mate: { ...DOCKER, skin: '#6e4630', hairStyle: 'short', extras: ['reflective', 'beard'] },
  carrier: { ...DOCKER, skin: '#7a4e36', hairStyle: 'short', extras: ['reflective', 'moustache'] },
  sick: { ...DOCKER, wear: 0.4 },
  suit: SUIT,
} satisfies Record<string, Look>;

interface Hand {
  f: Figure;
  x: number;
  z: number;
  face: number;
  /** Metres a second the way they face, from `from` seconds on. */
  speed: number;
  from: number;
  does: 'carry' | 'stand' | 'sick' | 'signal';
}

/** The city across the harbour: dark blocks with their lit windows, and the red lamps on the tallest. */
function farShore(b: GeoBuilder, glow: GeoBuilder, X: number): void {
  const rng = new Rng(771);
  for (let i = 0; i < 74; i++) {
    const x = X - 430 + i * 7.4 + rng.range(-2, 2);
    const back = rng.chance(0.45);
    const z = back ? -330 : -292;
    const w = rng.range(7, 15);
    const h = (back ? rng.range(26, 74) : rng.range(9, 30)) * (0.75 + 0.4 * Math.sin(i * 0.31) ** 2);
    b.box(w, h, 8, x, h / 2 - 2, z, ['#1a2133', '#1d2436', '#171e2e'][i % 3]!);
    if (rng.chance(0.35)) b.box(w * 0.4, 3.4, 4, x, h, z, '#1a2133');
    for (let y = 2.5; y < h - 3; y += 3.6) for (let q = -w / 2 + 1.2; q < w / 2 - 0.8; q += 2.3) {
      if (rng.chance(0.3)) glow.add(new THREE.PlaneGeometry(1.2, 1.5), rng.chance(0.7) ? '#ffcf8a' : rng.chance(0.5) ? '#fff0d0' : '#a8d4ff', x + q, y, z + 4.1);
    }
    if (h > 52) glow.box(0.9, 0.9, 0.9, x, h - 0.6, z, '#ff4030');
  }
  // The road along the far shore, a string of lamps low over the water.
  for (let x = X - 430; x < X + 120; x += 11) glow.box(1, 0.7, 0.5, x, 4.6, -284, '#ffb860');
}

/** A round steel strut from one place to another. */
function strut(b: GeoBuilder, from: readonly [number, number, number], to: readonly [number, number, number], r: number, colour: string): void {
  b.tube([[...from], [...to]], r, colour, 0, 6);
}

/** One gantry crane over the quay, its boom out over the ship. */
function crane(b: GeoBuilder, glow: GeoBuilder, halo: HaloLayer, X: number, z: number, drop: number): void {
  const [paint, deep, iron] = ['#6f8494', '#546776', '#33383f'];
  b.surface = Surf.Metal;
  for (const lx of [-17, -3]) for (const lz of [-5.5, 5.5]) {
    b.box(0.95, 26, 1.1, X + lx, 14.4, z + lz, paint);
    // Flanges where the lengths of the leg are bolted together.
    for (const y of [7, 12.9, 19.6]) b.box(1.12, 0.16, 1.28, X + lx, y, z + lz, deep);
    // Its bogies on the rail, with their striped guards.
    b.rbox(1.2, 0.7, 3.4, X + lx, 1.05, z + lz, iron, 0.12);
    for (let k = 0; k < 4; k++) b.add(new THREE.CylinderGeometry(0.34, 0.34, 0.3, 14).rotateZ(Math.PI / 2), '#1c1e21', X + lx, 0.36, z + lz - 1.2 + k * 0.8);
    for (let k = -2; k <= 2; k++) b.box(1.24, 0.24, 0.34, X + lx, 1.15, z + lz + k * 0.62, k % 2 ? '#1b1c1f' : '#c39a2e');
  }
  for (const lz of [-5.5, 5.5]) {
    b.box(14, 0.9, 0.7, X - 10, 12.4, z + lz, deep);
    strut(b, [X - 16.6, 12.8, z + lz], [X - 10, 26.4, z + lz], 0.22, deep);
    strut(b, [X - 3.4, 12.8, z + lz], [X - 10, 26.4, z + lz], 0.22, deep);
  }
  for (const lx of [-17, -3]) {
    b.box(0.8, 0.9, 11, X + lx, 26.6, z, deep);
    b.box(0.6, 0.7, 11, X + lx, 3.4, z, deep);
  }
  // The stairs up the land side, flight over flight, with their landings and rails.
  for (let k = 0; k < 7; k++) {
    const [y, way] = [3.6 + k * 3.2, k % 2 ? -1 : 1];
    const [p0, p1] = [[X - 2, y, z - way * 3], [X - 2, y + 3.2, z + way * 3]] as const;
    for (const o of [-0.32, 0.32]) {
      strut(b, [p0[0] + o, p0[1], p0[2]], [p1[0] + o, p1[1], p1[2]], 0.05, iron);
      strut(b, [p0[0] + o, p0[1] + 0.95, p0[2]], [p1[0] + o, p1[1] + 0.95, p1[2]], 0.025, '#a88a34');
    }
    for (let q = 1; q < 11; q++) b.box(0.6, 0.03, 0.26, X - 2, y + q * 0.291, z - way * 3 + way * q * 0.545, iron);
    b.box(0.9, 0.06, 1, X - 2, y + 3.2, z + way * 3.5, iron);
  }
  // The boom: two girders and a lattice over them, out over the ship and back over the quay.
  for (const s of [-1, 1]) {
    b.box(58, 1.1, 0.55, X - 20, 28, z + s * 2.2, paint);
    b.box(58, 0.12, 0.8, X - 20, 27.42, z + s * 2.2, deep);
    b.box(58, 0.16, 0.16, X - 20, 30.2, z + s * 2.2, paint);
    for (let k = 0; k < 28; k++) strut(b, [X - 48 + k * 2, k % 2 ? 28.5 : 30.2, z + s * 2.2], [X - 46 + k * 2, k % 2 ? 30.2 : 28.5, z + s * 2.2], 0.07, deep);
    // The end of it in red and white, for whatever flies.
    for (let k = 0; k < 4; k++) b.box(1.2, 1.14, 0.6, X - 48.4 + k * 1.2, 28, z + s * 2.2, k % 2 ? '#c9c4b8' : '#9a3226');
  }
  for (let k = 0; k < 15; k++) b.box(0.24, 0.24, 4.4, X - 48 + k * 4, 28, z, deep);
  // The mast over it, and the stays that hold it up.
  for (const s of [-1, 1]) {
    strut(b, [X - 16, 28, z + s * 2.2], [X - 16.8, 41.8, z + s * 0.9], 0.34, paint);
    strut(b, [X - 6, 28, z + s * 2.2], [X - 16.8, 41.8, z + s * 0.9], 0.2, deep);
    strut(b, [X - 16.8, 41.6, z + s * 0.9], [X - 46, 28.8, z + s * 2.2], 0.08, '#4d5157');
    strut(b, [X - 16.8, 41.6, z + s * 0.9], [X - 33, 28.8, z + s * 2.2], 0.08, '#4d5157');
    strut(b, [X - 16.8, 41.6, z + s * 0.9], [X + 7, 28.8, z + s * 2.2], 0.08, '#4d5157');
  }
  b.box(0.9, 0.7, 2.6, X - 16.8, 41.9, z, deep);
  // The winch house: ribbed sheet, a roof with an edge, its door and two louvres.
  b.box(7, 3.2, 4.6, X + 2, 30.6, z, '#8b9296');
  for (let q = -3.3; q < 3.4; q += 0.55) for (const s of [-1, 1]) b.box(0.12, 3.1, 0.06, X + 2 + q, 30.6, z + s * 2.32, '#7b8287');
  b.box(7.4, 0.18, 5, X + 2, 32.3, z, iron);
  for (const q of [-1.6, 1.4]) b.box(1.3, 0.9, 0.1, X + 2 + q, 31, z + 2.36, '#3a4046');
  // The trolley and the driver's glass cab, and the box it is lifting.
  const tx = X - 24;
  b.box(4, 0.7, 4.6, tx, 26.95, z, iron);
  b.rbox(2.2, 2.3, 2.2, tx + 3, 25.4, z, '#8b9296', 0.15);
  glow.box(2.24, 0.9, 1.7, tx + 3, 25.4, z, '#b99a68');
  for (const dx of [-0.9, 0.9]) for (const dz of [-2.4, 2.4]) b.box(0.05, 26.4 - drop - 3, 0.05, tx + dx, (26.4 + drop + 3) / 2, z + dz, '#24262a');
  b.rbox(2.5, 0.4, 6.1, tx, drop + 2.85, z, '#b08c2c', 0.1);
  container(b, tx, drop, z, z > -50 ? '#3c6187' : '#8a4030');
  // Work lights under the boom.
  for (const lx of [-38, -10, 0]) {
    b.box(1.2, 0.3, 0.8, X + lx, 27.2, z + 2.9, iron);
    glow.box(1, 0.06, 0.62, X + lx, 27.02, z + 2.9, '#fff0d8');
    halo.add(X + lx, 26.95, z + 2.9, 1.5, '#ffe2b4');
  }
  glow.box(0.26, 0.26, 0.26, X - 48.8, 29.2, z, '#ff4a3a');
  halo.add(X - 48.8, 29.2, z, 0.9, '#ff4a3a', 1);
  b.surface = Surf.Generic;
}

/** The transit shed behind the yard: brick piers, sliding doors, a long roof of old sheet with its vents. */
function shed(b: GeoBuilder, glow: GeoBuilder, halo: HaloLayer, x: number, z: number): void {
  const [long, high] = [84, 9];
  b.surface = Surf.Concrete;
  b.box(0.5, high, long, x, high / 2, z, '#7d6a5a');
  b.box(0.7, 1.1, long, x - 0.06, 0.55, z, '#5b5650');
  for (let q = 0; q <= 12; q++) b.box(0.5, high, 0.9, x - 0.35, high / 2, z - long / 2 + q * 7, '#8a7564');
  b.box(0.8, 0.5, long + 1, x - 0.25, high - 0.1, z, '#8f8474');
  b.surface = Surf.Metal;
  for (let q = 0; q < 12; q++) {
    const dz = z - long / 2 + 3.5 + q * 7;
    const open = q % 5 === 2;
    b.box(0.2, 5.2, 4.2, x - 0.36, 2.6, dz, open ? '#0d1014' : '#3f5a55');
    if (!open) for (let r = -1.8; r < 1.9; r += 0.45) b.box(0.08, 5.1, 0.07, x - 0.49, 2.6, dz + r, '#4b6862');
    b.box(0.3, 0.2, 5.4, x - 0.45, 5.35, dz, '#2b2f34');
    b.box(0.12, 0.9, 4, x - 0.3, 7.1, dz, '#20262c');
    for (let r = -1.5; r < 1.6; r += 1) b.box(0.16, 0.9, 0.08, x - 0.32, 7.1, dz + r, '#5a5d5e');
    if (q % 3 === 1) {
      strut(b, [x - 0.4, 6.2, dz], [x - 1.5, 6.5, dz], 0.04, '#2b2f34');
      b.lathe([[0.36, 0], [0.16, 0.2], [0, 0.24]], x - 1.5, 6.3, dz, '#3a4046', 1, 14);
      glow.cylinder(0.12, 0.08, x - 1.5, 6.3, dz, '#ffe2b0', 10);
      halo.add(x - 1.5, 6.25, dz, 1, '#ffcf90');
    }
  }
  // The roof, one side of it towards us, and the raised vent along its top.
  b.box(8, 0.14, long + 1.4, x + 3.2, high + 1.3, z, '#5e5a54', 0, 0, 0.36);
  for (let q = -long / 2; q <= long / 2; q += 1.4) b.box(8, 0.1, 0.12, x + 3.2, high + 1.4, z + q, '#6b665f', 0, 0, 0.36);
  b.box(2.2, 1.2, long - 6, x + 7, high + 3.4, z, '#4d4a46');
  b.surface = Surf.Generic;
}

/** A port lorry with a flat trailer and one box on it, waiting its turn; its nose towards +z. */
function lorry(b: GeoBuilder, glow: GeoBuilder, x: number, z: number, box: string): void {
  const [body, trim, dark] = ['#a5672a', '#ded3b8', '#1d1f23'];
  const wheel = (dx: number, dz: number): void => {
    const w = new GeoBuilder();
    w.lathe([[0.42, -0.17], [0.5, -0.1], [0.5, 0.1], [0.42, 0.17], [0.27, 0.12]], 0, 0, 0, dark, 1, 18);
    w.lathe([[0.28, 0.13], [0.2, 0.05], [0.1, 0.12], [0, 0.13]], 0, 0, 0, '#8d8a80', 1, 14);
    b.addBuilt(w.build(), new THREE.Matrix4().makeRotationZ(dx > 0 ? -Math.PI / 2 : Math.PI / 2).setPosition(x + dx, 0.5, z + dz));
  };
  b.surface = Surf.Metal;
  for (const s of [-1, 1]) {
    for (const dz of [2.3, -1.9, -6.6, -7.8]) wheel(s * 1.02, dz);
    b.box(0.16, 0.3, 11.4, x + s * 0.5, 0.92, z - 3, dark);
  }
  b.box(2.4, 0.16, 8.4, x, 1.14, z - 4.4, '#4a3a2c');
  container(b, x, 1.22, z - 4.9, box);
  // The cab: a flat face, a split windscreen under a painted brow, a bumper in stripes.
  b.rbox(2.3, 1.15, 1.9, x, 1.35, z + 2.2, body, 0.12);
  b.rbox(2.2, 1.05, 1.75, x, 2.35, z + 2.1, body, 0.14);
  b.rbox(2.3, 0.3, 1.95, x, 2.98, z + 2.15, trim, 0.1);
  for (const s of [-1, 1]) {
    b.box(0.98, 0.72, 0.04, x + s * 0.52, 2.36, z + 2.98, '#141a22');
    b.box(0.04, 0.6, 0.9, x + s * 1.1, 2.38, z + 2.2, '#141a22');
    b.add(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 16).rotateX(Math.PI / 2), '#d6d8d4', x + s * 0.82, 1.2, z + 3.16);
    glow.box(0.12, 0.08, 0.02, x + s * 0.82, 0.92, z + 3.2, '#ff9a3a');
    strut(b, [x + s * 1.12, 2.7, z + 2.9], [x + s * 1.42, 2.6, z + 3.1], 0.025, dark);
    b.box(0.2, 0.36, 0.05, x + s * 1.42, 2.42, z + 3.1, dark);
  }
  b.box(1.2, 0.46, 0.05, x, 1.42, z + 3.16, '#2a2c30');
  for (let q = 0; q < 4; q++) b.box(1.2, 0.03, 0.07, x, 1.26 + q * 0.11, z + 3.17, '#b9bab4');
  for (let q = 0; q < 8; q++) b.box(0.3, 0.26, 0.2, x - 1.05 + q * 0.3, 0.76, z + 3.2, q % 2 ? '#c39a2e' : '#1b1c1f');
  b.surface = Surf.Generic;
}

/** A forklift with a pallet on its forks. */
function forklift(b: GeoBuilder, glow: GeoBuilder, halo: HaloLayer, x: number, z: number, ry: number): void {
  const [c, s] = [Math.cos(ry), Math.sin(ry)];
  const at = (u: number, v: number): [number, number] => [x + u * c + v * s, z - u * s + v * c];
  const box = (w: number, h: number, d: number, u: number, y: number, v: number, col: string, r = 0.05): void => {
    const [px, pz] = at(u, v);
    b.rbox(w, h, d, px, y, pz, col, r, 1, 0, ry, 0);
  };
  box(1.05, 0.62, 1.7, 0, 0.72, -0.35, '#e0a021', 0.12);
  box(1.02, 0.55, 0.5, 0, 0.95, -1.05, '#2a2c30', 0.14);
  box(0.55, 0.12, 0.5, 0, 1.1, -0.35, '#1b1c1f');
  box(0.55, 0.55, 0.12, 0, 1.35, -0.62, '#1b1c1f');
  for (const u of [-0.46, 0.46]) {
    box(0.07, 1.15, 0.07, u, 1.6, -0.85, '#2a2c30', 0.02);
    box(0.07, 1.15, 0.07, u, 1.6, 0.4, '#2a2c30', 0.02);
    box(0.1, 2.3, 0.14, u * 0.75, 1.3, 0.72, '#3a3c42', 0.02);
    box(0.13, 0.06, 1.15, u * 0.6, 0.3, 1.35, '#4a4c52', 0.02);
    for (const v of [0.35, -0.95]) {
      const [px, pz] = at(u * 1.08, v);
      b.add(new THREE.CylinderGeometry(0.3, 0.3, 0.22, 16).rotateZ(Math.PI / 2), '#17181a', px, 0.3, pz, 0, ry, 0);
      b.add(new THREE.CylinderGeometry(0.15, 0.15, 0.24, 12).rotateZ(Math.PI / 2), '#c8a040', px, 0.3, pz, 0, ry, 0);
    }
  }
  box(1.05, 0.06, 1.35, 0, 2.2, -0.22, '#2a2c30', 0.02);
  box(1.15, 0.12, 1.1, 0, 0.4, 1.4, '#8a6a42', 0.02);
  for (const [u, v, h] of [[-0.28, 1.2, 0.5], [0.28, 1.2, 0.5], [-0.28, 1.68, 0.5], [0.26, 1.68, 0.36]] as const) box(0.5, h, 0.44, u, 0.46 + h / 2, v, '#c4a070', 0.02);
  const [lx, lz] = at(0, -0.7);
  glow.cylinder(0.08, 0.14, lx, 2.31, lz, '#ffb020', 10);
  halo.add(lx, 2.34, lz, 0.5, '#ffb020', 1);
}

/** A box's paint after its years at sea. */
const aged = (hex: string, rng: Rng): string => '#' + new THREE.Color(hex).lerp(new THREE.Color('#6d6a64'), rng.range(0.3, 0.55)).multiplyScalar(rng.range(0.62, 0.85)).getHexString();

/** What stands about on any quay: bollards with the ship's lines on them, pallets, drums, cones. */
function quayThings(b: GeoBuilder, X: number, rng: Rng): void {
  for (let z = 46; z > -140; z -= 13) {
    b.surface = Surf.Metal;
    b.lathe([[0.42, 0], [0.42, 0.1], [0.26, 0.16], [0.24, 0.5], [0.42, 0.6], [0.4, 0.74], [0.0, 0.8]], X + EDGE + 1.6, 0.02, z, '#8f7a34', 1, 18);
  }
  b.surface = Surf.Wood;
  for (const [px, pz, n] of [[-1.6, -14, 5], [3.4, 0.5, 3], [-14.2, -19, 4]] as const) for (let k = 0; k < n; k++) {
    for (let q = -2; q <= 2; q++) b.box(1.2, 0.03, 0.16, X + px, 0.13 + k * 0.15, pz + q * 0.24, '#7a5c3a', 0, rng.range(-0.02, 0.02), 0);
    for (const u of [-0.5, 0, 0.5]) b.box(0.09, 0.1, 1.15, X + px + u, 0.06 + k * 0.15, pz, '#6a4e30');
  }
  b.surface = Surf.Metal;
  for (const [px, pz, col] of [[-2.9, -12.2, '#2f5fa8'], [-2.2, -12.8, '#a83a2a'], [-3.0, -13.1, '#2f5fa8']] as const) {
    b.lathe([[0.29, 0], [0.3, 0.03], [0.28, 0.28], [0.3, 0.31], [0.28, 0.34], [0.28, 0.56], [0.3, 0.59], [0.28, 0.62], [0.3, 0.87], [0.24, 0.88], [0, 0.86]], X + px, 0, pz, col, 1, 16);
  }
  b.surface = Surf.Generic;
  for (const [px, pz] of [[-10.4, -2.2], [-4.2, -1.6], [-11.2, -6.4]] as const) {
    b.box(0.4, 0.03, 0.4, X + px, 0.02, pz, '#d8582a');
    b.lathe([[0.16, 0.03], [0.1, 0.32], [0.075, 0.34], [0.03, 0.62], [0, 0.63]], X + px, 0, pz, '#e2622c', 1, 12);
    b.lathe([[0.122, 0.24], [0.098, 0.36]], X + px, 0, pz, '#eee8da', 1.02, 12);
  }
}

/** The cold container: white, frosted inside, its two doors folded back, the boxes on its floor. */
function coldBox(b: GeoBuilder, glow: GeoBuilder, X: number): void {
  const [x, z] = [X + COLD.x, COLD.z];
  const skin = '#8f9a9d';
  b.surface = Surf.None;
  for (const s of [-1, 1]) {
    b.box(0.1, 2.44, 5.9, x + s * 1.17, 1.36, z, skin);
    b.box(0.03, 2.3, 5.7, x + s * 1.1, 1.36, z, '#7d97a3');
    for (let q = -2.6; q < 2.7; q += 0.42) b.box(0.05, 2.36, 0.16, x + s * 1.235, 1.36, z + q, '#7f898c');
    for (const e of [-1, 1]) b.box(0.15, 2.62, 0.15, x + s * 1.16, 1.31, z + e * 2.95, '#676f72');
    // The doors, folded right back along its sides, with their lock rods.
    const [hx, turn] = [x + s * 1.62, s * 1.18];
    b.box(1.16, 2.4, 0.09, hx + s * 0.02, 1.36, COLD.end + 0.42, skin, 0, turn, 0);
    for (const o of [-0.26, 0.26]) b.cylinder(0.022, 2.36, hx + o * Math.cos(turn) - s * 0.055 * Math.sin(Math.abs(turn)), 1.36, COLD.end + 0.42 - o * Math.sin(turn) + 0.055 * Math.cos(turn), '#8a9096', 6);
  }
  b.box(2.44, 0.14, 6.02, x, 2.62, z, '#7a8386');
  b.box(2.44, 0.18, 6.02, x, 0.09, z, '#5a6468');
  b.box(2.2, 2.4, 0.08, x, 1.36, z - 2.9, '#6f8a96');
  // Icicles along the lintel, frost on the sill.
  const rng = new Rng(44);
  for (let i = 0; i < 13; i++) b.cylinder(0.001, rng.range(0.08, 0.3), x - 1.02 + i * 0.17, 2.45, COLD.end - 0.06, '#b8d2de', 5, 0.02);
  b.box(2.2, 0.02, 0.5, x, 0.2, COLD.end - 0.2, '#a9bfc8');
  // Its own light inside, and the cold boxes, in stacks either side of the way through.
  glow.box(1.1, 0.05, 0.12, x, 2.5, COLD.end - 0.9, '#a9d6ea');
  glow.box(1.1, 0.05, 0.12, x, 2.5, COLD.end - 3.4, '#a9d6ea');
  for (const s of [-1, 1]) for (let q = 0; q < 5; q++) for (let k = 0; k < (q === 0 ? 2 : 3); k++) coldCase(b, x + s * 0.74, 0.18 + k * 0.52, COLD.end - 0.75 - q * 0.86, 0);
  // Two already out on the quay, one with its lid off and nothing in it.
  coldCase(b, x + 2.6, 0.02, COLD.end + 1.5, 0.35);
  b.surface = Surf.None;
}

/** One of the cases: white, an orange band, a black mark nobody may read about. */
function coldCase(b: GeoBuilder, x: number, y: number, z: number, ry: number): void {
  b.rbox(0.56, 0.46, 0.76, x, y + 0.24, z, '#a9b1b2', 0.04, 1, 0, ry, 0);
  b.box(0.575, 0.09, 0.775, x, y + 0.31, z, '#b4541e', 0, ry, 0);
  b.box(0.58, 0.02, 0.78, x, y + 0.415, z, '#7a8486', 0, ry, 0);
  for (const s of [-1, 1]) b.box(0.16, 0.13, 0.01, x + Math.sin(ry) * s * 0.386, y + 0.17, z + Math.cos(ry) * s * 0.386, '#17181a', 0, ry, 0);
}

export class Docks {
  readonly group = new THREE.Group();
  private readonly ship: Nerina;
  private readonly halo = new HaloLayer();
  private readonly shipHalo = new HaloLayer();
  private readonly frost = new ParticleCloud(70, true);
  private readonly hands: Hand[] = [];
  private readonly ropes: THREE.Mesh;
  private readonly uL = { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, 10, 0, 1)) };
  private readonly uC = { value: Array.from({ length: LAMPS }, () => new THREE.Color(0)) };
  private readonly uT = { value: 0 };
  private readonly inside: THREE.PointLight;
  private readonly torch = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff5a30' }));

  /** `low`: Low graphics. `X`: where the quay's own x = 0 is in the scene. */
  constructor(private readonly X: number, mat: THREE.Material, glowMat: THREE.Material, low: boolean) {
    const b = new GeoBuilder();
    const glow = new GeoBuilder();
    const rng = new Rng(3301);

    // The far shore first, on its own: it takes no shadow and is never near.
    const shore = new GeoBuilder();
    farShore(shore, glow, X);
    const far = new THREE.Mesh(shore.build(), mat);
    far.userData.noCast = far.userData.backdrop = true;
    this.group.add(far);

    // The quay wall, its coping with the yellow line, the crane rails.
    b.surface = Surf.Concrete;
    b.box(1.4, 3.6, 230, X + EDGE - 0.35, -1.72, -40, '#5b5a55');
    b.box(0.9, 0.26, 230, X + EDGE + 0.1, 0.13, -40, '#77746c');
    b.surface = Surf.None;
    for (let z = 72; z > -150; z -= 2.4) b.box(0.92, 0.012, 1.2, X + EDGE + 0.1, 0.268, z, '#a8893a');
    // Old tyres hung down the wall to take the ship's side.
    for (let z = 60; z > -140; z -= 6.5) b.add(new THREE.TorusGeometry(0.62, 0.26, 8, 16).rotateY(Math.PI / 2), '#1a1b1d', X + EDGE - 1.2, -0.9, z);
    b.surface = Surf.Metal;
    for (const lx of [-17, -3]) for (const o of [-0.09, 0.09]) b.box(0.05, 0.03, 220, X + lx + o, 0.02, -40, '#8a8f96');

    for (const [z, drop] of [[-34, 15.5], [-84, 20]] as const) crane(b, glow, this.halo, X, z, drop);
    // The yard: stacks of boxes in rows with a lane between them.
    for (let r = 0; r < 9; r++) for (let c = 0; c < 5; c++) {
      if (c === 2) continue;
      const h = rng.int(r === 0 ? 1 : 2, 5);
      for (let k = 0; k < h; k++) container(b, X + 6 + c * 2.7, k * 2.65, -14 - r * 6.8, aged(CONTAINER[rng.int(0, CONTAINER.length)]!, rng));
    }
    shed(b, glow, this.halo, X + 21, -34);
    lorry(b, glow, X + 1.9, -7, '#7a4a38');
    quayThings(b, X, rng);
    forklift(b, glow, this.halo, X - 13.6, -13.5, 2.5);
    coldBox(b, glow, X);

    // Lamps on masts: a cone of light in the damp air under each.
    const masts: Array<readonly [number, number]> = [[-1.2, 11], [-1.2, -20], [-1.2, -58], [-1.2, 42]];
    b.surface = Surf.Metal;
    masts.forEach(([mx, mz], i) => {
      b.cylinder(0.24, 14, X + mx, 7, mz, '#4c5158', 10, 0.13);
      b.box(2.8, 0.14, 0.14, X + mx - 1.2, 13.9, mz, '#4c5158');
      b.rbox(1.5, 0.3, 0.8, X + mx - 2.4, 13.8, mz, '#2a2c30', 0.08);
      glow.box(1.3, 0.06, 0.62, X + mx - 2.4, 13.63, mz, '#fff0cc');
      this.halo.add(X + mx - 2.4, 13.55, mz, 1.7, '#ffd9a0');
      this.lamp(i, X + mx - 2.4, 13.2, mz, '#ffd3a0', 0.8, 95, 34);
      const cone = new LightBeam(14, 6.4, '#ffd9a0');
      cone.aim(new THREE.Vector3(X + mx - 2.4, 13.7, mz), new THREE.Vector3(X + mx - 2.6, 0, mz));
      cone.strength = 0.035;
      cone.mesh.visible = true;
      this.group.add(cone.mesh);
    });
    // The crane's work lights, the ship's own, and the cold blue of the container.
    this.lamp(4, X - 12, 22, -28, '#ffeacb', 1, 120, 46);
    this.lamp(5, X - 38, 25, -31, '#ffe0ac', 1.2, 0, 1);
    this.inside = this.lamp(6, X + COLD.x, 1.9, COLD.end - 0.5, '#a8d8f0', 0.2, 9, 11);
    this.lamp(7, X - 12, 25, -81, '#ffe0ac', 1.2, 0, 1);
    this.lamp(8, X + EDGE + 6, 8, 0, '#ffe2ba', 0.45, 190, 46);
    this.lamp(9, X + EDGE - 1, 8, 0, '#ffd9a0', 0.55, 0, 1);

    const solid = new THREE.Mesh(b.build(), mat);
    solid.castShadow = solid.receiveShadow = true;
    const lit = new THREE.Mesh(glow.build(), glowMat);
    lit.userData.backdrop = true;
    this.group.add(solid, lit, this.stone(), this.water(low));

    // The Nerina, bow towards us, her name on the side the quay is.
    this.ship = nerina(mat, glowMat, low, 0, true);
    this.ship.group.rotation.y = Math.PI / 2;
    this.ship.group.position.set(X + BERTH.x, WATER, BERTH.z - BERTH.run);
    for (let x = 38; x > -56; x -= 9.4) {
      const r = railAt(x);
      this.shipHalo.add(r.x, r.y + 2.75, r.z + 0.2, 0.9, '#ffdca8');
    }
    const own = this.shipHalo.build(0.8);
    if (own) this.ship.group.add(own);
    this.group.add(this.ship.group);
    const air = this.halo.build(0.9);
    if (air) this.group.add(air);
    this.group.add(this.frost.points);

    // Her lines, from the bow down to the bollards: slack while she still moves.
    const lines = new GeoBuilder();
    for (const [z0, z1] of [[19, 33], [16, 20], [-6, 7]] as const) lines.tube([[X + EDGE - 7, 8.4, z0], [X + EDGE - 3, 3.4, (z0 + z1) / 2 + 1], [X + EDGE + 1.6, 0.62, z1]], 0.06, '#b8a67e', 0.3, 6);
    this.ropes = new THREE.Mesh(lines.build(), mat);
    this.group.add(this.ropes);

    const hand = (look: Look, x: number, z: number, face: number, does: Hand['does'], speed = 0, from = 0): Hand => {
      const f = new Figure(look, mat, glowMat);
      this.group.add(f.root);
      const h: Hand = { f, x: X + x, z, face, speed, from, does };
      this.hands.push(h);
      return h;
    };
    // On the quay as she comes in: one waves her on with a torch, two wait for the line.
    hand(QUAY.signal, -16.4, 19, Math.PI * 1.38, 'signal');
    hand(QUAY.docker, -17.6, 11.2, Math.PI * 1.5, 'stand');
    hand(QUAY.mate, -16.5, 9.9, Math.PI * 1.55, 'stand');
    // At the container: one comes out with a case in his arms, one has had to lean on the door, and the men who pay.
    const carrier = hand(QUAY.carrier, COLD.x - 0.05, COLD.end - 1.1, 0.12, 'carry', 0.85, DOCKS_CUT + 0.5);
    const load = new GeoBuilder();
    coldCase(load, 0, 0, 0, Math.PI / 2);
    const held = new THREE.Mesh(load.build(), mat);
    held.position.set(0, 0.92, 0.46);
    held.castShadow = true;
    carrier.f.root.add(held);
    hand(QUAY.sick, COLD.x + 3.6, COLD.end + 0.5, -0.5, 'sick');
    hand(QUAY.suit, COLD.x - 2.7, COLD.end + 2.1, 1.75, 'stand');
    hand(QUAY.suit, COLD.x - 3.6, COLD.end + 0.9, 1.35, 'stand');
    this.hands[0]!.f.root.add(this.torch);
    this.torch.userData.ownsMaterial = true;
  }

  /** Lamp `i` of those the wet ground shows; with `power`, one that also lights what is near it. */
  private lamp(i: number, x: number, y: number, z: number, colour: string, shine: number, power: number, reach: number): THREE.PointLight {
    this.uL.value[i]!.set(x, y, z, 0.0011);
    this.uC.value[i]!.set(colour).multiplyScalar(shine);
    const p = new THREE.PointLight(colour, power, reach, 1.5);
    p.position.set(x, y, z);
    if (power) this.group.add(p);
    return p;
  }

  /** The quay itself: old stone and tar with rain standing on it, and every lamp drawn out over the wet. */
  private stone(): THREE.Mesh {
    const g = new THREE.PlaneGeometry(140, 230).rotateX(-Math.PI / 2);
    g.translate(this.X + EDGE + 70, 0, -40);
    const m = new THREE.MeshLambertMaterial({ color: '#4a4b50' });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uL: this.uL, uC: this.uC, uT: this.uT });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vDock;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDock = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vDock;\n${GLITTER}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
  // Big cast slabs, their joints full of water, patched and stained.
  vec2 slab = abs(fract(vDock.xz / vec2(5.0, 6.0)) - 0.5);
  float joint = smoothstep(0.488, 0.497, max(slab.x, slab.y));
  float stain = dkNoise(vDock.xz * 0.35) * 0.6 + dkNoise(vDock.xz * 1.7) * 0.4;
  float pool = smoothstep(0.52, 0.66, dkNoise(vDock.xz * 0.22 + 7.0) * 0.75 + dkNoise(vDock.xz * 0.9) * 0.25);
  float grain = dkNoise(vDock.xz * 9.0);
  diffuseColor.rgb *= (0.72 + 0.4 * stain + 0.12 * grain) * (1.0 - 0.45 * joint) * (1.0 - 0.5 * pool);`)
        .replace('#include <opaque_fragment>', `{
    vec3 dv = normalize(cameraPosition - vDock);
    float wet = mix(0.22 + 0.25 * stain, 1.0, max(pool, joint * 0.7));
    vec2 rough = (vec2(dkNoise(vDock.xz * 6.0), dkNoise(vDock.xz * 6.0 + 31.0)) - 0.5) * 0.13 * (1.0 - pool);
    float fres = 0.12 + 0.88 * pow(1.0 - clamp(dv.y, 0.0, 1.0), 3.0);
    outgoingLight += glitter(vDock, dv, rough, mix(0.42, 0.13, pool), mix(0.085, 0.035, pool)) * wet * fres * 1.9;
    outgoingLight += vec3(0.05, 0.075, 0.13) * wet * fres;
  }
  #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'dock-stone';
    const mesh = new THREE.Mesh(g, m);
    mesh.receiveShadow = true;
    mesh.userData.ownsMaterial = mesh.userData.noCast = true;
    return mesh;
  }

  /** The harbour: black water that heaves, with the ship's lights and the city's running down it. */
  private water(low: boolean): THREE.Mesh {
    const g = new THREE.PlaneGeometry(560, 520).rotateX(-Math.PI / 2);
    g.translate(this.X - 190, WATER, -170);
    const m = new THREE.ShaderMaterial({
      fog: true,
      defines: low ? {} : { FINE: '' },
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uSky: { value: new THREE.Color('#34476c') } }]),
      vertexShader: /* glsl */ `
#include <fog_pars_vertex>
varying vec3 vDock;
void main() {
  vDock = (modelMatrix * vec4(position, 1.0)).xyz;
  vec4 mvPosition = viewMatrix * vec4(vDock, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
      fragmentShader: /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform vec3 uSky;
varying vec3 vDock;
${GLITTER}
void main() {
  vec3 v = normalize(cameraPosition - vDock);
  float away = length(cameraPosition - vDock);
  // Small waves over a slow swell; far off they blend together.
  vec2 p = vDock.xz;
  float calm = 1.0 / (1.0 + away * 0.012);
  vec2 lean = (vec2(dkNoise(p * 0.55 + vec2(uT * 0.5, uT * 0.22)), dkNoise(p * 0.55 + vec2(17.0 - uT * 0.4, uT * 0.35))) - 0.5) * 0.3 * calm;
  #ifdef FINE
    lean += (vec2(dkNoise(p * 2.1 - vec2(uT * 0.9, uT * 0.6)), dkNoise(p * 2.1 + vec2(uT * 0.7, 9.0 - uT))) - 0.5) * 0.22 * calm;
  #endif
  float up = clamp(v.y + dot(lean, v.xz) * 0.6, 0.02, 1.0);
  float fres = 0.04 + 0.96 * pow(1.0 - up, 3.0);
  // The night sky in it, and the dark of the swell between.
  float swell = dkNoise(p * vec2(0.09, 0.21) + vec2(uT * 0.06, -uT * 0.1));
  vec3 c = mix(vec3(0.010, 0.021, 0.036), uSky, fres * (0.62 + 0.3 * swell));
  c += glitter(vDock, v, lean, 0.34, 0.05) * (0.25 + fres) * 1.2;
  // The far shore's lights: soft pillars of their own colour, broken up by every wave they cross.
  vec3 r = reflect(-v, normalize(vec3(-lean.x * 0.35, 1.0, -lean.y * 0.35)));
  float az = atan(r.x, -r.z);
  float pillar = dkNoise(vec2(az * 62.0, 3.0)) * 0.65 + dkNoise(vec2(az * 150.0, 9.0)) * 0.35;
  float broken = 0.35 + 0.65 * dkNoise(vec2(p.x * 0.25, p.y * 1.1 + uT * 0.8));
  float low = smoothstep(0.3, 0.0, r.y) * smoothstep(0.0, 0.03, r.y);
  vec3 hue = mix(vec3(1.0, 0.68, 0.36), vec3(0.7, 0.82, 1.0), smoothstep(0.6, 0.8, dkNoise(vec2(az * 40.0, 21.0))));
  c += hue * smoothstep(0.5, 0.95, pillar) * broken * low * fres * 0.34 * step(r.z, 0.0);
  gl_FragColor = vec4(c, 1.0);
  #include <fog_fragment>
}`,
    });
    Object.assign(m.uniforms, { uL: this.uL, uC: this.uC, uT: this.uT });
    const mesh = new THREE.Mesh(g, m);
    mesh.userData.ownsMaterial = mesh.userData.backdrop = mesh.userData.noCast = true;
    return mesh;
  }

  /** `t`: seconds into the film. */
  update(t: number, camera: THREE.PerspectiveCamera, height: number): void {
    this.uT.value = t;
    this.halo.update(t);
    // She comes the last of the way with her engine stopped, slower and slower.
    const k = THREE.MathUtils.clamp(t / (DOCKS_CUT + 0.6), 0, 1);
    const along = BERTH.z - BERTH.run * (1 - k) ** 2;
    this.ship.group.position.set(this.X + BERTH.x, WATER + Math.sin(t * 0.7) * 0.06, along);
    this.ship.group.rotation.set(0, Math.PI / 2, 0);
    this.ship.group.rotateX(Math.sin(t * 0.5) * 0.0035);
    this.ropes.visible = t > DOCKS_CUT;
    this.uL.value[8]!.z = along + 34;
    this.uL.value[9]!.z = along - 4;
    this.inside.intensity = 9 * (0.9 + 0.1 * Math.sin(t * 21) * Math.sin(t * 7.3));

    // Frost rolls over the sill, falls and spreads across the stone.
    const n = this.frost.count;
    for (let i = 0; i < n; i++) {
      const s = i * 2.399;
      const u = (t * 0.16 + i / n) % 1;
      const out = u * (2.6 + 1.8 * Math.abs(Math.sin(s * 1.7)));
      const spread = (0.35 + u * 1.9) * Math.sin(s * 3.1);
      const y = 0.28 + 1.3 * Math.abs(Math.sin(s * 0.7)) * (1 - THREE.MathUtils.smoothstep(u, 0, 0.45));
      this.frost.set(i, this.X + COLD.x + spread, y + u * 0.12, COLD.end - 0.5 + out, '#b9dcec', 0.8 + u * 1.5, 0.2 * Math.min(1, u * 7) * (1 - u) ** 1.2);
    }
    this.frost.commit(camera, height);

    for (const [i, h] of this.hands.entries()) this.pose(h, t, i);
  }

  private pose(h: Hand, t: number, i: number): void {
    const gone = Math.max(0, t - h.from) * (h.from || !h.speed ? 1 : 0) * h.speed;
    const { f } = h;
    // He steps down off the sill as he comes out.
    const z = h.z + Math.cos(h.face) * gone;
    const y = h.does === 'carry' ? 0.18 * (1 - THREE.MathUtils.smoothstep(z, COLD.end - 0.1, COLD.end + 0.25)) : 0;
    f.root.position.set(h.x + Math.sin(h.face) * gone, y, z);
    f.root.rotation.y = h.face;
    const moving = h.speed > 0 && t > h.from;
    if (h.does === 'sick') {
      // Bent over, one hand on the door, coughing; he straightens for a moment and folds again.
      zombiePose(f, 'walker', t * 0.6, t, { lunge: 0, stagger: 0, windup: 1, move: 0 });
      const cough = Math.max(0, Math.sin(t * 9)) * (Math.sin(t * 1.7) > 0 ? 1 : 0.15);
      f.torso.rotation.x = 0.55 + cough * 0.16;
      f.head.rotation.x = 0.3 + cough * 0.22;
      f.armL.rotation.set(-0.95 - cough * 0.1, 0, 0.42);
      f.armR.rotation.set(-0.75, 0, 0.18);
      return;
    }
    f.pose({ phase: moving ? gone * ((Math.PI * 2) / 1.3) : t * 0.4 + i, stride: moving ? 0.8 : 0, time: t + i * 1.7 });
    if (h.does === 'carry') {
      f.armL.rotation.set(-0.88, 0, -0.06);
      f.armR.rotation.set(-0.88, 0, 0.06);
      f.torso.rotation.x -= 0.08;
    } else if (h.does === 'signal') {
      const wave = Math.sin(t * 3.4);
      f.armR.rotation.set(-2.5, 0, 0.25 + wave * 0.55);
      f.root.updateWorldMatrix(true, true);
      this.torch.position.set(0, -0.72, 0.04);
      if (this.torch.parent !== f.armR) f.armR.add(this.torch);
    }
  }

  dispose(): void {
    this.halo.dispose();
    this.shipHalo.dispose();
    this.frost.dispose();
  }
}
