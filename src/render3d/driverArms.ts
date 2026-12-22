import * as THREE from 'three';
import { Figure, type Look } from './rig';

/**
 * The driver's own arms in the cockpit view: a real person (rig.ts) sat behind the eye, with only
 * the arms drawn. Each frame both hands are placed on the wheel or the grips and the elbows bend to
 * suit, so the fingers stay closed round the rim as it turns.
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

const ARM_JOINTS = ['armL', 'foreL', 'handL', 'armR', 'foreR', 'handR'] as const;

interface Arm {
  shoulder: THREE.Group;
  elbow: THREE.Group;
  wrist: THREE.Group;
  hold: Hold;
  /** Where its wrist must go, in the body's space. */
  want: THREE.Vector3;
  /** Bone lengths and rest directions. */
  upper: number;
  lower: number;
  upperDir: THREE.Vector3;
  lowerDir: THREE.Vector3;
  /** Rest place of the grip in the hand, and the hand's rest frame (fingers, palm). */
  grip: THREE.Vector3;
  frame: THREE.Quaternion;
}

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

export class DriverArms {
  private readonly fig: Figure;
  private readonly arms: Arm[] = [];

  constructor(look: Look, mat: THREE.Material, eye: THREE.Vector3, private readonly wheel: THREE.Object3D, holds: { l: Hold; r: Hold }) {
    this.fig = new Figure({ ...look, rightArm: true, fist: undefined, extras: (look.extras ?? []).filter((e) => e === 'watch') }, mat);
    const f = this.fig;
    this.keepArms();
    // Closed round the rim, the thumbs a little looser.
    f.setFingers('L', 0.7, 0.92, 0.95);
    f.setFingers('R', 0.7, 0.92, 0.95);
    for (const [shoulder, elbow, wrist] of [[f.armL, f.foreL, f.handL], [f.armR, f.foreR, f.handR]] as const) {
      // Turned to face the road, the arm at the body's -x is the one on the right.
      const hold = shoulder.position.x < 0 ? holds.r : holds.l;
      const upperDir = elbow.position.clone().normalize();
      const lowerDir = wrist.position.clone().normalize();
      // The hold is measured on one hand; the other is its mirror image.
      const grip = f.holdR.clone();
      if (Math.sign(shoulder.position.x) !== Math.sign(f.armR.position.x)) grip.x *= -1;
      this.arms.push({
        shoulder, elbow, wrist, hold, want: new THREE.Vector3(), upperDir, lowerDir, grip,
        upper: elbow.position.length(), lower: wrist.position.length(),
        frame: frameOf(lowerDir, grip).invert(),
      });
    }
    // Facing the road, the head where the eye is.
    f.root.rotation.y = Math.PI;
    const s = f.root.scale.x;
    const neck = (f.torso.position.y + f.head.position.y) * s;
    f.root.position.set(eye.x, eye.y - 0.13 - neck, eye.z + 0.1);
    // Lean in until both hands reach with the elbows still bent.
    for (let i = 0; i < 16 && !this.reaches(); i++) f.root.position.z -= 0.03;
  }

  get root(): THREE.Object3D {
    return this.fig.root;
  }

  /** Leaves only the arms of the body, and nothing else of the person. */
  private keepArms(): void {
    const body = this.fig.body;
    this.fig.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o !== body) o.visible = false;
    });
    if (!body) return;
    body.frustumCulled = false;
    body.castShadow = false;
    const keep = new Set(ARM_JOINTS.map((j) => body.skeleton.bones.indexOf(this.fig[j] as unknown as THREE.Bone)));
    const g = body.geometry;
    const si = g.getAttribute('skinIndex');
    const sw = g.getAttribute('skinWeight');
    const onArm = (i: number): boolean => {
      let w = 0;
      for (let k = 0; k < 4; k++) if (keep.has(si.getComponent(i, k))) w += sw.getComponent(i, k);
      return w > 0.5;
    };
    const idx = g.index!;
    const out: number[] = [];
    for (let t = 0; t < idx.count; t += 3) {
      const [a, b, c] = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)];
      if (onArm(a) && onArm(b) && onArm(c)) out.push(a, b, c);
    }
    g.setIndex(out);
  }

  /** Whether both wrists are within reach of where they must go, however far the wheel is turned. */
  private reaches(): boolean {
    const was = this.wheel.rotation.z;
    const ok = [0, MAX_TURN, -MAX_TURN].every((z) => {
      this.wheel.rotation.z = z;
      this.update();
      return this.arms.every((a) => this.stretch(a) < (a.upper + a.lower) * (z ? 0.99 : 0.94));
    });
    this.wheel.rotation.z = was;
    this.update();
    return ok;
  }

  /** From the shoulder to where the wrist was last asked to go. */
  private stretch(a: Arm): number {
    return a.want.distanceTo(this.shoulderOf(a));
  }

  private shoulderOf(a: Arm): THREE.Vector3 {
    // It sits on the torso, which only stands up straight here.
    return a.shoulder.position.clone().add(this.fig.torso.position).add(this.fig.hips.position);
  }

  /** Puts both hands on the wheel as it stands now. Call after the wheel has turned. */
  update(): void {
    const root = this.fig.root;
    root.updateMatrix();
    this.wheel.updateMatrix();
    const toBody = root.matrix.clone().invert().multiply(this.wheel.matrix);
    const turn = new THREE.Matrix3().setFromMatrix4(toBody);
    for (const arm of this.arms) {
      const hand = frameOf(arm.hold.fingers.clone().applyMatrix3(turn), arm.hold.palm.clone().applyMatrix3(turn)).multiply(arm.frame);
      const wrist = arm.hold.at.clone().applyMatrix4(toBody).sub(arm.grip.clone().applyQuaternion(hand));
      arm.want.copy(wrist);
      const shoulder = this.shoulderOf(arm);
      // Elbows hang down and out; the figure faces +z in its own space, so out follows its own arm.
      const pole = new THREE.Vector3(Math.sign(arm.shoulder.position.x) * 0.45, -1, -0.25);
      const elbow = elbowAt(shoulder, wrist, arm.upper, arm.lower, pole);
      const qUpper = new THREE.Quaternion().setFromUnitVectors(arm.upperDir, elbow.clone().sub(shoulder).normalize());
      const fore = wrist.clone().sub(elbow).normalize();
      const qLower = new THREE.Quaternion().setFromUnitVectors(arm.lowerDir.clone().applyQuaternion(qUpper), fore).multiply(qUpper);
      // The forearm rolls with the hand: half of the hand's twist about it, or the wrist would wring.
      const rel = qLower.clone().invert().multiply(hand);
      const along = arm.lowerDir.x * rel.x + arm.lowerDir.y * rel.y + arm.lowerDir.z * rel.z;
      const roll = 2 * Math.atan2(along, rel.w);
      const half = Math.atan2(Math.sin(roll), Math.cos(roll)) * 0.5;
      qLower.multiply(new THREE.Quaternion().setFromAxisAngle(arm.lowerDir, half));
      arm.shoulder.quaternion.copy(qUpper);
      arm.elbow.quaternion.copy(qUpper.clone().invert().multiply(qLower));
      arm.wrist.quaternion.copy(qLower.clone().invert().multiply(hand));
    }
  }

  /** How far each hand's grip is from its place on the wheel, in metres (for tests). */
  misses(): number[] {
    const root = this.fig.root;
    root.updateMatrixWorld(true);
    this.wheel.updateMatrix();
    return this.arms.map((a) => a.wrist.localToWorld(a.grip.clone()).distanceTo(a.hold.at.clone().applyMatrix4(this.wheel.matrix).applyMatrix4(root.parent?.matrixWorld ?? new THREE.Matrix4())));
  }

  dispose(): void {
    this.fig.root.removeFromParent();
    this.fig.dispose();
  }
}

/** Hands at ten and two on a wheel of radius `r`, its face towards +z. */
export function wheelHolds(r: number, angle = 0.62): { l: Hold; r: Hold } {
  const at = (side: number): Hold => {
    const out = new THREE.Vector3(side * Math.cos(angle), Math.sin(angle), 0);
    const up = new THREE.Vector3(-side * Math.sin(angle), Math.cos(angle), 0);
    return {
      at: out.clone().multiplyScalar(r),
      // Fingers go over the far side of the rim, a little along it; the palm presses on its edge.
      fingers: new THREE.Vector3(0, 0, -1).addScaledVector(up, 0.45),
      palm: out.clone().negate().add(new THREE.Vector3(0, 0, -0.35)),
    };
  };
  return { l: at(-1), r: at(1) };
}

/** Hands over a pair of handlebar grips at ±x. */
export function barHolds(x: number, y: number, z: number): { l: Hold; r: Hold } {
  const at = (side: number): Hold => ({
    at: new THREE.Vector3(side * x, y, z),
    fingers: new THREE.Vector3(-side * 0.12, 0.1, -1),
    palm: new THREE.Vector3(0, -1, -0.25),
  });
  return { l: at(-1), r: at(1) };
}
