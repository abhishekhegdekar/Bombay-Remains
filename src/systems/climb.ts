/**
 * The climb up the old relay tower in the camp (camp job "tower"): ladders and decks that go round
 * its four sides, two relay boxes to bring back, and the dish at the top to turn until somebody can
 * be heard. Pure rules, like the ground game's (foot.ts); towerScene.ts draws them.
 *
 * Where Raj is: `u`, how far round the tower, one for each side, always growing to the right as the
 * camera sees it from outside; and `y`, metres up. He wears Joseph's harness: a slip costs him a
 * couple of metres and some skin, never the climb.
 */

/** Metres up of each deck. The first is the ground. */
export const DECKS = [0, 13, 27, 42, 57, 72] as const;
/** Where round the tower the ladder up from each deck stands. */
export const LADDERS = [0, 1, 2.08, 3, 4.1] as const;
/** Half the width of the tower at the ground, and at the top deck. */
const FOOT = 4.6;
const NECK = 1.7;
export const TOP = DECKS[5];

/** Half the tower's width, y metres up. */
export function towerHalf(y: number): number {
  const k = Math.max(0, Math.min(1, y / TOP));
  // Splayed at the feet, nearly straight above.
  return NECK + (FOOT - NECK) * Math.pow(1 - k, 1.35);
}

/** How far out from the middle the walkway of a deck runs. */
export function deckHalf(i: number): number {
  return towerHalf(DECKS[i]!) + 0.62;
}

/** A place round a square of half-width `half`: across (x), towards the first side's view (z), and the way that side faces. */
export function around(u: number, half: number): { x: number; z: number; yaw: number } {
  const side = Math.round(u);
  const a = (u - side) * 2 * half;
  const yaw = (side * Math.PI) / 2;
  return { x: Math.sin(yaw) * half + Math.cos(yaw) * a, z: Math.cos(yaw) * half - Math.sin(yaw) * a, yaw };
}

/** A relay box: the deck it is bolted to, and where round it. */
export interface Relay {
  deck: number;
  u: number;
  /** 0 dead, 1 running. */
  k: number;
}

/** The planks missing from one deck. */
export const GAP = { deck: 3, from: 2.44, to: 2.62 } as const;
/** Where the lineman who never came down hangs beside the ladder. */
export const LINEMAN = { ladder: 3, y: 50.4, pulls: 4 } as const;
/** Where the dish is worked from, and which way it has to look (-1 to 1 of its travel). */
export const DISH = { u: 4.72, best: 0.44, ghost: -0.42, start: -0.95 } as const;

const UP = 1.8;
const DOWN = 2.6;
const WALK = 2.3;
const REACH = 0.85;
const GUST = { warn: 1.4, blow: 1.7, grace: 0.3, first: 3.2, every: 8.5 } as const;

export type ClimbMode = 'deck' | 'ladder' | 'leap' | 'slip' | 'grab' | 'dish' | 'done';

export interface ClimbEvents {
  /** A hand or a boot on a rung, or a step on the planks. */
  rung: boolean;
  step: boolean;
  /** Reached this deck (its number), or -1. */
  deck: number;
  /** Working at a box or the dish: a tick of it. */
  tick: boolean;
  /** This box runs again (its number), or -1. */
  fixed: number;
  warn: boolean;
  blow: boolean;
  slip: boolean;
  grab: boolean;
  pull: boolean;
  shaken: boolean;
  leap: boolean;
  land: boolean;
  /** Stopped at the gap. */
  edge: boolean;
  /** Tried to go up past a dead box. */
  blocked: boolean;
  /** The dish has them. */
  locked: boolean;
}

const quiet = (): ClimbEvents => ({ rung: false, step: false, deck: -1, tick: false, fixed: -1, warn: false, blow: false, slip: false, grab: false, pull: false, shaken: false, leap: false, land: false, edge: false, blocked: false, locked: false });

export class Climb {
  mode: ClimbMode = 'deck';
  u = -0.36;
  y = 0;
  /** The deck he is on, or the one below him. */
  deck = 0;
  hp = 100;
  breath = 1;
  t = 0;
  /** How far his hands and feet have gone on the rungs, or his feet on the planks (metres). */
  gone = 0;
  /** -1 to 1: which way he walks, or climbs. */
  dir = 0;
  readonly relays: Relay[] = [{ deck: 2, u: 1.55, k: 0 }, { deck: 4, u: 3.56, k: 0 }];
  /** 0 to 1 through a leap, a slip, or tearing loose. */
  k = 0;
  pulls = 0;
  shaken = false;
  /** Which way the dish looks, and how long it has been held on them (0 to 1). */
  dish: number = DISH.start;
  hold = 0;
  gust: 'none' | 'warn' | 'blow' = 'none';
  /** Easier: gusts don't pull him off, and he jumps by himself. */
  assist = false;
  events = quiet();

  private gustT = 0;
  private nextGust: number = GUST.first;
  private from = 0;
  private to = 0;
  private stride = 0;
  private tick = 0;
  private spent = false;
  private atEdge = false;
  private toldBlocked = 0;
  private walkedOff = false;

  clearEvents(): void {
    this.events = quiet();
  }

  /** How hard the wind blows right now, 0 to 1: a breeze that grows with height, and the gust on top. */
  get wind(): number {
    const breeze = 0.12 + 0.2 * (this.y / TOP);
    if (this.gust === 'warn') return breeze + 0.18 * (this.gustT / GUST.warn);
    if (this.gust === 'blow') return breeze + 0.7 * Math.sin(Math.PI * Math.min(1, this.gustT / GUST.blow + 0.12));
    return breeze;
  }

  /** How well the dish hears them, 0 to 1. There is a weaker echo off the hills on the wrong side. */
  get signal(): number {
    const near = Math.exp(-(((this.dish - DISH.best) / 0.17) ** 2));
    const ghost = 0.46 * Math.exp(-(((this.dish - DISH.ghost) / 0.16) ** 2));
    return Math.max(0.04, near, ghost);
  }

  /** The dead box on this deck, if there is one. */
  get job(): Relay | null {
    return this.mode === 'deck' ? this.relays.find((r) => r.deck === this.deck && r.k < 1) ?? null : null;
  }

  /** Standing at the box and working on it. */
  get working(): boolean {
    const r = this.job;
    return !!r && this.dir === 0 && Math.abs(r.u - this.u) * this.side < REACH;
  }

  /** At the edge of the missing planks, with a jump to make. */
  get edge(): boolean {
    return this.mode === 'deck' && this.atEdge;
  }

  get fixed(): number {
    return this.relays.filter((r) => r.k >= 1).length + (this.mode === 'done' ? 1 : 0);
  }

  /** Metres along one side of the deck he is on. */
  private get side(): number {
    return 2 * deckHalf(this.deck);
  }

  /** How far round this deck he can walk. */
  private get ends(): [number, number] {
    if (this.deck === 0) return [-0.42, 0.3];
    if (this.deck === 5) return [LADDERS[4] - 0.22, DISH.u];
    return [LADDERS[this.deck - 1]! - 0.2, LADDERS[this.deck]! + 0.2];
  }

  /** What to walk to next on this deck: the dead box, the dish, or the way up. */
  get next(): number {
    return this.job?.u ?? (this.deck === 5 ? DISH.u : LADDERS[this.deck]!);
  }

  /** `x`, `y`: the stick (right, up). `act`: Swing pressed this frame. */
  step(dt: number, x: number, y: number, act: boolean): void {
    if (this.mode === 'done') return;
    this.t += dt;
    this.toldBlocked -= dt;
    this.dir = 0;
    if (this.mode === 'deck') this.onDeck(dt, x, y, act);
    else if (this.mode === 'ladder') this.onLadder(dt, y);
    else if (this.mode === 'grab') this.held(dt, act);
    else if (this.mode === 'dish') this.atDish(dt, x, y);
    else {
      // Through the air: over the gap, or down the ladder till the harness holds.
      this.k = Math.min(1, this.k + dt / (this.mode === 'leap' ? 0.62 : 0.5));
      const k = this.mode === 'slip' ? this.k * this.k : this.k;
      if (this.mode === 'leap') this.u = this.from + (this.to - this.from) * k;
      else this.y = this.from + (this.to - this.from) * k;
      if (this.k >= 1) {
        this.events.land = true;
        this.mode = this.mode === 'leap' ? 'deck' : 'ladder';
      }
    }
    this.blowing(dt);
    const rest = this.mode === 'deck' || this.mode === 'dish' ? 0.34 : this.mode === 'ladder' && this.dir === 0 ? 0.11 : 0;
    this.breath = Math.min(1, this.breath + rest * dt);
    if (this.breath <= 0.02) this.spent = true;
    else if (this.breath > 0.3) this.spent = false;
  }

  private onDeck(dt: number, x: number, y: number, act: boolean): void {
    const here = (at: number): boolean => Math.abs(at - this.u) * this.side < 0.42;
    const up = LADDERS[this.deck];
    // Up the ladder, or down the one he came by.
    if (y > 0.4 && Math.abs(x) < 0.75) {
      if (up !== undefined && here(up)) {
        if (!this.job) return this.mount(up);
        if (this.toldBlocked <= 0) {
          this.toldBlocked = 4;
          this.events.blocked = true;
        }
      }
      // With nothing to climb here, "up" means on: to the box, the dish or the next ladder.
      const way = this.next - this.u;
      x = Math.abs(way) * this.side > (this.job || this.deck === 5 ? REACH * 0.5 : 0.2) ? Math.sign(way) : 0;
    } else if (y < -0.4 && this.deck > 0 && here(LADDERS[this.deck - 1]!) && Math.abs(x) < 0.6) {
      this.deck--;
      this.mode = 'ladder';
      this.u = LADDERS[this.deck]!;
      this.y -= 0.3;
      return;
    }
    if (Math.abs(x) > 0.2) {
      this.walk(dt, x, act);
      return;
    }
    if (act && this.atEdge) return this.leap();
    this.stride = 0;
    const r = this.job;
    if (r && this.working) {
      r.k = Math.min(1, r.k + dt / 2.8);
      this.ticking(dt);
      if (r.k >= 1) this.events.fixed = this.relays.indexOf(r);
    } else if (this.deck === 5 && !this.walkedOff && Math.abs(DISH.u - this.u) * this.side < REACH) {
      this.mode = 'dish';
      this.u = DISH.u;
    }
  }

  private mount(at: number): void {
    this.mode = 'ladder';
    this.u = at;
    this.y += 0.05;
    this.atEdge = false;
  }

  private walk(dt: number, x: number, act: boolean): void {
    this.walkedOff = false;
    const v = Math.max(-1, Math.min(1, x));
    this.dir = v;
    const was = this.u;
    let u = was + (v * WALK * dt) / this.side;
    const [lo, hi] = this.ends;
    u = Math.max(lo, Math.min(hi, u));
    if (this.deck === GAP.deck) {
      const [a, b] = [GAP.from - 0.03, GAP.to + 0.03];
      const stop = was <= a && u > a ? a : was >= b && u < b ? b : null;
      if (stop !== null) {
        this.u = stop;
        this.dir = 0;
        if (!this.atEdge) this.events.edge = true;
        this.atEdge = true;
        if (act || this.assist) this.leap();
        return;
      }
      this.atEdge = false;
    }
    this.u = u;
    const d = Math.abs(u - was) * this.side;
    if (!d) this.dir = 0;
    this.gone += d;
    this.stride += d;
    if (this.stride > 0.72) {
      this.stride = 0;
      this.events.step = true;
    }
  }

  private leap(): void {
    this.mode = 'leap';
    this.k = 0;
    this.from = this.u;
    this.to = this.u < (GAP.from + GAP.to) / 2 ? GAP.to + 0.06 : GAP.from - 0.06;
    this.dir = Math.sign(this.to - this.from);
    this.atEdge = false;
    this.events.leap = true;
  }

  private onLadder(dt: number, y: number): void {
    if (Math.abs(y) < 0.25) return;
    if (this.gust === 'blow' && this.gustT > GUST.grace && !this.assist) {
      // Moving while it blows: a hand comes off.
      this.mode = 'slip';
      this.k = 0;
      this.from = this.y;
      this.to = Math.max(DECKS[this.deck]! + 0.4, this.y - 2.3);
      this.hp = Math.max(10, this.hp - 7);
      this.breath = Math.max(0, this.breath - 0.2);
      this.events.slip = true;
      return;
    }
    const v = (y > 0 ? UP : DOWN) * Math.sign(y) * Math.min(1, Math.abs(y)) * (this.spent ? 0.5 : 1);
    this.dir = Math.sign(y) * Math.min(1, Math.abs(y));
    const top = DECKS[this.deck + 1]!;
    this.y += v * dt;
    if (this.deck === LINEMAN.ladder && !this.shaken && v > 0 && this.y >= LINEMAN.y) {
      this.y = LINEMAN.y;
      this.mode = 'grab';
      this.pulls = 0;
      this.k = 0;
      this.gust = 'none';
      this.nextGust = Math.max(this.nextGust, 4);
      this.events.grab = true;
      return;
    }
    if (v > 0) this.breath = Math.max(0, this.breath - dt * (this.assist ? 0.03 : 0.062));
    this.gone += Math.abs(v) * dt;
    this.stride += Math.abs(v) * dt;
    if (this.stride > 0.6) {
      this.stride = 0;
      this.events.rung = true;
    }
    if (this.y >= top) {
      this.y = top;
      this.deck++;
      this.mode = 'deck';
      this.events.deck = this.deck;
    } else if (this.y <= DECKS[this.deck]!) {
      this.y = DECKS[this.deck]!;
      this.mode = 'deck';
    }
  }

  /** The lineman has him by the leg: hit him till he lets go. */
  private held(dt: number, act: boolean): void {
    this.k += dt;
    if (this.k > 1.3) this.hp = Math.max(10, this.hp - 5 * dt);
    if (!act) return;
    this.pulls++;
    this.events.pull = true;
    if (this.pulls >= LINEMAN.pulls) {
      this.shaken = true;
      this.events.shaken = true;
      this.mode = 'ladder';
    }
  }

  private atDish(dt: number, x: number, y: number): void {
    if (y < -0.6 && Math.abs(x) < 0.4) {
      this.mode = 'deck';
      this.walkedOff = true;
      return;
    }
    if (Math.abs(x) > 0.2) {
      this.dir = x;
      this.dish = Math.max(-1, Math.min(1, this.dish + x * 0.5 * dt));
      this.ticking(dt);
    }
    // Held on them a moment, it locks.
    this.hold = this.signal > 0.84 && Math.abs(x) <= 0.2 ? this.hold + dt / 1.3 : Math.max(0, this.hold - dt * 2);
    if (this.hold < 1) return;
    this.mode = 'done';
    this.events.locked = true;
  }

  private ticking(dt: number): void {
    this.tick -= dt;
    if (this.tick > 0) return;
    this.tick = 0.42;
    this.events.tick = true;
  }

  /** Gusts come only while he hangs on a ladder, above the first deck, and each one can be heard coming. */
  private blowing(dt: number): void {
    if (this.gust !== 'none') {
      this.gustT += dt;
      if (this.gust === 'warn' && this.gustT >= GUST.warn) {
        this.gust = 'blow';
        this.gustT = 0;
        this.events.blow = true;
      } else if (this.gust === 'blow' && this.gustT >= GUST.blow) {
        this.gust = 'none';
        this.nextGust = GUST.every;
      }
      return;
    }
    if (this.mode !== 'ladder' || this.deck < 1) return;
    this.nextGust -= dt;
    if (this.nextGust > 0) return;
    // Not in the last metres below a deck: he would be off the ladder before it came.
    if (DECKS[this.deck + 1]! - this.y < 3.5) return;
    this.gust = 'warn';
    this.gustT = 0;
    this.events.warn = true;
  }

  /** What there is to do now, for the goal line. */
  goal(): string {
    if (this.mode === 'done') return 'Listen.';
    if (this.mode === 'grab') return 'It has your leg. Hit it until it lets go!';
    if (this.fixed === 0) return this.deck >= 2 ? 'Bring the first relay box back to life.' : 'Climb to the first relay box.';
    if (this.fixed === 1) return this.deck >= 4 ? 'Bring the second relay box back to life.' : 'Climb to the second relay box.';
    return this.deck === 5 ? 'Turn the dish until the signal is strongest, then hold it there.' : 'Climb to the dish at the top.';
  }

  /** The job as the quest book lists it: what is behind him, and what he is at. */
  steps(): Array<{ text: string; done: boolean; count?: string }> {
    const all = ['Restart the first relay box', 'Restart the second relay box', 'Turn the dish at the top'];
    return all.slice(0, this.fixed + 1).map((text, i) => ({ text, done: i < this.fixed, count: i === this.fixed ? `${Math.round(this.y)} m up` : undefined }));
  }
}
