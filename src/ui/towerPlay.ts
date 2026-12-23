import type { AmbienceMix } from '../audio/ambience';
import type { Sfx } from '../audio/sfx';
import type { Haptics } from '../core/haptics';
import type { Line } from '../data/campaign';
import { TOWER_LINES, type TowerMoment } from '../data/tower';
import type { TowerScene } from '../render3d/towerScene';
import { Climb, DISH, LINEMAN, TOP } from '../systems/climb';

/** What the climb needs from the game round it. */
export interface TowerStage {
  sfx: Sfx;
  haptics: Haptics;
  /** Lines on the radio strip, after whatever is on it. */
  say(lines: readonly Line[]): void;
  /** Words across the middle for a moment. */
  flash(text: string, ms: number): void;
  /** The button for jumping and hitting, as the player has it (`word` is what the touch button reads just then). */
  button(word: 'Jump' | 'Hit'): string;
}

/** The one bar under the compass. */
export interface Gauge {
  text: string;
  k: number;
  tone: '' | 'good' | 'bad';
}

/**
 * The climb as it is played: the rules (systems/climb.ts), the picture (render3d/towerScene.ts), and
 * what is heard, felt and said as he goes. main.ts feeds it the stick and draws its numbers.
 */
export class TowerPlay {
  climb = new Climb();
  private said = new Set<TowerMoment>();
  private wasY = 0;
  private wasU = 0;
  private actIn = 0;
  private creak = 6;
  private groan = 3;
  private ghostT = 0;
  private hums = 0;
  /** Seconds since the dish found them. */
  private won = 0;

  constructor(readonly scene: TowerScene, private readonly on: TowerStage) {}

  restart(assist: boolean): void {
    this.climb = new Climb();
    this.climb.assist = assist;
    [this.wasY, this.wasU] = [this.climb.y, this.climb.u];
    this.said = new Set();
    this.won = this.ghostT = 0;
    this.scene.restart();
    this.tell('start');
  }

  /** One step of play. True once the tower speaks and the cut scene should begin. */
  update(dt: number, x: number, y: number, act: boolean, look: number): boolean {
    const c = this.climb;
    const { sfx, haptics } = this.on;
    if (look) this.scene.turn(look * dt * 1.7);
    // A held button is one blow after another, not all of them at once.
    this.actIn -= dt;
    const hit = act && this.actIn <= 0;
    if (hit) this.actIn = 0.3;
    [this.wasY, this.wasU] = [c.y, c.u];
    c.step(dt, x, y, hit);
    const ev = c.events;
    if (ev.rung) {
      sfx.step('metal', true);
      haptics.play('move');
    }
    if (ev.step) sfx.step(c.deck ? 'metal' : 'gravel');
    if (ev.tick) {
      sfx.work(c.mode === 'dish' ? 'crank' : 'panel', c.mode === 'dish' ? c.signal : c.job?.k ?? 1);
      haptics.play('work');
    }
    if (ev.deck === 1) this.tell('deck1');
    if (ev.deck === 2) this.tell('box1');
    if (ev.deck === 3) this.tell('below');
    if (ev.deck === 5) this.tell('top');
    if (ev.fixed >= 0) {
      sfx.setPiece('floods');
      sfx.ding(2 + ev.fixed);
      haptics.play('prize');
      this.on.flash(ev.fixed ? 'Relay 2 of 2 is running' : 'Relay 1 of 2 is running', 2000);
      this.tell(ev.fixed ? 'fixed2' : 'fixed1');
    }
    if (ev.warn) {
      sfx.setPiece('gust-near');
      haptics.play('scrape', 0.5);
      this.on.flash('Hold on!', 1500);
      this.tell('wind');
    }
    if (ev.blow) {
      sfx.setPiece('gust');
      haptics.play('rumble');
    }
    if (ev.slip) {
      sfx.thud();
      sfx.step('metal');
      haptics.play('hurt');
      this.scene.jolt(1);
      this.on.flash('His hand slipped. Wait out the gusts', 1900);
    }
    if (ev.edge) {
      sfx.boards(false, 0.2, 0.7);
      if (!c.assist) this.on.flash(`${this.on.button('Jump')} to jump`, 2200);
      this.tell('gap');
    }
    if (ev.leap) {
      sfx.swish();
      haptics.play('dodge');
    }
    if (ev.land) {
      sfx.step('metal');
      haptics.play('setDown');
      this.scene.jolt(0.6);
      if (c.mode === 'deck') this.tell('across');
    }
    if (ev.grab) {
      sfx.zombie('attack', 0.25, 1);
      haptics.play('grabbed');
      this.scene.jolt(1);
      this.on.flash(`${this.on.button('Hit')} until it lets go`, 2600);
    }
    if (ev.pull) {
      sfx.hit('bat');
      sfx.zombie('hit', 0.25, 0.9);
      haptics.play('strike');
      this.scene.jolt(0.5);
    }
    if (ev.shaken) {
      sfx.zombie('death', 0.2, 0.8);
      haptics.play('heavy');
      this.tell('loose');
    }
    if (ev.blocked) {
      sfx.thud();
      this.on.flash('Restart the relay box on this deck first', 1900);
    }
    if (ev.locked) {
      sfx.ding(5);
      haptics.play('ready');
    }
    c.clearEvents();
    this.idle(dt);
    if (c.mode === 'done') this.won += dt;
    return this.won > 0.7;
  }

  /** What there is to hear when nothing happens: the frame working in the wind, him, and the one above. */
  private idle(dt: number): void {
    const c = this.climb;
    const { sfx, haptics } = this.on;
    this.creak -= dt * (0.5 + c.wind);
    if (c.y > 8 && this.creak <= 0) {
      this.creak = 5 + Math.random() * 6;
      sfx.boards(false, Math.random() * 1.6 - 0.8, 0.25);
    }
    if (c.deck === LINEMAN.ladder && !c.shaken) {
      this.groan -= dt;
      if (this.groan <= 0) {
        this.groan = 3 + Math.random() * 2;
        sfx.zombie(c.mode === 'grab' ? 'attack' : 'groan', 0.2, c.mode === 'ladder' ? 0.8 : 0.35);
      }
    }
    // Under the wind the whole tower is felt through the hands.
    this.hums -= dt;
    if (c.gust === 'blow' && this.hums <= 0) {
      this.hums = 0.4;
      haptics.play('scrape', 0.4 + c.wind * 0.4);
    }
    if (c.mode === 'dish') {
      this.ghostT = Math.abs(c.dish - DISH.ghost) < 0.09 && c.dir === 0 ? this.ghostT + dt : 0;
      if (this.ghostT > 1.6) this.tell('echo');
    }
  }

  private tell(m: TowerMoment): void {
    if (this.said.has(m)) return;
    this.said.add(m);
    this.on.say(TOWER_LINES[m]);
  }

  /** Draws it, `alpha` of the way from the last step to this one, so it runs smoothly on fast screens. */
  draw(alpha: number, dt: number): void {
    const c = this.climb;
    const [y, u] = [c.y, c.u];
    c.y = this.wasY + (y - this.wasY) * alpha;
    c.u = this.wasU + (u - this.wasU) * alpha;
    this.scene.climb(c, dt);
    [c.y, c.u] = [y, u];
  }

  /** There is something to press the button for. */
  get canAct(): boolean {
    return this.climb.mode === 'grab' || this.climb.edge;
  }

  /** What the button does now. */
  get actWord(): 'Jump' | 'Hit' {
    return this.climb.mode === 'grab' ? 'Hit' : 'Jump';
  }

  gauge(): Gauge | null {
    const c = this.climb;
    if (c.mode === 'grab') return { text: 'Shake it off', k: 1 - c.pulls / LINEMAN.pulls, tone: 'bad' };
    if (c.mode === 'dish' || c.mode === 'done') {
      const k = c.mode === 'done' ? 1 : c.signal;
      return { text: c.mode === 'done' ? 'Locked on' : c.hold > 0 ? 'Hold it there' : `Signal ${Math.round(k * 100)}%`, k: c.hold > 0 ? c.hold : k, tone: k > 0.84 ? 'good' : '' };
    }
    if (c.working) return { text: `Relay box ${Math.round(c.job!.k * 100)}%`, k: c.job!.k, tone: '' };
    return null;
  }

  /** 0 to 1: how much there is to fear, for the music and the dark round the edges. */
  get threat(): number {
    const c = this.climb;
    return c.mode === 'grab' || c.mode === 'slip' ? 0.8 : c.gust !== 'none' ? 0.45 : c.deck === LINEMAN.ladder && !c.shaken ? 0.3 : 0.1;
  }

  /** The wind grows as the camp falls away under him, and the birds begin. (In tenths, so nothing is turned every frame.) */
  bed(): AmbienceMix {
    const k = this.climb.y / TOP;
    const tenth = (v: number): number => Math.round(v * 10) / 10;
    return { wind: tenth(0.2 + 0.8 * this.climb.wind), camp: tenth(0.8 * Math.max(0, 1 - k * 2.4)), hills: tenth(0.25 + 0.5 * k) };
  }
}

