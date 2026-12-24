import * as THREE from 'three';
import type { VehicleId } from '../data/vehicles';
import { VEHICLES } from '../data/vehicles';

/**
 * Camera views the player can pick.
 *
 * Driving: `top` is the game's classic high angle. `chase` sits low behind the ride and looks down
 * the road, the way open-world games follow a car. `cockpit` puts the camera at the driver's eyes,
 * with a dashboard, wheel (or handlebars), pillars and bonnet in view (see cockpit.ts).
 *
 * On foot: `top` is the classic view; `third` is over Raj's right shoulder, and walking is
 * relative to where the camera looks.
 *
 * The game's world is the same in every view: lanes, hits and spawns never change, only the eye.
 */
export type DriveView = 'top' | 'chase' | 'cockpit';
export type FootView = 'top' | 'third';

export const DRIVE_VIEWS: readonly DriveView[] = ['top', 'chase', 'cockpit'];
export const FOOT_VIEWS: readonly FootView[] = ['top', 'third'];

export const VIEW_NAMES: Record<DriveView | FootView, string> = {
  top: 'Top view',
  chase: 'Chase view',
  cockpit: 'Cockpit view',
  third: 'Third person',
};

export function nextDriveView(v: DriveView): DriveView {
  return DRIVE_VIEWS[(DRIVE_VIEWS.indexOf(v) + 1) % DRIVE_VIEWS.length]!;
}

export function nextFootView(v: FootView): FootView {
  return FOOT_VIEWS[(FOOT_VIEWS.indexOf(v) + 1) % FOOT_VIEWS.length]!;
}

/**
 * How far ahead rows of obstacles appear, per view. The top view sees about 46 m of road; the low
 * views see down the road into the haze, so rows appear further out and come out of the fog
 * instead of popping in.
 */
export function viewAheadFor(v: DriveView, low = false): number {
  return v === 'top' ? 46 : low ? 70 : 96;
}

/**
 * The fog in the low views: where it starts and where it hides everything (metres from the eye).
 * `f` is the map's fog factor (1 normal, lower is thicker). On Low graphics the haze closes in
 * sooner, so phones draw fewer blocks of street ahead.
 */
export function lowViewFog(f: number, low: boolean): { near: number; far: number } {
  return low ? { near: 10 + 20 * f, far: 46 + 52 * f } : { near: 14 + 26 * f, far: 62 + 78 * f };
}

/** What kind of seat the driver has: a car's, an auto-rickshaw's bench or a two-wheeler's saddle. */
export type SeatKind = 'car' | 'open' | 'auto' | 'bike';

export function seatKind(id: VehicleId): SeatKind {
  if (id === 'auto' || id === 'eauto') return 'auto';
  if (id === 'scooter' || id === 'bike' || id === 'sportsbike') return 'bike';
  if (id === 'jeep') return 'open';
  return 'car';
}

/**
 * The driver's eye in the ride's own space (x right, y up, nose towards -z). Indian cars are
 * right-hand drive, so the driver sits right of centre; autos and two-wheelers are driven from the
 * middle.
 */
export function cockpitEye(id: VehicleId, out = new THREE.Vector3()): THREE.Vector3 {
  const d = VEHICLES[id];
  switch (seatKind(id)) {
    case 'auto':
      return out.set(0, 1.28, -d.length * 0.16);
    case 'bike':
      return out.set(0, 1.42, d.length * 0.06);
    default: {
      const tall = id === 'suv' || id === 'rig' || id === 'jeep' ? 0.26 : id === 'van' ? 0.36 : 0;
      return out.set(d.width * 0.21, 1.16 + tall, -d.length * 0.06);
    }
  }
}

/** Everything the chase camera needs to know about the ride this frame. */
export interface ChaseTarget {
  x: number;
  y: number;
  z: number;
  /** The ride's yaw (radians, 0 = straight down the road). */
  yaw: number;
  /** 0 at cruising speed, 1 at full boost. */
  speedK: number;
  length: number;
  /** How tall the ride is, for how high the camera sits. */
  height: number;
}

/**
 * The chase camera: low behind the ride, looking past it down the road. It trails the ride a
 * little on lane changes, so the car slides across the screen and the view swings after it; it
 * pulls back and drops a touch as speed builds.
 */
export class ChaseCam {
  readonly pos = new THREE.Vector3();
  readonly look = new THREE.Vector3();
  private camX = 0;
  private lookX = 0;
  private started = false;

  reset(): void {
    this.started = false;
  }

  /** Where the camera wants to be for a target, with no smoothing (for tests and the first frame). */
  static want(t: ChaseTarget, pos: THREE.Vector3, look: THREE.Vector3): void {
    // High enough to see over the ride to the road 10 to 40 m ahead (where the potholes and coins
    // are), with the ride low in the frame rather than in the middle of it.
    const back = t.length * 0.5 + 5.2 + t.speedK * 1.4;
    const up = t.height + 2.5 - t.speedK * 0.2;
    pos.set(t.x - Math.sin(t.yaw) * back * 0.15, t.y + up, t.z + back);
    look.set(t.x, t.y, t.z - 17);
  }

  update(dt: number, t: ChaseTarget): void {
    ChaseCam.want(t, this.pos, this.look);
    if (!this.started) {
      this.started = true;
      this.camX = this.pos.x;
      this.lookX = this.look.x;
    }
    // The eye trails the ride sideways; the aim follows faster, so the view swings into a lane change.
    this.camX += (this.pos.x - this.camX) * Math.min(1, dt * 3.2);
    this.lookX += (this.look.x - this.lookX) * Math.min(1, dt * 7);
    if (Math.abs(this.camX - this.pos.x) > 5) this.camX = this.pos.x;
    if (Math.abs(this.lookX - this.look.x) > 5) this.lookX = this.look.x;
    this.pos.x = this.camX;
    this.look.x = this.lookX;
  }
}

/** How the camera is turned by hand while driving: a glance round that comes back when it is let go. */
export class Glance {
  yaw = 0;
  pitch = 0;
  /** `x`, `y`: the right stick, -1..1. `most`: how far round, radians. */
  update(dt: number, x: number, y: number, most: number): void {
    const k = Math.min(1, dt * 6);
    this.yaw += (-x * most - this.yaw) * k;
    this.pitch += (y * 0.3 - this.pitch) * k;
    if (Math.abs(this.yaw) < 1e-3) this.yaw = 0;
    if (Math.abs(this.pitch) < 1e-3) this.pitch = 0;
  }
}

/** The top view turned by hand: this far round each way, and from this low to this steep, radians. */
export const TOP_TURN = { most: 0.95, low: 0.62, high: 1.22 } as const;

/**
 * The on-foot third-person camera: over Raj's right shoulder, `yaw` radians round from looking up
 * the level (towards -z) and `pitch` radians down on him. It slides in when a wall stands between it
 * and Raj, using the level's own wall test, so it never ends up inside a wall or behind one.
 */
export class ShoulderCam {
  /** The tilt it starts with. */
  static readonly REST = 0.083;
  /** Where the camera looks round Raj (radians; 0 looks towards -z). */
  yaw = 0;
  /** How far down it looks (below 0: up from near the ground). */
  pitch = ShoulderCam.REST;
  /** Distance from Raj's shoulder, eased in when walls are close. */
  dist = 3.4;
  /** How far off it stands with nothing in the way: the mouse wheel's. */
  full = 3.4;
  readonly pos = new THREE.Vector3();
  readonly look = new THREE.Vector3();
  static readonly FULL = 3.4;
  static readonly MIN = 0.9;
  static readonly HEIGHT = 1.75;
  /** Over the right shoulder: this far to Raj's right. */
  static readonly SIDE = 0.55;
  /** How far it can be tipped up and down. */
  static readonly UP = -0.38;
  static readonly DOWN = 0.95;
  static readonly NEAR = 2.2;
  static readonly WIDE = 5;

  /** Turns and tips it by hand, radians. */
  turn(dYaw: number, dPitch: number): void {
    this.yaw += dYaw;
    this.pitch = Math.max(ShoulderCam.UP, Math.min(ShoulderCam.DOWN, this.pitch + dPitch));
  }

  /** Nearer or further off, metres. */
  zoom(by: number): void {
    this.full = Math.max(ShoulderCam.NEAR, Math.min(ShoulderCam.WIDE, this.full + by));
  }

  /**
   * Places the camera for Raj at scene (x, z). `blocked(x, z)` says whether a scene point is in a
   * wall. The camera steps back from the shoulder until it would hit one. `roof`: the ceiling.
   */
  update(dt: number, x: number, z: number, blocked: (x: number, z: number) => boolean, roof = Infinity): void {
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    // Right of the view direction.
    const rx = -fz;
    const rz = fx;
    const sx = x + rx * ShoulderCam.SIDE;
    const sz = z + rz * ShoulderCam.SIDE;
    const flat = Math.cos(this.pitch);
    const rise = Math.sin(this.pitch);
    let reach = this.full;
    // Neither through the ceiling nor into the floor.
    if (rise > 0.02) reach = Math.min(reach, Math.max(ShoulderCam.MIN, (roof - 0.25 - EYE) / rise));
    else if (rise < -0.02) reach = Math.min(reach, (EYE - 0.3) / -rise);
    for (let d = 0.3; d <= reach; d += 0.15) {
      if (blocked(sx - fx * d * flat, sz - fz * d * flat)) {
        reach = Math.max(ShoulderCam.MIN, d - 0.35);
        break;
      }
    }
    // Pull in at once (never through a wall); ease back out.
    this.dist = reach < this.dist ? reach : this.dist + (reach - this.dist) * Math.min(1, dt * 2.5);
    const back = this.dist * flat;
    this.pos.set(sx - fx * back, EYE + rise * this.dist + Math.max(0, ShoulderCam.FULL - this.dist) * 0.16 * flat, sz - fz * back);
    this.look.set(sx + fx * 6 * flat, EYE - rise * 6, sz + fz * 6 * flat);
  }

  /** Turns a stick or key push (right, up) into a scene direction (x, z) relative to the camera. */
  toWorld(ix: number, iy: number, out: { x: number; z: number }): void {
    turned(this.yaw, ix, iy, out);
  }
}

/** The height the shoulder camera turns about. */
const EYE = 1.65;

/** A push (right, up) seen by a camera `yaw` round, as a scene direction. */
export function turned(yaw: number, ix: number, iy: number, out: { x: number; z: number }): void {
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  out.x = -fz * ix + fx * iy;
  out.z = fx * ix + fz * iy;
}
