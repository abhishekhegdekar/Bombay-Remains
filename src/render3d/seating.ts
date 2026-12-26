import * as THREE from 'three';
import { carShape, driverPlace, rearBench, type CarStyle } from './cars';
import { placeHand, placeLimb } from './limbs';
import type { Figure } from './rig';

/**
 * How people sit in a ride (nose to -z): the hip joints go where the seat is, the feet on the floor,
 * the hands on the wheel, the bars or the lap, and the knees and elbows bend to suit.
 */
export interface SeatPose {
  /** Across the ride. */
  x: number;
  /** Hip joints: height and place along the ride. */
  hipY: number;
  hipZ: number;
  /** How far the back leans forward. */
  lean: number;
  /** Middle of each grip, left hand mirrored, from the sitter's own middle; and how high the hands lead. */
  hand: [number, number, number];
  /** On a wheel (this far from upright) the palms press in from the sides; on bars they lie on top. */
  wheel?: number;
  /** Nothing to hold: the hands rest on the thighs. */
  lap?: boolean;
  /** Ankles, from the sitter's own middle. */
  foot: [number, number, number];
  /** How far the knees splay. */
  splay: number;
}

/** Puts a figure on its seat for good; `sitting` then bends it (again, as the ride turns). */
export function takeSeat(f: Figure, p: SeatPose): void {
  if (f.contact) f.contact.visible = false;
  f.root.rotation.y = Math.PI;
  f.hips.position.x = 0;
  f.hips.rotation.set(0, 0, 0);
  // The body's hip joints are where the seat puts them.
  const s = f.root.scale.y;
  f.root.position.set(p.x, p.hipY - (f.hips.position.y + f.legL.position.y) * s, p.hipZ);
}

/** Bends a seated figure to its seat. `turn` -1 (left) to 1 (right): into a corner; `look`: the head, further round (radians, + to the ride's left). */
export function sitting(f: Figure, p: SeatPose, turn = 0, look = 0): void {
  f.torso.rotation.set(p.lean, -turn * 0.08 + look * 0.15, turn * 0.05);
  f.head.rotation.set(-p.lean * 0.85, -turn * 0.4 + look, turn * 0.06);
  f.root.updateMatrixWorld(true);
  // Everything below is worked out in the ride's own space.
  const ride = f.root.parent ? f.root.parent.matrixWorld.clone().invert() : new THREE.Matrix4();
  for (const [upper, lower, end] of [[f.armL, f.foreL, f.handL], [f.armR, f.foreR, f.handR]] as const) {
    const own = Math.sign(upper.position.x);
    // Facing the road, the body's +x is the ride's left.
    const side = -own;
    const grip = f.holdR.clone();
    if (own !== Math.sign(f.armR.position.x)) grip.x *= -1;
    const at = new THREE.Vector3(p.x + side * p.hand[0], p.hand[1], p.hand[2]);
    const fingers = p.lap ? new THREE.Vector3(-side * 0.35, -0.1, -1) : p.wheel !== undefined ? new THREE.Vector3(0, Math.cos(p.wheel) * 0.6, -1) : new THREE.Vector3(-side * 0.12, 0.05, -1);
    const palm = p.lap ? new THREE.Vector3(-side * 0.15, -1, 0.1) : p.wheel !== undefined ? new THREE.Vector3(-side, 0, -0.35) : new THREE.Vector3(0, -1, -0.2);
    limb(ride, upper, lower, end, at, new THREE.Vector3(side * 0.6, -1, 0.35), { fingers, palm, grip });
  }
  for (const [upper, lower, end] of [[f.legL, f.shinL, f.footL], [f.legR, f.shinR, f.footR]] as const) {
    const side = -Math.sign(upper.position.x);
    limb(ride, upper, lower, end, new THREE.Vector3(p.x + side * p.foot[0], p.foot[1], p.foot[2]), new THREE.Vector3(side * p.splay, 0.5, -1), null);
  }
}

/** Bends one limb so that its end lands on `at`, by `k` of the way; `hand` also turns the hand onto its grip. */
export function limb(ride: THREE.Matrix4, upper: THREE.Object3D, lower: THREE.Object3D, end: THREE.Object3D, at: THREE.Vector3, pole: THREE.Vector3, hand: { fingers: THREE.Vector3; palm: THREE.Vector3; grip: THREE.Vector3 } | null, k = 1): void {
  const toBody = ride.clone().multiply(upper.parent!.matrixWorld).invert();
  const turn = new THREE.Matrix3().setFromMatrix4(toBody);
  const want = at.clone().applyMatrix4(toBody);
  pole.applyMatrix3(turn);
  if (hand) placeHand(upper, lower, end, hand.grip, { at: want, fingers: hand.fingers.applyMatrix3(turn), palm: hand.palm.applyMatrix3(turn), pole }, k);
  // Feet flat, toes ahead and a little out.
  else placeLimb(upper, lower, end, want, pole, new THREE.Quaternion().setFromRotationMatrix(toBody.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI))), k, false);
}

/** Behind a car's wheel, on the seat the car was built with (cars.ts). Hands at a quarter to three. */
export function driverSeat(style: CarStyle, len: number): SeatPose {
  const p = driverPlace(style, len);
  const { wheel, hip } = p;
  return {
    x: p.x, hipY: hip.y, hipZ: -hip.at, lean: -p.recline,
    hand: [wheel.r - 0.005, wheel.y + 0.03, -wheel.at - 0.015], wheel: wheel.tilt,
    foot: [0.12, p.floor + 0.09, -(hip.at + 0.7 * p.size)], splay: 0.3,
  };
}

/**
 * A passenger's seat in a car: `row` 0 beside the driver, 1 on the bench behind, 2 at the back. A
 * small person (`size` under 1) sits up at the edge of the bench with feet clear of the floor.
 */
export function passengerSeat(style: CarStyle, len: number, row: 0 | 1 | 2, x: number, size = 1): SeatPose {
  const p = driverPlace(style, len);
  const s = carShape(style, len);
  if (row === 0) {
    const [y, z] = [p.hip.y, -p.hip.at];
    return { x, hipY: y, hipZ: z, lean: -p.recline, hand: [0.1, y + 0.125 * size, z - 0.3 * size], lap: true, foot: [0.1, p.floor + 0.09, z - 0.62 * size], splay: 0.15 };
  }
  const bench = rearBench(style, len);
  const y = bench.y + 0.085 * size;
  const back = -(row === 1 ? bench.backs[0]! : s.gFront - 2.87) - 0.05 - 0.13 * size;
  // A short cabin: upright, with the feet drawn in under the seat in front and the knees up.
  if (bench.short) return { x, hipY: y, hipZ: back, lean: -0.04, hand: [0.11, y + 0.3 * size, back - 0.2 * size], lap: true, foot: [0.1, p.floor + 0.09, back - 0.5 * size], splay: 0.15 };
  const edge = row === 1 ? -bench.edge : back - 0.42;
  // Short thighs: far enough forward for the knees to bend over the edge and not inside the cushion.
  const z = Math.min(back, edge + 0.42 * size + 0.01);
  return { x, hipY: y, hipZ: z, lean: -0.14, hand: [0.09 * size, y + 0.125 * size, z - 0.27 * size], lap: true, foot: [0.09, Math.max(p.floor + 0.09, y - 0.36 * size), edge - 0.14], splay: 0.12 };
}
