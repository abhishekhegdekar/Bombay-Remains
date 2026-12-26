import type { Way } from './hunt';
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
  | 'brake' | 'gramophone' | 'gong' | 'phone' | 'speaker' | 'board' | 'siren'
  // Things that are carried.
  | 'can' | 'sack' | 'battery' | 'cylinder' | 'box' | 'plank' | 'water' | 'wood' | 'coil' | 'ammo';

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
  /** How that one fights (see hunt.ts). */
  way?: Way;
  /** They are only passing, unless they notice him: straight across from the side they come in by, or round to a spot where they stop and stand asleep. */
  by?: boolean | Spot;
  /** It breaks in by the door at the back: that door is shut until this step begins, and gives way then. */
  breaksIn?: boolean;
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

/** A doorway that can be nailed shut: its middle, and half its size across the level and along it. */
export interface Opening {
  x: number;
  y: number;
  hw: number;
  hh: number;
}

/** The planks over an opening. The dead beat on them until they give; Raj mends them by standing at them. */
export interface Board extends Opening {
  /** Nailed up at some point (it can be mended from then on), and how whole it is now: 1 to 0. */
  up: boolean;
  k: number;
  /** Seconds since the last blow landed on it. */
  struck: number;
  bangT: number;
  /** The way to it from anywhere outside, for the ones who have picked it. */
  way: Field | null;
}

/** The door that one of them breaks in by: from giving way to standing open, when she starts through it and how long she takes to be in the room, seconds. */
export const BREAK_IN = { swing: 0.42, wait: 0.3, walk: 1.5, from: 1.7, to: -1.05, shove: 0.34, push: 4.4 } as const;

/** How fast one of the dead beats a board down and Raj mends it (a whole one, per second), how near he has to be, and when it wants him. */
export const BOARD = { beat: 0.034, mend: 0.3, reach: 1.05, weak: 0.6 } as const;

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
  /** Openings (by number, see FootLevel.openings) whose boards give way as it begins. */
  breaks?: readonly number[];
  /** Somebody on the other side beats on the back door while this lasts, harder and harder. */
  knocks?: boolean;
  /** Somebody up high with a rifle: a shot every so many seconds, from this point. */
  cover?: { every: number; from: Spot };
  /** The sun comes up over the length of it. */
  dawn?: boolean;
  /** Something far off starts to sound (or stops): heard from there on, it pulls nobody. */
  lure?: { kind: PropKind; at: Spot } | 'stop';
  /** Everyone still asleep wakes, and comes. */
  wakes?: boolean;
}

/** A shutter that is cranked up, or a gate that is winched shut. */
export interface Moves {
  kind: 'shutter' | 'gate';
  /** The middle of it, how wide it is and how high. */
  at: Spot;
  wide: number;
  high: number;
  /** It came down (or was thrown open) as the step so many before this one began; left out: it was like that from the start. */
  since?: number;
  /** Nobody gets past until it is up. */
  bars?: boolean;
}
export interface Lift {
  step: number;
  def: Moves;
  /** In the way now. */
  shut: boolean;
  /** 1 as fists hit it, dying away. */
  bang: number;
  bangT: number;
}
/** A shutter this far up can be walked under. */
const DUCK = 0.62;
/** How near the handle of a crank he works it: he steps up to it. */
const AT_HANDLE = 0.66;

export type Step = StepBase & (
  /** Search until `n` supplies have been found in all (counting earlier steps). */
  | { kind: 'find'; n: number }
  /** Stand at each place for `sec` seconds, in any order. Progress stays when he has to break off to fight. */
  | { kind: 'work'; at: readonly Spot[]; sec: number; prop: PropKind; /** Where each one hangs on a wall or a pillar, for things that do not stand on the floor: he works facing it. */ wall?: readonly Spot[]; loud?: number; rings?: { sec: number; range: number }; /** The openings they board up, in the same order. */ shuts?: readonly number[]; /** What the work moves, bit by bit. */ moves?: Moves }
  /** Bring each thing to one place, two hands, slowly. A swing, a dodge or a blow puts it down. */
  | { kind: 'carry'; from: readonly Spot[]; to: Spot; prop: PropKind; into?: PropKind; /** Where each one still sits until he takes it (across, along, height), if that is not the floor in front of him. */ sits?: ReadonlyArray<readonly [number, number, number] | null> }
  /** Walk somebody to a place. They stop and crouch when one of the dead is near. */
  | { kind: 'escort'; at: Spot; to: Spot; who: Someone }
  /** Stay by a place until the time is up. `hush`: the time only runs while he keeps still or walks softly, and they hardly see him if he does. */
  | { kind: 'hold'; at: Spot; r: number; sec: number; prop?: PropKind; hush?: boolean; /** A boat crosses the river and back while he holds the bank. */ ferry?: boolean }
  /** Put down `n` of them (or everyone standing, if fewer are left). */
  | { kind: 'clear'; n: number }
  /** Get to each place in turn. `prints`: a trail is drawn between them, of footprints or of flower petals. */
  | { kind: 'reach'; at: readonly Spot[]; r?: number; prints?: boolean | 'petals' }
);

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
  /** A blow on the boards, and one that broke them: where. */
  bang: boolean;
  broke: boolean;
  /** Raj took the planks off an opening himself. */
  unbar: boolean;
  /** The back door burst open. */
  burst: boolean;
  /** A shot from above: who it hit. */
  shot: boolean;
  /** One of the dead with a name came in. */
  named: Zombie | null;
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
  walled(x: number, y: number, rad: number): boolean;
  noise(x: number, y: number, range: number): void;
  strike(z: Zombie, damage: number, fromX: number, fromY: number): void;
  interfere(i: number, fromX: number, fromY: number, stagger: number, push: number): void;
  clearLine(x0: number, y0: number, x1: number, y1: number): boolean;
  /** Pushes Raj back `sec` seconds long at `speed`, along `dir`. */
  shove(dir: number, speed: number, sec: number): void;
  freeSlot(): Zombie | undefined;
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

  /** Measures every cell's way to (x, y). If that cell is taken, to the open ones closest by: never to those across a thin wall from it. */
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
      const around = (r: number, visit: (c: number, far: number) => void): void => {
        for (let j = Math.max(0, cj - r); j <= Math.min(rows - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(cols - 1, ci + r); i++) {
          if (open[j * cols + i]) visit(j * cols + i, Math.hypot((i + 0.5) * CELL - x, (j + 0.5) * CELL - y));
        }
      };
      let near = Infinity;
      for (let r = 1; r <= 4 && near === Infinity; r++) around(r, (_, far) => { near = Math.min(near, far); });
      around(4, (c, far) => { if (far < near + 0.22) seed(c); });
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

/** Where he stands in a mission: the step, what is done of it, his place on the floor and the supplies found. */
export interface MidTask {
  i: number;
  k: readonly number[];
  x: number;
  y: number;
  found: number;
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
  readonly lies: Array<{ x: number; y: number; home: boolean; /** He has had it in his hands. */ out: boolean }> = [];
  private takeK = 0;
  private takeWait = 0;
  person: Walker | null = null;
  /** A bell or an alarm that pulls them: seconds left. */
  readonly lure: { x: number; y: number; t: number; range: number; kind: PropKind } = { x: 0, y: 0, t: 0, range: 0, kind: 'bell' };
  /** The lights are out. */
  dark = false;
  /** Something is being worked at now. */
  busy = false;
  /** Whether a ground point is in view (set by the renderer; see Companion). */
  seen: ((x: number, y: number) => boolean) | undefined;
  readonly events: TaskEvents = { step: false, over: false, part: false, line: null, tick: false, take: false, drop: false, put: false, join: false, afraid: false, rings: false, woke: false, bang: false, broke: false, unbar: false, burst: false, shot: false, named: null, x: 0, y: 0 };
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
  /** The way to the spot that the ones passing through are making for. */
  private march: Field | null = null;
  /** Round the walls to the last thing the blind one heard, and where that was. */
  private echo: Field | null = null;
  private readonly echoAt = { x: 0, y: 0 };
  /** The openings of the place, boarded or not. */
  readonly boards: Board[] = [];
  /** The one he is nailing up again now, and the one that wants it most (-1 none). */
  mending = -1;
  weak = -1;
  /** The door somebody breaks in by: which step that is (-1: this place has none), how far open it stands, 0..1, and how hard it was last hit. */
  readonly door = { step: -1, open: 0, hit: 0, knockT: 0 };
  private coverT = 0;
  private readonly dir = { x: 0, y: 0 };
  /** How hard he is walking this step, 0..1. */
  private pace01 = 0;

  /** What the cranks and winches of this mission move. */
  readonly lifts: Lift[] = [];

  constructor(private readonly w: TaskWorld) {}

  /** How far a shutter is up or a gate is shut, 0..1. */
  liftK(l: Lift): number {
    if (this.i > l.step) return 1;
    if (this.i === l.step) return this.k[0] ?? 0;
    return l.def.since !== undefined && this.i < l.step - l.def.since ? 1 : 0;
  }

  get on(): boolean {
    return this.steps.length > 0;
  }
  get over(): boolean {
    return this.i >= this.steps.length;
  }
  get step(): Step | null {
    return this.steps[this.i] ?? null;
  }
  /** 0 night, rising to 1 over the length of a step in which the sun comes up, and up from then on. */
  get sunrise(): number {
    const from = this.steps.findIndex((q) => q.dawn);
    return from < 0 || this.i < from ? 0 : this.i > from || !this.step ? 1 : this.k[0] ?? 0;
  }
  /** Raj's pace, for what he is carrying. */
  get pace(): number {
    return this.held >= 0 ? CARRY_PACE : 1;
  }

  clearEvents(): void {
    const e = this.events;
    e.step = e.over = e.part = e.tick = e.take = e.drop = e.put = e.join = e.afraid = e.rings = e.woke = e.bang = e.broke = e.unbar = e.burst = e.shot = false;
    e.named = null;
    e.line = null;
  }

  /** How many extra slots for the dead this mission needs. */
  static pool(steps: readonly Step[]): number {
    let most = 0;
    let stay = 0;
    for (const s of steps) {
      const up = (s.rise ?? []).reduce((n, r) => n + (r.n ?? 1), 0);
      most = Math.max(most, stay + up + (s.draws ? s.draws.cap : 0));
      // (The ones who only came by and stopped are still standing there later.)
      stay += (s.rise ?? []).reduce((n, r) => n + (Array.isArray(r.by) ? r.n ?? 1 : 0), 0);
    }
    return Math.min(POOL, most);
  }

  /**
   * Sets the mission up on a freshly built floor, starting at step `from` (after Raj went down: he
   * goes in again where he got to, not from the very beginning).
   */
  reset(steps: readonly Step[], from = 0, mid?: MidTask): void {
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
    this.field = this.lureField = this.march = this.echo = null;
    this.boards.length = 0;
    this.mending = this.weak = -1;
    this.door.step = steps.findIndex((q) => q.rise?.some((r) => r.breaksIn));
    this.door.open = this.door.hit = 0;
    this.door.knockT = 0.8;
    this.clearEvents();
    if (!steps.length) return;
    this.serial++;
    this.field = new Field(w.width, w.depth);
    this.field.survey(w);
    this.field.from(w.x, w.y);
    for (const o of w.level.openings ?? []) this.boards.push({ ...o, up: false, k: 0, struck: 9, bangT: 0, way: null });
    for (const s of steps) {
      const props: Array<[number, number]> = [];
      const place = (p: Spot, prop?: PropKind): [number, number] => {
        const [hw, hh] = (prop && PROP_HALF[prop]) ?? [0.34, 0.28];
        const more = Math.max(hw, hh) - 0.34;
        const q = this.ground(p, prop ? 0.62 + more : 0.4, prop ? 1.08 + more : 0);
        if (prop) w.things.push({ kind: 'task', x: q[0], y: q[1], hw, hh, turn: 0 });
        return q;
      };
      if (s.kind === 'work') for (const p of s.at) props.push(place(p, s.shuts || s.wall ? undefined : s.prop));
      else if (s.kind === 'carry') for (const p of s.from) props.push(place(p));
      else if (s.kind === 'reach') for (const p of s.at) props.push(place(p));
      else if (s.kind === 'hold') props.push(place(s.at, s.prop));
      else if (s.kind === 'escort') props.push(place(s.at));
      this.at.push(props);
      this.to.push(s.kind === 'carry' ? place(s.to, s.into) : s.kind === 'escort' ? place(s.to) : null);
    }
    this.i = Math.max(0, Math.min(from, steps.length));
    // (Put up last: what is behind a shutter is measured out as if it were open.)
    this.lifts.length = 0;
    steps.forEach((s, n) => {
      if (s.kind !== 'work' || !s.moves) return;
      const { at, wide, bars } = s.moves;
      const shut = !!bars && this.i <= n;
      if (shut) for (const z of w.zombies) if (z.active && Math.abs(z.y - at[1]) < 0.8 && Math.abs(z.x - at[0]) < wide / 2 + 0.6) z.y = at[1] + 1.1;
      if (shut) w.things.push({ kind: 'shutter', x: at[0], y: at[1], hw: wide / 2, hh: 0.16, turn: 0 });
      this.lifts.push({ step: n, def: s.moves, shut, bang: 0, bangT: 0 });
    });
    this.survey();
    if (this.i > 0) this.resume();
    if (!this.over) this.begin();
    if (mid) this.carryOn(mid);
  }

  /** Which ground can be walked, past any shutter that is still down: they come up against it and beat on it. */
  private survey(): void {
    const w = this.w;
    const down = this.lifts.filter((l) => l.shut);
    this.field!.survey(!down.length ? w : {
      width: w.width, depth: w.depth,
      blocked: (x, y, r) => w.blocked(x, y, r) && (w.walled(x, y, r) || !down.some((l) => FootTasks.off({ x: l.def.at[0], y: l.def.at[1], hw: l.def.wide / 2, hh: 0.16 }, x, y) < r)),
    });
  }

  /** Shutters that are down: beaten on from the far side, and out of the way once they are high enough. */
  private shutters(dt: number): void {
    const w = this.w;
    for (const l of this.lifts) {
      l.bang = Math.max(0, l.bang - dt * 3.4);
      if (!l.shut) continue;
      const [x, y] = l.def.at;
      if (this.liftK(l) >= DUCK) {
        l.shut = false;
        const i = w.things.findIndex((t) => t.kind === 'shutter' && t.x === x && t.y === y);
        if (i >= 0) w.things.splice(i, 1);
        this.survey();
        this.field!.from(w.x, w.y);
        continue;
      }
      l.bangT -= dt;
      if (l.bangT > 0 || !w.zombies.some((z) => z.active && z.down === 0 && !z.asleep && Math.abs(z.x - x) < l.def.wide / 2 && Math.abs(z.y - y) < 0.95)) continue;
      l.bangT = 0.7 + w.roll() * 0.7;
      l.bang = 1;
      this.events.bang = true;
      this.events.x = x;
      this.events.y = y;
    }
  }

  /** How far he is, to go on from later (a page the phone closed in the meantime). */
  mid(): MidTask {
    const { x, y, found } = this.w;
    const at = (n: number): number => Math.round(n * 100) / 100;
    return { i: this.i, k: this.k.map(at), x: at(x), y: at(y), found };
  }

  /** Back in the middle of a step: what was done of it is done, and he stands where he stood. */
  private carryOn(mid: MidTask): void {
    const w = this.w;
    this.find(mid.found);
    const s = this.step;
    if (s && s.kind !== 'escort') for (let n = 0; n < this.k.length; n++) {
      const k = Math.max(0, Math.min(1, mid.k[n] ?? 0));
      if (s.kind !== 'carry') this.k[n] = k;
      else if (k >= 1) {
        const to = this.to[this.i]!;
        this.k[n] = 1;
        this.lies[n] = { x: to[0], y: to[1], home: true, out: true };
      }
      if (s.kind === 'work' && k >= 1 && s.shuts) this.shut(s.shuts[n]!);
    }
    const q = this.ground([mid.x, mid.y], 0.45);
    [w.x, w.y] = q;
    this.clearWay();
    this.field?.from(w.x, w.y);
  }

  /** So many supplies are found already. */
  private find(n: number): void {
    const w = this.w;
    for (const c of w.crates) {
      if (w.found >= n) return;
      if (!c.active || !w.level.supplies.includes(c.kind)) continue;
      c.active = false;
      w.found++;
    }
  }

  /** Nobody is waiting on top of him. */
  private clearWay(): void {
    const w = this.w;
    for (const z of w.zombies) {
      if (!z.active || Math.hypot(z.x - w.x, z.y - w.y) > 6) continue;
      const p = this.entry('back');
      z.x = p[0];
      z.y = p[1];
    }
  }

  /**
   * The nearest open ground to a point that Raj can walk to. `room`: metres to leave to every crate and
   * low thing, so that he is never wedged between two of them.
   */
  private ground(p: Spot, rad: number, room = 0): [number, number] {
    const w = this.w;
    const apart = (x: number, y: number): boolean => room <= 0 || w.things.every((t) => Math.hypot(Math.max(0, Math.abs(x - t.x) - t.hw), Math.max(0, Math.abs(y - t.y) - t.hh)) > room);
    const alone = (x: number, y: number): boolean => room <= 0 || w.zombies.every((z) => !z.active || Math.hypot(x - z.x, y - z.y) > 0.95);
    const ok = (x: number, y: number): boolean => x > rad && y > rad && x < w.width - rad && y < w.depth - rad && !w.blocked(x, y, rad) && this.open(x, y) && apart(x, y) && alone(x, y);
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
      if (st.kind === 'find') this.find(st.n);
      if (st.lights) this.dark = st.lights === 'out';
      if (st.lure || (st.kind === 'work' && st.rings)) this.sound(st.lure ?? 'stop');
      if (st.kind === 'work') for (const n of st.shuts ?? []) this.shut(n);
      const last = this.to[s] ?? this.at[s]![this.at[s]!.length - 1];
      if (last) from = last;
    }
    if (from) {
      const q = this.ground(from, 0.45);
      w.x = q[0];
      w.y = q[1];
      this.clearWay();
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
    this.coverT = s.cover?.every ?? 0;
    if (s.lure) this.sound(s.lure);
    if (s.wakes) for (const z of w.zombies) if (z.active && z.asleep && z.down === 0) {
      this.rouse(z);
      z.called = true;
    }
    for (const n of s.breaks ?? []) this.giveWay(n);
    this.unbar([...this.at[this.i]!, ...(this.to[this.i] ? [this.to[this.i]!] : [])]);
    const spots = this.at[this.i]!;
    if (s.kind === 'work' || s.kind === 'hold') for (let n = 0; n < spots.length; n++) this.k.push(0);
    else if (s.kind === 'carry') {
      for (const p of spots) {
        this.k.push(0);
        this.lies.push({ x: p[0], y: p[1], home: false, out: false });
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
    if (this.i === this.door.step) {
      // It throws him back off the door as it goes.
      this.events.burst = true;
      this.door.hit = 1;
      w.shove(-Math.PI / 2, BREAK_IN.push, BREAK_IN.shove);
    }
    for (const r of s.rise ?? []) for (let n = 0; n < (r.n ?? 1); n++) this.call(r.type, r.at ?? null, r.from ?? 'any', r);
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
    if (this.over) {
      e.over = true;
      this.unbar([[this.w.width / 2, this.w.level.exitBack ? this.w.depth - 0.7 : 0.7]]);
    }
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
    // Under siege, the boards that want him come first.
    const weak = s.kind === 'hold' && !s.hush ? this.boards[this.weak] : undefined;
    if (weak) return { x: weak.x, y: weak.y };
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

  /** The door somebody is behind: shut, hit from outside while he holds it, then thrown open for good. */
  private backDoor(dt: number): void {
    const d = this.door;
    if (d.step < 0) return;
    d.hit = Math.max(0, d.hit - dt * 3.2);
    d.open = this.i < d.step ? 0 : this.i > d.step ? 1 : Math.min(1, this.t / BREAK_IN.swing);
    if (!this.step?.knocks) return;
    d.knockT -= dt;
    if (d.knockT > 0) return;
    const far = this.k[0] ?? 0;
    d.knockT = 1.5 - far * 0.95;
    d.hit = 0.55 + far * 0.45;
    this.events.bang = true;
    this.events.x = this.w.width / 2;
    this.events.y = this.w.depth;
  }

  /** One step of the mission. `walk`: how hard the stick is pushed, 0..1. */
  update(dt: number, walk: number): void {
    this.pace01 = this.w.moving ? walk : 0;
    if (!this.on) return;
    this.t += dt;
    this.backDoor(dt);
    this.steer(dt);
    this.sleepers();
    this.mending = -1;
    if (this.boards.length) this.siege(dt);
    if (this.lifts.length) this.shutters(dt);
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
        const face = s.wall?.[n] ?? spots[n]!;
        if (s.prop === 'crank' && !w.moving) this.stepUp(dt, spots[n]!);
        if (!w.moving) w.facing = Math.atan2(face[1] - w.y, face[0] - w.x);
        this.k[n] = Math.min(1, this.k[n]! + dt / s.sec);
        this.clank(dt, spots[n]!, s.loud ?? 6);
        const over = this.boards[s.shuts?.[n] ?? -1];
        if (over) over.k = this.k[n]!;
        if (this.k[n]! >= 1) {
          if (over) this.shut(s.shuts![n]!, spots[n]);
          if (s.rings) this.ring(spots[n]!, s.rings.sec, s.rings.range, s.prop);
          if (this.did >= spots.length) return this.finish();
          this.events.part = true;
          this.tell();
        }
      }
    } else if (s.kind === 'carry') this.carry(dt, s);
    else if (s.kind === 'escort') this.escort(dt);
    else if (s.kind === 'hold') {
      const loud = !!s.hush && this.pace01 > SOFT;
      if (loud) this.clatter(dt);
      if (!loud && Math.hypot(spots[0]![0] - w.x, spots[0]![1] - w.y) < s.r) {
        this.busy = true;
        if (s.knocks && !w.moving) w.facing = Math.PI / 2;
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
    if (this.step !== s) return;
    if (s.draws) this.draw(dt, s.draws, s.kind !== 'work' || this.busy);
    if (s.cover) this.cover(dt, s.cover);
  }

  /** The last step to the handle, which is on the near side of the thing: nobody turns a crank at arm's length. */
  private stepUp(dt: number, p: readonly [number, number]): void {
    const w = this.w;
    const [dx, dy] = [p[0] - w.x, p[1] - AT_HANDLE - w.y];
    const d = Math.hypot(dx, dy);
    if (d < 0.02) return;
    const k = Math.min(1, (dt * 1.5) / d);
    const [x, y] = [w.x + dx * k, w.y + dy * k];
    if (w.blocked(x, y, 0.28)) return;
    w.x = x;
    w.y = y;
  }

  /** Running when everyone else is holding their breath: his feet are heard. */
  private clatter(dt: number): void {
    this.tickT -= dt;
    if (this.tickT > 0) return;
    this.tickT = 0.5;
    this.w.noise(this.w.x, this.w.y, 8);
  }

  /** Whoever is up on the tower picks one off now and then: the nearest to Raj that he is not already on. */
  private cover(dt: number, c: { every: number; from: Spot }): void {
    this.coverT -= dt;
    if (this.coverT > 0) return;
    const w = this.w;
    let near: Zombie | null = null;
    let nd = 15;
    for (const z of w.zombies) {
      if (!z.active || z.down > 0 || z.asleep || z.name) continue;
      const d = Math.hypot(z.x - w.x, z.y - w.y);
      if (d < 2.4 || d > nd) continue;
      nd = d;
      near = z;
    }
    if (!near) return;
    this.coverT = c.every;
    w.strike(near, 2, c.from[0], c.from[1]);
    this.events.shot = true;
    this.events.x = near.x;
    this.events.y = near.y;
  }

  // ---- Boarded openings ----

  /** Metres from a point to an opening (0 in it). */
  private static off(b: Opening, x: number, y: number): number {
    return Math.hypot(Math.max(0, Math.abs(x - b.x) - b.hw), Math.max(0, Math.abs(y - b.y) - b.hh));
  }

  /** Planks over an opening. `inner`: where Raj stands clear of them. */
  private shut(n: number, inner?: readonly [number, number]): void {
    const b = this.boards[n];
    if (!b) return;
    const w = this.w;
    b.up = true;
    b.k = 1;
    b.struck = 9;
    this.raise(b);
    if (inner && FootTasks.off(b, w.x, w.y) < 0.34) [w.x, w.y] = inner;
  }

  /** Whether Raj is in an opening or on the inner side of it. */
  private indoors(b: Board): boolean {
    const w = this.w;
    return (b.hw < b.hh ? (w.x - b.x) * Math.sign(w.width / 2 - b.x) : (w.y - b.y) * Math.sign(w.depth / 2 - b.y)) > -0.2;
  }

  /** Just inside an opening, clear of its boards. */
  private within(b: Board): [number, number] {
    const w = this.w;
    return b.hw < b.hh ? [b.x + Math.sign(w.width / 2 - b.x) * (b.hw + 0.44), b.y] : [b.x, b.y + Math.sign(w.depth / 2 - b.y) * (b.hh + 0.44)];
  }

  /** It stands in the way again. */
  private raise(b: Board): void {
    const w = this.w;
    if (!w.things.some((t) => t.kind === 'board' && t.x === b.x && t.y === b.y)) w.things.push({ kind: 'board', x: b.x, y: b.y, hw: b.hw, hh: b.hh, turn: 0 });
    this.remap();
  }

  /** Raj takes the planks off whatever shuts him away from where he has to go next: the opening on the shortest way there. */
  private unbar(to: ReadonlyArray<readonly [number, number]>): void {
    const w = this.w;
    for (const p of this.boards.length ? to : []) {
      this.field!.from(w.x, w.y);
      if (this.field!.dist(p[0], p[1]) < Infinity) continue;
      let best = -1;
      let bd = Infinity;
      this.boards.forEach((b, n) => {
        const d = b.k > 0 && b.way ? b.way.dist(w.x, w.y) + b.way.dist(p[0], p[1]) : Infinity;
        if (d >= bd) return;
        bd = d;
        best = n;
      });
      if (best >= 0) this.giveWay(best, true);
    }
  }

  /** The planks come off, and there is nothing in the way any more. `calmly`: Raj took them off himself. */
  private giveWay(n: number, calmly = false): void {
    const b = this.boards[n];
    if (!b || !b.up || b.k <= 0) return;
    const w = this.w;
    b.k = 0;
    b.struck = 0;
    const i = w.things.findIndex((t) => t.kind === 'board' && t.x === b.x && t.y === b.y);
    if (i >= 0) w.things.splice(i, 1);
    this.remap();
    if (calmly) this.events.unbar = true;
    else this.events.broke = true;
    this.events.x = b.x;
    this.events.y = b.y;
  }

  /** The ways round are measured again: to Raj past what is boarded up, and to each opening as if none were. */
  private remap(): void {
    const w = this.w;
    const f = this.field;
    if (!f) return;
    this.survey();
    f.from(w.x, w.y);
    if (this.boards[0]?.way) return;
    const bare: CompanionWorld = { width: w.width, depth: w.depth, blocked: (x, y, r) => w.blocked(x, y, r) && (w.walled(x, y, r) || !this.boards.some((b) => FootTasks.off(b, x, y) < r)) };
    for (const b of this.boards) {
      b.way = new Field(w.width, w.depth);
      // Wide enough of the corners for the broadest of them.
      b.way.survey(bare, 0.46);
      b.way.from(b.x, b.y);
    }
  }

  /** Whether one of the dead could get from here to Raj, or at least to the boards. */
  private open(x: number, y: number): boolean {
    return this.field!.dist(x, y) < Infinity || this.boards.some((b) => b.way && b.way.dist(x, y) < Infinity);
  }

  /** The dead beat on the boards they have reached, and Raj mends the one he stands at. */
  private siege(dt: number): void {
    const w = this.w;
    // Not while there is somewhere else to be (he would shut himself in), nor while nobody may make a sound.
    const s = this.step;
    const mends = s?.kind === 'clear' || (s?.kind === 'hold' && !s.hush);
    let worst = this.weak >= 0 && this.boards[this.weak]!.k < 0.97 ? this.weak : -1;
    this.boards.forEach((b, n) => {
      b.struck += dt;
      if (!b.up) return;
      let hands = 0;
      let near = false;
      for (const z of w.zombies) {
        if (!z.active || z.down > 0 || z.asleep || z.by || z.stagger > 0) continue;
        const d = FootTasks.off(b, z.x, z.y);
        if (d < 0.72) hands += z.type === 'brute' ? 3 : z.type === 'crawler' ? 0.5 : 1;
        if (d < 1.1) near = true;
      }
      if (hands > 0 && b.k > 0) {
        b.k -= dt * BOARD.beat * hands;
        b.bangT -= dt * Math.min(3, hands);
        if (b.bangT <= 0) {
          b.bangT = 0.8 + w.roll() * 0.5;
          b.struck = 0;
          this.events.bang = true;
          this.events.x = b.x;
          this.events.y = b.y;
        }
        if (b.k <= 0) {
          b.k = 0.001;
          this.giveWay(n);
        }
      }
      // One that is down goes back up only while he holds the house, from the inside, and with none of them at it.
      const at = FootTasks.off(b, w.x, w.y);
      if (mends && this.mending < 0 && b.k < 1 && at < BOARD.reach && !w.moving && (b.k > 0 || (s.kind === 'hold' && !near && this.indoors(b)))) {
        this.mending = n;
        w.facing = Math.atan2(b.y - w.y, b.x - w.x);
        const was = b.k;
        b.k = Math.min(1, b.k + dt * BOARD.mend);
        if (was <= 0) {
          this.raise(b);
          // He was standing in it: he steps back to the inside.
          if (at < 0.36) [w.x, w.y] = this.within(b);
        }
        this.clank(dt, [b.x, b.y], 0);
      }
      if (b.k < BOARD.weak && (worst < 0 || b.k < this.boards[worst]!.k - 0.25)) worst = n;
    });
    this.weak = worst;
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
    this.lies[n]!.out = true;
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

  /** Something starts to sound far off, or is cut. */
  private sound(l: NonNullable<Step['lure']>): void {
    if (l === 'stop') this.lure.t = 0;
    else Object.assign(this.lure, { kind: l.kind, x: l.at[0], y: l.at[1], t: Infinity, range: 0 });
  }

  /** Starts a bell or an alarm that pulls them. */
  private ring(p: readonly [number, number], sec: number, range: number, kind: PropKind): void {
    const l = this.lure;
    l.kind = kind;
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
    for (const z of w.zombies) {
      if (!z.active || !z.by) continue;
      // Noticed him, or gone past.
      if (z.seen || z.hunt > 0) {
        z.by = false;
        z.called = true;
      } else if (z.march) {
        if (this.march!.dist(z.x, z.y) > 0.9 + (z.variant % 5) * 0.55) continue;
        z.by = z.march = false;
        z.asleep = true;
      } else if ((Math.cos(z.wanderA) > 0 ? w.width - z.x : z.x) < 1.1) z.active = false;
    }
  }

  /** How far one of the dead can see: shorter with a bell in its ears. */
  sight(z: Zombie): number {
    if (this.pulled(z)) return 0.3;
    const s = this.step;
    if (s?.kind === 'hold' && s.hush) return this.pace01 > SOFT ? 1 : this.pace01 > 0 ? 0.4 : 0.15;
    return 1;
  }

  /** He goes quietly: standing, or walking no faster than a stroll. */
  get soft(): boolean {
    return this.pace01 <= SOFT;
  }

  /** The way round the walls to a sound at (x, y), for the one that hunts by its ears. */
  round(z: Zombie, x: number, y: number): { x: number; y: number } | null {
    const at = this.echoAt;
    let fresh = false;
    if (!this.echo) {
      this.echo = new Field(this.w.width, this.w.depth);
      this.echo.survey(this.w, 0.46);
      fresh = true;
    }
    if (fresh || Math.hypot(x - at.x, y - at.y) > 0.5) {
      this.echo.from(x, y);
      at.x = x;
      at.y = y;
    }
    return this.echo.lead(z.x, z.y, this.dir) ? this.dir : null;
  }

  /** `n` more of them come in, called by one that is here. */
  more(n: number): void {
    for (let i = 0; i < n; i++) this.call(DRAWN[Math.floor(this.w.roll() * DRAWN.length)]!, null, 'any');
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
    if (z.by && z.march) return this.march!.lead(z.x, z.y, this.dir) ? this.dir : null;
    if (z.by) {
      this.dir.x = Math.sign(Math.cos(z.wanderA));
      this.dir.y = 0;
      return this.dir;
    }
    if (!z.called || !this.field) return null;
    // Boarded out: to the opening it has picked, to beat on that.
    const way = this.boards.length && this.field.dist(z.x, z.y) === Infinity ? this.boards[z.door ?? 0]?.way : null;
    return (way ?? this.field).lead(z.x, z.y, this.dir) ? this.dir : null;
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
  private call(type: ZombieType, at: Spot | null, from: Side, more: Pick<Rise, 'hp' | 'name' | 'by' | 'way' | 'breaksIn'> = {}): boolean {
    const w = this.w;
    const z = w.freeSlot();
    if (!z) return false;
    const to = Array.isArray(more.by) ? (more.by as Spot) : null;
    const p = at ? this.ground(at, 0.5) : more.by && !to ? this.beside(from) : this.entry(from);
    w.wakeSlot(z, type, p[0], p[1], more.hp);
    z.called = !more.by;
    z.by = !!more.by;
    z.march = !!to;
    if (more.breaksIn) {
      z.x = w.width / 2;
      z.y = w.depth + BREAK_IN.from;
      z.facing = -Math.PI / 2;
      z.enter = BREAK_IN.wait + BREAK_IN.walk;
    }
    z.name = more.name;
    z.way = more.way;
    if (z.name) this.events.named = z;
    if (to) {
      if (!this.march) {
        this.march = new Field(w.width, w.depth);
        this.march.survey(w, 0.46);
      }
      const q = this.ground(to, 0.5);
      this.march.from(q[0], q[1]);
    } else if (more.by) z.facing = z.wanderA = from === 'right' ? Math.PI : 0;
    // One opening each, the nearer the likelier.
    let near = Infinity;
    this.boards.forEach((b, n) => {
      const d = (b.way?.dist(p[0], p[1]) ?? 0) + w.roll() * 9;
      if (d >= near) return;
      near = d;
      z.door = n;
    });
    return true;
  }

  /** Where one that is only passing comes in: along the front or the back of the place, clear of the house. */
  private beside(from: Side): [number, number] {
    const w = this.w;
    const x = from === 'right' ? w.width - 1.2 - w.roll() * 5 : 1.2 + w.roll() * 5;
    const y = w.roll() < 0.6 ? 2 + w.roll() * 3.6 : w.depth - 2 - w.roll() * 3.6;
    return this.ground([x, y], 0.4);
  }

  /** A point at the edge, or the first open ground in from it: out of the sea, or round what stands along the wall. */
  private shore(x: number, y: number): [number, number] | null {
    const w = this.w;
    if (!w.blocked(x, y, 0.45) && this.open(x, y)) return [x, y];
    const dx = w.width / 2 - x;
    const dy = w.depth / 2 - y;
    // Straight in from whichever edge it is.
    const across = Math.abs(dx) / w.width > Math.abs(dy) / w.depth;
    const ux = across ? Math.sign(dx) : 0;
    const uy = across ? 0 : Math.sign(dy);
    for (let r = 0.5; r < 9; r += 0.5) if (!w.blocked(x + ux * r, y + uy * r, 0.45) && this.open(x + ux * r, y + uy * r)) return [x + ux * r, y + uy * r];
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
