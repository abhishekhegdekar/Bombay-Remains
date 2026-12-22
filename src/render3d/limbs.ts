import * as THREE from 'three';
import { elbowAt, frameOf } from './driverArms';

/**
 * Putting a hand (or a foot) somewhere and letting the elbow (or knee) bend to suit, for riders,
 * folded arms, a radio at the ear, a child's hand in her mother's. Everything here is in the space
 * the limb hangs in: the torso's for an arm, the hips' for a leg.
 */
export interface HandPlace {
  /** The middle of the closed hand: where a handle would run through it. */
  at: THREE.Vector3;
  /** Which way the hand leads from the wrist, and which way its palm faces. */
  fingers: THREE.Vector3;
  palm: THREE.Vector3;
  /** Which way the elbow points. */
  pole: THREE.Vector3;
}

const from = new THREE.Quaternion();

/** The turn of a limb's end, worked out for one hand: see `placeLimb`. */
export function handTurn(end: THREE.Object3D, grip: THREE.Vector3, fingers: THREE.Vector3, palm: THREE.Vector3): THREE.Quaternion {
  return frameOf(fingers, palm).multiply(frameOf(end.position, grip).invert());
}

/**
 * Bends one limb so that its end lands on `want`, the joint between pointing at `pole`, the end
 * turned to `turn` (left as it hangs without one). `k` 0..1 eases from how the limb is held now.
 */
export function placeLimb(upper: THREE.Object3D, lower: THREE.Object3D, end: THREE.Object3D, want: THREE.Vector3, pole: THREE.Vector3, turn: THREE.Quaternion | null, k = 1, rollLower = true): void {
  if (k <= 0) return;
  const upperDir = lower.position.clone().normalize();
  const lowerDir = end.position.clone().normalize();
  const bend = elbowAt(upper.position, want, lower.position.length(), end.position.length(), pole);
  const qUpper = new THREE.Quaternion().setFromUnitVectors(upperDir, bend.clone().sub(upper.position).normalize());
  const qLower = new THREE.Quaternion().setFromUnitVectors(lowerDir.clone().applyQuaternion(qUpper), want.clone().sub(bend).normalize()).multiply(qUpper);
  if (turn && rollLower) {
    // The forearm rolls half way with the hand, so the wrist is never wrung.
    const rel = qLower.clone().invert().multiply(turn);
    const roll = 2 * Math.atan2(lowerDir.x * rel.x + lowerDir.y * rel.y + lowerDir.z * rel.z, rel.w);
    qLower.multiply(new THREE.Quaternion().setFromAxisAngle(lowerDir, Math.atan2(Math.sin(roll), Math.cos(roll)) * 0.5));
  }
  const set = (o: THREE.Object3D, q: THREE.Quaternion): void => {
    if (k >= 1) o.quaternion.copy(q);
    else o.quaternion.copy(from.copy(o.quaternion).slerp(q, k));
  };
  set(upper, qUpper);
  set(lower, qUpper.clone().invert().multiply(qLower));
  if (turn) set(end, qLower.clone().invert().multiply(turn));
}

/** Puts a hand in its place: `grip` is where a handle runs through the fist, from the wrist. */
export function placeHand(upper: THREE.Object3D, lower: THREE.Object3D, end: THREE.Object3D, grip: THREE.Vector3, h: HandPlace, k = 1): void {
  const turn = handTurn(end, grip, h.fingers, h.palm);
  placeLimb(upper, lower, end, h.at.clone().sub(grip.clone().applyQuaternion(turn)), h.pole, turn, k);
}
