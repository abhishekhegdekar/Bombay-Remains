import * as THREE from 'three';
import { GeoBuilder } from './geo';
import { GRIP } from './gripData';
import type { Look } from './rig';

/**
 * The driver's own hands in the cockpit view: full-detail hands and forearms closed round a rim
 * (baked by tools/bake-grip.mjs from a real hand's bones), with sleeves or a watch to match the
 * driver. Each hand is locked to its place on the wheel or grip, so it turns with it, and the wrist
 * and forearm follow from the elbow.
 */
export interface Hold {
  /** Middle of the rim or grip under the palm, in the wheel's space. */
  at: THREE.Vector3;
  /** Which way the fingers lead before they curl round it, and which way the palm faces. */
  fingers: THREE.Vector3;
  palm: THREE.Vector3;
}

/** The furthest the wheel turns in the cockpit, in radians. */
export const MAX_TURN = 0.75;

/** The turn that takes the x and y axes to `a` and (as near as it can) `b`. */
export function frameOf(a: THREE.Vector3, b: THREE.Vector3): THREE.Quaternion {
  const x = a.clone().normalize();
  const y = b.clone().addScaledVector(x, -b.dot(x)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
}

/** Where the elbow goes: `a` and `b` are the bone lengths, `pole` the way it should point. */
export function elbowAt(shoulder: THREE.Vector3, wrist: THREE.Vector3, a: number, b: number, pole: THREE.Vector3): THREE.Vector3 {
  const line = wrist.clone().sub(shoulder);
  const d = Math.max(Math.abs(a - b) + 1e-3, Math.min(a + b - 1e-3, line.length()));
  line.normalize();
  const along = (a * a - b * b + d * d) / (2 * d);
  const out = Math.sqrt(Math.max(0, a * a - along * along));
  const side = pole.clone().addScaledVector(line, -pole.dot(line)).normalize();
  return shoulder.clone().addScaledVector(line, along).addScaledVector(side, out);
}

const v3 = (a: readonly number[]): THREE.Vector3 => new THREE.Vector3(a[0], a[1], a[2]);
const bytes = (b64: string): ArrayBuffer => {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out.buffer;
};

const WRIST = v3(GRIP.wrist);
/** From the wrist to the elbow, in the hand's own space. */
const FORE = v3(GRIP.elbow).sub(WRIST);
const FORE_LEN = FORE.length();
const FORE_DIR = FORE.clone().normalize();
const UPPER_LEN = 0.3;
/** How far up the forearm a sleeve ends and a watch sits, metres from the wrist. */
const CUFF = 0.045;
const WATCH = 0.032;

interface Skin {
  pos: Float32Array;
  nor: Float32Array;
  look: Uint8Array;
  index: Uint16Array;
}
let raw: Skin | null = null;
function skin(): Skin {
  if (!raw) {
    raw = {
      pos: Float32Array.from(new Int16Array(bytes(GRIP.mesh.pos)), (x) => x / GRIP.quant),
      nor: Float32Array.from(new Int8Array(bytes(GRIP.mesh.nor)), (x) => x / 127),
      look: new Uint8Array(bytes(GRIP.mesh.look)),
      index: new Uint16Array(bytes(GRIP.mesh.index)),
    };
  }
  return raw;
}

const smooth = (x: number, a: number, b: number): number => THREE.MathUtils.smoothstep(x, a, b);

/** One arm's mesh in the hand's space (the driver's left; the right is mirrored), weighted to forearm and hand. */
function armGeo(look: Look, mirror: boolean): THREE.BufferGeometry {
  const s = skin();
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const wt: number[] = [];
  const idx: number[] = [];
  const base = new THREE.Color(look.skin);
  const warm = base.clone().lerp(new THREE.Color('#b0492f'), 0.3);
  const nail = base.clone().lerp(new THREE.Color('#f3cdbb'), 0.55);
  const c = new THREE.Color();
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const N = s.pos.length / 3;
  const up = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    p.fromArray(s.pos, i * 3);
    up[i] = p.sub(WRIST).dot(FORE_DIR);
  }
  const put = (q: THREE.Vector3, m: THREE.Vector3, k: THREE.Color, hand: number): number => {
    pos.push(q.x, q.y, q.z);
    nor.push(m.x, m.y, m.z);
    col.push(k.r, k.g, k.b);
    wt.push(hand);
    return pos.length / 3 - 1;
  };
  for (let i = 0; i < N; i++) {
    const [hand, , open, na, wa] = s.look.subarray(i * 5, i * 5 + 5) as unknown as [number, number, number, number, number];
    c.copy(base).lerp(warm, wa / 255).lerp(nail, na / 255);
    // Creases go warm and dark, not grey.
    const o = open / 255;
    c.r *= 0.42 + 0.58 * o;
    c.g *= 0.3 + 0.7 * o;
    c.b *= 0.26 + 0.74 * o;
    put(p.fromArray(s.pos, i * 3), n.fromArray(s.nor, i * 3), c, hand / 255);
  }
  const sleeve = !!look.longSleeves;
  for (let t = 0; t < s.index.length; t += 3) {
    const [a, b, d] = [s.index[t]!, s.index[t + 1]!, s.index[t + 2]!];
    // Nothing of the arm deep inside a sleeve.
    if (sleeve && up[a]! > CUFF + 0.02 && up[b]! > CUFF + 0.02 && up[d]! > CUFF + 0.02) continue;
    idx.push(a, b, d);
  }
  if (sleeve) {
    const cloth = new THREE.Color(look.top);
    const map = new Map<number, number>();
    const at = (i: number): number => {
      let q = map.get(i);
      if (q === undefined) {
        const u = Math.max(CUFF, up[i]!);
        p.fromArray(s.pos, i * 3).addScaledVector(FORE_DIR, u - up[i]!);
        n.fromArray(s.nor, i * 3);
        // A turned cuff, then cloth that gathers in soft folds up the arm.
        const cuff = 1 - smooth(u, CUFF + 0.03, CUFF + 0.036);
        const fold = Math.sin(u * 95 + n.x * 2.2 + n.y * 1.4) * (1 - cuff);
        p.addScaledVector(n, 0.007 + cuff * 0.004 + fold * 0.0022 + smooth(u, 0.08, 0.25) * 0.006);
        n.addScaledVector(FORE_DIR, -Math.cos(u * 95 + n.x * 2.2 + n.y * 1.4) * 0.28 * (1 - cuff)).normalize();
        c.copy(cloth).multiplyScalar((cuff > 0.5 ? 1.06 : 0.92 + fold * 0.1) * (u <= CUFF + 0.002 ? 0.6 : 1));
        q = put(p, n, c, 0);
        map.set(i, q);
      }
      return q;
    };
    for (let t = 0; t < s.index.length; t += 3) {
      const [a, b, d] = [s.index[t]!, s.index[t + 1]!, s.index[t + 2]!];
      if (Math.max(up[a]!, up[b]!, up[d]!) > CUFF) idx.push(at(a), at(b), at(d));
    }
  }
  const g = new THREE.BufferGeometry();
  if (mirror) {
    for (let i = 0; i < pos.length; i += 3) {
      pos[i] = -pos[i]!;
      nor[i] = -nor[i]!;
    }
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2]!, idx[i + 1]!];
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  // Bone 0 is the forearm, bone 1 the hand.
  g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(wt.flatMap(() => [0, 1, 0, 0]), 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt.flatMap((h) => [1 - h, h, 0, 0]), 4));
  g.setIndex(idx);
  return g;
}

/** A wrist watch on the forearm, its strap following the arm's own section. */
function watchGeo(): THREE.BufferGeometry {
  const s = skin();
  const back = v3(GRIP.back);
  const u = back.clone().addScaledVector(FORE_DIR, -back.dot(FORE_DIR)).normalize();
  const w = new THREE.Vector3().crossVectors(FORE_DIR, u);
  const mid = WRIST.clone().addScaledVector(FORE_DIR, WATCH);
  // The arm's outline here, by angle round it.
  const SEG = 28;
  const reach = new Float32Array(SEG).fill(0);
  const p = new THREE.Vector3();
  const near: Array<[number, number]> = [];
  for (let i = 0; i < s.pos.length; i += 3) {
    p.fromArray(s.pos, i).sub(mid);
    if (Math.abs(p.dot(FORE_DIR)) < 0.02) near.push([Math.atan2(p.dot(w), p.dot(u)), Math.hypot(p.dot(u), p.dot(w))]);
  }
  for (let k = 0; k < SEG; k++) {
    const a = (k / SEG) * Math.PI * 2;
    let sum = 0;
    let ws = 1e-6;
    for (const [b, r] of near) {
      const d = Math.atan2(Math.sin(a - b), Math.cos(a - b));
      const q = Math.exp(-((d / 0.28) ** 2));
      sum += r * q;
      ws += q;
    }
    reach[k] = sum / ws + 0.0025;
  }
  const b = new GeoBuilder();
  const pos: number[] = [];
  const idx: number[] = [];
  const rows: Array<[number, number]> = [[-0.011, 0], [-0.009, 0.0022], [0.009, 0.0022], [0.011, 0]];
  for (const [along, lift] of rows) {
    for (let k = 0; k <= SEG; k++) {
      const a = (k / SEG) * Math.PI * 2;
      const r = reach[k % SEG]! + lift;
      p.copy(mid).addScaledVector(FORE_DIR, along).addScaledVector(u, Math.cos(a) * r).addScaledVector(w, Math.sin(a) * r);
      pos.push(p.x, p.y, p.z);
    }
  }
  for (let j = 0; j + 1 < rows.length; j++) for (let k = 0; k < SEG; k++) {
    const q = j * (SEG + 1) + k;
    idx.push(q, q + SEG + 1, q + 1, q + 1, q + SEG + 1, q + SEG + 2);
    idx.push(q, q + 1, q + SEG + 1, q + 1, q + SEG + 2, q + SEG + 1);
  }
  const strap = new THREE.BufferGeometry();
  strap.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  strap.setIndex(idx);
  const nor: number[] = [];
  for (let i = 0; i < pos.length; i += 3) {
    p.set(pos[i]!, pos[i + 1]!, pos[i + 2]!).sub(mid);
    p.addScaledVector(FORE_DIR, -p.dot(FORE_DIR)).normalize();
    nor.push(p.x, p.y, p.z);
  }
  strap.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  b.add(strap, '#3b2a20', 0, 0, 0);
  // The case: steel, a pale dial, two hands and the crown.
  const face = new THREE.Matrix4().makeBasis(w, u, new THREE.Vector3().crossVectors(w, u)).setPosition(mid.clone().addScaledVector(u, reach[0]! + 0.003));
  const f = new GeoBuilder();
  f.add(new THREE.CylinderGeometry(0.0165, 0.0175, 0.008, 28), '#b9bec5', 0, 0, 0);
  f.add(new THREE.TorusGeometry(0.0158, 0.0016, 6, 28).rotateX(Math.PI / 2), '#e4e7ea', 0, 0.0042, 0);
  f.add(new THREE.CircleGeometry(0.0145, 24).rotateX(-Math.PI / 2), '#f1eee4', 0, 0.0045, 0);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    f.box(0.0009, 0.0003, i % 3 ? 0.0018 : 0.0032, Math.sin(a) * 0.0122, 0.0049, Math.cos(a) * 0.0122, '#23262b', 0, a, 0);
  }
  f.box(0.0011, 0.0004, 0.0072, 0.0022, 0.0052, -0.0024, '#1a1c20', 0, -0.75, 0);
  f.box(0.0008, 0.0004, 0.0108, -0.0026, 0.0055, -0.0044, '#1a1c20', 0, 0.5, 0);
  f.add(new THREE.CylinderGeometry(0.0022, 0.0022, 0.003, 8).rotateZ(Math.PI / 2), '#b9bec5', 0.0185, 0, 0);
  const g = f.build();
  b.addBuilt(g, face);
  g.dispose();
  return b.build();
}

interface Arm {
  hold: Hold;
  /** Mirrored in x for the right hand. */
  flip: 1 | -1;
  shoulder: THREE.Vector3;
  mesh: THREE.SkinnedMesh;
  fore: THREE.Bone;
  hand: THREE.Bone;
  watch: THREE.Mesh | null;
}

export class DriverArms {
  readonly root = new THREE.Group();
  private readonly arms: Arm[] = [];

  constructor(look: Look, mat: THREE.Material, eye: THREE.Vector3, private readonly wheel: THREE.Object3D, holds: { l: Hold; r: Hold }) {
    const watch = look.extras?.includes('watch') && !look.longSleeves;
    for (const side of [-1, 1] as const) {
      const geo = armGeo(look, side > 0);
      const mesh = new THREE.SkinnedMesh(geo, mat);
      const fore = new THREE.Bone();
      const hand = new THREE.Bone();
      mesh.add(fore, hand);
      const flip = side > 0 ? -1 : 1;
      const undo = new THREE.Matrix4().makeTranslation(-WRIST.x * flip, -WRIST.y, -WRIST.z);
      mesh.bind(new THREE.Skeleton([fore, hand], [undo.clone(), undo.clone()]), new THREE.Matrix4());
      // Never culled: they sit right at the eye.
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      this.root.add(mesh);
      let strap: THREE.Mesh | null = null;
      if (watch && side < 0) {
        strap = new THREE.Mesh(watchGeo().translate(-WRIST.x, -WRIST.y, -WRIST.z), mat);
        strap.frustumCulled = false;
        fore.add(strap);
      }
      this.arms.push({ hold: side < 0 ? holds.l : holds.r, flip, shoulder: new THREE.Vector3(eye.x + side * 0.21, eye.y - 0.27, eye.z + 0.1), mesh, fore, hand, watch: strap });
    }
    // Lean in until both hands reach with the elbows still bent, however far the wheel turns.
    for (let i = 0; i < 20 && !this.reaches(); i++) for (const a of this.arms) a.shoulder.z -= 0.03;
    this.update();
  }

  private reaches(): boolean {
    const was = this.wheel.rotation.z;
    const ok = [0, MAX_TURN, -MAX_TURN].every((z) => {
      this.wheel.rotation.z = z;
      this.update();
      return this.arms.every((a) => a.hand.position.distanceTo(a.shoulder) < (UPPER_LEN + FORE_LEN) * 0.95);
    });
    this.wheel.rotation.z = was;
    return ok;
  }

  /** Puts both hands on the wheel as it stands now. Call after the wheel has turned. */
  update(): void {
    this.wheel.updateMatrix();
    const turn = new THREE.Matrix3().setFromMatrix4(this.wheel.matrix);
    for (const a of this.arms) {
      const palm = a.hold.palm.clone().applyMatrix3(turn).normalize();
      const lead = a.hold.fingers.clone().applyMatrix3(turn);
      lead.addScaledVector(palm, -lead.dot(palm)).normalize();
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(palm, lead), palm, lead));
      const wrist = new THREE.Vector3(WRIST.x * a.flip, WRIST.y, WRIST.z).applyQuaternion(q).add(a.hold.at.clone().applyMatrix4(this.wheel.matrix));
      // Elbows hang down and out.
      const out = Math.sign(a.shoulder.x - this.wheel.position.x) || a.flip * -1;
      const elbow = elbowAt(a.shoulder, wrist, UPPER_LEN, FORE_LEN, new THREE.Vector3(out * 0.55, -1, 0.2));
      const rest = new THREE.Vector3(FORE_DIR.x * a.flip, FORE_DIR.y, FORE_DIR.z).applyQuaternion(q);
      const swing = new THREE.Quaternion().setFromUnitVectors(rest, elbow.sub(wrist).normalize());
      a.hand.position.copy(wrist);
      a.hand.quaternion.copy(q);
      a.fore.position.copy(wrist);
      a.fore.quaternion.copy(swing.multiply(q));
    }
  }

  /** How far each hand's grip is from its place on the wheel, in metres (for tests). */
  misses(): number[] {
    this.wheel.updateMatrix();
    return this.arms.map((a) => {
      const grip = new THREE.Vector3(-WRIST.x * a.flip, -WRIST.y, -WRIST.z).applyQuaternion(a.hand.quaternion).add(a.hand.position);
      return grip.distanceTo(a.hold.at.clone().applyMatrix4(this.wheel.matrix));
    });
  }

  /** How far each wrist is bent from straight, in radians (for tests). */
  bends(): number[] {
    return this.arms.map((a) => a.fore.quaternion.angleTo(a.hand.quaternion));
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const a of this.arms) {
      a.mesh.geometry.dispose();
      a.mesh.skeleton.dispose();
      a.watch?.geometry.dispose();
    }
  }
}

/** Hands at ten and two on a wheel of radius `r`, its face towards +z. */
export function wheelHolds(r: number, angle = 0.45): { l: Hold; r: Hold } {
  const at = (side: number): Hold => {
    const out = new THREE.Vector3(side * Math.cos(angle), Math.sin(angle), 0);
    return {
      at: out.clone().multiplyScalar(r),
      // Fingers go over the far side of the rim; the palm presses on its outer edge from behind.
      fingers: new THREE.Vector3(0, 0, -1).addScaledVector(out, -0.35),
      palm: out.clone().negate().add(new THREE.Vector3(0, 0, -0.45)),
    };
  };
  return { l: at(-1), r: at(1) };
}

/** Hands over a pair of handlebar grips at ±x; `sweep` is how far their outer ends come back. */
export function barHolds(x: number, y: number, z: number, sweep = 0.2): { l: Hold; r: Hold } {
  const at = (side: number): Hold => ({
    at: new THREE.Vector3(side * x, y, z),
    fingers: new THREE.Vector3(-side * sweep, 0.12, -1),
    palm: new THREE.Vector3(0, -1, -0.12),
  });
  return { l: at(-1), r: at(1) };
}
