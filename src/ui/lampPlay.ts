import type { AmbienceMix } from '../audio/ambience';
import { LAMP_LINES, type LampMoment } from '../data/lamp';
import type { LampScene } from '../render3d/lampScene';
import { Beam, HARBOUR, LAMP, MIST, SHIP } from '../systems/beam';
import type { Mark } from './compass';
import type { Gauge, PlacePlay, PlaceStage } from './placePlay';

const CALLS: readonly LampMoment[] = ['boat1', 'boat2', 'boat3'];
const HOMES: readonly LampMoment[] = ['home1', 'home2', 'home3'];

/**
 * The lamp at Jaitapur as it is played: the rules (systems/beam.ts), the picture (render3d/lampScene.ts),
 * and what is heard, felt and said while he turns it.
 */
export class LampPlay implements PlacePlay {
  beam = new Beam();
  private said = new Set<LampMoment>();
  private was = this.where();
  private actIn = 0;
  /** How far a finger has pulled the light that it has not gone yet. */
  private pull = 0;
  /** How far the lens has turned since it was last heard. */
  private turned = 0;
  private slap = 2;
  private won = 0;
  /** How far out this boat was when she called, for how much of the way she has come. */
  private out = 1;

  constructor(readonly scene: LampScene, private readonly on: PlaceStage) {}

  restart(assist: boolean): void {
    this.beam = new Beam();
    this.beam.assist = assist;
    this.was = this.where();
    this.said = new Set();
    this.won = this.pull = this.turned = 0;
    this.out = 1;
    this.scene.restart();
    this.tell('start');
  }

  private where(): { a: number; r: number; ship: number; boats: Array<[number, number, number]> } {
    const g = this.beam;
    return { a: g.a, r: g.r, ship: g.ship.x, boats: g.boats.map((b) => [b.x, b.z, b.yaw]) };
  }

  /** The boat it is about, metres from the harbour. */
  private get left(): number {
    const b = this.beam.boat;
    return b ? Math.hypot(b.x - HARBOUR.x, b.z - HARBOUR.z) : 0;
  }

  update(dt: number, x: number, y: number, act: boolean, look: number): boolean {
    const g = this.beam;
    const { sfx, haptics } = this.on;
    // A held button is one stroke after another.
    this.actIn -= dt;
    const pump = act && this.actIn <= 0;
    if (pump) this.actIn = 0.22;
    const drawn = Math.max(-1, Math.min(1, this.pull * 9));
    this.pull -= drawn * Math.min(Math.abs(this.pull), 0.5 * dt);
    this.was = this.where();
    g.step(dt, Math.max(-1, Math.min(1, x - look + drawn)), y, pump);
    const ev = g.events;
    this.turned += Math.abs(g.a - this.was.a);
    if (this.turned > 0.13) {
      this.turned = 0;
      sfx.work('crank', 0.1);
      haptics.play('move');
    }
    if (ev.stroke) {
      sfx.work('pump', g.tank);
      haptics.play('work');
    }
    if (ev.calls >= 0) {
      sfx.setPiece('conch');
      haptics.play('found');
      this.out = this.left;
      this.tell(CALLS[ev.calls]!);
    }
    if (ev.caught) {
      sfx.ding(1);
      haptics.play('ready');
      this.tell('caught');
    }
    if (ev.lost) this.tell('lost');
    if (ev.bump) {
      sfx.setPiece('bump');
      haptics.play('hurt');
      this.scene.jolt(0.8);
      this.on.flash('She has struck a rock!', 1700);
      this.tell('bump');
    }
    if (ev.holed) {
      sfx.crash();
      haptics.play('crash');
      this.on.flash('Holed! They start again from outside the reef', 2600);
      this.tell('holed');
    }
    if (ev.home >= 0) {
      sfx.setPiece('conch');
      sfx.ding(2 + ev.home);
      haptics.play('prize');
      this.on.flash(`Boat ${ev.home + 1} of 3 is in`, 2200);
      this.tell(HOMES[ev.home]!);
    }
    if (ev.low) {
      haptics.play('scrape', 0.6);
      this.on.flash(`The lamp is going yellow. ${this.on.button('Pump')} to pump`, 2400);
      this.tell('low');
    }
    if (ev.out) {
      sfx.setPiece('shutter');
      haptics.play('heavy');
      this.on.flash(`The lamp is out! ${this.on.button('Pump')} to pump`, 2600);
      this.tell('out');
    }
    if (ev.mist) this.tell('mist');
    if (ev.ship) {
      sfx.setPiece('shipgroan');
      haptics.play('rumble');
      this.tell('ship');
    }
    if (ev.seen) {
      sfx.zombie('groan', Math.sin(g.a), 0.8);
      haptics.play('thunder');
      this.on.flash('They have seen the light. Take it off the ship!', 1900);
      this.tell('seen');
    }
    if (ev.past) this.tell('past');
    g.clearEvents();
    // Water slapping at the foot of the rock, now and then.
    this.slap -= dt;
    if (this.slap <= 0) {
      this.slap = 4 + Math.random() * 5;
      sfx.setPiece('swash');
    }
    if (g.done) this.won += dt;
    return this.won > 4.2;
  }

  private tell(m: LampMoment): void {
    if (this.said.has(m)) return;
    this.said.add(m);
    this.on.say(LAMP_LINES[m]);
  }

  drag(by: number): void {
    // (The picture is taken hold of, so the light goes the way the finger does.)
    this.pull = Math.max(-0.5, Math.min(0.5, this.pull - by * 0.4));
  }

  draw(alpha: number, dt: number): void {
    const g = this.beam;
    const now = this.where();
    const mix = (a: number, b: number): number => a + (b - a) * alpha;
    [g.a, g.r, g.ship.x] = [mix(this.was.a, now.a), mix(this.was.r, now.r), mix(this.was.ship, now.ship)];
    g.boats.forEach((b, i) => {
      const [p, q] = [this.was.boats[i]!, now.boats[i]!];
      // (Holed, she is back outside at once, not on her way there.)
      const far = Math.hypot(q[0] - p[0], q[1] - p[1]) > 5;
      [b.x, b.z] = far ? [q[0], q[1]] : [mix(p[0], q[0]), mix(p[1], q[1])];
      b.yaw = p[2] + Math.atan2(Math.sin(q[2] - p[2]), Math.cos(q[2] - p[2])) * alpha;
    });
    this.scene.play(g, dt);
    [g.a, g.r, g.ship.x] = [now.a, now.r, now.ship];
    g.boats.forEach((b, i) => ([b.x, b.z, b.yaw] = now.boats[i]!));
  }

  get canAct(): boolean {
    return this.beam.tank < 0.92 && !this.beam.done;
  }

  readonly actWord = 'Pump';

  goal(): string {
    return this.beam.goal();
  }

  steps(): Array<{ text: string; done: boolean }> {
    return this.beam.steps();
  }

  gauge(): Gauge | null {
    const g = this.beam;
    const b = g.boat;
    if (!b || b.state !== 'sea') return null;
    if (g.onShip) return { text: 'They can see your light', k: 1, tone: 'bad' };
    if (g.tank < LAMP.low) return { text: 'Pump the lamp', k: g.tank, tone: 'bad' };
    const k = Math.max(0.02, Math.min(1, 1 - (this.left - HARBOUR.r) / this.out));
    return b.led ? { text: `Boat ${g.i + 1} follows your light`, k, tone: 'good' } : { text: `Boat ${g.i + 1} has no light to follow`, k, tone: '' };
  }

  /** The boat's hull, and what is in the lamp's tank. */
  get hp(): number {
    return (this.beam.boat?.hull ?? 1) * 100;
  }

  get breath(): number {
    return this.beam.tank;
  }

  tally(): readonly [string, string] {
    return [`${Math.round(this.left)} m`, `Boats ${this.beam.i} of 3`];
  }

  marks(out: Mark[]): void {
    const g = this.beam;
    // (The open sea is to the west, and that is up the picture.)
    const put = (kind: Mark['kind'], x: number, z: number): void => void out.push({ kind, dx: z, dy: x });
    if (g.boat?.state === 'sea') {
      put('goal', g.boat.x, g.boat.z);
      put('thing', HARBOUR.x, HARBOUR.z);
    }
    if (g.ship.on && g.ship.x < SHIP.near) put('dead', g.ship.x, SHIP.z);
  }

  get threat(): number {
    const g = this.beam;
    if (g.onShip) return 0.95;
    if (g.ship.on && g.ship.x < SHIP.near && g.i === 2) return 0.6;
    if (g.boat && g.boat.hull < 0.5) return 0.5;
    return g.tank < LAMP.low ? 0.4 : 0.15;
  }

  /** Quieter in the mist, as it is. (In tenths, so nothing is turned every frame.) */
  bed(): AmbienceMix {
    const { mist, boat } = this.beam;
    const near = boat ? Math.max(0, 1 - Math.hypot(boat.x - mist.x, boat.z - mist.z) / (MIST.r * 1.4)) * mist.k : 0;
    const tenth = (v: number): number => Math.round(v * 10) / 10;
    return { sea: tenth(0.9 - 0.3 * near), wind: tenth(0.45 - 0.3 * near) };
  }
}
