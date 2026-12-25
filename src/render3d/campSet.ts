import * as THREE from 'three';
import { chainLink } from './campScene';
import type { SetKit } from './checkpoints';
import { ParticleCloud } from './cloud';
import { CrowdBuilder, crowdMesh, CrowdMode, layDown, type Fallen } from './crowd';
import { farShape } from './farShape';
import { GeoBuilder } from './geo';
import { armyTruck, campTent, passerbyLook } from './props';
import { Figure, figureMaterial, type Look } from './rig';
import { LOOKS } from './familyLooks';
import { zombieLook } from './zombieRig';
import { SHADOW_ONLY } from './shadows';
import { laundry, noticeBoard, plasticChair } from './society';
import { Surf } from './surfaces';
import { Rng } from '../core/rng';

/**
 * The survivors' camp in the story scenes, from its two sides: the shut gate seen from the road,
 * with the dead pressed against the wire, and the yard inside, with the tents, the mess and the
 * people who live there. The same wire, towers and gate as the scenes at the gate (campScene.ts).
 */

/** What a camp set gives back: meshes for the scene, and what moves in it. */
export interface CampSet {
  add: THREE.Object3D[];
  /** Smoke from the mess stoves. */
  smoke: CampSmoke | null;
}

/** The plane of the wire in each view, and where the gate stands in it. */
const OUT_Z = -15.5;
const OUT_GATE = 3.4;
const IN_Z = -20;
const IN_GATE = -5;
const GATE_HALF = 3.6;
const TOWER_Y = 6.8;

/** One run of wire along x: posts with their arms leaning out, rails, chain link, razor coil. `out` is the side the dead are on. */
export function wire(k: SetKit, add: THREE.Object3D[], z: number, x0: number, x1: number, out: 1 | -1): void {
  const { b } = k;
  const w = x1 - x0;
  const cx = (x0 + x1) / 2;
  b.surface = Surf.Metal;
  for (let x = x0; x <= x1 + 0.01; x += 3) {
    b.cylinder(0.055, 3.2, x, 1.6, z, '#7c838a', 8);
    b.box(0.05, 0.62, 0.05, x, 3.42, z + out * 0.17, '#5a5e62', out * 0.55);
  }
  b.box(w, 0.07, 0.07, cx, 3.12, z, '#8a9198');
  b.box(w, 0.05, 0.05, cx, 0.12, z, '#6a7076');
  for (const [y, d] of [[3.32, 0.1], [3.48, 0.2], [3.64, 0.3]] as const) b.box(w, 0.014, 0.014, cx, y, z + out * d, '#3f444a');
  // Razor coil over the top.
  if (!GeoBuilder.lowDetail) {
    const step = 7;
    const pitch = 0.45;
    const turns = Math.floor(Math.min(w, 24) / pitch);
    const near = Math.abs(x0) < Math.abs(x1) ? x0 : x1;
    const dir = near === x0 ? 1 : -1;
    for (let q = 0; q < turns; q += 12) {
      const pts: Array<[number, number, number]> = [];
      for (let i = 0; i <= 12 * step && q * step + i <= turns * step; i++) {
        const a = ((q * step + i) / step) * Math.PI * 2;
        pts.push([near + dir * (a / (Math.PI * 2)) * pitch, 3.6 + Math.cos(a) * 0.27, z + Math.sin(a) * 0.27]);
      }
      if (pts.length > 2) b.tube(pts, 0.012, '#8e969e', 0, 3);
    }
  }
  b.surface = Surf.Generic;
  const link = chainLink(w, 3.0);
  if (link) {
    link.position.set(cx, 1.6, z);
    link.userData.ownsMaterial = true;
    add.push(link);
  }
}

/** A watchtower: braced legs, a ladder, sandbags round the platform, a tin roof. `front` is the side it looks out of. */
function tower(b: GeoBuilder, x: number, z: number, front: 1 | -1): void {
  b.surface = Surf.Wood;
  const H = TOWER_Y;
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    b.box(0.2, H, 0.2, x + dx * 1.25, H / 2, z + dz * 1.25, '#5f5644');
    b.box(0.1, 2.3, 0.1, x + dx * 1.4, H + 1.15, z + dz * 1.4, '#4f4738');
  }
  for (const y of [1.4, 4.2]) for (const s of [-1, 1]) for (const a of [0.8, -0.8]) {
    b.box(3.4, 0.09, 0.07, x, y + 0.6, z + s * 1.25, '#564e3e', 0, 0, a);
    b.box(0.07, 0.09, 3.4, x + s * 1.25, y + 0.6, z, '#564e3e', a, 0, 0);
  }
  for (let i = 0; i < 15; i++) b.box(0.5, 0.04, 0.05, x, 0.4 + i * 0.44, z - front * 1.5, '#6a6048');
  for (const s of [-0.25, 0.25]) b.box(0.05, H, 0.05, x + s, H / 2, z - front * 1.5, '#6a6048');
  b.box(3.1, 0.16, 3.1, x, H, z, '#5f5644');
  b.surface = Surf.Fabric;
  for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) {
    const p = -1.15 + i * 0.76 + (r % 2) * 0.1;
    b.ellipsoid(0.42, 0.16, 0.22, x + p, H + 0.22 + r * 0.25, z + front * 1.4, r % 2 ? '#7f704f' : '#8a7a58', 8);
    for (const dx of [-1.4, 1.4]) b.ellipsoid(0.22, 0.16, 0.42, x + dx, H + 0.22 + r * 0.25, z + p, r % 2 ? '#8a7a58' : '#7f704f', 8);
  }
  b.surface = Surf.Metal;
  b.box(3.6, 0.06, 1.95, x, H + 2.55, z + 0.88, '#5a5e60', 0.26);
  b.box(3.6, 0.06, 1.95, x, H + 2.55, z - 0.88, '#52565a', -0.26);
  b.surface = Surf.Generic;
}

/** The gateway: striped pillars, the steel header and the two ribbed leaves, shut. `out` is the side of the road. */
function gateway(b: GeoBuilder, gx: number, z: number, out: 1 | -1): void {
  for (const s of [-1, 1]) {
    const px = gx + s * (GATE_HALF + 0.42);
    b.surface = Surf.Concrete;
    b.box(0.85, 4.3, 0.85, px, 2.15, z, '#9a968c');
    b.box(1.02, 0.18, 1.02, px, 4.38, z, '#7a766c');
    b.surface = Surf.Generic;
    for (let i = 0; i < 5; i++) b.box(0.872, 0.2, 0.872, px, 0.2 + i * 0.4, z, i % 2 ? '#d8a92a' : '#1c1c1e');
    // Sandbags banked against the outside of the wire.
    b.surface = Surf.Fabric;
    for (let i = 0; i < 5; i++) for (let r = 0; r < 3 - (i > 2 ? 1 : 0); r++) b.ellipsoid(0.44, 0.17, 0.27, px + s * (0.95 + i * 0.78 + (r % 2) * 0.38), 0.15 + r * 0.26, z + out * 0.7, ['#8a7a58', '#7f704f', '#857553'][(i + r) % 3]!, 8);
    // The leaf on this side.
    b.surface = Surf.Metal;
    const lx = gx + s * (GATE_HALF / 2);
    const lz = z - out * 0.35;
    b.box(GATE_HALF, 3.3, 0.08, lx, 1.8, lz, '#3f5246');
    for (let u = -GATE_HALF / 2 + 0.15; u < GATE_HALF / 2; u += 0.3) b.box(0.1, 3.24, 0.15, lx + u, 1.8, lz, '#374a3e');
    for (const y of [0.24, 1.8, 3.4]) b.box(GATE_HALF, 0.15, 0.2, lx, y, lz, '#2c3a31');
    b.box(4.1, 0.12, 0.2, lx, 1.82, lz, '#2c3a31', 0, 0, s * 0.72);
  }
  // Barred on the inside: a steel beam in its brackets, and a chain.
  b.box(2.6, 0.16, 0.14, gx, 1.35, z - out * 0.5, '#5a4a34');
  for (const s of [-1, 1]) b.box(0.14, 0.3, 0.2, gx + s * 0.9, 1.35, z - out * 0.48, '#2a2c30');
  b.surface = Surf.Metal;
  b.box(GATE_HALF * 2 + 1.9, 0.4, 0.4, gx, 4.62, z, '#4a4e52');
  for (const s of [-1, 1]) b.box(0.1, 1.0, 0.1, gx + s * 2.4, 5.0, z, '#4a4e52');
  b.box(5.7, 1.24, 0.1, gx, 5.5, z, '#25382a');
  b.surface = Surf.Generic;
}

/** The dead along the wire, thick by the gate and thinning out, facing it. */
function atTheWire(crowd: CrowdBuilder, mat: THREE.Material, rng: Rng, n: number, gx: number, z: number, out: 1 | -1, rows: number, spread: number): void {
  const detail = Figure.crowdDetail;
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1;
    const x = gx + side * (0.4 + Math.pow(rng.next(), 1.2) * spread);
    const d = 0.75 + (i % rows) * 1.05 + rng.next() * 0.7 + (Math.abs(x - gx) > GATE_HALF && Math.abs(x - gx) < GATE_HALF + 5 ? 0.7 : 0);
    const kind = i % 11 === 6 ? 'brute' : i % 4 === 1 ? 'runner' : 'walker';
    const yaw = (out > 0 ? Math.PI : 0) + (rng.next() - 0.5) * 0.9;
    // Seen from across a road, or past the family's shoulders: the front row a little finer than those behind it.
    Figure.crowdDetail = i % rows > 0 || Math.abs(x - gx) > 9 ? 'far' : 'box';
    crowd.add(new Figure(zombieLook(kind, rng.int(0, 11)), mat, undefined, 'crowd'), x, z + out * d, yaw, { mode: i % 3 === 0 ? CrowdMode.ZombieShuffle : CrowdMode.ZombieIdle, seed: (i * 0.618 + 0.13) % 1 });
  }
  Figure.crowdDetail = detail;
}

const SHADE = new THREE.MeshBasicMaterial();
/** The morning after: the same dead, down along the wire in drifts, as the sea leaves things. `out` is the side they came from. */
export function alongTheWire(mat: THREE.Material, rng: Rng, n: number, x0: number, x1: number, z: number, out: 1 | -1): THREE.Mesh {
  const all: Fallen[] = [];
  for (let i = 0; i < n; i++) {
    const kind = i % 11 === 6 ? 'brute' : i % 4 === 1 ? 'runner' : 'walker';
    const u = (i + 0.5) / n + (rng.next() - 0.5) / n;
    // Thickest right at the wire.
    const d = 1.5 + Math.pow(rng.next(), 1.7) * 3.8;
    all.push({ fig: new Figure(zombieLook(kind, rng.int(0, 11)), mat, undefined, 'crowd'), x: x0 + (x1 - x0) * u, z: z + out * d, y: i % 5 === 3 ? 0.16 : 0, yaw: (out > 0 ? Math.PI : 0) + (rng.next() - 0.5) * 2.2, seed: rng.next() });
  }
  // The scene is played in the middle of the row: those out at its ends are plainer, and so are all the shadows.
  const mid = (x0 + x1) / 2;
  const near = all.filter((f) => Math.abs(f.x - mid) < 7);
  const ends = all.filter((f) => Math.abs(f.x - mid) >= 7);
  const m = new THREE.Mesh(layDown(near), figureMaterial(mat));
  m.receiveShadow = true;
  m.userData.noCast = true;
  const shade = new THREE.Mesh(farShape(m.geometry, 0.09), SHADE);
  shade.layers.set(SHADOW_ONLY);
  shade.castShadow = true;
  m.add(shade);
  if (ends.length) {
    const whole = layDown(ends);
    const far = new THREE.Mesh(farShape(whole, 0.035), m.material);
    whole.dispose();
    far.receiveShadow = far.castShadow = true;
    m.add(far);
  }
  return m;
}

/** From the road: no lamp lit, the gate shut, and all of them pressed against it. */
export function campGate(k: SetKit, mat: THREE.Material, name: string): CampSet {
  const { b } = k;
  const add: THREE.Object3D[] = [];
  const low = GeoBuilder.lowDetail || !GeoBuilder.facade;
  // The way in from the road, trodden and rutted.
  b.surface = Surf.Sand;
  b.box(GATE_HALF * 2 + 1.4, 0.03, 9, OUT_GATE, -0.006, -12.2, '#57493a');
  b.box(90, 0.03, 8, 0, -0.012, -12, '#4c4032');
  b.surface = Surf.Generic;
  wire(k, add, OUT_Z, OUT_GATE + GATE_HALF + 0.9, OUT_GATE + GATE_HALF + 0.9 + 33, 1);
  wire(k, add, OUT_Z, OUT_GATE - GATE_HALF - 0.9 - 36, OUT_GATE - GATE_HALF - 0.9, 1);
  gateway(b, OUT_GATE, OUT_Z, 1);
  k.sign({ title: name.toUpperCase(), sub: 'Survivor camp · Food, water, doctors · All welcome', bg: '#2e4a34', fg: '#efe9d8', w: 5.4, h: 1.06, x: OUT_GATE, y: 5.5, z: OUT_Z + 0.07 });
  const tx = OUT_GATE - GATE_HALF - 4;
  tower(b, tx, OUT_Z - 2.6, 1);
  tower(b, OUT_GATE + GATE_HALF + 4.6, OUT_Z - 2.6, 1);
  // The one light alive in there: Kavita's torch, up in the left tower.
  const guard = new CrowdBuilder();
  guard.add(new Figure(LOOKS.kavita as Look, mat, undefined, 'crowd'), tx + 0.3, OUT_Z - 1.9, 0.15, { mode: CrowdMode.Idle, seed: 0.3 });
  const up = crowdMesh(guard.build());
  up.position.y = TOWER_Y + 0.08;
  add.push(up);
  k.glow.ellipsoid(0.07, 0.07, 0.07, tx + 0.62, TOWER_Y + 1.35, OUT_Z - 1.35, '#fff4d0', 8);
  k.halo(tx + 0.62, TOWER_Y + 1.35, OUT_Z - 1.3, 1.5, '#fff0c0');
  // Tents in the dark behind the wire.
  for (let i = 0; i < 7; i++) campTent(b, -20 + i * 6.6, OUT_Z - 8.5 - (i % 2) * 2, 3.8, 4.2, 0, i === 5 ? 'medical' : i % 2 ? 'relief' : 'army', i);
  // Steel hedgehogs, and what people were carrying when they got this far.
  b.surface = Surf.Metal;
  for (const [x, z] of [[-9.5, -10.4], [12.4, -10]] as const) for (const [rx, rz] of [[0.95, 0.4], [-0.95, 0.4], [0, 1.45]] as const) b.box(0.13, 1.9, 0.13, x, 0.62, z, '#4a3a30', rx, 0.3, rz);
  b.surface = Surf.Fabric;
  for (let i = 0; i < 9; i++) {
    const h = 0.35 + k.rng.next() * 0.25;
    b.rbox(0.45 + k.rng.next() * 0.25, h, 0.26, -14 + i * 3.4 + k.rng.next(), h / 2, -8.7 - k.rng.next() * 1.2, ['#4a2a26', '#2b3640', '#45442e', '#5a4f3a', '#2e2e33'][i % 5]!, 0.05, 2, 0, k.rng.next() * 3);
  }
  b.surface = Surf.Generic;
  k.fire(-7.5, -10.2);
  const crowd = new CrowdBuilder();
  atTheWire(crowd, mat, new Rng(52), low ? 26 : 52, OUT_GATE, OUT_Z, 1, 4, 21);
  const pressed = crowdMesh(crowd.build());
  // In the dark behind each other: a shadow of theirs falls on nothing that can be seen.
  pressed.castShadow = false;
  add.push(pressed);
  return { add, smoke: null };
}

const KID: Look[] = [
  { sex: 'f', skin: '#a87452', hair: '#1a1410', hairStyle: 'braid', top: '#d8a530', topStyle: 'kurta', legs: '#7a3a5a', shoes: '#3a2a1e', height: 0.6, build: 0.85, headScale: 1.3 },
  { sex: 'm', skin: '#8a5a3c', hair: '#1a1410', hairStyle: 'short', top: '#3f7fa8', topStyle: 'tshirt', legs: '#4a4438', shoes: '#2a2420', height: 0.56, build: 0.84, headScale: 1.32 },
  { sex: 'm', skin: '#b98260', hair: '#1a1410', hairStyle: 'messy', top: '#c8563a', topStyle: 'checked', legs: '#2f3a4a', shoes: '#2a2420', height: 0.64, build: 0.86, headScale: 1.27 },
  { sex: 'f', skin: '#c08866', hair: '#1a1210', hairStyle: 'ponytail', top: '#4a9a7a', topStyle: 'tshirt', legs: '#5a4a6a', shoes: '#3a2a1e', height: 0.53, build: 0.82, headScale: 1.34 },
];

/** Inside: tents, the mess and its smoke, children waiting for milk, the wire beyond with the dead behind it. */
export function campYard(k: SetKit, mat: THREE.Material, over = false): CampSet {
  const { b, glow, rng, dark } = k;
  const add: THREE.Object3D[] = [];
  const low = GeoBuilder.lowDetail || !GeoBuilder.facade;
  // The lane from the gate, trodden hard, and the yard it opens into.
  b.surface = Surf.Sand;
  b.box(GATE_HALF * 2, 0.02, 14, IN_GATE, 0.004, -13, '#6a5b46');
  b.surface = Surf.Generic;
  const right = IN_GATE + GATE_HALF + 0.9;
  const left = IN_GATE - GATE_HALF - 0.9;
  wire(k, add, IN_Z, right, right + 33, -1);
  wire(k, add, IN_Z, left - 30, left, -1);
  gateway(b, IN_GATE, IN_Z, -1);
  tower(b, left - 3.2, IN_Z + 2.4, -1);
  tower(b, right + 3.0, IN_Z + 2.4, -1);

  // Tents either side of the lane, and rows of them running off.
  const tents: Array<[number, number, number, number, number, 'army' | 'relief' | 'medical', number]> = [
    [-14.6, -11.6, 3.8, 4.4, 0.35, 'army', 1], [2.6, -14.4, 3.8, 4.4, -0.2, 'medical', 4],
    [-20.4, -11, 3.8, 4.4, 0.25, 'relief', 2], [-26.4, -10.6, 3.8, 4.4, 0.2, 'army', 5],
    [18.6, -11.4, 3.8, 4.4, -0.3, 'relief', 7], [24.8, -11, 3.8, 4.4, -0.25, 'army', 3], [30.8, -10.6, 3.8, 4.4, -0.2, 'relief', 8],
    [15.4, -17, 3.6, 4, 0, 'army', 10], [21.4, -17, 3.6, 4, 0, 'relief', 11], [-19, -17, 3.6, 4, 0, 'army', 13], [-25, -17, 3.6, 4, 0, 'relief', 14],
  ];
  // Off to the right the rows go on, so the yard never ends in an empty field.
  for (let i = 0; i < 8; i++) tents.push([27 + (i % 2) * 6.4, -4.6 + Math.floor(i / 2) * 6, 3.8, 4.4, -1.2, i % 3 ? 'army' : 'relief', 20 + i]);
  for (const [x, z, w, d, ry, style, seed] of tents) {
    campTent(b, x, z, w, d, ry, style, seed);
    // Somebody is home: the doorway glows after dark.
    if (dark && z > -16) {
      const s = Math.sin(ry);
      const c = Math.cos(ry);
      glow.box(0.86, 1.6, 0.02, x + s * (d / 2 - 0.22), 0.85, z + c * (d / 2 - 0.22), '#c98a44', 0, ry, 0);
      k.halo(x + s * d * 0.52, 1.2, z + c * d * 0.52, 1.4, '#d98a3c');
    }
  }
  k.hold(2.6, -14.4, 2.2, 2.5, 'tent');
  k.hold(-14.6, -11.6, 2.4, 2.6, 'tent');

  // The mess: an open fly on poles, two long tables, brick stoves with the big pots on them.
  const mx = 10;
  const mz = -11.4;
  campTent(b, mx, mz, 6.4, 4.8, 0, 'mess', 1);
  k.hold(mx, mz, 3.4, 2.7, 'mess');
  b.surface = Surf.Wood;
  for (const tz of [mz + 1.3]) {
    b.box(5, 0.06, 0.8, mx, 0.78, tz, '#8a6a42');
    for (const s of [-2.2, 0, 2.2]) for (const d of [-0.32, 0.32]) b.box(0.07, 0.76, 0.07, mx + s, 0.38, tz + d, '#6a5030');
  }
  for (let i = 0; i < 3; i++) {
    const px = mx - 1.7 + i * 1.7;
    b.surface = Surf.Brick;
    b.box(1.1, 0.5, 0.14, px, 0.25, mz - 0.5, '#8a4a32');
    b.box(1.1, 0.5, 0.14, px, 0.25, mz - 1.4, '#8a4a32');
    b.box(0.14, 0.5, 0.9, px - 0.5, 0.25, mz - 0.95, '#8a4a32');
    b.surface = Surf.None;
    b.cylinder(0.46, 0.6, px, 0.82, mz - 0.95, '#8f949a', 18, 0.5);
    b.ring(0.5, 0.5, 0.035, px, 1.12, mz - 0.95, '#b4b9be', 20);
    b.cylinder(0.47, 0.04, px, 1.06, mz - 0.95, i === 1 ? '#c89a3a' : '#e4dcc6', 18);
    glow.box(0.6, 0.12, 0.3, px, 0.14, mz - 0.82, '#ff8a3a');
  }
  // On the table: steel plates in a stack, a drum of milk with its ladle, tumblers.
  b.surface = Surf.None;
  for (let i = 0; i < 6; i++) b.cylinder(0.15, 0.012, mx + 0.9, 0.82 + i * 0.014, mz + 1.3, '#c4c9ce', 16);
  for (let i = 0; i < 6; i++) b.cylinder(0.035, 0.1, mx + 1.4 + (i % 3) * 0.1, 0.86, mz + 1.2 + Math.floor(i / 3) * 0.12, '#c4c9ce', 10);
  b.cylinder(0.24, 0.5, mx - 2.1, 1.06, mz + 1.3, '#b4b9be', 18);
  b.cylinder(0.22, 0.02, mx - 2.1, 1.31, mz + 1.3, '#f4f0e6', 18);
  b.surface = Surf.Generic;
  // Sacks and firewood by the poles.
  for (let i = 0; i < 6; i++) b.ellipsoid(0.34, 0.2, 0.24, mx + 2.3 + (i % 3) * 0.42, 0.18 + Math.floor(i / 3) * 0.3, mz - 0.6, i % 2 ? '#b8a27a' : '#a8926a', 10);
  b.surface = Surf.Wood;
  for (let i = 0; i < 12; i++) b.cylinder(0.055, 0.9, mx - 3.9 + (i % 4) * 0.12, 0.07 + Math.floor(i / 4) * 0.11, mz + 0.6, i % 2 ? '#6a4a2e' : '#7a5838', 7);
  b.surface = Surf.Generic;
  if (dark) k.lamp(mx, 2.0, mz + 0.6, '#ffb866', 20);

  // The notice board, by the mess.
  noticeBoard(b, rng, 5.0, -8.2, -0.12);
  k.sign({ title: 'CAMP WORK', sub: 'Take a job. Everyone eats.', bg: '#f0ece0', fg: '#3a2a1e', w: 1.3, h: 0.3, x: 5.0 - Math.sin(0.12) * 0.04, y: 2.16, z: -8.16, ry: -0.12 });
  for (const s of [-0.6, 0.6]) b.box(0.05, 0.4, 0.05, 5.0 + Math.cos(0.12) * s, 2.14, -8.2 + Math.sin(0.12) * s - 0.03, '#3a2a1e');

  // Water: the tank on its stand, jerrycans in line below the tap.
  b.surface = Surf.Concrete;
  b.box(2.4, 0.5, 2.4, 15.6, 0.25, -8.4, '#8a867a');
  b.surface = Surf.None;
  b.cylinder(1.0, 1.7, 15.6, 1.35, -8.4, '#22262c', 24);
  for (const y of [0.75, 1.2, 1.65, 2.05]) b.ring(1.0, 1.0, 0.035, 15.6, y, -8.4, '#2c3138', 24);
  b.cylinder(0.3, 0.14, 15.6, 2.26, -8.4, '#2c3138', 14);
  b.surface = Surf.Generic;
  for (let i = 0; i < 6; i++) b.rbox(0.3, 0.42, 0.2, 13.9 - i * 0.42, 0.21, -7.4 + (i % 2) * 0.05, ['#2f68a8', '#d8c23a', '#3a7a4a', '#c8c4ba', '#2f68a8', '#a8342a'][i]!, 0.04, 2, 0, i * 0.3);
  // Washing between two tents.
  laundry(b, rng, -13, -8.7, 1.95, 4.2, true);
  for (const x of [-13.05, -8.75]) b.cylinder(0.04, 2.1, x, 1.05, -8.7, '#6a5c44', 7);
  armyTruck(b, 21, -5.6, 6.2, 2);
  for (const [x, z, ry] of [[-1.6, -9.5, 0.7], [-3.6, -8.3, 2.3], [7.6, -7.7, 2.9]] as const) plasticChair(b, x, z, ry, '#d8d4c8');
  if (dark) k.fire(-2.6, -9.6);

  // Poles with a cable of bulbs from one to the next.
  const poles: Array<[number, number]> = [[-9, -9.2], [-0.9, -11.6], [6.4, -8.6], [13.6, -9], [19.6, -8]];
  b.surface = Surf.Wood;
  for (const [x, z] of poles) b.cylinder(0.055, 3.6, x, 1.8, z, '#6a5c44', 8);
  b.surface = Surf.Generic;
  for (let i = 0; i + 1 < poles.length; i++) {
    const [ax, az] = poles[i]!;
    const [bx, bz] = poles[i + 1]!;
    const n = 9;
    const pts: Array<[number, number, number]> = [];
    for (let q = 0; q <= n; q++) {
      const u = q / n;
      const y = 3.5 - 0.6 * Math.sin(u * Math.PI);
      const p: [number, number, number] = [ax + (bx - ax) * u, y, az + (bz - az) * u];
      pts.push(p);
      if (!q || q === n) continue;
      if (dark) {
        glow.ellipsoid(0.05, 0.065, 0.05, p[0], y - 0.08, p[2], '#ffd58a', 8);
        if (q % 2) k.halo(p[0], y - 0.08, p[2], 0.45, '#ffb860');
      } else b.ellipsoid(0.05, 0.065, 0.05, p[0], y - 0.08, p[2], '#e8dcc0', 8);
    }
    b.tube(pts, 0.012, '#1c1c1e', 0, 3);
  }

  // The people: children queueing for milk, the cook, a guard in the tower, others about the yard.
  const crowd = new CrowdBuilder();
  const stand = (look: Look, x: number, z: number, yaw: number, seed: number, mode: CrowdMode = CrowdMode.Idle, range = 0): void => {
    crowd.add(new Figure(look, mat, undefined, 'crowd'), x, z, yaw, { mode, seed, range, speed: 0.9 });
  };
  const qz = mz + 2.25;
  for (let i = 0; i < 4; i++) stand(KID[i]!, mx - 2.15 - i * 0.62, qz + (i % 2) * 0.12, i ? Math.PI / 2 - 0.15 : Math.PI, 0.13 + i * 0.21);
  stand({ ...(LOOKS.auntie as Look) }, mx - 2.05, mz + 0.55, 0.05, 0.4);
  stand(passerbyLook(new Rng(5), true), mx + 0.3, mz - 0.1, Math.PI, 0.62);
  stand(LOOKS.guard as Look, IN_GATE + 1.9, IN_Z + 2.2, 0.5, 0.2);
  if (dark) {
    stand(passerbyLook(new Rng(12), true), -3.7, -10.1, 1.3, 0.35);
    stand(passerbyLook(new Rng(31), true), -1.9, -10.7, -0.6, 0.75);
  }
  if (!low) {
    stand(passerbyLook(new Rng(8), true), 13.2, -6.5, -2.7, 0.55);
    stand(passerbyLook(new Rng(21), true), -10.6, -13.8, 0.2, 0.3, CrowdMode.Walk, 3.5);
    stand(passerbyLook(new Rng(44), true), 17, -7, -1.2, 0.8);
  }
  add.push(crowdMesh(crowd.build()));
  const guard = new CrowdBuilder();
  guard.add(new Figure(LOOKS.guard as Look, mat, undefined, 'crowd'), right + 3.2, IN_Z + 1.9, Math.PI - 0.3, { mode: CrowdMode.Idle, seed: 0.7 });
  const up = crowdMesh(guard.build());
  up.position.y = TOWER_Y + 0.08;
  add.push(up);
  // Outside the wire they still stand and wait; after the last night, none of them does.
  if (over) add.push(alongTheWire(mat, new Rng(77), low ? 10 : 18, IN_GATE - 24, IN_GATE + 24, IN_Z, -1));
  else {
    const dead = new CrowdBuilder();
    atTheWire(dead, mat, new Rng(77), low ? 18 : 40, IN_GATE, IN_Z, -1, 3, 24);
    const beyond = crowdMesh(dead.build());
    beyond.castShadow = false;
    add.push(beyond);
  }
  return { add, smoke: new CampSmoke([[mx - 1.7, 2.9, mz - 1], [mx, 3.3, mz - 1], [mx + 1.7, 2.9, mz - 1]], dark) };
}

/** Wood smoke from the mess stoves, drifting off over the tents. */
export class CampSmoke {
  private readonly cloud: ParticleCloud;
  private static readonly PER = 9;

  constructor(private readonly from: ReadonlyArray<readonly [number, number, number]>, private readonly dark: boolean) {
    this.cloud = new ParticleCloud(from.length * CampSmoke.PER, true);
  }

  get points(): THREE.Points {
    return this.cloud.points;
  }

  update(t: number, camera: THREE.PerspectiveCamera, height: number): void {
    const n = CampSmoke.PER;
    for (const [j, [x, y, z]] of this.from.entries()) for (let i = 0; i < n; i++) {
      const u = (t * 0.075 + i / n + j * 0.37) % 1;
      const seed = i * 2.4 + j * 1.7;
      this.cloud.set(j * n + i, x + u * 2.6 + Math.sin(seed + u * 3) * 0.3 * (0.3 + u), y + u * 4.4, z - u * 1.2 + Math.cos(seed * 1.3) * 0.25, this.dark ? '#3c3a44' : '#cfc6bc', 0.7 + u * 2.6, (this.dark ? 0.2 : 0.22) * Math.min(1, u * 6) * (1 - u));
    }
    this.cloud.commit(camera, height);
  }

  dispose(): void {
    this.cloud.dispose();
  }
}
