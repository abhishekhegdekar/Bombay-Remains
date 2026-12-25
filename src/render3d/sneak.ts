import * as THREE from 'three';
import { placeLimb } from './limbs';
import type { Figure } from './rig';

/**
 * Going softly: hips low between the feet, one foot well ahead of the other, the back leaning
 * forward and still, the head level and up, the elbows in. The feet are placed on the ground and
 * the knees bend to suit, so nothing slides or sinks: each foot rolls down heel first, stays where
 * it is while he passes over it, and comes through low.
 */

/** How far apart the feet are along his way: half a step when moving, and the stance when still. */
const STEP = 0.34;
/** Quicker, shorter steps than his walk: what the walk's phase is run ahead by, all the way down. */
export const SNEAK_PACE = 1.3;
const ANKLE = 0.09;

const [ankle, want, pole] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const tip = new THREE.Quaternion();
const UPRIGHT = new THREE.Euler();

/** Where an ankle is as the leg hangs now, in the space of the hips, and how far its toes point down. */
function footOf(upper: THREE.Object3D, lower: THREE.Object3D, end: THREE.Object3D, out: THREE.Vector3): number {
  out.copy(end.position).applyQuaternion(lower.quaternion).add(lower.position).applyQuaternion(upper.quaternion).add(upper.position);
  return upper.rotation.x + lower.rotation.x + end.rotation.x;
}

const legs = (f: Figure) => [[f.legL, f.shinL, f.footL], [f.legR, f.shinR, f.footR]] as const;

/** Sinks at the knees by `drop` metres, both feet staying where they stand. */
export function sink(f: Figure, drop: number): void {
  if (drop < 1e-3) return;
  const y = f.hips.position.y;
  f.hips.position.y -= drop;
  for (const [upper, lower, end] of legs(f)) {
    const s = Math.sign(upper.position.x);
    const pitch = footOf(upper, lower, end, ankle);
    want.copy(ankle).setY(ankle.y + y - f.hips.position.y);
    placeLimb(upper, lower, end, want, pole.set(s * 0.25, 0.3, 1), tip.setFromEuler(UPRIGHT.set(pitch, 0, 0)), 1, false);
  }
}

/** Takes a figure that has just been posed down into it, by `k` (0..1). `stride` 0 still, 1 moving; `phase` of its steps. */
export function crouch(f: Figure, k: number, stride: number, phase: number): void {
  if (k < 0.01) return;
  const tall = f.legL.position.y / 0.93;
  const go = Math.min(1, stride * 1.6);
  const was = f.hips.position.y;
  // Lower when still, and hardly any bob: a level head is what makes it quiet.
  const low = (-0.4 + go * 0.06 + Math.abs(Math.cos(phase)) * 0.018 * go) * tall;
  f.hips.position.y = was + (low - was) * k;
  f.hips.position.x *= 1 - k;
  f.hips.rotation.y *= 1 - k * 0.4;
  f.hips.rotation.z *= 1 - k * 0.5;
  for (const [upper, lower, end] of legs(f)) {
    const s = Math.sign(upper.position.x);
    const lead = upper === f.legL ? 1 : -1;
    const pitch = footOf(upper, lower, end, ankle);
    ankle.y += was;
    // Along his way: back while it carries him, forward through the air. (The left leads when he is still.)
    const at = -Math.sin(phase) * lead;
    const fly = Math.max(0, -Math.cos(phase) * lead);
    const z = (lead > 0 ? 0.2 : -0.24) * (1 - go) + (at * STEP - 0.02) * go;
    // Still, the back foot is up on its toes; moving, a foot leaves by the toe and lands on the heel.
    const toe = (lead > 0 ? 0 : 0.62) * (1 - go) + go * (0.75 * Math.max(0, -at - 0.35) + 0.3 * fly * Math.max(0, -at) - 0.32 * fly * Math.max(0, at));
    want.set(s * (0.115 + 0.02 * go), ANKLE + Math.max(0, Math.sin(toe)) * 0.13 + fly * 0.075 * go, z).multiplyScalar(tall);
    want.lerp(ankle, 1 - k).setY(want.y - f.hips.position.y);
    placeLimb(upper, lower, end, want, pole.set(s * 0.32, 0.25, 1), tip.setFromEuler(UPRIGHT.set(pitch + (toe - pitch) * k, s * 0.12 * k, 0)), 1, false);
  }
  // The back leans as one, rolling a little over each planted foot; the head comes up to look ahead.
  const roll = Math.sin(phase) * go;
  f.torso.rotation.x += (0.66 - f.torso.rotation.x * 0.3) * k;
  f.torso.rotation.y += (roll * 0.05 - 0.1 * (1 - go)) * k;
  f.torso.rotation.z += -roll * 0.03 * k;
  f.head.rotation.x -= 0.54 * k;
  f.head.rotation.y += 0.08 * (1 - go) * k;
}

/**
 * Arms for it: elbows in, hands ahead of the chest, each giving a little with the step. `right` off
 * leaves that arm to whatever it carries.
 */
export function sneakArms(f: Figure, k: number, stride: number, phase: number, right: boolean): void {
  if (k < 0.01) return;
  const sw = Math.sin(phase) * Math.min(1, stride * 1.6);
  for (const [side, s] of [['L', -1], ['R', 1]] as const) {
    if (side === 'R' && !right) continue;
    const swing = sw * -s * 0.05;
    // The left hand feels ahead of him, the right waits by the ribs.
    const [y, z] = side === 'L' ? [0.1, 0.4] : [0.02, 0.3];
    f.hand(side, {
      at: new THREE.Vector3(s * 0.2, y + swing * 0.4, z + swing),
      fingers: new THREE.Vector3(-s * 0.3, side === 'L' ? 0.35 : 0.1, 1),
      palm: new THREE.Vector3(-s * 0.7, -0.9, 0.1),
      pole: new THREE.Vector3(s * 0.55, -0.7, -0.9),
    }, k, side === 'L' ? [0.25, 0.3, 0.38] : [0.35, 0.5, 0.6]);
  }
}
