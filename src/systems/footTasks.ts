import type { Line } from '../data/campaign';
import { Companion, type CompanionWorld } from './companion';
import type { Crate, FootLevel, Zombie, ZombieType } from './foot';

/**
 * Missions on foot, in steps. A level can carry a list of them: search, work at something while the
 * noise draws the dead, carry a load with both hands, walk somebody out, hold a place, get past
 * sleepers, ring a bell to pull them away. The way out opens after the last one.
 *
 * Pure logic, like the world it runs in (see foot.ts): the renderer reads the places and the progress
 * back, and draws them (footTasks3d.ts).
 */

export type Spot = readonly [number, number];

/** What stands at a place where there is something to do, for the picture and the sound. */
export type PropKind =
  | 'fuse' | 'valve' | 'crank' | 'bell' | 'winch' | 'pump' | 'radio' | 'rope' | 'panel' | 'shed' | 'airline' | 'bed' | 'lamp' | 'stove' | 'engine' | 'bike' | 'grave' | 'wire'
  // Things that are carried.
  | 'can' | 'sack' | 'battery' | 'cylinder' | 'box' | 'plank' | 'water' | 'wood' | 'coil';

/** Half the ground a thing to work at takes up, across and deep, where it is more than the usual box. */
export const PROP_HALF: Partial<Record<PropKind, readonly [number, number]>> = { bike: [0.84, 0.3], shed: [0.66, 0.5] };

export interface Someone {
  /** Their name over the comms strip and the HUD. */
  name: string;
  look: 'man' | 'woman' | 'elder' | 'child' | 'soldier' | 'nurse';
  /** Hurt: they can only limp along. */
  hurt?: boolean;
}

/** Where the dead come in from: the sides of the level as Raj sees it coming in (front is the entrance). */
export type Side = 'back' | 'front' | 'left' | 'right' | 'any';

/** The dead that get up, or come in, as a step begins. */
export interface Rise {
  type: ZombieType;
  n?: number;
  at?: Spot;
  from?: Side;
  /** A tougher one with a name: its health, shown on the HUD while it stands. */
  hp?: number;
  name?: string;
}

/** They keep coming while the step lasts (or while the noise is being made, for work). */
export interface Draws {
  every: number;
  /** Most on their feet at once, everyone counted. */
  cap: number;
  /** Most that come in all. */
  total?: number;
  from?: Side;
  types?: readonly ZombieType[];
}

interface StepBase {
  /** What to do now: the line under the place's name. */
  goal: string;
  /** What the HUD counter is called. */
  label: string;
  /** Said as the step begins (radio, someone waiting, the family). */
  say?: readonly Line[];
  rise?: readonly Rise[];
  draws?: Draws;
  /** The lights go out as it begins, or come back. */
  lights?: 'out' | 'on';
  /** Said as each place or load is done, in order (the last one's is said as the next step begins). */
  parts?: readonly Line[];
}

export type Step = StepBase & (
  /** Search until `n` supplies have been found in all (counting earlier steps). */
  | { kind: 'find'; n: number }
  /** Stand at each place for `sec` seconds, in any order. Progress stays when he has to break off to fight. */
  | { kind: 'work'; at: readonly Spot[]; sec: number; prop: PropKind; loud?: number; rings?: { sec: number; range: number } }
  /** Bring each thing to one place, two hands, slowly. A swing, a dodge or a blow puts it down. */
  | { kind: 'carry'; from: readonly Spot[]; to: Spot; prop: PropKind; into?: PropKind }
  /** Walk somebody to a place. They stop and crouch when one of the dead is near. */
  | { kind: 'escort'; at: Spot; to: Spot; who: Someone }
  /** Stay by a place until the time is up. */
  | { kind: 'hold'; at: Spot; r: number; sec: number; prop?: PropKind }
  /** Put down `n` of them (or everyone standing, if fewer are left). */
  | { kind: 'clear'; n: number }
  /** Get to each place in turn. `prints`: a trail is drawn between them. */
  | { kind: 'reach'; at: readonly Spot[]; r?: number; prints?: boolean }
);

export type StepKind = Step['kind'];

/** Raj's pace with his arms full. */
export const CARRY_PACE = 0.55;
/** Below this much of his full pace he is walking softly. */
export const SOFT = 0.62;
/** How near a sleeper hears him: running, walking softly, standing still. */
export const HEAR = { run: 2.7, soft: 1.15, still: 0.75 } as const;
/** How near he must be to work at something, pick it up, put it down, or have someone join him. */
export const REACH = { work: 1.35, take: 1.15, put: 1.5, join: 1.8, home: 2.4 } as const;
const TAKE_TIME = 0.45;
/** Someone being walked out is afraid of the dead this near, and goes on once they are this far. */
const AFRAID = { near: 3.4, far: 4.3 } as const;
/** How fast people can be walked out, metres a second: walking, and hurrying to keep up. Raj has to wait for them. */
const WALKS: Record<Someone['look'] | 'hurt', readonly [number, number]> = {
  man: [2.6, 3.5], woman: [2.6, 3.5], soldier: [3, 4], nurse: [2.8, 3.7], child: [2.2, 3.1], elder: [1.35, 1.8], hurt: [1.3, 1.75],
};
/** The grid the dead (when called) and the checks find their way on, metres. */
const CELL = 0.4;
/** Most slots a mission adds for the dead it calls in. */
const POOL = 16;

export interface TaskEvents {
  /** The step just finished; `over` when it was the last. */
  step: boolean;
  over: boolean;
  /** One of several places or things is done, with more to go. */
  part: boolean;
  /** What somebody says as that place or thing is done. */
  line: Line | null;
  /** A clank, a creak or a crackle from the work in hand. */
  tick: boolean;
  take: boolean;
  drop: boolean;
  put: boolean;
  join: boolean;
  afraid: boolean;
  /** A bell or an alarm starts to pull them. */
  rings: boolean;
  /** A sleeper woke: where. */
  woke: boolean;
  x: number;
  y: number;
}

/** What the runner needs of the world it runs in (FootWorld has it all). */
export interface TaskWorld extends CompanionWorld {
  level: FootLevel;
  x: number;
  y: number;
  alive: boolean;
  moving: boolean;
  facing: number;
  found: number;
  kills: number;
  readonly zombies: Zombie[];
  readonly crates: Crate[];
  readonly things: Array<{ kind: string; x: number; y: number; hw: number; hh: number; turn: number }>;
  noise(x: number, y: number, range: number): void;
  interfere(i: number, fromX: number, fromY: number, stagger: number, push: number): void;
  clearLine(x0: number, y0: number, x1: number, y1: number): boolean;
  wakeSlot(z: Zombie, type: ZombieType, x: number, y: number, hp?: number): void;
  roll(): number;
}

/** Ways from every cell to one point: metres to walk, or Infinity. */
export class Field {
  readonly cols: number;
  readonly rows: number;
  private readonly d: Float32Array;
  private readonly open: Uint8Array;
  private readonly queue: Int32Array;
  constructor(width: number, depth: number) {
    this.cols = Math.max(1, Math.ceil(width / CELL));
    this.rows = Math.max(1, Math.ceil(depth / CELL));
    const n = this.cols * this.rows;
    this.d = new Float32Array(n).fill(Infinity);
    this.open = new Uint8Array(n);
    this.queue = new Int32Array(n);
  }

  /** Which cells can be stood in. */
  survey(w: CompanionWorld, rad = 0.34): void {
    for (let j = 0; j < this.rows; j++) for (let i = 0; i < this.cols; i++) {
      const x = (i + 0.5) * CELL;
      const y = (j + 0.5) * CELL;
      this.open[j * this.cols + i] = x > rad && y > rad && x < w.width - rad && y < w.depth - rad && !w.blocked(x, y, rad) ? 1 : 0;
    }
  }

  private cell(x: number, y: number): number {
    const i = Math.max(0, Math.min(this.cols - 1, Math.floor(x / CELL)));
    const j = Math.max(0, Math.min(this.rows - 1, Math.floor(y / CELL)));
    return j * this.cols + i;
  }

  /** Measures every cell's way to (x, y), and to the open cells round it if that one is taken. */
  from(x: number, y: number): void {
    this.d.fill(Infinity);
    const { cols, rows, d, open, queue } = this;
    let head = 0;
    let tail = 0;
    const seed = (c: number): void => {
      if (d[c] !== Infinity) return;
      d[c] = 0;
      queue[tail++] = c;
    };
    const c0 = this.cell(x, y);
    if (open[c0]) seed(c0);
    else {
      const ci = c0 % cols;
      const cj = Math.floor(c0 / cols);
      for (let r = 1; r <= 4 && tail === 0; r++) {
        for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
          const i = ci + di;
          const j = cj + dj;
          if (i >= 0 && j >= 0 && i < cols && j < rows && open[j * cols + i]) seed(j * cols + i);
        }
      }
    }
    const step = (c: number, at: number): void => {
      if (!open[c] || d[c] !== Infinity) return;
      d[c] = at;
      queue[tail++] = c;
    };
    while (head < tail) {
      const c = queue[head++]!;
      const i = c % cols;
      const at = d[c]! + 1;
      if (i > 0) step(c - 1, at);
      if (i < cols - 1) step(c + 1, at);
      if (c >= cols) step(c - cols, at);
      if (c < cols * (rows - 1)) step(c + cols, at);
    }
  }

  /** Metres to walk from here, Infinity when there is no way. */
  dist(x: number, y: number): number {
    return this.d[this.cell(x, y)]! * CELL;
  }

  /** Which way to go from here: written into `out`. False when there is no way, or it is here. */
  lead(x: number, y: number, out: { x: number; y: number }): boolean {
    const { cols, rows, d } = this;
    const c = this.cell(x, y);
    const ci = c % cols;
    const cj = Math.floor(c / cols);
    let best = d[c]!;
    let bi = -1;
    let bj = -1;
    // Squeezed into a cell that counts as taken: to the nearest open one first.
    if (best === Infinity) {
      let near = Infinity;
      for (let j = Math.max(0, cj - 3); j <= Math.min(rows - 1, cj + 3); j++) for (let i = Math.max(0, ci - 3); i <= Math.min(cols - 1, ci + 3); i++) {
        if (d[j * cols + i] === Infinity) continue;
        const far = Math.hypot((i + 0.5) * CELL - x, (j + 0.5) * CELL - y);
        if (far >= near) continue;
        near = far;
        bi = i;
        bj = j;
      }
      if (bi >= 0) return this.point(x, y, bi, bj, out);
    }
    // The best cell within two steps that can be walked to straight.
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const i = ci + di;
      const j = cj + dj;
      if (i < 0 || j < 0 || i >= cols || j >= rows) continue;
      const k = j * cols + i;
      if (d[k]! >= best) continue;
      const m = Math.round(cj + dj / 2) * cols + Math.round(ci + di / 2);
      const m2 = Math.floor(cj + dj / 2) * cols + Math.floor(ci + di / 2);
      if ((Math.abs(di) === 2 || Math.abs(dj) === 2 || (di && dj)) && (d[m] === Infinity || d[m2] === Infinity || (di && dj && (d[cj * cols + i] === Infinity || d[j * cols + ci] === Infinity)))) continue;
      best = d[k]!;
      bi = i;
      bj = j;
    }
    return bi >= 0 && this.point(x, y, bi, bj, out);
  }

  private point(x: number, y: number, i: number, j: number, out: { x: number; y: number }): boolean {
    const dx = (i + 0.5) * CELL - x;
    const dy = (j + 0.5) * CELL - y;
    const l = Math.hypot(dx, dy) || 1;
    out.x = dx / l;
    out.y = dy / l;
    return true;
  }
}

/** Somebody Raj walks out. */
export interface Walker {
  who: Someone;
  brain: Companion;
  state: 'waiting' | 'walking' | 'afraid';
  /** Seconds until they cry out again, and until they can shove one off. */
  cry: number;
  shove: number;
  /** Something stood in the way: they find their own way round to Raj until he is in clear reach. */
  lost: boolean;
}

export class FootTasks {
  steps: readonly Step[] = [];
  /** The step in hand; steps.length once they are all done. */
  i = 0;
  /** Seconds since the step began. */
  t = 0;
  /** Where each step's places came out on this floor (nearest free ground to where they were asked for). */
  readonly at: Array<Array<[number, number]>> = [];
  readonly to: Array<[number, number] | null> = [];
  /** 0..1 done, for each place of the step in hand. */
  readonly k: number[] = [];
  /** Carrying: which thing is in his hands (-1 none), and where each one is now. */
  held = -1;
  readonly lies: Array<{ x: number; y: number; home: boolean }> = [];
  private takeK = 0;
  private takeWait = 0;
  person: Walker | null = null;
  /** A bell or an alarm that pulls them: seconds left. */
  readonly lure = { x: 0, y: 0, t: 0, range: 0 };
  /** The lights are out. */
  dark = false;
  /** Something is being worked at now. */
  busy = false;
  /** Whether a ground point is in view (set by the renderer; see Companion). */
  seen: ((x: number, y: number) => boolean) | undefined;
  readonly events: TaskEvents = { step: false, over: false, part: false, line: null, tick: false, take: false, drop: false, put: false, join: false, afraid: false, rings: false, woke: false, x: 0, y: 0 };
  /** Goes up each time a mission is set up, so the picture is made afresh. */
  serial = 0;
  private killed0 = 0;
  private sent = 0;
  private drawT = 0;
  private tickT = 0;
  private pathT = 0;
  private lureT = 0;
  private field: Field | null = null;
  private lureField: Field | null = null;
  private readonly dir = { x: 0, y: 0 };
  /** How hard he is walking this step, 0..1. */
  private pace01 = 0;

  constructor(private readonly w: TaskWorld) {}

  get on(): boolean {
    return this.steps.length > 0;
  }
  get over(): boolean {
    return this.i >= this.steps.length;
  }
  get step(): Step | null {
    return this.steps[this.i] ?? null;
  }
  /** Raj's pace, for what he is carrying. */
  get pace(): number {
    return this.held >= 0 ? CARRY_PACE : 1;
  }

  clearEvents(): void {
    const e = this.events;
    e.step = e.over = e.part = e.tick = e.take = e.drop = e.put = e.join = e.afraid = e.rings = e.woke = false;
    e.line = null;
  }

  /** How many extra slots for the dead this mission needs. */
  static pool(steps: readonly Step[]): number {
    let most = 0;
    for (const s of steps) {
      const up = (s.rise ?? []).reduce((n, r) => n + (r.n ?? 1), 0);
      most = Math.max(most, up + (s.draws ? s.draws.cap : 0));
    }
    return Math.min(POOL, most);
  }

  /**
   * Sets the mission up on a freshly built floor, starting at step `from` (after Raj went down: he
   * goes in again where he got to, not from the very beginning).
   */
  reset(steps: readonly Step[], from = 0): void {
    const w = this.w;
    this.steps = steps;
    this.i = 0;
    this.t = 0;
    this.held = -1;
    this.lies.length = 0;
    this.k.length = 0;
    this.at.length = this.to.length = 0;
    this.person = null;
    this.lure.t = 0;
    this.dark = this.busy = false;
    this.killed0 = this.sent = 0;
    this.drawT = this.tickT = this.pathT = this.lureT = this.takeK = this.takeWait = 0;
    this.field = this.lureField = null;
    this.clearEvents();
    if (!steps.length) return;
    this.serial++;
    this.field = new Field(w.width, w.depth);
    this.field.survey(w);
    this.field.from(w.x, w.y);
    for (const s of steps) {
      const props: Array<[number, number]> = [];
      const place = (p: Spot, prop?: PropKind): [number, number] => {
        const [hw, hh] = (prop && PROP_HALF[prop]) ?? [0.34, 0.28];
        const more = Math.max(hw, hh) - 0.34;
        const q = this.ground(p, prop ? 0.62 + more : 0.4, prop ? 1.08 + more : 0);
        if (prop) w.things.push({ kind: 'task', x: q[0], y: q[1], hw, hh, turn: 0 });
        return q;
      };
      if (s.kind === 'work') for (const p of s.at) props.push(place(p, s.prop));
      else if (s.kind === 'carry') for (const p of s.from) props.push(place(p));
      else if (s.kind === 'reach') for (const p of s.at) props.push(place(p));
      else if (s.kind === 'hold') props.push(place(s.at, s.prop));
      else if (s.kind === 'escort') props.push(place(s.at));
      this.at.push(props);
      this.to.push(s.kind === 'carry' ? place(s.to, s.into) : s.kind === 'escort' ? place(s.to) : null);
    }
    this.field.survey(w);
    this.i = Math.max(0, Math.min(from, steps.length));
    if (this.i > 0) this.resume();
    if (!this.over) this.begin();
  }

  /**
   * The nearest open ground to a point that Raj can walk to. `room`: metres to leave to every crate and
   * low thing, so that he is never wedged between two of them.
   */
  private ground(p: Spot, rad: number, room = 0): [number, number] {
    const w = this.w;
    const apart = (x: number, y: number): boolean => room <= 0 || w.things.every((t) => Math.hypot(Math.max(0, Math.abs(x - t.x) - t.hw), Math.max(0, Math.abs(y - t.y) - t.hh)) > room);
    const alone = (x: number, y: number): boolean => room <= 0 || w.zombies.every((z) => !z.active || Math.hypot(x - z.x, y - z.y) > 0.95);
    const ok = (x: number, y: number): boolean => x > rad && y > rad && x < w.width - rad && y < w.depth - rad && !w.blocked(x, y, rad) && this.field!.dist(x, y) < Infinity && apart(x, y) && alone(x, y);
    if (ok(p[0], p[1])) return [p[0], p[1]];
    for (let r = 0.3; r < 9; r += 0.3) {
      const n = Math.max(8, Math.round(r * 14));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        const x = p[0] + Math.cos(a) * r;
        const y = p[1] + Math.sin(a) * r;
        if (ok(x, y)) return [x, y];
      }
    }
    return [p[0], p[1]];
  }

  /** Raj goes in again part of the way through: what he had found is found, and he starts where he last did something. */
  private resume(): void {
    const w = this.w;
    let from: [number, number] | null = null;
    for (let s = 0; s < this.i; s++) {
      const st = this.steps[s]!;
      if (st.kind === 'find') {
        let need = st.n - w.found;
        for (const c of w.crates) {
          if (need <= 0) break;
          if (!c.active || !w.level.supplies.includes(c.kind)) continue;
          c.active = false;
          w.found++;
          need--;
        }
      }
      if (st.lights) this.dark = st.lights === 'out';
      const last = this.to[s] ?? this.at[s]![this.at[s]!.length - 1];
      if (last) from = last;
    }
    if (from) {
      const q = this.ground(from, 0.45);
      w.x = q[0];
      w.y = q[1];
      // Nobody is waiting on top of him.
      for (const z of w.zombies) {
        if (!z.active || Math.hypot(z.x - w.x, z.y - w.y) > 6) continue;
        const p = this.entry('back');
        z.x = p[0];
        z.y = p[1];
      }
    }
  }

  private begin(): void {
    const s = this.step!;
    const w = this.w;
    this.t = 0;
    this.k.length = 0;
    this.lies.length = 0;
    this.held = -1;
    this.takeK = this.takeWait = 0;
    this.killed0 = w.kills;
    this.sent = 0;
    this.drawT = s.draws ? Math.min(1.2, s.draws.every) : 0;
    this.person = null;
    if (s.lights) this.dark = s.lights === 'out';
    const spots = this.at[this.i]!;
    if (s.kind === 'work' || s.kind === 'hold') for (let n = 0; n < spots.length; n++) this.k.push(0);
    else if (s.kind === 'carry') {
      for (const p of spots) {
        this.k.push(0);
        this.lies.push({ x: p[0], y: p[1], home: false });
      }
    } else if (s.kind === 'reach') this.k.push(0);
    else if (s.kind === 'escort') {
      const [walk, run] = WALKS[s.who.hurt ? 'hurt' : s.who.look];
      const brain = new Companion({ gapMin: 1.3, gapMax: 2.6, walk, run, rad: 0.3 });
      brain.x = spots[0]![0];
      brain.y = spots[0]![1];
      brain.heading = Math.atan2(w.y - brain.y, w.x - brain.x);
      this.person = { who: s.who, brain, state: 'waiting', cry: 0, shove: 0, lost: false };
    }
    for (const r of s.rise ?? []) for (let n = 0; n < (r.n ?? 1); n++) this.call(r.type, r.at ?? null, r.from ?? 'any', r.hp, r.name);
  }

  /** The line for the place or the load just done, if there is one. */
  private tell(): void {
    this.events.line = this.step?.parts?.[this.did - 1] ?? null;
  }

  private finish(): void {
    const e = this.events;
    if (this.step?.kind === 'work' || this.step?.kind === 'carry' || this.step?.kind === 'reach') this.tell();
    this.held = -1;
    this.person = null;
    this.busy = false;
    this.i++;
    e.step = true;
    if (this.over) e.over = true;
    else this.begin();
  }

  /** The point to stand by next, for the compass. */
  target(): { x: number; y: number } | null {
    const s = this.step;
    if (!s) return null;
    const w = this.w;
    const spots = this.at[this.i]!;
    const near = (list: ReadonlyArray<{ x: number; y: number }>): { x: number; y: number } | null => {
      let best: { x: number; y: number } | null = null;
      let bd = Infinity;
      for (const p of list) {
        const d = Math.hypot(p.x - w.x, p.y - w.y);
        if (d >= bd) continue;
        bd = d;
        best = p;
      }
      return best && { x: best.x, y: best.y };
    };
    if (s.kind === 'find') return near(w.crates.filter((c) => c.active && w.level.supplies.includes(c.kind)));
    if (s.kind === 'clear') return near(w.zombies.filter((z) => z.active && z.down === 0));
    if (s.kind === 'work') return near(spots.map((p, n) => ({ x: p[0], y: p[1], n })).filter((p) => this.k[p.n]! < 1));
    if (s.kind === 'carry') {
      const to = this.to[this.i]!;
      return this.held >= 0 ? { x: to[0], y: to[1] } : near(this.lies.filter((l) => !l.home));
    }
    if (s.kind === 'escort') {
      const p = this.person!;
      const to = this.to[this.i]!;
      return p.state === 'waiting' || Math.hypot(p.brain.x - w.x, p.brain.y - w.y) > 7 ? { x: p.brain.x, y: p.brain.y } : { x: to[0], y: to[1] };
    }
    const p = spots[s.kind === 'reach' ? Math.min(this.did, spots.length - 1) : 0]!;
    return { x: p[0], y: p[1] };
  }

  /** Places or things of this step already done. */
  get did(): number {
    const s = this.step;
    if (!s) return 0;
    if (s.kind === 'reach') return Math.round((this.k[0] ?? 0) * this.at[this.i]!.length);
    return this.k.filter((q) => q >= 1).length;
  }

  /** What the HUD counter reads. */
  count(): string {
    const s = this.step;
    const w = this.w;
    if (!s) return '';
    const n = this.at[this.i]!.length;
    const pc = (q: number): string => `${Math.round(q * 100)}%`;
    if (s.kind === 'find') return `${Math.min(w.found, s.n)} / ${s.n}`;
    if (s.kind === 'work') {
      if (n === 1) return pc(this.k[0]!);
      return `${this.did} / ${n}`;
    }
    if (s.kind === 'carry') return `${this.did} / ${n}`;
    if (s.kind === 'hold') {
      const left = Math.ceil((1 - this.k[0]!) * s.sec);
      return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    }
    if (s.kind === 'clear') {
      const boss = this.boss;
      return boss ? pc(Math.max(0, boss.hp) / (boss.hp0 ?? boss.hp)) : `${Math.min(s.n, w.kills - this.killed0)} / ${s.n}`;
    }
    if (s.kind === 'reach') return n === 1 ? `${Math.round(Math.hypot(this.at[this.i]![0]![0] - w.x, this.at[this.i]![0]![1] - w.y))} m` : `${this.did} / ${n}`;
    const p = this.person!;
    return p.state === 'waiting' ? 'Waiting' : p.state === 'afraid' ? 'Hiding' : 'With you';
  }

  /** The one with a name, while it stands. */
  get boss(): Zombie | null {
    return this.w.zombies.find((z) => z.name && z.active && z.down === 0) ?? null;
  }

  /** Puts down what he is carrying, where he stands. */
  letGo(): void {
    this.takeWait = Math.max(this.takeWait, 0.9);
    if (this.held < 0) return;
    const l = this.lies[this.held]!;
    const q = this.ground([this.w.x, this.w.y], 0.34);
    l.x = q[0];
    l.y = q[1];
    this.held = -1;
    this.takeK = 0;
    this.events.drop = true;
  }

  /** One step of the mission. `walk`: how hard the stick is pushed, 0..1. */
  update(dt: number, walk: number): void {
    this.pace01 = this.w.moving ? walk : 0;
    if (!this.on) return;
    this.t += dt;
    this.steer(dt);
    this.sleepers();
    const s = this.step;
    this.busy = false;
    if (!s) return;
    const w = this.w;
    const spots = this.at[this.i]!;
    if (s.kind === 'find') {
      if (w.found >= s.n) return this.finish();
    } else if (s.kind === 'work') {
      const n = spots.findIndex((p, q) => this.k[q]! < 1 && Math.hypot(p[0] - w.x, p[1] - w.y) < REACH.work);
      if (n >= 0) {
        this.busy = true;
        if (!w.moving) w.facing = Math.atan2(spots[n]![1] - w.y, spots[n]![0] - w.x);
        this.k[n] = Math.min(1, this.k[n]! + dt / s.sec);
        this.clank(dt, spots[n]!, s.loud ?? 6);
        if (this.k[n]! >= 1) {
          if (s.rings) this.ring(spots[n]!, s.rings.sec, s.rings.range);
          if (this.did >= spots.length) return this.finish();
          this.events.part = true;
          this.tell();
        }
      }
    } else if (s.kind === 'carry') this.carry(dt, s);
    else if (s.kind === 'escort') this.escort(dt);
    else if (s.kind === 'hold') {
      if (Math.hypot(spots[0]![0] - w.x, spots[0]![1] - w.y) < s.r) {
        this.busy = true;
        this.k[0] = Math.min(1, this.k[0]! + dt / s.sec);
        this.clank(dt, spots[0]!, 0);
        if (this.k[0]! >= 1) return this.finish();
      }
    } else if (s.kind === 'clear') {
      const up = w.zombies.some((z) => z.active && z.down === 0);
      const more = !!s.draws && (s.draws.total === undefined || this.sent < s.draws.total);
      const boss = (s.rise ?? []).some((r) => r.name) && this.boss;
      if ((!boss && w.kills - this.killed0 >= s.n) || (!up && !more && this.t > 0.5)) return this.finish();
    } else {
      const n = this.did;
      const p = spots[n]!;
      if (Math.hypot(p[0] - w.x, p[1] - w.y) < (s.r ?? 1.4)) {
        this.k[0] = (n + 1) / spots.length;
        if (n + 1 >= spots.length) return this.finish();
        this.events.part = true;
        this.tell();
      }
    }
    if (this.step === s && s.draws) this.draw(dt, s.draws, s.kind !== 'work' || this.busy);
  }

  /** The noise of the work: heard by them, and by the player as a sound on its own beat. */
  private clank(dt: number, p: readonly [number, number], loud: number): void {
    this.tickT -= dt;
    if (this.tickT > 0) return;
    this.tickT = 0.8;
    this.events.tick = true;
    if (loud > 0) this.w.noise(p[0], p[1], loud);
  }

  private carry(dt: number, s: Step & { kind: 'carry' }): void {
    const w = this.w;
    const to = this.to[this.i]!;
    if (this.held >= 0) {
      const l = this.lies[this.held]!;
      l.x = w.x;
      l.y = w.y;
      if (Math.hypot(to[0] - w.x, to[1] - w.y) > REACH.put) return;
      l.home = true;
      l.x = to[0];
      l.y = to[1];
      this.k[this.held] = 1;
      this.held = -1;
      this.events.put = true;
      if (this.did >= s.from.length) this.finish();
      else {
        this.events.part = true;
        this.tell();
      }
      return;
    }
    this.takeWait = Math.max(0, this.takeWait - dt);
    const n = this.takeWait > 0 ? -1 : this.lies.findIndex((l) => !l.home && Math.hypot(l.x - w.x, l.y - w.y) < REACH.take);
    this.takeK = n >= 0 ? this.takeK + dt / TAKE_TIME : 0;
    if (this.takeK < 1) return;
    this.takeK = 0;
    this.held = n;
    this.events.take = true;
  }

  private escort(dt: number): void {
    const w = this.w;
    const p = this.person!;
    const b = p.brain;
    p.cry = Math.max(0, p.cry - dt);
    p.shove = Math.max(0, p.shove - dt);
    if (p.state === 'waiting') {
      b.speed = 0;
      b.heading = Math.atan2(w.y - b.y, w.x - b.x);
      if (Math.hypot(b.x - w.x, b.y - w.y) < REACH.join) {
        b.restart(w);
        p.lost = !b.clear(w, w.x, w.y);
        p.state = 'walking';
        this.events.join = true;
      }
      return;
    }
    let near = Infinity;
    let who = -1;
    w.zombies.forEach((z, n) => {
      if (!z.active || z.down > 0 || z.asleep) return;
      const d = Math.hypot(z.x - b.x, z.y - b.y);
      if (d >= near || !w.clearLine(z.x, z.y, b.x, b.y)) return;
      near = d;
      who = n;
    });
    if (p.state === 'walking' && near < AFRAID.near) {
      p.state = 'afraid';
      if (p.cry <= 0) {
        p.cry = 6;
        this.events.afraid = true;
        w.noise(b.x, b.y, 7);
      }
    } else if (p.state === 'afraid' && near > AFRAID.far) {
      p.state = 'walking';
      // Raj may have gone round something while they hid.
      if (Math.hypot(b.x - w.x, b.y - w.y) < 6 && b.clear(w, w.x, w.y)) b.restart(w);
      else p.lost = true;
    }
    if (p.state === 'afraid') {
      b.speed = 0;
      b.drop(w);
      // One that gets a hand on them is shoved off: it buys Raj a moment, no more.
      if (near < 1 && p.shove <= 0 && who >= 0) {
        p.shove = 2.4;
        w.interfere(who, b.x, b.y, 0.9, 1.1);
      }
    } else if (p.lost) this.wayRound(dt, p);
    else {
      b.update(dt, w, w, w.zombies.filter((z) => z.active && z.down === 0), this.seen);
      if (b.stuckFor > 0.4) p.lost = true;
    }
    const to = this.to[this.i]!;
    if (Math.hypot(to[0] - w.x, to[1] - w.y) < REACH.home && Math.hypot(to[0] - b.x, to[1] - b.y) < REACH.home + 1.2 && p.state === 'walking') this.finish();
  }

  /** Round whatever is in the way to Raj, on the same map the dead use. */
  private wayRound(dt: number, p: Walker): void {
    const w = this.w;
    const b = p.brain;
    b.drop(w);
    const far = Math.hypot(b.x - w.x, b.y - w.y);
    if (far < 5 && b.clear(w, w.x, w.y)) {
      p.lost = false;
      b.restart(w);
      return;
    }
    if (far < b.opt.gapMin || !this.field!.lead(b.x, b.y, this.dir)) {
      b.speed = 0;
      return;
    }
    const x0 = b.x;
    const y0 = b.y;
    b.move(w, this.dir.x * b.opt.walk * dt, this.dir.y * b.opt.walk * dt);
    const moved = Math.hypot(b.x - x0, b.y - y0);
    b.speed = moved / Math.max(dt, 1e-4);
    if (moved > 1e-4) b.heading = Math.atan2(b.y - y0, b.x - x0);
  }

  /** Starts a bell or an alarm that pulls them. */
  private ring(p: readonly [number, number], sec: number, range: number): void {
    const l = this.lure;
    l.x = p[0];
    l.y = p[1];
    l.t = sec;
    l.range = range;
    this.lureT = 0;
    this.lureField ??= new Field(this.w.width, this.w.depth);
    this.lureField.survey(this.w);
    this.lureField.from(p[0], p[1]);
    this.events.rings = true;
  }

  private steer(dt: number): void {
    const w = this.w;
    if (this.lure.t > 0) {
      this.lure.t -= dt;
      this.lureT -= dt;
      if (this.lureT <= 0) {
        this.lureT = 1;
        for (const z of w.zombies) if (z.asleep && Math.hypot(z.x - this.lure.x, z.y - this.lure.y) < this.lure.range) z.asleep = false;
      }
    }
    this.pathT -= dt;
    if (this.pathT > 0 || !this.field) return;
    this.pathT = 0.35;
    if (this.person?.lost || w.zombies.some((z) => z.active && z.called && z.down === 0)) this.field.from(w.x, w.y);
  }

  /** How far one of the dead can see: shorter with a bell in its ears. */
  sight(z: Zombie): number {
    return this.pulled(z) ? 0.3 : 1;
  }

  private pulled(z: Zombie): boolean {
    return this.lure.t > 0 && Math.hypot(z.x - this.lure.x, z.y - this.lure.y) < this.lure.range;
  }

  /** Which way one of the dead that can't see Raj goes: to the bell, or round the walls to him if it was called in. Null: as it likes. */
  lead(z: Zombie): { x: number; y: number } | null {
    if (this.pulled(z)) {
      // Round it they stand and sway.
      if (Math.hypot(z.x - this.lure.x, z.y - this.lure.y) < 1.4 + (z.variant % 4) * 0.35) {
        this.dir.x = this.dir.y = 0;
        return this.dir;
      }
      return this.lureField!.lead(z.x, z.y, this.dir) ? this.dir : null;
    }
    if (!z.called || !this.field) return null;
    return this.field.lead(z.x, z.y, this.dir) ? this.dir : null;
  }

  /** Sleepers wake to his footsteps, and one waking wakes the next. */
  private sleepers(): void {
    const w = this.w;
    const ear = this.pace01 > SOFT ? HEAR.run : this.pace01 > 0 ? HEAR.soft : HEAR.still;
    for (const z of w.zombies) {
      if (!z.asleep || !z.active || z.down > 0) continue;
      const d = Math.hypot(z.x - w.x, z.y - w.y);
      if (d > ear || !w.clearLine(z.x, z.y, w.x, w.y)) continue;
      this.rouse(z);
      w.noise(z.x, z.y, 2.6);
    }
  }

  /** Gets one of them up (a noise, a blow, a footstep). */
  rouse(z: Zombie): void {
    if (!z.asleep) return;
    z.asleep = false;
    z.alert = 0.55;
    z.lastX = this.w.x;
    z.lastY = this.w.y;
    z.hunt = 4;
    this.events.woke = true;
    this.events.x = z.x;
    this.events.y = z.y;
  }

  private draw(dt: number, d: Draws, loud: boolean): void {
    if (!loud || (d.total !== undefined && this.sent >= d.total)) return;
    this.drawT -= dt;
    if (this.drawT > 0) return;
    this.drawT = d.every;
    let up = 0;
    for (const z of this.w.zombies) if (z.active && z.down === 0 && !z.asleep) up++;
    if (up >= d.cap) return;
    const types = d.types ?? DRAWN;
    if (this.call(types[Math.floor(this.w.roll() * types.length)]!, null, d.from ?? 'any')) this.sent++;
  }

  /** One more of them comes in, and heads for Raj. */
  private call(type: ZombieType, at: Spot | null, from: Side, hp?: number, name?: string): boolean {
    const z = this.w.zombies.find((q) => !q.active && q.hp !== -1);
    if (!z) return false;
    const p = at ? this.ground(at, 0.5) : this.entry(from);
    this.w.wakeSlot(z, type, p[0], p[1], hp);
    z.called = true;
    z.name = name;
    return true;
  }

  /** A point at the edge, or the first open ground in from it: out of the sea, or round what stands along the wall. */
  private shore(x: number, y: number): [number, number] | null {
    const w = this.w;
    const f = this.field!;
    if (!w.blocked(x, y, 0.45) && f.dist(x, y) < Infinity) return [x, y];
    const dx = w.width / 2 - x;
    const dy = w.depth / 2 - y;
    // Straight in from whichever edge it is.
    const across = Math.abs(dx) / w.width > Math.abs(dy) / w.depth;
    const ux = across ? Math.sign(dx) : 0;
    const uy = across ? 0 : Math.sign(dy);
    for (let r = 0.5; r < 9; r += 0.5) if (!w.blocked(x + ux * r, y + uy * r, 0.45) && f.dist(x + ux * r, y + uy * r) < Infinity) return [x + ux * r, y + uy * r];
    return null;
  }

  /** Ground at the edge of the level where one of them can come in: away from Raj, out of his sight if possible. */
  private entry(from: Side): [number, number] {
    const w = this.w;
    const edge = 0.9;
    let best: [number, number] = [w.width / 2, w.depth - edge];
    let bs = -Infinity;
    for (let n = 0; n < 24; n++) {
      const side = from === 'any' ? (['back', 'left', 'right', 'front'] as const)[Math.floor(w.roll() * 4)]! : from;
      const a = w.roll();
      let x = side === 'left' ? edge : side === 'right' ? w.width - edge : edge + a * (w.width - edge * 2);
      let y = side === 'back' ? w.depth - edge : side === 'front' ? edge : edge + a * (w.depth - edge * 2);
      const p = this.shore(x, y);
      if (!p) continue;
      [x, y] = p;
      const d = Math.hypot(x - w.x, y - w.y);
      // Ten to eighteen metres off is far enough not to see it arrive and near enough to matter.
      const score = Math.min(d, 11) - Math.max(0, d - 18) * 0.5 + (w.clearLine(x, y, w.x, w.y) ? 0 : 3);
      if (score > bs) {
        bs = score;
        best = [x, y];
      }
      if (bs > 13.5) break;
    }
    return best;
  }
}

/** Who comes to a noise: mostly walkers, a few runners. */
const DRAWN: readonly ZombieType[] = ['walker', 'walker', 'walker', 'runner', 'walker', 'crawler', 'walker', 'runner'];
