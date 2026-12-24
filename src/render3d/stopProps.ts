/**
 * What the shared sets are given for one stop only, because its words name it (company.ts): Kale's
 * yellow pickup, the pilgrims' bus, a courier van on its side, the road full of the dead.
 */
import * as THREE from 'three';
import { Rng } from '../core/rng';
import { FENCE_Z, LINE_Z, type BeatName } from './blocking';
import { alongTheWire, wire } from './campSet';
import type { SetKit } from './checkpoints';
import type { Extra, PropName } from './company';
import { CrowdBuilder, crowdMesh, CrowdMode, layDown } from './crowd';
import { GeoBuilder } from './geo';
import { pickup } from './heavy';
import { beacon, landing, relay } from './lampStop';
import { deliveryVan, passerbyLook, stBus } from './props';
import { Dog, Figure, figureMaterial, zombieLook } from './rig';
import { bullock } from './storySets';
import { Surf } from './surfaces';

export interface PropKit extends SetKit {
  mat: THREE.Material;
  people: Readonly<Record<string, Extra>>;
  /** Puts something in the scene that is not part of the set's one mesh. */
  add(o: THREE.Object3D): void;
  /** Runs every frame. */
  every(f: (t: number, line: number, beat: string | null) => void): void;
  /** Steam or smoke coming off these places. */
  smoke(from: ReadonlyArray<readonly [number, number, number]>): void;
  /** A fire on the ground, `h` metres tall. */
  blaze(x: number, z: number, h: number): void;
}

/** The side of the camp the last battle comes to: wire, sandbags, drums, and a lamp on every third post. */
function campFence(k: PropKit): void {
  const { b, glow, dark } = k;
  const more: THREE.Object3D[] = [];
  wire(k, more, FENCE_Z, -21, 30, 1);
  for (const o of more) k.add(o);
  b.surface = Surf.Fabric;
  for (let i = 0; i < 42; i++) {
    const [run, row] = [Math.floor(i / 14), i % 14 > 8 ? 1 : 0];
    const x = [-9.5, 3.9, 17.6][run]! + (i % 14 > 8 ? (i % 14) - 8.5 : i % 14) * 0.62;
    b.ellipsoid(0.36, 0.15, 0.23, x, 0.14 + row * 0.25, FENCE_Z - 0.42, (i * 7) % 3 ? '#8a7a58' : '#7a6b4c', 10);
  }
  b.surface = Surf.None;
  for (const [x, c] of [[-0.6, '#3a5a72'], [11.0, '#7a3a2c'], [16.9, '#3a5a72']] as const) {
    b.cylinder(0.29, 0.88, x, 0.44, FENCE_Z - 0.55, c, 18);
    for (const y of [0.3, 0.6, 0.87]) b.ring(0.29, 0.29, 0.02, x, y, FENCE_Z - 0.55, c, 18);
  }
  b.surface = Surf.None;
  for (const x of [-6, 3, 12, 21]) {
    b.cylinder(0.035, 1.3, x, 3.75, FENCE_Z - 0.1, '#5a5e62', 8);
    b.tube([[x, 4.35, FENCE_Z - 0.1], [x, 4.5, FENCE_Z - 0.35], [x, 4.42, FENCE_Z - 0.62]], 0.022, '#5a5e62', 0, 6);
    b.cylinder(0.15, 0.09, x, 4.4, FENCE_Z - 0.66, '#3a4046', 14, 0.05);
    if (!dark) continue;
    glow.ellipsoid(0.07, 0.05, 0.07, x, 4.33, FENCE_Z - 0.66, '#ffe0a0', 10);
    k.halo(x, 4.3, FENCE_Z - 0.68, 1.3, '#ffc070');
  }
  b.surface = Surf.Generic;
  // Three lights for the whole run, from inside, so that faces are seen.
  if (dark) for (const x of [-1, 10, 20.5]) k.lamp(x, 4.0, FENCE_Z - 4.6, '#ffc88a', 32);
}

export const TEMPLE = { x: 5.6, z: -13.2, ry: -0.12, s: 1.12 } as const;

/** A place in the temple's own frame, in the world. */
function atTemple(x: number, z: number): [number, number] {
  const [c, s] = [Math.cos(TEMPLE.ry), Math.sin(TEMPLE.ry)];
  return [TEMPLE.x + TEMPLE.s * (x * c + z * s), TEMPLE.z + TEMPLE.s * (z * c - x * s)];
}

function put(k: PropKit, x: number, z: number, ry: number, build: (b: GeoBuilder, glow: GeoBuilder) => void, y = 0, lean?: THREE.Matrix4): void {
  const [b, glow] = [new GeoBuilder(), new GeoBuilder()];
  b.surface = Surf.None;
  build(b, glow);
  const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
  if (lean) m.multiply(lean);
  const g = b.build();
  k.b.addBuilt(g, m);
  g.dispose();
  if (!glow.partCounts().length) return;
  const l = glow.build();
  k.glow.addBuilt(l, m);
  l.dispose();
}

/** A twenty-litre plastic can, big enough to sit on. */
function jerrycan(b: GeoBuilder, x: number, z: number, ry: number, colour: string): void {
  const [c, s] = [Math.cos(ry), Math.sin(ry)];
  b.surface = Surf.None;
  b.rbox(0.36, 0.4, 0.3, x, 0.2, z, colour, 0.055, 3, 0, ry, 0);
  for (const y of [0.1, 0.2, 0.3]) b.rbox(0.368, 0.022, 0.308, x, y, z, colour, 0.01, 1, 0, ry, 0);
  b.tube([[x - c * 0.09, 0.39, z + s * 0.09], [x - c * 0.07, 0.45, z + s * 0.07], [x + c * 0.05, 0.45, z - s * 0.05], [x + c * 0.07, 0.39, z - s * 0.07]], 0.016, colour, 0.2, 6);
  b.cylinder(0.032, 0.06, x + c * 0.12, 0.425, z - s * 0.12, '#1c1c1e', 12);
  b.surface = Surf.Generic;
}

const CAN = ['#2f5f9a', '#d8b02a', '#e4e0d6', '#a83a2c'] as const;
const BUS_LEN = 9;

/** The state bus: nose along +x, its open door to the camera, or turned by `ry`. */
function bus(k: PropKit, x: number, z: number, ry: number, lit: boolean): void {
  put(k, x, z, ry, (b, glow) => {
    stBus(b, 0, 0, BUS_LEN, 1);
    if (!lit) return;
    // Her lights are on again: the lamps in front, the tail lamps, and the bulbs down the aisle.
    for (const s of [-1, 1]) {
      glow.add(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 14), '#fff6d8', s * 0.95, 1.05, BUS_LEN / 2 + 0.05, Math.PI / 2, 0, 0);
      glow.box(0.2, 0.2, 0.03, s * 0.95, 1.02, -BUS_LEN / 2 - 0.045, '#ff4a30');
      for (let i = 0; i < 6; i++) glow.box(0.02, 0.3, 0.72, s * 1.262, 2.36, -3.45 + i * 0.95, '#8a6a34');
    }
  });
  k.hold(x, z, Math.abs(Math.cos(ry)) * 1.4 + Math.abs(Math.sin(ry)) * 4.6, Math.abs(Math.cos(ry)) * 4.6 + Math.abs(Math.sin(ry)) * 1.4, 'bus');
  if (lit) k.halo(x + Math.sin(ry) * 4.8, 1.05, z + Math.cos(ry) * 4.8, 1.6, '#ffe9b8');
}

/** The road behind the SUV, full of the dead from one verge to the other. */
function horde(k: PropKit): void {
  const rng = new Rng(511);
  const many = GeoBuilder.lowDetail ? 26 : 54;
  const crowd = new CrowdBuilder();
  for (let i = 0; i < many; i++) {
    const u = i / many;
    const kind = i % 7 === 3 ? 'runner' : i % 11 === 5 ? 'brute' : 'walker';
    // Thick at the front and thicker behind, from one verge to the other.
    crowd.add(new Figure(zombieLook(kind, i), k.mat, undefined, 'crowd'), 17 + u ** 1.15 * 30 + rng.range(-0.8, 0.8), rng.range(-8.6, -0.7), -Math.PI / 2 + rng.range(-0.22, 0.22), { mode: CrowdMode.March, seed: rng.next(), speed: 0.55 });
  }
  const m = crowdMesh(crowd.build());
  // Lost in the dark back there, and it would draw every one of them twice.
  m.castShadow = false;
  m.frustumCulled = false;
  k.add(m);
  // They keep coming, and never quite get here while people are talking.
  k.every((t) => (m.position.x = -9 * (1 - Math.exp((-t * 0.55) / 9))));
}

/** The dead between the godowns, a good way off yet, and coming. */
function prowl(k: PropKit): void {
  const rng = new Rng(77);
  const crowd = new CrowdBuilder();
  const from = [[-7.6, -11.2], [-6.4, -10.6], [-4.9, -11.6], [6.9, -11.4], [15.4, -10.4], [16.9, -11.1], [18.6, -10.2], [-19.5, -10.8], [-20.8, -10.0]] as const;
  for (const [i, [x, z]] of from.entries()) crowd.add(new Figure(zombieLook(i % 4 === 2 ? 'runner' : 'walker', i + 3), k.mat, undefined, 'crowd'), x, z, rng.range(-0.35, 0.35) - x * 0.03, { mode: CrowdMode.March, seed: rng.next(), speed: 0.4 });
  const m = crowdMesh(crowd.build());
  m.frustumCulled = false;
  k.add(m);
  k.every((t) => (m.position.z = 2.2 * (1 - Math.exp(-t * 0.05))));
}

/** One of them that had hold of the SUV, on the road behind its back wheel. */
function fallen(k: PropKit): void {
  const m = new THREE.Mesh(layDown([{ fig: new Figure(zombieLook('walker', 5), k.mat, undefined, 'crowd'), x: -8.6, z: -3.0, y: 0.02, yaw: 1.2, seed: 0.3 }]), figureMaterial(k.mat));
  m.receiveShadow = m.castShadow = true;
  k.add(m);
}

/** A wrestler's mace, all silver, laid along the step of the hall with a garland round its neck. */
function mace(k: PropKit): void {
  const { b } = k;
  const [x, y, z] = [2.15, 0.52, -11.72];
  b.surface = Surf.None;
  b.add(new THREE.CylinderGeometry(0.026, 0.03, 0.82, 14).rotateZ(Math.PI / 2), '#c9ced4', x + 0.26, y - 0.06, z, 0, 0.12, 0);
  for (let i = 0; i < 7; i++) b.add(new THREE.TorusGeometry(0.031, 0.006, 6, 14).rotateY(Math.PI / 2), '#8f969c', x + 0.02 + i * 0.09, y - 0.06, z - (0.02 + i * 0.09) * 0.12 + 0.03, 0, 0.12, 0);
  b.ellipsoid(0.17, 0.155, 0.155, x - 0.26, y + 0.06, z + 0.06, '#d6dbe0', 22);
  for (const s of [-1, 0, 1]) b.add(new THREE.TorusGeometry(Math.sqrt(0.158 ** 2 - (s * 0.07) ** 2), 0.007, 6, 26).rotateY(Math.PI / 2), '#a4abb1', x - 0.26 + s * 0.07, y + 0.06, z + 0.06, 0, 0.12, 0);
  b.ellipsoid(0.045, 0.04, 0.04, x - 0.45, y + 0.06, z + 0.082, '#e8c050', 12);
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * Math.PI * 2;
    b.ellipsoid(0.026, 0.026, 0.026, x - 0.06 + Math.sin(i * 2) * 0.012, y - 0.055 + Math.cos(a) * 0.058, z + 0.04 + Math.sin(a) * 0.06, i % 2 ? '#e8941e' : '#f2b632', 8);
  }
  b.surface = Surf.Generic;
  // The moon, enough to see him by.
  if (k.dark) k.lamp(x + 1.5, 2.6, z + 2.6, '#9db8e8', 9);
}

/**
 * The form off the white lorry: a clipboard on a plank table under a lantern, near enough to read.
 * `filled` once the Major has written on the last line of it.
 */
function form(k: PropKit, filled: boolean): void {
  const { b } = k;
  const [x, z] = [-13, 13];
  b.surface = Surf.Wood;
  for (let i = 0; i < 5; i++) b.rbox(1.5, 0.04, 0.17, x, 0.74, z - 0.36 + i * 0.18, i % 2 ? '#7a5a38' : '#86643e', 0.006, 1);
  for (const [dx, dz] of [[-0.66, -0.34], [0.66, -0.34], [-0.66, 0.34], [0.66, 0.34]] as const) b.box(0.07, 0.74, 0.07, x + dx, 0.37, z + dz, '#5a4028');
  b.rbox(0.34, 0.012, 0.47, x, 0.768, z, '#6a4a2a', 0.004, 1);
  b.surface = Surf.None;
  b.rbox(0.13, 0.022, 0.035, x, 0.785, z - 0.21, '#aeb4b8', 0.006, 1);
  b.cylinder(0.006, 0.15, x + 0.215, 0.77, z + 0.06, '#22345a', 8);
  b.add(new THREE.CylinderGeometry(0.0055, 0.0055, 0.15, 8).rotateX(Math.PI / 2), '#22345a', x + 0.23, 0.768, z + 0.05, 0, 0.3, 0);
  b.surface = Surf.Generic;
  k.hold(x, z, 0.8, 0.5, 'table');
  if (typeof document === 'undefined') return;
  const c = document.createElement('canvas');
  [c.width, c.height] = [512, 700];
  const g = c.getContext('2d');
  if (!g) return;
  g.fillStyle = '#f1ede0';
  g.fillRect(0, 0, 512, 700);
  g.fillStyle = '#23262b';
  g.font = '700 30px Inter, Arial, sans-serif';
  g.fillText('OBSERVATION RECORD', 44, 92);
  g.fillRect(44, 108, 424, 4);
  const rows = [['STATION', 'Three'], ['POPULATION', '412'], ['TIME TO FAILURE', filled ? 'NEVER' : '']] as const;
  for (const [i, [label, value]] of rows.entries()) {
    const y = 176 + i * 158;
    g.fillStyle = '#5b5f66';
    g.font = '600 25px Inter, Arial, sans-serif';
    g.fillText(label, 44, y);
    g.fillStyle = '#8d9096';
    g.fillRect(44, y + 92, 424, 3);
    // What the machine did not print: a neat blue hand, and the Major's square one in black.
    const major = i === 2;
    g.fillStyle = major ? '#15171a' : '#2a4a92';
    g.font = major ? '800 84px "Arial Narrow", Arial, sans-serif' : 'italic 500 62px Georgia, serif';
    g.fillText(value, 54, y + 78);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.41).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map }));
  paper.position.set(x, 0.777, z + 0.012);
  paper.receiveShadow = true;
  k.add(paper);
  if (k.dark) k.lamp(x - 0.5, 1.7, z + 0.1, '#ffc27a', 5);
}

export const STOP_PROPS: Record<PropName, (k: PropKit) => void> = {
  pickup: (k) => {
    put(k, 10.9, -3.6, 0.2, (b) => {
      pickup(b, '#e0a81c');
      for (const [x, z, c] of [[-0.45, 1.0, '#2f5f9a'], [0.4, 1.15, '#a83a2c'], [-0.2, 2.0, '#6a6e72']] as const) b.cylinder(0.28, 0.85, x, 1.34, z, c, 18);
    });
    k.hold(10.9, -3.6, 1.2, 2.7, 'pickup');
  },
  cans: (k) => {
    let i = 0;
    for (const p of Object.values(k.people)) if (p.hold === 'sit') jerrycan(k.b, p.at[0], p.at[1], p.face + 0.1, CAN[i++ % CAN.length]!);
    for (const [x, z, ry] of [[5.0, -1.55, 0.4], [6.1, -1.35, -0.3], [6.55, -1.5, 0.1], [8.0, -1.6, 0.6]] as const) jerrycan(k.b, x, z, ry, CAN[i++ % CAN.length]!);
  },
  bus: (k) => bus(k, 13.1, -5.4, Math.PI / 2, false),
  busLit: (k) => bus(k, 13.1, -5.4, Math.PI / 2, true),
  busYard: (k) => bus(k, 14.2, -12.4, 0.5, false),
  pilgrims: (k) => {
    const rng = new Rng(2222);
    const crowd = new CrowdBuilder();
    // On the temple's steps, on the plinth either side of the porch, and spilling into the yard.
    const spots: Array<[number, number, number]> = [];
    // A lane up the middle stays open, to the porch and the bell.
    for (const x of [-0.95, 1.05]) spots.push([x, 2.95, 0.72], [x * 0.96 + 0.04, 3.28, 0.48], [x, 3.64, 0.24]);
    for (const [x, z] of [[-1.72, 1.9], [1.75, 1.7], [1.85, 0.6], [-1.85, 0.7]] as const) spots.push([x, z, 0.72]);
    for (const [x, z] of [[1.8, 3.4], [2.4, 3.6], [-2.6, 3.3], [2.6, 2.8], [-1.9, 3.5], [-1.75, 2.8], [3.1, 3.2], [-3.2, 3.0]] as const) spots.push([x, z, 0]);
    for (const [i, [x, z, y]] of spots.entries()) {
      const [wx, wz] = atTemple(x, z);
      const look = passerbyLook(rng, true);
      look.extras = (look.extras ?? []).filter((e) => e !== 'backpack' && e !== 'satchel');
      crowd.add(new Figure(look, k.mat, undefined, 'crowd'), wx, wz, -0.12 + rng.range(-0.3, 0.3), { mode: CrowdMode.Cheer, seed: (i * 0.381) % 1 }, y * TEMPLE.s);
    }
    k.add(crowdMesh(crowd.build()));
  },
  whiteDog: (k) => {
    // Meenu's: half Sheru's size, all of it wagging.
    const d = new Dog(k.mat, { coat: '#f2ece0', light: '#fffaf0', saddle: '#e2d6c2' });
    d.root.scale.setScalar(0.6);
    d.root.position.set(5.95, 0, -10.2);
    d.root.rotation.y = -0.5;
    k.add(d.root);
    k.every((t) => d.pose(0, 0, t * 1.3 + 2, 0, 1.5, 1));
  },
  /** Hurricane lamps hung on posts, by the lane and by the truck, so nobody is met in the dark. */
  lanterns: (k) => {
    for (const [x, z, dx, dz] of [[-6.3, -7.7, 0.7, -0.6], [16.6, -4.9, 0.5, 1.9]] as const) {
      k.b.surface = Surf.Wood;
      k.b.cylinder(0.06, 2.5, x, 1.25, z, '#6a5c44', 8, 0.045);
      k.b.box(0.5, 0.05, 0.05, x + 0.2, 2.42, z, '#6a5c44');
      k.b.surface = Surf.Metal;
      k.b.lathe([[0.075, 0], [0.085, 0.03], [0.05, 0.05], [0.05, 0.19], [0.08, 0.21], [0.03, 0.27], [0, 0.27]], x + 0.4, 2.08, z, '#8a3a2a', 1, 12);
      k.glow.ellipsoid(0.05, 0.075, 0.05, x + 0.4, 2.2, z, '#ffd9a0', 10);
      k.halo(x + 0.4, 2.2, z, 1.3, '#ffb860', 0.4);
      k.lamp(x + dx, 2.6, z + dz, '#ffc987', 15);
    }
    k.b.surface = Surf.Generic;
  },
  relay,
  fence: (k) => {
    campFence(k);
    // Camp people, further along on both sides.
    const rng = new Rng(909);
    const crowd = new CrowdBuilder();
    for (const [x, z, yaw] of [[25.4, 20.3, 3.3], [26.3, 20.0, 3.4], [28.5, 20.4, 3.2], [-10.4, 20.4, 3.0], [-11.3, 20.0, 2.8], [-13.0, 20.6, 3.0]] as const) {
      crowd.add(new Figure(passerbyLook(rng, true), k.mat, undefined, 'crowd'), x, z, yaw, { mode: CrowdMode.Idle, seed: rng.next() });
    }
    k.add(crowdMesh(crowd.build()));
    // Rathod's folding chair comes with him, and the bullock with Patil kaka.
    const on = (name: BeatName, build: (k: SetKit) => void): void => {
      let here = false;
      k.live((b, glow) => build({ ...k, b, glow }), (o, _t, _line, beat) => (o.visible = here ||= beat === name));
    };
    on('rathod', ({ b }) => {
      const [x, z] = [0.3, LINE_Z + 0.02];
      b.surface = Surf.Fabric;
      b.rbox(0.46, 0.03, 0.42, x, 0.44, z, '#4a5a3a', 0.012, 1, 0, -0.4);
      b.rbox(0.44, 0.3, 0.025, x + 0.085, 0.78, z + 0.2, '#4a5a3a', 0.012, 1, 0, -0.4);
      b.surface = Surf.None;
      const [c, s] = [Math.cos(-0.4), Math.sin(-0.4)];
      const at = (u: number, y: number, w: number): [number, number, number] => [x + u * c + w * s, y, z - u * s + w * c];
      for (const u of [-0.23, 0.23]) {
        b.tube([at(u, 0.012, -0.22), at(u, 0.44, 0.17), at(u, 0.94, 0.24)], 0.013, '#9aa0a6', 0, 8);
        b.tube([at(u, 0.012, 0.24), at(u, 0.44, -0.17)], 0.013, '#9aa0a6', 0, 8);
      }
      b.surface = Surf.Generic;
    });
    // Close to the camera, so his hide is shaded as smoothly as the people are.
    const b = new GeoBuilder();
    bullock({ ...k, b }, 12.5, LINE_Z + 0.35, -2.2);
    const sarja = new THREE.Mesh(b.build(), figureMaterial(k.mat));
    sarja.visible = false;
    k.add(sarja);
    k.every((_t, _line, beat) => (sarja.visible ||= beat === 'patil'));
  },
  tide: (k) => {
    campFence(k);
    const m = alongTheWire(k.mat, new Rng(41), GeoBuilder.lowDetail ? 16 : 34, -9, 15, FENCE_Z, 1);
    k.add(m);
  },
  steam: (k) => k.smoke([[-12.5, 1.1, -4.55], [-13.05, 0.95, -5.2], [-12.4, 1.15, -5.75]]),
  courierVan: (k) => {
    // Over on its left side: its roof to the road, its load doors to the camera's right.
    const over = new THREE.Matrix4().makeTranslation(0, 0.96, 0).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2 - 0.03)).multiply(new THREE.Matrix4().makeTranslation(0, -1.2, 0));
    put(k, -7.4, 3.2, 1.72, (b) => {
      deliveryVan(b, '#e8e4da');
      b.rbox(1.5, 1.42, 0.03, 0, 1.36, 2.405, '#101114', 0.03, 1);
      b.box(1.3, 1.2, 0.02, 0, 1.36, 2.412, '#1a1c20');
      // The leaf now on top is thrown right back over the van; the lower one lies open on the ground.
      b.rbox(0.045, 1.46, 0.74, 0.985, 1.36, 2.06, '#dcd8cd', 0.018, 1);
      b.rbox(0.045, 1.46, 0.74, -0.86, 1.36, 2.8, '#dcd8cd', 0.018, 1);
      for (const y of [0.95, 1.75]) b.rbox(0.03, 0.12, 0.06, -0.83, y, 2.5, '#2a2a2e', 0.01, 1);
    }, 0, over);
    k.hold(-7.4, 3.2, 2.6, 1.3, 'van');
    const { b } = k;
    // Its load across the road: parcels, and one white box with a blue lid that nobody has opened.
    for (const [x, z, w, h, d, ry] of [[-4.35, 2.45, 0.42, 0.3, 0.34, 0.4], [-3.75, 3.35, 0.36, 0.24, 0.3, 1.1], [-4.5, 3.7, 0.5, 0.34, 0.4, -0.3], [-3.4, 2.65, 0.3, 0.2, 0.26, 0.2]] as const) {
      b.rbox(w, h, d, x, h / 2, z, '#a9804e', 0.012, 1, 0, ry, 0);
      b.box(w * 1.004, h * 1.004, 0.05, x, h / 2, z, '#c9a878', 0, ry, 0);
    }
    b.rbox(0.44, 0.3, 0.34, -3.05, 0.15, 3.75, '#eef0ee', 0.03, 2, 0, -0.5, 0);
    b.rbox(0.46, 0.06, 0.36, -3.05, 0.33, 3.75, '#2f6fb0', 0.02, 2, 0, -0.5, 0);
  },
  signalFire: (k) => {
    const [x, z] = [10.6, -7.0];
    k.b.surface = Surf.Wood;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      k.b.tube([[x + Math.cos(a) * 0.72, 0.06, z + Math.sin(a) * 0.72], [x + Math.cos(a) * 0.08, 0.62, z + Math.sin(a) * 0.08]], 0.055, i % 2 ? '#3a2618' : '#241812', 0.05, 6);
    }
    k.b.surface = Surf.Rock;
    for (let i = 0; i < 11; i++) k.b.rock(0.17, x + Math.cos(i * 0.57) * 0.95, 0.05, z + Math.sin(i * 0.57) * 0.95, i % 2 ? '#5a5650' : '#6a655c', 0.7, i);
    k.b.surface = Surf.Generic;
    k.glow.cylinder(0.42, 0.06, x, 0.05, z, '#ff6a1a', 12);
    k.blaze(x, z, 1.9);
  },
  horde,
  prowl,
  fallen,
  mace,
  form: (k) => form(k, false),
  formNever: (k) => form(k, true),
  beacon,
  landing,
};
