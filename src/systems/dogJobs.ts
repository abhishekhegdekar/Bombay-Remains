import type { Companion, CompanionWorld } from './companion';
import type { Crate, LootKind, Zombie, ZombieType } from './foot';
import type { Way } from './hunt';
import { LIGHT, WolfLight, prey } from './wolfLight';
import type { Sheru, SheruRaj } from './sheru';

/**
 * What Sheru does when he is asked. One word sends him, and he picks what is wanted by himself:
 *
 * - One of the dead near Raj: he runs it down and hangs on to it. A walker or a runner is held fast
 *   (and hurt), a brute is slowed, and one with a guard up has to turn on him, so Raj can get behind.
 * - Otherwise a box close by: he fetches what is in it, if it is small enough to carry; if not he
 *   stands by it and barks.
 * - Otherwise he leads the way to whatever Raj is after, waiting when Raj falls behind.
 *
 * Near something that matters (a box with more than scrap in it) he goes to it by himself and calls
 * Raj over. And as Little Wolf (wolfLight.ts) he goes from one of them to the next.
 *
 * Asked to stay he sits where he is until he is called. Between bites he needs to get his breath back.
 *
 * Pure logic: the renderer owns the dog and calls `update` in place of his own mind while he is at it.
 */

export type DogJob = 'attack' | 'fetch' | 'show' | 'lead' | 'stay' | 'light';

/** What the jobs need of the world on foot (FootWorld has it all). */
export interface DogWorld extends SheruRaj {
  readonly zombies: Zombie[];
  readonly crates: Crate[];
  readonly exitOpen: boolean;
  target(): { x: number; y: number } | null;
  dogBite(i: number, fromX: number, fromY: number, hold: number, power?: number): void;
  dazzle(x: number, y: number, range: number, reel: number, push?: number): void;
  mend(hp: number): void;
  collect(c: Crate, at?: { x: number; y: number }): void;
  noise(x: number, y: number, range: number): void;
}

/** How far off he is sent after one of them, and after a box. */
export const SEND = { foe: 11, box: 13, rest: 7, speed: 7.4, reach: 0.85, noise: 4.5, lead: 24, leash: 4.6, stay: 16 } as const;
/** Seconds he hangs on. */
const HOLD: Record<ZombieType, number> = { walker: 3.4, runner: 3, crawler: 2.2, brute: 1.7 };
const HOLD_NAMED: Record<Way, number> = { bull: 0, guard: 1.6, ears: 1.2, crier: 2.4 };
/** What he can carry in his mouth. */
const SMALL = new Set<LootKind>(['scrap', 'med', 'ammo', 'inhaler', 'phone', 'torch', 'keys', 'clue']);

/** What he calls Raj over for by himself: what he is after, and what mends or arms him. */
const DEAR = new Set<LootKind>(['fuel', 'med', 'inhaler', 'keys', 'tools', 'part', 'jack', 'phone', 'torch', 'clue', 'pistol', 'ammo']);
const CALL = { range: 9, wait: 16, again: 25, quiet: 8, look: 0.8 } as const;

const CELL = 0.5;

/** The way round the furniture from one point to another (straight stretches), or null when there is none. */
export function dogPath(world: CompanionWorld, legs: Companion, x0: number, y0: number, x1: number, y1: number, near = 0.9): Array<[number, number]> | null {
  const w = Math.ceil(world.width / CELL);
  const h = Math.ceil(world.depth / CELL);
  const id = (cx: number, cy: number): number => cy * w + cx;
  const cell = (v: number, n: number): number => Math.max(0, Math.min(n - 1, Math.floor(v / CELL)));
  const from = id(cell(x0, w), cell(y0, h));
  const prev = new Int32Array(w * h).fill(-1);
  const open = new Int32Array(w * h);
  prev[from] = from;
  open[0] = from;
  let end = -1;
  for (let head = 0, tail = 1; head < tail; head++) {
    const at = open[head]!;
    const cx = at % w;
    const cy = (at - cx) / w;
    if (Math.hypot((cx + 0.5) * CELL - x1, (cy + 0.5) * CELL - y1) < near) {
      end = at;
      break;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const [nx, ny] = [cx + dx, cy + dy];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || prev[id(nx, ny)]! >= 0) continue;
      if (world.blocked((nx + 0.5) * CELL, (ny + 0.5) * CELL, 0.27)) continue;
      prev[id(nx, ny)] = at;
      open[tail++] = id(nx, ny);
    }
  }
  if (end < 0) return null;
  const back: Array<[number, number]> = [];
  for (let at = end; at !== from; at = prev[at]!) back.push([((at % w) + 0.5) * CELL, (Math.floor(at / w) + 0.5) * CELL]);
  back.reverse();
  // Pulled straight: from each corner to the furthest one in a clear line.
  const out: Array<[number, number]> = [];
  let [ax, ay] = [x0, y0];
  for (let i = 0; i < back.length;) {
    let k = i;
    for (let j = Math.min(back.length - 1, i + 24); j > i; j--) {
      if (!lineFree(world, legs, ax, ay, back[j]![0], back[j]![1])) continue;
      k = j;
      break;
    }
    out.push(back[k]!);
    [ax, ay] = back[k]!;
    i = k + 1;
  }
  return out;
}

function lineFree(world: CompanionWorld, legs: Companion, x0: number, y0: number, x1: number, y1: number): boolean {
  const d = Math.hypot(x1 - x0, y1 - y0);
  for (let s = 0.2; s < d; s += 0.2) if (!legs.free(world, x0 + ((x1 - x0) * s) / d, y0 + ((y1 - y0) * s) / d)) return false;
  return true;
}

export class DogJobs {
  job: DogJob | null = null;
  /** Seconds until he has his breath back for another bite. */
  rest = 0;
  /** What he has in his mouth, on his way back with it. */
  carrying: Crate | null = null;
  /** Hanging on to one of them, seconds left. */
  hold = 0;
  /** He is on his way back to Raj. */
  private home = false;
  private t = 0;
  private foe = -1;
  private box: Crate | null = null;
  private path: Array<[number, number]> = [];
  private planT = 0;
  private waitT = 0;
  private barkT = 0;
  private stuck = 0;

  /** The light in him, and how high off the ground he is in a leap, metres. */
  readonly wolf = new WolfLight();
  air = 0;
  get rising(): boolean {
    return this.leap > 0.5;
  }
  /** A blow of his has just landed (where), or he has just set off on a leap: for the sparks and the sound. */
  readonly struck: Array<[number, number]> = [];
  /** The box he is calling Raj to by himself. */
  called: Crate | null = null;
  /** Boxes he has called him to already, and when he looks for the next. */
  private readonly told = new Map<Crate, number>();
  private lookT = 2;
  private clock = 0;
  private leap = 0;
  private from: [number, number] = [0, 0];
  private to: [number, number] = [0, 0];
  private landT = 0;
  private idleT = 0;

  constructor(private readonly dog: Sheru) {}

  get busy(): boolean {
    return this.job !== null || this.home;
  }

  reset(): void {
    this.job = null;
    this.home = false;
    this.rest = this.hold = this.t = this.stuck = 0;
    this.foe = -1;
    this.box = this.carrying = this.called = null;
    this.path = [];
    if (this.wolf.lit) this.wolf.out();
    this.told.clear();
    this.lookT = 2;
    this.air = this.leap = this.landT = this.idleT = this.clock = 0;
    this.struck.length = 0;
  }

  /** Lets the light out. False: there is not enough of it yet. */
  shine(w: DogWorld): boolean {
    if (!w.alive || !this.wolf.light()) return false;
    if (this.carrying) w.collect(this.carrying, { x: w.x, y: w.y });
    this.carrying = this.box = this.called = null;
    this.begin('light');
    this.hold = this.rest = this.leap = this.idleT = this.air = 0;
    this.foe = -1;
    this.path = [];
    // (Time for the light to rise in him before the first leap.)
    this.landT = 0.55;
    w.dazzle(this.dog.x, this.dog.y, LIGHT.burst, LIGHT.reel);
    this.dog.say('bark');
    return true;
  }

  /** What "go" would have him do now; null when there is nothing for him. */
  next(w: DogWorld): DogJob | null {
    if (this.foeFor(w) >= 0) return this.rest > 0 ? null : 'attack';
    const c = this.boxFor(w);
    if (c) return SMALL.has(c.kind) ? 'fetch' : 'show';
    return w.target() ? 'lead' : null;
  }

  /** Sends him. What he sets off to do, or null: he is out of breath, or there is nothing. */
  go(w: DogWorld, world: CompanionWorld): DogJob | null {
    if (this.hold > 0 || this.carrying || !w.alive || this.wolf.lit) return null;
    this.called = null;
    const L = this.dog.legs;
    const foe = this.foeFor(w);
    if (foe >= 0) {
      if (this.rest > 0) return null;
      this.foe = foe;
      return this.begin('attack');
    }
    const c = this.boxFor(w);
    if (c) {
      const path = dogPath(world, L, L.x, L.y, c.x, c.y);
      if (path) {
        this.box = c;
        this.path = path;
        return this.begin(SMALL.has(c.kind) ? 'fetch' : 'show');
      }
    }
    const to = w.target();
    if (!to) return null;
    const path = dogPath(world, L, L.x, L.y, to.x, to.y, 1.6);
    if (!path) return null;
    this.path = path;
    return this.begin('lead');
  }

  /** Stay where he is, or come again. True: he stays. */
  stayOrCome(): boolean {
    if (this.wolf.lit) return false;
    if (this.job) {
      const stayed = this.job === 'stay';
      this.leave();
      if (stayed) return false;
    }
    this.home = false;
    this.begin('stay');
    return true;
  }

  private begin(job: DogJob): DogJob {
    this.job = job;
    this.home = false;
    this.t = this.stuck = this.waitT = this.planT = 0;
    this.barkT = 0.1;
    return job;
  }

  private leave(): void {
    this.job = null;
    this.home = true;
    this.hold = 0;
    this.foe = -1;
    this.box = this.called = null;
    this.path = [];
    this.planT = this.t = this.stuck = 0;
  }

  /** The one he is meant for: the nearest to Raj that is up and about, one that is after him first. */
  private foeFor(w: DogWorld): number {
    let best = -1;
    let bestD = Infinity;
    w.zombies.forEach((z, i) => {
      if (!z.active || z.down > 0 || z.hp <= 0 || z.asleep || z.by) return;
      if (z.way === 'bull') return;
      const d = Math.hypot(z.x - w.x, z.y - w.y);
      if (d > SEND.foe) return;
      const k = d - (z.seen && z.hunt > 0 ? 3 : 0) - (z.lunge > 0 ? 2 : 0) + (z.stagger > 0.5 ? 2 : 0);
      if (k < bestD) {
        best = i;
        bestD = k;
      }
    });
    return best;
  }

  private boxFor(w: DogWorld): Crate | null {
    let best: Crate | null = null;
    let bestD: number = SEND.box;
    for (const c of w.crates) {
      if (!c.active) continue;
      const d = Math.hypot(c.x - w.x, c.y - w.y) + (SMALL.has(c.kind) ? 0 : 3);
      if (d >= bestD || d < 1.3) continue;
      best = c;
      bestD = d;
    }
    return best;
  }

  /** One step of whatever he is at. False once he is back with Raj and his own dog again. */
  update(dt: number, w: DogWorld, world: CompanionWorld): boolean {
    this.rest = Math.max(0, this.rest - dt);
    this.clock += dt;
    this.struck.length = 0;
    const m = this.dog;
    if (!this.busy) this.lookAbout(dt, w, world);
    if (!this.busy) return false;
    m.calls.length = 0;
    m.bark = Math.max(0, m.bark - dt);
    m.shake = Math.max(0, m.shake - dt);
    m.look = Number.NaN;
    m.legs.drop(w);
    this.t += dt;
    this.barkT -= dt;
    if (!w.alive && this.job) {
      if (this.wolf.lit) this.wolf.out();
      this.air = 0;
      this.leave();
    }
    if (this.job === 'light') this.light(dt, w, world);
    else if (this.job === 'attack') this.attack(dt, w, world);
    else if (this.job === 'fetch' || this.job === 'show') this.toBox(dt, w, world);
    else if (this.job === 'lead') this.lead(dt, w, world);
    else if (this.job === 'stay') this.stay(w);
    else this.comeHome(dt, w, world);
    return this.busy;
  }

  private bark(every: number, kind: 'bark' | 'find' | 'growl' = 'bark'): void {
    if (this.barkT > 0) return;
    this.barkT = every;
    this.dog.say(kind);
  }

  /** Nothing asked of him and nobody after Raj: is there something here worth calling him over for? */
  private lookAbout(dt: number, w: DogWorld, world: CompanionWorld): void {
    this.lookT -= dt;
    if (this.lookT > 0) return;
    this.lookT = CALL.look;
    if (!w.alive || w.zombies.some((z) => prey(z) && Math.hypot(z.x - w.x, z.y - w.y) < CALL.quiet)) return;
    const L = this.dog.legs;
    let best: Crate | null = null;
    let bestD: number = CALL.range;
    for (const c of w.crates) {
      if (!c.active || !DEAR.has(c.kind) || this.clock - (this.told.get(c) ?? -99) < CALL.again) continue;
      const d = Math.hypot(c.x - w.x, c.y - w.y);
      if (d < 2 || d >= bestD) continue;
      best = c;
      bestD = d;
    }
    if (!best) return;
    this.told.set(best, this.clock);
    const path = dogPath(world, L, L.x, L.y, best.x, best.y);
    if (!path) return;
    this.box = this.called = best;
    this.path = path;
    this.begin('show');
  }

  /** All gold: from one of them to the next, the nearest to Raj first, in leaps. */
  private light(dt: number, w: DogWorld, world: CompanionWorld): void {
    const m = this.dog;
    const L = m.legs;
    m.pose('guard');
    m.wag = 0;
    this.wolf.step(dt);
    w.mend(LIGHT.mend * dt);
    if (this.leap > 0) {
      this.leap = Math.max(0, this.leap - dt / LIGHT.flight);
      const u = 1 - this.leap;
      L.x = this.from[0] + (this.to[0] - this.from[0]) * u;
      L.y = this.from[1] + (this.to[1] - this.from[1]) * u;
      this.air = Math.sin(u * Math.PI) * 0.75;
      L.speed = LIGHT.speed;
      if (this.leap > 0) return;
      this.air = 0;
      this.landT = LIGHT.land;
      const z = w.zombies[this.foe];
      if (z && prey(z)) {
        w.dogBite(this.foe, this.from[0], this.from[1], 0.9, z.way ? LIGHT.named : LIGHT.bite);
        this.struck.push([z.x, z.y]);
        // Whoever stood next to it is knocked aside as well.
        w.dazzle(z.x, z.y, LIGHT.splash, 0.7, 0.8);
      }
      this.foe = -1;
      if (this.barkT <= 0) this.bark(0.9);
      return;
    }
    if (!this.wolf.lit) {
      this.leave();
      return;
    }
    if (this.landT > 0) {
      this.landT -= dt;
      L.speed = 0;
      return;
    }
    let near = Infinity;
    this.foe = -1;
    w.zombies.forEach((z, i) => {
      if (!prey(z)) return;
      const d = Math.hypot(z.x - w.x, z.y - w.y);
      if (d > LIGHT.range) return;
      const k = d + Math.hypot(z.x - L.x, z.y - L.y) * 0.5 - (z.lunge > 0 ? 3 : 0);
      if (k < near) {
        near = k;
        this.foe = i;
      }
    });
    const z = w.zombies[this.foe];
    if (!z) {
      // Nobody left. Back beside Raj, and it goes out of him.
      this.idleT += dt;
      if (this.idleT > LIGHT.idle) {
        this.wolf.out();
        this.leave();
      } else if (Math.hypot(w.x - L.x, w.y - L.y) > 1.6) this.follow(dt, world, w.x, w.y, 6);
      else L.speed = 0;
      return;
    }
    this.idleT = 0;
    const d = Math.hypot(z.x - L.x, z.y - L.y);
    if (d < LIGHT.leap && lineFree(world, L, L.x, L.y, z.x, z.y)) {
      // He comes down just short of where it stands.
      const k = Math.max(0, d - 0.5) / Math.max(d, 1e-3);
      this.from = [L.x, L.y];
      this.to = [L.x + (z.x - L.x) * k, L.y + (z.y - L.y) * k];
      L.heading = Math.atan2(z.y - L.y, z.x - L.x);
      this.leap = 1;
      return;
    }
    this.follow(dt, world, z.x, z.y, LIGHT.speed);
  }

  private attack(dt: number, w: DogWorld, world: CompanionWorld): void {
    const m = this.dog;
    const L = m.legs;
    const z = w.zombies[this.foe];
    m.pose('guard');
    m.wag = 0;
    if (!z || !z.active || z.down > 0 || z.hp <= 0 || (this.hold <= 0 && this.t > 7)) {
      this.leave();
      return;
    }
    const to = Math.atan2(z.y - L.y, z.x - L.x);
    if (this.hold > 0) {
      // At its leg, dragging: with it wherever it staggers.
      this.hold -= dt;
      const d = Math.hypot(z.x - L.x, z.y - L.y);
      if (d > 0.75) L.move(world, ((z.x - L.x) / d) * (d - 0.7), ((z.y - L.y) / d) * (d - 0.7));
      L.speed = 0;
      L.heading = to;
      this.bark(1.1, 'growl');
      if (this.hold <= 0) {
        this.rest = SEND.rest;
        this.leave();
      }
      return;
    }
    if (this.follow(dt, world, z.x, z.y, SEND.speed) || Math.hypot(z.x - L.x, z.y - L.y) < SEND.reach + (z.type === 'brute' ? 0.25 : 0)) {
      if (Math.hypot(z.x - L.x, z.y - L.y) > 1.7) {
        this.leave();
        return;
      }
      L.heading = to;
      this.hold = z.way ? HOLD_NAMED[z.way] : HOLD[z.type];
      w.dogBite(this.foe, L.x, L.y, this.hold);
      w.noise(L.x, L.y, SEND.noise);
      m.say('bark');
      return;
    }
    this.bark(1.3);
  }

  private toBox(dt: number, w: DogWorld, world: CompanionWorld): void {
    const m = this.dog;
    const c = this.box;
    const danger = this.called && w.zombies.some((z) => prey(z) && z.hunt > 0 && Math.hypot(z.x - w.x, z.y - w.y) < 6);
    if (!c || !c.active || danger || this.t > (this.called ? 22 : 14)) {
      this.leave();
      return;
    }
    const there = this.waitT > 0 || this.walk(dt, world, 6.2) || Math.hypot(c.x - m.x, c.y - m.y) < 0.75;
    m.wag = 1;
    if (!there) {
      m.pose('scout');
      return;
    }
    m.pose('find');
    m.legs.speed = 0;
    m.legs.heading = Math.atan2(c.y - m.y, c.x - m.x);
    this.waitT += dt;
    if (this.job === 'show') {
      this.bark(1.4, 'find');
      if (Math.sin(this.t * 1.7) > 0) m.look = Math.atan2(w.y - m.y, w.x - m.x);
      const near = Math.hypot(w.x - c.x, w.y - c.y);
      if (this.waitT > (this.called ? CALL.wait : 9) || (this.called && near > CALL.range + 5)) this.leave();
      return;
    }
    // His nose in it, and then something in his mouth.
    if (this.waitT < 0.9) return;
    c.active = false;
    this.leave();
    this.carrying = c;
  }

  private lead(dt: number, w: DogWorld, world: CompanionWorld): void {
    const m = this.dog;
    m.pose('scout');
    m.wag = 0.8;
    const to = w.target();
    const last = this.path[this.path.length - 1];
    const danger = w.zombies.some((z) => z.active && z.down === 0 && !z.asleep && z.seen && z.hunt > 0 && Math.hypot(z.x - w.x, z.y - w.y) < 5);
    if (!to || danger || this.t > SEND.lead || (last && Math.hypot(w.x - last[0], w.y - last[1]) < 2.2)) {
      this.leave();
      return;
    }
    const far = Math.hypot(w.x - m.x, w.y - m.y);
    if (far > SEND.leash || !this.path.length) {
      // Are you coming?
      m.legs.speed = 0;
      const back = Math.atan2(w.y - m.y, w.x - m.x);
      m.look = back;
      this.waitT += dt;
      if (this.waitT > 1.2) this.bark(2.6, 'find');
      if (this.path.length || !last) return;
      return;
    }
    this.waitT = 0;
    this.walk(dt, world, 3 + Math.max(0, SEND.leash - far));
  }

  private stay(w: DogWorld): void {
    const m = this.dog;
    m.pose(this.t > 9 ? 'lie' : 'sit');
    m.legs.speed = 0;
    m.wag = 0.3;
    let near: Zombie | null = null;
    let d = 6;
    for (const z of w.zombies) {
      if (!z.active || z.down > 0 || z.asleep) continue;
      const q = Math.hypot(z.x - m.x, z.y - m.y);
      if (q < d) {
        near = z;
        d = q;
      }
    }
    if (near) {
      // Left on his own he still says so, and they come to look at him and not at Raj.
      m.pose('warn');
      m.look = Math.atan2(near.y - m.y, near.x - m.x);
      m.legs.heading = m.look;
      if (this.barkT <= 0) w.noise(m.x, m.y, 6);
      this.bark(2.4);
      if (d < 1.6) this.leave();
      return;
    }
    m.look = Math.atan2(w.y - m.y, w.x - m.x);
    if (Math.hypot(w.x - m.x, w.y - m.y) > SEND.stay) this.leave();
  }

  private comeHome(dt: number, w: DogWorld, world: CompanionWorld): void {
    const m = this.dog;
    const d = Math.hypot(w.x - m.x, w.y - m.y);
    m.pose('scout');
    m.wag = this.carrying ? 1.2 : 0.7;
    const there = d < 1.3 || this.follow(dt, world, w.x, w.y, 6.4);
    if (this.carrying && (d < 1.5 || this.t > 9)) {
      w.collect(this.carrying, { x: w.x, y: w.y });
      this.carrying = null;
      m.wag = 1.2;
    }
    if ((there || this.t > 9) && !this.carrying) {
      this.home = false;
      m.heel(world, w);
    }
  }

  /** Runs to something that moves: straight when the way is clear, else round what is in it. True once he is there or can't get on. */
  private follow(dt: number, world: CompanionWorld, x: number, y: number, pace: number): boolean {
    const L = this.dog.legs;
    this.planT -= dt;
    if (lineFree(world, L, L.x, L.y, x, y)) this.path = [[x, y]];
    else if (this.planT <= 0 || !this.path.length) {
      this.planT = 0.6;
      const p = dogPath(world, L, L.x, L.y, x, y);
      if (!p) return true;
      this.path = p;
    }
    return this.walk(dt, world, pace);
  }

  /** Along the path. True at its end, or when something holds him for good. */
  private walk(dt: number, world: CompanionWorld, pace: number): boolean {
    const L = this.dog.legs;
    while (this.path.length && Math.hypot(this.path[0]![0] - L.x, this.path[0]![1] - L.y) < 0.3) this.path.shift();
    const to = this.path[0];
    if (!to) {
      L.speed = 0;
      return true;
    }
    const d = Math.hypot(to[0] - L.x, to[1] - L.y);
    const v = Math.min(pace, L.speed + 14 * dt);
    const step = Math.min(v * dt, d);
    const [x0, y0] = [L.x, L.y];
    L.move(world, ((to[0] - L.x) / d) * step, ((to[1] - L.y) / d) * step);
    const moved = Math.hypot(L.x - x0, L.y - y0);
    L.speed = moved / Math.max(dt, 1e-4);
    if (moved > 1e-4) {
      const want = Math.atan2(L.y - y0, L.x - x0);
      L.heading += Math.atan2(Math.sin(want - L.heading), Math.cos(want - L.heading)) * Math.min(1, dt * 12);
    }
    this.stuck = moved < step * 0.3 ? this.stuck + dt : 0;
    return this.stuck > 0.7;
  }
}
