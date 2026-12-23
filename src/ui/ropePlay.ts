import type { AmbienceMix } from '../audio/ambience';
import { ROPE_LINES, type RopeMoment } from '../data/rope';
import type { RopeScene } from '../render3d/ropeScene';
import { BLOWS, CABIN, DOCK, GAP, LAST, PYLONS, Ride, STRAIGHT } from '../systems/ride';
import type { Mark } from './compass';
import type { Gauge, PlacePlay, PlaceStage } from './placePlay';

/** What the picture wants to know of what has happened since it was last drawn. */
type Seen = Pick<Ride['events'], 'blow1' | 'hit' | 'slip' | 'board'>;
const unseen = (): Seen => ({ blow1: false, hit: false, slip: false, board: false });

/** Seconds on the roof before the children have got over it, and start to talk. */
const CHATTY = 7;

/**
 * The ropeway at Tiger Point as it is played: the rules (systems/ride.ts), the picture
 * (render3d/ropeScene.ts), and what is heard, felt and said out there on the wire.
 */
export class RopePlay implements PlacePlay {
  ride = new Ride();
  private said = new Set<RopeMoment>();
  private was = this.where();
  private seen = unseen();
  /** How far a finger is leaning him. */
  private pull = 0;
  private homeT = 0;
  private won = 0;

  constructor(readonly scene: RopeScene, private readonly on: PlaceStage) {}

  restart(assist: boolean): void {
    this.ride = new Ride();
    this.ride.assist = assist;
    this.was = this.where();
    this.said = new Set();
    this.seen = unseen();
    this.pull = this.homeT = this.won = 0;
    this.scene.restart();
    this.tell('start');
  }

  private where(): { s: number; swing: number; hang: number; lean: number } {
    const { s, swing, hang, lean } = this.ride;
    return { s, swing, hang, lean };
  }

  update(dt: number, x: number, y: number, act: boolean, look: number): boolean {
    const g = this.ride;
    const { sfx, haptics } = this.on;
    this.pull -= this.pull * Math.min(1, dt * 3);
    this.was = this.where();
    g.step(dt, x - look + this.pull, y, act);
    const ev = g.events;
    this.seen = { blow1: this.seen.blow1 || ev.blow1, hit: this.seen.hit || ev.hit, slip: this.seen.slip || ev.slip, board: this.seen.board || ev.board };
    if (ev.crank) {
      sfx.work('crank', Math.min(1, Math.abs(g.v) / 5));
      haptics.play('move');
    }
    if (ev.warn) {
      sfx.setPiece('gust-near');
      haptics.play('charge', 0.6);
      this.tell('warn');
    }
    if (ev.blow) {
      sfx.setPiece('gust');
      haptics.play('scrape', 0.8);
    }
    if (ev.near >= 0 && g.phase === 'out') this.tell(ev.near ? 'near2' : 'near1');
    if (ev.past >= 0) {
      sfx.work('pylon', 0.4);
      haptics.play('bump');
      if (g.phase === 'out' && ev.past === 0) this.tell('past1');
    }
    if (ev.strike) {
      sfx.setPiece('cabinbump');
      haptics.play('hurt');
      this.scene.jolt(0.8);
      this.on.flash(g.phase === 'back' ? 'Too fast over the pylon!' : 'You swung into the pylon!', 1800);
      if (g.phase === 'out') this.tell('strike');
    }
    if (ev.grab) {
      sfx.zombie('attack', -0.6, 1);
      haptics.play('grabbed');
      this.scene.jolt(0.5);
      this.on.flash('It has hold of you. Lean right!', 1600);
      this.tell('grab');
    }
    if (ev.slip) {
      sfx.setPiece('strand');
      haptics.play('hurt');
      this.scene.jolt(1);
      this.on.flash('Both hands off! The harness has you', 2000);
      this.tell('slip');
    }
    if (ev.there) {
      sfx.ding(1);
      haptics.play('found');
      this.tell('there');
    }
    if (ev.wide) {
      sfx.swish();
      haptics.play('dry');
      this.on.flash('Too wide. Wait until they swing together', 1700);
      this.tell('wide');
    }
    if (ev.over) {
      sfx.setPiece('cabinbump');
      haptics.play('setDown');
      this.scene.jolt(0.4);
      this.tell('over');
    }
    if (ev.blow1) {
      sfx.work('brake', g.blows / BLOWS);
      haptics.play('strike');
      if (g.blows === Math.ceil(BLOWS / 2)) this.tell('half');
    }
    if (ev.free) {
      sfx.setPiece('winch');
      haptics.play('catch');
      this.scene.jolt(0.6);
      this.on.flash('The brake is off. Hold on!', 2200);
      this.tell('free');
    }
    if (ev.ping) {
      sfx.setPiece('strand');
      haptics.play('broken');
      this.scene.jolt(0.9);
      this.on.flash(g.strands === 1 ? 'One strand left!' : 'A strand of the wire has parted!', 2000);
      this.tell(g.strands === 1 ? 'ping2' : 'ping1');
    }
    if (ev.board) {
      sfx.setPiece('cabinbump');
      sfx.zombie('attack', 0, 1);
      haptics.play('hit');
      this.scene.jolt(0.6);
      this.on.flash(`They are on the roof! ${this.on.button('Hit')} to knock them off`, 2600);
      this.tell('board');
    }
    if (ev.hit) {
      sfx.hit('axe');
      haptics.play('strike');
    }
    if (ev.clear) {
      sfx.zombie('death', 0.2, 0.7);
      haptics.play('prize');
      this.on.flash('The roof is clear', 1500);
      this.tell('clear');
    }
    if (ev.last) {
      sfx.setPiece('strand');
      haptics.play('rumble');
      this.on.flash('The wire is going. Full speed!', 2400);
      this.tell('last');
    }
    if (ev.drop) {
      sfx.setPiece('strand');
      haptics.play('crash');
      this.scene.jolt(1);
      this.tell('drop');
    }
    if (ev.dock) {
      sfx.setPiece('cabinbump');
      haptics.play('heavy');
    }
    g.clearEvents();
    if (g.phase === 'back' && g.aboard === 0) {
      this.homeT += dt;
      if (this.homeT > CHATTY && g.left < 0 && g.strain < 0.5 && g.s > PYLONS[1] + 6) this.tell('home2');
    }
    if (g.done) this.won += dt;
    return this.won > 0.9;
  }

  private tell(m: RopeMoment): void {
    if (this.said.has(m)) return;
    this.said.add(m);
    this.on.say(ROPE_LINES[m]);
  }

  drag(by: number): void {
    // (He leans the way the finger goes.)
    this.pull = Math.max(-1, Math.min(1, this.pull - by * 3));
  }

  draw(alpha: number, dt: number): void {
    const g = this.ride;
    const now = this.where();
    const mix = (k: 's' | 'swing' | 'hang' | 'lean'): number => this.was[k] + (now[k] - this.was[k]) * alpha;
    // (Stepping across to the cabin is not a ride along the wire.)
    const s = Math.abs(now.s - this.was.s) > 1 ? now.s : mix('s');
    Object.assign(g, { s, swing: mix('swing'), hang: mix('hang'), lean: mix('lean') });
    Object.assign(g.events, this.seen);
    this.scene.play(g, dt);
    Object.assign(g, now);
    // (Paused, nothing moves on, so what happened has not been seen yet.)
    if (dt > 0) this.seen = unseen();
    g.clearEvents();
  }

  get canAct(): boolean {
    const g = this.ride;
    return g.phase === 'step' || g.phase === 'clamp' || (g.phase === 'back' && g.aboard > 0);
  }

  get actWord(): string {
    return this.ride.phase === 'step' ? 'Step' : 'Hit';
  }

  goal(): string {
    return this.ride.goal();
  }

  steps(): Array<{ text: string; done: boolean }> {
    return this.ride.steps();
  }

  gauge(): Gauge | null {
    const g = this.ride;
    const straight = Math.max(0.02, 1 - Math.abs(g.swing) / 0.5);
    if (g.phase === 'done') return null;
    if (g.phase === 'step') return { text: g.gap < GAP ? 'Now!' : 'Wait for it to swing to you', k: Math.max(0.02, 1 - g.gap / 0.3), tone: g.gap < GAP ? 'good' : '' };
    if (g.phase === 'clamp') return { text: `Brake: ${g.blows} of ${BLOWS}`, k: Math.max(0.02, g.blows / BLOWS), tone: 'good' };
    if (g.left >= 0) return { text: 'The wire is going', k: Math.max(0.02, Math.min(1, g.left / LAST.secs)), tone: 'bad' };
    if (g.aboard > 0) return { text: g.aboard > 1 ? 'Two of them on the roof' : 'One of them on the roof', k: Math.max(0.05, (g.aboard - g.hits / 3) / 2), tone: 'bad' };
    if (g.gust !== 'none') return { text: g.side > 0 ? 'Wind from the left: lean left' : 'Wind from the right: lean right', k: straight, tone: Math.abs(g.swing) > 0.25 ? 'bad' : '' };
    const pylon = PYLONS.some((p) => Math.abs(g.s - p) < 11);
    if (g.phase === 'back') {
      if (pylon) return { text: 'Slowly over the pylon', k: Math.max(0.02, 1 - g.strain), tone: g.v < -3.1 ? 'bad' : 'good' };
      return { text: g.strain > 0.45 ? 'Too fast for the wire' : 'The wire holds', k: Math.max(0.02, 1 - g.strain), tone: g.strain > 0.45 ? 'bad' : 'good' };
    }
    if (pylon) return { text: Math.abs(g.swing) < STRAIGHT ? 'Hanging straight: go' : 'Swinging too wide: wait', k: straight, tone: Math.abs(g.swing) < STRAIGHT ? 'good' : 'bad' };
    return { text: Math.abs(g.swing) > 0.25 ? 'Lean against the swing' : 'Out to the cabin', k: Math.abs(g.swing) > 0.25 ? straight : Math.max(0.02, g.s / CABIN), tone: Math.abs(g.swing) > 0.25 ? 'bad' : '' };
  }

  get hp(): number {
    return this.ride.hp;
  }

  get breath(): number {
    return this.ride.grip;
  }

  /** Metres still to go, out or home, and what is left of the wire. */
  tally(): readonly [string, string] {
    const g = this.ride;
    const far = g.phase === 'out' ? CABIN - g.s : g.phase === 'back' ? g.s - DOCK : 0;
    return [`${Math.max(0, Math.round(far))} m`, `Strands ${g.left >= 0 ? 1 : g.strands} of 3`];
  }

  marks(out: Mark[]): void {
    const g = this.ride;
    // (The wire runs out to the west.)
    const put = (kind: Mark['kind'], s: number): void => void out.push({ kind, dx: g.s - s, dy: 0 });
    if (g.phase === 'out') {
      put('goal', CABIN);
      if (g.s < PYLONS[0]) put('dead', PYLONS[0]);
    } else if (g.phase === 'back') put('exit', DOCK);
  }

  get threat(): number {
    const g = this.ride;
    // (Never as dark as a fight at night: there is a morning to look at.)
    if (g.left >= 0 || g.aboard > 0) return 0.6;
    if (g.reached) return 0.55;
    return g.gust !== 'none' || g.grip < 0.3 || (g.phase === 'back' && g.strain > 0.5) ? 0.4 : 0.15;
  }

  /** Wind, and the birds of the rim that is never far below. (In tenths, so nothing is turned every frame.) */
  bed(): AmbienceMix {
    const g = this.ride;
    const tenth = (v: number): number => Math.round(v * 10) / 10;
    return { wind: tenth(0.35 + 0.65 * g.wind), hills: tenth(0.5 - 0.35 * Math.min(1, g.s / 90)) };
  }
}
