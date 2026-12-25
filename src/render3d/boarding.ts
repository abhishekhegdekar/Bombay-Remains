import * as THREE from 'three';
import type { Post } from '../systems/family';
import type { CarBox, WayOut } from '../systems/leave';
import { BONNET, DOOR, openRide } from './carDoors';
import { GlassMaterial } from './finish';
import type { Dog } from './dogRig';
import type { Figure } from './rig';
import { driverSeat, limb, passengerSeat, type SeatPose } from './seating';

/**
 * Getting into the parked SUV: its doors swing open on the real cabin, whose roof lamp comes on,
 * and `boardPose` takes a figure through it: a hand on the handle, a step into the doorway, one foot
 * in, down onto the seat, the other foot, and the door pulled shut. It ends exactly in the pose the
 * family sits in, so the two can be swapped without a jump.
 *
 * The SUV faces -z in its own frame; `side` is 1 for its right (the driver's), -1 for its left.
 */

export type Side = 1 | -1;

/** A seat: which door it is reached through, and how somebody sits there. */
export interface Seat {
  side: Side;
  rear: boolean;
  pose: SeatPose;
}

const SUV_LEN = 4.6;
const bench = passengerSeat('suv', SUV_LEN, 1, 0);

/** The places `seatFamily` (rig.ts) puts them in. */
export const SEATS = {
  raj: { side: 1, rear: false, pose: driverSeat('suv', SUV_LEN) },
  tanvi: { side: -1, rear: false, pose: passengerSeat('suv', SUV_LEN, 0, -0.425, 0.95) },
  lara: { side: 1, rear: true, pose: passengerSeat('suv', SUV_LEN, 1, 0.5, 0.66) },
  sheru: { side: -1, rear: true, pose: { ...bench, hipY: bench.hipY - 0.085, hipZ: bench.hipZ - 0.02 } },
} satisfies Record<string, Seat>;

const HALF_W = 0.95;
const HALF_L = 2.4;
/** How far a door swings (radians). */
const SWING = 1.12;

/** How far the bonnet goes up (radians), and where along the car the battery is. */
const LID = 0.95;
const WORK = { z: -1.72 } as const;

const smooth = (a: number, b: number, v: number): number => {
  const u = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

/** How far a door stands open while someone `k` of the way into their seat uses it. */
export const doorOpen = (k: number): number => smooth(0.07, 0.27, k) * (1 - smooth(0.87, 0.985, k));

interface Leaf { side: Side; rear: boolean; hinge: THREE.Group; open: number }

export class ParkedCar {
  private readonly doors: Leaf[] = [];
  /** The cabin, lit by its own roof lamp: `openRide` paints that light in, this only turns it up. */
  private readonly lit = new THREE.MeshBasicMaterial({ vertexColors: true });
  private readonly glass = new GlassMaterial();

  private readonly bonnet = new THREE.Group();
  private readonly bay: THREE.Mesh;
  private lifted = 0;

  constructor(readonly group: THREE.Group, mat: THREE.Material, paint: string, readonly levelWidth: number, fog: THREE.Color) {
    const ride = openRide(paint);
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D): void => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.castShadow = m === mat;
      if (m === this.glass) mesh.renderOrder = 3;
      to.add(mesh);
    };
    add(ride.shell, mat, group);
    add(ride.cabin, this.lit, group);
    add(ride.glass, this.glass, group);
    for (const d of ride.doors) {
      const hinge = new THREE.Group();
      hinge.position.copy(d.hinge);
      add(d.body, mat, hinge);
      add(d.glass, this.glass, hinge);
      group.add(hinge);
      this.doors.push({ side: d.side, rear: d.rear, hinge, open: 0 });
    }
    add(ride.bonnet, mat, this.bonnet);
    this.bonnet.position.set(0, BONNET.y, BONNET.hinge);
    this.bay = new THREE.Mesh(ride.bay, mat);
    this.bay.visible = false;
    group.add(this.bonnet, this.bay);
    this.glass.setSky(fog.clone().lerp(new THREE.Color('#5a6a7c'), 0.18), fog.clone().lerp(new THREE.Color('#8a8070'), 0.12), false);
    this.light();
  }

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

  /** Where to stand for a seat's door, facing its handle: just behind the swing of the door. */
  way(seat: Seat): WayOut {
    const end = (seat.rear ? DOOR.rear : DOOR.front).to;
    const [x, y] = this.level(seat.side * (HALF_W + 0.5), end + 0.28);
    const [tx, ty] = this.level(seat.side * 0.8, end - 0.25);
    return { x, y, face: Math.atan2(ty - y, tx - x), board: true };
  }

  /** Scene position of a seat. */
  seatAt(seat: Seat, out: THREE.Vector3): THREE.Vector3 {
    const p = seat.pose;
    return this.group.localToWorld(out.set(p.x, p.hipY, p.hipZ));
  }

  /** The yaw of a figure (+z ahead) sitting in the car. */
  get seatYaw(): number {
    return this.group.rotation.y + Math.PI;
  }

  private leaf(seat: Seat): Leaf {
    return this.doors.find((q) => q.side === seat.side && q.rear === seat.rear)!;
  }

  /** Swings a door to `open` (0..1). */
  setDoor(seat: Seat, open: number): void {
    const d = this.leaf(seat);
    if (d.open === open) return;
    d.open = open;
    d.hinge.rotation.y = d.side * open * SWING;
    this.light();
  }

  /** A place on a door as it stands now, in the car's frame: `along` from its hinge, at a height, `out` from its skin. */
  onDoor(seat: Seat, along: number, y: number, out: number, to: THREE.Vector3): THREE.Vector3 {
    const { hinge } = this.leaf(seat);
    return to.set(seat.side * out, y, along).applyAxisAngle(UP, hinge.rotation.y).add(hinge.position);
  }

  /** The bonnet goes up while there is work to do under it, and is let down again after. */
  lift(up: boolean, dt: number): void {
    const to = up ? 1 : 0;
    if (this.lifted === to) return;
    this.lifted += Math.sign(to - this.lifted) * Math.min(Math.abs(to - this.lifted), dt * (up ? 1.5 : 2.2));
    this.bonnet.rotation.x = smooth(0, 1, this.lifted) * LID;
    this.bay.visible = this.lifted > 0.01;
  }

  /** Where somebody stands to work under the bonnet, at the left wing, and where a child waits by them. */
  get bench(): Post {
    const [x, y] = this.level(-1.33, WORK.z + 0.02);
    const [tx, ty] = this.level(0, WORK.z);
    const [lx, ly] = this.level(-1.36, WORK.z + 1.15);
    return { x, y, face: Math.atan2(ty - y, tx - x), lara: { x: lx, y: ly } };
  }

  /** Leaning in over the wing: the left hand holds a lead to the battery, the right turns the wrench on it. */
  workAt(fig: Figure, k: number, t: number): void {
    fig.torso.rotation.x += 0.78 * k;
    fig.torso.rotation.y *= 1 - k;
    fig.head.rotation.x += 0.12 * k;
    fig.head.rotation.y *= 1 - k * 0.8;
    // A few turns of the wrench, a look, and on.
    const beat = t % 3.4;
    const turn = beat < 2.4 ? Math.sin(beat * 5.2) * 0.5 : 0;
    this.group.updateMatrixWorld(true);
    fig.root.updateMatrixWorld(true);
    const world = (x: number, y: number, z: number): THREE.Vector3 => this.group.localToWorld(new THREE.Vector3(x, y, z));
    const way = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).transformDirection(this.group.matrixWorld);
    // (Facing the car from its left, her wrench hand is the one nearer the nose.)
    fig.handOn('R', { at: world(-0.66, 1.12 + Math.abs(turn) * 0.02, WORK.z - 0.12 + turn * 0.09), fingers: way(1, -0.35, 0.1), palm: way(0.1, -1, 0.3), pole: way(-0.6, 0.2, -1) }, k, [0.85, 0.95, 1]);
    fig.handOn('L', { at: world(-0.55, 1.07, WORK.z + 0.22), fingers: way(0.8, -0.8, 0.1), palm: way(-0.1, -0.5, -1), pole: way(-0.6, 0.1, 1) }, k, [0.6, 0.6, 0.65]);
  }

  shutAll(): void {
    this.lifted = 0;
    this.bonnet.rotation.x = 0;
    this.bay.visible = false;
    for (const d of this.doors) {
      d.open = 0;
      d.hinge.rotation.y = 0;
    }
    this.light();
  }

  /** The roof lamp comes on with a door. Behind shut doors a little of the outside still gets in. */
  private light(): void {
    this.lit.color.setScalar(0.12 + 0.75 * Math.min(1, Math.max(...this.doors.map((d) => d.open)) * 3));
  }

  dispose(): void {
    this.lit.dispose();
    this.glass.dispose();
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const lerp = THREE.MathUtils.lerp;
const turnLerp = (a: number, b: number, u: number): number => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * u;
const [here, at, one, two] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const ride = new THREE.Matrix4();

/** A foot on its way from one place to the next, lifted by `lift` in between. */
const swing = (from: THREE.Vector3, to: THREE.Vector3, u: number, lift: number): THREE.Vector3 => {
  from.lerp(to, u);
  from.y += Math.sin(u * Math.PI) * lift;
  return from;
};

/**
 * Lays the climb into the seat over a standing pose. `r` is what carries the figure; (x, z, yaw) is
 * where it stands at the door; `k` runs 0 to 1. Returns false once it sits and the door is shut, when
 * the seated figure takes its place.
 */
export function boardPose(fig: Figure, r: THREE.Object3D, car: ParkedCar, seat: Seat, k: number, x: number, z: number, yaw: number): boolean {
  if (k >= 1) return false;
  const { side, rear, pose: p } = seat;
  car.group.updateMatrixWorld(true);
  ride.copy(car.group.matrixWorld).invert();
  const s = fig.root.scale.y;
  const span = rear ? DOOR.rear : DOOR.front;
  // Where the body goes, in the car's frame: from behind the door into the doorway, then onto the seat.
  here.set(x, 0, z).applyMatrix4(ride);
  const [step, sit] = [smooth(0.23, 0.46, k), smooth(0.5, 0.77, k)];
  const [dx, dz] = [side * 1.2, p.hipZ + 0.06];
  const stood = (fig.hips.position.y + fig.legL.position.y) * s;
  at.set(lerp(lerp(here.x, dx, step), p.x, sit), lerp(stood, p.hipY, sit) - stood + Math.sin(sit * Math.PI) * 0.03, lerp(lerp(here.z, dz, step), p.hipZ, sit));
  // Onto the seat hips last: the back goes in a little ahead of its own turn.
  r.position.copy(at).applyMatrix4(car.group.matrixWorld);
  const inward = car.seatYaw + side * 0.5;
  r.rotation.y = turnLerp(turnLerp(yaw, inward, smooth(0.25, 0.47, k)), car.seatYaw, smooth(0.52, 0.8, k));
  fig.hips.position.x *= 1 - step;
  fig.hips.rotation.set(0, 0, 0);
  // Head and shoulders duck under the roof and lean in before the hips follow.
  const duck = smooth(0.44, 0.58, k) * (1 - smooth(0.66, 0.84, k));
  const calm = 1 - smooth(0.2, 0.45, k);
  fig.torso.rotation.set(fig.torso.rotation.x * calm + lerp(0, p.lean, sit) + duck * 0.62, fig.torso.rotation.y * calm, fig.torso.rotation.z * calm + side * duck * 0.3);
  fig.head.rotation.set(fig.head.rotation.x * calm - p.lean * 0.85 * sit + duck * 0.12, fig.head.rotation.y * calm, fig.head.rotation.z * calm);
  r.updateMatrixWorld(true);

  // Feet: two steps to the doorway, the near one up into the car, and the other after it.
  const feet = [[fig.legL, fig.shinL, fig.footL], [fig.legR, fig.shinR, fig.footR]] as const;
  const plant = smooth(0.2, 0.26, k);
  if (plant > 0) {
    for (const [upper, lower, end] of feet) {
      const across = -Math.sign(upper.position.x);
      const first = across === -side;
      const hip = Math.abs(upper.position.x) * s;
      const ankle = 0.09 * s;
      // Where it stood, square to how he stood.
      one.set(Math.sign(upper.position.x) * hip, 0, 0).applyAxisAngle(UP, yaw).add(two.set(x, 0, z)).applyMatrix4(ride).setY(ankle);
      two.set(dx + across * hip * 1.15, ankle, dz - 0.04);
      swing(one, two, first ? smooth(0.23, 0.35, k) : smooth(0.33, 0.46, k), 0.07);
      two.set(p.x + across * p.foot[0], p.foot[1], p.foot[2]);
      swing(one, two, first ? smooth(0.46, 0.62, k) : smooth(0.7, 0.86, k), first ? 0.2 : 0.24);
      // Knees ahead of him, whichever way he is turned.
      const ahead = new THREE.Vector3(across * p.splay, 0.35, 0).add(two.set(0, 0, 1).applyAxisAngle(UP, r.rotation.y - car.group.rotation.y));
      limb(ride, upper, lower, end, one.clone(), ahead, null, plant);
    }
  }

  // Hands: the far one takes the handle and draws the door with it, rests on its frame, and shuts it from the seat.
  for (const [upper, lower, end] of [[fig.armL, fig.foreL, fig.handL], [fig.armR, fig.foreR, fig.handR]] as const) {
    const own = Math.sign(upper.position.x);
    const across = -own;
    const grip = fig.holdR.clone();
    if (own !== Math.sign(fig.armR.position.x)) grip.x *= -1;
    const seatHand = new THREE.Vector3(p.x + across * p.hand[0], p.hand[1], p.hand[2]);
    const rest = {
      fingers: p.lap ? new THREE.Vector3(-across * 0.35, -0.1, -1) : new THREE.Vector3(0, Math.cos(p.wheel ?? 0) * 0.6, -1),
      palm: p.lap ? new THREE.Vector3(-across * 0.15, -1, 0.1) : new THREE.Vector3(-across, 0, -0.35),
    };
    const settle = smooth(0.62, 0.82, k);
    const elbow = new THREE.Vector3(across * 0.6, -1, 0.35);
    if (across === side) {
      const long = span.to - span.from;
      const [handle, frame, pull] = [smooth(0, 0.08, k) * (1 - smooth(0.24, 0.32, k)), smooth(0.36, 0.47, k), smooth(0.8, 0.88, k) * (1 - smooth(0.94, 0.995, k))];
      if (handle > 0) limb(ride, upper, lower, end, car.onDoor(seat, long - 0.14, 1.08, 0.05, two).clone(), new THREE.Vector3(0, -1, 0.4), { fingers: new THREE.Vector3(-side, 0.1, -0.5), palm: new THREE.Vector3(-side * 0.4, 0.2, 1).negate(), grip }, handle);
      if (frame > 0) {
        const hand = car.onDoor(seat, Math.min(0.62, long * 0.6), rear ? 1.3 : 1.24, -0.02, two).clone().lerp(seatHand, settle);
        hand.lerp(car.onDoor(seat, long * 0.55, 0.93, -0.13, two), pull);
        limb(ride, upper, lower, end, hand, elbow, { fingers: new THREE.Vector3(0, 0, -1).lerp(rest.fingers, settle), palm: new THREE.Vector3(0, -1, 0).lerp(rest.palm, settle), grip }, frame);
      }
    } else {
      // The near one reaches in for the wheel (or the seat) to let him down by.
      const reach = smooth(0.46, 0.6, k);
      if (reach > 0) limb(ride, upper, lower, end, seatHand, elbow, { ...rest, grip }, reach);
    }
  }
  return true;
}

/** When Sheru is in, and the dog on the bench takes over. */
export const DOG_IN = 0.62;

/** Sheru needs no hand: a crouch, a leap over the sill and he is in. Returns false once inside. */
export function dogBoard(dog: Dog, car: ParkedCar, seat: Seat, k: number, x: number, z: number, yaw: number): boolean {
  const { side, pose: p } = seat;
  car.group.updateMatrixWorld(true);
  here.set(x, 0, z).applyMatrix4(ride.copy(car.group.matrixWorld).invert());
  const u = Math.max(0, Math.min(1, (k - 0.4) / (DOG_IN - 0.4)));
  // To the doorway while it opens, a crouch, and the leap.
  const come = smooth(0.16, 0.34, k);
  const crouch = smooth(0.3, 0.38, k) * (1 - smooth(0.39, 0.44, k));
  at.set(lerp(lerp(here.x, side * 1.5, come), p.x, u), lerp(0, p.hipY, u) + Math.sin(u * Math.PI) * 0.16 - crouch * 0.06, lerp(lerp(here.z, 0.95, come), p.hipZ, u));
  const r = dog.root;
  r.position.copy(at).applyMatrix4(car.group.matrixWorld);
  r.rotation.y = turnLerp(yaw, car.group.rotation.y - (side * Math.PI) / 2, come);
  r.rotation.x = u > 0 && u < 1 ? -0.5 * Math.cos(u * Math.PI) : crouch * 0.12;
  return u < 1;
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
