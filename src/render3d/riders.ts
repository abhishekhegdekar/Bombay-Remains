import * as THREE from 'three';
import { driverPlace, type CarStyle } from './cars';
import { GeoBuilder } from './geo';
import { JEEP_SEAT } from './props';
import { Figure, type Look } from './rig';
import { LOOKS } from './familyLooks';
import { driverSeat, sitting, takeSeat, type SeatPose } from './seating';

/**
 * Whoever drives the player's ride, as a real person (rig.ts) rather than a shape baked into the
 * bodywork: seated by placing hips, hands and feet, with the knees and elbows bending to suit. The
 * head turns into corners and the shoulders go with it, while the hands stay on the bars.
 */
export interface SeatSpec extends SeatPose {
  look: Look;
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
  return { ...driverSeat(style, len), look: { ...look, height: (look.height ?? 1) * driverPlace(style, len).size }, indoors: true };
}

const TOURIST: Look = { ...LOOKS.raj, hairStyle: 'short', top: '#3f7fd0', top2: '#33679f', topStyle: 'office', extras: ['watch'], scarf: undefined };

/** How the rider of each ride sits and what they wear. */
export function seatFor(id: string): SeatSpec | null {
  switch (id) {
    case 'scooter':
      return { look: rider('#f0ebde', '#c8281f', { topStyle: 'office', legs: '#4a5468' }), x: 0, hipY: 0.955, hipZ: 0.2, lean: 0.06, hand: [0.29, 1.12, -0.44], foot: [0.1, 0.45, -0.2], splay: 0.35 };
    case 'bike':
      return { look: rider('#2b4a8a', '#c9ccd2'), x: 0, hipY: 0.985, hipZ: 0.24, lean: 0.12, hand: [0.315, 1.115, -0.37], foot: [0.16, 0.42, 0.1], splay: 0.4 };
    case 'sportsbike':
      return { look: rider('#1a1b20', '#f2c230', { legs: '#17181c', top2: '#22a35a' }), x: 0, hipY: 0.985, hipZ: 0.32, lean: 0.72, hand: [0.27, 0.975, -0.41], foot: [0.17, 0.5, 0.36], splay: 0.45 };
    case 'auto': case 'eauto':
      return { look: LOOK_AUTO, x: 0, hipY: 0.85, hipZ: 0.03, lean: 0.04, hand: [0.31, 1.0, -0.455], foot: [0.15, 0.47, -0.42], splay: 0.45 };
    case 'jeep':
      return { look: TOURIST, x: JEEP_SEAT.x, hipY: JEEP_SEAT.hipY, hipZ: JEEP_SEAT.hipZ, lean: -JEEP_SEAT.recline, hand: [0.165, JEEP_SEAT.wheelY + 0.03, JEEP_SEAT.wheelZ - 0.015], wheel: JEEP_SEAT.tilt, foot: [0.12, JEEP_SEAT.floor + 0.09, JEEP_SEAT.hipZ - 0.72], splay: 0.3 };
    case 'hatch': return inCar('hatch', 3.7, { ...TOURIST, top: '#8a4a5c', top2: '#71394a' });
    case 'suv': return inCar('suv', 4.5, TOURIST);
    case 'cab': return inCar('classic', 4.05, { ...LOOK_AUTO, top: '#d9d2bf', top2: '#c2b99f' });
    case 'van': return inCar('van', 5, { ...LOOK_AUTO, top: '#b5452f', top2: '#93351f', hairStyle: 'cap' });
    default: return null;
  }
}

export class Rider {
  private readonly fig: Figure;
  private turned = 0;

  /** The rider of this ride, or null for one whose people sit there already (Raj's own SUV). */
  static of(id: string, mat: THREE.Material, as?: Look): Rider | null {
    const made = seatFor(id);
    if (!made) return null;
    // Somebody of the story at the wheel is seen close to: the whole of them, at the size the seat takes.
    const spec = as ? { ...made, look: { ...as, height: made.look.height }, indoors: false } : made;
    const fine = GeoBuilder.leafFine;
    if (spec.indoors) GeoBuilder.leafFine = false;
    else if (as) GeoBuilder.leafFine = true;
    try {
      return new Rider(spec, mat);
    } finally {
      GeoBuilder.leafFine = fine;
    }
  }

  private constructor(private readonly spec: SeatSpec, mat: THREE.Material) {
    const f = this.fig = new Figure({ ...spec.look, rightArm: true, fist: undefined }, mat);
    f.setFingers('L', 0.7, 0.92, 0.95);
    f.setFingers('R', 0.7, 0.92, 0.95);
    takeSeat(f, spec);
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
    sitting(this.fig, this.spec, turn);
  }

  dispose(): void {
    this.fig.root.removeFromParent();
    this.fig.dispose();
  }
}
