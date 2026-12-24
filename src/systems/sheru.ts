import { Rng } from '../core/rng';
import { Companion, type CompanionWorld, type Leader } from './companion';

/**
 * Sheru's mind. He keeps company with Raj because he wants to, not because he is tied to him:
 *
 * - On a quiet walk he scouts ahead and waits, looking back; falls behind to read a smell; or marks
 *   a post and trots to catch up.
 * - When Raj stops, he looks about, noses out something nobody has searched, sits, and in the end
 *   lies down. He gets up, and sometimes shakes himself, when Raj moves on.
 * - He hears and smells the dead long before anyone sees them: he freezes, stares and growls that
 *   way. Close up he puts himself between Raj and the nearest one and barks at anything that runs.
 * - Gunshots startle him: he cowers for a moment and then comes in close.
 *
 * Walking to Raj is still the trail-follower in companion.ts, so he is never caught behind a wall;
 * a detour only starts when the way there is clear, and he comes back the way he went.
 *
 * Pure logic. The renderer passes the walls, Raj, the dead and the things worth a sniff, and reads
 * the position and the mood back.
 */

export type SheruState = 'heel' | 'scout' | 'sniff' | 'find' | 'mark' | 'back' | 'sit' | 'lie' | 'warn' | 'guard' | 'cower';

export interface SheruZombie {
  x: number;
  y: number;
  active: boolean;
  down: number;
  lunge: number;
  /** It has noticed Raj. */
  seen: boolean;
  fast: boolean;
}

/** Something worth a sniff: a crate nobody has searched, or a post or corner to mark. */
export interface Smell {
  x: number;
  y: number;
  kind: 'crate' | 'post';
  active: boolean;
}

export interface SheruRaj extends Leader {
  facing: number;
  moving: boolean;
}

export type SheruCall = { kind: 'growl' | 'bark' | 'find' | 'whine'; x: number; y: number };

/** He hears the dead from here, walls or not. */
export const NOSE_RANGE = 13;
/** Closer to Raj than this and he stands guard. */
export const GUARD_AT = 5.5;
/** He never strays farther than this from Raj. */
export const LEASH = 7.5;

const angTo = (a: number, b: number): number => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export class Sheru {
  readonly legs = new Companion();
  state: SheruState = 'heel';
  /** Seconds in this state. */
  t = 0;
  /** What he is looking at, as a heading in the level's plane, or NaN for straight ahead. */
  look = Number.NaN;
  /** Counts down through a bark. */
  bark = 0;
  /** 0..1 tail; over 1 he is overjoyed. */
  wag = 0.6;
  /** Counts down while he shakes himself off. */
  shake = 0;
  readonly calls: SheruCall[] = [];
  private rng = new Rng(7);
  private goal: [number, number] = [0, 0];
  private from: [number, number] = [0, 0];
  private stay = 0;
  private smell = -1;
  private readonly known = new Set<number>();
  /** Seconds until the next idea on a quiet walk. */
  private idea = 3;
  private stillFor = 0;
  private warnCd = 0;
  private barkCd = 0;
  private pinned = 0;
  private marks = 0;
  /** Seconds left of running in front, and on which side. */
  private lead = 0;
  private side = 1;

  get x(): number {
    return this.legs.x;
  }
  get y(): number {
    return this.legs.y;
  }
  get heading(): number {
    return this.legs.heading;
  }
  get speed(): number {
    return this.legs.speed;
  }

  reset(world: CompanionWorld, raj: SheruRaj, seed = 7): void {
    this.rng = new Rng(seed);
    this.legs.reset(world, raj, raj.facing);
    this.set('heel');
    this.known.clear();
    this.idea = 2.5;
    this.stillFor = this.warnCd = this.barkCd = this.bark = this.shake = 0;
    this.marks = 0;
    this.look = Number.NaN;
    this.calls.length = 0;
  }

  /** A gunshot, or something else sudden, close by. */
  startle(): void {
    if (this.state === 'guard') return;
    this.set('cower');
  }

  /** Asked to do something (dogJobs.ts), he is held in the pose for it. */
  pose(s: SheruState): void {
    if (this.state !== s) this.set(s);
  }

  /** A bark, a growl or a word about something he has found, from where he is. */
  say(kind: SheruCall['kind']): void {
    this.call(kind);
  }

  /** Done with what he was asked: back at Raj's side. */
  heel(world: CompanionWorld, raj: SheruRaj): void {
    this.from = [this.legs.x, this.legs.y];
    this.comeBack(world, raj);
  }

  private set(s: SheruState): void {
    this.state = s;
    this.t = 0;
    this.pinned = 0;
  }

  private call(kind: SheruCall['kind'], x = this.x, y = this.y): void {
    this.calls.push({ kind, x, y });
    if (kind === 'bark' || kind === 'find') this.bark = 0.5;
  }

  update(dt: number, world: CompanionWorld, raj: SheruRaj, zombies: ReadonlyArray<SheruZombie>, smells: ReadonlyArray<Smell>, onScreen?: (x: number, y: number) => boolean): void {
    this.calls.length = 0;
    this.t += dt;
    this.idea -= dt;
    this.warnCd = Math.max(0, this.warnCd - dt);
    this.barkCd = Math.max(0, this.barkCd - dt);
    this.bark = Math.max(0, this.bark - dt);
    this.shake = Math.max(0, this.shake - dt);
    this.stillFor = raj.moving ? 0 : this.stillFor + dt;
    const L = this.legs;

    // The nearest of the dead to Raj, and the nearest to his nose.
    let foe: SheruZombie | null = null;
    let foeD = GUARD_AT;
    let scent: SheruZombie | null = null;
    let scentD = NOSE_RANGE;
    for (const z of zombies) {
      if (!z.active || z.down > 0) continue;
      const dr = Math.hypot(z.x - raj.x, z.y - raj.y);
      if (dr < foeD || (z.lunge > 0 && dr < GUARD_AT + 2)) {
        foe = z;
        foeD = dr;
      }
      const ds = Math.hypot(z.x - L.x, z.y - L.y);
      if (ds < scentD) {
        scent = z;
        scentD = ds;
      }
    }

    if (this.state === 'cower') {
      L.drop(raj);
      L.speed = 0;
      this.look = Math.atan2(raj.y - L.y, raj.x - L.x);
      this.wag = 0;
      if (this.t > 0.9) this.comeBack(world, raj);
      return;
    }
    if (foe && raj.alive) {
      if (this.state !== 'guard') this.set('guard');
      this.guard(dt, world, raj, foe, zombies, onScreen);
      return;
    }
    if (this.state === 'guard') {
      this.comeBack(world, raj);
      // The fight is over: he shakes it off.
      this.shake = 0.9;
    }

    // Something dead out there that Raj may not know about.
    if (scent && this.warnCd <= 0 && this.state !== 'warn') {
      this.leaveFrom();
      this.set('warn');
      this.warnCd = 9 + this.rng.range(0, 4);
      this.call('growl', L.x, L.y);
    }
    if (this.state === 'warn') {
      L.drop(raj);
      L.speed = 0;
      this.wag = 0;
      if (scent) {
        const to = Math.atan2(scent.y - L.y, scent.x - L.x);
        L.heading += angTo(L.heading, to) * Math.min(1, dt * 6);
        this.look = to;
        // It has seen them, or it is a fast one: no more keeping quiet about it.
        if (this.barkCd <= 0 && (scent.seen || scent.fast) && this.t > 0.5) {
          this.barkCd = 2.4;
          this.call('bark');
        }
      }
      const far = Math.hypot(raj.x - L.x, raj.y - L.y);
      if (!scent || this.t > 2.2 || far > 5) this.comeBack(world, raj);
      return;
    }

    const far = Math.hypot(raj.x - L.x, raj.y - L.y);
    if (this.onErrand && far > LEASH) this.comeBack(world, raj);
    switch (this.state) {
      case 'scout':
        L.drop(raj);
        this.wag = 0.7;
        if (this.stay <= 0) {
          // Out in front of Raj while he keeps going, as long as the way is clear.
          const g = raj.moving && this.lead > 0 ? this.ahead(world, raj) : null;
          this.lead -= dt;
          if (g) this.goal = g;
          if (this.walkTo(dt, world, this.goal, 7.4) && !g) this.stay = this.rng.range(1.2, 2.2);
          this.look = Number.NaN;
        } else {
          // There. He waits, looking back: are you coming?
          L.speed = 0;
          this.stay -= dt;
          const to = Math.atan2(raj.y - L.y, raj.x - L.x);
          this.look = to;
          if (this.t > 1) L.heading += angTo(L.heading, to) * Math.min(1, dt * 2.2);
          if (this.stay <= 0 || far < 1.3) this.comeBack(world, raj);
        }
        return;
      case 'sniff':
      case 'find':
      case 'mark': {
        L.drop(raj);
        this.look = Number.NaN;
        this.wag = this.state === 'find' ? 1 : 0.35;
        const s = smells[this.smell];
        if (this.stay <= 0) {
          if (this.walkTo(dt, world, this.goal, this.state === 'find' ? 4.2 : 2.8)) {
            this.stay = this.state === 'mark' ? 1.7 : this.rng.range(1.5, 2.8);
            if (this.state === 'find') this.call('find', s?.x, s?.y);
          }
          return;
        }
        L.speed = 0;
        this.stay -= dt;
        if (this.state === 'find') {
          // He stays by it and looks from the crate to Raj until Raj comes over or walks off.
          if (Math.sin(this.t * 1.7) > 0) this.look = Math.atan2(raj.y - L.y, raj.x - L.x);
          if (s?.active && this.stillFor > 0 && far > 1.6) this.stay = Math.max(this.stay, 0.2);
        }
        if (s) {
          const to = Math.atan2(s.y - L.y, s.x - L.x) + (this.state === 'mark' ? Math.PI / 2 : 0);
          L.heading += angTo(L.heading, to) * Math.min(1, dt * 7);
        }
        if (this.stay <= 0) this.comeBack(world, raj);
        return;
      }
      case 'back':
        // The way he came, to where he left the trail; from there he follows it as always.
        L.drop(raj);
        this.look = Number.NaN;
        this.wag = 0.6;
        if (L.clear(world, raj.x, raj.y)) {
          L.restart(raj);
          this.set('heel');
        } else if (this.walkTo(dt, world, this.from, 5.6)) this.set('heel');
        return;
      default:
        break;
    }

    // With Raj.
    L.update(dt, world, raj, zombies.filter((z) => z.active && z.down === 0), onScreen);
    if (L.speed > 0.15) {
      if (this.state === 'lie' || this.state === 'sit') {
        if (this.state === 'lie' || this.rng.chance(0.4)) this.shake = 0.8;
        this.set('heel');
      }
      this.look = Number.NaN;
      this.wag = far > 4 ? 0.2 : 0.6;
    } else {
      // Company: he looks up at Raj, then about.
      const to = Math.atan2(raj.y - L.y, raj.x - L.x);
      this.look = Math.sin(this.t * 0.8) > -0.2 ? to : L.heading + Math.sin(this.t * 0.55) * 1.1;
      this.wag = this.stillFor < 1.5 ? 1.1 : 0.5;
      if (this.state === 'heel' && this.stillFor > 4.5) this.set('sit');
      else if (this.state === 'sit' && this.t > 6.5) this.set('lie');
    }
    if (this.idea > 0 || !raj.alive || scentD < 8) return;
    this.idea = this.rng.range(3.5, 7.5);
    this.think(world, raj, smells);
  }

  private get onErrand(): boolean {
    return this.state === 'scout' || this.state === 'sniff' || this.state === 'find' || this.state === 'mark';
  }

  /** Picks something to do. Every errand must be a clear walk from where he is. */
  private think(world: CompanionWorld, raj: SheruRaj, smells: ReadonlyArray<Smell>): void {
    if (this.state === 'lie' && this.rng.chance(0.75)) return;
    const L = this.legs;
    if (raj.moving) {
      if (this.rng.chance(0.5)) {
        this.side = this.rng.chance(0.5) ? 1 : -1;
        const g = this.ahead(world, raj);
        if (g) {
          this.lead = this.rng.range(2.5, 5.5);
          this.go('scout', g, -1);
          return;
        }
      }
    }
    // The nearest smell he hasn't dealt with. Standing about, he looks for things to search first.
    let best = -1;
    let bestD = raj.moving ? 3.5 : 7;
    smells.forEach((s, i) => {
      if (!s.active || this.known.has(i) || Math.hypot(s.x - raj.x, s.y - raj.y) > LEASH - 1.5) return;
      const d = Math.hypot(s.x - L.x, s.y - L.y) + (s.kind === 'post' && !raj.moving ? 2 : 0);
      if (d < bestD && d > 0.4 && this.spotBy(world, s)) {
        best = i;
        bestD = d;
      }
    });
    if (best < 0) return;
    const s = smells[best]!;
    if (s.kind === 'crate' && Math.hypot(s.x - raj.x, s.y - raj.y) < 2) return;
    this.known.add(best);
    const mark = s.kind === 'post' && this.marks < 3 && this.rng.chance(0.6);
    if (mark) this.marks++;
    this.go(s.kind === 'crate' ? 'find' : mark ? 'mark' : 'sniff', this.spotBy(world, s)!, best);
  }

  /** A clear spot a few metres in front of Raj, a little to one side. */
  private ahead(world: CompanionWorld, raj: SheruRaj): [number, number] | null {
    const L = this.legs;
    const c = Math.cos(raj.facing);
    const n = Math.sin(raj.facing);
    for (const [d, off] of [[4.6, 1.1], [3.6, 0.5], [3.2, -0.8]] as const) {
      const x = raj.x + c * d - n * off * this.side;
      const y = raj.y + n * d + c * off * this.side;
      if (L.free(world, x, y) && L.clear(world, x, y)) return [x, y];
    }
    return null;
  }

  /** Free ground beside a smell, on his side of it, that he can walk straight to. */
  private spotBy(world: CompanionWorld, s: Smell): [number, number] | null {
    const L = this.legs;
    const a = Math.atan2(L.y - s.y, L.x - s.x);
    for (const da of [0, 0.7, -0.7]) for (const r of [0.6, 0.85]) {
      const x = s.x + Math.cos(a + da) * r;
      const y = s.y + Math.sin(a + da) * r;
      if (L.free(world, x, y) && L.clear(world, x, y)) return [x, y];
    }
    return null;
  }

  private go(state: SheruState, goal: [number, number], smell: number): void {
    this.leaveFrom();
    this.goal = goal;
    this.smell = smell;
    this.stay = 0;
    this.set(state);
  }

  private leaveFrom(): void {
    // Errands start from the trail; one interrupted by another keeps the first way back.
    if (!this.onErrand && this.state !== 'warn' && this.state !== 'back' && this.state !== 'guard') this.from = [this.legs.x, this.legs.y];
  }

  private comeBack(world: CompanionWorld, raj: SheruRaj): void {
    this.idea = Math.max(this.idea, this.rng.range(2.5, 5));
    if (this.legs.clear(world, raj.x, raj.y)) {
      this.legs.restart(raj);
      this.set('heel');
    } else this.set('back');
  }

  /** Walks straight to a point, easing in. True once there, or if something is in the way for good. */
  private walkTo(dt: number, world: CompanionWorld, [tx, ty]: readonly [number, number], pace: number): boolean {
    const L = this.legs;
    const d = Math.hypot(tx - L.x, ty - L.y);
    if (d < 0.12) {
      L.speed = 0;
      return true;
    }
    const want = Math.min(pace, 0.8 + d * 2.4);
    const v = L.speed + Math.max(-12 * dt, Math.min(9 * dt, want - L.speed));
    const step = Math.min(v * dt, d);
    const [x0, y0] = [L.x, L.y];
    L.move(world, ((tx - L.x) / d) * step, ((ty - L.y) / d) * step);
    const moved = Math.hypot(L.x - x0, L.y - y0);
    L.speed = moved / Math.max(dt, 1e-4);
    if (moved > 1e-4) L.heading += angTo(L.heading, Math.atan2(ty - y0, tx - x0)) * Math.min(1, dt * 11);
    this.pinned = moved < step * 0.3 ? this.pinned + dt : 0;
    return this.pinned > 0.5;
  }

  /** Between Raj and the nearest of them, facing it, head low; barking at the fast ones. */
  private guard(dt: number, world: CompanionWorld, raj: SheruRaj, foe: SheruZombie, zombies: ReadonlyArray<SheruZombie>, onScreen?: (x: number, y: number) => boolean): void {
    const L = this.legs;
    const d = Math.hypot(foe.x - raj.x, foe.y - raj.y) || 1;
    const r = Math.min(1.5, d * 0.45);
    // A step to the side, so he is not under Raj's swing.
    const ux = (foe.x - raj.x) / d;
    const uy = (foe.y - raj.y) / d;
    const side = (L.x - raj.x) * -uy + (L.y - raj.y) * ux >= 0 ? 1 : -1;
    const gx = raj.x + ux * r - uy * 0.7 * side;
    const gy = raj.y + uy * r + ux * 0.7 * side;
    const off = Math.hypot(gx - L.x, gy - L.y);
    if (L.free(world, gx, gy) && L.clear(world, gx, gy)) {
      L.restart(raj);
      if (off > 0.45 || L.speed > 0.3) this.walkTo(dt, world, [gx, gy], 6.2);
      else L.speed = 0;
    } else L.update(dt, world, raj, zombies.filter((z) => z.active && z.down === 0), onScreen);
    const to = Math.atan2(foe.y - L.y, foe.x - L.x);
    this.look = to;
    if (L.speed < 1) L.heading += angTo(L.heading, to) * Math.min(1, dt * 9);
    this.wag = 0;
    if (this.barkCd <= 0) {
      const loud = foe.fast || foe.lunge > 0 || foe.seen;
      this.barkCd = loud ? 1.7 + this.rng.range(0, 1) : 3;
      this.call(loud ? 'bark' : 'growl');
    }
  }
}
