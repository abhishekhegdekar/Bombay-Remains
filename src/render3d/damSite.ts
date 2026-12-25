import * as THREE from 'three';
import { Rng } from '../core/rng';
import { DAM } from '../systems/footPlaces';
import type { Step } from '../systems/footTasks';
import { airUniforms, AIR_PARS, setLowHaze } from './air';
import { forest, landPaint, landSheet, mist, ribbon, tintMist, type LandPlan, type TreeSpot } from './country';
import { GeoBuilder } from './geo';
import { valueNoise } from './peaks';
import { stillBody } from './crowdBody';
import { farShape } from './farShape';
import { car, stBus } from './props';
import { zombieLook } from './zombieRig';
import { addSurfaces, Surf } from './surfaces';
import { WaterMaterial } from './water';

/**
 * The dam on the Vaitarna and the country round it, for the level along its top (footPlaces.ts) and for
 * the cut scene once its gates are open. The roadway runs from z 0 to z -depth, as every level does:
 * the lake is on the left of it, level with the parapet nearly, and the gorge on the right, 44 metres
 * down, with the low bridge that the road north goes over.
 */

const smooth = THREE.MathUtils.smoothstep;
const lerp = THREE.MathUtils.lerp;
const C = (hex: string): THREE.Color => new THREE.Color(hex);

/** The middle of the dam along it, the lake's level, and the river bed at the foot of it. */
const MID = -DAM.depth / 2;
const LAKE = -4.4;
const BED = -44;
/** The low bridge: how far down the river, and the top of its roadway. */
export const BRIDGE = { x: 168, y: -41.2 } as const;
/** Where the spillway ends and the river begins, and how far down it is drawn. */
const FOOT_X = 44;
const RUN = 640;
/** The head of a flood gate, just under the bridge that carries the road over it. */
const GATE_TOP = -0.87;

/** The middle of the water: up the lake (x below 0) and down the gorge. */
export function riverZ(x: number): number {
  if (x < 0) return MID + 150 * Math.sin(-x / 430) * smooth(-x, 60, 420);
  return MID + 30 * Math.sin(x / 120) * smooth(x, 70, 260) - 0.28 * Math.max(0, x - 330);
}

/** The bed drops a little all the way down. */
const bedAt = (x: number): number => BED - Math.max(0, x) * 0.012;

const ROWS = [
  { r: 430, h: 74, w: 130, n: 150, seed: 5 },
  { r: 780, h: 140, w: 170, n: 230, seed: 13 },
  { r: 1200, h: 235, w: 210, n: 320, seed: 29 },
  { r: 1700, h: 350, w: 260, n: 430, seed: 47 },
] as const;

/** Half the width of the lake here, with its bays and headlands. */
const lakeHalf = (x: number, z: number): number => 45 + Math.min(270, -x * 0.42) * (0.62 + 0.76 * valueNoise(x / 120, z / 120, 17));

function landAt(x: number, z: number): number {
  const d = Math.abs(z - riverZ(x));
  const r = Math.hypot(x, z - MID);
  let hills = 0;
  for (const o of ROWS) {
    const at = (r - o.r) / o.w;
    if (at < -2.4 || at > 2.4) continue;
    const a = valueNoise(x / o.n + 40, z / o.n, o.seed);
    const b = valueNoise(x / (o.n * 0.36), z / (o.n * 0.36), o.seed + 3);
    // Flat on top and cut by gullies, like every hill of these ranges.
    hills += o.h * smooth(a * 0.78 + b * 0.32, 0.3, 0.68) * Math.exp(-at * at * 1.5) * (0.86 + 0.28 * valueNoise(x / 60, z / 60, o.seed + 8));
  }
  // The gorge: steep rock below, wooded slopes above it.
  const q = Math.max(0, d - 13 - Math.max(0, x) * 0.03);
  const rough = (valueNoise(x / 17, z / 17, 31) - 0.5) * 7 * smooth(q, 2, 16);
  const gorge = bedAt(x) + 44 * smooth(q, 0, 60) + rough + smooth(q, 55, 170) * 34 + hills * smooth(q, 50, 220);
  const s = d - lakeHalf(x, z);
  const lake = LAKE + Math.max(-14, Math.min(12, s * 0.3)) + smooth(s, 14, 150) * 32 + hills * smooth(s, 20, 230) + (valueNoise(x / 23, z / 23, 37) - 0.5) * 4 * smooth(s, 4, 20);
  let h = lerp(lake, gorge, smooth(x, -8, 9));
  // Level ground at both ends of the roadway: where the road comes to it, and round the gate house.
  const pad = (z0: number, z1: number, x0: number, x1: number): number => 1 - smooth(Math.hypot(Math.max(z0 - z, 0, z - z1), Math.max(x0 - x, 0, x - x1)), 1, 15);
  h = lerp(h, -0.35, Math.max(pad(1, 26, -30, 9), pad(-DAM.depth - 20, -DAM.depth - 1, -9, 9)));
  // The road down to the low bridge is cut into the slope on both sides.
  const cut = 1 - smooth(Math.abs(x - BRIDGE.x), 5, 13);
  if (cut > 0 && q < 90) h = lerp(h, BRIDGE.y - 0.25 + Math.max(0, q - 9) * 0.2, cut * smooth(q, 0.5, 5));
  return h;
}

const PAINT = {
  grass: C('#6f9a3f'), lush: C('#4a8038'), wood: C('#35603a'), rock: C('#5d574f'), wet: C('#3f4440'), top: C('#8aa055'), bank: C('#a3713f'), stone: C('#8b867a'), road: C('#6d6a63'),
};

function woods(x: number, z: number): number {
  const d = Math.abs(z - riverZ(x));
  if (x < 6 ? d < lakeHalf(x, z) + 9 : d < 44) return 0;
  // Nothing grows on the roads, or close enough to the dam to stand in the picture.
  if (Math.abs(x - BRIDGE.x) < 12 && d < 120) return 0;
  if (x > -34 && x < 40 && (z > -8 && z < 44 || z < -DAM.depth + 6 && z > -DAM.depth - 34)) return 0;
  const n = valueNoise(x / 92, z / 92, 61) * 0.7 + valueNoise(x / 27, z / 27, 67) * 0.3;
  return smooth(n + 0.18, 0.42, 0.6);
}

function paint(x: number, z: number, h: number, steep: number, out: THREE.Color): void {
  const n = valueNoise(x / 19, z / 19, 71);
  const d = Math.abs(z - riverZ(x));
  out.copy(PAINT.grass).lerp(PAINT.lush, valueNoise(x / 60, z / 60, 73));
  out.lerp(PAINT.wood, 0.8 * woods(x, z));
  out.lerp(PAINT.top, 0.55 * smooth(h, 50, 190));
  // Black rock where it is steep, wet at the bottom of the gorge.
  out.lerp(PAINT.rock, 0.85 * smooth(steep, 0.55, 1));
  if (x > 0) {
    out.lerp(PAINT.wet, 0.7 * (1 - smooth(h - bedAt(x), 3, 16)));
    out.lerp(PAINT.stone, 0.85 * (1 - smooth(d, 11 + x * 0.03, 17 + x * 0.03)));
  } else {
    // The red bank the lake leaves bare when it falls.
    out.lerp(PAINT.bank, 0.9 * (1 - smooth(h - LAKE, 1.6, 4.5)));
  }
  if (Math.abs(x - BRIDGE.x) < 5.5 && d > 15 && d < 110) out.lerp(PAINT.road, 0.8);
  if (x > -30 && x < 10 && z > 0 && z < 9) out.lerp(PAINT.road, 0.85);
  out.multiplyScalar(0.84 + 0.26 * n);
}

const PLAN: LandPlan = {
  at: landAt, paint, woods, rim: 2100, mid: [24, MID],
  steps: (x, z, steep) => 0.7 * smooth(steep, 0.12, 0.3) * (1 - smooth(steep, 0.7, 1)) * smooth(Math.hypot(x, z - MID), 220, 420),
};

/** The spillway's face from the sill under a gate down to the river: across from the roadway, and height. */
const FACE: ReadonlyArray<readonly [number, number]> = [[1.6, -6.1], [4.6, -6.2], [7.4, -7.1], [10.4, -9.6], [14, -13.8], [19, -20.4], [25, -28.4], [31, -36.2], [35.4, -41], [39.4, -42.9], [FOOT_X, -42.4]];

/** The dam itself, in dressed stone: stepped down on the gorge side, with the spillway and its piers in the middle. */
export function damWorks(b: GeoBuilder): void {
  const was = b.surface;
  b.surface = Surf.Rock;
  const [b0, b1] = DAM.bridge;
  const tones = ['#8d887a', '#847f72', '#959080', '#7c786c'];
  // Course over course either side of the spillway, each set back from the one below it.
  for (const [y0, y1] of [[-7, b0], [b1, DAM.depth + 9]] as const) {
    const [len, mid] = [y1 - y0, -(y0 + y1) / 2];
    b.box(10.7, 47, len, 0, -23.6, mid, '#847f72');
    for (let k = 1; k < 17; k++) {
      const out = k * 1.86;
      b.box(out, 47 - k * 2.7, len, 5.35 + out / 2 - 0.02, -47 + (47 - k * 2.7) / 2, mid, tones[k % 4]!);
    }
    // Damp runs down the steps.
    for (let k = 0; k < 7; k++) b.box(0.05, 12 + (k % 3) * 6, 0.7 + (k % 2) * 0.8, 5.38, -9 - (k % 4) * 2, -(y0 + ((k + 0.5) * len) / 7), '#5c6152');
  }
  // The spillway: one smooth face, darker for all the water that has gone over it.
  const [m0, m1] = [-b1, -b0];
  const face = new THREE.BufferGeometry();
  const pos: number[] = [];
  const prof: Array<readonly [number, number]> = [[-6.4, -46], [-6.4, -8.2], [-3, -6.4], ...FACE, [FOOT_X, -47]];
  for (let i = 0; i < prof.length - 1; i++) {
    const [p, q] = [prof[i]!, prof[i + 1]!];
    pos.push(p[0], p[1], m1, q[0], q[1], m0, p[0], p[1], m0, p[0], p[1], m1, q[0], q[1], m1, q[0], q[1], m0);
  }
  face.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  face.computeVertexNormals();
  b.surface = Surf.Concrete;
  b.add(face, '#6d6f68', 0, 0, 0);
  // The piers between the bays, with rounded noses into the lake, and the walls either side of the chute.
  const bays = DAM.gates.map((y) => -y);
  const piers = [bays[0]! - 8, (bays[0]! + bays[1]!) / 2, (bays[1]! + bays[2]!) / 2, bays[2]! + 8];
  piers.forEach((z, i) => {
    const w = i % 3 ? 16 - DAM.bay : 4.6;
    b.box(15, 9.6, w, 1.6, -5.5, z, '#8f8a7d');
    b.add(new THREE.CylinderGeometry(w / 2, w / 2, 9.6, 14), '#8f8a7d', -5.9, -5.5, z);
    // Its tail runs down the face.
    for (let k = 3; k < FACE.length - 1; k++) {
      const [p, q] = [FACE[k]!, FACE[k + 1]!];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      b.box(len + 0.3, 2.2, i % 3 ? 1.2 : 2.4, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 0.7, z + (i === 0 ? 1.1 : i === 3 ? -1.1 : 0), '#7d796d', 0, 0, Math.atan2(q[1] - p[1], q[0] - p[0]));
    }
  });
  // The bridge that carries the roadway over them.
  b.box(10.7, 0.62, b1 - b0 + 0.4, 0, -0.36, (m0 + m1) / 2, '#77746a');
  for (const x of [-4.6, -1.6, 1.6, 4.6]) b.box(0.42, 0.7, b1 - b0, x, -0.98, (m0 + m1) / 2, '#6a675e');
  b.surface = was;
}

/** A flood gate: a curved steel shield with its ribs, its foot at the origin. */
function gateLeaf(b: GeoBuilder): void {
  const w = DAM.bay - 0.2;
  for (let k = 0; k < 6; k++) {
    const y = 0.44 + k * 0.88;
    const lean = (k - 2.5) * 0.055;
    b.box(0.09, 0.9, w, 0.16 - (k - 2.5) ** 2 * 0.024, y, 0, k % 2 ? '#5c6f78' : '#546771', 0, 0, lean);
    b.box(0.22, 0.1, w, 0.28 - (k - 2.5) ** 2 * 0.024, y + 0.4, 0, '#475760');
  }
  for (let i = -3; i <= 3; i++) b.box(0.16, 5.2, 0.12, 0.3, 2.66, (i * w) / 6.4, '#475760');
  b.box(0.12, 0.24, w, 0.1, 0.08, 0, '#2c3234');
}

/** Everything the light and the air of the hour do to what is drawn here. */
export interface SiteAir {
  air: THREE.Color;
  sky: THREE.Color;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
}

/** What has happened on the dam: each gate 0 shut to 1 open, and whether the siren has called them down to the river. */
export interface SiteState {
  gates: readonly number[];
  siren: boolean;
  /** How far the river has gone down again since, 0 to 1. */
  ebb?: number;
}

/** The same, read off a mission: every crank in it opens the next gate, as far as it has been turned. */
export function damState(tasks: { steps: readonly Step[]; i: number; k: readonly number[]; lure: { t: number } }, out: { gates: number[]; siren: boolean }): SiteState {
  let n = 0;
  tasks.steps.forEach((s, i) => {
    if (s.kind !== 'work' || s.prop !== 'crank') return;
    s.at.forEach((_, j) => {
      out.gates[n++] = i < tasks.i ? 1 : i === tasks.i ? (tasks.k[j] ?? 0) : 0;
    });
  });
  while (n < out.gates.length) out.gates[n++] = 0;
  out.siren = tasks.lure.t > 0;
  return out;
}

/**
 * The far country with the lake, the gates that lift, the water that comes, and the dead below.
 * `update` is all it needs once a frame, before the scene is drawn.
 */
export class DamSite {
  readonly group = new THREE.Group();
  private readonly clock = { value: 0 };
  private readonly sunUp = { value: 0.6 };
  private readonly mist: THREE.Mesh;
  private readonly lake = new WaterMaterial();
  private readonly gates: THREE.Mesh[] = [];
  private readonly flood: Flood;
  private readonly adrift: Array<{ m: THREE.Mesh; swept: number }> = [];
  readonly horde: Horde;
  private readonly plain = new THREE.MeshLambertMaterial({ vertexColors: true });

  /** `fine`: not Low graphics. `mat`: what the stone work is drawn in. */
  constructor(fine: boolean, mat: THREE.Material, dead = fine ? 150 : 70) {
    const land = new THREE.Mesh(fine ? landSheet(PLAN, 112, 200) : landSheet(PLAN, 76, 128), landPaint());
    land.userData.backdrop = land.userData.ownsMaterial = true;
    this.group.add(land);
    this.lake.uniforms.uCalm!.value = 0.75;
    const line: Array<[number, number]> = [];
    for (let x = -5.2; x > -1500; x -= x > -60 ? 9 : 34) line.push([x, riverZ(x)]);
    const lake = new THREE.Mesh(lakeSheet(line), this.lake);
    const bed: Array<[number, number]> = [];
    for (let x = FOOT_X - 4; x < RUN; x += 9) bed.push([x, riverZ(x)]);
    const stream = new THREE.Mesh(ribbon(bed, 4.2, (x) => bedAt(x) + 0.35, '#4f7a70'), this.lake);
    for (const m of [lake, stream]) {
      m.userData.backdrop = true;
      this.group.add(m);
    }
    lake.userData.ownsMaterial = true;

    const b = new GeoBuilder();
    damWorks(b);
    const works = new THREE.Mesh(b.build(), mat);
    works.receiveShadow = true;
    works.userData.backdrop = true;
    this.group.add(works);
    const leaf = new GeoBuilder();
    gateLeaf(leaf);
    const geo = leaf.build();
    for (const y of DAM.gates) {
      const m = new THREE.Mesh(geo, this.plain);
      m.position.set(1.4, GATE_TOP - 5.28, -y);
      m.userData.backdrop = true;
      this.gates.push(m);
      this.group.add(m);
    }
    this.bridge();
    this.stranded();

    const rng = new Rng(6161);
    const spots: TreeSpot[] = [];
    const want = fine ? 4600 : 1500;
    for (let tries = 0; spots.length < want && tries < want * 14; tries++) {
      const a = rng.range(0, Math.PI * 2);
      const r = 40 + 960 * Math.pow(rng.next(), 1.35);
      const [x, z] = [20 + Math.sin(a) * r, MID + Math.cos(a) * r];
      if (rng.next() < woods(x, z)) spots.push([x, z, r]);
    }
    this.group.add(...forest(PLAN, spots, rng, fine ? 190 : 110));
    this.mist = mist(this.clock, this.sunUp, (sheet, q) => {
      // Lying on the lake's far arms, in the gorge, and between the hills.
      for (let x = -190; x > -1100; x -= 90) sheet(x, LAKE + 6 + q.range(0, 5), riverZ(x) + q.range(-60, 60), 110, 90, q.next());
      for (let x = 250; x < 900; x += 60) sheet(x, bedAt(x) + 16 + q.range(0, 16), riverZ(x) + q.range(-14, 14), 74, 46, q.next());
      for (let i = 0; i < 20; i++) {
        const a = q.range(0, Math.PI * 2);
        const r = q.range(320, 980);
        const [x, z] = [Math.sin(a) * r, MID + Math.cos(a) * r];
        sheet(x, Math.min(60, landAt(x, z)) + q.range(6, 16), z, q.range(100, 190), q.range(80, 130), q.next());
      }
    });
    this.group.add(this.mist);
    this.flood = new Flood();
    this.group.add(this.flood.mesh);
    this.horde = new Horde(dead);
    this.group.add(this.horde.mesh);
  }

  /** The low bridge on its many short piers. */
  private bridge(): void {
    const b = new GeoBuilder();
    const [x, y] = [BRIDGE.x, BRIDGE.y];
    const z = riverZ(x);
    b.surface = Surf.Concrete;
    b.box(8, 0.7, 56, x, y - 0.35, z, '#9a958a');
    b.box(8.1, 0.04, 56, x, y + 0.02, z, '#5e5d5a');
    for (let k = -4; k <= 4; k++) b.box(8.6, 4, 1.1, x, y - 2.4, z + k * 6, '#837e73');
    for (const s of [-1, 1]) for (let k = -13; k <= 13; k++) b.box(0.3, 0.7, 0.5, x + s * 3.85, y + 0.35, z + k * 2.1, k % 2 ? '#e6e0d0' : '#3a3a3a');
    for (let k = -12; k <= 12; k++) b.box(0.14, 0.02, 1, x, y + 0.05, z + k * 2.2, '#e8e4d8');
    b.surface = Surf.Generic;
    const m = new THREE.Mesh(b.build(), this.plain);
    m.userData.backdrop = true;
    this.group.add(m);
  }

  /** What was caught on the low bridge the first night: a bus and four cars, each by itself, for the flood to take. */
  private stranded(): void {
    const put = (dx: number, dz: number, ry: number, make: (c: GeoBuilder) => void): void => {
      const c = new GeoBuilder();
      make(c);
      const m = new THREE.Mesh(c.build(), this.plain);
      m.position.set(BRIDGE.x + dx, BRIDGE.y + 0.04, riverZ(BRIDGE.x) + dz);
      m.rotation.y = ry;
      m.userData.backdrop = true;
      this.adrift.push({ m, swept: 0 });
      this.group.add(m);
    };
    put(-1.9, -11, 0.1, (c) => stBus(c, 0, 0, 10, 1));
    const cars = ['#b8442e', '#d8d4c8', '#2f5a86', '#e0b030'];
    for (const [i, [dx, dz, ry]] of ([[1.8, -3, 0.1], [-1.7, 4, -0.2], [1.6, 12, 0.5], [-1.2, 20, 0]] as const).entries()) put(dx, dz, ry, (c) => car(c, 0, 0, cars[i]!));
  }

  /** Off the bridge one after the other as the water lifts them, and away down the river, turning. */
  private carry(t: number, dt: number): void {
    this.adrift.forEach((o, i) => {
      const { m } = o;
      if (o.swept === 0 && this.flood.surge > BRIDGE.x - FOOT_X + 12 + i * 5) o.swept = 0.001;
      if (o.swept === 0 || !m.visible) return;
      o.swept += dt;
      const go = Math.min(1, o.swept * 0.7);
      m.position.x += dt * 13 * go;
      const deep = bedAt(m.position.x) + (i ? 6.1 : 5.5) - Math.max(0, o.swept - 5) * 0.7;
      m.position.y += (deep + Math.sin(t * 1.7 + i * 2) * 0.4 - m.position.y) * Math.min(1, dt * 1.6 * go);
      m.position.z += (riverZ(m.position.x) + (i - 2) * 3 - m.position.z) * Math.min(1, dt * 0.7);
      m.rotation.y += dt * (i % 2 ? -0.7 : 0.55) * go;
      m.rotation.z = Math.sin(t * 1.1 + i) * 0.3 * go + go * (i % 2 ? 0.24 : -0.3);
      m.rotation.x = Math.sin(t * 0.9 + i * 3) * 0.18 * go;
      m.visible = o.swept < 13;
    });
  }

  /** Straight to the moment when two gates are open, the siren has called them all down, and they stand in the first water: where the cut scene begins. */
  gather(at: SiteAir, gates: readonly number[]): void {
    this.horde.gather();
    this.flood.skip(30, gates, at);
  }

  /** Straight to when it is all over: the bridge washed clean. */
  clear(): void {
    this.horde.mesh.visible = false;
    for (const o of this.adrift) o.m.visible = false;
  }

  update(t: number, dt: number, at: SiteAir, s: SiteState): void {
    setLowHaze(-34, 0.34);
    this.clock.value = t;
    this.lake.sync(t, at.sky, at.sun, at.hemi);
    tintMist(this.mist, at.air, 0.3);
    // (The leaves of a gate draw up over one another, under the roadway.)
    this.gates.forEach((m, i) => {
      m.scale.y = 1 - 0.86 * (s.gates[i] ?? 0);
      m.position.y = GATE_TOP - 5.28 * m.scale.y;
    });
    this.flood.update(t, dt, s.gates, at, s.ebb ?? 0);
    if (this.horde.mesh.visible) this.horde.update(t, dt, s.siren, this.flood.surge);
    this.carry(t, dt);
  }

  dispose(): void {
    const mats = new Set<THREE.Material>([this.plain, this.lake]);
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      if ((m as THREE.InstancedMesh).isInstancedMesh) (m as THREE.InstancedMesh).dispose();
      if (m.userData.ownsMaterial) mats.add(m.material as THREE.Material);
    });
    for (const m of mats) m.dispose();
    this.group.removeFromParent();
  }
}

/** The lake: out to its shores and a little under them, with each corner's way to the shore for the water's colour. */
function lakeSheet(line: ReadonlyArray<readonly [number, number]>): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const shore: number[] = [];
  const c = C('#3f7f8c');
  const COLS = 12;
  const at = (i: number, k: number): [number, number, number] => {
    const [x, z0] = line[i]!;
    const half = Math.min(420, 60 + -x * 0.62);
    const z = z0 + ((k / COLS) * 2 - 1) * half;
    return [x, z, Math.max(3.2, (lakeHalf(x, z) - Math.abs(z - z0)) * 0.5)];
  };
  for (let i = 0; i < line.length - 1; i++) for (let k = 0; k < COLS; k++) {
    const [a, b, p, q] = [at(i, k), at(i, k + 1), at(i + 1, k), at(i + 1, k + 1)];
    for (const v of [a, p, b, b, p, q]) {
      pos.push(v[0], LAKE, v[1]);
      col.push(c.r, c.g, c.b);
      shore.push(v[2] > 60 ? 99 : v[2] + 31);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('shoreDist', new THREE.Float32BufferAttribute(shore, 1));
  g.computeVertexNormals();
  return g;
}

/**
 * The water that comes out: down the spillway's face under each gate as it lifts, away down the gorge
 * with a wall of foam in front, and the spray that stands over the foot of it. One mesh, one draw.
 *
 * aRun: metres from the gate or along the river, -1 to 1 across, half its width, and what it is
 * (0 to 2 the three chutes, 3 the river, 4 to 6 spray under each gate).
 */
class Flood {
  readonly mesh: THREE.Mesh;
  /** Metres the first water has run from the foot of the spillway, and the great one after it once the last gate is up (0 before they come). */
  front = 0;
  surge = 0;
  private readonly runs = [0, 0, 0];
  private readonly u = {
    uTime: { value: 0 }, uRuns: { value: new THREE.Vector3() }, uOpen: { value: new THREE.Vector3() }, uFront: { value: 0 }, uRise: { value: 0 }, uSurge: { value: 0 }, uHigh: { value: 0 }, uWave: { value: new THREE.Vector4() }, uCrest: { value: new THREE.Vector4() }, uTone: { value: new THREE.Color() },
  };

  constructor() {
    const pos: number[] = [];
    const run: number[] = [];
    const idx: number[] = [];
    /** How high the ground is under each corner of the river, where it is and where the great wave carries it. */
    const land: number[] = [];
    const vert = (x: number, y: number, z: number, s: number, t: number, w: number, kind: number): number => {
      pos.push(x, y, z);
      if (kind === 3) land.push(landAt(x, z), landAt(x, z + t * w * 0.75));
      else land.push(-999, -999);
      run.push(s, t, w, kind);
      return pos.length / 3 - 1;
    };
    const strip = (rows: number, cols: number, at: (i: number, t: number) => [number, number, number, number, number], kind: number): void => {
      let last: number[] = [];
      for (let i = 0; i < rows; i++) {
        const now: number[] = [];
        for (let k = 0; k <= cols; k++) {
          const t = (k / cols) * 2 - 1;
          const [x, y, z, s, w] = at(i, t);
          now.push(vert(x, y, z, s, t, w, kind));
        }
        for (let k = 0; k < cols && i > 0; k++) idx.push(last[k]!, now[k]!, last[k + 1]!, last[k + 1]!, now[k]!, now[k + 1]!);
        last = now;
      }
    };
    DAM.gates.forEach((y, g) => {
      let s = 0;
      strip(FACE.length, 4, (i, t) => {
        const [px, py] = FACE[i]!;
        const before = FACE[Math.max(0, i - 1)]!;
        if (t === -1) s += Math.hypot(px - before[0], py - before[1]);
        const w = DAM.bay / 2 + (i / FACE.length) * 1.6;
        return [px, py + 0.5 + 0.16 * i, -y + t * w, s, w];
      }, g);
    });
    // Close rows where its front is seen, so that the wall of it breaks smoothly.
    const LINES = 150;
    strip(LINES, 34, (i, t) => {
      const s = i < 104 ? i * 2.2 : 104 * 2.2 + ((i - 104) / (LINES - 1 - 104)) ** 1.5 * (RUN - FOOT_X + 6 - 104 * 2.2);
      const x = FOOT_X - 6 + s;
      const slope = (riverZ(x + 2) - riverZ(x - 2)) / 4;
      const n = Math.hypot(1, slope);
      // As wide as the three bays at first, then wider than the river's bed: the sides of the gorge hold it in, however high it stands.
      const w = lerp(24, 24 + x * 0.045, smooth(s, 4, 60));
      return [x - (slope / n) * t * w, bedAt(x) + 0.4, riverZ(x) + (t * w) / n, s, w];
    }, 3);
    const rng = new Rng(99);
    DAM.gates.forEach((y, g) => {
      for (let i = 0; i < 20; i++) {
        const [x, z, seed] = [FOOT_X - 6 + rng.range(-3, 9), -y + rng.range(-6, 6), rng.next()];
        const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => vert(x, BED + 2, z, a!, b!, seed, 4 + g));
        idx.push(q[0]!, q[1]!, q[2]!, q[0]!, q[2]!, q[3]!);
      }
    });
    // What flies off the great wave and off the first water, all across the front of each (8 and 9).
    for (const kind of [8, 9]) for (let i = 0; i < (kind === 8 ? 64 : 34); i++) {
      const [across, back, seed] = [rng.range(-1, 1), rng.range(-1, 1), rng.next()];
      const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => vert(back, 0, across, a!, b!, seed, kind));
      idx.push(q[0]!, q[1]!, q[2]!, q[0]!, q[2]!, q[3]!);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aRun', new THREE.Float32BufferAttribute(run, 4));
    geo.setAttribute('aLand', new THREE.Float32BufferAttribute(land, 2));
    geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...airUniforms(), ...this.u },
      vertexShader: /* glsl */ `
attribute vec4 aRun; attribute vec2 aLand;
varying float vDeep;
varying vec4 vRun; varying vec3 vW; varying float vAhead; varying float vWall; varying float vBank;
uniform float uTime; uniform vec3 uRuns; uniform vec3 uOpen; uniform float uFront; uniform float uRise; uniform float uSurge; uniform float uHigh; uniform vec4 uWave; uniform vec4 uCrest;
float at3(vec3 v, float k) { return k < 0.5 ? v.x : k < 1.5 ? v.y : v.z; }
void main() {
  vRun = aRun;
  vec3 p = position;
  float kind = aRun.w;
  vAhead = 0.0;
  vWall = 0.0;
  vBank = 0.0;
  vDeep = 99.0;
  if (kind < 2.5) {
    vAhead = at3(uRuns, kind) - aRun.x;
    p.y += 0.12 * sin(aRun.x * 0.9 - uTime * 9.0 + aRun.y * 3.0) * smoothstep(6.0, 22.0, aRun.x);
  } else if (kind < 3.5) {
    // Held back along the sides of the gorge, where it has no waves either: the front of it is bowed.
    float side = abs(aRun.y) * aRun.z;
    float held = smoothstep(7.0, 25.0, side * (1.0 + 0.75 * uHigh));
    vAhead = uFront - aRun.x - 7.0 * held;
    // Deep behind the front, heaped up at it, with standing waves where it runs fast.
    float up = smoothstep(-4.0, 10.0, vAhead);
    p.y += up * uRise * 0.6 + exp(-pow((vAhead - 5.0) / 6.0, 2.0)) * 1.2 * uRise;
    // The great one comes over the top of it as a wall.
    float past = uSurge - aRun.x - 13.0 * held;
    float over = smoothstep(-5.0, 6.0, past) * uHigh;
    p.y += over * 6.2 + exp(-pow((past - 6.0) / 7.0, 2.0)) * (3.2 + 0.9 * sin(aRun.y * aRun.z * 0.27 + uTime * 0.8) + 0.5 * sin(aRun.y * aRun.z * 0.61 - uTime * 1.3)) * uHigh * (1.0 - 0.5 * smoothstep(0.45, 0.95, abs(aRun.y)));
    p.y += up * (0.14 * uRise + 0.6 * over) * (1.0 - 0.9 * held) * (sin(aRun.x * 0.33 - uTime * 2.2 + aRun.y * 2.0) + 0.55 * sin(aRun.x * 0.71 - uTime * 3.4 - aRun.y * 4.0));
    p.z += aRun.y * aRun.z * 0.75 * over;
    // How deep it is, by what counts as shallow in the first water and in the great one.
    vDeep = (p.y - mix(aLand.x, aLand.y, over)) / mix(0.3, 3.2, over);
    vWall = uHigh * exp(-pow((past - 3.0) / 6.0, 2.0));
    vBank = smoothstep(12.0, 24.0, side * (1.0 + 0.75 * over));
  }
  vec4 w = modelMatrix * vec4(p, 1.0);
  vec4 mv = viewMatrix * w;
  if (kind > 7.5) {
    // x along the river from the crest, z across it; uWave and uCrest: where the front is (x, z), how high, how wide.
    vec4 f = kind < 8.5 ? uWave : uCrest;
    float life = fract(aRun.z * 5.1 + uTime * (0.45 + 0.4 * aRun.z));
    vec3 c = vec3(f.x + position.x * 3.0 - 13.0 * smoothstep(0.35, 1.0, abs(position.z)) + life * 4.0, f.z * (0.35 + 0.75 * aRun.z + 0.5 * life - 0.5 * life * life) , position.z * f.w);
    mv = viewMatrix * vec4(c.x, ${(BED + 0.4).toFixed(1)} - 0.012 * c.x + c.y, f.y + c.z, 1.0);
    mv.xy += aRun.xy * (1.6 + 0.34 * f.z * (0.5 + aRun.z)) * (0.6 + 0.9 * life);
    vRun.z = sin(life * 3.14159) * smoothstep(0.5, 3.0, f.z) * 1.35;
  } else if (kind > 3.5) {
    float k = kind - 4.0;
    float life = fract(aRun.z * 7.3 + uTime * (0.11 + 0.07 * aRun.z));
    float on = smoothstep(34.0, 52.0, at3(uRuns, k)) * at3(uOpen, k);
    mv = viewMatrix * (w + vec4(sin(aRun.z * 40.0) * 3.0 + life * 7.0, life * (9.0 + 9.0 * aRun.z) * on, cos(aRun.z * 60.0) * 3.0, 0.0));
    mv.xy += aRun.xy * (3.0 + life * 7.5) * (0.35 + 0.65 * on);
    vRun.z = sin(life * 3.14159) * on;
  }
  vW = (inverse(viewMatrix) * mv).xyz;
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: /* glsl */ `
uniform float uTime; uniform vec3 uTone; uniform float uRise;
uniform vec3 fogColor;
varying float vDeep;
varying vec4 vRun; varying vec3 vW; varying float vAhead; varying float vWall; varying float vBank;
${AIR_PARS}
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float a; vec3 c;
  if (vRun.w > 3.5) {
    float r = length(vRun.xy);
    a = pow(max(0.0, 1.0 - r), 1.6) * vRun.z * 0.5;
    c = vec3(0.93, 0.97, 1.0) * uTone;
  } else {
    if (vAhead < -4.0) discard;
    float across = vRun.y * vRun.z;
    bool chute = vRun.w < 2.5;
    // Long strands down the face, that tear and go white as they gain speed; then churning water.
    float v = chute ? 13.0 : 8.5;
    float s = vRun.x - uTime * v * (chute ? 0.75 + vRun.x * 0.012 : 1.0);
    float broad = n(vec2(across * (chute ? 0.9 : 0.35), s * 0.16));
    float fine = n(vec2(across * (chute ? 3.1 : 1.1) + 7.0, s * 0.42));
    float hair = n(vec2(across * 7.0, s * 1.1 + 3.0));
    float foam = broad * 0.46 + fine * 0.34 + hair * 0.2;
    float rough = chute ? smoothstep(0.0, 34.0, vRun.x) : 1.0 - 0.55 * smoothstep(40.0, 260.0, vRun.x);
    float white = smoothstep(0.62 - rough * 0.34, 0.86 - rough * 0.3, foam);
    white = max(white, max(smoothstep(14.0, 2.0, vAhead), vWall) * (0.6 + 0.6 * foam));
    // Froth where it tears along the rock.
    white = max(white, smoothstep(1.4, 0.3, vDeep) * smoothstep(0.25, 0.6, foam));
    white = max(white, vBank * smoothstep(0.3, 0.62, foam));
    // Lumps and hollows, lit from one side; the wall itself is dark at the foot, where it breaks.
    float relief = broad - n(vec2(across * (chute ? 0.9 : 0.35) + 0.42, s * 0.16 + 0.3));
    float shade = 0.9 + relief * 0.85 + (fine - 0.5) * 0.16;
    if (!chute) shade *= 1.0 - 0.3 * vWall * (1.0 - foam);
    c = shade * mix(mix(vec3(0.24, 0.42, 0.42), vec3(0.42, 0.52, 0.42), chute ? 0.0 : 0.5), vec3(0.95, 0.985, 1.0), white) * uTone;
    // (Torn into the rock at its sides, never a clean line.)
    float edge = (1.0 - abs(vRun.y)) * vRun.z - (chute ? 0.0 : 5.0 * broad);
    a = smoothstep(0.0, chute ? 0.5 : 1.6, edge + (fine - 0.5)) * smoothstep(-2.5 + 2.5 * fine, 1.5, vAhead);
    // Thin where it runs up the rock, and white there.
    if (!chute) a *= smoothstep(0.0, 1.0, vDeep + 1.05 * (broad - 0.5) + 0.5 * (hair - 0.5));
    a *= chute ? 0.97 : smoothstep(0.02, 0.2, uRise) * 0.97;
  }
  if (a < 0.01) discard;
  gl_FragColor = vec4(c, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  float far = smoothstep(120.0, 1500.0, distance(vW, cameraPosition));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, brAir(fogColor, normalize(vW - cameraPosition)), far * 0.85);
}`,
    });
    // (The clock and the fronts are this object's own, not the copies that merging would make.)
    Object.assign(mat.uniforms, this.u);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.userData.backdrop = this.mesh.userData.ownsMaterial = true;
  }

  update(t: number, dt: number, gates: readonly number[], at: SiteAir, ebb = 0): void {
    const u = this.u;
    u.uTime.value = t % 600;
    let sum = 0;
    this.runs.forEach((r, i) => {
      const k = gates[i] ?? 0;
      sum += k;
      // It falls faster and faster down the face, and is gone again if the gate is shut.
      this.runs[i] = k > 0.06 ? Math.min(90, r + dt * (7 + r * 0.55)) : 0;
      u.uRuns.value.setComponent(i, this.runs[i]!);
      u.uOpen.value.setComponent(i, k);
    });
    const down = Math.max(...this.runs) > 58;
    this.front = down ? Math.min(RUN, this.front + dt * 17) : 0;
    u.uFront.value = this.front;
    u.uRise.value += ((down ? Math.min(1, 0.5 + 0.25 * sum) : 0) - u.uRise.value) * Math.min(1, dt * 0.9);
    // With the last gate up the lake comes all at once.
    this.surge = Math.min(...this.runs) > 50 || this.surge > 0 ? Math.min(RUN, this.surge + dt * 19) : 0;
    u.uSurge.value = this.surge;
    u.uHigh.value += ((this.surge > 0 ? 1 : 0) - u.uHigh.value) * Math.min(1, dt * 1.4);
    if (ebb > 0) {
      u.uHigh.value = (1 - ebb) ** 2;
      u.uRise.value = 1 - 0.5 * ebb;
    }
    const crest = (v: THREE.Vector4, run: number, high: number, wide: number): void => {
      const x = Math.min(RUN, FOOT_X - 6 + run);
      v.set(x, riverZ(x), run > 2 && run < RUN - 20 ? high : 0, wide + x * 0.05);
    };
    crest(u.uWave.value, this.surge - 3, 9.5 * u.uHigh.value, 25);
    crest(u.uCrest.value, this.front - 4, 2.6 * u.uRise.value * (1 - u.uHigh.value), 15);
    // Lit flatly, by the sky and by the sun: foam scatters it every way.
    const c = u.uTone.value.copy(at.hemi.color).multiplyScalar(at.hemi.intensity * 0.2);
    c.r += at.sun.color.r * at.sun.intensity * 0.22;
    c.g += at.sun.color.g * at.sun.intensity * 0.22;
    c.b += at.sun.color.b * at.sun.intensity * 0.22;
    this.mesh.visible = this.runs.some((r) => r > 0);
  }

  /** Puts the flood where it would be after this long, for a cut scene that starts in the middle of it. */
  skip(sec: number, gates: readonly number[], at: SiteAir): void {
    for (let k = 0; k < sec * 10; k++) this.update(0, 0.1, gates, at);
  }
}

/** One of the dead as they are seen from up there: the same as those met on the road, arms out before them. */
function deadShape(variant: number): THREE.BufferGeometry {
  const whole = stillBody(zombieLook('walker', variant), (f) => {
    f.armL.rotation.x = -1.2 - (variant % 3) * 0.12;
    f.armR.rotation.x = -1.35 + (variant % 2) * 0.25;
    f.head.rotation.z = variant % 2 ? 0.2 : -0.15;
  }, 'far');
  // They are never nearer than the foot of the dam, some 60 metres down.
  const rough = farShape(whole, 0.08);
  whole.dispose();
  return rough;
}

/** How many different ones there are among them. */
const DEAD_KINDS = 5;

/** The crowd on the low bridge. The siren brings them down on to the river bed, towards it; the flood takes them. */
export class Horde {
  readonly mesh = new THREE.Group();
  private readonly kinds: THREE.InstancedMesh[] = [];
  /** How many the water has not reached. */
  left: number;
  private readonly ones: Array<{ x: number; y: number; z: number; tx: number; tz: number; pace: number; seed: number; swept: number; ry: number }> = [];
  private readonly clock = { value: 0 };
  private readonly at = new THREE.Object3D();
  /** Round all of them, wherever they have got to. */
  private readonly round = new THREE.Sphere();
  private readonly box = new THREE.Box3();

  constructor(n: number) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const clock = this.clock;
    mat.onBeforeCompile = (s) => {
      s.uniforms.uWalk = clock;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWalk;').replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
{
  float seed = fract(sin(float(gl_InstanceID) * 12.9898) * 43758.5453);
  float beat = sin(uWalk * (3.2 + seed) + seed * 40.0);
  float side = sign(transformed.x + 0.0001);
  float leg = smoothstep(0.86, 0.1, transformed.y);
  transformed.z += side * beat * 0.34 * leg;
  transformed.x += beat * 0.05 * smoothstep(0.6, 1.7, transformed.y);
  transformed.z += (0.5 + 0.5 * beat) * 0.07 * smoothstep(0.9, 1.7, transformed.y);
}`);
    };
    mat.customProgramCacheKey = () => 'horde';
    for (let k = 0; k < DEAD_KINDS; k++) {
      const m = new THREE.InstancedMesh(deadShape(k * 3 + 1), mat, Math.ceil((n - k) / DEAD_KINDS));
      m.boundingSphere = this.round;
      m.userData.backdrop = m.userData.ownsMaterial = true;
      this.kinds.push(m);
      this.mesh.add(m);
    }
    const rng = new Rng(733);
    const z0 = riverZ(BRIDGE.x);
    for (let i = 0; i < n; i++) {
      // Most on the bridge, the rest on the roads down to it.
      const far = rng.chance(0.25);
      const z = z0 + (far ? (rng.chance(0.5) ? 1 : -1) * rng.range(30, 62) : rng.range(-27, 27));
      const x = BRIDGE.x + rng.range(-3.3, 3.3);
      const tx = rng.range(FOOT_X + 16, BRIDGE.x - 12);
      this.ones.push({ x, y: 0, z, tx, tz: riverZ(tx) + rng.range(-10, 10), pace: rng.range(1.5, 2.9), seed: rng.next(), swept: 0, ry: rng.range(-3, 3) });
      this.kinds[i % DEAD_KINDS]!.setColorAt(Math.floor(i / DEAD_KINDS), new THREE.Color().setScalar(rng.range(0.75, 1.15)));
    }
    this.left = n;
  }

  /** Straight to where the siren brings them, for a cut scene that begins with them there. */
  gather(): void {
    for (const o of this.ones) [o.x, o.z] = [o.tx, o.tz];
  }

  update(t: number, dt: number, called: boolean, surge: number): void {
    this.clock.value = t;
    this.left = 0;
    const { at } = this;
    this.box.makeEmpty();
    this.ones.forEach((o, i) => {
      if (o.swept === 0 && surge > 0 && o.x < FOOT_X - 6 + surge - 2) o.swept = 0.001;
      if (o.swept > 0) {
        // Off its feet and away, turning over, and under before long.
        o.swept += dt;
        o.x += dt * 15 * Math.min(1, o.swept * 2.2);
        at.position.set(o.x, bedAt(o.x) + 3 + Math.sin(o.swept * 3 + o.seed * 9) * 0.8 - Math.max(0, o.swept - 2.4) * 1.1, lerp(o.z, riverZ(o.x), 0.2));
        at.rotation.set(o.swept * (2 + o.seed * 2), o.ry + o.swept * 1.4, 1.2);
        at.scale.setScalar(o.swept > 6 ? 0 : 1);
      } else {
        this.left++;
        const [dx, dz] = [o.tx - o.x, o.tz - o.z];
        const far = Math.hypot(dx, dz);
        if (called && far > 0.6) {
          o.x += (dx / far) * o.pace * dt;
          o.z += (dz / far) * o.pace * dt;
          o.ry = Math.atan2(dx, dz);
        } else if (called) o.ry = -Math.PI / 2;
        else o.ry += Math.sin(t * 0.3 + o.seed * 20) * dt * 0.2;
        const onBridge = Math.abs(o.x - BRIDGE.x) < 4;
        at.position.set(o.x, onBridge ? Math.max(BRIDGE.y, landAt(o.x, o.z) + 0.1) : Math.max(landAt(o.x, o.z), bedAt(o.x) + 0.2), o.z);
        at.rotation.set(0, o.ry, 0);
        at.scale.setScalar(1);
      }
      this.box.expandByPoint(at.position);
      at.updateMatrix();
      this.kinds[i % DEAD_KINDS]!.setMatrixAt(Math.floor(i / DEAD_KINDS), at.matrix);
    });
    this.box.expandByScalar(2).getBoundingSphere(this.round);
    for (const m of this.kinds) m.instanceMatrix.needsUpdate = true;
  }
}

/** What the stone work is drawn in, where nothing else gives it a material. */
export function stoneMaterial(): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  addSurfaces(m);
  return m;
}
