import * as THREE from 'three';
import { driverPlace, type CarStyle } from './cars';
import { elbowAt, frameOf } from './driverArms';
import { GeoBuilder } from './geo';
import { JEEP_SEAT } from './props';
import { Figure, LOOKS, type Look } from './rig';

/**
 * Whoever drives the player's ride, as a real person (rig.ts) rather than a shape baked into the
 * bodywork: seated by placing hips, hands and feet, with the knees and elbows bending to suit. The
 * head turns into corners and the shoulders go with it, while the hands stay on the bars.
 */
interface SeatSpec {
  look: Look;
  /** Across the car. */
  x: number;
  /** Hip joints: height and place along the ride (nose to -z). */
  hipY: number;
  hipZ: number;
  /** How far the back leans forward. */
  lean: number;
  /** Middle of each grip, left hand mirrored, from the driver's own middle; and how high the hands lead. */
  hand: [number, number, number];
  /** On a wheel (this far from upright) the palms press in from the sides; on bars they lie on top. */
  wheel?: number;
  /** Ankles, from the driver's own middle. */
  foot: [number, number, number];
  /** How far the knees splay. */
  splay: number;
  /** Seen only through glass: the light body will do. */
  indoors?: boolean;
}

const rider = (top: string, helmet: string, more: Partial<Look> = {}): Look => ({
  skin: '#a06a48', hair: '#1a1410', hairStyle: 'helmet', helmet, top, topStyle: 'jacket',
  legs: '#2c3140', shoes: '#2a2018', longSleeves: true, ...more,
});

const LOOK_AUTO: Look = { ...LOOKS.raj, skin: '#8a5a3c', hairStyle: 'short', top: '#b9a26b', top2: '#a48f5c', topStyle: 'office', legs: '#3a3a40', extras: ['moustache'], scarf: undefined, longSleeves: false };

/** A driver behind a car's wheel, on the seat the car was built with (cars.ts). */
function inCar(style: CarStyle, len: number, look: Look): SeatSpec {
  const p = driverPlace(style, len);
  const { wheel, hip } = p;
  // Hands at a quarter to three, on a wheel that leans away at the top.
  return {
    look: { ...look, height: (look.height ?? 1) * p.size }, x: p.x, hipY: hip.y, hipZ: -hip.at, lean: -p.recline,
    hand: [wheel.r - 0.005, wheel.y + 0.03, -wheel.at - 0.015], wheel: wheel.tilt,
    foot: [0.12, p.floor + 0.09, -(hip.at + 0.7 * p.size)], splay: 0.3, indoors: true,
  };
}

const TOURIST: Look = { ...LOOKS.raj, hairStyle: 'short', top: '#3f7fd0', top2: '#33679f', topStyle: 'office', extras: ['watch'], scarf: undefined };

function seatFor(id: string): SeatSpec | null {
  switch (id) {
    case 'scooter':
      return { look: rider('#f0ebde', '#c8281f', { topStyle: 'office', legs: '#4a5468' }), x: 0, hipY: 0.955, hipZ: 0.2, lean: 0.06, hand: [0.29, 1.12, -0.44], foot: [0.1, 0.45, -0.2], splay: 0.35 };
    case 'bike':
      return { look: rider('#2b4a8a', '#c9ccd2'), x: 0, hipY: 0.985, hipZ: 0.24, lean: 0.12, hand: [0.315, 1.115, -0.37], foot: [0.16, 0.42, 0.1], splay: 0.4 };
    case 'sportsbike':
      return { look: rider('#1a1b20', '#f2c230', { legs: '#17181c', top2: '#22a35a' }), x: 0, hipY: 0.985, hipZ: 0.32, lean: 0.72, hand: [0.27, 0.975, -0.41], foot: [0.17, 0.5, 0.36], splay: 0.45 };
    case 'auto': case 'eauto':
      return { look: LOOK_AUTO, x: 0, hipY: 1.03, hipZ: -0.08, lean: 0.02, hand: [0.27, 1.04, -0.47], foot: [0.13, 0.62, -0.42], splay: 0.3 };
    case 'jeep':
      return { look: TOURIST, x: JEEP_SEAT.x, hipY: JEEP_SEAT.hipY, hipZ: JEEP_SEAT.hipZ, lean: -JEEP_SEAT.recline, hand: [0.165, JEEP_SEAT.wheelY + 0.03, JEEP_SEAT.wheelZ - 0.015], wheel: JEEP_SEAT.tilt, foot: [0.12, JEEP_SEAT.floor + 0.09, JEEP_SEAT.hipZ - 0.72], splay: 0.3 };
    case 'hatch': return inCar('hatch', 3.7, { ...TOURIST, top: '#8a4a5c', top2: '#71394a' });
    case 'suv': return inCar('suv', 4.5, TOURIST);
    case 'cab': return inCar('classic', 4.05, { ...LOOK_AUTO, top: '#d9d2bf', top2: '#c2b99f' });
    case 'van': return inCar('van', 5, { ...LOOK_AUTO, top: '#b5452f', top2: '#93351f', hairStyle: 'cap' });
    default: return null;
  }
}

const v = (): THREE.Vector3 => new THREE.Vector3();

export class Rider {
  private readonly fig: Figure;
  private turned = 0;

  /** The rider of this ride, or null for one whose people sit there already (Raj's own SUV). */
  static of(id: string, mat: THREE.Material): Rider | null {
    const spec = seatFor(id);
    if (!spec) return null;
    const fine = GeoBuilder.leafFine;
    if (spec.indoors) GeoBuilder.leafFine = false;
    try {
      return new Rider(spec, mat);
    } finally {
      GeoBuilder.leafFine = fine;
    }
  }

  private constructor(private readonly spec: SeatSpec, mat: THREE.Material) {
    const f = this.fig = new Figure({ ...spec.look, rightArm: true, fist: undefined }, mat);
    if (f.contact) f.contact.visible = false;
    f.root.rotation.y = Math.PI;
    f.setFingers('L', 0.7, 0.92, 0.95);
    f.setFingers('R', 0.7, 0.92, 0.95);
    f.hips.position.x = 0;
    f.hips.rotation.set(0, 0, 0);
    // The body's hip joints are where the seat puts them.
    const s = f.root.scale.x;
    f.root.position.set(spec.x, spec.hipY - (f.hips.position.y + f.legL.position.y) * s, spec.hipZ);
    this.sit(0);
  }

  get root(): THREE.Object3D {
    return this.fig.root;
  }

  /** `steer` -1 (left) to 1 (right): the eyes lead into the corner. */
  update(dt: number, steer: number): void {
    const next = this.turned + (steer - this.turned) * Math.min(1, dt * 6);
    if (Math.abs(next - this.turned) < 0.002) return;
    this.turned = next;
    this.sit(next);
  }

  private sit(turn: number): void {
    const f = this.fig;
    const p = this.spec;
    f.torso.rotation.set(p.lean, -turn * 0.08, turn * 0.05);
    f.head.rotation.set(-p.lean * 0.85, -turn * 0.4, turn * 0.06);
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
      const fingers = p.wheel !== undefined ? new THREE.Vector3(0, Math.cos(p.wheel) * 0.6, -1) : new THREE.Vector3(-side * 0.12, 0.05, -1);
      const palm = p.wheel !== undefined ? new THREE.Vector3(-side, 0, -0.35) : new THREE.Vector3(0, -1, -0.2);
      this.limb(ride, upper, lower, end, at, new THREE.Vector3(side * 0.6, -1, 0.35), { fingers, palm, grip });
    }
    for (const [upper, lower, end] of [[f.legL, f.shinL, f.footL], [f.legR, f.shinR, f.footR]] as const) {
      const side = -Math.sign(upper.position.x);
      this.limb(ride, upper, lower, end, new THREE.Vector3(p.x + side * p.foot[0], p.foot[1], p.foot[2]), new THREE.Vector3(side * p.splay, 0.5, -1), null);
    }
  }

  /** Bends one limb so that its end lands on `at`; `hand` also turns the hand onto its grip. */
  private limb(ride: THREE.Matrix4, upper: THREE.Object3D, lower: THREE.Object3D, end: THREE.Object3D, at: THREE.Vector3, pole: THREE.Vector3, hand: { fingers: THREE.Vector3; palm: THREE.Vector3; grip: THREE.Vector3 } | null): void {
    const toBody = ride.clone().multiply(upper.parent!.matrixWorld).invert();
    const turn = new THREE.Matrix3().setFromMatrix4(toBody);
    const upperDir = lower.position.clone().normalize();
    const lowerDir = end.position.clone().normalize();
    const want = at.clone().applyMatrix4(toBody);
    let q: THREE.Quaternion | null = null;
    if (hand) {
      const rest = frameOf(lowerDir, hand.grip).invert();
      q = frameOf(hand.fingers.applyMatrix3(turn), hand.palm.applyMatrix3(turn)).multiply(rest);
      want.sub(hand.grip.clone().applyQuaternion(q));
    }
    const bend = elbowAt(upper.position, want, lower.position.length(), end.position.length(), pole.applyMatrix3(turn));
    const qUpper = new THREE.Quaternion().setFromUnitVectors(upperDir, v().copy(bend).sub(upper.position).normalize());
    const qLower = new THREE.Quaternion().setFromUnitVectors(lowerDir.clone().applyQuaternion(qUpper), v().copy(want).sub(bend).normalize()).multiply(qUpper);
    if (q) {
      // The forearm rolls half way with the hand, so the wrist is never wrung.
      const rel = qLower.clone().invert().multiply(q);
      const roll = 2 * Math.atan2(lowerDir.x * rel.x + lowerDir.y * rel.y + lowerDir.z * rel.z, rel.w);
      qLower.multiply(new THREE.Quaternion().setFromAxisAngle(lowerDir, Math.atan2(Math.sin(roll), Math.cos(roll)) * 0.5));
    } else {
      // Feet flat, toes ahead and a little out.
      q = new THREE.Quaternion().setFromRotationMatrix(toBody.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI)));
    }
    upper.quaternion.copy(qUpper);
    lower.quaternion.copy(qUpper.clone().invert().multiply(qLower));
    end.quaternion.copy(qLower.clone().invert().multiply(q));
  }

  dispose(): void {
    this.fig.root.removeFromParent();
    this.fig.dispose();
  }
}
