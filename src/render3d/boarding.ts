import * as THREE from 'three';
import type { CarBox, WayOut } from '../systems/leave';
import { GeoBuilder } from './geo';
import type { Dog, Figure } from './rig';

/**
 * Getting into the parked SUV. The car is one solid mesh, so each door is drawn only while it is
 * open: a dark opening over the closed panel, and the door itself swung out on its front hinge.
 * `boardPose` walks a figure through it: a hand on the handle, a foot up, turning into the seat.
 *
 * The SUV faces -z in its own frame; `side` is 1 for its right (the driver's), -1 for its left.
 */

export type Side = 1 | -1;

/** A seat: which door it is reached through, and where it is in the car. */
export interface Seat {
  side: Side;
  rear: boolean;
  x: number;
  y: number;
  z: number;
}

export const SEATS = {
  raj: { side: 1, rear: false, x: 0.42, y: 0.31, z: -0.25 },
  tanvi: { side: -1, rear: false, x: -0.42, y: 0.33, z: -0.25 },
  lara: { side: -1, rear: true, x: -0.3, y: 0.5, z: 0.75 },
  sheru: { side: 1, rear: true, x: 0.05, y: 0.62, z: 0.85 },
} satisfies Record<string, Seat>;

const HALF_W = 0.95;
const HALF_L = 2.4;
/** Hinge positions along the car, front and rear doors, and how long a door is. */
const HINGE = { front: -0.8, rear: 0.22 };
const DOOR_LEN = 0.92;

const smooth = (a: number, b: number, v: number): number => {
  const u = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

/** How far a door stands open while someone `k` of the way into their seat uses it. */
export const doorOpen = (k: number): number => smooth(0.06, 0.3, k) * (1 - smooth(0.8, 0.98, k));

export class ParkedCar {
  private readonly doors: Array<{ side: Side; rear: boolean; group: THREE.Group; hinge: THREE.Group; open: number }> = [];
  private readonly geos: THREE.BufferGeometry[] = [];
  /** The cabin seen through an open door, lit by its own roof lamp. */
  private readonly lit = new THREE.MeshBasicMaterial({ vertexColors: true });

  constructor(readonly group: THREE.Group, private readonly mat: THREE.Material, private readonly paint: string, readonly levelWidth: number) {}

  /** A point in the car's frame, in the level's x/y plane. */
  private level(lx: number, lz: number): [number, number] {
    const g = this.group;
    const c = Math.cos(g.rotation.y);
    const s = Math.sin(g.rotation.y);
    return [g.position.x + lx * c + lz * s + this.levelWidth / 2, -(g.position.z - lx * s + lz * c)];
  }

  get box(): CarBox {
    const across = Math.abs(Math.sin(this.group.rotation.y)) > 0.5;
    const [x, y] = this.level(0, 0);
    return { x, y, hw: across ? HALF_L : HALF_W, hd: across ? HALF_W : HALF_L };
  }

  /** Where to stand for a seat's door, facing it: just behind the swing of the door. */
  way(seat: Seat): WayOut {
    const lz = (seat.rear ? HINGE.rear : HINGE.front) + DOOR_LEN + 0.06;
    const [x, y] = this.level(seat.side * (HALF_W + 0.42), lz);
    const [tx, ty] = this.level(0, lz - 0.25);
    return { x, y, face: Math.atan2(ty - y, tx - x), board: true };
  }

  /** Scene position of a seat. */
  seatAt(seat: Seat, out: THREE.Vector3): THREE.Vector3 {
    const [x, y] = this.level(seat.x, seat.z);
    return out.set(x - this.levelWidth / 2, seat.y, -y);
  }

  /** The yaw of a figure (+z ahead) sitting in the car. */
  get seatYaw(): number {
    return this.group.rotation.y + Math.PI;
  }

  /** Swings a door to `open` (0..1); shut doors cost nothing. */
  setDoor(seat: Seat, open: number): void {
    let d = this.doors.find((q) => q.side === seat.side && q.rear === seat.rear);
    if (!d) {
      if (open <= 0) return;
      d = this.makeDoor(seat.side, seat.rear);
    }
    d.open = open;
    d.group.visible = open > 0.01;
    d.hinge.rotation.y = d.side * open * 1.05;
  }

  shutAll(): void {
    for (const d of this.doors) {
      d.open = 0;
      d.group.visible = false;
    }
  }

  private makeDoor(side: Side, rear: boolean): { side: Side; rear: boolean; group: THREE.Group; hinge: THREE.Group; open: number } {
    const group = new THREE.Group();
    group.position.set(side * (HALF_W + 0.004), 0, rear ? HINGE.rear : HINGE.front);
    const mesh = (b: GeoBuilder, parent: THREE.Object3D, mat: THREE.Material): void => {
      const geo = b.build();
      this.geos.push(geo);
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = mat === this.mat;
      parent.add(m);
    };
    const L = DOOR_LEN;
    // The opening: a dark cabin behind the closed panel, the sill and the edge of the seat in it.
    const hole = new GeoBuilder();
    hole.box(0.02, 0.76, L, 0, 0.86, L / 2, '#33291e');
    hole.box(0.02, 0.5, L * 0.9, -side * 0.07, 1.48, L / 2 + 0.02, '#4a3b2a', 0, 0, side * 0.2);
    hole.box(0.05, 0.05, L, side * 0.005, 0.5, L / 2, '#3a3c3e');
    hole.box(0.03, 0.3, 0.42, side * 0.004, 0.84, L * 0.62, '#6a5236');
    mesh(hole, group, this.lit);
    // The door: an outer skin in the car's paint, a dark lining, the window frame, handle and seams.
    const hinge = new THREE.Group();
    const b = new GeoBuilder();
    b.box(0.05, 0.72, L - 0.02, side * 0.02, 0.87, L / 2, this.paint);
    b.box(0.03, 0.66, L - 0.08, -side * 0.02, 0.87, L / 2, '#2a2826');
    b.box(0.05, 0.05, L * 0.4, -side * 0.05, 0.98, L * 0.5, '#4a4238');
    b.box(0.04, 0.05, L - 0.02, side * 0.005, 1.25, L / 2, '#1e1f20');
    b.box(0.035, 0.05, L * 0.78, -side * 0.1, 1.76, L * 0.56, '#1e1f20');
    b.box(0.035, 0.54, 0.05, -side * 0.05, 1.5, 0.1, '#1e1f20', 0.3, 0, side * 0.2);
    b.box(0.035, 0.52, 0.05, -side * 0.05, 1.5, L - 0.05, '#1e1f20', 0, 0, side * 0.2);
    b.box(0.03, 0.04, 0.14, side * 0.055, 1.08, L - 0.14, '#b8bcc0');
    mesh(b, hinge, this.mat);
    group.add(hinge);
    this.group.add(group);
    const d = { side, rear, group, hinge, open: 0 };
    this.doors.push(d);
    return d;
  }

  dispose(): void {
    for (const g of this.geos) g.dispose();
    this.lit.dispose();
  }
}

const seatV = new THREE.Vector3();
const lerp = THREE.MathUtils.lerp;
const turnLerp = (a: number, b: number, u: number): number => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * u;

/**
 * Lays the climb into the seat over a standing pose. `r` is what carries the figure. (x, z, yaw) is where the figure stands at the
 * door; `k` runs 0 to 1. Returns false once the body is inside and the seated figure should show.
 */
export function boardPose(fig: Figure, r: THREE.Object3D, car: ParkedCar, seat: Seat, k: number, x: number, z: number, yaw: number, height = 1): boolean {
  const reach = smooth(0, 0.12, k) * (1 - smooth(0.32, 0.5, k));
  const step = smooth(0.3, 0.6, k);
  const sit = smooth(0.46, 0.84, k);
  car.seatAt(seat, seatV);
  const move = smooth(0.28, 0.8, k);
  r.position.set(lerp(x, seatV.x, move), lerp(0, seatV.y - 0.4 * height, sit) + Math.sin(move * Math.PI) * 0.14, lerp(z, seatV.z, move));
  r.rotation.y = turnLerp(yaw, car.seatYaw, smooth(0.38, 0.82, k));
  // The near leg goes up on the sill first, the other follows as he drops into the seat.
  const lead = seat.side > 0 ? fig.legL : fig.legR;
  const leadShin = seat.side > 0 ? fig.shinL : fig.shinR;
  const trail = seat.side > 0 ? fig.legR : fig.legL;
  const trailShin = seat.side > 0 ? fig.shinR : fig.shinL;
  lead.rotation.x = lerp(lead.rotation.x, -1.45, Math.max(step, sit));
  leadShin.rotation.x = lerp(leadShin.rotation.x, 1.4, Math.max(step, sit));
  trail.rotation.x = lerp(trail.rotation.x, -1.45, sit);
  trailShin.rotation.x = lerp(trailShin.rotation.x, 1.4, sit);
  // Ducks under the roof line on the way in.
  const duck = Math.sin(smooth(0.3, 0.9, k) * Math.PI);
  fig.torso.rotation.x += duck * 0.5;
  fig.head.rotation.x += duck * 0.15;
  // One hand on the handle, then on the frame to pull up by; the other loose.
  const arm = seat.side > 0 ? fig.armR : fig.armL;
  const fore = seat.side > 0 ? fig.foreR : fig.foreL;
  const other = seat.side > 0 ? fig.armL : fig.armR;
  const otherFore = seat.side > 0 ? fig.foreL : fig.foreR;
  const h = Math.max(reach, step * (1 - sit));
  arm.rotation.set(lerp(lerp(arm.rotation.x, -0.35, sit), -1.05 - step * 0.4, h), 0, lerp(arm.rotation.z * (1 - sit), 0, h));
  fore.rotation.set(lerp(lerp(fore.rotation.x, -0.7, sit), -0.45, h), 0, 0);
  other.rotation.set(lerp(other.rotation.x, -0.35, sit), 0, other.rotation.z);
  otherFore.rotation.set(lerp(otherFore.rotation.x, -0.7, sit), 0, 0);
  return k < 0.86;
}

/** Sheru needs no hand: a crouch, a leap over the sill and he is in. Returns false once inside. */
export function dogBoard(dog: Dog, car: ParkedCar, seat: Seat, k: number, x: number, z: number, yaw: number): boolean {
  car.seatAt(seat, seatV);
  const crouch = smooth(0.2, 0.36, k) * (1 - smooth(0.36, 0.44, k));
  const jump = Math.max(0, Math.min(1, (k - 0.38) / 0.3));
  const r = dog.root;
  r.position.set(lerp(x, seatV.x, jump), lerp(0, seatV.y, jump) + Math.sin(jump * Math.PI) * 0.32 - crouch * 0.05, lerp(z, seatV.z, jump));
  r.rotation.y = yaw;
  r.rotation.x = jump > 0 && jump < 1 ? -0.55 * Math.cos(jump * Math.PI) : crouch * 0.1;
  return jump < 0.98;
}

/** A soft round glow, for light pools and lamps. */
export function glowTexture(): THREE.DataTexture {
  const n = 48;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.min(1, Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2));
    const v = Math.round(255 * Math.pow(1 - d, 2));
    data.set([255, 255, 255, v], (y * n + x) * 4);
  }
  const t = new THREE.DataTexture(data, n, n);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
