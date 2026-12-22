import * as THREE from 'three';
import { Rng } from '../core/rng';
import { CAMP_BACK_TENT_Y } from '../systems/foot';
import type { HaloLayer } from './atmosphere';
import { sandbags, type PropKit } from './footProps';
import { GeoBuilder } from './geo';
import { passerbyLook } from './props';
import { Figure, sexOf } from './rig';
import { laundry, noticeBoard, plasticChair } from './society';
import type { Stain, Trail } from './stains';
import type { Stance } from './stances';
import { Surf } from './surfaces';

/** The camp on foot: the lane and what stands along it, the masts and lamps of the yard, and the people who live there. */

type P3 = [number, number, number];

/** What lies flat on the ground of a level, drawn in one go over the floor (see stains.ts). */
export interface Marks {
  stains: Stain[];
  trails: Trail[];
}

function strut(b: GeoBuilder, a: P3, c: P3, r: number, colour: string): void {
  b.tube([a, c], r, colour, 0, 5);
}

/** A cable of bulbs hung between posts, sagging from one to the next. */
function bulbLine(b: GeoBuilder, glow: GeoBuilder, halos: HaloLayer, posts: ReadonlyArray<readonly [number, number]>, y: number, sag: number): void {
  b.surface = Surf.Wood;
  for (const [x, z] of posts) b.cylinder(0.05, y + 0.12, x, (y + 0.12) / 2, z, '#8a7a52', 9);
  b.surface = Surf.None;
  for (let i = 0; i + 1 < posts.length; i++) {
    const [ax, az] = posts[i]!;
    const [bx, bz] = posts[i + 1]!;
    const n = 7;
    const pts: P3[] = [];
    for (let q = 0; q <= n; q++) {
      const u = q / n;
      const p: P3 = [ax + (bx - ax) * u, y - sag * 4 * u * (1 - u), az + (bz - az) * u];
      pts.push(p);
      if (!q || q === n) continue;
      b.cylinder(0.02, 0.05, p[0], p[1] - 0.03, p[2], '#1c1c1e', 7);
      glow.ellipsoid(0.042, 0.055, 0.042, p[0], p[1] - 0.1, p[2], q % 3 ? '#ffd890' : '#ffc070', 10);
      halos.add(p[0], p[1] - 0.1, p[2], 0.34, '#ffb860');
    }
    b.tube(pts, 0.011, '#1c1c1e', 0, 4);
  }
  b.surface = Surf.Generic;
}

/** A lattice radio mast: four legs leaning in, rings and crossed braces, aerials and a red lamp at the top. */
export function radioMast(b: GeoBuilder, glow: GeoBuilder, x: number, z: number, h: number): void {
  b.surface = Surf.None;
  const half = (y: number): number => 0.62 - 0.48 * (y / h);
  const corner = (y: number, i: number): P3 => {
    const w = half(y);
    return [x + (i === 0 || i === 3 ? -w : w), y, z + (i < 2 ? -w : w)];
  };
  const steps = 8;
  for (let i = 0; i < 4; i++) strut(b, corner(0, i), corner(h, i), 0.045, '#a4a9b0');
  for (let s = 0; s < steps; s++) {
    // The higher, the closer: each bay is as tall as the mast is wide there.
    const y0 = h * (1 - (1 - s / steps) ** 1.25);
    const y1 = h * (1 - (1 - (s + 1) / steps) ** 1.25);
    const paint = s % 2 ? '#c8ccd2' : '#c0503e';
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      strut(b, corner(y1, i), corner(y1, j), 0.02, paint);
      strut(b, corner(y0, i), corner(y1, j), 0.016, paint);
      strut(b, corner(y0, j), corner(y1, i), 0.016, paint);
    }
  }
  b.cylinder(0.025, 2.2, x, h + 1.1, z, '#b8bdc4', 7);
  for (const [y, w] of [[h - 0.5, 1.5], [h - 1.3, 1.1], [h + 0.9, 0.7], [h + 1.4, 0.5]] as const) strut(b, [x - w / 2, y, z], [x + w / 2, y, z], 0.016, '#d8dce2');
  // A dish on one side, and the lamp aircraft see.
  b.add(new THREE.SphereGeometry(0.42, 14, 6, 0, Math.PI * 2, 0, 0.9), '#d4d8dc', x + 0.35, h - 2.4, z + 0.62, -Math.PI / 2 + 0.2, 0, 0);
  glow.ellipsoid(0.09, 0.11, 0.09, x, h + 2.28, z, '#ff2a1a', 10);
  b.surface = Surf.Generic;
}

/** A tall steel pole with a bar of four floodlights at the top, tipped down at the yard. */
export function floodMast(b: GeoBuilder, x: number, z: number, ry: number, h = 7): void {
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const at = (u: number, v: number): [number, number] => [x + u * c + v * s, z - u * s + v * c];
  b.surface = Surf.Concrete;
  b.rbox(0.7, 0.3, 0.7, x, 0.15, z, '#8a867a', 0.04, 1);
  b.surface = Surf.None;
  b.lathe([[0.12, 0], [0.11, 1.2], [0.075, h]], x, 0.25, z, '#6d7278', 1, 14);
  b.box(1.9, 0.08, 0.08, x, h + 0.2, z, '#4a4e54', 0, ry, 0);
  for (let i = 0; i < 4; i++) {
    const [lx, lz] = at(-0.72 + i * 0.48, 0.14);
    b.rbox(0.38, 0.3, 0.16, lx, h + 0.16, lz, '#2c3036', 0.03, 1, 0.5, ry, 0);
    const [gx, gz] = at(-0.72 + i * 0.48, 0.21);
    b.box(0.32, 0.24, 0.02, gx, h + 0.12, gz, '#b9c4cc', 0.5, ry, 0);
  }
  b.rbox(0.26, 0.4, 0.16, ...((p) => [p[0], 1.3, p[1]] as P3)(at(0, 0.17)), '#5a6068', 0.02, 1, 0, ry, 0);
  b.surface = Surf.Generic;
}

/** The lamp over the gate: a post at the pillar, an arm out over the way in, and its shade. Lit at (x, 3.2, z). */
export function gateLamp(b: GeoBuilder, glow: GeoBuilder, x: number, z: number): void {
  b.surface = Surf.None;
  const side = Math.sign(x) || 1;
  b.cylinder(0.05, 3.5, x + side * 0.5, 1.75, z + 0.45, '#4a4e54', 10);
  b.tube([[x + side * 0.5, 3.42, z + 0.45], [x + side * 0.42, 3.66, z + 0.38], [x + side * 0.14, 3.68, z + 0.12], [x, 3.5, z]], 0.026, '#4a4e54', 0, 7);
  b.lathe([[0.05, 0.2], [0.09, 0.16], [0.2, 0.03], [0.205, 0]], x, 3.24, z, '#33503f', 1, 18);
  b.lathe([[0.04, 0.185], [0.085, 0.145], [0.195, 0.02]], x, 3.24, z, '#f2ead2', 1, 18, true);
  glow.ellipsoid(0.075, 0.09, 0.075, x, 3.24, z, '#ffe2b0', 12);
  b.surface = Surf.Generic;
}

/** Ruts, oil, damp ground and standing water in the yard behind the gates, all soft at the edges. */
export function yardMarks(m: Marks, W: number, D: number, seed: number): void {
  const r = new Rng(seed);
  for (let i = 0; i < 9; i++) m.stains.push({ x: r.range(-W / 2 + 2, W / 2 - 2), z: -r.range(3, D - 3), rx: r.range(1.2, 2.8), rz: r.range(0.9, 2), ry: r.range(0, 3), col: i % 2 ? '#4a3c2c' : '#7a664c', a: r.range(0.2, 0.4) });
  for (let i = 0; i < 3; i++) m.stains.push({ x: r.range(-W / 2 + 3, W / 2 - 3), z: -r.range(6, D - 4), rx: r.range(0.5, 1), rz: r.range(0.35, 0.7), ry: r.range(0, 3), col: '#2c2a2c', a: 0.58, water: true });
}

/** Everything along the lane of a camp. The tents, fires, truck and SUV are blockers drawn by kind. */
export function dressCamp(k: PropKit, m: Marks, halos: HaloLayer, W: number, D: number): void {
  const { b, glow: g } = k;
  const ox = -W / 2;
  const rng = new Rng(W * 7 + D);
  // The lane, trodden hard down the middle, with the motor pool's ruts in it and water in the hollows.
  const bend = (y: number): number => Math.sin(y * 0.3) * 0.3;
  const line = (dx: number, y0: number, y1: number): Array<[number, number]> => Array.from({ length: Math.ceil((y1 - y0) / 1.2) + 1 }, (_, i) => {
    const y = Math.min(y1, y0 + i * 1.2);
    return [dx + bend(y), -y];
  });
  m.trails.push({ pts: line(0, -0.5, D - 1), w: 4.6, col: '#4e3f2f', a: 0.55 });
  for (const s of [-1, 1]) m.trails.push({ pts: line(s * 0.8, 0, D - 3), w: 0.5, col: '#33281d', a: 0.6 });
  for (const s of [-1, 1]) for (const y of [10, 15.5, 21]) m.trails.push({ pts: [[bend(y), -y - 0.6], [s * 1.8, -y - 0.2], [s * 3.6, -y], [s * 5, -y]], w: 1.5, col: '#4e3f2f', a: 0.42 });
  for (const [px, py, r] of [[0.9, 7.5, 0.7], [-1.2, 16, 0.9], [0.4, 24.5, 0.6], [-ox - 7, 26, 0.8], [ox + 8.5, 5.5, 0.6]] as const) {
    m.stains.push({ x: px, z: -py, rx: r * 1.7, rz: r * 1.25, ry: py, col: '#3a2e22', a: 0.5 });
    m.stains.push({ x: px, z: -py, rx: r * 1.1, rz: r * 0.7, ry: py, col: '#2a2a2e', a: 0.74, water: true });
  }
  // Grass that survives along the fences, where nobody walks, in tufts.
  for (let i = 0; i < 22; i++) {
    const s = i % 2 ? 1 : -1;
    m.stains.push({ x: s * (W / 2 - 0.4), z: -1 - (i / 22) * (D - 2), rx: 1.5, rz: 1.7, col: '#46522f', a: 0.62 });
  }
  b.surface = Surf.Grass;
  for (let i = 0; i < 60; i++) {
    const s = i % 2 ? 1 : -1;
    const tx = s * (W / 2 - 0.3 - ((i * 37) % 11) * 0.11);
    const tz = -1.5 - ((i * 53) % 97) * ((D - 3) / 97);
    for (let q = 0; q < 4; q++) b.add(new THREE.ConeGeometry(0.018, 0.26 + (q % 3) * 0.08, 4), q % 2 ? '#6a7a3e' : '#56663a', tx + (q - 1.5) * 0.05, 0.14, tz + ((q * 7) % 3 - 1) * 0.05, ((q * 5) % 3 - 1) * 0.3, 0, (1.5 - q) * 0.22);
  }
  // Duckboards at the tent doors, out of the mud.
  b.surface = Surf.Wood;
  for (const x of [4.2, W - 4.2]) for (const y of [10, 15.5, 21]) {
    const s = x < W / 2 ? 1 : -1;
    const dx = ox + x + s * 2.25;
    for (const e of [-0.4, 0.4]) b.box(1.0, 0.04, 0.07, dx, 0.02, -y + e, '#5f4c36');
    for (let q = 0; q < 6; q++) b.box(0.13, 0.03, 1.1, dx + (q - 2.5) * 0.175, 0.055, -y + rng.range(-0.02, 0.02), q % 2 ? '#8a7454' : '#7d6848', 0, rng.range(-0.02, 0.02), 0);
  }
  b.surface = Surf.Generic;
  for (const s of [-1, 1]) {
    const posts: Array<[number, number]> = [];
    for (let y = 4; y <= D - 8; y += 6) posts.push([s * 6.6, -y]);
    bulbLine(b, g, halos, posts, 2.9, 0.22);
  }
  // The radio mast in the far left corner, and the hut at its foot with a light on.
  const mx = ox + 2.4;
  const mz = -(D - 2.4);
  radioMast(b, g, mx, mz, 11.5);
  b.surface = Surf.Metal;
  b.rbox(1.9, 1.95, 1.6, mx + 2.1, 0.98, mz + 0.2, '#66705a', 0.03, 1);
  b.box(2.2, 0.06, 1.95, mx + 2.1, 2.02, mz + 0.2, '#50584a', 0.06);
  b.surface = Surf.None;
  b.box(0.72, 1.65, 0.04, mx + 1.65, 0.85, mz + 1.01, '#46503f');
  b.cylinder(0.02, 0.1, mx + 1.94, 0.86, mz + 1.05, '#b8bcc0', 8);
  b.box(0.6, 0.46, 0.05, mx + 2.55, 1.32, mz + 1.01, '#3a4236');
  g.box(0.5, 0.36, 0.02, mx + 2.55, 1.32, mz + 1.045, '#ffd48a');
  for (const d of [-0.08, 0.08]) b.box(0.02, 0.36, 0.02, mx + 2.55 + d, 1.32, mz + 1.06, '#3a4236');
  b.tube([[mx + 1.3, 1.95, mz], [mx + 0.9, 1.75, mz - 0.05], [mx + 0.4, 2.1, mz - 0.1]], 0.014, '#1c1c1e', 0, 4);
  k.sign({ title: 'RADIO', bg: '#2a3a2e', fg: '#e8e4d0', w: 0.6, h: 0.18, x: mx + 1.65, y: 1.86, z: mz + 1.04 });
  // The notice board by the gate.
  b.surface = Surf.Wood;
  for (const s of [-1, 1]) b.cylinder(0.05, 2.2, -4.5 + s * 0.74, 1.1, -3.2, '#6b5434', 8);
  b.surface = Surf.Generic;
  noticeBoard(b, rng, -4.5, -3.16, 0);
  k.sign({ title: 'CAMP WORK', sub: 'Take a job. Everyone eats.', bg: '#f0ece0', fg: '#3a2a1e', w: 1.3, h: 0.3, x: -4.5, y: 2.18, z: -3.13 });
  // The mess: the big pot on its bricks with the fire under it, sacks, firewood, and the water tank.
  const by = CAMP_BACK_TENT_Y(D);
  const messX = -6;
  const messZ = -(by - 3.2);
  b.surface = Surf.Brick;
  for (const s of [-1, 1]) b.box(0.16, 0.42, 1.0, messX + s * 0.52, 0.21, messZ, '#8a4a32');
  b.box(1.2, 0.42, 0.16, messX, 0.21, messZ - 0.5, '#7e432e');
  b.surface = Surf.None;
  b.lathe([[0.02, 0], [0.4, 0.03], [0.52, 0.14], [0.54, 0.5], [0.5, 0.56], [0.58, 0.58], [0.57, 0.61], [0.48, 0.6], [0.46, 0.5]], messX, 0.42, messZ, '#8f949a', 1, 24);
  b.cylinder(0.47, 0.02, messX, 0.93, messZ, '#d8a83c', 22);
  b.tube([[messX + 0.2, 0.9, messZ], [messX + 0.5, 1.35, messZ + 0.1]], 0.016, '#b8bcc0', 0, 6);
  k.fire.blaze(messX, 0.06, messZ + 0.18, 0.55, 0.3);
  b.surface = Surf.Wood;
  for (let i = 0; i < 5; i++) b.add(new THREE.CylinderGeometry(0.04, 0.045, 0.8, 7), '#5a3a20', messX + (i - 2) * 0.14, 0.06 + (i % 2) * 0.05, messZ + 0.35, Math.PI / 2, 0, (i - 2) * 0.16);
  for (let i = 0; i < 12; i++) b.add(new THREE.CylinderGeometry(0.05, 0.055, 0.7, 7), i % 2 ? '#6a4a2e' : '#7a5838', messX + 1.15 + (i % 4) * 0.115 + (Math.floor(i / 4) % 2) * 0.05, 0.06 + Math.floor(i / 4) * 0.1, messZ - 0.35, Math.PI / 2, 0, 0);
  const tank: P3 = [messX - 3.6, 0, -(by - 2.6)];
  b.surface = Surf.Concrete;
  b.rbox(2.1, 0.36, 2.1, tank[0], 0.18, tank[2], '#8a867a', 0.04, 1);
  b.surface = Surf.None;
  b.lathe([[0.88, 0], [0.9, 0.06], [0.9, 1.45], [0.82, 1.62], [0.4, 1.78], [0.3, 1.8], [0.3, 1.92], [0.02, 1.94]], tank[0], 0.36, tank[2], '#22262c', 1, 28);
  for (const y of [0.75, 1.1, 1.45]) b.ring(0.9, 0.9, 0.03, tank[0], y, tank[2], '#2f353d', 28);
  b.tube([[tank[0] + 0.88, 0.52, tank[2] + 0.1], [tank[0] + 1.1, 0.52, tank[2] + 0.1], [tank[0] + 1.14, 0.42, tank[2] + 0.1]], 0.025, '#b8923a', 0, 7);
  for (let i = 0; i < 4; i++) b.rbox(0.28, 0.4, 0.18, tank[0] + 1.35 + (i % 2) * 0.12, 0.2, tank[2] + 0.35 + i * 0.32, ['#2f68a8', '#d8c23a', '#3a7a4a', '#c8c4ba'][i]!, 0.04, 2, 0, 1.4 + i * 0.3);
  m.stains.push({ x: tank[0] + 1.2, z: tank[2] + 0.4, rx: 1.3, rz: 1, col: '#2e2620', a: 0.55 });
  b.surface = Surf.Generic;
  for (let i = 0; i < 4; i++) plasticChair(b, messX + 2.2 + (i % 2) * 0.75 + rng.range(-0.05, 0.05), -(by - 3.6 - Math.floor(i / 2) * 0.95), (i < 2 ? 0.2 : Math.PI) + rng.range(-0.3, 0.3), i % 2 ? '#d8d4ca' : '#c8552e');
  // Outside the medical tent: folding stretchers, a blanket on one, a drip stand.
  const medX = 9.2;
  for (let i = 0; i < 2; i++) {
    const z = -(by - 0.6 - i * 1.25);
    b.surface = Surf.None;
    for (const s of [-1, 1]) {
      b.add(new THREE.CylinderGeometry(0.02, 0.02, 2.2, 8), '#a8adb2', medX, 0.42, z + s * 0.27, 0, 0, Math.PI / 2);
      for (const e of [-0.75, 0.75]) strut(b, [medX + e, 0.42, z + s * 0.27], [medX + e, 0.02, z + s * 0.27], 0.014, '#7f858b');
    }
    b.surface = Surf.Fabric;
    b.rbox(1.85, 0.035, 0.54, medX, 0.425, z, '#5d6b4c', 0.015, 1);
    b.rbox(0.34, 0.09, 0.42, medX - 0.72, 0.485, z, '#d8d6cc', 0.04, 2);
    if (i) b.rbox(1.15, 0.05, 0.6, medX + 0.26, 0.46, z, '#8a3a34', 0.02, 2);
  }
  b.surface = Surf.None;
  b.cylinder(0.014, 1.7, medX - 1.15, 0.86, -(by - 1.2), '#b8bcc0', 7);
  b.box(0.3, 0.014, 0.014, medX - 1.15, 1.7, -(by - 1.2), '#b8bcc0');
  b.rbox(0.11, 0.18, 0.04, medX - 1.05, 1.58, -(by - 1.2), '#dfe8ea', 0.02, 1);
  b.surface = Surf.Generic;
  // Washing lines between the tents, with clothes drying.
  for (const x of [ox + 4.2, ox + W - 4.2]) for (const y of [12.75, 18.25]) {
    laundry(b, rng, x - 1.4, -y, 1.9, 2.8, true);
    for (const e of [-1.42, 1.42]) b.cylinder(0.035, 2.0, x + e, 1.0, -y, '#6a5c44', 7);
  }
  // Sandbags stacked at the tent corners.
  for (let i = 0; i < 6; i++) sandbags(b, ox + (i % 2 ? W - 6.4 : 6.4), -(8 + i * 3), 0.42, 0.3, 2, i * 7);
}

interface Person {
  fig: Figure;
  yaw: number;
  seed: number;
  stance: Stance;
}

/** People of the camp with full bodies: they breathe, shift their weight, look about, and turn their heads to whoever comes close. */
export class CampPeople {
  readonly group = new THREE.Group();
  private readonly all: Person[] = [];

  get count(): number {
    return this.all.length;
  }

  add(mat: THREE.Material, x: number, z: number, seed: number): void {
    const rng = new Rng(seed * 131 + 11);
    const look = passerbyLook(rng, true);
    const fig = new Figure(look, mat);
    fig.root.position.set(x, 0, z);
    // Facing the lane and the fires, more or less.
    const yaw = Math.atan2(-x, rng.range(-3, 3)) + rng.range(-0.5, 0.5);
    fig.root.rotation.y = yaw;
    const stances: Stance[] = sexOf(look) === 'm' ? ['fold', 'none', 'hips', 'clasp'] : ['clasp', 'fold', 'none', 'clasp'];
    this.group.add(fig.root);
    this.all.push({ fig, yaw, seed: rng.range(0, 20), stance: stances[this.all.length % 4]! });
  }

  /** Raj is at (px, pz) in the scene. */
  update(time: number, dt: number, px: number, pz: number): void {
    for (const p of this.all) {
      const { fig, seed } = p;
      const at = fig.root.position;
      const near = Math.hypot(px - at.x, pz - at.z);
      fig.pose({ phase: seed, stride: 0, time: time + seed, lean: 0, tilt: Math.sin(time * 0.31 + seed) * 0.03 });
      fig.stance(p.stance, 1);
      const to = Math.atan2(px - at.x, pz - at.z) - p.yaw;
      const turn = Math.atan2(Math.sin(to), Math.cos(to));
      const look = near < 6 && Math.abs(turn) < 1.7 ? Math.max(-0.95, Math.min(0.95, turn)) : Math.sin(time * 0.23 + seed * 3) * 0.45;
      const had = (fig.root.userData.look as number | undefined) ?? look;
      const now = had + (look - had) * Math.min(1, dt * 3);
      fig.root.userData.look = now;
      fig.head.rotation.y += now * 0.75;
      fig.torso.rotation.y += now * 0.2;
    }
  }

  dispose(): void {
    this.group.traverse((o) => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.dispose());
    this.group.clear();
    this.all.length = 0;
  }
}
