import * as THREE from 'three';
import type { Figure } from './rig';

/**
 * A physics ragdoll for a Figure: 14 points joined by sticks (Verlet integration), with gravity,
 * floor friction and a bounds callback for walls. When something is knocked down, the rig hands
 * over to the solver: the body is flung by the blow, folds at the knees and hips, and the limbs
 * land where they land. Each frame the points are turned back into joint rotations, so it's the
 * same low-poly figure, just driven by physics.
 *
 * Points: 0 hip L, 1 hip R, 2 shoulder L, 3 shoulder R, 4 belly (front of the torso),
 * 5 head, 6 knee L, 7 foot L, 8 knee R, 9 foot R, 10 elbow L, 11 hand L, 12 elbow R, 13 hand R.
 */
const N = 14;
const GRAVITY = -14;
const ITER = 6;
const STEP = 1 / 120;
const ITER_FAR = 3;
/** Bounce kept when a point hits the floor: the dead land with a thud, not a spring. */
const FLOOR_BOUNCE = 0.05;
/** Below this speed (m per step) a point lying on the floor stops: static friction, no creep. */
const REST_SLIP = 0.0015;
/**
 * How far each point sits inside the body's surface: the floor stops the surface, not the joint.
 * With one floor height for every point, a body that landed on its back lay with its hip joints at
 * the floor (sunk into it), then rolling face down propped it on the belly point: the hips sprang
 * up 0.2 m in a few frames, which read as a bounce.
 */
const RADIUS = [0.11, 0.11, 0.1, 0.1, 0.05, 0.1, 0.06, 0.05, 0.06, 0.05, 0.05, 0.04, 0.05, 0.04];
/** How hard each point is pushed by the blow (the upper body takes most of it). */
const PUSH = [0.7, 0.7, 1.1, 1.1, 1, 1.25, 0.55, 0.4, 0.55, 0.4, 1.15, 1.25, 1.15, 1.25];

interface Stick {
  a: number;
  b: number;
  len: number;
  /** 'min' sticks only push apart (stop a limb folding flat onto itself). */
  min: boolean;
}

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _qi = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);
/** The neck bends at most this far from the line of the spine. */
const NECK_COS = Math.cos(1.0);
/** Scratch vectors for the joint limits. */
const L = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), d: new THREE.Vector3(), up: new THREE.Vector3(), right: new THREE.Vector3(), fwd: new THREE.Vector3() };
/** Scratch vectors for apply(), so a frame of ragdolls allocates nothing. */
const T = {
  hipL: new THREE.Vector3(), hipR: new THREE.Vector3(), hipMid: new THREE.Vector3(), shMid: new THREE.Vector3(),
  up: new THREE.Vector3(), right: new THREE.Vector3(), fwd: new THREE.Vector3(), qBody: new THREE.Quaternion(),
};

export class Ragdoll {
  private readonly p = new Float32Array(N * 3);
  private readonly o = new Float32Array(N * 3);
  private readonly sticks: Stick[] = [];
  private acc = 0;
  /** Seconds since the knock-down. */
  t = 0;
  /** True once the body has come to rest (it then stops simulating). */
  asleep = false;
  private iters = ITER;
  private still = 0;

  constructor(
    private readonly fig: Figure,
    /** Keeps a point inside walls: gets x and z, returns them corrected. */
    private readonly bounds: ((x: number, z: number) => [number, number]) | null = null,
  ) {}

  /**
   * Starts the ragdoll from the figure's current pose, with a blow along (dx, dz) at `strength` m/s.
   * `seed` adds a little variety so no two falls match.
   */
  start(dx: number, dz: number, strength: number, seed: number): void {
    const f = this.fig;
    f.root.updateMatrixWorld(true);
    const at = (i: number, obj: THREE.Object3D, x: number, y: number, z: number): void => {
      _v.set(x, y, z);
      obj.localToWorld(_v);
      this.p[i * 3] = _v.x;
      this.p[i * 3 + 1] = _v.y;
      this.p[i * 3 + 2] = _v.z;
    };
    at(0, f.legL, 0, 0, 0);
    at(1, f.legR, 0, 0, 0);
    at(2, f.armL, 0, 0, 0);
    at(3, f.armR, 0, 0, 0);
    at(4, f.torso, 0, 0.28, 0.15);
    at(5, f.head, 0, 0.2, 0);
    at(6, f.shinL, 0, 0, 0);
    at(7, f.shinL, 0, -0.42, 0);
    at(8, f.shinR, 0, 0, 0);
    at(9, f.shinR, 0, -0.42, 0);
    at(10, f.foreL, 0, 0, 0);
    at(11, f.foreL, 0, -0.32, 0);
    at(12, f.foreR, 0, 0, 0);
    at(13, f.foreR, 0, -0.32, 0);
    // Sticks keep the lengths the figure has right now.
    this.sticks.length = 0;
    const stick = (a: number, b: number, min = false, k = 1): void => {
      const len = Math.hypot(this.p[a * 3]! - this.p[b * 3]!, this.p[a * 3 + 1]! - this.p[b * 3 + 1]!, this.p[a * 3 + 2]! - this.p[b * 3 + 2]!) * k;
      this.sticks.push({ a, b, len, min });
    };
    // The torso is a rigid block: every pair of its 5 points.
    for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) stick(a, b);
    stick(5, 2);
    stick(5, 3);
    stick(5, 4);
    stick(0, 6);
    stick(6, 7);
    stick(1, 8);
    stick(8, 9);
    stick(2, 10);
    stick(10, 11);
    stick(3, 12);
    stick(12, 13);
    // Knees and elbows fold, but not flat; legs don't pass through each other.
    stick(0, 7, true, 0.55);
    stick(1, 9, true, 0.55);
    stick(2, 11, true, 0.5);
    stick(3, 13, true, 0.5);
    stick(7, 9, true, 0.35);
    stick(6, 8, true, 0.6);
    // The blow: mostly sideways and a little up, the upper body more than the feet.
    const len = Math.hypot(dx, dz) || 1;
    const r = (k: number): number => Math.sin(seed * 12.9898 + k * 78.233);
    for (let i = 0; i < N; i++) {
      const s = strength * PUSH[i]! * (0.9 + 0.2 * r(i));
      const vx = (dx / len) * s + r(i + 20) * 0.4;
      const vy = strength * 0.25 * PUSH[i]! + Math.max(0, r(i + 40)) * 0.3;
      const vz = (dz / len) * s + r(i + 60) * 0.4;
      this.o[i * 3] = this.p[i * 3]! - vx * STEP;
      this.o[i * 3 + 1] = this.p[i * 3 + 1]! - vy * STEP;
      this.o[i * 3 + 2] = this.p[i * 3 + 2]! - vz * STEP;
    }
    this.t = 0;
    this.acc = 0;
    this.still = 0;
    this.asleep = false;
  }

  /** Another hit while down: a kick to the nearest points. */
  kick(dx: number, dz: number, strength: number): void {
    const len = Math.hypot(dx, dz) || 1;
    for (let i = 0; i < N; i++) {
      this.o[i * 3] = this.o[i * 3]! - (dx / len) * strength * PUSH[i]! * STEP;
      this.o[i * 3 + 1] = this.o[i * 3 + 1]! - strength * 0.2 * STEP;
      this.o[i * 3 + 2] = this.o[i * 3 + 2]! - (dz / len) * strength * PUSH[i]! * STEP;
    }
    this.asleep = false;
    this.still = 0;
  }

  /** Advances the simulation and poses the figure. */
  update(dt: number, far = false): void {
    this.t += dt;
    if (!this.asleep) {
      // Far from the player a body is a few pixels tall: half the constraint passes are plenty
      // there, and nobody sees a limb stretch a centimetre.
      this.iters = far ? ITER_FAR : ITER;
      this.acc += Math.min(dt, 0.1);
      while (this.acc >= STEP) {
        this.acc -= STEP;
        this.step();
      }
    }
    this.apply();
  }

  /** Centre of the hips, world space (for dust puffs and the like). */
  hipCentre(out: THREE.Vector3): THREE.Vector3 {
    return out.set((this.p[0]! + this.p[3]!) / 2, (this.p[1]! + this.p[4]!) / 2, (this.p[2]! + this.p[5]!) / 2);
  }

  private step(): void {
    const p = this.p;
    const o = this.o;
    let motion = 0;
    for (let i = 0; i < N; i++) {
      const k = i * 3;
      const onFloor = p[k + 1]! <= RADIUS[i]! + 1e-3;
      // Verlet: velocity is the step since last time; the floor drags points that touch it.
      const drag = onFloor ? 0.8 : 0.995;
      let vx = (p[k]! - o[k]!) * drag;
      const vy = (p[k + 1]! - o[k + 1]!) * 0.995;
      let vz = (p[k + 2]! - o[k + 2]!) * drag;
      // A body on the ground sticks once it is nearly still, instead of gliding on for seconds.
      if (onFloor && Math.abs(vx) + Math.abs(vz) < REST_SLIP) vx = vz = 0;
      o[k] = p[k]!;
      o[k + 1] = p[k + 1]!;
      o[k + 2] = p[k + 2]!;
      p[k] = p[k]! + vx;
      p[k + 1] = p[k + 1]! + vy + GRAVITY * STEP * STEP;
      p[k + 2] = p[k + 2]! + vz;
      motion += Math.abs(vx) + Math.abs(vy) + Math.abs(vz);
    }
    for (let it = 0; it < this.iters; it++) {
      for (const s of this.sticks) {
        const a = s.a * 3;
        const b = s.b * 3;
        const dx = p[b]! - p[a]!;
        const dy = p[b + 1]! - p[a + 1]!;
        const dz = p[b + 2]! - p[a + 2]!;
        const d = Math.hypot(dx, dy, dz) || 1e-6;
        if (s.min && d >= s.len) continue;
        const k = ((d - s.len) / d) * 0.5;
        p[a] = p[a]! + dx * k;
        p[a + 1] = p[a + 1]! + dy * k;
        p[a + 2] = p[a + 2]! + dz * k;
        p[b] = p[b]! - dx * k;
        p[b + 1] = p[b + 1]! - dy * k;
        p[b + 2] = p[b + 2]! - dz * k;
      }
      this.limitJoints();
      for (let i = 0; i < N; i++) {
        const k = i * 3;
        const r = RADIUS[i]!;
        if (p[k + 1]! < r) {
          p[k + 1] = r;
          // Hardly any bounce: a limp body thuds down and stays.
          if (o[k + 1]! < r) o[k + 1] = r + (r - o[k + 1]!) * FLOOR_BOUNCE;
        }
        if (this.bounds) {
          const [x, z] = this.bounds(p[k]!, p[k + 2]!);
          if (x !== p[k] || z !== p[k + 2]) {
            o[k] = x + (x - o[k]!) * 0.2;
            o[k + 2] = z + (z - o[k + 2]!) * 0.2;
            p[k] = x;
            p[k + 2] = z;
          }
        }
      }
    }
    // Sleep once it has lain still for a moment (saves the work, and stops jitter).
    this.still = motion < 0.002 * N ? this.still + STEP : 0;
    if (this.still > 0.4 && this.t > 0.6) this.asleep = true;
  }

  /**
   * Joint limits. Sticks alone let a knee bend backwards or an elbow fold the wrong way, and the
   * head flop past the shoulders; real joints are hinges and the neck only bends so far. Knees must
   * point forward of the hip-to-foot line, elbows behind the shoulder-to-hand line, and the head
   * stays within NECK_MAX of the spine.
   */
  private limitJoints(): void {
    const p = this.p;
    const hipMid = this.pt(0, L.a).add(this.pt(1, L.b)).multiplyScalar(0.5);
    const shMid = this.pt(2, L.c).add(this.pt(3, L.b)).multiplyScalar(0.5);
    const up = L.up.copy(shMid).sub(hipMid);
    if (up.lengthSq() < 1e-8) return;
    up.normalize();
    const right = this.pt(1, L.right).sub(this.pt(0, L.b));
    right.addScaledVector(up, -right.dot(up));
    if (right.lengthSq() < 1e-8) return;
    right.normalize();
    const fwd = L.fwd.crossVectors(right, up);
    // side +1: the middle joint must sit forward of the line (knees); -1: behind it (elbows).
    const hinge = (a: number, b: number, c: number, side: number): void => {
      const m = this.pt(a, L.b).add(this.pt(c, L.d)).multiplyScalar(0.5);
      const k = (p[b * 3]! - m.x) * fwd.x + (p[b * 3 + 1]! - m.y) * fwd.y + (p[b * 3 + 2]! - m.z) * fwd.z;
      const wrong = side > 0 ? Math.min(0, k + 0.01) : Math.max(0, k - 0.01);
      if (wrong === 0) return;
      // The middle joint moves two thirds of the way and the two ends a third the other way, so
      // the correction doesn't push the body as a whole.
      this.nudge(b, -fwd.x * wrong, -fwd.y * wrong, -fwd.z * wrong, 2 / 3);
      this.nudge(a, -fwd.x * wrong, -fwd.y * wrong, -fwd.z * wrong, -1 / 3);
      this.nudge(c, -fwd.x * wrong, -fwd.y * wrong, -fwd.z * wrong, -1 / 3);
    };
    hinge(0, 6, 7, 1);
    hinge(1, 8, 9, 1);
    hinge(2, 10, 11, -1);
    hinge(3, 12, 13, -1);
    // Neck: pull the head back inside a cone round the spine, keeping the neck's length.
    const v = this.pt(5, L.d).sub(shMid);
    const len = v.length();
    if (len < 1e-6) return;
    v.divideScalar(len);
    const cos = v.dot(up);
    if (cos < NECK_COS) {
      v.addScaledVector(up, (NECK_COS - cos) * 1.2).normalize().multiplyScalar(len).add(shMid);
      const dx = v.x - p[15]!;
      const dy = v.y - p[16]!;
      const dz = v.z - p[17]!;
      this.nudge(5, dx, dy, dz, 2 / 3);
      this.nudge(2, dx, dy, dz, -1 / 3);
      this.nudge(3, dx, dy, dz, -1 / 3);
    }
  }

  /**
   * Moves point i by k times (dx, dy, dz). Joint limits move the joint one way and the bones' ends
   * the other, weighted so the body's centre stays put. They used to move only the middle joint:
   * every correction then pushed the whole body, and Verlet keeps a push as velocity. The limits
   * fight the sticks on every iteration, so those pushes added up: a body lying on the floor
   * would spring up to a metre into the air, or creep along the ground.
   */
  private nudge(i: number, dx: number, dy: number, dz: number, k: number): void {
    this.p[i * 3] = this.p[i * 3]! + dx * k;
    this.p[i * 3 + 1] = this.p[i * 3 + 1]! + dy * k;
    this.p[i * 3 + 2] = this.p[i * 3 + 2]! + dz * k;
  }

  private pt(i: number, out: THREE.Vector3): THREE.Vector3 {
    return out.set(this.p[i * 3]!, this.p[i * 3 + 1]!, this.p[i * 3 + 2]!);
  }

  /** Turns the points back into the figure's joint rotations. */
  private apply(): void {
    const f = this.fig;
    const root = f.root;
    const hipL = this.pt(0, T.hipL);
    const hipR = this.pt(1, T.hipR);
    const hipMid = T.hipMid.copy(hipL).add(hipR).multiplyScalar(0.5);
    const shMid = this.pt(2, T.shMid).add(this.pt(3, _w)).multiplyScalar(0.5);
    // Body frame: x from left hip to right, y up the spine, z out of the belly.
    const up = T.up.copy(shMid).sub(hipMid).normalize();
    const right = T.right.copy(hipR).sub(hipL);
    right.addScaledVector(up, -right.dot(up)).normalize();
    const fwd = T.fwd.crossVectors(right, up).normalize();
    _m.makeBasis(right, up, fwd);
    const qBody = T.qBody.setFromRotationMatrix(_m);

    // The root stands on the floor under the hips, upright; the hips carry the body's tilt.
    root.rotation.set(0, 0, 0);
    root.position.set(hipMid.x, 0, hipMid.z);
    const sy = root.scale.y || 1;
    f.hips.quaternion.copy(qBody);
    // Put the hip joints' midpoint on the simulated one.
    // (Where this body's own legs are hung: from a common height, taller and shorter ones jumped as they were hit.)
    _v.set(0, (f.legL.position.y + f.legR.position.y) / 2, (f.legL.position.z + f.legR.position.z) / 2).applyQuaternion(qBody);
    f.hips.position.set(-_v.x, hipMid.y / sy - _v.y, -_v.z);
    f.torso.rotation.set(0, 0, 0);
    f.torso.scale.y = 1;
    _qi.copy(qBody).invert();

    // A limb: aim the upper bone at the middle joint, then the lower bone at the end.
    const limb = (upper: THREE.Object3D, lower: THREE.Object3D, a: number, b: number, c: number): void => {
      this.pt(b, _v).sub(this.pt(a, _w)).normalize().applyQuaternion(_qi);
      upper.quaternion.setFromUnitVectors(DOWN, _v);
      _q.copy(upper.quaternion).invert().multiply(_qi);
      this.pt(c, _v).sub(this.pt(b, _w)).normalize().applyQuaternion(_q);
      lower.quaternion.setFromUnitVectors(DOWN, _v);
    };
    limb(f.legL, f.shinL, 0, 6, 7);
    limb(f.legR, f.shinR, 1, 8, 9);
    limb(f.armL, f.foreL, 2, 10, 11);
    limb(f.armR, f.foreR, 3, 12, 13);
    // Head: from the shoulders' middle toward the head point.
    this.pt(5, _v).sub(shMid).normalize().applyQuaternion(_qi);
    f.head.quaternion.setFromUnitVectors(UP, _v);
  }
}

/** Live ragdolls, capped: past the cap the oldest one is frozen where it lies. */
export class RagdollPool {
  private readonly live: Ragdoll[] = [];
  constructor(private readonly cap = 6) {}

  add(r: Ragdoll): void {
    this.live.push(r);
    while (this.live.length > this.cap) {
      const old = this.live.shift()!;
      old.asleep = true;
    }
  }

  remove(r: Ragdoll): void {
    const i = this.live.indexOf(r);
    if (i >= 0) this.live.splice(i, 1);
  }

  get count(): number {
    return this.live.length;
  }
}
