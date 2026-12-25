import * as THREE from 'three';
import { WOLF_AT, type CineName } from '../audio/cineScore';
import { ZOMBIES, type FootWorld, type Zombie } from '../systems/foot';
import { prey } from '../systems/wolfLight';
import type { Caption } from './cinematic';
import type { Foot3D, FootFilm } from './foot3d';
import type { Figure } from './rig';
import type { Film } from './wideScene';

/**
 * The first time Sheru is Little Wolf. It is played where Raj is, in the fight he is in: they get him
 * down, the dog stands over him, and Lara turns out to have named him better than she knew. When it
 * is over the fight goes on from there, with the light in Sheru for Raj to let out.
 */

const T = WOLF_AT;
const CAPTIONS: readonly Caption[] = [
  { from: 0.4, to: 3.2, text: 'Raj: “Too many. Sheru, run! Go to Lara!”' },
  { from: 3.7, to: 6.2, text: 'He does not run.' },
  { from: 6.9, to: 9.2, text: 'Lara, at the toll plaza: “His name is Sheru. My little wolf.”' },
  { from: 10.7, to: 12.5, text: '#Little Wolf' },
  { from: 13.1, to: 16.1, text: 'Raj: “What are you, boy?”' },
];

/**
 * Where they stand round Raj, from the way he faces: how far to his left (radians) and how far off as it
 * starts and as they close. The camera keeps to his right, so nobody stands in its way or between it
 * and the two of them; when it keeps to his left, all of this is the other way round.
 */
const RING: ReadonlyArray<readonly [turn: number, from: number, to: number]> = [
  [0.45, 5.6, 3.2], [0.82, 5.2, 3.1], [-0.95, 6.0, 4.4], [1.2, 5.2, 3.2], [0.25, 7.2, 5.6], [0.6, 7.0, 5.1], [-0.1, 8.0, 6.4],
];
const STAND = 1.75;
/** How many of them are still up when it is over. */
const LEFT = 3;

/** The best way to play it here: the heading with the most room for all of them, or null when there is none. */
export function wolfRoom(w: FootWorld, free: (x: number, y: number) => boolean): number | null {
  let best: number | null = null;
  let score = 0;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const at = (turn: number, d: number): [number, number] => [w.x + Math.cos(a + turn) * d, w.y + Math.sin(a + turn) * d];
    const [dx, dy] = at(0, STAND);
    if (w.blocked(dx, dy, 0.35)) continue;
    let s = 0;
    for (const side of [1, -1]) {
      let n = 0;
      for (const [turn, , to] of RING) {
        const [x, y] = at(turn * side, to);
        if (x > 0.6 && y > 0.6 && x < w.level.width - 0.6 && y < w.level.depth - 0.6 && !w.blocked(x, y, 0.4) && w.clearLine(w.x, w.y, x, y)) n++;
      }
      s = Math.max(s, n);
    }
    if (s < 4) continue;
    // Behind him, and beside the dog, for the camera.
    for (const [turn, d] of [[Math.PI - 0.5, 2.2], [Math.PI - 0.5, 3.6], [0.5, 2.9]] as const) if (free(...at(turn, d))) s += 0.8;
    // The way he is turned already, all else being equal.
    s += Math.cos(a - w.facing) * 0.5;
    if (s > score) {
      score = s;
      best = a;
    }
  }
  return best;
}

/** Slots of the dead that can be used for it: the ones after him, and ones that are not in the world now. */
export function wolfCast(w: FootWorld): { live: Zombie[]; spare: Zombie[] } {
  const live = w.zombies.filter((z) => prey(z) && !z.way && Math.hypot(z.x - w.x, z.y - w.y) < 11).sort((a, b) => Math.hypot(a.x - w.x, a.y - w.y) - Math.hypot(b.x - w.x, b.y - w.y));
  const spare = w.zombies.filter((z) => !z.active && !z.waiting && !z.way && !z.name);
  return { live, spare };
}

/** Where the camera is and what it looks at, each as metres ahead of Raj, to his right, and up. */
interface Shot {
  pos: [number, number, number];
  look: [number, number, number];
  lens: number;
}

function shot(t: number): Shot {
  const u = (a: number, b: number): number => THREE.MathUtils.smoothstep(t, a, b);
  // Low behind his shoulder, and what is coming beyond him.
  if (t < T.stand) return { pos: [-2.5 + 0.35 * u(0, T.stand), 1.0, 1.12], look: [2.6, -0.35, 0.95], lens: 46 };
  // From among them, at the dog's height: him, and Raj behind him.
  if (t < T.howl) return { pos: [4.0 - 0.5 * u(T.stand, T.howl), 0.95, 0.5], look: [0.9, 0, 0.66], lens: 38 };
  if (t < T.wake) {
    // Close on him, going round, as his nose goes up.
    const k = u(T.howl, T.wake);
    return { pos: [4.0 - 0.45 * k, 1.75 - 0.3 * k, 0.42], look: [STAND + 0.15, 0, 0.62 + 0.2 * u(T.howl, T.howl + 1)], lens: 34 };
  }
  if (t < T.after) {
    // Wide, from behind them both: the great wolf, and all of them going over.
    const k = u(T.wake, T.after);
    return { pos: [-1.9 - 0.7 * k, 2.3, 1.35 + 0.3 * k], look: [2.0, 0.1, 1.0], lens: 50 };
  }
  // In front of the two of them.
  const k = u(T.after, T.end);
  return { pos: [4.3 + 0.35 * k, 1.5 - 0.2 * k, 0.95], look: [0.6, 0.1, 0.86], lens: 40 };
}

/** The moments a place is judged by: the start and the end of every shot. */
const MOMENTS = [0, T.stand - 0.01, T.stand, T.howl - 0.01, T.howl, T.wake - 0.01, T.wake, T.after - 0.01, T.after, T.end];

/** Where it is played: where Raj kneels, which way he faces, and which side of him the camera keeps to. */
export interface WolfSpot {
  x: number;
  y: number;
  a: number;
  side: 1 | -1;
}

/**
 * The clearest spot for it within a few steps of Raj, judged by what is really drawn there: nothing
 * where he and the dog are, and nothing between the camera and them in any of its shots. (The scene
 * begins on a cut, so he may be a step or two from where he was.)
 */
export function wolfSpot(w: FootWorld, foot3d: Foot3D, a0: number): WolfSpot {
  const W = w.level.width / 2;
  const c = foot3d.clutter(w.x, w.y, 11);
  const cam = new THREE.Vector3();
  const at = new THREE.Vector3();
  let best: WolfSpot = { x: w.x, y: w.y, a: a0, side: 1 };
  let score = -Infinity;
  for (let ring = 0; ring <= 4; ring++) for (let i = 0; i < (ring ? 10 : 1); i++) {
    const b = (i / 10) * Math.PI * 2 + ring * 0.3;
    const x = w.x + Math.cos(b) * ring * 1.3;
    const y = w.y + Math.sin(b) * ring * 1.3;
    if (ring && (x < 1 || y < 1 || x > w.level.width - 1 || y > w.level.depth - 1 || w.blocked(x, y, 0.45) || !w.clearLine(w.x, w.y, x, y))) continue;
    if (c.stands(x - W, -y, 0.55, 1.8)) continue;
    for (let h = 0; h < 20; h++) {
      const a = (h / 20) * Math.PI * 2;
      const [sx, sy] = [Math.cos(a), Math.sin(a)];
      if (w.blocked(x + sx * STAND, y + sy * STAND, 0.4) || c.stands(x + sx * STAND - W, -(y + sy * STAND), 0.75, 1.9)) continue;
      for (const side of [1, -1] as const) {
        let room = 0;
        for (const [turn, , to] of RING) {
          const [zx, zy] = [x + Math.cos(a + turn * side) * to, y + Math.sin(a + turn * side) * to];
          if (zx > 0.6 && zy > 0.6 && zx < w.level.width - 0.6 && zy < w.level.depth - 0.6 && !w.blocked(zx, zy, 0.4)) room++;
        }
        if (room < 3) continue;
        const put = (v: THREE.Vector3, ahead: number, off: number, up: number): THREE.Vector3 => v.set(x + sx * ahead + sy * off * side - W, up, -(y + sy * ahead - sx * off * side));
        let s = room * 0.35 - ring * 0.25 + Math.cos(a - w.facing) * 0.25;
        for (const t of MOMENTS) {
          const v = shot(t);
          put(cam, ...v.pos);
          if (!foot3d.camFree(cam.x + W, -cam.z) || c.stands(cam.x, cam.z, 0.3, v.pos[2] + 0.35)) {
            s -= 2.5;
            continue;
          }
          // To Raj, to the dog, and to either side of what it looks at, high and low.
          for (const p of [[0, 0, 0.9], [STAND, 0, 0.45], [STAND, 0, 1.1], [v.look[0], -0.7, 0.4], [v.look[0], 0.7, 0.4], [v.look[0], 0, 1.4]] as Array<[number, number, number]>) s -= (1 - c.sees(cam, put(at, ...p))) * 1.1;
        }
        if (s > score) {
          score = s;
          best = { x, y, a, side };
        }
      }
    }
  }
  return best;
}

export class WolfFilm implements Film, FootFilm {
  readonly current: CineName = 'wolf';
  readonly captions = CAPTIONS;
  readonly car = null;
  readonly alert = 0;
  time = 0;
  light = 0;
  big = false;
  howl = 0;
  dim = 1;
  private readonly cast: Array<{ z: Zombie; turn: number; from: number; to: number; flung: boolean; seed: number }> = [];
  private readonly x: number;
  private readonly y: number;
  private woke = false;
  private done = false;
  private readonly pos = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly want = new THREE.Vector3();

  private readonly a: number;
  private readonly side: 1 | -1;

  constructor(private readonly foot3d: Foot3D, private readonly w: FootWorld, spot: WolfSpot) {
    const { a } = spot;
    this.a = a;
    this.side = spot.side;
    w.x = spot.x;
    w.y = spot.y;
    this.x = w.x;
    this.y = w.y;
    const { live, spare } = wolfCast(w);
    const ring = RING.map(([turn, from, to]) => [turn * spot.side, from, to] as const);
    const places = ring.filter(([turn, , to]) => {
      const x = w.x + Math.cos(a + turn) * to;
      const y = w.y + Math.sin(a + turn) * to;
      return x > 0.6 && y > 0.6 && x < w.level.width - 0.6 && y < w.level.depth - 0.6 && !w.blocked(x, y, 0.4);
    });
    const who = [...live, ...spare].slice(0, places.length);
    who.forEach((z, i) => {
      const [turn, from, to] = places[i]!;
      if (!z.active) {
        const type = i % 3 === 2 ? 'runner' : 'walker';
        Object.assign(z, { active: true, type, hp: ZOMBIES[type].hp, lunge: 0, stagger: 0, down: 0, fall: 1, seen: true, asleep: false, called: false, by: false, march: false, act: undefined, kx: 0, ky: 0, wanderA: 0, wanderT: 1 });
      }
      this.cast.push({ z, turn, from, to, flung: i >= LEFT, seed: i * 1.7 });
    });
    // Whoever else is about waits out of the way of it.
    w.facing = a;
    w.moving = false;
    w.swingK = w.dodgeT = w.aimK = 0;
    this.block(0);
    foot3d.film = this;
    foot3d.cutPeople();
  }

  /** Everybody where they are at `t`. */
  private block(t: number): void {
    const w = this.w;
    const shut = THREE.MathUtils.smoothstep(t, 0, T.howl);
    if (this.woke) return;
    for (const c of this.cast) {
      const z = c.z;
      const a = this.a + c.turn;
      // A wall or a box in the way: it comes as near as it can.
      let d = c.from + (c.to - c.from) * shut;
      while (d > c.to && w.blocked(this.x + Math.cos(a) * d, this.y + Math.sin(a) * d, 0.35)) d -= 0.2;
      d = Math.max(c.to, d);
      z.x = this.x + Math.cos(a) * d;
      z.y = this.y + Math.sin(a) * d;
      z.facing = a + Math.PI;
      z.hunt = 6;
      z.lunge = t > T.stand && t < T.howl + 0.6 && Math.sin(t * 1.3 + c.seed) > 0.55 ? 0.3 : 0;
    }
  }

  private wake(): void {
    if (this.woke) return;
    this.woke = true;
    const w = this.w;
    this.foot3d.flareWolf();
    for (const c of this.cast) {
      const z = c.z;
      if (!z.active || z.down > 0) continue;
      z.lunge = 0;
      if (c.flung) {
        z.hp = 0;
        z.down = 0.0001;
        z.fall = Math.cos(this.a + c.turn) >= 0 ? 1 : -1;
      } else {
        z.stagger = T.end - T.wake + 1.4;
        // Thrown back a good step, where there is one.
        const d = Math.hypot(z.x - this.x, z.y - this.y);
        const k = (d + 1.1) / d;
        const x = this.x + (z.x - this.x) * k;
        const y = this.y + (z.y - this.y) * k;
        if (!w.blocked(x, y, 0.4)) [z.x, z.y] = [x, y];
      }
    }
  }

  draw(dt: number): boolean {
    this.time += dt;
    const t = this.time;
    this.block(t);
    if (t >= T.wake) this.wake();
    // What there is of it: a warmth in his coat as he begins to howl, and all of it as it goes out.
    this.light = t < T.howl ? 0 : t < T.wake ? 0.55 * THREE.MathUtils.smoothstep(t, T.howl, T.wake) : 1 - 0.55 * THREE.MathUtils.smoothstep(t, T.after + 1.4, T.end);
    this.big = t >= T.wake && t < T.after - 0.7;
    this.howl = THREE.MathUtils.smoothstep(t, T.howl + 0.1, T.howl + 0.7) * (1 - THREE.MathUtils.smoothstep(t, T.wake + 1.0, T.wake + 1.7));
    this.dim = 1 - 0.58 * THREE.MathUtils.smoothstep(t, T.stand + 1, T.howl + 2) * (1 - 0.75 * THREE.MathUtils.smoothstep(t, T.after - 0.6, T.after + 1.2));
    for (const z of this.w.zombies) if (z.active && z.down > 0) {
      z.down += dt;
      if (z.down > 2.4) z.active = false;
    }
    this.foot3d.draw(1, dt, this.w.weapon);
    return t < T.end;
  }

  dog(dt: number): void {
    const t = this.time;
    const m = this.foot3d.sheruMind;
    const L = m.legs;
    const [sx, sy] = [Math.cos(this.a), Math.sin(this.a)];
    // From behind Raj's left, past him, to between him and them.
    const u = THREE.MathUtils.smoothstep(t, T.stand - 0.5, T.stand + 0.75);
    const side = (1 - u) * 1.5 + Math.sin(u * Math.PI) * 0.35;
    const along = -2.2 + (STAND + 2.2) * u;
    const nx = this.x + sx * along - sy * side;
    const ny = this.y + sy * along + sx * side;
    const step = Math.hypot(nx - L.x, ny - L.y);
    L.speed = dt > 0 && step < 1 ? step / dt : 0;
    L.x = nx;
    L.y = ny;
    if (L.speed > 0.4) L.heading = this.a + (1 - u) * -0.35;
    else L.heading += Math.atan2(Math.sin(this.a - L.heading), Math.cos(this.a - L.heading)) * Math.min(1, dt * 8);
    m.pose(t < T.howl ? 'guard' : 'heel');
    m.bark = t > T.stand + 1.9 && t < T.stand + 2.4 ? T.stand + 2.4 - t : 0;
    m.shake = 0;
    m.wag = t > T.after ? 0.9 : 0;
    // Afterwards he looks round at Raj, as if nothing had happened.
    m.look = t > T.after + 0.5 ? this.a + 1.25 : Number.NaN;
  }

  raj(f: Figure, at: THREE.Object3D): void {
    const t = this.time;
    // Down on one knee, an arm up against them; then it comes down, and at the end he stands.
    const down = THREE.MathUtils.smoothstep(t, 0, 0.5) * (1 - THREE.MathUtils.smoothstep(t, T.after - 0.2, T.after + 1.6));
    const guard = down * (1 - THREE.MathUtils.smoothstep(t, T.howl, T.howl + 1.2));
    if (down <= 0) return;
    const mix = (from: number, to: number): number => from + (to - from) * down;
    f.hips.position.y -= 0.43 * down;
    f.legL.rotation.x = mix(f.legL.rotation.x, -1.5);
    f.shinL.rotation.x = mix(f.shinL.rotation.x, 1.52);
    f.footL.rotation.x = mix(f.footL.rotation.x, 0);
    f.legR.rotation.x = mix(f.legR.rotation.x, 0.04);
    f.shinR.rotation.x = mix(f.shinR.rotation.x, 1.52);
    f.footR.rotation.x = mix(f.footR.rotation.x, 0.75);
    f.torso.rotation.x = mix(f.torso.rotation.x, 0.22);
    f.head.rotation.x = mix(f.head.rotation.x, -0.12);
    const k = guard;
    f.armL.rotation.x += (-1.35 - f.armL.rotation.x) * k;
    f.armL.rotation.z += (-0.35 - f.armL.rotation.z) * k;
    f.foreL.rotation.x += (-1.1 - f.foreL.rotation.x) * k;
    // The bat hangs, its end on the ground beside him.
    f.armR.rotation.x = mix(f.armR.rotation.x, 0.25);
    f.armR.rotation.z = mix(f.armR.rotation.z, -0.3);
    f.foreR.rotation.x = mix(f.foreR.rotation.x, -0.35);
    at.position.y = 0;
  }

  frame(c: THREE.PerspectiveCamera, portrait: boolean): void {
    const t = this.time;
    const ox = this.x - this.w.level.width / 2;
    const oz = -this.y;
    const [sx, sz] = [Math.cos(this.a), -Math.sin(this.a)];
    /** A point `ahead` of Raj and `side` to his right, `up` from the floor. */
    const put = (v: THREE.Vector3, ahead: number, side: number, up: number): THREE.Vector3 => v.set(ox + sx * ahead - sz * side, up, oz + sz * ahead + sx * side);
    const { pos, look, lens } = shot(t);
    put(this.pos, pos[0], pos[1] * this.side, pos[2]);
    put(this.look, look[0], look[1] * this.side, look[2]);
    // Drawn in from a wall or a tall thing in the way.
    const W = this.w.level.width / 2;
    for (let k = 1; k > 0.25; k -= 0.06) {
      this.want.copy(this.look).lerp(this.pos, k);
      if (this.foot3d.camFree(this.want.x + W, -this.want.z)) break;
    }
    c.position.copy(this.want);
    c.position.y += Math.sin(t * 1.1) * 0.008;
    c.position.x += Math.sin(t * 0.8) * 0.01;
    c.fov = portrait ? Math.min(74, lens * 1.5) : lens;
    c.near = 0.08;
    c.updateProjectionMatrix();
    c.lookAt(this.look);
  }

  /** The end of it, or it was skipped: everything as it leaves it. */
  dispose(): void {
    if (this.done) return;
    this.done = true;
    this.block(T.howl);
    this.wake();
    for (const c of this.cast) {
      if (c.flung) c.z.active = false;
      else {
        c.z.stagger = Math.min(c.z.stagger, 1.2);
        c.z.hunt = 8;
        c.z.lastX = this.w.x;
        c.z.lastY = this.w.y;
      }
    }
    const L = this.foot3d.sheruMind.legs;
    L.x = this.x + Math.cos(this.a) * STAND;
    L.y = this.y + Math.sin(this.a) * STAND;
    L.heading = this.a;
    L.restart({ x: L.x, y: L.y, alive: true });
    this.foot3d.film = null;
    this.foot3d.cutPeople();
  }
}
