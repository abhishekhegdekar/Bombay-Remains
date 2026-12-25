import * as THREE from 'three';
import { Rng } from '../core/rng';
import { HaloLayer } from './atmosphere';
import { LightBeam } from './beam';
import { ParticleCloud } from './cloud';
import { container, CONTAINER } from './containers';
import { GeoBuilder } from './geo';
import { nerina, type Nerina } from './nerina';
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
  sex: 'm', skin: '#b98a68', hair: '#1a1410', hairStyle: 'helmet', helmet: '#e4e8e6', top: '#dfe4e2', top2: '#b8c2c0', topStyle: 'jacket',
  legs: '#d6dcda', shoes: '#c2c8c6', longSleeves: true,
};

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

/** One gantry crane over the quay, its boom out over the ship. */
function crane(b: GeoBuilder, glow: GeoBuilder, halo: HaloLayer, X: number, z: number, drop: number): void {
  const [paint, deep] = ['#d2922a', '#a9701c'];
  b.surface = Surf.Metal;
  for (const lx of [-17, -3]) for (const lz of [-5.5, 5.5]) {
    b.box(1, 27, 1.1, X + lx, 14, z + lz, paint);
    // Its bogies on the rail, with their striped guards.
    b.rbox(1.2, 1, 3.4, X + lx, 0.75, z + lz, '#2c2e33', 0.12);
    for (let k = -1; k <= 1; k++) b.box(1.24, 0.3, 0.5, X + lx, 1.05, z + lz + k, k ? '#e8b62a' : '#1b1c1f');
  }
  for (const lz of [-5.5, 5.5]) {
    b.box(14, 0.9, 0.8, X - 10, 12.4, z + lz, deep);
    for (const s of [-1, 1]) b.box(0.4, 15.6, 0.45, X - 10 + s * 3.4, 19.4, z + lz, deep, 0, 0, s * 0.48);
  }
  for (const lx of [-17, -3]) b.box(0.8, 0.9, 11, X + lx, 26.6, z, deep);
  // The boom: two girders with a lattice between them, out over the ship and back over the quay.
  for (const s of [-1, 1]) b.box(58, 1.3, 0.7, X - 20, 28, z + s * 2.2, paint);
  for (let k = 0; k < 14; k++) b.box(4.6, 0.24, 0.24, X - 47 + k * 4.1, 28, z, deep, 0, k % 2 ? 0.95 : -0.95, 0);
  // The mast over it, and the stays that hold it up.
  for (const s of [-1, 1]) {
    b.box(0.8, 14, 0.7, X - 16, 35, z + s * 1.6, paint, 0, 0, -0.1);
    b.tube([[X - 16.8, 41.6, z + s * 1.4], [X - 47, 28.8, z + s * 2.2]], 0.13, '#6a6458', 0, 5);
    b.tube([[X - 16.8, 41.6, z + s * 1.4], [X + 7, 28.8, z + s * 2.2]], 0.13, '#6a6458', 0, 5);
  }
  b.rbox(7, 3.6, 5, X + 2, 30.6, z, '#cfc8b6', 0.2);
  // The trolley and the driver's glass cab, and the box it is lifting.
  const tx = X - 24;
  b.box(4, 1, 4.6, tx, 26.9, z, '#3a3c42');
  b.rbox(2.2, 2.3, 2.2, tx + 3, 25.4, z, '#d8d2c2', 0.15);
  glow.box(2.24, 1.1, 1.8, tx + 3, 25.3, z, '#ffe2a8');
  for (const dx of [-0.9, 0.9]) for (const dz of [-2.4, 2.4]) b.box(0.07, 26.4 - drop - 3, 0.07, tx + dx, (26.4 + drop + 3) / 2, z + dz, '#24262a');
  b.rbox(2.5, 0.45, 6.1, tx, drop + 2.85, z, '#e8c020', 0.1);
  container(b, tx, drop, z, z > -50 ? '#2e6fb7' : '#b5361d');
  // Work lights under the boom.
  for (const [lx, lit] of [[-38, 1], [-10, 1], [0, 1]] as const) {
    glow.box(1.5, 0.22, 1.1, X + lx, 27.1, z + 2.9, '#fff3d6');
    halo.add(X + lx, 26.9, z + 2.9, 4.2 * lit, '#ffdca0');
  }
  glow.box(0.5, 0.5, 0.5, X - 48.8, 29.2, z, '#ff4a3a');
  halo.add(X - 48.8, 29.2, z, 2.4, '#ff4a3a', 1);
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
  halo.add(lx, 2.34, lz, 0.9, '#ffb020', 1);
}

/** What stands about on any quay: bollards with the ship's lines on them, pallets, drums, cones. */
function quayThings(b: GeoBuilder, X: number, rng: Rng): void {
  for (let z = 46; z > -140; z -= 13) {
    b.surface = Surf.Metal;
    b.lathe([[0.42, 0], [0.42, 0.1], [0.26, 0.16], [0.24, 0.5], [0.42, 0.6], [0.4, 0.74], [0.0, 0.8]], X + EDGE + 1.6, 0.02, z, '#c9a22c', 1, 14);
  }
  b.surface = Surf.Wood;
  for (const [px, pz, n] of [[-1.6, -14, 5], [1.2, 4.5, 3], [-14.2, -19, 4]] as const) for (let k = 0; k < n; k++) {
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
  const skin = '#cfd6d6';
  b.surface = Surf.None;
  for (const s of [-1, 1]) {
    b.box(0.1, 2.44, 5.9, x + s * 1.17, 1.36, z, skin);
    b.box(0.03, 2.3, 5.7, x + s * 1.1, 1.36, z, '#a9c4cf');
    for (let q = -2.6; q < 2.7; q += 0.42) b.box(0.05, 2.36, 0.16, x + s * 1.235, 1.36, z + q, '#bcc4c4');
    for (const e of [-1, 1]) b.box(0.15, 2.62, 0.15, x + s * 1.16, 1.31, z + e * 2.95, '#8d9696');
    // The doors, folded right back along its sides, with their lock rods.
    const [hx, turn] = [x + s * 1.62, s * 1.18];
    b.box(1.16, 2.4, 0.09, hx + s * 0.02, 1.36, COLD.end + 0.42, skin, 0, turn, 0);
    for (const o of [-0.26, 0.26]) b.cylinder(0.022, 2.36, hx + o * Math.cos(turn) - s * 0.055 * Math.sin(Math.abs(turn)), 1.36, COLD.end + 0.42 - o * Math.sin(turn) + 0.055 * Math.cos(turn), '#8a9096', 6);
  }
  b.box(2.44, 0.14, 6.02, x, 2.62, z, '#b4bcbc');
  b.box(2.44, 0.18, 6.02, x, 0.09, z, '#5a6468');
  b.box(2.2, 2.4, 0.08, x, 1.36, z - 2.9, '#9ab6c2');
  // Icicles along the lintel, frost on the sill.
  const rng = new Rng(44);
  for (let i = 0; i < 13; i++) b.cylinder(0.001, rng.range(0.08, 0.3), x - 1.02 + i * 0.17, 2.45, COLD.end - 0.06, '#dff2fa', 5, 0.02);
  b.box(2.2, 0.02, 0.5, x, 0.2, COLD.end - 0.2, '#e4f1f5');
  // Its own light inside, and the cold boxes, in stacks either side of the way through.
  glow.box(1.1, 0.05, 0.12, x, 2.5, COLD.end - 0.9, '#d6f1ff');
  glow.box(1.1, 0.05, 0.12, x, 2.5, COLD.end - 3.4, '#d6f1ff');
  for (const s of [-1, 1]) for (let q = 0; q < 5; q++) for (let k = 0; k < (q === 0 ? 2 : 3); k++) coldCase(b, x + s * 0.74, 0.18 + k * 0.52, COLD.end - 0.75 - q * 0.86, 0);
  // Two already out on the quay, one with its lid off and nothing in it.
  coldCase(b, x + 2.6, 0.02, COLD.end + 1.5, 0.35);
  b.surface = Surf.None;
}

/** One of the cases: white, an orange band, a black mark nobody may read about. */
function coldCase(b: GeoBuilder, x: number, y: number, z: number, ry: number): void {
  b.rbox(0.56, 0.46, 0.76, x, y + 0.24, z, '#dfe6e6', 0.04, 1, 0, ry, 0);
  b.box(0.575, 0.09, 0.775, x, y + 0.31, z, '#e06a24', 0, ry, 0);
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
    for (let z = 72; z > -150; z -= 2.4) b.box(0.92, 0.012, 1.2, X + EDGE + 0.1, 0.268, z, '#d8a92c');
    // Old tyres hung down the wall to take the ship's side.
    for (let z = 60; z > -140; z -= 6.5) b.add(new THREE.TorusGeometry(0.62, 0.26, 8, 16).rotateY(Math.PI / 2), '#1a1b1d', X + EDGE - 1.2, -0.9, z);
    b.surface = Surf.Metal;
    for (const lx of [-17, -3]) for (const o of [-0.09, 0.09]) b.box(0.05, 0.03, 220, X + lx + o, 0.02, -40, '#8a8f96');

    for (const [z, drop] of [[-34, 15.5], [-84, 20]] as const) crane(b, glow, this.halo, X, z, drop);
    // The yard: stacks of boxes in rows with a lane between them.
    for (let r = 0; r < 9; r++) for (let c = 0; c < 5; c++) {
      if (c === 2) continue;
      const h = rng.int(r === 0 ? 1 : 2, 5);
      for (let k = 0; k < h; k++) container(b, X + 6 + c * 2.7, k * 2.65, -14 - r * 6.8, CONTAINER[rng.int(0, CONTAINER.length)]!);
    }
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
      this.halo.add(X + mx - 2.4, 13.55, mz, 4.6, '#ffd9a0');
      this.lamp(i, X + mx - 2.4, 13.2, mz, '#ffc980', 1, 150, 34);
      const cone = new LightBeam(14, 6.4, '#ffd9a0');
      cone.aim(new THREE.Vector3(X + mx - 2.4, 13.7, mz), new THREE.Vector3(X + mx - 2.6, 0, mz));
      cone.strength = 0.09;
      cone.mesh.visible = true;
      this.group.add(cone.mesh);
    });
    // The crane's work lights, the ship's own, and the cold blue of the container.
    this.lamp(4, X - 12, 25, -31, '#ffe0ac', 1.3, 260, 46);
    this.lamp(5, X - 38, 25, -31, '#ffe0ac', 1.2, 0, 1);
    this.inside = this.lamp(6, X + COLD.x, 1.9, COLD.end - 0.5, '#a8e0ff', 0.32, 34, 13);
    this.lamp(7, X - 12, 25, -81, '#ffe0ac', 1.2, 0, 1);
    this.lamp(8, X + EDGE + 6, 8, 0, '#ffd9a0', 0.55, 300, 44);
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
    for (let x = 38; x > -56; x -= 9.4) this.shipHalo.add(x, 12.2, 10.6, 2.6, '#ffdca8');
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
    hand({ ...DOCKER, top: '#f2c230', top2: '#e0702a', extras: ['reflective', 'moustache'] }, -16.4, 19, Math.PI * 1.38, 'signal');
    hand(DOCKER, -17.6, 11.2, Math.PI * 1.5, 'stand');
    hand({ ...DOCKER, skin: '#6e4630', hairStyle: 'short', extras: ['reflective', 'beard'] }, -16.5, 9.9, Math.PI * 1.55, 'stand');
    // At the container: one comes out with a case in his arms, one has had to lean on the door, and the men who pay.
    const carrier = hand({ ...DOCKER, skin: '#7a4e36', hairStyle: 'short', extras: ['reflective', 'moustache'] }, COLD.x - 0.05, COLD.end - 1.1, 0.12, 'carry', 0.85, DOCKS_CUT + 0.5);
    const load = new GeoBuilder();
    coldCase(load, 0, 0, 0, Math.PI / 2);
    const held = new THREE.Mesh(load.build(), mat);
    held.position.set(0, 0.92, 0.46);
    held.castShadow = true;
    carrier.f.root.add(held);
    hand({ ...DOCKER, wear: 0.4 }, COLD.x + 3.6, COLD.end + 0.5, -0.5, 'sick');
    hand(SUIT, COLD.x - 2.7, COLD.end + 2.1, 1.75, 'stand');
    hand(SUIT, COLD.x - 3.6, COLD.end + 0.9, 1.35, 'stand');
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
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uSky: { value: new THREE.Color('#2b3a58') } }]),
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
  float fres = 0.04 + 0.96 * pow(1.0 - up, 4.0);
  vec3 c = mix(vec3(0.008, 0.016, 0.026), uSky, fres * 0.8);
  c += glitter(vDock, v, lean, 0.34, 0.05) * (0.25 + fres) * 1.7;
  // The far shore's windows, each a wavering line of its own colour towards us.
  vec3 r = reflect(-v, normalize(vec3(-lean.x * 0.35, 1.0, -lean.y * 0.35)));
  float az = atan(r.x, -r.z);
  float col = floor(az * 210.0);
  float seed = dkHash(vec2(col, 3.0));
  float low = smoothstep(0.34, 0.0, r.y) * smoothstep(0.0, 0.015, r.y);
  float lineOf = smoothstep(0.5, 0.18, abs(fract(az * 210.0) - 0.5));
  vec3 hue = mix(vec3(1.0, 0.66, 0.3), vec3(0.75, 0.86, 1.0), step(0.84, dkHash(vec2(col, 8.0))));
  c += hue * step(0.5, seed) * seed * low * lineOf * fres * 0.5 * step(r.z, 0.0);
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
    this.inside.intensity = 34 * (0.9 + 0.1 * Math.sin(t * 21) * Math.sin(t * 7.3));

    // Frost rolls over the sill, falls and spreads across the stone.
    const n = this.frost.count;
    for (let i = 0; i < n; i++) {
      const s = i * 2.399;
      const u = (t * 0.16 + i / n) % 1;
      const out = u * (2.6 + 1.8 * Math.abs(Math.sin(s * 1.7)));
      const spread = (0.35 + u * 1.9) * Math.sin(s * 3.1);
      const y = 0.28 + 1.3 * Math.abs(Math.sin(s * 0.7)) * (1 - THREE.MathUtils.smoothstep(u, 0, 0.45));
      this.frost.set(i, this.X + COLD.x + spread, y + u * 0.12, COLD.end - 0.5 + out, '#b9dcec', 0.8 + u * 1.5, 0.34 * Math.min(1, u * 7) * (1 - u) ** 1.2);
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
