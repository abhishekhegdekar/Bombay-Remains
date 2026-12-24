import { Field, REACH } from '../src/systems/footTasks';
import { ZOMBIES, type FootWorld, type Zombie } from '../src/systems/foot';

/**
 * Plays a level on foot by the game's own rules, the way somebody who does not know the place would:
 * it walks to where the compass points, fights what gets close, steps softly round sleepers, waits
 * for whoever it is leading, puts its load down to swing, and mends the boards that want it. Used to measure how long the story
 * plays (playtime.mjs) and to check that every mission can be finished (tests/missions.test.ts).
 */
export interface BotOutcome {
  done: boolean;
  /** Seconds on foot, and how often Raj went down on the way (he goes in again at the same step). */
  sec: number;
  downs: number;
  hurt: number;
  /** Seconds spent on each step. */
  steps: number[];
  /** Where it was stuck, if it never got out. */
  at?: string;
}

export interface BotStyle {
  /** How hard the stick is pushed, 0..1. */
  pace: number;
  /** Seconds to read a new goal and look round before moving on. */
  read: number;
  /** Opens every crate in sight, not only what is asked for. */
  curious: boolean;
  /** Seconds before a swing when one of them comes in reach: in front of him, and from behind. */
  react: number;
  behind: number;
  /** Somebody new to the place stops to look round now and then: how long, and after how many seconds of walking. */
  look: number;
  every: number;
}

export const STEADY: BotStyle = { pace: 0.85, read: 3.5, curious: true, react: 0.32, behind: 0.8, look: 1.4, every: 7 };
export const BRISK: BotStyle = { pace: 1, read: 0.4, curious: false, react: 0.18, behind: 0.5, look: 0, every: 1 };

const DT = 1 / 60;

export class FootBot {
  private field: Field;
  private key = '';
  private things = -1;
  private stuck = 0;
  private wait = 0;
  private react = 0;
  private walked = 0;
  private step = -1;
  private t = 0;
  private crate: { active: boolean; x: number; y: number } | null = null;
  private readonly dir = { x: 0, y: 0 };
  constructor(private readonly w: FootWorld, private readonly style: BotStyle, private readonly seed = 1) {
    this.field = new Field(w.width, w.depth);
  }

  /** The way to a point: round the furniture, and wide of anyone asleep. */
  private toward(x: number, y: number): { x: number; y: number } {
    const w = this.w;
    const beds = w.zombies.filter((z) => z.active && z.asleep && z.down === 0 && Math.hypot(z.x - x, z.y - y) > 1.9 && Math.hypot(z.x - w.x, z.y - w.y) > 1.7);
    const key = `${x.toFixed(1)},${y.toFixed(1)},${beds.length},${w.things.length}`;
    if (key !== this.key || w.things.length !== this.things) {
      this.key = key;
      this.things = w.things.length;
      const plan = (wide: number): void => {
        this.field.survey({ width: w.width, depth: w.depth, blocked: (px: number, py: number, r: number) => w.blocked(px, py, r) || (wide > 0 && beds.some((z) => Math.hypot(z.x - px, z.y - py) < wide)) } as unknown as FootWorld);
        this.field.from(x, y);
      };
      plan(1.5);
      if (this.field.dist(w.x, w.y) === Infinity) plan(0);
    }
    if (Math.hypot(x - w.x, y - w.y) < 0.9 || !this.field.lead(w.x, w.y, this.dir)) {
      const d = Math.hypot(x - w.x, y - w.y) || 1;
      this.dir.x = (x - w.x) / d;
      this.dir.y = (y - w.y) / d;
    }
    return this.dir;
  }

  /** Where to step, and whether to strike, against one that beating on does not stop. */
  private plan(z: Zombie, d: number): { x: number; y: number; hit: boolean; low: boolean } | null {
    const w = this.w;
    const a = Math.atan2(z.y - w.y, z.x - w.x);
    const go = (to: number, k = 1): { x: number; y: number; hit: boolean; low: boolean } => {
      // The nearest way to that side that is open.
      for (const off of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1]) {
        const x = Math.cos(to + off);
        const y = Math.sin(to + off);
        if (!w.blocked(w.x + x * 0.8, w.y + y * 0.8, 0.33)) return { x: x * k, y: y * k, hit: false, low: false };
      }
      return { x: Math.cos(to) * k, y: Math.sin(to) * k, hit: false, low: false };
    };
    const strike = d < 1.1 ? { x: Math.cos(a) * 0.1, y: Math.sin(a) * 0.1, hit: true, low: false } : null;
    const come = (): { x: number; y: number; hit: boolean; low: boolean } => strike ?? { ...go(a), hit: false };
    const side = (z.variant + Math.floor(this.t / 5)) % 2 ? 1 : -1;
    if (z.act === 'dazed') return w.stamina > 0.12 ? come() : { x: 0, y: 0, hit: false, low: false };
    if (z.way === 'bull') {
      // Out of its line, to the side of it he is on already.
      if (z.act === 'wind') return go(a + side * 1.57);
      if (z.act === 'run') return go(z.facing + (Math.sin(a + Math.PI - z.facing) > 0 ? 1.57 : -1.57));
      if (z.act === 'open') return come();
      return d < 3 ? go(a + Math.PI) : go(a + side * 1.57, 0.5);
    }
    if (z.way === 'guard') {
      if (z.act === 'open' || w.pack.behind(z, -0.1)) return come();
      // Round and round and never behind it: he stands in front of it for a while and lets it swing.
      if (this.t % 30 > 22 && z.lunge <= 0) return d < 0.9 ? go(a, 0.1) : go(a);
      if (z.lunge > 0 && d < 1.2) return go(a + Math.PI);
      return d < 1.4 ? go(a + side * 1.75) : go(a + side * 0.9);
    }
    if (z.way === 'ears') {
      if (z.act === 'listen') return strike ?? { ...go(a), low: true };
      if (z.act === 'rush') return go(Math.atan2(z.lastY - z.y, z.lastX - z.x) + side * 1.57);
      if (z.act === 'flail') return d < 2.2 ? go(a + Math.PI) : { x: 0, y: 0, hit: false, low: true };
      return { x: 0, y: 0, hit: d < 1.1, low: true };
    }
    // The crier: after it, until its legs give out.
    return come();
  }

  update(): void {
    const w = this.w;
    const S = this.style;
    this.t += DT;
    if (w.tasks.on && w.tasks.i !== this.step) {
      this.step = w.tasks.i;
      this.wait = S.read;
    }
    this.wait = Math.max(0, this.wait - DT);
    let near: Zombie | null = null;
    let nd = Infinity;
    for (const z of w.zombies) {
      if (!z.active || z.down > 0 || z.hp <= 0 || z.asleep) continue;
      const d = Math.hypot(z.x - w.x, z.y - w.y) - ZOMBIES[z.type].radius;
      if (d < nd && w.clearLine(z.x, z.y, w.x, w.y)) {
        nd = d;
        near = z;
      }
    }
    const s = w.tasks.step;
    const p = w.tasks.person;
    // Someone he is leading is cornered: that one first.
    if (p && p.state === 'afraid') {
      let bd = 5;
      for (const z of w.zombies) {
        if (!z.active || z.down > 0 || z.asleep) continue;
        const d = Math.hypot(z.x - p.brain.x, z.y - p.brain.y);
        if (d < bd) {
          bd = d;
          near = z;
          nd = Math.hypot(z.x - w.x, z.y - w.y) - ZOMBIES[z.type].radius;
        }
      }
    }
    // One with a way of its own: wait for the opening, and keep out of its way until then.
    const boss = near?.way && (nd < 9) ? near : null;
    const plan = boss ? this.plan(boss, nd) : null;
    const inReach = !!near && nd < 1.15 && w.stamina > 0.12 && (!plan || plan.hit);
    // One he is not looking at takes longer to notice.
    const off = near ? Math.atan2(near.y - w.y, near.x - w.x) - w.facing : 0;
    const back = Math.cos(off) < 0.2;
    this.react = inReach ? this.react + DT * (back ? S.react / S.behind : 1) : Math.max(0, this.react - DT * 2);
    const attack = inReach && this.react > S.react;
    const dodge = !!near && near.lunge > 0 && nd < 1.2 && w.stamina > 0.45 && near.type === 'brute';
    let mx = 0;
    let my = 0;
    let goal: { x: number; y: number } | null = null;
    let reach = 0.7;
    let pace = S.pace;
    if (w.exitOpen) {
      goal = w.target();
      reach = 0;
    } else if (this.wait <= 0 || (near && nd < 4)) {
      if (!s || s.kind === 'find') {
        // One crate at a time, whatever else he passes: the ones asked for, or anything near when he is curious.
        if (!this.crate?.active) {
          let bd = Infinity;
          this.crate = null;
          for (const c of w.crates) {
            const asked = w.level.supplies.includes(c.kind);
            const d = Math.hypot(c.x - w.x, c.y - w.y);
            if (!c.active || (!asked && (!S.curious || (s && d > 9))) || d >= bd) continue;
            bd = d;
            this.crate = c;
          }
        }
        goal = this.crate;
      } else this.crate = null;
      goal ??= w.target();
      if (s && s.kind === 'work') reach = REACH.work - 0.15;
      else if (s && s.kind === 'carry') reach = w.tasks.held >= 0 ? REACH.put - 0.3 : 0.5;
      else if (s && s.kind === 'hold') {
        const b = s.hush ? undefined : w.tasks.boards[w.tasks.weak];
        reach = Math.min(1.6, s.r * 0.6);
        if (b) {
          // To the board that wants him, on the side he is holding.
          const [cx, cy] = w.tasks.at[w.tasks.i]![0]!;
          goal = b.hw < b.hh ? { x: b.x + Math.sign(cx - b.x) * 0.72, y: b.y } : { x: b.x, y: b.y + Math.sign(cy - b.y) * 0.72 };
          reach = 0.15;
        }
        if (s.hush) pace = Math.min(pace, 0.5);
      }
      else if (s && (s.kind === 'reach' || s.kind === 'escort')) reach = 0.6;
      else if (s && s.kind === 'clear') reach = 1;
      // Leading somebody: not so far ahead that they are lost.
      if (p && p.state === 'walking' && Math.hypot(p.brain.x - w.x, p.brain.y - w.y) > 4) pace *= 0.4;
      if (p && p.state === 'afraid' && near) {
        goal = near;
        reach = 1;
      }
    }
    // Held ground: let them come, and face them.
    if (near && nd < 0.95) {
      goal = null;
      if (w.stamina < 0.12) {
        // Out of breath: back off a step.
        const a = Math.atan2(w.y - near.y, w.x - near.x);
        mx = Math.cos(a) * 0.9;
        my = Math.sin(a) * 0.9;
      } else {
        const a = Math.atan2(near.y - w.y, near.x - w.x);
        mx = Math.cos(a) * 0.12;
        my = Math.sin(a) * 0.12;
      }
    }
    if (goal) {
      const d = Math.hypot(goal.x - w.x, goal.y - w.y);
      if (d > reach) {
        const q = this.toward(goal.x, goal.y);
        // Softly past anyone asleep.
        if (w.zombies.some((z) => z.active && z.asleep && z.down === 0 && Math.hypot(z.x - w.x, z.y - w.y) < 4.2)) pace = Math.min(pace, 0.55);
        mx = q.x * pace;
        my = q.y * pace;
        this.walked += DT;
        if (S.look > 0 && this.walked > S.every && !w.exitOpen && w.tasks.lure.t <= 0) {
          this.walked = 0;
          this.wait = S.look;
        }
      }
    }
    if (plan && this.wait <= 0) {
      mx = plan.x;
      my = plan.y;
      w.pack.low = plan.low;
    } else w.pack.low = false;
    if (this.stuck > 1.1) {
      const a = this.seed * 7 + this.t * 3;
      mx = Math.cos(a) * 0.9;
      my = Math.sin(a) * 0.9;
      if (this.stuck > 1.7) this.stuck = 0;
    }
    const x0 = w.x;
    const y0 = w.y;
    w.update(DT, mx, my, attack, dodge);
    const still = Math.hypot(w.x - x0, w.y - y0) < 0.004;
    if (Math.hypot(mx, my) > 0.3 && still) this.stuck += DT;
    else if (this.stuck < 1.1) this.stuck = Math.max(0, this.stuck - DT * 2);
    else this.stuck += DT;
  }
}

/** Plays a level through. Going down costs the time it takes to get back in, at the step he had reached. */
export function playFoot(w: FootWorld, style: BotStyle, seed: number, limit = 900): BotOutcome {
  const out: BotOutcome = { done: false, sec: 0, downs: 0, hurt: 0, steps: [] };
  const level = w.level;
  let bot = new FootBot(w, style, seed);
  let t = 0;
  while (t < limit && !w.escaped) {
    const i = w.tasks.i;
    bot.update();
    if (w.events.hurt) out.hurt++;
    w.clearEvents();
    out.steps[i] = (out.steps[i] ?? 0) + DT;
    t += DT;
    if (!w.alive) {
      out.downs++;
      if (out.downs > 12) break;
      t += 5;
      w.reset(seed + out.downs * 997, level, w.tasks.i);
      bot = new FootBot(w, style, seed + out.downs);
    }
  }
  out.done = w.escaped;
  out.sec = t;
  if (!out.done) {
    const g = w.target();
    out.at = `step ${w.tasks.i} ${w.tasks.step?.kind ?? 'way out'}, Raj ${w.x.toFixed(1)},${w.y.toFixed(1)} going to ${g ? `${g.x.toFixed(1)},${g.y.toFixed(1)}` : 'nothing'}, ${w.zombies.filter((z) => z.active && z.down === 0).length} up, ${w.tasks.person?.state ?? ''}`;
  }
  return out;
}
