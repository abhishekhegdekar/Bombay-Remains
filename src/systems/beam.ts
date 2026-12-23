/**
 * The lamp at Jaitapur, turned by hand: three boats have to come in through the reef after dark, and
 * they go where the light on the water goes. No DOM and no three.js here (the picture is
 * render3d/lampScene.ts, the play of it ui/lampPlay.ts).
 *
 * The sea is flat, in metres, with the lamp over (0, 0) and the open sea towards -z. The light is a
 * round spot on it, at a bearing (0 is straight out, more is to the right) and a reach.
 */
export const LAMP = {
  /** How high the lamp is over the water, how far round it turns to each side, and how near and far it reaches. */
  y: 41, arc: 1.22, near: 58, far: 345,
  /** The spot's radius, and how far from its middle a boat can still see where it is meant to go. */
  spot: 14, see: 30,
  /** Seconds from a full tank to an empty one, what a stroke of the pump gives back, and when the light starts to fail. */
  lasts: 40, stroke: 0.09, low: 0.34,
} as const;

export interface Rock { x: number; z: number; r: number }

/** The reef, in two broken rings round the headland, by bearing and reach. Each ring has two ways through. */
const RINGS: ReadonlyArray<{ reach: number; at: readonly number[] }> = [
  { reach: 176, at: [-1.16, -1.0, -0.84, -0.68, -0.52, -0.1, 0.04, 0.18, 0.7, 0.86, 1.02, 1.18] },
  { reach: 112, at: [-1.1, -0.86, -0.62, -0.4, -0.2, 0.26, 0.46, 0.64] },
];
/** Stones by themselves, out where the boats come from and close in. */
const STRAYS: readonly Rock[] = [{ x: -118, z: -214, r: 6 }, { x: 22, z: -238, r: 6.5 }, { x: 150, z: -205, r: 6 }, { x: 24, z: -66, r: 4.5 }, { x: -46, z: -62, r: 5.5 }, { x: 124, z: -66, r: 6.5 }];

export const ROCKS: readonly Rock[] = [
  ...RINGS.flatMap(({ reach, at }, k) => at.map((a, i): Rock => {
    const r = reach + Math.sin(i * 2.7 + k * 1.9) * 8;
    return { x: Math.sin(a) * r, z: -Math.cos(a) * r, r: 7.4 + Math.sin(i * 4.1 + k) * 1.7 };
  })),
  ...STRAYS,
];

/** The mouth of the little harbour under the headland: in there they know the way. */
export const HARBOUR = { x: 74, z: -46, r: 17 } as const;
/** Where each of them ties up. */
export const MOORINGS = [{ x: 101, z: -21, yaw: 2.2 }, { x: 95, z: -13, yaw: 2.2 }, { x: 107.1, z: -29.7, yaw: 2.2 }] as const;

/** A boat's own size, as it matters to rocks. */
export const BEAMY = 3.2;
const START = [{ x: -52, z: -262 }, { x: -205, z: -176 }, { x: 108, z: -322 }] as const;
/** What each boat has in it: how fast she goes, and how fast she turns. */
const HANDS = [{ v: 7.2, turn: 0.72 }, { v: 6.4, turn: 0.5 }, { v: 7.4, turn: 0.72 }] as const;

/** The ship with no lights: how long and wide, the line she drifts along, how fast, and where somebody first sees her. */
export const SHIP = { long: 136, wide: 22, z: -246, from: 390, near: 300, to: -460, v: 7.5 } as const;
/** The mist that comes off the land while the second boat is on her way in. */
export const MIST = { r: 62, from: { x: -150, z: -150 }, to: { x: 30, z: -128 }, secs: 95 } as const;

export interface Boat {
  x: number;
  z: number;
  /** Which way she points: 0 is towards the open sea (-z), more is to the right. */
  yaw: number;
  v: number;
  /** 1 whole to 0 holed. */
  hull: number;
  state: 'far' | 'sea' | 'in' | 'home';
  /** She has the light in front of her. */
  led: boolean;
  /** Seconds since she last had it. */
  dark: number;
  /** Seconds until a knock can hurt her again, and seconds that she lies still, frightened. */
  sore: number;
  scared: number;
}

export interface BeamEvents {
  caught: boolean;
  lost: boolean;
  bump: boolean;
  holed: boolean;
  /** The boat that has just come into the harbour, or -1. */
  home: number;
  /** The boat that has just called, or -1. */
  calls: number;
  low: boolean;
  out: boolean;
  stroke: boolean;
  mist: boolean;
  ship: boolean;
  /** The light is on the ship: something up there has seen it. */
  seen: boolean;
  /** She is past. */
  past: boolean;
}

const none = (): BeamEvents => ({ caught: false, lost: false, bump: false, holed: false, home: -1, calls: -1, low: false, out: false, stroke: false, mist: false, ship: false, seen: false, past: false });
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

const GOALS = {
  first: 'Put the light on the water in front of the boat, and lead her in through the gaps in the reef.',
  second: 'The second boat is slow to turn. Lead her wide of the rocks, and stay close to her in the mist.',
  third: 'Lead the last boat in.',
  ship: 'There is a ship with no lights. Keep your light off her, and hold the boat back until she is past.',
  done: 'All three are in.',
} as const;

export class Beam {
  /** Where the light is, and how fast it is moving. */
  a = -0.1;
  r = 190;
  private va = 0;
  private vr = 0;
  /** What is in the lamp's tank, and seconds since the last stroke of the pump. */
  tank = 1;
  stroked = 9;
  readonly boats: Boat[] = START.map((s) => ({ ...s, yaw: Math.PI, v: 0, hull: 1, state: 'far', led: false, dark: 0, sore: 0, scared: 0 }));
  /** Which boat it is about, 0 to 2, and the seconds until the next one calls. */
  i = 0;
  private wait = 1.5;
  /** Where the ship is on her line, while she is there; and how long the light has been on her in all. */
  ship: { x: number; on: boolean; lit: number; groan: number } = { x: SHIP.from, on: false, lit: 0, groan: 0 };
  mist: { x: number; z: number; k: number } = { x: MIST.from.x, z: MIST.from.z, k: 0 };
  private mistT = -1;
  /** Knocks in all, for what is said afterwards. */
  knocks = 0;
  assist = false;
  t = 0;
  events = none();

  get x(): number {
    return Math.sin(this.a) * this.r;
  }

  get z(): number {
    return -Math.cos(this.a) * this.r;
  }

  /** How bright the lamp burns, 0 to 1. */
  get bright(): number {
    return this.tank >= LAMP.low ? 1 : this.tank <= 0 ? 0 : 0.25 + (0.75 * this.tank) / LAMP.low;
  }

  /** The spot's radius now. */
  get spot(): number {
    return LAMP.spot * (0.62 + 0.38 * this.bright);
  }

  get boat(): Boat | null {
    return this.boats[this.i] ?? null;
  }

  get done(): boolean {
    return this.i > 2;
  }

  /** How thick the mist is at a place, 0 to 1. */
  misty(x: number, z: number): number {
    return this.mist.k * clamp(1.5 - Math.hypot(x - this.mist.x, z - this.mist.z) / MIST.r, 0, 1);
  }

  /** The light is on the ship. */
  get onShip(): boolean {
    return this.ship.on && this.bright > 0.1 && Math.abs(this.x - this.ship.x) < SHIP.long / 2 + this.spot * 0.4 && Math.abs(this.z - SHIP.z) < SHIP.wide / 2 + this.spot * 0.6;
  }

  clearEvents(): void {
    this.events = none();
  }

  /** `x`, `y`: the stick, right and further out. `pump`: one stroke of the pump. */
  step(dt: number, x: number, y: number, pump: boolean): void {
    this.t += dt;
    this.swing(dt, x, y);
    this.burn(dt, pump);
    this.sea(dt);
    const b = this.boat;
    if (b) this.sail(dt, b, HANDS[this.i]!);
    // Those who are in go on to the jetty by themselves.
    this.boats.forEach((o, i) => o.state === 'in' && this.moor(dt, o, MOORINGS[i]!));
  }

  /** The lens is as heavy as a cow: it takes a moment to get going, and to stop. */
  private swing(dt: number, x: number, y: number): void {
    const near = this.boat && this.boat.state === 'sea' ? Math.hypot(this.x - this.boat.x, this.z - this.boat.z) : 99;
    // Finer close to her, so that the light can be laid just ahead.
    const fine = near < 44 ? (this.assist ? 0.55 : 0.7) : 1;
    const k = 1 - Math.exp(-dt * 6);
    this.va += (x * 0.62 * fine - this.va) * k;
    this.vr += (y * 0.72 * fine - this.vr) * k;
    this.a = clamp(this.a + this.va * dt, -LAMP.arc, LAMP.arc);
    this.r = clamp(this.r * Math.exp(this.vr * dt), LAMP.near, LAMP.far);
    if (Math.abs(this.a) >= LAMP.arc) this.va = 0;
  }

  private burn(dt: number, pump: boolean): void {
    if (this.done) return;
    const was = this.tank;
    this.stroked += dt;
    if (this.boat!.state === 'sea') this.tank = Math.max(0, this.tank - dt / (LAMP.lasts * (this.assist ? 1.5 : 1)));
    if (pump && this.tank < 0.999) {
      this.tank = Math.min(1, this.tank + LAMP.stroke);
      this.stroked = 0;
      this.events.stroke = true;
    }
    if (was >= LAMP.low && this.tank < LAMP.low) this.events.low = true;
    if (was > 0 && this.tank <= 0) this.events.out = true;
  }

  /** What else is out there: the next boat, the mist, the ship. */
  private sea(dt: number): void {
    const b = this.boat;
    if (b?.state === 'far') {
      this.wait -= dt;
      if (this.wait <= 0) {
        b.state = 'sea';
        b.yaw = Math.PI + (this.i === 1 ? -1.1 : 0);
        this.events.calls = this.i;
      }
    }
    if (this.i === 1 && b!.state === 'sea' && this.mistT < 0 && Math.hypot(b!.x - START[1].x, b!.z - START[1].z) > 34) {
      this.mistT = 0;
      this.events.mist = true;
    }
    if (this.mistT >= 0) {
      this.mistT += dt;
      const k = Math.min(1, this.mistT / MIST.secs);
      this.mist.x = MIST.from.x + (MIST.to.x - MIST.from.x) * k;
      this.mist.z = MIST.from.z + (MIST.to.z - MIST.from.z) * k;
      const want = this.i === 1 && k < 1 ? 1 : 0;
      this.mist.k += clamp(want - this.mist.k, -dt / 6, dt / 7);
    }
    const s = this.ship;
    if (this.i === 2 && !s.on && s.x === SHIP.from) s.on = true;
    if (!s.on) return;
    const was = s.x;
    s.x -= SHIP.v * dt;
    if (was > SHIP.near && s.x <= SHIP.near) this.events.ship = true;
    if (was + SHIP.long / 2 > b0x(this) && s.x + SHIP.long / 2 <= b0x(this)) this.events.past = true;
    if (s.x < SHIP.to) s.on = false;
    if (this.onShip) {
      s.lit += dt;
      s.groan -= dt;
      if (s.groan <= 0) {
        s.groan = 2.6;
        this.events.seen = true;
        if (b) b.scared = 2;
      }
    }
  }

  private sail(dt: number, b: Boat, hand: { v: number; turn: number }): void {
    if (b.state !== 'sea') return;
    b.sore -= dt;
    b.scared -= dt;
    const [dx, dz] = [this.x - b.x, this.z - b.z];
    const d = Math.hypot(dx, dz);
    const see = LAMP.see * (0.5 + 0.5 * this.bright) * (1 - 0.34 * this.misty(b.x, b.z)) * (this.assist ? 1.25 : 1);
    const was = b.led;
    b.led = this.bright > 0 && d < see;
    if (b.led && !was) this.events.caught = true;
    if (!b.led && was) this.events.lost = true;
    b.dark = b.led ? 0 : b.dark + dt;
    if (b.led && b.scared <= 0) {
      // She turns towards the middle of the light, and slows down as she comes up to it.
      const turn = wrap(Math.atan2(dx, -dz) - b.yaw);
      if (d > 2.5) b.yaw = wrap(b.yaw + clamp(turn, -hand.turn * dt, hand.turn * dt));
      const want = hand.v * clamp((d - 3) / 9, 0, 1) * (Math.abs(turn) > 1.3 ? 0.35 : 1);
      b.v += clamp(want - b.v, -5 * dt, 3.2 * dt);
    } else {
      // In the dark she stops, and the swell carries her towards the land.
      b.v += clamp(-b.v, -2.4 * dt, 2.4 * dt);
      if (b.dark > 2.5) b.z += 0.75 * dt;
    }
    b.x += Math.sin(b.yaw) * b.v * dt;
    b.z -= Math.cos(b.yaw) * b.v * dt;
    for (const o of ROCKS) this.touch(b, o.x, o.z, o.r + BEAMY, 0.34);
    const s = this.ship;
    if (s.on && Math.abs(b.x - s.x) < SHIP.long / 2 + BEAMY && Math.abs(b.z - SHIP.z) < SHIP.wide / 2 + BEAMY) {
      b.z = SHIP.z + Math.sign(b.z - SHIP.z || -1) * (SHIP.wide / 2 + BEAMY + 0.5);
      this.knock(b, 0.5);
    }
    if (b.hull <= 0) {
      // They bail her out, back where she came from, and try again.
      Object.assign(b, { ...START[this.i]!, yaw: Math.PI, v: 0, hull: 1, led: false, sore: 0 });
      this.events.holed = true;
    }
    if (Math.hypot(b.x - HARBOUR.x, b.z - HARBOUR.z) < HARBOUR.r) {
      b.state = 'in';
      this.events.home = this.i++;
      this.wait = 5;
      this.tank = Math.max(this.tank, 0.6);
    }
  }

  private touch(b: Boat, x: number, z: number, r: number, harm: number): void {
    const [dx, dz] = [b.x - x, b.z - z];
    const d = Math.hypot(dx, dz);
    if (d >= r) return;
    b.x = x + (dx / (d || 1)) * (r + 0.4);
    b.z = z + (dz / (d || 1)) * (r + 0.4);
    this.knock(b, harm);
  }

  private knock(b: Boat, harm: number): void {
    b.v *= -0.35;
    if (b.sore > 0) return;
    // (Everybody aboard holds on for a moment: time to bring the light round.)
    b.sore = 2.4;
    b.scared = Math.max(b.scared, 1.2);
    b.hull = Math.max(0, b.hull - harm * (this.assist ? 0.5 : 1));
    if (b.hull < 0.02) b.hull = 0;
    this.knocks++;
    this.events.bump = true;
  }

  private moor(dt: number, b: Boat, m: { x: number; z: number; yaw: number }): void {
    const [dx, dz] = [m.x - b.x, m.z - b.z];
    const d = Math.hypot(dx, dz);
    if (d < 0.6) {
      b.v = 0;
      b.yaw += wrap(m.yaw - b.yaw) * Math.min(1, dt * 1.5);
      if (Math.abs(wrap(m.yaw - b.yaw)) < 0.05) b.state = 'home';
      return;
    }
    b.yaw += wrap(Math.atan2(dx, -dz) - b.yaw) * Math.min(1, dt * 1.6);
    b.v += (Math.min(5.5, d * 0.8) - b.v) * Math.min(1, dt * 2);
    b.x += (dx / d) * b.v * dt;
    b.z += (dz / d) * b.v * dt;
  }

  goal(): string {
    if (this.done) return GOALS.done;
    if (this.i === 2 && this.ship.on && this.ship.x < SHIP.near && this.ship.x + SHIP.long / 2 > this.boats[2]!.x - 12) return GOALS.ship;
    return [GOALS.first, GOALS.second, GOALS.third][this.i]!;
  }

  /** For the quest book: what is done, and what is being done. */
  steps(): Array<{ text: string; done: boolean }> {
    const all = ['Lead the first boat in', 'Lead the second boat in, through the mist', 'Lead the last boat in, past the ship'];
    return all.slice(0, Math.min(3, this.i + 1)).map((text, i) => ({ text, done: i < this.i }));
  }
}

/** Where the boat that waits for the ship is, across. */
const b0x = (b: Beam): number => b.boats[2]!.x;
