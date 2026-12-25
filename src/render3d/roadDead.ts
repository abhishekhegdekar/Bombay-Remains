import * as THREE from 'three';
import { ObstacleKind, OBSTACLES, ZOMBIE_KINDS } from '../data/obstacles';
import type { World } from '../systems/world';
import { blobStrength, type BlobLayer } from './blobs';
import { Ragdoll, RagdollPool } from './ragdoll';
import { Figure } from './rig';
import { zombieLook, zombiePose } from './zombieRig';
import { roadZombieKind } from './props';

/**
 * The dead on the road, near the ride. Far off they are drawn as part of the cheap street crowd; as
 * the ride comes up on them the nearest get the same full bodies as on foot: real faces, hands and
 * clothes. They shamble towards the ride, raise their arms, turn their heads after it and throw
 * themselves at it, and one that is rammed is flung by the blow and falls the way a body falls.
 *
 * The rules keep each of them at one spot on the road. Here it starts a little further off and
 * walks up to that spot, so it is exactly there when the ride arrives.
 */

type Obstacle = World['obstacles'][number];

/** How far ahead of the ride the full bodies take over from the crowd (m), and how far behind they last. */
const NEAR = 48;
const PAST = 14;
/** How much further off a zombie stands per metre between it and the ride: its walk up to its spot. */
const CREEP = 0.055;
/** How the three of a horde stand: across, along the road, and how much later in the list of looks. */
export const HORDE_SPOTS: ReadonlyArray<readonly [number, number, number]> = [[-1.15, 0.15, 0], [0.05, -0.3, 2], [1.15, 0.25, 4]];
const ALONE: ReadonlyArray<readonly [number, number, number]> = [[0, 0, 0]];

/** How much further up the road than its spot a zombie is drawn while the ride is `ahead` metres off. */
export function creep(ahead: number): number {
  return CREEP * Math.max(0, Math.min(NEAR, ahead));
}

interface Slot {
  fig: Figure;
  look: number;
  rag: Ragdoll | null;
  /** The zombie it stands for, where that one is on the road (the slots of the pool are reused), and which of a horde. */
  o: Obstacle | null;
  y: number;
  part: number;
  phase: number;
  alert: number;
  face: number;
  turn: number;
  z: number;
}

export class RoadDead {
  readonly group = new THREE.Group();
  private readonly slots: Slot[] = [];
  private readonly rags = new RagdollPool(5);
  private readonly has = new Set<Obstacle>();
  private readonly near: Obstacle[] = [];
  private readonly free: Slot[] = [];
  private readonly hip = new THREE.Vector3();
  private readonly mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private readonly glow = new THREE.MeshBasicMaterial({ vertexColors: true });

  constructor(readonly count: number, readonly roadW: number) {
    // One of each of the looks the road's zombies come in, then again from the start.
    for (let i = 0; i < count; i++) {
      const look = i % (OBSTACLES[ObstacleKind.Zombie].variants + 1);
      const fig = new Figure(zombieLook(roadZombieKind(look), look), this.mat, this.glow);
      fig.root.visible = false;
      // We choose who is drawn, and the road's winding is added on the graphics card.
      fig.root.traverse((m) => (m.frustumCulled = false));
      this.group.add(fig.root);
      this.slots.push({ fig, look, rag: null, o: null, y: 0, part: 0, phase: i * 1.9, alert: 0, face: 0, turn: 0, z: NaN });
    }
  }

  /** True when this zombie (or all three of this horde) has full bodies this frame. */
  drawn(o: Obstacle): boolean {
    return this.has.has(o);
  }

  private release(s: Slot): void {
    if (s.rag) {
      this.rags.remove(s.rag);
      s.rag = null;
      s.fig.resetJoints();
    }
    s.o = null;
    s.z = NaN;
    s.alert = 0;
    s.fig.root.visible = false;
  }

  /** Gives the nearest zombies bodies and moves them. `rideX`, `rideY`: where the ride is, in the scene's x and along the road. */
  update(obstacles: readonly Obstacle[], rideX: number, rideY: number, rideW: number, rideL: number, dt: number, time: number, blobs: BlobLayer, shadowMap: boolean): void {
    const { near, has, slots, free } = this;
    near.length = 0;
    has.clear();
    for (const o of obstacles) {
      if (!o.active || !ZOMBIE_KINDS.has(o.kind)) continue;
      const ahead = o.y - rideY;
      if (ahead < -PAST || ahead > NEAR) continue;
      near.push(o);
    }
    for (const s of slots) if (s.o && (s.y !== s.o.y || !near.includes(s.o))) this.release(s);
    near.sort((a, b) => Math.abs(a.y - rideY) - Math.abs(b.y - rideY));
    for (const o of near) {
      const spots = o.kind === ObstacleKind.Horde ? HORDE_SPOTS : ALONE;
      if (!slots.some((s) => s.o === o)) {
        // One already down keeps the crowd body it fell in: there is no swapping mid-fall.
        if (o.down > 0) continue;
        free.length = 0;
        for (const s of slots) if (!s.o) free.push(s);
        // Someone further off gives up its place.
        for (let i = near.length - 1; free.length < spots.length && i >= 0 && near[i] !== o; i--) {
          const far = near[i]!;
          if (far.down > 0 && far.y > rideY) continue;
          for (const s of slots) if (s.o === far) {
            this.release(s);
            free.push(s);
          }
        }
        if (free.length < spots.length) continue;
        spots.forEach(([, , more], part) => {
          const want = o.variant + more;
          const at = Math.max(0, free.findIndex((s) => s.look === want));
          const s = free.splice(at, 1)[0]!;
          s.o = o;
          s.y = o.y;
          s.part = part;
        });
      }
      has.add(o);
    }
    for (const s of slots) if (s.o) this.move(s, s.o, rideX, rideY, rideW, rideL, dt, time, blobs, shadowMap);
  }

  private move(s: Slot, o: Obstacle, rideX: number, rideY: number, rideW: number, rideL: number, dt: number, time: number, blobs: BlobLayer, shadowMap: boolean): void {
    const spot = (o.kind === ObstacleKind.Horde ? HORDE_SPOTS : ALONE)[s.part]!;
    const { fig } = s;
    const ahead = o.y - rideY;
    const x = o.x - this.roadW / 2 + spot[0];
    fig.root.visible = true;
    if (o.down > 0) {
      if (!s.rag) this.knock(s, o, rideX, rideW, rideL);
      this.ride[0] = rideX;
      this.ride[1] = -rideY;
      s.rag!.update(dt, Math.abs(ahead) > 16);
      s.rag!.hipCentre(this.hip);
      blobs.add(this.hip.x, 0.03, this.hip.z, 0.95, 1.5, blobStrength(shadowMap, Math.max(0, this.hip.y - 0.25)), s.face);
      return;
    }
    if (s.rag) {
      this.rags.remove(s.rag);
      s.rag = null;
      fig.resetJoints();
    }
    const z = -o.y + spot[1] - creep(ahead);
    // Its feet follow the ground it covers; when the ride stands still, so does it.
    const kind = roadZombieKind(s.look);
    const step = Number.isNaN(s.z) ? 0 : Math.abs(z - s.z);
    s.z = z;
    const pace = dt > 0 ? step / dt : 0;
    const stride = Math.min(1, pace / 0.75);
    s.phase += Math.min(step, 0.2) * 4.4;
    // Far off it wanders with its head down; it hears the ride, looks up, and its arms rise.
    const keen = THREE.MathUtils.clamp((34 - ahead) / 14, 0, 1);
    s.alert += (keen - s.alert) * Math.min(1, dt * 5);
    // It turns to the ride: straight at it from afar, round after it as it goes by.
    const to = Math.atan2(rideX - x, Math.max(0.6, -rideY - z));
    const want = ahead > 0 ? THREE.MathUtils.clamp(to, -1, 1) * 0.75 : THREE.MathUtils.clamp(Math.atan2(rideX - x, -rideY - z), -2.2, 2.2);
    const d = THREE.MathUtils.clamp(want - s.face, -3.2 * dt, 3.2 * dt);
    s.face += d;
    s.turn += ((dt > 0 ? d / dt : 0) - s.turn) * Math.min(1, dt * 6);
    // In reach it rears back and throws itself at the ride.
    const close = Math.hypot(rideX - x, (ahead - rideL / 2) * 0.5) < 3.4 && ahead > -1;
    const lunge = close ? THREE.MathUtils.clamp((ahead - rideL / 2 - 0.5) / 7, 0.05, 1) : 0;
    zombiePose(fig, kind, s.phase, time + s.look * 3.1, { lunge, stagger: 0, windup: 1, move: stride, alert: s.alert, look: to - s.face, turn: s.turn });
    fig.unsnap(dt);
    fig.root.position.set(x, 0, z);
    fig.root.rotation.set(0, s.face, 0);
    blobs.add(x, 0.03, z, 0.95, 0.8, blobStrength(shadowMap), s.face);
  }

  /** Where the ride is now, for bodies thrown clear of it. */
  private readonly ride: [number, number] = [0, 0];

  /** Rammed or shot: the body goes limp and is thrown the way the blow sent it. */
  private knock(s: Slot, o: Obstacle, rideX: number, rideW: number, rideL: number): void {
    const edge = this.roadW / 2 - 0.15;
    const { ride } = this;
    const force = o.force ?? 1;
    const shot = force < 0.5;
    const at = s.fig.root.position.x;
    // Struck square it still goes off one side of the bonnet, or the ride would drive through it.
    const push = o.kind === ObstacleKind.Horde ? Math.sign(at - rideX || o.fall) * 0.8 : (o.push ?? 0) + 0.35 * o.fall;
    const rag = new Ragdoll(s.fig, (x, z) => {
      let nx = Math.max(-edge, Math.min(edge, x));
      if (!shot && rag.t < 0.9 && Math.abs(x - ride[0]) < rideW / 2 && Math.abs(z - ride[1]) < rideL / 2) {
        // Against the bodywork: shoved out sideways, a little each step.
        nx += Math.sign(x - ride[0] || push) * Math.min(0.05, rideW / 2 - Math.abs(x - ride[0]));
      }
      return [nx, z];
    });
    const heavy = roadZombieKind(s.look) === 'brute' ? 0.8 : 1;
    rag.start(push, -1, shot ? 2.2 : (4.5 + 4 * force) * heavy, s.look * 1.31 + o.y);
    s.rag = rag;
    this.rags.add(rag);
  }

  dispose(): void {
    for (const s of this.slots) s.fig.dispose();
    this.slots.length = 0;
    this.has.clear();
    this.mat.dispose();
    this.glow.dispose();
    this.group.removeFromParent();
  }
}
