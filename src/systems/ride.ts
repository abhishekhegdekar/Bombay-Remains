/**
 * The ropeway at Tiger Point (highPlaces.ts): out over the cloud on the service trolley, a plank under
 * two wheels, to the cabin that has hung on the wire since Sunday; then home again on its roof. Pure
 * rules, like the climb's (climb.ts); ropeScene.ts draws them.
 *
 * Where Raj is: `s`, metres of wire out from the station; and `swing`, radians to the right of
 * straight down (seen the way he rides). Whatever hangs from a wire is a pendulum, so all of it is
 * about swinging: he leans against it, the wind works for it, and everything that stands beside the
 * wire has to be passed hanging nearly straight. He wears a harness: he can lose skin and time out
 * there, never his life.
 */

/** Where the pylons stand along the wire, and where the cabin stopped. */
export const PYLONS = [64, 134] as const;
export const CABIN = 196;
/** How far from its middle he steps across to it, and where a cabin stands at the station. */
export const REACH = 2.6;
export const DOCK = 4;
/** The way across, station to station. */
export const SPAN = 430;
/** Which side of the first pylon the dead stand on (-1 is the left, going out), and how far along the wire they reach. */
export const PERCH = { side: -1, near: 2.4, clear: 0.045 } as const;
/** Swinging more than this past a pylon, he hits it. */
export const STRAIGHT = 0.2;
/** The wire that the cabin comes home by has three strands left in it; these are the last metres of it. */
export const LAST = { from: 30, secs: 9 } as const;
/** Faster than this it eats the wire, and faster than `over` it jumps on the saddle of a pylon. */
export const PACE = { easy: 3.7, over: 3.1, most: 5.4 } as const;
export const BLOWS = 7;
/** How near together the two of them have to swing to step across. */
export const GAP = 0.085;

const TROLLEY = { w2: 3.05, drag: 0.24, lean: 0.36, wind: 1.08 } as const;
const HUNG = { w2: 2.15, drag: 0.2, lean: 0.27, wind: 0.62 } as const;
const GUST = { warn: 1.4, blow: 2, first: 7, every: 10.5 } as const;

export type RidePhase = 'out' | 'step' | 'clamp' | 'back' | 'done';

export interface RideEvents {
  /** A turn of the crank, or of the winch, on the wire. */
  crank: boolean;
  /** Wind on its way, and here. */
  warn: boolean;
  blow: boolean;
  /** Coming up to a pylon (its number), over it, and into it. */
  near: number;
  past: number;
  strike: boolean;
  /** The dead on the pylon have hold of him. */
  grab: boolean;
  /** Both hands lost: he hangs by the harness. */
  slip: boolean;
  /** He is at the cabin; he tried to step across too wide; he is over. */
  there: boolean;
  wide: boolean;
  over: boolean;
  blow1: boolean;
  /** The brake lets go, and they are on their way. */
  free: boolean;
  /** Too much for the wire: a strand has parted. */
  ping: boolean;
  /** Two of them drop from the pylon on to the roof; one is knocked off it; the roof is clear. */
  board: boolean;
  hit: boolean;
  clear: boolean;
  /** The last strand begins to go; it drops a hand's breadth; they are in. */
  last: boolean;
  drop: boolean;
  dock: boolean;
}

const quiet = (): RideEvents => ({ crank: false, warn: false, blow: false, near: -1, past: -1, strike: false, grab: false, slip: false, there: false, wide: false, over: false, blow1: false, free: false, ping: false, board: false, hit: false, clear: false, last: false, drop: false, dock: false });

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export class Ride {
  phase: RidePhase = 'out';
  s = 2;
  v = 0;
  swing = 0;
  spin = 0;
  /** How he leans, -1 to 1. */
  lean = 0;
  hp = 100;
  /** What is left in his hands, 0 to 1. */
  grip = 1;
  t = 0;
  /** The cabin's own swing, while he is not on it. */
  hang = 0.05;
  hangSpin = 0.05;
  /** Blows at the brake, and the strands left in the wire. */
  blows = 0;
  strands = 3;
  /** How near the next strand is to parting, 0 to 1. */
  strain = 0;
  gust: 'none' | 'warn' | 'blow' = 'none';
  /** Which way it blows: 1 pushes him to the right. */
  side: 1 | -1 = 1;
  /** The dead on the roof with him, and how many blows this one has had. */
  aboard = 0;
  hits = 0;
  /** Seconds the last strand still holds, or -1. */
  left = -1;
  /** Seconds he still hangs by the harness, or in their hands. */
  stuck = 0;
  /** Easier: the wind is half as strong, the wire holds, and he steps across by himself. */
  assist = false;
  events = quiet();

  private gustT = 0;
  private next: number = GUST.first;
  private n = 0;
  private gone = 0;
  private told = -1;
  private struck = 0;
  private held = 0;
  private hitIn = 0;
  private wait = 0;
  private boarded = false;

  clearEvents(): void {
    this.events = quiet();
  }

  get done(): boolean {
    return this.phase === 'done';
  }

  /** How hard it blows, 0 to 1. */
  get wind(): number {
    if (this.gust === 'warn') return 0.12 + 0.2 * (this.gustT / GUST.warn);
    if (this.gust === 'blow') return 0.12 + 0.88 * Math.sin(Math.PI * clamp(this.gustT / GUST.blow, 0, 1));
    return 0.12;
  }

  /** How far the trolley and the cabin hang apart. */
  get gap(): number {
    return Math.abs(this.swing - this.hang);
  }

  /** The dead on the pylon can get at him where he is now. */
  get reached(): boolean {
    return this.phase === 'out' && Math.abs(this.s - PYLONS[0]) < PERCH.near && this.swing * -PERCH.side < PERCH.clear;
  }

  /** `x` leans, `y` cranks him along (or tells the winch how fast), `act` is the one button. */
  step(dt: number, x: number, y: number, act: boolean): void {
    if (this.phase === 'done') return;
    this.t += dt;
    this.struck -= dt;
    this.held -= dt;
    this.hitIn -= dt;
    this.stuck = Math.max(0, this.stuck - dt);
    this.lean += (clamp(x, -1, 1) - this.lean) * Math.min(1, dt * 7);
    this.weather(dt);
    this.pendulum(dt);
    if (this.phase === 'out') this.ride(dt, y);
    else if (this.phase === 'step') this.across(act);
    else if (this.phase === 'clamp') this.brake(dt, act);
    else this.home(dt, y, act);
    this.hands(dt);
  }

  private weather(dt: number): void {
    if (this.gust === 'none') {
      // Not while he is at a pylon, nor in the last metres: one thing at a time.
      const busy = this.phase === 'step' || this.phase === 'clamp' || this.left >= 0 || this.aboard > 0 || PYLONS.some((p) => Math.abs(this.s - p) < 9);
      if (!busy) this.next -= dt;
      if (this.next > 0) return;
      this.gust = 'warn';
      this.gustT = 0;
      this.side = [1, -1, -1, 1, -1][this.n++ % 5] as 1 | -1;
      this.events.warn = true;
      return;
    }
    this.gustT += dt;
    if (this.gust === 'warn' && this.gustT >= GUST.warn) {
      this.gust = 'blow';
      this.gustT = 0;
      this.events.blow = true;
    } else if (this.gust === 'blow' && this.gustT >= GUST.blow) {
      this.gust = 'none';
      this.next = GUST.every;
    }
  }

  private pendulum(dt: number): void {
    const k = this.phase === 'out' || this.phase === 'step' ? TROLLEY : HUNG;
    const push = this.gust === 'blow' ? this.wind * k.wind * this.side * (this.assist ? 0.5 : 1) : 0;
    // A breeze that never quite stops, so nothing ever hangs dead still.
    const breeze = 0.035 * Math.sin(this.t * 1.1) + 0.02 * Math.sin(this.t * 2.7);
    this.spin += (-k.w2 * Math.sin(this.swing) - k.drag * this.spin + k.lean * this.lean + push + breeze) * dt;
    this.swing = clamp(this.swing + this.spin * dt, -0.8, 0.8);
    if (this.phase !== 'out' && this.phase !== 'step') {
      this.hang = this.swing;
      this.hangSpin = this.spin;
      return;
    }
    // Six children, and none of them can sit still.
    this.hangSpin += (-HUNG.w2 * Math.sin(this.hang) - 0.1 * this.hangSpin + 0.035 * Math.sin(this.t * 1.35)) * dt;
    this.hang = clamp(this.hang + this.hangSpin * dt, -0.14, 0.14);
  }

  /** What holding on costs him, and what happens when there is nothing left. */
  private hands(dt: number): void {
    const over = Math.abs(this.swing) - 0.25;
    this.grip = clamp(this.grip + (over > 0 ? -(0.1 + over * 2.4) : 0.14) * dt, 0, 1);
    if (this.grip <= 0) {
      this.events.slip = true;
      this.hurt(16);
      this.grip = 0.6;
      this.spin *= 0.35;
      this.v *= 0.2;
      this.stuck = 1.6;
    }
  }

  private hurt(n: number): void {
    // (The harness holds, whatever else gives.)
    this.hp = Math.max(8, this.hp - n);
  }

  /** Moves along the wire, with the sound of it. */
  private roll(dt: number): void {
    const was = this.s;
    this.s += this.v * dt;
    this.gone += Math.abs(this.v) * dt;
    if (this.gone > 0.85) {
      this.gone = 0;
      this.events.crank = true;
    }
    for (const [i, p] of PYLONS.entries()) {
      const ahead = this.phase === 'out' ? p - this.s : this.s - p;
      if (ahead < 15 && ahead > 0 && this.told !== i + (this.phase === 'out' ? 0 : 10)) {
        this.told = i + (this.phase === 'out' ? 0 : 10);
        this.events.near = i;
      }
      if ((was - p) * (this.s - p) <= 0 && was !== this.s) this.events.past = i;
    }
  }

  private ride(dt: number, y: number): void {
    const pace = this.stuck > 0 ? 0 : clamp(y, -0.6, 1) * 2.5 * (this.gust === 'blow' ? 0.55 : 1);
    this.v += (pace - this.v) * Math.min(1, dt * 2.6);
    for (const p of PYLONS) {
      // The arm of the pylon: whoever swings goes into it, and is thrown back.
      if (this.struck > 0 || Math.abs(this.s - p) > 1.3 || Math.abs(this.swing) < STRAIGHT || this.v * (p - this.s) < 0) continue;
      this.struck = 1.6;
      this.events.strike = true;
      this.hurt(10);
      this.v = this.s < p ? -1.5 : 1.5;
      this.spin = -this.spin * 0.4 - Math.sign(this.swing) * 0.12;
    }
    if (this.reached && this.held <= 0) {
      this.held = 2.2;
      this.stuck = Math.max(this.stuck, 0.6);
      this.events.grab = true;
      this.hurt(8);
      this.spin += PERCH.side * 0.1;
    }
    this.roll(dt);
    this.s = Math.max(1, this.s);
    if (this.s < CABIN - REACH) return;
    // Not too hard, or he feels it, and so do they.
    if (this.v > 1.9) this.spin += 0.18;
    this.s = CABIN - REACH;
    this.v = 0;
    this.phase = 'step';
    this.gust = 'none';
    this.events.there = true;
  }

  private across(act: boolean): void {
    if (this.stuck > 0) return;
    const near = this.gap < GAP * (this.assist ? 1.5 : 1);
    if (!act && !(this.assist && near && this.t % 1 < 0.1)) return;
    if (!near) {
      this.events.wide = true;
      this.grip = Math.max(0.05, this.grip - 0.18);
      this.spin += 0.1 * Math.sign(this.spin || 1);
      this.stuck = 0.5;
      return;
    }
    this.events.over = true;
    this.phase = 'clamp';
    this.s = CABIN;
    this.swing = this.hang;
    this.spin = this.hangSpin;
    this.wait = 1.1;
  }

  private brake(dt: number, act: boolean): void {
    this.wait -= dt;
    if (this.blows >= BLOWS) {
      if (this.wait > 0) return;
      this.phase = 'back';
      this.next = 9;
      return;
    }
    if (!act || this.wait > 0) return;
    this.blows++;
    this.wait = 0.34;
    this.spin += this.blows % 2 ? 0.035 : -0.035;
    this.events.blow1 = true;
    if (this.blows < BLOWS) return;
    this.events.free = true;
    this.wait = 1.8;
    this.spin += 0.16;
  }

  private home(dt: number, y: number, act: boolean): void {
    const last = this.left >= 0;
    // With one strand left she runs it gently, whatever he shouts; at the very end, as fast as it goes.
    const most = last ? PACE.most : this.strands < 2 ? 3 : PACE.most;
    const pace = Math.min(most, last ? 2.2 + 3.2 * clamp(y, 0, 1) : clamp(3 + 2.4 * y, 0.5, PACE.most));
    this.v += (-pace - this.v) * Math.min(1, dt * 1.1);
    const speed = -this.v;
    if (!last) {
      const wear = Math.max(0, speed - PACE.easy) * 0.17 + Math.max(0, Math.abs(this.swing) - 0.16) * 0.7;
      this.strain = clamp(this.strain + (wear > 0 ? wear : -0.09) * dt, 0, 1);
    }
    const was = this.events.past;
    this.roll(dt);
    if (this.events.past >= 0 && was < 0) {
      if (speed > PACE.over) {
        this.strain = Math.min(1, this.strain + 0.34 * (speed - PACE.over + 0.5));
        this.spin += this.spin >= 0 ? 0.24 : -0.24;
        this.events.strike = true;
      }
      if (this.events.past === 0 && !this.boarded) {
        this.boarded = true;
        this.aboard = 2;
        this.hits = 0;
        this.events.board = true;
      }
    }
    if (this.strain >= 1) this.part();
    if (this.aboard > 0) this.fight(dt, act);
    if (this.s < LAST.from && this.left < 0) {
      this.left = LAST.secs * (this.assist ? 1.6 : 1);
      this.events.last = true;
    }
    if (last) {
      this.left -= dt;
      this.strain = clamp(1 - this.left / LAST.secs, 0, 1);
      if (this.left <= 0) {
        this.left = 5;
        this.events.drop = true;
        this.hurt(12);
        this.spin += 0.3;
      }
    }
    if (this.s > DOCK) return;
    this.s = DOCK;
    this.v = 0;
    this.phase = 'done';
    this.events.dock = true;
  }

  private part(): void {
    this.strain = 0.2;
    // The last one is not his to lose, not yet.
    if (this.strands < 2 || (this.assist && this.strands < 3)) return;
    this.strands--;
    this.events.ping = true;
    this.spin += this.spin >= 0 ? 0.3 : -0.3;
    this.hurt(5);
  }

  private fight(dt: number, act: boolean): void {
    this.hurt(4.5 * dt * (this.assist ? 0.5 : 1));
    if (!act || this.hitIn > 0) return;
    this.hitIn = 0.3;
    this.hits++;
    this.events.hit = true;
    if (this.hits < 3) return;
    this.hits = 0;
    if (--this.aboard === 0) this.events.clear = true;
  }

  goal(): string {
    if (this.phase === 'step') return 'Step across when the plank and the cabin swing together.';
    if (this.phase === 'clamp') return 'Break the brake loose on the roof of the cabin.';
    if (this.phase === 'done') return 'Everybody off, quickly.';
    if (this.phase === 'back') {
      if (this.left >= 0) return 'The wire is going. Full speed for the station!';
      if (this.aboard > 0) return 'They dropped on the roof with you. Knock them off!';
      return 'Ride home on the roof: slowly over the pylons, and never too fast for the wire.';
    }
    if (this.s > PYLONS[0] - 16 && this.s < PYLONS[0] + 3) return 'The dead are on the pylon, on your left. Lean right as you go past.';
    return 'Crank yourself out along the wire, and lean against the swing.';
  }

  steps(): Array<{ text: string; done: boolean }> {
    const at = ['out', 'step', 'clamp', 'back', 'done'].indexOf(this.phase);
    const all = ['Ride the service trolley out to the cabin', 'Get across to its roof', 'Break the brake loose', 'Bring the children home on the wire'];
    return all.slice(0, Math.min(all.length, at + 1)).map((text, i) => ({ text, done: i < at }));
  }
}
