import type { FootTasks } from './footTasks';
import type { Shelf, Thing, Zombie, ZombieDef, ZombieType } from './foot';

/**
 * How the dead hunt, and how they can be fooled. Three things on top of the plain rules in foot.ts:
 *
 *  - Noticing. Each of them has eyes at the front and takes a moment to be sure of what it sees.
 *    Raj can go softly, bent low, behind anything waist high; he can throw a stone to turn their
 *    heads; and a blow on one that never saw him is quiet and nearly always enough.
 *  - Hunting together. One that finds him calls the ones around it. Only a couple come at him at a
 *    time while the rest close the ring, the quick ones go round behind, and a crier stands off and
 *    works them up. When they lose him they spread out and look.
 *  - The ones with a name. Each has a way of fighting that beating on it does not answer: one runs
 *    him down (and into walls), one has a guard up, one is blind and hears everything, one never
 *    fights alone.
 *
 * Pure logic, like the world it runs in: the renderer and the sound read the state and the events.
 */

/** How one with a name fights (Rise.way), and the quick ones that cry the others on. */
export type Way = 'bull' | 'guard' | 'ears' | 'crier';

/** What it is doing just now, where that is more than walking and lunging. */
export type Act =
  /** Drawing itself up, before a run or a cry. */
  | 'wind'
  /** Running straight at where he stood. */
  | 'run'
  /** Ran into something, or cried itself out: helpless for a moment. */
  | 'dazed'
  /** Its guard is down after a blow. */
  | 'open'
  /** Standing quite still to listen. */
  | 'listen'
  /** Going for a sound. */
  | 'rush'
  /** Striking all about it where the sound was. */
  | 'flail';

export const EYES = {
  /** How much of its sight it has ahead, to the side and behind (cosines of the angle off its nose). */
  ahead: 0.35, side: -0.3, sideK: 0.62, backK: 0.28,
  /** Closer than this it is sure at once, whichever way it faces (less when he goes softly at its side, or behind it). */
  sure: 2.1, sureLow: 1, sureBack: 0.74,
  /** Seconds to be sure of him, near and at the end of its sight, and how fast doubt fades. */
  quick: 0.22, slow: 1.35, fade: 0.32,
  /** Bent low he is seen from this much less far, and it takes them this much longer. */
  lowSight: 0.62, lowRate: 0.55,
  /** From this much on it stops and stares at where it thinks it saw something. */
  doubt: 0.34, turn: 1.7,
} as const;

/** Going softly: how fast, and how far a blow on one that never saw him is heard. */
export const SNEAK = { pace: 0.46, quiet: 2.2, hurt: 3 } as const;

/** A stone, thrown to turn their heads. `find`: seconds until he has found another, once he is down to one. */
export const STONE = { start: 3, most: 5, range: 6.6, flight: 0.5, heard: 8.5, look: 2.6, find: 22 } as const;

export const PACK = {
  /** How far one of them calls the others, and how many come at him at once (more in a big crowd). */
  call: 7, most: 2, crowd: 5,
  /** How far off the rest stand, waiting for an opening. */
  ring: 2.05,
  /** How much nearer one that he has his back to counts, when the next turn is given out. */
  sly: 1.3,
  /** One that has its turn and does nothing with it gives it up after this long. */
  turn: 3.2,
  /** Seconds they spread out and look for him once they have lost him. */
  search: 6,
} as const;

/** A drum of petrol: how long it burns before it goes, how far, and what it does to them and to him. */
export const DRUM = { fuse: 1.5, range: 2.9, dead: 8, raj: 30, heard: 18 } as const;

const BULL = { wind: 0.85, near: 2.6, far: 9.5, speed: 7.4, sec: 1.35, wait: 3.4, dazed: 3.1, open: 0.9, hide: 0.35, hurt: 24 } as const;
const GUARD = { turn: 1.25, aim: 0.7, front: 0.2, open: 1.6, openK: 2 } as const;
const EARS = { rush: 3.3, flail: 0.85, reach: 1.7, listen: 2.3, soft: 2.5, hurt: 22, run: 7, walk: 2.1, low: 0.9 } as const;
const CRIER = { near: 5.6, far: 8.5, wind: 1, wait: 7.5, fury: 5, range: 14, flee: 3.1, tired: 2.3, legs: 2.4 } as const;
/** How much more a blow does to one that is dazed. */
const DAZED_K = 2;

export interface HuntEvents {
  /** A blow on one that never saw him. */
  silent: boolean;
  /** A blow that slid off a guard or a thick hide: where. */
  glance: boolean;
  /** One of them found him and called the rest: where. */
  rally: boolean;
  /** A stone left his hand, or came down: where. */
  threw: boolean;
  stone: boolean;
  /** One with a way of its own did something: which, and what. */
  who: Zombie | null;
  did: Act | 'crash' | 'cry' | null;
  /** A drum caught, or went up: where. */
  caught: boolean;
  burst: boolean;
  x: number;
  y: number;
}

/** What the hunt needs of the world on foot (FootWorld has it all). */
export interface HuntWorld {
  x: number;
  y: number;
  facing: number;
  moving: boolean;
  invuln: number;
  assist: boolean;
  alive: boolean;
  readonly width: number;
  readonly depth: number;
  readonly zombies: Zombie[];
  readonly shelves: Shelf[];
  readonly things: Thing[];
  readonly tasks: FootTasks;
  roll(): number;
  walled(x: number, y: number, rad: number): boolean;
  clearLine(x0: number, y0: number, x1: number, y1: number): boolean;
  noise(x: number, y: number, range: number): void;
  strike(z: Zombie, damage: number, fromX: number, fromY: number): void;
  slide(p: { x: number; y: number }, dx: number, dy: number, rad: number): void;
  /** A blow lands on Raj: from `z`, or from a point. */
  struck(damage: number, from: { x: number; y: number }): void;
  low(kind: number): boolean;
  def(type: ZombieType): ZombieDef;
}

const turnTo = (a: number, b: number): number => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Whether a line from (x0, y0) to (x1, y1) passes through a box. */
function crosses(x0: number, y0: number, x1: number, y1: number, b: { x: number; y: number; hw: number; hh: number }): boolean {
  const dx = x1 - x0 || 1e-9;
  const dy = y1 - y0 || 1e-9;
  const ax = (b.x - x0 - b.hw) / dx;
  const bx = (b.x - x0 + b.hw) / dx;
  const ay = (b.y - y0 - b.hh) / dy;
  const by = (b.y - y0 + b.hh) / dy;
  return Math.min(1, Math.max(ax, bx), Math.max(ay, by)) - Math.max(0, Math.min(ax, bx), Math.min(ay, by)) > 1e-6;
}

export class Hunt {
  /** Raj goes softly, bent low. */
  low = false;
  /** Stones in his pocket, and the one in the air: from where, to where, and how far along (0..1; below 0 none). */
  stones: number = STONE.start;
  readonly air = { x0: 0, y0: 0, x1: 0, y1: 0, k: -1 };
  /** Petrol drums, and how long each has left once it burns (Infinity: whole; below 0: gone). */
  readonly drums: Array<{ x: number; y: number; fuse: number }> = [];
  /** 0..1: how close any of them is to being sure of him, for the eye on the HUD. 1: at least one has him. */
  eye = 0;
  /** Seconds left of what a crier worked them up to. */
  fury = 0;
  readonly events: HuntEvents = { silent: false, glance: false, rally: false, threw: false, stone: false, who: null, did: null, caught: false, burst: false, x: 0, y: 0 };
  /** What became of the last blow: it slid off, or came out of nowhere. */
  blow: 'slid' | 'silent' | null = null;
  private rallyT = 0;
  private stepT = 0;
  private near = 0;
  private stoneT = 0;
  private readonly to = { x: 0, y: 0 };

  constructor(private readonly w: HuntWorld) {}

  reset(drums: ReadonlyArray<readonly [number, number]> = []): void {
    this.low = false;
    this.stones = STONE.start;
    this.air.k = -1;
    this.eye = this.fury = this.rallyT = this.stepT = this.near = this.stoneT = 0;
    this.blow = null;
    this.drums.length = 0;
    for (const [x, y] of drums) this.drums.push({ x, y, fuse: Infinity });
    this.clearEvents();
  }

  clearEvents(): void {
    const e = this.events;
    e.silent = e.glance = e.rally = e.threw = e.stone = e.caught = e.burst = false;
    e.who = e.did = null;
  }

  /** Whether one of them is after him now: it has seen him and has not given up. */
  after(z: Zombie): boolean {
    return !!z.called || (z.seen && (z.hunt > 0 || (z.search ?? 0) > 0));
  }

  /** Whether a blow would come out of nowhere for it. */
  unaware(z: Zombie): boolean {
    if (z.asleep) return true;
    // The blind one hears nothing while he keeps still or goes softly.
    if (z.way === 'ears') return z.act === 'listen' && this.behind(z, 0.2);
    return !this.after(z) && (z.aware ?? 0) < 1;
  }

  /** Raj stands behind it (`k`: how far round, as a cosine). */
  behind(z: Zombie, k = -0.25): boolean {
    const d = Math.hypot(this.w.x - z.x, this.w.y - z.y) || 1;
    return ((this.w.x - z.x) * Math.cos(z.facing) + (this.w.y - z.y) * Math.sin(z.facing)) / d < k;
  }

  /** Something waist high close to him hides him while he is down. */
  private hidden(zx: number, zy: number): boolean {
    const w = this.w;
    const near = (b: { x: number; y: number; hw: number; hh: number }): boolean => Math.hypot(Math.max(0, Math.abs(w.x - b.x) - b.hw), Math.max(0, Math.abs(w.y - b.y) - b.hh)) < 1.25;
    for (const s of w.shelves) if (w.low(s.kind) && near(s) && crosses(zx, zy, w.x, w.y, s)) return true;
    for (const t of w.things) if (near(t) && crosses(zx, zy, w.x, w.y, t)) return true;
    return false;
  }

  /**
   * Whether it has him in sight this step, sure of it. One that is not sure yet makes up its mind over
   * a moment: from the front quickly, from the side slowly, from behind hardly at all.
   */
  sees(z: Zombie, d: number, dt: number, def: ZombieDef): boolean {
    const w = this.w;
    if (z.way === 'ears') return false;
    const eager = z.called || (z.seen && z.hunt > 0);
    // (Called in by a noise that never stops, or by the others: it knows whom it is looking for.)
    const far = def.sight * w.tasks.sight(z);
    if (eager) {
      const can = d < far && w.clearLine(z.x, z.y, w.x, w.y) && !(this.low && d > EYES.sure && this.hidden(z.x, z.y));
      if (can) {
        z.aware = 1;
        this.eye = 1;
      }
      return can;
    }
    const c = ((w.x - z.x) * Math.cos(z.facing) + (w.y - z.y) * Math.sin(z.facing)) / (d || 1);
    const round = c > EYES.ahead ? 1 : c > EYES.side ? EYES.sideK : EYES.backK;
    const reach = far * round * (this.low ? EYES.lowSight : 1);
    const sure = this.low && c < EYES.ahead ? (c < EYES.side ? EYES.sureBack : EYES.sureLow) : Math.min(EYES.sure, far);
    const can = (d < reach || d < sure) && w.clearLine(z.x, z.y, w.x, w.y) && !(this.low && d > sure && this.hidden(z.x, z.y));
    const was = z.aware ?? 0;
    if (!can) z.aware = Math.max(0, was - EYES.fade * dt);
    else if (d < sure) z.aware = 1;
    else {
      const sec = EYES.quick + (EYES.slow - EYES.quick) * Math.min(1, Math.max(0, d - sure) / Math.max(0.5, def.sight - sure));
      z.aware = Math.min(1, was + (dt / sec) * (this.low ? EYES.lowRate : 1) * (w.moving ? 1 : 0.8));
    }
    this.eye = Math.max(this.eye, z.aware);
    return z.aware >= 1;
  }

  /** It is sure: the ones around it are called, each after a moment of its own. */
  found(z: Zombie): void {
    const w = this.w;
    let n = 0;
    for (const q of w.zombies) {
      if (q === z || !q.active || q.down > 0 || q.asleep || q.by || q.way === 'ears' || this.after(q)) continue;
      const d = Math.hypot(q.x - z.x, q.y - z.y);
      if (d > PACK.call * (z.way === 'crier' ? 1.6 : 1)) continue;
      q.told = 0.35 + d * 0.09;
      n++;
    }
    if (!n || this.rallyT > 0) return;
    this.rallyT = 3;
    this.events.rally = true;
    this.events.x = z.x;
    this.events.y = z.y;
  }

  /** Once a step, before they move: who has a turn at him, and what is burning or in the air. */
  begin(dt: number): void {
    const w = this.w;
    this.rallyT = Math.max(0, this.rallyT - dt);
    this.fury = Math.max(0, this.fury - dt);
    this.eye = Math.max(0, this.eye - dt * 1.6);
    let near = 0;
    let turns = 0;
    for (const z of w.zombies) {
      if (!z.active || z.down > 0 || z.asleep) {
        z.turn = 0;
        continue;
      }
      // (Here, so that it goes on while it reels from a blow.)
      if (z.wait) z.wait = Math.max(0, z.wait - dt);
      if (z.act) z.actT = (z.actT ?? 0) - dt;
      if (z.told && z.told > 0) {
        z.told -= dt;
        if (z.told <= 0) {
          // It takes the others' word for it.
          z.seen = true;
          z.aware = 1;
          z.lastX = w.x;
          z.lastY = w.y;
          z.hunt = Math.max(z.hunt, 4);
        }
      }
      if (z.turn && z.turn > 0) z.turn -= dt;
      if (z.way || !this.after(z)) continue;
      const d = Math.hypot(z.x - w.x, z.y - w.y);
      if (d < 6) near++;
      if (d > 6 || z.stagger > 0.5) z.turn = 0;
      if (z.turn && z.turn > 0) turns++;
    }
    this.near = near;
    const most = (w.assist ? 1 : near >= PACK.crowd ? PACK.most + 1 : PACK.most) + (this.fury > 0 && !w.assist ? 1 : 0);
    while (turns < most) {
      let next: Zombie | null = null;
      let nd = 4.6;
      for (const z of w.zombies) {
        if (!z.active || z.down > 0 || z.asleep || z.way || (z.turn ?? 0) > 0 || !this.after(z) || z.stagger > 0) continue;
        // The nearest, and rather one whose back he has turned on it.
        const off = Math.cos(Math.atan2(z.y - w.y, z.x - w.x) - w.facing);
        const d = Math.hypot(z.x - w.x, z.y - w.y) + (z.rest ?? 0) + (off < -0.2 && !w.assist ? -PACK.sly : 0);
        if (d >= nd) continue;
        nd = d;
        next = z;
      }
      if (!next) break;
      next.turn = PACK.turn;
      turns++;
    }
    for (const z of w.zombies) if (z.rest) z.rest = Math.max(0, z.rest - dt);
    // There is always another stone to be found, if he looks long enough.
    if (this.stones < 2) {
      this.stoneT += dt;
      if (this.stoneT > STONE.find) {
        this.stoneT = 0;
        this.stones++;
      }
    }
    this.fly(dt);
    this.burn(dt);
    // His own feet, for the one that goes by its ears.
    this.stepT -= dt;
    if (this.stepT <= 0 && w.moving) {
      this.stepT = 0.35;
      const far = this.low ? EARS.low : w.tasks.soft ? EARS.walk : EARS.run;
      for (const z of w.zombies) if (z.way === 'ears') this.hears(z, w.x, w.y, far);
    }
  }

  /** Whether it may strike at him now. The big ones, the ones with a name and one by itself never wait. */
  may(z: Zombie): boolean {
    if (z.way === 'guard' && z.nose !== undefined) return Math.abs(turnTo(z.nose, Math.atan2(this.w.y - z.y, this.w.x - z.x))) < GUARD.aim;
    return !!z.way || !!z.name || z.type === 'brute' || (z.turn ?? 0) > 0 || this.near <= 1;
  }

  /** Its turn is over: struck, or struck out. The next one goes first. */
  spent(z: Zombie): void {
    if ((z.turn ?? 0) <= 0) return;
    z.turn = 0;
    z.rest = 0.9;
  }

  /**
   * Where one that has him in sight goes: at him if it has a turn, else to its place in the ring; the
   * quick ones the long way round. Null: straight at him as always.
   */
  place(z: Zombie, d: number, out: { x: number; y: number; k: number }): boolean {
    const w = this.w;
    out.k = 1;
    const a = Math.atan2(z.y - w.y, z.x - w.x);
    // A quick one with others about goes round behind him first.
    if (z.type === 'runner' && !z.way && this.near >= 3 && d > 2.6 && (z.round ?? 0) < 3) {
      const off = turnTo(w.facing, a);
      if (Math.abs(off) < 2.1) {
        const side = z.variant % 2 ? 1 : -1;
        const r = Math.max(3.1, Math.min(4.4, d));
        const to = a + side * 0.75;
        out.x = w.x + Math.cos(to) * r;
        out.y = w.y + Math.sin(to) * r;
        if (!w.walled(out.x, out.y, 0.4) && out.x > 0.6 && out.y > 0.6 && out.x < w.width - 0.6 && out.y < w.depth - 0.6) return true;
      }
      z.round = 3;
    }
    if (z.way || this.may(z) || d > PACK.ring + 1.6) return false;
    // Its own place: away from its neighbours, all round him.
    let push = 0;
    for (const q of w.zombies) {
      if (q === z || !q.active || q.down > 0 || q.asleep || !this.after(q)) continue;
      if (Math.hypot(q.x - w.x, q.y - w.y) > PACK.ring + 1.6) continue;
      const gap = turnTo(Math.atan2(q.y - w.y, q.x - w.x), a);
      if (Math.abs(gap) < 1.1) push += Math.sign(gap || (z.variant % 2 ? 1 : -1)) * (1.1 - Math.abs(gap));
    }
    const to = a + Math.max(-0.6, Math.min(0.6, push * 0.5));
    const r = PACK.ring * (w.assist ? 1.12 : 1);
    out.x = w.x + Math.cos(to) * r;
    out.y = w.y + Math.sin(to) * r;
    out.k = 0.75;
    return true;
  }

  /** Not sure yet, but it has stopped and turns to look at where it thinks he is. */
  wary(z: Zombie, dt: number): boolean {
    if ((z.aware ?? 0) < EYES.doubt) return false;
    const to = Math.atan2(this.w.y - z.y, this.w.x - z.x);
    z.facing += Math.max(-EYES.turn * dt, Math.min(EYES.turn * dt, turnTo(z.facing, to)));
    z.wanderA = z.facing;
    z.wanderT = Math.max(z.wanderT, 0.8);
    return true;
  }

  /** They have lost him: each picks a spot near where he was last, and looks there. True while it does. */
  seek(z: Zombie, dt: number, out: { x: number; y: number }): boolean {
    if (!z.search || z.search <= 0) return false;
    const w = this.w;
    z.search -= dt;
    if (z.search <= 0) {
      // Nothing. It forgets him, but it will not take much to remind it.
      z.seen = z.called = false;
      z.aware = 0.3;
      return false;
    }
    if (z.sx === undefined || Math.hypot(z.sx - z.x, z.sy! - z.y) < 0.6) {
      const a = z.variant * 2.39996 + z.search;
      const r = 1.6 + (z.variant % 3) * 1.1;
      z.sx = Math.max(0.8, Math.min(w.width - 0.8, z.lastX + Math.cos(a) * r));
      z.sy = Math.max(0.8, Math.min(w.depth - 0.8, z.lastY + Math.sin(a) * r));
    }
    out.x = z.sx;
    out.y = z.sy!;
    return true;
  }

  /** It has come to where he was, and he is not there. */
  lost(z: Zombie): void {
    z.search = PACK.search * (0.8 + (z.variant % 4) * 0.13);
    z.sx = undefined;
    z.aware = 0.3;
  }

  // ---- The blows ----

  /** How much of a blow it takes, and what else comes of it. `from`: where the blow comes from. */
  takes(z: Zombie, damage: number, fromX: number, fromY: number): number {
    let k = 1;
    this.blow = null;
    if (this.unaware(z)) {
      this.events.silent = true;
      this.blow = 'silent';
      k = z.name || z.type === 'brute' ? SNEAK.hurt : 9;
    } else if (z.way === 'bull') k = z.act === 'dazed' ? DAZED_K : z.act === 'open' ? 1 : BULL.hide;
    else if (z.way === 'guard') {
      const d = Math.hypot(fromX - z.x, fromY - z.y) || 1;
      const c = ((fromX - z.x) * Math.cos(z.facing) + (fromY - z.y) * Math.sin(z.facing)) / d;
      k = z.act === 'open' || z.act === 'dazed' ? GUARD.openK : c > 0.1 ? GUARD.front : GUARD.openK;
    } else if (z.way === 'ears') k = z.act === 'listen' ? EARS.soft : 1;
    else if (z.act === 'dazed') k = DAZED_K;
    if (k < 1) {
      this.blow = 'slid';
      this.events.glance = true;
      this.events.x = z.x;
      this.events.y = z.y;
    } else if (z.way === 'crier' && z.act === 'wind') z.act = undefined;
    return damage * k;
  }

  /** What a blow it took does to it: it knows where he is now, and some do not so much as sway. */
  took(z: Zombie): void {
    const w = this.w;
    if (z.way === 'ears') {
      z.act = undefined;
      this.hears(z, w.x, w.y, 99);
    } else {
      z.seen = true;
      z.aware = 1;
      z.lastX = w.x;
      z.lastY = w.y;
      z.hunt = Math.max(z.hunt, 4);
    }
    if (this.blow === 'slid' || z.act === 'run' || z.act === 'wind') {
      z.stagger = 0;
      z.kx = z.ky = 0;
    }
    this.spent(z);
  }

  /** Sheru has it by the leg: a guard drops, a cry is cut short, and it has its hands full. */
  grabbed(z: Zombie, hold: number): void {
    z.turn = 0;
    z.rest = Math.max(z.rest ?? 0, hold);
    if (z.way === 'guard') {
      z.act = 'open';
      z.actT = hold;
    } else if (z.way === 'crier') z.act = undefined;
  }

  // ---- Stones and drums ----

  /** One of them has him and is almost on him: no time for stones, and he had better be able to jump. */
  get pressed(): boolean {
    const w = this.w;
    return w.zombies.some((z) => z.active && z.down === 0 && !z.asleep && (z.seen && z.hunt > 3.5 || !!z.way && this.after(z)) && Math.hypot(z.x - w.x, z.y - w.y) < 3.4);
  }

  /** A blind one is about, and how far off it would hear him as he goes now. 0: there is none. */
  get heard(): number {
    const w = this.w;
    if (!w.zombies.some((z) => z.way === 'ears' && z.active && z.down === 0 && !z.asleep)) return 0;
    return !w.moving ? 0.4 : this.low ? EARS.low : w.tasks.soft ? EARS.walk : EARS.run;
  }

  /** Where a stone thrown now would come down: the way he faces, as far as the first wall. */
  aim(out: { x: number; y: number }): void {
    const w = this.w;
    const cx = Math.cos(w.facing) * 0.2;
    const cy = Math.sin(w.facing) * 0.2;
    let x = w.x;
    let y = w.y;
    for (let i = 0; i < STONE.range * 5; i++) {
      const nx = x + cx;
      const ny = y + cy;
      if (nx < 0.4 || ny < 0.4 || nx > w.width - 0.4 || ny > w.depth - 0.4 || !w.clearLine(w.x, w.y, nx, ny)) break;
      x = nx;
      y = ny;
    }
    out.x = x;
    out.y = y;
  }

  /** Throws a stone. False: he has none, or one is in the air already. */
  toss(): boolean {
    const w = this.w;
    if (this.stones <= 0 || this.air.k >= 0) return false;
    this.stones--;
    this.aim(this.to);
    Object.assign(this.air, { x0: w.x, y0: w.y, x1: this.to.x, y1: this.to.y, k: 0 });
    this.events.threw = true;
    return true;
  }

  private fly(dt: number): void {
    const a = this.air;
    if (a.k < 0) return;
    a.k += dt / STONE.flight;
    if (a.k < 1) return;
    a.k = -1;
    const e = this.events;
    e.stone = true;
    e.x = a.x1;
    e.y = a.y1;
    for (const z of this.w.zombies) {
      if (!z.active || z.down > 0) continue;
      const d = Math.hypot(z.x - a.x1, z.y - a.y1);
      if (z.way === 'ears') this.hears(z, a.x1, a.y1, STONE.heard * 1.4);
      // The ones who have him in sight are not fooled, and a sleeper turns over.
      else if (d < STONE.heard && !z.asleep && !z.by && !(this.after(z) && z.hunt > 3.5)) {
        z.lastX = a.x1;
        z.lastY = a.y1;
        z.hunt = Math.max(z.hunt, STONE.look + d / 1.1);
        z.search = 0;
        z.aware = Math.min(z.aware ?? 0, 0.3);
        z.wanderA = z.facing = Math.atan2(a.y1 - z.y, a.x1 - z.x);
      }
    }
  }

  /** A drum worth a bullet: one with some of them round it, that he is far enough from himself, along his gun. */
  mark(cone: number, range: number): { x: number; y: number } | null {
    const w = this.w;
    let best: { x: number; y: number } | null = null;
    let most = 0;
    for (const q of this.drums) {
      const d = Math.hypot(q.x - w.x, q.y - w.y);
      if (q.fuse !== Infinity || d > range || d < DRUM.range + 0.3) continue;
      if (Math.abs(turnTo(w.facing, Math.atan2(q.y - w.y, q.x - w.x))) > cone || !w.clearLine(w.x, w.y, q.x, q.y)) continue;
      let n = 0;
      for (const z of w.zombies) if (z.active && z.down === 0 && Math.hypot(z.x - q.x, z.y - q.y) < DRUM.range * 0.85) n += z.way || z.type === 'brute' ? 2 : 1;
      if (n <= most) continue;
      most = n;
      best = q;
    }
    return most > 1 ? best : null;
  }

  /** Sets a drum off if there is a whole one near (x, y). `now`: hard enough that it goes at once. */
  light(x: number, y: number, near: number, now = false): boolean {
    for (const q of this.drums) {
      if (q.fuse !== Infinity || Math.hypot(q.x - x, q.y - y) > near) continue;
      q.fuse = now ? 0.12 : DRUM.fuse;
      this.events.caught = true;
      this.events.x = q.x;
      this.events.y = q.y;
      return true;
    }
    return false;
  }

  private burn(dt: number): void {
    const w = this.w;
    for (const q of this.drums) {
      if (q.fuse === Infinity || q.fuse < 0) continue;
      q.fuse -= dt;
      if (q.fuse > 0) continue;
      q.fuse = -1;
      const i = w.things.findIndex((t) => t.kind === 'petrol' && t.x === q.x && t.y === q.y);
      if (i >= 0) w.things.splice(i, 1);
      this.events.burst = true;
      this.events.x = q.x;
      this.events.y = q.y;
      for (const z of w.zombies) {
        if (!z.active || z.down > 0) continue;
        const d = Math.hypot(z.x - q.x, z.y - q.y);
        if (d > DRUM.range) continue;
        w.strike(z, DRUM.dead * (d < DRUM.range * 0.6 ? 1 : 0.6), q.x, q.y);
        if (z.way && z.hp > 0) this.daze(z, 2.4);
      }
      if (Math.hypot(w.x - q.x, w.y - q.y) < DRUM.range && w.invuln <= 0) w.struck(DRUM.raj, q);
      w.noise(q.x, q.y, DRUM.heard);
      // One sets off the next.
      this.light(q.x, q.y, DRUM.range + 0.4);
    }
  }

  // ---- The ones with a way of their own ----

  private set(z: Zombie, act: Act | undefined, sec: number): void {
    z.act = act;
    z.actT = sec;
    if (!act) return;
    this.events.who = z;
    this.events.did = act;
  }

  private daze(z: Zombie, sec: number): void {
    z.lunge = 0;
    this.set(z, 'dazed', sec);
  }

  /** The blind one: a sound within reach of its ears. */
  hears(z: Zombie, x: number, y: number, range: number): void {
    if (z.asleep || z.act === 'dazed' || Math.hypot(z.x - x, z.y - y) > range) return;
    z.lastX = x;
    z.lastY = y;
    z.seen = true;
    if (z.act === 'rush' || z.act === 'flail') return;
    this.set(z, 'rush', 3);
  }

  /** One step of whatever sets it apart. True: that was its step, and the plain rules leave it be. */
  way(z: Zombie, d: number, dt: number, def: ZombieDef): boolean {
    if (!z.way) return false;
    if (z.act === 'dazed' || z.act === 'open') {
      if (z.actT! > 0) return true;
      z.act = undefined;
    }
    switch (z.way) {
      case 'bull': return this.bull(z, d, dt, def);
      case 'guard': return this.guard(z, dt);
      case 'ears': return this.ears(z, d, dt, def);
      case 'crier': return this.crier(z, d, dt, def);
    }
  }

  /** It runs him down. Whatever stands in its way it runs into, and that is the time to hit it. */
  private bull(z: Zombie, d: number, dt: number, def: ZombieDef): boolean {
    const w = this.w;
    const to = Math.atan2(w.y - z.y, w.x - z.x);
    if (z.act === 'wind') {
      // It follows him with its head until the last moment, then it is going where he was.
      if (z.actT! > 0.2) z.facing = to;
      if (z.actT! > 0) return true;
      this.set(z, 'run', BULL.sec);
      return true;
    }
    if (z.act === 'run') {
      const sp = BULL.speed * (w.assist ? 0.82 : 1);
      const n = 4;
      for (let i = 0; i < n; i++) {
        const x0 = z.x;
        const y0 = z.y;
        w.slide(z, (Math.cos(z.facing) * sp * dt) / n, (Math.sin(z.facing) * sp * dt) / n, def.radius);
        const went = (z.x - x0) * Math.cos(z.facing) + (z.y - y0) * Math.sin(z.facing);
        for (const q of w.zombies) {
          if (q === z || !q.active || q.down > 0 || Math.hypot(q.x - z.x, q.y - z.y) > def.radius + w.def(q.type).radius + 0.12) continue;
          w.strike(q, 2, z.x, z.y);
        }
        if (Math.hypot(w.x - z.x, w.y - z.y) < def.radius + 0.32 + 0.16 && w.invuln <= 0) {
          w.struck(BULL.hurt, z);
          this.set(z, 'open', BULL.open);
          z.wait = BULL.wait;
          return true;
        }
        if (went < ((sp * dt) / n) * 0.35) {
          this.light(z.x + Math.cos(z.facing) * 0.8, z.y + Math.sin(z.facing) * 0.8, 1.3, true);
          this.daze(z, BULL.dazed);
          this.events.did = 'crash';
          this.events.x = z.x;
          this.events.y = z.y;
          z.wait = BULL.wait;
          w.noise(z.x, z.y, 9);
          return true;
        }
      }
      if (z.actT! > 0) return true;
      this.set(z, 'open', BULL.open);
      z.wait = BULL.wait;
      return true;
    }
    if (!z.wait && z.lunge <= 0 && z.stagger <= 0 && this.after(z) && d > BULL.near && d < BULL.far && w.clearLine(z.x, z.y, w.x, w.y)) {
      z.facing = to;
      this.set(z, 'wind', BULL.wind * (w.assist ? 1.35 : 1));
      return true;
    }
    return false;
  }

  /** Slow to turn, and nothing gets past what it holds in front of it. After it has struck, the guard is down. */
  private guard(z: Zombie, dt: number): boolean {
    const w = this.w;
    const to = Math.atan2(w.y - z.y, w.x - z.x);
    const from = z.nose ?? z.facing;
    z.nose = turnTo(0, from + Math.max(-GUARD.turn * dt, Math.min(GUARD.turn * dt, turnTo(from, to))));
    return false;
  }

  /** It has struck (or missed). */
  struckOut(z: Zombie): void {
    this.spent(z);
    if (z.way === 'guard') this.set(z, 'open', GUARD.open * (this.w.assist ? 1.3 : 1));
  }

  /** Where the one with a guard faces, whichever way its feet go. */
  face(z: Zombie): void {
    if (z.way === 'guard' && z.nose !== undefined) z.facing = z.nose;
  }

  /** Blind. It goes for the last thing it heard, lays about it there, and listens. */
  private ears(z: Zombie, d: number, dt: number, def: ZombieDef): boolean {
    const w = this.w;
    if (z.act === 'rush') {
      const ex = z.lastX - z.x;
      const ey = z.lastY - z.y;
      const el = Math.hypot(ex, ey);
      if (el < 0.7 || z.actT! <= 0 || d < def.radius + 0.32 + 0.3) {
        this.set(z, 'flail', EARS.flail);
        return true;
      }
      z.facing = Math.atan2(ey, ex);
      const sp = EARS.rush * (w.assist ? 0.8 : 1) * dt;
      const x0 = z.x;
      const y0 = z.y;
      // Round what is in the way, by the same map the others use when they are called.
      const lead = w.clearLine(z.x, z.y, z.lastX, z.lastY) ? null : w.tasks.round(z, z.lastX, z.lastY);
      w.slide(z, (lead ? lead.x : ex / el) * sp, (lead ? lead.y : ey / el) * sp, def.radius);
      if (Math.hypot(z.x - x0, z.y - y0) < sp * 0.2) this.set(z, 'flail', EARS.flail);
      return true;
    }
    if (z.act === 'flail') {
      if (z.actT! > 0) {
        if (d < EARS.reach + 0.4) z.facing += turnTo(z.facing, Math.atan2(w.y - z.y, w.x - z.x)) * Math.min(1, dt * 6);
        return true;
      }
      if (d < EARS.reach && w.invuln <= 0) w.struck(EARS.hurt, z);
      this.set(z, 'listen', EARS.listen * (w.assist ? 1.3 : 1));
      return true;
    }
    if (z.act === 'listen') {
      if (z.actT! > 0) return true;
      z.act = undefined;
      z.wanderT = 0;
    }
    // Bumped into: it does not need to hear that.
    if (d < def.radius + 0.32 + 0.12) {
      z.lastX = w.x;
      z.lastY = w.y;
      this.set(z, 'flail', EARS.flail);
      return true;
    }
    // Otherwise it feels its way about, and stops to listen.
    z.wanderT -= dt;
    if (z.wanderT <= 0) {
      z.wanderT = 2.2 + w.roll() * 1.6;
      z.idle = !z.idle;
      if (z.idle) {
        this.set(z, 'listen', EARS.listen * 0.8);
        return true;
      }
      // Not off into a corner: somewhere about where he is, though not at him.
      z.wanderA = Math.atan2(w.y - z.y, w.x - z.x) + (w.roll() - 0.5) * 2.4;
    }
    z.facing = z.wanderA;
    const x0 = z.x;
    const y0 = z.y;
    w.slide(z, Math.cos(z.wanderA) * 0.8 * dt, Math.sin(z.wanderA) * 0.8 * dt, def.radius);
    if (Math.hypot(z.x - x0, z.y - y0) < 0.2 * dt) z.wanderA += 1.9;
    return true;
  }

  /** It stands off and cries the others on. Come near and it runs, but it is soon out of legs. */
  private crier(z: Zombie, d: number, dt: number, def: ZombieDef): boolean {
    const w = this.w;
    if (!this.after(z)) return false;
    const away = Math.atan2(z.y - w.y, z.x - w.x);
    const sight = w.clearLine(z.x, z.y, w.x, w.y);
    if (z.act === 'wind') {
      z.facing = away + Math.PI;
      if (z.actT! > 0) return true;
      z.act = undefined;
      z.wait = CRIER.wait;
      this.fury = CRIER.fury;
      const e = this.events;
      e.who = z;
      e.did = 'cry';
      e.x = z.x;
      e.y = z.y;
      for (const q of w.zombies) {
        if (q === z || !q.active || q.down > 0 || q.asleep || q.way || Math.hypot(q.x - z.x, q.y - z.y) > CRIER.range) continue;
        q.told = 0.2;
      }
      // One with a name is heard outside as well.
      if (z.name && (z.cries ?? 0) < 3) {
        z.cries = (z.cries ?? 0) + 1;
        w.tasks.more(z.type === 'brute' ? 2 : 1);
      }
      return true;
    }
    if (!z.wait && sight && d > 3 && d < CRIER.range) {
      this.set(z, 'wind', CRIER.wind * (w.assist ? 1.3 : 1));
      return true;
    }
    if (d < CRIER.near && sight) {
      // Off, for as long as its legs last; then he has it.
      z.legs = (z.legs ?? CRIER.legs) - dt;
      if (z.legs <= 0) {
        z.legs = undefined;
        this.daze(z, CRIER.tired);
        return true;
      }
      if (d < def.radius + 0.32 + 0.35) return false;
      let best = away;
      let bs = -Infinity;
      for (let i = 0; i < 9; i++) {
        const a = away + (i - 4) * 0.4;
        const x = z.x + Math.cos(a) * 1.6;
        const y = z.y + Math.sin(a) * 1.6;
        const open = x > 0.7 && y > 0.7 && x < w.width - 0.7 && y < w.depth - 0.7 && !w.walled(x, y, def.radius);
        const s = (open ? 2 : 0) - Math.abs(i - 4) * 0.2;
        if (s <= bs) continue;
        bs = s;
        best = a;
      }
      z.facing = best;
      const sp = CRIER.flee * (w.assist ? 0.8 : 1) * dt;
      w.slide(z, Math.cos(best) * sp, Math.sin(best) * sp, def.radius);
      return true;
    }
    z.legs = Math.min(CRIER.legs, (z.legs ?? CRIER.legs) + dt * 0.5);
    if (d < CRIER.far && sight) {
      z.facing = away + Math.PI;
      return true;
    }
    return false;
  }

  /** The crier is down: the ones it worked up stand and sway for a moment. */
  fell(z: Zombie): void {
    if (z.way !== 'crier') return;
    this.fury = 0;
    for (const q of this.w.zombies) {
      if (q === z || !q.active || q.down > 0 || q.asleep || q.way || Math.hypot(q.x - z.x, q.y - z.y) > CRIER.range) continue;
      q.stagger = Math.max(q.stagger, 1.3 + (q.variant % 3) * 0.25);
      q.lunge = 0;
    }
  }

  /** How much faster they come while a crier has them worked up. */
  get heat(): number {
    return this.fury > 0 ? 1.28 : 1;
  }
}
