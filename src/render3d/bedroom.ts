/**
 * Raj and Tanvi's bed at 2:47 in the morning: the quilt over the two of them, the lamp, the phone
 * going off on the bedside table, and how people lie, wake, shake somebody and sit up in it. Where
 * everyone is on each line is in blocking.ts.
 */
import * as THREE from 'three';
import { AlertPhone, PHONE } from './alertPhone';
import { BED, PHONE_AT, type Beat, type Hold } from './blocking';
import { GeoBuilder } from './geo';
import type { Figure } from './rig';
import { Surf } from './surfaces';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const smooth = (u: number): number => {
  const k = Math.max(0, Math.min(1, u));
  return k * k * (3 - 2 * k);
};

/** Half the mattress, and how far the quilt hangs over its sides and foot. */
const HALF = 0.93;
const HANG = 0.3;
const HEAD_END = -0.24;
const FOOT_END = 1.33;

/** How high the quilt lies over the two bodies under it, `z` from the shoulders to the feet. */
function lying(x: number, z: number): number {
  const along = [[-0.3, 0.27], [0, 0.32], [0.3, 0.29], [0.75, 0.21], [1.05, 0.3], [1.2, 0.27], [1.33, 0.06]] as const;
  let h = along[along.length - 1]![1] as number;
  for (let i = 1; i < along.length; i++) {
    const [[z0, h0], [z1, h1]] = [along[i - 1]!, along[i]!];
    if (z > z1) continue;
    h = h0 + (h1 - h0) * smooth((z - z0) / (z1 - z0));
    break;
  }
  let y = 0;
  for (const c of [BED.raj, BED.tanvi]) y = Math.max(y, Math.exp(-(((x - c) / 0.3) ** 4)) * h, Math.exp(-(((x - c) / 0.42) ** 2)) * h * 0.72);
  // It sags between them, and never lies quite flat.
  return 0.065 + y + 0.012 * Math.sin(x * 13 + z * 5) * Math.sin(z * 9 - x * 4);
}

/** A cloth over the bed from `z0` to `z1`, hanging over its sides, and over the foot if it reaches it. */
function cloth(z0: number, z1: number, lift: number): THREE.BufferGeometry {
  const [nx, nz] = [44, Math.max(3, Math.round((z1 - z0) * 26))];
  const g = new THREE.PlaneGeometry(1, 1, nx, nz);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const u = (i / nx) * 2 - 1;
    const across = u * (HALF + HANG + lift);
    const along = z0 + (z1 - z0) * (j / nz);
    const over = Math.max(0, Math.abs(across) - HALF);
    const foot = Math.max(0, along - FOOT_END);
    const x = BED.x + Math.sign(across) * (Math.min(HALF, Math.abs(across)) + (over > 0 ? 0.055 + 0.012 * Math.sin(along * 21) + lift : 0));
    const z = Math.min(FOOT_END, along) + (foot > 0 ? 0.055 + 0.012 * Math.sin(across * 19) + lift : 0);
    p.setXYZ(j * (nx + 1) + i, x, BED.top + lift + lying(Math.max(BED.x - HALF, Math.min(BED.x + HALF, x)), z) * (1 - smooth(Math.max(over, foot) / 0.05)) - Math.max(over, foot), z);
  }
  // A plane's rows run from its top edge down: turned so that the outside of the cloth is up.
  g.computeVertexNormals();
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  if (n.getY(Math.floor(nx / 2) + (nx + 1)) < 0) {
    const at = g.index!;
    for (let i = 0; i < at.count; i += 3) {
      const a = at.getX(i);
      at.setX(i, at.getX(i + 1));
      at.setX(i + 1, a);
    }
    g.computeVertexNormals();
  }
  return g;
}

export class Bedroom {
  private readonly over: THREE.Mesh;
  private readonly thrown: THREE.Mesh;
  private readonly shade: THREE.Mesh;
  private readonly phone = new AlertPhone(new THREE.MeshLambertMaterial({ vertexColors: true }), '2:47', 'EMERGENCY|ALERT', 'Stay indoors. Do not go near anyone who is sick. Wait for instructions.');
  private readonly glow = new THREE.PointLight('#a9c8ff', 0, 3.2, 1.3);
  /** The tube on the ceiling, once somebody has found the switch. */
  private readonly tube = new THREE.PointLight('#ffeedd', 0, 12, 1.2);
  private readonly tubeLit: THREE.Mesh;
  private beat: Beat | null = null;

  constructor(scene: THREE.Scene, mat: THREE.Material, glowMat: THREE.Material, private readonly lamp: THREE.PointLight) {
    const quilt = new GeoBuilder();
    quilt.surface = Surf.Fabric;
    quilt.add(cloth(HEAD_END + 0.185, FOOT_END + HANG, 0), '#3a5f86', 0, 0, 0);
    // The sheet folded back over its top edge.
    quilt.add(cloth(HEAD_END, HEAD_END + 0.2, 0.03), '#e4dccb', 0, 0, 0);
    this.over = new THREE.Mesh(quilt.build(), mat);
    const back = new GeoBuilder();
    back.surface = Surf.Fabric;
    back.rbox(1.2, 0.14, 1.0, -2.75, 0.7, 0.9, '#3a5f86', 0.07, 3, 0.03, 0.3, 0.05);
    back.rbox(0.7, 0.16, 0.6, -2.45, 0.74, 1.1, '#3a5f86', 0.08, 3, -0.1, -0.4, 0.1);
    this.thrown = new THREE.Mesh(back.build(), mat);
    const s = new GeoBuilder();
    s.cylinder(0.16, 0.2, -1.35, 0.9, -0.9, '#e8b468', 18, 0.1);
    this.shade = new THREE.Mesh(s.build(), glowMat);
    // The shade by itself, for when it is off.
    const dull = new GeoBuilder();
    dull.cylinder(0.158, 0.198, -1.35, 0.9, -0.9, '#a98f68', 18, 0.099);
    // The little wooden stand the phone charges on, and its lead.
    dull.rbox(0.085, 0.02, 0.07, PHONE_AT[0], PHONE_AT[1] + 0.01, PHONE_AT[2], '#8a5a38', 0.006, 1, 0, 0.72, 0);
    dull.tube([[PHONE_AT[0] - 0.03, PHONE_AT[1] + 0.02, PHONE_AT[2] - 0.04], [PHONE_AT[0] - 0.06, PHONE_AT[1] + 0.012, PHONE_AT[2] - 0.14], [-1.5, PHONE_AT[1] + 0.01, -1.06], [-1.52, 0.3, -1.1]], 0.004, '#e8e6e0', 0.3, 6);
    this.phone.group.position.set(PHONE_AT[0], PHONE_AT[1] + 0.018 + (PHONE.h / 2) * 0.95, PHONE_AT[2]);
    this.phone.group.rotation.set(-0.3, 0.72, 0, 'YXZ');
    this.phone.group.scale.setScalar(1.08);
    this.glow.position.set(-1.62, 0.98, -0.42);
    dull.box(1.3, 0.05, 0.07, 0.4, 2.93, 1.7, '#c9cdd0');
    const t = new GeoBuilder();
    t.box(1.22, 0.035, 0.035, 0.4, 2.89, 1.7, '#fff6e8');
    this.tubeLit = new THREE.Mesh(t.build(), glowMat);
    this.tube.position.set(0.4, 2.7, 1.9);
    scene.add(this.over, this.thrown, this.shade, this.tubeLit, new THREE.Mesh(dull.build(), mat), this.phone.group, this.glow, this.tube);
  }

  /** Sets the room for a beat. */
  set(beat: Beat): void {
    this.beat = beat;
    const inBed = beat.raj?.hold === 'asleep' || beat.raj?.hold === 'waking';
    this.over.visible = inBed;
    this.thrown.visible = !inBed;
    this.shade.visible = !!beat.lamp;
    this.lamp.intensity = beat.lamp ? 7 : 0;
    this.tubeLit.visible = !!beat.tube;
    this.tube.intensity = beat.tube ? 4.5 : 0;
  }

  /** `t`: seconds into the line. */
  update(t: number): void {
    const ring = this.beat?.phone === 'rings';
    // It buzzes in threes, walking a hair round its stand, the screen blinking with it.
    const buzz = ring && (t * 1.15) % 1 < 0.62 ? 1 : 0;
    this.phone.group.position.x = PHONE_AT[0] + buzz * Math.sin(t * 190) * 0.0011;
    this.phone.group.rotation.z = buzz * Math.sin(t * 170) * 0.014;
    this.phone.light(this.beat?.phone ? (ring ? 0.8 + 0.2 * buzz : 0.75) : 0);
    this.glow.intensity = ring ? 0.75 + 0.55 * buzz : this.beat?.phone === 'lit' ? 0.35 : 0;
  }
}

/** Feet under the quilt, where they would only poke through it. `draw` in stage.ts brings them back. */
function tuck(f: Figure): void {
  f.footL.scale.setScalar(0.01);
  f.footR.scale.setScalar(0.01);
}

/** How she shakes him, `t` seconds into the line (-1 to 1): two goes at it, a push and a pull at a time, till he stirs. */
function rock(t: number): number {
  const go = (from: number, to: number): number => smooth((t - from) / 0.12) * (1 - smooth((t - to) / 0.18));
  return Math.sin((t - 0.45) * 12.5) * (go(0.45, 0.98) * 0.8 + go(1.2, 1.72));
}

/**
 * Someone on the bed, over the pose they already have. `face` is their mark's; `t` is seconds into the
 * line; `by` is who lies beside them, already posed: her hand goes to his shoulder wherever that is.
 */
export function holdInBed(f: Figure, hold: Hold, x: number, z: number, face: number, t: number, by?: Figure): void {
  const tall = f.look.height ?? 1;
  const r = f.root;
  if (hold === 'asleep' || hold === 'waking') {
    // On their back, head on the pillow, rolled a little to one side. While she shakes him he rocks;
    // then his eyes come open and he comes up to her.
    const woken = hold === 'waking' ? smooth((t - 1.75) / 0.5) : 0;
    const shaken = hold === 'waking' ? rock(t) * 0.07 : 0;
    r.rotation.set(-Math.PI / 2, face * (1 - woken * 0.8) + shaken, 0);
    r.position.set(x, BED.top + 0.115 * tall - 0.03 * woken, z);
    f.head.rotation.set(-0.22 + woken * 0.3, 0.35 * Math.sign(face) * (1 - woken) - 0.35 * woken, shaken * 1.5);
    // He comes up off the pillow on his elbows.
    f.torso.rotation.set(0.02 + Math.sin(t * 1.4) * 0.012 * (1 - woken) + 0.34 * woken, 0, 0);
    f.legL.rotation.set(0.06, 0, -0.05);
    f.legR.rotation.set(-0.12, 0, 0.05);
    f.shinR.rotation.x = 0.22;
    // Arms and feet under the quilt.
    f.armL.rotation.set(0.2, 0, -0.02);
    f.armR.rotation.set(0.2, 0, 0.02);
    f.foreL.rotation.x = f.foreR.rotation.x = -0.12;
    tuck(f);
    f.setEyes(woken < 0.5);
    return;
  }
  const hip = f.legL.getWorldPosition(new THREE.Vector3()).y - r.position.y;
  if (hold === 'shake') {
    // Up on one hand, legs under the quilt, leaning over to him with the other hand round his shoulder.
    const push = rock(t);
    const eased = smooth((t - 1.95) / 0.7);
    r.position.set(x + 0.2, BED.top + 0.12 - hip, z);
    r.rotation.set(0, 0.28, 0);
    for (const l of [f.legL, f.legR]) l.rotation.set(-1.5, 0, 0);
    for (const s of [f.shinL, f.shinR]) s.rotation.x = 0.06;
    tuck(f);
    f.torso.rotation.set(0.62 - 0.32 * eased + push * 0.022, face + 0.3 - 0.18 * eased, -0.3 + 0.2 * eased);
    f.head.rotation.set(0.24 - 0.12 * eased + push * 0.02, 0.3, 0.06);
    // The arm she leans on, a little bent, the palm flat on the mattress behind her.
    f.handOn('R', { at: V(x - 0.02, BED.top + 0.05, z - 0.08), fingers: V(-0.5, -0.05, 0.8), palm: V(0, -1, 0), pole: V(-0.7, 0.2, -0.8) }, 1, [0.08, 0.12, 0.14]);
    if (!by) return;
    // The near shoulder of the two; the hand lies over its top with the fingers down behind it, and lets go once he is awake.
    const [p, q] = [by.armL, by.armR].map((a) => a.getWorldPosition(new THREE.Vector3())) as [THREE.Vector3, THREE.Vector3];
    const near = p.x < q.x ? p : q;
    const reach = smooth(t / 0.42);
    const hold1 = near.add(V(-0.03, 0.075, 0.015));
    const at = V(x + 0.42, BED.top + 0.34, z + 0.16).lerp(hold1, reach).lerp(V(x + 0.5, BED.top + 0.17, z + 0.26), eased);
    f.handOn('L', { at, fingers: V(1, -0.45 + 0.3 * eased, -0.25 + 0.35 * eased), palm: V(0.3 * (1 - eased), -1, 0), pole: V(0.1, -0.2, 1) }, 1, [0.25 + 0.2 * reach * (1 - eased), 0.42, 0.4]);
    return;
  }
  if (hold === 'sitting') {
    r.position.set(x, BED.top + 0.1 - hip, z);
    r.rotation.set(0, 0.12, 0);
    f.legL.rotation.set(-1.5, 0, 0.03);
    f.legR.rotation.set(-1.95, 0, 0.05);
    f.shinL.rotation.x = 0.08;
    f.shinR.rotation.x = 1.0;
    f.torso.rotation.set(0.12, face, 0);
    f.handOn('L', { at: V(x - 0.24, BED.top + 0.05, z - 0.12), fingers: V(-0.4, 0, 1), palm: V(0, -1, 0), pole: V(-1, 0.2, -0.6) }, 1, [0.1, 0.15, 0.15]);
    return;
  }
  // On the edge of the bed, feet on the floor, elbows on his knees until he looks up.
  r.position.set(x, BED.top + 0.06 - hip, z);
  r.rotation.set(0, face, 0);
  f.legL.rotation.set(-1.12, 0, -0.1);
  f.legR.rotation.set(-1.06, 0, 0.12);
  f.shinL.rotation.x = 1.12;
  f.shinR.rotation.x = 1.18;
  f.torso.rotation.x = 0.26;
  for (const [side, s] of [['L', -1], ['R', 1]] as const) f.hand(side, { at: V(s * 0.17, -0.02, 0.4), fingers: V(-s * 0.3, -0.5, 1), palm: V(-s * 0.2, -1, -0.3), pole: V(s, -0.2, -0.2) }, 1, [0.15, 0.3, 0.35]);
}
