import { Companion, type CompanionWorld, type Leader } from './companion';

/**
 * How Tanvi and Lara behave on foot with Raj: like a scared, alert family, not like two people on
 * a string.
 *
 * Both walk Raj's trail round walls and furniture (the same trail-follower as Sheru, see
 * companion.ts): Tanvi a step or two behind Raj, Lara at her mother's side holding her hand.
 * When a zombie comes near, Tanvi takes Lara behind the nearest thing that hides them both and they
 * crouch there until it is gone. Where there is nothing to hide behind, Lara hides behind Tanvi and
 * Tanvi turns to face it with an arm out in front of her daughter. Standing still, they look around.
 * And each has a job:
 *
 * - Tanvi spots supplies Raj hasn't searched yet and points them out, once each.
 * - Whatever comes within her reach Tanvi shoves back, or hits with the wrench off her belt. She does
 *   the same for Raj when one lunges at him close to her (then needs a while to do it again).
 * - Given a post (the open bonnet of the SUV), she works there while Raj holds them off.
 * - Lara hears a zombie coming up behind her father and warns him.
 *
 * Pure logic: the renderer gives it the walls, Raj, the zombies and the crates, reads positions and
 * what each is doing, and turns `calls` into lines, sounds and the shove itself.
 */

export interface Threat {
  x: number;
  y: number;
  active: boolean;
  /** Seconds since knocked down (0 = up). */
  down: number;
  /** >0 while winding up a lunge. */
  lunge: number;
}

export interface Spot {
  x: number;
  y: number;
  active: boolean;
}

export interface RajLike extends Leader {
  /** The way he faces (radians in the level's x/y plane). */
  facing: number;
  moving: boolean;
}

export type FamilyCall =
  | { who: 'tanvi'; kind: 'loot'; x: number; y: number; index: number }
  | { who: 'tanvi'; kind: 'shove'; x: number; y: number; index: number; forRaj: boolean }
  /** The wrench: the swing, and a moment later the blow, if it is still there. */
  | { who: 'tanvi'; kind: 'swing'; x: number; y: number; index: number; forRaj: boolean }
  | { who: 'tanvi'; kind: 'blow'; x: number; y: number; index: number }
  | { who: 'tanvi'; kind: 'cover'; x: number; y: number }
  | { who: 'lara'; kind: 'behind'; x: number; y: number; index: number };

/** What one of them is doing this frame, for the pose. 'cover': crouched behind something. 'work': over the engine. */
export type Mood = 'walk' | 'idle' | 'guard' | 'hide' | 'point' | 'shove' | 'swing' | 'cover' | 'work';

/** Somewhere Tanvi has a job to do, and where Lara waits by her. */
export interface Post {
  x: number;
  y: number;
  face: number;
  lara: { x: number; y: number };
}

export class Member {
  readonly brain: Companion;
  mood: Mood = 'idle';
  /** Where to look, as a heading in the level's x/y plane, or NaN to look where they walk. */
  look = Number.NaN;
  /** Where the pointing arm points (a heading), while mood is 'point'. */
  pointAt = 0;
  /** Seconds of the current gesture left. */
  gestureT = 0;
  constructor(gapMin: number, gapMax: number) {
    this.brain = new Companion({ gapMin, gapMax, walk: 4.2, run: 6.8, rad: 0.22 });
  }
  get x(): number {
    return this.brain.x;
  }
  get y(): number {
    return this.brain.y;
  }
}

/** How close a zombie must be before Lara hides and Tanvi stands guard. */
export const GUARD_RANGE = 5.5;
/** Tanvi only shoves a zombie that is lunging within this reach of her. */
export const SHOVE_REACH = 2.4;
/** Seconds before she can help Raj again, and before she can shove or hit one that is after her. */
export const HELP_COOLDOWN = 10;
export const SHOVE_COOLDOWN = 1.9;
export const SWING_COOLDOWN = 4.5;
/** Nearer than this to her and it gets the wrench or her two hands. */
export const FEND_REACH = 1.45;
/** From the start of her swing to the blow, and how far off it may be by then. */
const BLOW_AT = 0.26;
const BLOW_REACH = 1.9;
/** How far she goes for cover, how far from Raj she may be there, and from how far off it must hide them. */
const COVER = { near: 0.8, far: 4.6, raj: 8, seen: 9 } as const;
/** Tanvi points out supplies within this range of her that Raj is not already at. */
export const SPOT_RANGE = 7.5;
export const WARN_RANGE = 7;
export const WARN_COOLDOWN = 9;

/** How near to one another they ever stand, middle to middle (metres). */
export const ROOM = { rajTanvi: 0.62, rajLara: 0.55, tanviLara: 0.42 } as const;
/** Between mother and daughter, walking hand in hand. */
const BESIDE = 0.5;

export class Family {
  readonly tanvi = new Member(1.0, 2.1);
  readonly lara = new Member(0.45, 0.95);
  /** Things said or done this frame; cleared by every update. */
  readonly calls: FamilyCall[] = [];
  /** Lara and Tanvi hand in hand this frame. */
  holding = false;
  /** Where she works, while there is something to be done there. */
  post: Post | null = null;
  /** The thing they are hiding behind: her place and Lara's. */
  private cover: { x: number; y: number; lara: { x: number; y: number } } | null = null;
  private coverCd = 0;
  private callCd = 0;
  /** Seconds out of danger, before they come out again. */
  private quiet = 0;
  private helpCd = 4;
  private shoveCd = 0;
  private swingCd = 1.5;
  private blow: { t: number; index: number } | null = null;
  private warnCd = 5;
  private spotCd = 3;
  private readonly spotted = new Set<number>();
  private time = 0;
  private stillFor = 0;
  private readonly near: Array<{ x: number; y: number }> = [];
  private readonly laraLeader = { x: 0, y: 0, alive: true };
  /** Which side of her mother Lara walks on: 1 left, -1 right. */
  private side = 1;

  /** Lara's place at her mother's side: hand in hand, half a step back. */
  private place(side: number): [number, number] {
    const t = this.tanvi;
    const fx = Math.cos(t.brain.heading);
    const fy = Math.sin(t.brain.heading);
    return [t.x - fy * side * BESIDE - fx * 0.06, t.y + fx * side * BESIDE - fy * 0.06];
  }

  /**
   * On open floor Lara walks beside her mother rather than behind her, so that they can hold hands.
   * False where there is no room for two abreast (a doorway, an aisle): then she falls in behind.
   */
  private walkBeside(dt: number, world: CompanionWorld): boolean {
    const t = this.tanvi;
    const l = this.lara;
    const apart = Math.hypot(l.x - t.x, l.y - t.y);
    if (t.brain.speed < 0.3) {
      // Standing: she stays where she is, as long as that is by her mother.
      if (apart > 0.85 || apart < ROOM.tanviLara) return false;
      l.brain.speed = 0;
      l.brain.heading = t.brain.heading;
      l.brain.restart(this.laraLeader);
      return true;
    }
    const now = Math.sign((l.y - t.y) * Math.cos(t.brain.heading) - (l.x - t.x) * Math.sin(t.brain.heading)) || 1;
    if (apart < 1.2) this.side = now;
    for (const side of [this.side, -this.side]) {
      const [x, y] = this.place(side);
      const d = Math.hypot(x - l.x, y - l.y);
      // Crossing over to the other hand is only worth it from behind.
      if (d > 1.3 || (side !== now && apart < 0.6)) continue;
      if (!l.brain.free(world, x, y) || !l.brain.clear(world, x, y)) continue;
      this.side = side;
      const x0 = l.x;
      const y0 = l.y;
      const step = Math.min(d, Math.min(6.2, t.brain.speed + d * 5) * dt);
      if (d > 1e-4) l.brain.move(world, ((x - l.x) / d) * step, ((y - l.y) / d) * step);
      l.brain.speed = Math.hypot(l.x - x0, l.y - y0) / Math.max(dt, 1e-4);
      l.brain.heading = d > 0.35 ? Math.atan2(y - y0, x - x0) : t.brain.heading;
      l.brain.stuckFor = 0;
      l.brain.restart(this.laraLeader);
      return true;
    }
    return false;
  }

  /** Lara is within arm's reach at her mother's side, not in front of or behind her. */
  private atSide(): boolean {
    const t = this.tanvi;
    const dx = this.lara.x - t.x;
    const dy = this.lara.y - t.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.8 || d < 0.2) return false;
    return Math.abs(dx * Math.cos(t.brain.heading) + dy * Math.sin(t.brain.heading)) < d * 0.75;
  }

  /** Steps `m` away from someone standing too close, along the walls where there is no way back. */
  private part(world: CompanionWorld, m: Member, o: { x: number; y: number }, room: number): void {
    const dx = m.x - o.x;
    const dy = m.y - o.y;
    const d = Math.hypot(dx, dy);
    if (d >= room) return;
    const ux = d > 1e-3 ? dx / d : Math.cos(m.brain.heading);
    const uy = d > 1e-3 ? dy / d : Math.sin(m.brain.heading);
    const need = room - d;
    const x0 = m.x;
    const y0 = m.y;
    m.brain.move(world, ux * need, uy * need);
    if (Math.hypot(m.x - x0, m.y - y0) > need * 0.5) return;
    // Backed against something: round the side instead.
    const s = Math.sign(-uy * Math.cos(m.brain.heading) + ux * Math.sin(m.brain.heading)) || 1;
    m.brain.move(world, -uy * need * s, ux * need * s);
  }

  /** Walks somebody to a place of their own; true once they are there. */
  private go(m: Member, x: number, y: number, dt: number, world: CompanionWorld): boolean {
    const b = m.brain;
    const d = Math.hypot(x - m.x, y - m.y);
    if (d < 0.06) {
      b.speed = 0;
      return true;
    }
    const pace = Math.min(5.2, 1 + d * 5);
    const step = Math.min(d, pace * dt);
    const [x0, y0] = [m.x, m.y];
    b.move(world, ((x - m.x) / d) * step, ((y - m.y) / d) * step);
    b.speed = Math.hypot(m.x - x0, m.y - y0) / Math.max(dt, 1e-4);
    if (b.speed > 0.2) b.heading = Math.atan2(m.y - y0, m.x - x0);
    return false;
  }

  /** Nothing solid between two places: they can be seen from one another. */
  private seen(world: CompanionWorld, x0: number, y0: number, x1: number, y1: number): boolean {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.18);
    for (let i = 1; i < n; i++) if (world.blocked(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, 0.02)) return false;
    return true;
  }

  private hidden(world: CompanionWorld, x: number, y: number, dead: ReadonlyArray<Threat>): boolean {
    return dead.every((z) => Math.hypot(z.x - x, z.y - y) > 2 && !this.seen(world, z.x, z.y, x, y));
  }

  /** The nearest place where a pillar, a car or a wall stands between the two of them and all of `dead`. */
  private findCover(world: CompanionWorld, raj: RajLike, dead: ReadonlyArray<Threat>): Family['cover'] {
    const t = this.tanvi;
    let best: Family['cover'] = null;
    let cost = Infinity;
    for (let r: number = COVER.near; r <= COVER.far; r += 0.55) {
      if (r > cost) break;
      const n = Math.round(6 + r * 4);
      for (let i = 0; i < n; i++) {
        const a = t.brain.heading + (i / n) * Math.PI * 2;
        const [x, y] = [t.x + Math.cos(a) * r, t.y + Math.sin(a) * r];
        if (Math.hypot(x - raj.x, y - raj.y) > COVER.raj || !t.brain.free(world, x, y)) continue;
        // Not towards one of them, and close up against what hides her.
        const nearest = Math.min(...dead.map((z) => Math.hypot(z.x - x, z.y - y)));
        const c = r + Math.max(0, 4 - nearest) * 0.8 + (world.blocked(x, y, 0.6) ? 0 : 0.8);
        if (c >= cost || !t.brain.clear(world, x, y) || !this.hidden(world, x, y, dead)) continue;
        // Lara on the far side of her from the nearest of them, or beside her.
        const z = dead.reduce((p, q) => (Math.hypot(q.x - x, q.y - y) < Math.hypot(p.x - x, p.y - y) ? q : p));
        const away = Math.atan2(y - z.y, x - z.x);
        for (const turn of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4]) {
          const [lx, ly] = [x + Math.cos(away + turn) * 0.62, y + Math.sin(away + turn) * 0.62];
          if (!this.lara.brain.free(world, lx, ly) || !this.hidden(world, lx, ly, dead)) continue;
          best = { x, y, lara: { x: lx, y: ly } };
          cost = c;
          break;
        }
      }
    }
    return best;
  }

  /** She lays into zombie `i`: the wrench if she has got her breath back, or both hands. */
  private fend(zombies: ReadonlyArray<Threat>, i: number, forRaj: boolean): void {
    const z = zombies[i]!;
    const t = this.tanvi;
    // For Raj the first is a shove and the next the wrench, and so on.
    const hit = this.swingCd <= 0 && (!forRaj || this.turn);
    if (forRaj) {
      this.helpCd = HELP_COOLDOWN;
      this.turn = !this.turn;
    }
    this.shoveCd = SHOVE_COOLDOWN;
    if (hit) {
      this.swingCd = SWING_COOLDOWN;
      this.blow = { t: BLOW_AT, index: i };
    }
    t.mood = hit ? 'swing' : 'shove';
    t.gestureT = hit ? 0.7 : 0.55;
    t.look = Math.atan2(z.y - t.y, z.x - t.x);
    this.calls.push({ who: 'tanvi', kind: hit ? 'swing' : 'shove', x: z.x, y: z.y, index: i, forRaj });
  }
  private turn = false;

  reset(world: CompanionWorld, raj: RajLike): void {
    this.tanvi.brain.reset(world, raj, raj.facing);
    this.laraLeader.x = this.tanvi.x;
    this.laraLeader.y = this.tanvi.y;
    this.lara.brain.reset(world, this.laraLeader, raj.facing);
    this.spotted.clear();
    this.post = this.cover = this.blow = null;
    this.coverCd = this.callCd = this.quiet = 0;
    this.helpCd = 4;
    this.shoveCd = 0;
    this.swingCd = 1.5;
    this.warnCd = 5;
    this.spotCd = 3;
    this.stillFor = 0;
    this.holding = false;
    for (const m of [this.tanvi, this.lara]) {
      m.mood = 'idle';
      m.gestureT = 0;
      m.look = Number.NaN;
    }
  }

  update(dt: number, world: CompanionWorld, raj: RajLike, zombies: ReadonlyArray<Threat>, crates: ReadonlyArray<Spot>, onScreen?: (x: number, y: number) => boolean): void {
    this.calls.length = 0;
    this.time += dt;
    this.helpCd = Math.max(0, this.helpCd - dt);
    this.shoveCd = Math.max(0, this.shoveCd - dt);
    this.swingCd = Math.max(0, this.swingCd - dt);
    this.coverCd = Math.max(0, this.coverCd - dt);
    this.callCd = Math.max(0, this.callCd - dt);
    this.warnCd = Math.max(0, this.warnCd - dt);
    this.spotCd = Math.max(0, this.spotCd - dt);
    this.stillFor = raj.moving ? 0 : this.stillFor + dt;
    const t = this.tanvi;
    const l = this.lara;

    // The nearest zombie on its feet, to either of them.
    let threat: Threat | null = null;
    let threatD = GUARD_RANGE;
    for (const z of zombies) {
      if (!z.active || z.down > 0) continue;
      const d = Math.min(Math.hypot(z.x - t.x, z.y - t.y), Math.hypot(z.x - l.x, z.y - l.y));
      if (d < threatD) {
        threatD = d;
        threat = z;
      }
    }

    // Behind something, if there is anything: chosen afresh when one of the dead can see them there.
    const dead = threat ? zombies.filter((z) => z.active && z.down === 0 && Math.hypot(z.x - t.x, z.y - t.y) < COVER.seen) : [];
    this.quiet = threat ? 0 : this.quiet + dt;
    if (this.post || !raj.alive || this.quiet > 0.8 || (this.cover && Math.hypot(this.cover.x - raj.x, this.cover.y - raj.y) > COVER.raj + 1.5)) this.cover = null;
    else if (threat && this.coverCd <= 0) {
      this.coverCd = 0.45;
      const c = this.cover;
      if (!c || !this.hidden(world, c.x, c.y, dead)) {
        this.cover = this.findCover(world, raj, dead);
        if (this.cover && !c && this.callCd <= 0) {
          this.callCd = 25;
          this.calls.push({ who: 'tanvi', kind: 'cover', x: t.x, y: t.y });
        }
      }
    }
    const spot = this.post ?? this.cover;
    let there = false;
    let settled = false;

    // Walking: Tanvi on Raj's trail, Lara on her mother's, both stepping round everyone else.
    this.near.length = 0;
    for (const z of zombies) if (z.active && z.down === 0) this.near.push(z);
    if (spot && (t.brain.clear(world, spot.x, spot.y) || Math.hypot(spot.x - t.x, spot.y - t.y) < 0.7)) {
      // (She remembers the way Raj goes, to follow it afterwards.)
      t.brain.drop(raj);
      there = this.go(t, spot.x, spot.y, dt, world);
    } else {
      this.near.push(l);
      t.brain.update(dt, world, raj, this.near, onScreen);
      this.near.pop();
    }
    this.near.push(t, raj);
    this.laraLeader.x = t.x;
    this.laraLeader.y = t.y;
    const beside = !threat && !spot && this.walkBeside(dt, world);
    if (threat && !spot) {
      // Hide: Lara heads for the side of her mother away from the zombie.
      const ax = t.x - threat.x;
      const ay = t.y - threat.y;
      const ad = Math.hypot(ax, ay) || 1;
      const hx = t.x + (ax / ad) * 0.55;
      const hy = t.y + (ay / ad) * 0.55;
      if (!world.blocked(hx, hy, 0.22)) {
        this.laraLeader.x = hx;
        this.laraLeader.y = hy;
      }
    }
    if (spot && (l.brain.clear(world, spot.lara.x, spot.lara.y) || Math.hypot(spot.lara.x - l.x, spot.lara.y - l.y) < 0.7)) {
      settled = this.go(l, spot.lara.x, spot.lara.y, dt, world);
      l.brain.restart(this.laraLeader);
    } else if (!beside) l.brain.update(dt, world, this.laraLeader, this.near, onScreen);
    this.near.length = 0;
    // Nobody stands inside anybody else, however tight the corner Raj backs them into.
    this.part(world, t, raj, ROOM.rajTanvi);
    this.part(world, l, raj, ROOM.rajLara);
    this.part(world, l, t, ROOM.tanviLara);
    this.holding = !threat && !spot && this.atSide();

    // Moods and where they look.
    for (const m of [t, l]) {
      m.gestureT = Math.max(0, m.gestureT - dt);
      if (m.gestureT > 0) continue;
      m.mood = m.brain.speed > 0.3 ? 'walk' : 'idle';
      m.look = Number.NaN;
    }
    if (this.post) {
      if (there && t.gestureT <= 0) {
        t.mood = 'work';
        t.look = this.post.face;
      }
      if (settled && l.gestureT <= 0) {
        l.mood = 'cover';
        const z = threat ?? raj;
        l.look = Math.atan2(z.y - l.y, z.x - l.x);
      }
    } else if (threat) {
      const faceIt = (m: Member): number => Math.atan2(threat!.y - m.y, threat!.x - m.x);
      if (t.gestureT <= 0 && (there || !this.cover)) {
        t.mood = this.cover ? 'cover' : 'guard';
        t.look = faceIt(t);
      }
      if (l.gestureT <= 0 && (settled || !this.cover)) {
        l.mood = this.cover ? 'cover' : 'hide';
        l.look = faceIt(l);
      }
    } else if (this.cover) {
      // A moment longer, listening.
      if (there && t.gestureT <= 0) t.mood = 'cover';
      if (settled && l.gestureT <= 0) l.mood = 'cover';
    } else if (this.stillFor > 1.2) {
      // Waiting for Raj: they glance about, Lara at her mother now and then.
      if (t.gestureT <= 0) t.look = t.brain.heading + Math.sin(this.time * 0.6) * 1.1;
      if (l.gestureT <= 0) l.look = Math.sin(this.time * 0.45 + 1.7) > 0.6 ? Math.atan2(t.y - l.y, t.x - l.x) : l.brain.heading + Math.sin(this.time * 0.8 + 2) * 0.8;
    }

    // The wrench comes down.
    if (this.blow && (this.blow.t -= dt) <= 0) {
      const z = zombies[this.blow.index];
      if (z?.active && z.down === 0 && Math.hypot(z.x - t.x, z.y - t.y) < BLOW_REACH) this.calls.push({ who: 'tanvi', kind: 'blow', x: z.x, y: z.y, index: this.blow.index });
      this.blow = null;
    }
    // Tanvi fends off whatever has got to her or Lara, and one that lunges at Raj close by her.
    if (this.shoveCd <= 0 && t.gestureT <= 0) {
      let [pick, pickD, forRaj]: [number, number, boolean] = [-1, Infinity, false];
      zombies.forEach((z, i) => {
        if (!z.active || z.down > 0) return;
        const d = Math.hypot(z.x - t.x, z.y - t.y);
        const own = d < FEND_REACH || (d < SHOVE_REACH && Math.hypot(z.x - l.x, z.y - l.y) < 1);
        const his = this.helpCd <= 0 && z.lunge > 0 && d <= SHOVE_REACH && Math.hypot(z.x - raj.x, z.y - raj.y) <= 2.2;
        if ((own || his) && d < pickD) [pick, pickD, forRaj] = [i, d, !own];
      });
      if (pick >= 0 && this.seen(world, t.x, t.y, zombies[pick]!.x, zombies[pick]!.y)) this.fend(zombies, pick, forRaj);
    }

    // Lara hears one coming up behind her father.
    if (this.warnCd <= 0 && raj.alive) {
      const fx = Math.cos(raj.facing);
      const fy = Math.sin(raj.facing);
      zombies.forEach((z, i) => {
        if (this.warnCd > 0 || !z.active || z.down > 0) return;
        const dx = z.x - raj.x;
        const dy = z.y - raj.y;
        const d = Math.hypot(dx, dy);
        if (d > WARN_RANGE || d < 1.2) return;
        if ((dx * fx + dy * fy) / d > -0.35) return;
        this.warnCd = WARN_COOLDOWN;
        l.mood = 'point';
        l.gestureT = 1.2;
        l.pointAt = Math.atan2(z.y - l.y, z.x - l.x);
        l.look = l.pointAt;
        this.calls.push({ who: 'lara', kind: 'behind', x: z.x, y: z.y, index: i });
      });
    }

    // Tanvi points out supplies Raj hasn't got to, once each, when nothing is attacking.
    if (!threat && !spot && this.spotCd <= 0) {
      let best = -1;
      let bestD = SPOT_RANGE;
      crates.forEach((c, i) => {
        if (!c.active || this.spotted.has(i)) return;
        if (Math.hypot(c.x - raj.x, c.y - raj.y) < 2) return;
        const d = Math.hypot(c.x - t.x, c.y - t.y);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      if (best >= 0) {
        const c = crates[best]!;
        this.spotted.add(best);
        this.spotCd = 6;
        t.mood = 'point';
        t.gestureT = 1.6;
        t.pointAt = Math.atan2(c.y - t.y, c.x - t.x);
        t.look = t.pointAt;
        this.calls.push({ who: 'tanvi', kind: 'loot', x: c.x, y: c.y, index: best });
      }
    }
  }
}
