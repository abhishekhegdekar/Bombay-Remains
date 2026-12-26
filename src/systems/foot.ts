import { Rng } from '../core/rng';
import { BREAK_IN, FootTasks, type MidTask, type Opening, type Step } from './footTasks';
import { buildPlace, LOW_PLACE_KINDS } from './footPlaces';
import { Hunt, SNEAK, STONE, type Act, type Way } from './hunt';
import { LeaveWalk, routeRound, type CarBox, type Point, type WayOut } from './leave';

/**
 * On-foot sections of Story Mode: Raj leaves the SUV to search a building for supplies.
 * Top-down arena in metres: x across (0..width), y forward from the entrance (0..depth).
 * Pure logic, no DOM, so it can be unit tested.
 */

export type ZombieType = 'walker' | 'runner' | 'brute' | 'crawler';
export type WeaponId = 'bat' | 'machete' | 'axe';
export type LootKind = 'scrap' | 'fuel' | 'med' | 'inhaler' | 'keys' | 'tools' | 'part' | 'jack' | 'phone' | 'torch' | 'clue' | 'pistol' | 'ammo';
/** Supplies that count toward a level's goal. */
export const SUPPLY_KINDS: LootKind[] = ['fuel', 'inhaler', 'keys', 'tools', 'part', 'jack', 'phone', 'torch'];
export type FootLayout = 'mall' | 'apartment' | 'pump' | 'gates' | 'roadblock' | 'flat' | 'stairwell' | 'camp'
  // Places to explore by day: a hill temple on a ghat bend, a waterfall viewpoint, and a shore
  // (a sea beach, a river bank, or a rocky headland with a lighthouse).
  | 'temple' | 'falls' | 'shore'
  // A road or a railway tunnel, a house to board up, a hospital (see footPlaces.ts).
  | 'tunnel' | 'house' | 'ward'
  // The road along the top of a dam.
  | 'dam';

export interface ZombieDef {
  speed: number;
  hp: number;
  damage: number;
  radius: number;
  sight: number;
  /** Seconds from starting a lunge to the hit landing. */
  windup: number;
  /** Knockback when struck, metres. */
  knock: number;
}

export const ZOMBIES: Record<ZombieType, ZombieDef> = {
  walker: { speed: 1.15, hp: 2, damage: 12, radius: 0.34, sight: 9, windup: 0.55, knock: 0.9 },
  runner: { speed: 3.1, hp: 1, damage: 8, radius: 0.3, sight: 13, windup: 0.35, knock: 1.2 },
  brute: { speed: 0.85, hp: 6, damage: 26, radius: 0.55, sight: 8, windup: 0.8, knock: 0.35 },
  /** Drags itself along the floor: slow and low, easy to miss in the dark, bites at the ankles. */
  crawler: { speed: 0.7, hp: 1, damage: 10, radius: 0.32, sight: 6, windup: 0.4, knock: 0.7 },
};

export interface WeaponDef {
  damage: number;
  /** Reach from Raj's centre, metres, and the swing arc in radians. */
  reach: number;
  arc: number;
  cooldown: number;
  /** Stamina per swing (of 1). */
  stamina: number;
  /** Knockback multiplier: the bat sends them flying, the machete barely moves them. */
  knock: number;
  /** Every `combo`th hit in a quick chain does `comboBonus` extra (0 = no combo). */
  combo: number;
  comboBonus: number;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  /** Wide arc, big knockback: buys room. */
  bat: { damage: 1, reach: 1.55, arc: 2.0, cooldown: 0.5, stamina: 0.16, knock: 1.6, combo: 0, comboBonus: 0 },
  /** Quick and light; every third hit in a chain lands a heavy cut. */
  machete: { damage: 2, reach: 1.7, arc: 1.7, cooldown: 0.42, stamina: 0.11, knock: 0.75, combo: 3, comboBonus: 2 },
  /** Slow and tiring, but it drops a walker in one blow and a brute in two. */
  axe: { damage: 3, reach: 1.75, arc: 1.9, cooldown: 0.6, stamina: 0.26, knock: 1.1, combo: 0, comboBonus: 0 },
};

/** Stamina: swings and dodges spend it; it refills after a short breather. */
export const STAMINA = {
  dodge: 0.3,
  regen: 0.42,
  /** Seconds after spending before it starts to refill. */
  delay: 0.55,
  /** Swinging while out of breath: slower, and half damage. */
  tiredCooldown: 1.6,
  /** A swing this soon after a dodge is a counter: double damage. */
  counterWindow: 0.35,
  /** Hits in a chain must land this close together to count toward a combo. */
  comboGap: 0.8,
};

export interface Zombie {
  active: boolean;
  type: ZombieType;
  x: number;
  y: number;
  hp: number;
  facing: number;
  /** >0 while winding up a lunge. */
  lunge: number;
  /** >0 while staggered after being hit. */
  stagger: number;
  /**
   * Knock-back velocity (m/s), from a blow. It slides the zombie back over a few frames and dies
   * away; a blow used to move it the whole way in one frame, which jumped up to 2 m and could
   * carry it through a thin wall.
   */
  kx?: number;
  ky?: number;
  /** Seconds since knocked down (0 = up). */
  down: number;
  fall: number;
  wanderA: number;
  wanderT: number;
  variant: number;
  /** Seconds it keeps hunting after losing sight of Raj or hearing a fight; 0 = not hunting. */
  hunt: number;
  /** Where it last saw or heard him. */
  lastX: number;
  lastY: number;
  /** Has spotted Raj at least once (runners shriek the first time). */
  seen: boolean;
  /**
   * Seconds left of the beat it stands still on first noticing Raj (or a noise): the head snaps
   * round, then it comes. Absent or 0 when not.
   */
  alert?: number;
  /** Wandering, this stretch is spent standing still (swaying) rather than shuffling on. */
  idle?: boolean;
  /** Lying in wait for the ambush: not a free slot for anyone else. */
  waiting?: boolean;
  /** Standing asleep, head down: wakes to a noise, a blow or footsteps (see footTasks.ts). */
  asleep?: boolean;
  /** Called in by a mission: it finds its way round the walls to Raj. */
  called?: boolean;
  /** Only passing (see footTasks.ts), and the opening it has picked when the place is boarded up. */
  by?: boolean;
  /** Passing on the way to a spot, where it stops. */
  march?: boolean;
  door?: number;
  /** Coming in by a door it has just broken open: seconds until it is in the room. Nothing can touch it until then. */
  enter?: number;
  /** One with a name, and the health it started with. */
  name?: string;
  hp0?: number;
  // How it hunts (see hunt.ts): how sure it is that it has seen him (0..1), seconds until it takes
  // another's word for it, of looking for him once he is lost (and where), of its turn at him, and
  // of waiting before the next one.
  aware?: number;
  told?: number;
  search?: number;
  sx?: number;
  sy?: number;
  turn?: number;
  rest?: number;
  /** How far round a quick one has come on its way behind him, in seconds. */
  round?: number;
  /** Its own way of fighting, what it is doing and for how long yet, and the wait before it does it again. */
  way?: Way;
  act?: Act;
  actT?: number;
  wait?: number;
  /** Which way the one with a guard faces. */
  nose?: number;
  /** A crier's breath for running, and how often it has called more in. */
  legs?: number;
  cries?: number;
}

/**
 * A zombie's own pace, 0.88..1.12 of its kind's speed, fixed by its variant: a crowd spreads out
 * as it comes instead of arriving in step.
 */
export function zombiePace(z: Zombie): number {
  const k = (z.variant * 0.6180339) % 1;
  return 0.88 + k * 0.24;
}

/**
 * The dead don't walk at a steady speed: walkers and brutes come on in surges, a few quick
 * steps, then a drag. Averages to 1 over a cycle, so the threat stays the same.
 */
export function zombieSurge(z: Zombie, t: number): number {
  if (z.type === 'runner' || z.type === 'crawler') return 1;
  return 1 + 0.3 * Math.sin(t * 1.3 + z.variant * 2.1);
}

export interface Crate {
  active: boolean;
  x: number;
  y: number;
  kind: LootKind;
  amount: number;
  /** Search progress 0..1 while Raj stands next to it. */
  search: number;
}

/**
 * Something knee or waist high standing about: people walk round it, but see, swing and shoot over
 * it. Supply crates (searched or not), and the odd trolley, plant pot or oil drum.
 */
export interface Thing {
  x: number;
  y: number;
  hw: number;
  hh: number;
  kind: 'crate' | 'trolley' | 'pot' | 'drum' | 'task' | 'board' | 'petrol' | 'shutter';
  /** Which way it is turned (trolleys). */
  turn: number;
}
/** Half the size of a supply crate on the floor (the renderer draws it to match). */
export const CRATE_HALF = { w: 0.42, h: 0.32 } as const;

export interface Shelf {
  /** What a parked car is, where it matters: Raj's own taxi, its bonnet up. */
  is?: 'taxi';
  x: number;
  y: number;
  /** Half sizes. */
  hw: number;
  hh: number;
  /**
   * 0 shelf, 1 counter, 2 pillar, 3 wall, 4 parked car, 5 fuel pump, 6 sandbags, 7 tent,
   * 8 furniture, 9 kiosk, 10 truck, 11 generator, 12 median, 13 bed, 14 TV unit, 15 kitchen counter,
   * 16 shoe rack, 17 stair flight (walked down, drawn only), 18 dining table, 19 parked scooters,
   * 20 workbench, 21 Raj's SUV, 22 a survivor standing in the camp, 23 Raj's SUV with the family in it,
   * 24 an oil-drum fire, 25 a fishing boat on the sand, 26 a hut or cottage, 27 a net rack,
   * 28 a palm or tree, 29 a temple shrine, 30 a banyan tree, 31 a state bus, 32 a lighthouse,
   * 33 a rock, 34 a railing, 35 water (the sea, the river or the falls' pool), 36 a bell post,
   * 38 a mattress on the floor.
   * 39 to 64 stand in the places of footPlaces.ts, and are listed there.
   */
  kind: number;
}

export interface FootEvents {
  swing: boolean;
  hits: number;
  hitX: number;
  hitY: number;
  kills: number;
  /** How many of those hits and kills were Sheru's. */
  dogHits: number;
  dogKills: number;
  hurt: boolean;
  loot: LootKind | null;
  lootAmount: number;
  lootX: number;
  lootY: number;
  done: 'escaped' | 'down' | null;
  dodge: boolean;
  /** A counter (swing right after a dodge) or a combo finisher landed this step. */
  counter: boolean;
  combo: boolean;
  /** Tried to swing or dodge without the breath for it. */
  tired: boolean;
  /** A runner saw Raj for the first time and shrieked: where. */
  shriek: boolean;
  shriekX: number;
  shriekY: number;
  /** The pistol fired this step: where the shot went, and whether it hit. */
  shot: boolean;
  shotHit: boolean;
  shotX: number;
  shotY: number;
  /** Pulled the trigger on an empty gun with nothing left to load. */
  dry: boolean;
  /** A reload started this step. */
  reload: boolean;
  /** Reached for a stone and had none. */
  empty: boolean;
}

export interface FootLevel {
  layout: FootLayout;
  width: number;
  depth: number;
  /** How many supply crates Raj must find before leaving. */
  goal: number;
  /** The supply crates on the floor, in order (can be more than the goal, to leave spares). */
  supplies: LootKind[];
  zombies: Partial<Record<ZombieType, number>>;
  /** All crates, supplies included; the rest hold scrap and medkits. */
  crates: number;
  /** More zombies keep coming from the far end: one every `every` seconds, up to `cap` on their feet at once. */
  waves?: { every: number; cap: number; pool: number; afterGoal?: boolean };
  /** The way out is at the far end (y = depth) instead of the entrance. */
  exitBack?: boolean;
  /** Where Raj starts, if not just inside the entrance. */
  start?: [number, number];
  /** Fixed spots for the supply crates, in the order of `supplies`. */
  supplySpots?: Array<[number, number]>;
  /** Zombies that burst in once every supply is found. */
  ambush?: Array<{ type: ZombieType; x: number; y: number }>;
  /** Zombies Raj must put down before the way out opens (holding a fence). */
  killGoal?: number;
  /** What each supply is called when picked up, where it isn't the usual thing (a camp quest's cable, rice or antenna). */
  supplyNames?: Partial<Record<LootKind, string>>;
  /** Survivors going about their day in the camp. */
  people?: number;
  /** Daylight for the outdoor places to explore; unset is night, lit by Raj's torch. */
  time?: 'dawn' | 'day' | 'dusk';
  /** A stop made to help somebody: they share what they have. */
  helps?: boolean;
  /** Which shore: the sea with a fishing village, a river bank, or a headland with a lighthouse. */
  shore?: 'sea' | 'river' | 'lighthouse';
  /**
   * Something worth finding that the level does not ask for: a clue to the cargo ship. Picking
   * it up sets `flag` in the story. Sheru barks when Raj walks near it.
   */
  clue?: { name: string; flag: string; at?: [number, number] };
  /** The level where Raj finds the pistol (if he hasn't got it yet), and what it's called. */
  pistol?: { name: string; at?: [number, number] };
  /** What there is to do here, step by step (see footTasks.ts). The way out opens after the last. */
  tasks?: readonly Step[];
  /** Said once they are all done: where to go now. */
  out?: string;
  /** A story flag set when Raj gets out: somebody he saved here is remembered later. */
  saves?: string;
  /** Which tunnel (with the road's wrecks in it, or a night train), whose house it is, or a jam with the white lorry in it. */
  look?: 'road' | 'rail' | 'farm' | 'wada' | 'hall' | 'villa' | 'siren';
  /** Where a lorry always stands in a jam (its horn is needed). */
  lorry?: readonly [number, number];
  /** Lara and Sheru were left somewhere safe: Tanvi waits in the car by herself, and no dog comes along. */
  alone?: boolean;
  /** What the card says once it is done, if not the usual words for such a place. */
  done?: string;
  /** The same floor the other way round. */
  mirror?: boolean;
  /** Doorways that can be nailed shut (see footTasks.ts). */
  openings?: readonly Opening[];
  /** The dead standing asleep when Raj comes in. */
  sleepers?: ReadonlyArray<{ type: ZombieType; at?: readonly [number, number] }>;
  /** Drums of petrol standing about: a blow, a shot or a shoulder sets one off. */
  drums?: ReadonlyArray<readonly [number, number]>;
  /** How many of the quick ones are criers, who stand off and work the others up. */
  criers?: number;
}

/** The pistol: a magazine of 8, a short reload, and an aim that finds the nearest zombie ahead. */
export const PISTOL = { mag: 8, damage: 3, range: 10, cone: 0.42, cooldown: 0.32, reload: 1.5, knock: 0.6, ammoCrate: 6 } as const;

/** Where the mess and medical tents stand in the camp (shared with the 3D dressing). */
export const CAMP_BACK_TENT_Y = (depth: number): number => depth - 6.5;
/** The camp's oil-drum fires (shared with the 3D lights). */
export const CAMP_FIRES = (width: number, depth: number): Array<[number, number]> => [[8.5, 13], [width - 8.5, 18.5], [width / 2, depth - 12]];

export const MALL_TEST: FootLevel = {
  layout: 'mall', width: 24, depth: 34, goal: 2, supplies: ['inhaler', 'fuel', 'fuel'], zombies: { walker: 9, runner: 3, brute: 1 }, crates: 9,
};

/** What a slot has to forget before somebody else gets up in it. */
const FRESH = { aware: 0, told: 0, search: 0, turn: 0, rest: 0, round: 0, way: undefined, act: undefined, actT: 0, wait: 0, nose: undefined, legs: undefined, cries: 0 } as const;

const PLAYER_R = 0.32;
/** Blockers you can see over: counters, sandbags, medians, beds, shoe racks, tables, scooters, workbenches, fire drums. */
const LOW_KINDS = new Set([1, 6, 12, 13, 16, 18, 19, 20, 24, 25, 27, 33, 34, 35, 36, 38, ...LOW_PLACE_KINDS]);
/** How far a swing is heard, and how long a zombie keeps hunting after losing him (seconds). */
const HEAR_SWING = 7;
const HUNT_TIME = 4;
/** Close in, the pack spreads round Raj instead of queueing behind each other. */
const SURROUND_AT = 3.2;
const PLAYER_SPEED = 4.3;
const SEARCH_TIME = 0.7;
const HURT_INVULN = 0.7;
const MAX_HP = 100;
/** Seconds a body lies there before it is gone (sooner when its place is needed). */
export const DOWN_FOR = 8;
const EXIT_HALF = 2;
/** How fast a knock-back dies away (1/s): the distance is speed / KNOCK_DAMP. */
const KNOCK_DAMP = 12;

/** Dodge: a quick hop with a moment of safety. */
const DODGE_TIME = 0.2;
const DODGE_SPEED = 13;
const DODGE_COOLDOWN = 0.75;

/** Where the flights of a stairwell run: from and to, in metres along the level. */
export const stairFlights = (depth: number): Array<[number, number]> => [[8, 11.5], [19.5, 23], [depth - 3.5, depth - 0.6]];

/** Does a circle touch a low thing? Measured to its box, so its corners are walked round, not caught on. */
function overlaps(t: Thing, x: number, y: number, rad: number): boolean {
  const dx = Math.max(0, Math.abs(x - t.x) - t.hw);
  const dy = Math.max(0, Math.abs(y - t.y) - t.hh);
  return dx * dx + dy * dy < rad * rad;
}
const overlapsAny = (things: readonly Thing[], x: number, y: number, rad: number): boolean => things.some((t) => overlaps(t, x, y, rad));

export class FootWorld {
  readonly zombies: Zombie[] = [];
  readonly crates: Crate[] = [];
  readonly shelves: Shelf[] = [];
  /** Low things people walk round but see over: see Thing. */
  readonly things: Thing[] = [];
  /** Drawn but walk-through: stair flights. */
  readonly decor: Shelf[] = [];
  readonly events: FootEvents = { swing: false, hits: 0, hitX: 0, hitY: 0, kills: 0, dogHits: 0, dogKills: 0, hurt: false, loot: null, lootAmount: 0, lootX: 0, lootY: 0, done: null, dodge: false, counter: false, combo: false, tired: false, shriek: false, shriekX: 0, shriekY: 0, shot: false, shotHit: false, shotX: 0, shotY: 0, dry: false, reload: false, empty: false };
  level: FootLevel = MALL_TEST;
  weapon: WeaponId = 'bat';
  /** Raj has found the pistol. Rounds in the gun, and spare rounds; both carry between levels. */
  hasPistol = false;
  mag = 0;
  ammo = 0;
  /** Seconds left of a reload, and of the wait between shots. */
  reloadT = 0;
  private shotCd = 0;
  /** 1 just after a shot, falling to 0: Raj holds the gun up while it's above 0. */
  aimK = 0;
  /** Where the player's camera looks (a heading), when it is over Raj's shoulder: what he shoots and throws at. */
  aim: number | null = null;
  x = 0;
  y = 0;
  prevX = 0;
  prevY = 0;
  facing = Math.PI / 2;
  hp = MAX_HP;
  readonly maxHp = MAX_HP;
  /** Swing animation 0..1 (1 = just swung). */
  swingK = 0;
  private swingCd = 0;
  invuln = 0;
  /** Dodge hop time left, and the wait before the next one. */
  dodgeT = 0;
  private dodgeCd = 0;
  /** 0..1 breath for swings and dodges. */
  stamina = 1;
  private staminaWait = 0;
  /** Seconds since the last dodge ended (for counters). */
  private sinceDodge = 9;
  /** Hits in the current chain, and time since the last one. */
  private chain = 0;
  private sinceHit = 9;
  /** Supplies found toward the goal. */
  found = 0;
  /** Clues to the cargo ship picked up here (they never count toward the goal). */
  clues = 0;
  scrap = 0;
  kills = 0;
  t = 0;
  alive = true;
  escaped = false;
  /** Moving this step (for the walk animation). */
  moving = false;
  /** Story assist: Raj can't go down, and zombies move a little slower. */
  assist = false;
  /** Direction (radians, world) of the last zombie that hurt Raj, for the HUD's damage flash. */
  hurtFrom = 0;
  private lastHitBy = 0;
  private readonly rng = new Rng(1);
  private waveT = 0;
  private ambushed = false;
  /** How they hunt, and what he does about it: going softly, stones, petrol (see hunt.ts). */
  readonly pack = new Hunt(this);
  /** The mission of this level, if it has one. */
  readonly tasks = new FootTasks(this);

  constructor(seed = 1, level: FootLevel = MALL_TEST) {
    this.reset(seed, level);
  }

  /** Where the HUD compass points: the nearest supply still needed, or the way out once the goal is met. */
  target(): { x: number; y: number } | null {
    if (this.tasks.on && !this.exitOpen) return this.tasks.target();
    if (this.exitOpen) return this.way && !this.way.door ? { x: this.way.out.x, y: this.way.out.y } : { x: this.level.width / 2, y: this.level.exitBack ? this.level.depth : 0 };
    // Supplies first; once they are all found, the nearest of them still on its feet.
    if (this.found >= this.level.goal && this.level.killGoal) {
      let near: Zombie | null = null;
      let nd = Infinity;
      for (const z of this.zombies) {
        if (!z.active || z.down > 0 || z.hp < 0) continue;
        const d = Math.hypot(z.x - this.x, z.y - this.y);
        if (d < nd) {
          nd = d;
          near = z;
        }
      }
      return near ? { x: near.x, y: near.y } : null;
    }
    let best: Crate | null = null;
    let bd = Infinity;
    for (const c of this.crates) {
      if (!c.active || !this.level.supplies.includes(c.kind)) continue;
      const d = Math.hypot(c.x - this.x, c.y - this.y);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    return best ? { x: best.x, y: best.y } : null;
  }

  get exitOpen(): boolean {
    if (this.tasks.on) return this.tasks.over;
    return this.found >= this.level.goal && this.kills >= (this.level.killGoal ?? 0);
  }

  get width(): number {
    return this.level.width;
  }
  get depth(): number {
    return this.level.depth;
  }

  /** `from`: the step of the mission to start at, after Raj went down part of the way through. */
  reset(seed: number, level: FootLevel = this.level, from = 0, mid?: MidTask): void {
    this.level = level;
    this.rng.reset(seed);
    this.t = 0;
    this.hp = MAX_HP;
    this.found = this.scrap = this.kills = this.clues = 0;
    this.alive = true;
    this.escaped = false;
    this.leave = null;
    this.moving = false;
    this.invuln = 0;
    this.dodgeT = this.dodgeCd = 0;
    this.stamina = 1;
    this.staminaWait = 0;
    this.sinceDodge = this.sinceHit = 9;
    this.chain = 0;
    this.swingK = this.swingCd = 0;
    this.reloadT = this.shotCd = this.aimK = 0;
    this.x = this.prevX = level.start?.[0] ?? level.width / 2;
    this.y = this.prevY = level.start?.[1] ?? 1.6;
    this.facing = Math.PI / 2;
    this.ambushed = false;
    this.pack.reset();
    this.buildLayout();
    this.clearEvents();
    this.tasks.reset(level.tasks ?? [], mid?.i ?? from, mid);
    this.prevX = this.x;
    this.prevY = this.y;
  }

  /** A roll of the level's own dice, for the mission. */
  roll(): number {
    return this.rng.range(0, 1);
  }

  /** Puts one of the waiting dead on its feet at (x, y). */
  wakeSlot(z: Zombie, type: ZombieType, x: number, y: number, hp: number = ZOMBIES[type].hp): void {
    Object.assign(z, {
      active: true, type, x, y, hp, hp0: hp, facing: Math.atan2(this.y - y, this.x - x),
      lunge: 0, stagger: 0, down: 0, fall: 1, hunt: 0, lastX: 0, lastY: 0, seen: false, wanderT: 0.5, kx: 0, ky: 0, alert: 0, asleep: false, called: false, by: false, march: false, enter: 0, name: undefined, ...FRESH,
    });
    z.wanderA = z.facing;
  }

  clearEvents(): void {
    const e = this.events;
    e.swing = e.hurt = e.dodge = e.counter = e.combo = e.tired = e.shriek = e.shot = e.shotHit = e.dry = e.reload = e.empty = false;
    e.hits = e.kills = e.dogHits = e.dogKills = e.lootAmount = 0;
    e.loot = null;
    e.done = null;
    this.tasks?.clearEvents();
    this.pack.clearEvents();
  }

  /** A place in the pool for one more of them: an empty one, or the body that has lain there longest. */
  freeSlot(): Zombie | undefined {
    const empty = this.zombies.find((q) => !q.active && !q.waiting);
    if (empty) return empty;
    let old: Zombie | undefined;
    for (const q of this.zombies) if (q.active && !q.waiting && q.down > 2.4 && q.down > (old?.down ?? 0)) old = q;
    return old;
  }

  /** Supermarket floor: checkout counters near the door, then rows of shelves with cross aisles. */
  private buildMall(): void {
    const { width: W, depth: D } = this.level;
    const r = this.rng;
    // Checkout counters with gaps between them.
    for (let x = 3; x < W - 2; x += 4.2) {
      if (Math.abs(x + 1 - W / 2) < 2.2) continue;
      this.shelves.push({ x: x + 1, y: 6, hw: 1.0, hh: 0.4, kind: 1 });
    }
    // Shelf rows: aisles run forward; two cross aisles break them up.
    const blocks: Array<[number, number]> = [[9.5, 17], [19.5, 27.5]];
    for (let x = 2.6; x < W - 2; x += 3.4) {
      for (const [y0, y1] of blocks) {
        const shorten = r.chance(0.25) ? r.range(0.8, 2.2) : 0;
        const a = y0 + (r.chance(0.5) ? shorten : 0);
        const b = y1 - (a === y0 ? shorten : 0);
        this.shelves.push({ x, y: (a + b) / 2, hw: 0.55, hh: (b - a) / 2, kind: 0 });
      }
    }
    // A few pillars along the back.
    for (let x = 4; x < W - 2; x += 8) this.shelves.push({ x, y: D - 2.2, hw: 0.35, hh: 0.35, kind: 2 });
  }

  /** A wall from (x0, y0) to (x1, y1), axis aligned, 0.3 m thick. */
  private wall(x0: number, y0: number, x1: number, y1: number): void {
    const t = 0.15;
    this.shelves.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, hw: Math.max(t, Math.abs(x1 - x0) / 2), hh: Math.max(t, Math.abs(y1 - y0) / 2), kind: 3 });
  }

  /**
   * Raj's building, ground floor: the lobby with the watchman's cabin and the society office (the SUV keys
   * are in its lock box), a shutter, then the stilt parking: pillars, bays of parked cars and scooters,
   * Tanvi's workbench at the back and the SUV by the gate.
   */
  private buildApartment(): void {
    const { width: W, depth: D } = this.level;
    const r = this.rng;
    // Lobby: watchman's cabin by the stairs, the dead lift on the right.
    this.shelves.push({ x: 4, y: 3.2, hw: 1.2, hh: 0.5, kind: 1 });
    this.shelves.push({ x: W - 3.2, y: 2.2, hw: 1.1, hh: 1.1, kind: 2 });
    // Society office on the left: three walls and a door on its right side.
    this.wall(0, 5.5, 7, 5.5);
    this.wall(0, 10, 7, 10);
    this.wall(7, 5.5, 7, 7);
    this.wall(7, 8.6, 7, 10);
    this.shelves.push({ x: 3, y: 8.6, hw: 1.1, hh: 0.4, kind: 1 });
    this.shelves.push({ x: 0.6, y: 7.2, hw: 0.45, hh: 1.0, kind: 8 });
    // The rolling shutter between the lobby and the parking, half up in the middle.
    this.wall(0, 11, W / 2 - 3, 11);
    this.wall(W / 2 + 3, 11, W, 11);
    // Parking: pillars in a grid, cars in the bays along both sides, scooters by the pillars.
    for (const x of [5.6, W - 5.6]) for (const y of [15, 21, 27]) this.shelves.push({ x, y, hw: 0.4, hh: 0.4, kind: 2 });
    for (const x of [2.2, W - 2.2]) {
      for (let y = 14.4; y < D - 6; y += 4.8) {
        if (x > W / 2 && y > D - 11) continue; // Tanvi's bay stays empty.
        // The last bay on the left is Raj's own: the taxi he parked at the end of the night.
        const his = x < W / 2 && y > D - 11;
        if (r.chance(0.8) || his) this.shelves.push({ x, y, hw: 0.85, hh: 2.0, kind: 4, ...(his ? { is: 'taxi' as const } : {}) });
      }
    }
    for (const y of [18, 24]) for (const x of [5.6, W - 5.6]) this.shelves.push({ x, y, hw: 0.35, hh: 1.1, kind: 19 });
    // Tanvi's workbench against the back of her bay, and the SUV by the gate.
    this.shelves.push({ x: W - 0.6, y: D - 7.5, hw: 0.5, hh: 1.4, kind: 20 });
    this.shelves.push({ x: W / 2 + 4, y: D - 3.2, hw: 1.1, hh: 2.4, kind: 21 });
  }

  /**
   * Raj's flat on the fourth floor. The bedroom is at the front, then the hall with the TV and the
   * kitchen, and the front door at the far end. Furniture and walls only; the supplies have fixed spots.
   */
  private buildFlat(): void {
    const { width: W, depth: D } = this.level;
    // Bedroom wall with a doorway in the middle.
    this.wall(0, 6, W / 2 - 0.9, 6);
    this.wall(W / 2 + 0.9, 6, W, 6);
    this.shelves.push({ x: 3, y: 1.45, hw: 1.0, hh: 1.3, kind: 13 }); // bed
    this.shelves.push({ x: 8.8, y: 2.6, hw: 0.46, hh: 0.9, kind: 38 }); // Lara's mattress
    this.shelves.push({ x: W - 1, y: 2.2, hw: 0.45, hh: 1.1, kind: 8 }); // wardrobe
    this.shelves.push({ x: 4.4, y: 0.4, hw: 0.26, hh: 0.24, kind: 16 }); // bedside table
    // Hall: TV against the left wall, sofa facing it, dining table.
    this.shelves.push({ x: 0.5, y: 9.5, hw: 0.3, hh: 1.0, kind: 14 });
    this.shelves.push({ x: 3.2, y: 9.5, hw: 0.45, hh: 1.1, kind: 8 });
    this.shelves.push({ x: 5.4, y: 12.6, hw: 0.8, hh: 0.55, kind: 18 });
    // Kitchen on the right, behind a half wall.
    this.wall(W - 3.2, 6, W - 3.2, 9.4);
    this.shelves.push({ x: W - 0.4, y: 9.5, hw: 0.4, hh: 3.2, kind: 15 });
    // Entry: a wall across with the doorway, shoe rack by the front door.
    this.wall(0, 14.2, W / 2 - 1, 14.2);
    this.wall(W / 2 + 1, 14.2, W, 14.2);
    this.shelves.push({ x: 1.2, y: D - 0.7, hw: 0.8, hh: 0.3, kind: 16 });
  }

  /** The stairwell: three landings with flats' doors on both sides, stairs between them, the lobby door at the bottom. */
  private buildStairwell(): void {
    const { width: W, depth: D } = this.level;
    const r = this.rng;
    // Each flight is a narrow passage between solid walls; landings open out.
    for (const [y0, y1] of stairFlights(D)) {
      const [y, hh, hw] = [(y0 + y1) / 2, (y1 - y0) / 2, W / 4 - 0.8];
      for (const x of [hw, W - hw]) this.shelves.push({ x, y, hw, hh, kind: 3 });
      this.decor.push({ x: W / 2, y, hw: 1.6, hh, kind: 17 });
    }
    // Shoe racks beside the flats' doors, never across one.
    for (const y of [4.25, 7.3, 12.6, 18.75, 24.4, 27.75]) {
      const side = r.chance(0.5) ? 0.5 : W - 0.5;
      if (r.chance(0.75)) this.shelves.push({ x: side, y, hw: 0.3, hh: 0.55, kind: 16 });
    }
  }

  /** Highway fuel station at night: pump islands under the canopy, the kiosk, and cars left at the pumps. */
  private buildPump(): void {
    const { width: W } = this.level;
    const r = this.rng;
    for (const x of [W / 2 - 6, W / 2, W / 2 + 6]) this.shelves.push({ x, y: 11, hw: 0.55, hh: 1.6, kind: 5 });
    // Canopy pillars.
    for (const x of [W / 2 - 9, W / 2 + 9]) for (const y of [8, 14]) this.shelves.push({ x, y, hw: 0.3, hh: 0.3, kind: 2 });
    // Kiosk and the air pump, and a tanker parked behind.
    this.shelves.push({ x: W / 2 - 5, y: 24, hw: 4, hh: 2.4, kind: 9 });
    this.shelves.push({ x: W / 2 + 7, y: 25, hw: 1.2, hh: 4.2, kind: 10 });
    // Cars abandoned at the pumps and on the forecourt.
    for (let i = 0; i < 4; i++) {
      const x = [W / 2 - 3, W / 2 + 3, 3, W - 3][r.int(0, 4)]!;
      const y = r.range(8, 19);
      if (!this.blocked(x, y, 2.4)) this.shelves.push({ x, y, hw: 0.85, hh: 2.0, kind: 4 });
    }
  }

  /** Outside the camp gate: sandbag walls, tents and army trucks, the generator by the gate. */
  private buildGates(): void {
    const { width: W, depth: D } = this.level;
    const r = this.rng;
    // Sandbag lines with gaps to run through.
    for (const y of [9, 19]) {
      const gap = r.range(4, W - 8);
      for (let x = 1; x < W - 1; x += 3.2) {
        if (x > gap && x < gap + 4.2) continue;
        this.shelves.push({ x: x + 1.4, y, hw: 1.4, hh: 0.45, kind: 6 });
      }
    }
    for (let i = 0; i < 4; i++) {
      const p = [r.range(3, W - 3), r.range(11, D - 4)] as const;
      if (!this.blocked(p[0], p[1], 2.2)) this.shelves.push({ x: p[0], y: p[1], hw: 1.5, hh: 1.5, kind: 7 });
    }
    for (const x of [3.2, W - 3.2]) this.shelves.push({ x, y: r.range(23, D - 4), hw: 1.1, hh: 2.6, kind: 10 });
    // The generator by the gate.
    this.shelves.push({ x: W / 2 + 4, y: 3, hw: 1.2, hh: 0.8, kind: 11 });
  }

  /**
   * Inside the camp, the same plan in every camp: the gate and the generator at the front, two rows of
   * tents down the sides with a lane between, sandbags round the generator, the mess tent and the
   * medical tent at the back, the radio mast in the far left corner and the motor pool on the right
   * with Raj's SUV. Survivors stand about wherever there is room.
   */
  private buildCamp(): void {
    const { width: W, depth: D } = this.level;
    const r = this.rng;
    this.shelves.push({ x: W / 2 + 4, y: 3, hw: 1.2, hh: 0.8, kind: 11 });
    for (const x of [W / 2 + 1.6, W / 2 + 6.4]) this.shelves.push({ x, y: 5.2, hw: 1.0, hh: 0.4, kind: 6 });
    for (const x of [4.2, W - 4.2]) for (const y of [10, 15.5, 21]) this.shelves.push({ x, y, hw: 1.6, hh: 1.6, kind: 7 });
    // Mess tent and medical tent at the back, either side of the lane.
    for (const x of [W / 2 - 6, W / 2 + 6]) this.shelves.push({ x, y: CAMP_BACK_TENT_Y(D), hw: 2.6, hh: 2.0, kind: 7 });
    // Radio mast footing, an army truck by it, and the SUV in the motor pool.
    this.shelves.push({ x: 2.4, y: D - 2.4, hw: 0.8, hh: 0.8, kind: 2 });
    this.shelves.push({ x: 2.4, y: D - 8.5, hw: 1.1, hh: 2.6, kind: 10 });
    // Oil-drum fires along the lane.
    for (const [x, y] of CAMP_FIRES(W, D)) this.shelves.push({ x, y, hw: 0.45, hh: 0.45, kind: 24 });
    this.shelves.push({ x: W - 2.6, y: D - 4, hw: 1.1, hh: 2.4, kind: 23 });
    this.shelves.push({ x: W - 0.6, y: D - 9.5, hw: 0.5, hh: 1.4, kind: 20 });
    // Survivors: by the tents, in the lane, near the fires. They stand still and get out of no one's way.
    const n = this.level.people ?? 0;
    for (let i = 0, tries = 0; i < n && tries < 80; tries++) {
      const x = r.range(2, W - 2);
      const y = r.range(7, D - 2);
      if (this.blocked(x, y, 0.9) || Math.abs(x - W / 2) < 1.2) continue;
      this.shelves.push({ x, y, hw: 0.28, hh: 0.28, kind: 22 });
      i++;
    }
  }

  /** A jammed highway: lanes of abandoned cars and trucks, a median, and three cars in the way. */
  private buildRoadblock(): void {
    const { width: W, depth: D } = this.level;
    const r = this.rng;
    // Concrete median down the middle, broken in two places.
    const gaps = [r.range(9, 14), r.range(20, 26)];
    // The white lorry stands in a clearing beyond the jam, and somebody has sat in front of it to watch.
    const jam = this.level.look === 'siren' ? D - 15 : D - 1;
    if (this.level.look === 'siren') {
      this.shelves.push({ x: W - 6.6, y: D - 7.4, hw: 1.3, hh: 4, kind: 65 });
      this.shelves.push({ x: 11, y: D - 8.4, hw: 1.5, hh: 0.75, kind: 66 });
    }
    const lorry = this.level.lorry;
    if (lorry) this.shelves.push({ x: lorry[0], y: lorry[1], hw: 1.1, hh: 3.2, kind: 10 });
    for (let y = 6; y < jam; y += 2.2) {
      if (gaps.some((g) => Math.abs(y - g) < 2)) continue;
      this.shelves.push({ x: W / 2, y, hw: 0.3, hh: 1.0, kind: 12 });
    }
    // Lanes of stopped cars, some trucks, with room to squeeze between.
    for (const lane of [3.2, 7.6, W - 7.6, W - 3.2]) {
      let y = r.range(7, 10);
      while (y < Math.min(D - 3, jam - 2)) {
        const truck = r.chance(0.2);
        const hh = truck ? 3.2 : 2.0;
        if (!this.blocked(lane, y + hh, hh)) this.shelves.push({ x: lane + r.range(-0.4, 0.4), y: y + hh, hw: truck ? 1.1 : 0.85, hh, kind: truck ? 10 : 4 });
        y += hh * 2 + r.range(1.6, 3.4);
      }
    }
  }

  /**
   * A hill temple on a ghat bend: stone steps up from the road, a courtyard with bell posts and a
   * banyan tree, the shrine at the back, a stalled state bus by the wall and stalls along the side.
   */
  private buildTemple(): void {
    const { width: W, depth: D } = this.level;
    const r = this.rng;
    this.shelves.push({ x: W / 2, y: D - 6, hw: 2.6, hh: 3.3, kind: 29 });
    this.shelves.push({ x: 6, y: D * 0.55, hw: 1.1, hh: 1.1, kind: 30 });
    this.shelves.push({ x: W - 4.2, y: 13, hw: 1.3, hh: 5.2, kind: 31 });
    for (const y of [11, 16, 21]) for (const sx of [-1, 1]) this.shelves.push({ x: W / 2 + sx * 2.6, y, hw: 0.2, hh: 0.2, kind: 36 });
    for (const y of [8, 26]) this.shelves.push({ x: 2.6, y, hw: 1.2, hh: 1.4, kind: 9 });
    for (let i = 0; i < 5; i++) {
      const x = r.range(2, W - 2);
      const y = r.range(6, D - 3);
      if (!this.blocked(x, y, 1.2)) this.shelves.push({ x, y, hw: 0.5, hh: 0.5, kind: 73 });
    }
    // The tulsi before the steps, and a tall lamp tower on either side of the way.
    this.shelves.push({ x: W / 2 + 4.1, y: D - 9.6, hw: 0.56, hh: 0.56, kind: 71 });
    for (const sx of [-1, 1]) this.shelves.push({ x: W / 2 + sx * 5.6, y: D - 12.2, hw: 0.5, hh: 0.5, kind: 72 });
  }

  /**
   * A waterfall viewpoint on a ghat: parked cars by the road, chai stalls, a tourist bus, rocks
   * and trees, and the falls dropping into a pool at the far end.
   */
  private buildFalls(): void {
    const { width: W, depth: D } = this.level;
    const r = this.rng;
    this.shelves.push({ x: W / 2, y: D - 3, hw: 7, hh: 2.6, kind: 35 });
    for (const x of [W / 2 - 8.2, W / 2 + 8.2]) this.shelves.push({ x, y: D - 3.4, hw: 1.1, hh: 1.6, kind: 33 });
    this.shelves.push({ x: 4.2, y: 10, hw: 1.0, hh: 2.0, kind: 4 });
    this.shelves.push({ x: W - 4.5, y: 9, hw: 1.0, hh: 2.0, kind: 4 });
    this.shelves.push({ x: W - 4.2, y: 21, hw: 1.3, hh: 5.0, kind: 31 });
    for (const y of [15, 22]) this.shelves.push({ x: 2.6, y, hw: 1.2, hh: 1.4, kind: 9 });
    for (let i = 0; i < 6; i++) {
      const x = r.range(2, W - 2);
      const y = r.range(8, D - 8);
      if (!this.blocked(x, y, 1.4)) this.shelves.push({ x, y, hw: 0.3, hh: 0.3, kind: 28 });
    }
    for (let i = 0; i < 4; i++) {
      const x = r.range(3, W - 3);
      const y = r.range(10, D - 7);
      if (!this.blocked(x, y, 1.2)) this.shelves.push({ x, y, hw: 0.55, hh: 0.45, kind: 33 });
    }
  }

  /**
   * A shore: the water along the far end; boats pulled up on the sand or the bank, huts, net racks
   * and palms. On the headland, rocks and the lighthouse with the keeper's cottage instead.
   */
  private buildShore(): void {
    const { width: W, depth: D } = this.level;
    const r = this.rng;
    const kind = this.level.shore ?? 'sea';
    this.shelves.push({ x: W / 2, y: D - 2.4, hw: W / 2, hh: 2.4, kind: 35 });
    if (kind === 'lighthouse') {
      this.shelves.push({ x: W - 6, y: D - 9, hw: 1.7, hh: 1.7, kind: 32 });
      this.shelves.push({ x: W - 11, y: D - 10, hw: 2.0, hh: 1.6, kind: 26 });
      for (let i = 0; i < 12; i++) {
        const x = r.range(2, W - 2);
        const y = r.range(7, D - 6);
        if (!this.blocked(x, y, 1.3)) this.shelves.push({ x, y, hw: r.range(0.5, 1.0), hh: r.range(0.4, 0.8), kind: 33 });
      }
      return;
    }
    // Boats pulled up the sand, bows to the water, each with its float out to one side.
    for (const x of [W * 0.3, W * 0.5, W * 0.72]) this.shelves.push({ x: x + 0.55 + r.range(-0.7, 0.7), y: D - 8 + r.range(-1, 1), hw: 1.3, hh: 2.3, kind: 25 });
    // Huts along the left, net racks and palms (bamboo on the river) about the middle.
    for (const y of [9, 16, 23]) this.shelves.push({ x: 3.2, y, hw: 1.7, hh: 1.6, kind: 26 });
    for (const y of [12, 20]) this.shelves.push({ x: W / 2 + r.range(-3, 3), y, hw: 1.4, hh: 0.15, kind: 27 });
    for (let i = 0; i < 7; i++) {
      const x = r.range(7, W - 2);
      const y = r.range(6, D - 12);
      if (!this.blocked(x, y, 1.2)) this.shelves.push({ x, y, hw: 0.25, hh: 0.25, kind: 28 });
    }
  }

  private buildLayout(): void {
    this.shelves.length = 0;
    this.things.length = 0;
    this.decor.length = 0;
    const L = this.level;
    if (L.layout === 'roadblock') this.buildRoadblock();
    else if (L.layout === 'apartment') this.buildApartment();
    else if (L.layout === 'flat') this.buildFlat();
    else if (L.layout === 'stairwell') this.buildStairwell();
    else if (L.layout === 'pump') this.buildPump();
    else if (L.layout === 'gates') this.buildGates();
    else if (L.layout === 'camp') this.buildCamp();
    else if (L.layout === 'temple') this.buildTemple();
    else if (L.layout === 'falls') this.buildFalls();
    else if (L.layout === 'shore') this.buildShore();
    else if (!buildPlace(L, this.shelves, this.rng, (x, y, r) => this.walled(x, y, r))) this.buildMall();
    this.placeThings();
  }

  /** Crates and zombies for any layout. */
  private placeThings(): void {
    const { depth: D } = this.level;
    const r = this.rng;
    // Crates: supplies toward the back, scrap and medkits around.
    this.crates.length = 0;
    const sup = this.level.supplies;
    const want = Math.max(this.level.crates, sup.length);
    for (let i = 0; i < want; i++) {
      const supply = i < sup.length;
      const kind: LootKind = supply ? sup[i]! : r.chance(0.3) ? 'med' : 'scrap';
      const fixed = supply ? this.level.supplySpots?.[i] : undefined;
      const p = fixed ?? this.freeSpot(supply ? Math.min(18, D * 0.5) : Math.min(9, D * 0.4), D - 1.5, 0.5);
      this.crates.push({ active: true, x: p[0], y: p[1], kind, amount: kind === 'scrap' ? r.int(3, 9) : 1, search: 0 });
    }
    // A clue lies somewhere off the obvious path: it never counts toward the goal.
    const clue = this.level.clue;
    if (clue) {
      const p = clue.at ?? this.freeSpot(Math.min(10, D * 0.35), D - 2, 0.5);
      this.crates.push({ active: true, x: p[0], y: p[1], kind: 'clue', amount: 1, search: 0 });
    }
    // Once Raj has the pistol, a couple of the scrap crates hold rounds instead (no extra dice
    // rolls, so the rest of the level is laid out as before).
    if (this.hasPistol) {
      let n = 0;
      for (const c of this.crates) {
        if (c.kind !== 'scrap') continue;
        if (n % 3 === 0) {
          c.kind = 'ammo';
          c.amount = PISTOL.ammoCrate;
        }
        n++;
      }
    } else if (this.level.pistol) {
      // Found near the way in, where whoever dropped it was standing.
      const p = this.level.pistol.at ?? this.freeSpot(3, Math.min(9, D * 0.35), 0.5);
      this.crates.push({ active: true, x: p[0], y: p[1], kind: 'pistol', amount: PISTOL.mag, search: 0 });
    }

    // Zombies, kept away from the door.
    this.zombies.length = 0;
    let v = 0;
    for (const type of ['walker', 'runner', 'brute'] as ZombieType[]) {
      for (let i = 0; i < (this.level.zombies[type] ?? 0); i++) {
        const p = this.freeSpot(Math.min(type === 'walker' ? 9 : 14, D * 0.4), D - 1, ZOMBIES[type].radius);
        this.zombies.push({
          active: true, type, x: p[0], y: p[1], hp: ZOMBIES[type].hp, facing: -Math.PI / 2,
          lunge: 0, stagger: 0, down: 0, fall: 1, hunt: 0, lastX: 0, lastY: 0, seen: false, wanderA: r.range(0, Math.PI * 2), wanderT: r.range(0.5, 2), variant: v++,
          way: type === 'runner' && i < (this.level.criers ?? 0) ? 'crier' : undefined,
        });
      }
    }
    // The ambush waits out of sight (hp -1 marks it) until the supplies are found.
    for (const a of this.level.ambush ?? []) {
      this.zombies.push({
        active: false, waiting: true, type: a.type, x: a.x, y: a.y, hp: 0, facing: -Math.PI / 2,
        lunge: 0, stagger: 0, down: 0, fall: 1, hunt: 0, lastX: 0, lastY: 0, seen: false, wanderA: -Math.PI / 2, wanderT: 0.2, variant: v++,
      });
    }
    // Reserve for waves: asleep until called in.
    for (let i = 0; i < (this.level.waves?.pool ?? 0); i++) {
      this.zombies.push({
        active: false, type: 'walker', x: 0, y: D, hp: 0, facing: -Math.PI / 2,
        lunge: 0, stagger: 0, down: 0, fall: 1, hunt: 0, lastX: 0, lastY: 0, seen: false, wanderA: 0, wanderT: 1, variant: v++,
      });
    }
    // Sleepers, and the slots a mission calls them in on.
    const steps = this.level.tasks ?? [];
    for (const q of this.level.sleepers ?? []) {
      const at = q.at;
      const p = at && !this.blocked(at[0], at[1], ZOMBIES[q.type].radius + 0.1) && !this.crates.some((c) => Math.hypot(c.x - at[0], c.y - at[1]) < 1) ? at : this.freeSpot(Math.min(9, D * 0.35), D - 1.5, ZOMBIES[q.type].radius);
      this.zombies.push({
        active: true, type: q.type, x: p[0], y: p[1], hp: ZOMBIES[q.type].hp, facing: r.range(-Math.PI, Math.PI), asleep: true,
        lunge: 0, stagger: 0, down: 0, fall: 1, hunt: 0, lastX: 0, lastY: 0, seen: false, wanderA: r.range(0, Math.PI * 2), wanderT: 1, variant: v++,
      });
    }
    for (let i = 0; i < FootTasks.pool(steps); i++) {
      this.zombies.push({
        active: false, type: 'walker', x: 0, y: D, hp: 0, facing: -Math.PI / 2,
        lunge: 0, stagger: 0, down: 0, fall: 1, hunt: 0, lastX: 0, lastY: 0, seen: false, wanderA: 0, wanderT: 1, variant: v++,
      });
    }
    this.waveT = this.level.waves?.every ?? 0;
    this.placeLow();
  }

  /**
   * The low things on the floor, last of all, so that they change nothing about where the crates and
   * the dead are put.
   */
  private placeLow(): void {
    const { width: W, depth: D, layout } = this.level;
    const add = (kind: Thing['kind'], x: number, y: number, hw: number, hh: number, turn = 0): void => void this.things.push({ kind, x, y, hw, hh, turn });
    for (const c of this.crates) add('crate', c.x, c.y, CRATE_HALF.w, CRATE_HALF.h);
    if (layout === 'mall') {
      // Shopping trolleys left mid-aisle, where there is still room to get by.
      for (let i = 0; i < 5; i++) {
        const x = 2 + ((i * 9.1) % (W - 4));
        const y = 6 + ((i * 13.3) % (D - 12));
        if (!this.blocked(x, y, 0.75) && !this.things.some((t) => Math.hypot(t.x - x, t.y - y) < 1.8)) add('trolley', x, y, 0.36, 0.36, i * 1.3);
      }
    } else if (layout === 'apartment') add('pot', W - 1, 8, 0.3, 0.3);
    else if (layout === 'gates') {
      // Oil drums with fires in them.
      for (const [x, y] of [[4, 14], [W - 5, 24], [W / 2 - 3, 28]] as const) if (!this.blocked(x, y, 0.5)) add('drum', x, y, 0.38, 0.38);
    }
    // Petrol, last of all, wherever there is room for it.
    const drums: Array<[number, number]> = [];
    for (const [x, y] of this.level.drums ?? []) {
      if (this.blocked(x, y, 0.5)) continue;
      add('petrol', x, y, 0.3, 0.3);
      drums.push([x, y]);
    }
    this.pack.reset(drums);
    // A brute is wide: any of them that would start with a leg in a box stands beside it instead.
    for (const z of this.zombies) {
      const r = ZOMBIES[z.type].radius;
      if (!z.active || !this.blocked(z.x, z.y, r)) continue;
      const [x0, y0] = [z.x, z.y];
      for (let k = 0; k < 40; k++) {
        const d = 0.15 * (1 + (k >> 3));
        const a = (k & 7) * (Math.PI / 4);
        z.x = x0 + Math.cos(a) * d;
        z.y = y0 + Math.sin(a) * d;
        if (!this.blocked(z.x, z.y, r)) break;
      }
    }
  }

  /** Calls in the next zombie of a wave at the far end. */
  private spawnWave(dt: number): void {
    const w = this.level.waves;
    if (!w || (w.afterGoal && !this.exitOpen)) return;
    this.waveT -= dt;
    if (this.waveT > 0) return;
    this.waveT = w.every;
    const standing = this.zombies.filter((z) => z.active && z.down === 0).length;
    if (standing >= w.cap) return;
    const z = this.freeSlot();
    if (!z) return;
    const type: ZombieType = this.rng.chance(0.15) ? 'brute' : this.rng.chance(0.35) ? 'runner' : this.rng.chance(0.2) ? 'crawler' : 'walker';
    const W = this.level.width;
    let x = this.rng.range(1, W - 1);
    for (let k = 0; k < 10 && this.blocked(x, this.level.depth - 0.8, ZOMBIES[type].radius); k++) x = this.rng.range(1, W - 1);
    Object.assign(z, {
      active: true, type, x, y: this.level.depth - 0.8, hp: ZOMBIES[type].hp, facing: -Math.PI / 2,
      lunge: 0, stagger: 0, down: 0, fall: 1, hunt: 0, lastX: 0, lastY: 0, seen: false, wanderT: 0.5, ...FRESH,
    });
    // Called in by the noise: they head straight for Raj.
    z.wanderA = -Math.PI / 2;
  }

  /** A random point on open floor between y0 and y1. */
  private freeSpot(y0: number, y1: number, rad: number): [number, number] {
    const W = this.level.width;
    for (let k = 0; k < 60; k++) {
      const x = this.rng.range(1, W - 1);
      const y = this.rng.range(y0, y1);
      if (this.blocked(x, y, rad + 0.25)) continue;
      // Nothing stands about on the stairs.
      if (this.level.layout === 'stairwell' && stairFlights(this.level.depth).some(([a, b]) => y > a - 0.5 && y < b + 0.5)) continue;
      if (this.crates.some((c) => Math.hypot(c.x - x, c.y - y) < 1.4)) continue;
      return [x, y];
    }
    return [W / 2, (y0 + y1) / 2];
  }

  /** True when a circle at (x, y) overlaps a wall, a shelf or anything else standing on the floor. */
  blocked(x: number, y: number, rad: number): boolean {
    return this.walled(x, y, rad) || this.things.some((t) => overlaps(t, x, y, rad));
  }

  /** Walls, shelves, vehicles: what stops a bullet as well as a person. */
  walled(x: number, y: number, rad: number): boolean {
    for (const s of this.shelves) {
      if (Math.abs(x - s.x) < s.hw + rad && Math.abs(y - s.y) < s.hh + rad) return true;
    }
    return false;
  }

  /**
   * Someone at Raj's side (Tanvi with a shove, Sheru with a bite) holds zombie `i` off him: no
   * damage, but its lunge is broken and it reels for `stagger` seconds, pushed `push` (relative to
   * a bat blow) away from (fromX, fromY).
   */
  interfere(i: number, fromX: number, fromY: number, stagger: number, push: number): void {
    const z = this.zombies[i];
    if (!z || !z.active || z.down > 0 || z.enter) return;
    const dx = z.x - fromX;
    const dy = z.y - fromY;
    const d = Math.hypot(dx, dy) || 1;
    // Nobody holds one that is already running, or about to.
    if (z.way === 'bull' && (z.act === 'run' || z.act === 'wind')) return;
    z.lunge = 0;
    z.stagger = Math.max(z.stagger, stagger);
    const p = ZOMBIES[z.type].knock * push * KNOCK_DAMP;
    z.kx = (dx / d) * p;
    z.ky = (dy / d) * p;
  }

  /** A hit from somebody else (a shot from the tower): from (fromX, fromY), and it goes down like any other. */
  strike(z: Zombie, damage: number, fromX: number, fromY: number): void {
    if (z.enter) return;
    const dx = z.x - fromX;
    const d = Math.hypot(dx, z.y - fromY) || 1;
    z.hp -= damage;
    z.lunge = 0;
    z.stagger = 0.4;
    const push = ZOMBIES[z.type].knock * 0.6 * KNOCK_DAMP;
    z.kx = (dx / d) * push;
    z.ky = ((z.y - fromY) / d) * push;
    if (z.hp > 0) return;
    z.down = 0.0001;
    z.fall = dx >= 0 ? 1 : -1;
    this.pack.fell(z);
  }

  /** The nearest of them in a narrow cone along `dir`, in the clear: who a shot that way is meant for. */
  private ahead(dir: number): Zombie | null {
    let target: Zombie | null = null;
    let best = Infinity;
    for (const z of this.zombies) {
      if (!z.active || z.down > 0 || z.hp <= 0 || z.enter) continue;
      const dx = z.x - this.x;
      const dy = z.y - this.y;
      const d = Math.hypot(dx, dy);
      if (d > PISTOL.range) continue;
      let da = Math.atan2(dy, dx) - dir;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) > PISTOL.cone) continue;
      // Nearest first, but a zombie dead ahead beats one at the edge of the cone.
      const score = d * (1 + Math.abs(da));
      if (score < best && this.clearLine(this.x, this.y, z.x, z.y)) {
        best = score;
        target = z;
      }
    }
    return target;
  }

  /** A stone, without having to be down first. */
  throwStone(): void {
    if (!this.alive || this.escaped || this.pack.air.k >= 0) return;
    if (this.pack.stones <= 0) this.events.empty = true;
    else {
      this.tasks.letGo();
      if (this.aim !== null) this.facing = this.aim;
      this.pack.toss();
    }
  }

  /** Whether something is only waist high. */
  low(kind: number): boolean {
    return LOW_KINDS.has(kind);
  }

  def(type: ZombieType): ZombieDef {
    return ZOMBIES[type];
  }

  /** A blow lands on Raj: from one of them, or from a point. */
  struck(damage: number, from: { x: number; y: number }): void {
    this.lastHitBy = Math.atan2(from.y - this.y, from.x - this.x);
    this.hurt(damage);
  }

  /** Raj is thrown back (a door bursting in on him): along `dir`, `sec` seconds at `speed`, dying away. */
  shove(dir: number, speed: number, sec: number): void {
    this.shoved = { dir, speed, t: sec, of: sec };
    this.invuln = Math.max(this.invuln, sec);
  }
  private shoved = { dir: 0, speed: 0, t: 0, of: 1 };

  /** Moves a circle by (dx, dy), sliding along shelves and walls and round the low things between them. */
  slide(p: { x: number; y: number }, dx: number, dy: number, rad: number): void {
    const W = this.level.width;
    const D = this.level.depth;
    const x0 = p.x;
    const y0 = p.y;
    let nx = Math.max(rad, Math.min(W - rad, p.x + dx));
    if (this.walled(nx, p.y, rad)) nx = p.x;
    let ny = Math.max(rad, Math.min(D - rad, p.y + dy));
    if (this.walled(nx, ny, rad)) ny = p.y;
    for (const t of this.things) {
      if (!overlaps(t, nx, ny, rad)) continue;
      // Out by the nearest way: along a corner that carries him round, off a flat side it stops him.
      const cx = Math.max(t.x - t.hw, Math.min(t.x + t.hw, nx));
      const cy = Math.max(t.y - t.hh, Math.min(t.y + t.hh, ny));
      let ux = nx - cx;
      let uy = ny - cy;
      const d = Math.hypot(ux, uy);
      if (d < 1e-6) {
        // (Knocked right into it: back the way he came.)
        nx = x0;
        ny = y0;
        continue;
      }
      ux /= d;
      uy /= d;
      const out = rad - d + 1e-4;
      nx += ux * out;
      ny += uy * out;
      // Walking into the end of a flat side, he steps round it rather than leaning on it.
      const off = Math.abs(ux) > Math.abs(uy) ? (ny - t.y) / t.hh : (nx - t.x) / t.hw;
      if (d > 0 && Math.max(Math.abs(ux), Math.abs(uy)) > 0.999 && Math.abs(off) > 0.35) {
        const step = Math.sign(off) * out * 0.6;
        if (Math.abs(ux) > Math.abs(uy)) ny += step;
        else nx += step;
      }
    }
    if ((nx !== p.x || ny !== p.y) && this.things.length && !overlapsAny(this.things, x0, y0, rad) && (this.blocked(nx, ny, rad) || nx < rad || ny < rad || nx > W - rad || ny > D - rad)) {
      nx = x0;
      ny = y0;
    }
    p.x = nx;
    p.y = ny;
  }

  /** mx, my: stick direction (-1..1, forward is +y). attack: swing this step. */
  update(dt: number, mx: number, my: number, attack: boolean, dodge = false, fire = false, reload = false): void {
    this.prevX = this.x;
    this.prevY = this.y;
    this.swingK = Math.max(0, this.swingK - dt * 3.2);
    this.aimK = Math.max(0, this.aimK - dt * 0.8);
    this.shotCd = Math.max(0, this.shotCd - dt);
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) {
        const n = Math.min(PISTOL.mag - this.mag, this.ammo);
        this.mag += n;
        this.ammo -= n;
        this.reloadT = 0;
      }
    }
    for (const z of this.zombies) if (z.active && z.down > 0) {
      z.down += dt;
      if (z.down > DOWN_FOR) z.active = false;
    }
    if (this.escaped) {
      this.stepOut(dt);
      return;
    }
    if (!this.alive) return;
    this.t += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    this.swingCd = Math.max(0, this.swingCd - dt);
    this.dodgeCd = Math.max(0, this.dodgeCd - dt);
    this.sinceHit += dt;
    if (this.dodgeT <= 0) this.sinceDodge += dt;
    if (this.staminaWait > 0) this.staminaWait -= dt;
    else this.stamina = Math.min(1, this.stamina + STAMINA.regen * dt);
    // Whatever he was carrying is put down first.
    if (attack || fire || dodge) this.tasks.letGo();
    // Bent low he throws a stone instead of hopping, unless one of them is on him: then he is up and away.
    if (dodge && this.pack.low) {
      if (this.pack.pressed) this.pack.low = false;
      else {
        if (this.aim !== null) this.facing = this.aim;
        if (!this.pack.toss() && this.pack.stones <= 0) this.events.empty = true;
        dodge = false;
      }
    }
    if (dodge && this.dodgeCd <= 0 && this.stamina < STAMINA.dodge) {
      this.events.tired = true;
      dodge = false;
    }
    if (dodge && this.dodgeCd <= 0) {
      this.spend(STAMINA.dodge);
      this.sinceDodge = 0;
      // Hop the way Raj is walking, or straight back if he is standing still.
      if (Math.hypot(mx, my) < 0.15) this.facing += Math.PI;
      this.dodgeT = DODGE_TIME;
      this.dodgeCd = DODGE_COOLDOWN;
      this.invuln = Math.max(this.invuln, DODGE_TIME + 0.1);
      this.events.dodge = true;
    }
    if (this.dodgeT > 0) {
      this.dodgeT -= dt;
      // Swinging out of a dodge is the counter.
      if (attack && this.swingCd <= 0) this.swing();
      this.moving = true;
      this.slide(this, Math.cos(this.facing) * DODGE_SPEED * dt, Math.sin(this.facing) * DODGE_SPEED * dt, PLAYER_R);
      if (Math.hypot(mx, my) < 0.15 && this.dodgeT <= 0) this.facing += Math.PI;
      this.updateZombies(dt);
      return;
    }

    if (this.shoved.t > 0) {
      const s = this.shoved;
      const v = s.speed * (s.t / s.of) * dt;
      s.t -= dt;
      this.slide(this, Math.cos(s.dir) * v, Math.sin(s.dir) * v, PLAYER_R);
    }

    // Walk.
    const len = Math.hypot(mx, my);
    this.moving = len > 0.15;
    if (this.moving) {
      const k = Math.min(1, len);
      const ux = mx / len;
      const uy = my / len;
      this.facing = Math.atan2(uy, ux);
      // Slower while swinging.
      const sp = PLAYER_SPEED * k * this.tasks.pace * (this.swingK > 0.5 ? 0.55 : 1) * (this.pack.low ? SNEAK.pace : 1);
      this.slide(this, ux * sp * dt, uy * sp * dt, PLAYER_R);
    }

    if (attack && this.swingCd <= 0) this.swing();
    else if (fire) this.shoot();
    if (reload) this.startReload();

    this.spawnWave(dt);
    this.updateZombies(dt);
    this.updateCrates(dt);
    this.tasks.update(dt, Math.min(1, len) * (this.pack.low ? SNEAK.pace : 1));

    // Leaving through the door once the supplies are found.
    // The ambush: the moment the last supply is found, they come through the door.
    if (!this.ambushed && this.exitOpen && this.level.ambush) {
      this.ambushed = true;
      for (const z of this.zombies) if (z.waiting) {
        z.active = true;
        z.waiting = false;
        z.hp = ZOMBIES[z.type].hp;
        z.wanderT = 0.2;
      }
    }
    const atDoor = this.level.exitBack ? this.y > this.level.depth - 1.4 : this.y < 1.4;
    // Walking straight to the SUV counts as well as the middle of the way out.
    const byCar = this.way !== null && !this.way.door && Math.abs(this.x - this.way.out.x) < 2.5;
    if (this.exitOpen && (this.atWay() || (atDoor && (byCar || Math.abs(this.x - this.level.width / 2) < EXIT_HALF)))) {
      this.escaped = true;
      this.events.done = 'escaped';
      this.beginLeave();
    }
  }

  /**
   * Where the compass sends him is always far enough: beside the parked SUV on any side of it, or at
   * the post he was told to go back to, however far that is from the edge of the level.
   */
  private atWay(): boolean {
    const w = this.way;
    if (!w || w.door) return false;
    if (Math.hypot(this.x - w.out.x, this.y - w.out.y) < 1.2) return true;
    const c = w.car;
    return c !== null && Math.hypot(Math.max(0, Math.abs(this.x - c.x) - c.hw), Math.max(0, Math.abs(this.y - c.y) - c.hd)) < 0.7;
  }

  /** Raj's own last steps out of the level (see leave.ts); null until he reaches the way out. */
  leave: LeaveWalk | null = null;
  /**
   * Where he goes: set by the renderer when it parks the SUV. Without one he walks on out. `door`: the
   * place is outside, reached only through the doorway in the middle.
   */
  way: { out: WayOut; car: CarBox | null; door?: boolean } | null = null;
  private outFor = 0;

  /** True once Raj is out of sight, in his seat, or has come to a stop. */
  get gone(): boolean {
    return this.escaped && (!this.leave || this.outFor > 0.35);
  }

  private beginLeave(): void {
    const back = this.level.exitBack ? 1 : -1;
    const line = this.level.exitBack ? this.level.depth : 0;
    const out: WayOut = this.way?.out ?? { x: this.level.width / 2, y: line + back * 2.4, face: null, board: false };
    const car = this.way?.car ?? null;
    // Out through the middle of the doorway first, unless the SUV is parked this side of it.
    const past = (out.y - line) * back > 0;
    // (Beside a car there is no doorway: he steps off the edge of the level where he is.)
    const mid = this.level.width / 2;
    const wide = this.level.layout === 'mall' ? 1.6 : 0.55;
    const beside = car && !this.way?.door;
    const door: Point = [beside ? this.x : Math.max(mid - wide, Math.min(mid + wide, this.x)), line + back * 0.45];
    // Lined up with the opening before he goes through it, so no shoulder meets the frame.
    const inner: Point[] = beside ? [] : [[door[0], line - back * 0.4]];
    const path = past ? [...inner, door, ...routeRound(door, [out.x, out.y], car)] : routeRound([this.x, this.y], [out.x, out.y], car);
    this.swingK = this.aimK = this.dodgeT = this.reloadT = 0;
    this.outFor = 0;
    // A long way to the car he keeps running; a few steps he walks.
    const far = Math.hypot(out.x - this.x, out.y - this.y);
    this.leave = new LeaveWalk({ x: this.x, y: this.y, heading: this.facing, speed: this.moving ? PLAYER_SPEED : 0 }, path, out, PLAYER_SPEED * (far > 5 ? 1 : 0.72));
  }

  /** The level is done: Raj leaves by himself, and nothing can hurt him any more. */
  private stepOut(dt: number): void {
    const l = this.leave;
    if (!l) {
      this.moving = false;
      return;
    }
    l.update(dt);
    this.x = l.x;
    this.y = l.y;
    this.facing = l.heading;
    this.moving = l.speed > 0.15;
    if (l.stage === 'done') this.outFor += dt;
    // The dead he leaves behind keep coming, but the fight is over.
    this.invuln = 0.1;
    if (l.k === 0) this.updateZombies(dt);
  }

  private spend(amount: number): void {
    this.stamina = Math.max(0, this.stamina - amount);
    this.staminaWait = STAMINA.delay;
  }

  private swing(): void {
    const w = WEAPONS[this.weapon];
    // Out of breath: the swing still comes, but slow and weak.
    const tired = this.stamina < w.stamina;
    if (tired) this.events.tired = true;
    this.spend(w.stamina);
    const counter = !tired && (this.dodgeT > 0 || this.sinceDodge < STAMINA.counterWindow);
    if (counter) this.sinceDodge = 9;
    this.swingCd = w.cooldown * (tired ? STAMINA.tiredCooldown : 1);
    this.swingK = 1;
    this.events.swing = true;
    let landed = false;
    // Heard all round, unless all it did was put down one that never saw him.
    let loud = false;
    // Turn toward the nearest zombie in reach, so taps on a phone still connect.
    let best: Zombie | null = null;
    let bestD = w.reach + 0.8;
    for (const z of this.zombies) {
      if (!z.active || z.down > 0) continue;
      const d = Math.hypot(z.x - this.x, z.y - this.y) - ZOMBIES[z.type].radius;
      if (d < bestD) {
        bestD = d;
        best = z;
      }
    }
    if (best) this.facing = Math.atan2(best.y - this.y, best.x - this.x);
    else if (this.aim !== null && !this.moving) this.facing = this.aim;
    for (const z of this.zombies) {
      if (!z.active || z.down > 0) continue;
      const def = ZOMBIES[z.type];
      const dx = z.x - this.x;
      const dy = z.y - this.y;
      const d = Math.hypot(dx, dy);
      if (d - def.radius > w.reach) continue;
      let da = Math.atan2(dy, dx) - this.facing;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) > w.arc / 2 && d > def.radius + PLAYER_R + 0.1) continue;
      // Chain bonus for the machete: every third quick hit is a heavy cut.
      if (!landed) {
        this.chain = this.sinceHit < STAMINA.comboGap ? this.chain + 1 : 1;
        this.sinceHit = 0;
        landed = true;
      }
      const comboHit = w.combo > 0 && this.chain % w.combo === 0;
      let dmg = w.damage + (comboHit ? w.comboBonus : 0);
      if (counter) dmg *= 2;
      if (tired) dmg = Math.max(1, Math.floor(dmg / 2));
      // It never saw him coming; or it has a guard up, or a thick hide.
      dmg = this.pack.takes(z, dmg, this.x, this.y);
      this.tasks.rouse(z);
      if (counter) this.events.counter = true;
      if (comboHit) this.events.combo = true;
      z.hp -= dmg;
      z.lunge = 0;
      z.stagger = counter ? 0.7 : 0.4;
      const kx = d > 0.01 ? dx / d : Math.cos(this.facing);
      const ky = d > 0.01 ? dy / d : Math.sin(this.facing);
      // The same distance as before, covered over about a fifth of a second.
      const push = def.knock * w.knock * (counter ? 1.4 : 1) * KNOCK_DAMP;
      z.kx = kx * push;
      z.ky = ky * push;
      if (this.pack.blow !== 'silent' || z.hp > 0) loud = true;
      this.pack.took(z);
      this.events.hits++;
      this.events.hitX = z.x;
      this.events.hitY = z.y;
      if (z.hp <= 0) {
        z.down = 0.0001;
        z.fall = kx >= 0 ? 1 : -1;
        this.kills++;
        this.events.kills++;
        this.pack.fell(z);
      }
    }
    // Nobody in reach: a drum of petrol might be what he is after.
    if (!best && !landed && this.pack.light(this.x + Math.cos(this.facing) * 0.8, this.y + Math.sin(this.facing) * 0.8, w.reach * 0.7)) loud = true;
    // The fight is loud: anything close enough to hear it comes to look.
    this.noise(this.x, this.y, loud || (!landed && !this.pack.low) ? HEAR_SWING : SNEAK.quiet);
  }

  /** Starts a reload if there's room in the gun and rounds to put in it. */
  startReload(): void {
    if (!this.hasPistol || this.reloadT > 0 || this.mag >= PISTOL.mag || this.ammo <= 0) return;
    this.reloadT = PISTOL.reload;
    this.events.reload = true;
  }

  /**
   * Fires the pistol at the nearest zombie in a cone ahead (touch screens can't aim finely), or
   * straight ahead if there's none. A shot is loud: every zombie within earshot comes to look.
   */
  private shoot(): void {
    if (!this.hasPistol || this.shotCd > 0 || this.reloadT > 0) return;
    if (this.mag <= 0) {
      if (this.ammo > 0) this.startReload();
      else {
        this.events.dry = true;
        this.shotCd = 0.4;
      }
      return;
    }
    this.mag--;
    this.shotCd = PISTOL.cooldown;
    this.aimK = 1;
    // First whoever is where the player looks, then whoever is where Raj is turned.
    const target = (this.aim !== null ? this.ahead(this.aim) : null) ?? this.ahead(this.facing);
    if (!target && this.aim !== null) this.facing = this.aim;
    const e = this.events;
    e.shot = true;
    // Petrol with a few of them round it does more than one bullet.
    const drum = this.pack.mark(PISTOL.cone, PISTOL.range);
    if (drum) {
      this.facing = Math.atan2(drum.y - this.y, drum.x - this.x);
      this.pack.light(drum.x, drum.y, 0.1, true);
      e.shotX = drum.x;
      e.shotY = drum.y;
    } else if (target) {
      const dx = target.x - this.x;
      const dy = target.y - this.y;
      const d = Math.hypot(dx, dy) || 1;
      this.facing = Math.atan2(dy, dx);
      target.hp -= this.pack.takes(target, PISTOL.damage, this.x, this.y);
      this.tasks.rouse(target);
      target.lunge = 0;
      target.stagger = 0.3;
      const push = ZOMBIES[target.type].knock * PISTOL.knock * KNOCK_DAMP;
      target.kx = (dx / d) * push;
      target.ky = (dy / d) * push;
      this.pack.took(target);
      e.shotHit = true;
      e.shotX = target.x;
      e.shotY = target.y;
      e.hits++;
      e.hitX = target.x;
      e.hitY = target.y;
      if (target.hp <= 0) {
        target.down = 0.0001;
        target.fall = dx >= 0 ? 1 : -1;
        this.kills++;
        e.kills++;
        this.pack.fell(target);
      }
    } else {
      // A miss: the round goes on until it meets a wall.
      let x = this.x;
      let y = this.y;
      const cx = Math.cos(this.facing) * 0.25;
      const cy = Math.sin(this.facing) * 0.25;
      for (let i = 0; i < PISTOL.range * 4 && !this.walled(x + cx, y + cy, 0.05); i++) {
        x += cx;
        y += cy;
      }
      e.shotX = x;
      e.shotY = y;
    }
    this.noise(this.x, this.y, 14);
  }

  /** Seconds the zombies have been about (drives their surges). */
  private zClock = 0;
  private readonly spot = { x: 0, y: 0, k: 1 };

  private updateZombies(dt: number): void {
    this.zClock += dt;
    this.pack.begin(dt);
    for (const z of this.zombies) {
      if (!z.active || z.down > 0) continue;
      const def = ZOMBIES[z.type];
      if (z.kx || z.ky) {
        // Knocked back: slide in small steps, so walls stop it, slowing as it goes.
        const steps = Math.ceil((Math.hypot(z.kx ?? 0, z.ky ?? 0) * dt) / (def.radius * 0.5));
        for (let s = 0; s < steps; s++) this.slide(z, ((z.kx ?? 0) * dt) / steps, ((z.ky ?? 0) * dt) / steps, def.radius);
        const fade = Math.exp(-KNOCK_DAMP * dt);
        z.kx = (z.kx ?? 0) * fade;
        z.ky = (z.ky ?? 0) * fade;
        if (Math.hypot(z.kx, z.ky) < 0.05) z.kx = z.ky = 0;
      }
      if (z.asleep) continue;
      if (z.enter) {
        // Straight in from the landing, over the threshold.
        z.enter = Math.max(0, z.enter - dt);
        const u = 1 - Math.min(1, z.enter / BREAK_IN.walk);
        z.x = this.level.width / 2;
        z.y = this.level.depth + BREAK_IN.from + (BREAK_IN.to - BREAK_IN.from) * u;
        z.facing = -Math.PI / 2;
        continue;
      }
      const dx = this.x - z.x;
      const dy = this.y - z.y;
      const d = Math.hypot(dx, dy);
      if (z.stagger > 0) {
        z.stagger -= dt;
        continue;
      }
      const reach = def.radius + PLAYER_R + 0.35;
      if (z.lunge > 0) {
        z.lunge -= dt;
        if (z.lunge <= 0) {
          // The lunge lands only if Raj is still in reach.
          if (d < reach + 0.25 && this.invuln <= 0) this.struck(def.damage, z);
          this.pack.struckOut(z);
        }
        continue;
      }
      if (this.pack.way(z, d, dt, def)) continue;
      const sees = this.pack.sees(z, d, dt, def);
      if (d < reach && (sees || this.pack.after(z)) && this.pack.may(z)) {
        z.alert = 0;
        z.lunge = def.windup;
        z.facing = Math.atan2(dy, dx);
        this.pack.face(z);
        if (!z.seen) {
          z.seen = true;
          this.pack.found(z);
        }
        continue;
      }
      if (z.alert && z.alert > 0) {
        // Just noticed him: stands and stares a beat, turning to face him.
        z.alert -= dt;
        z.facing = Math.atan2(dy, dx);
        continue;
      }
      let vx: number;
      let vy: number;
      let sp = (this.assist ? def.speed * 0.8 : def.speed) * zombiePace(z) * zombieSurge(z, this.zClock);
      if (sees) {
        z.lastX = this.x;
        z.lastY = this.y;
        z.hunt = HUNT_TIME;
        z.search = 0;
        if (!z.seen) {
          z.seen = true;
          this.pack.found(z);
          // A runner stops for a beat and shrieks before it charges.
          if (z.type === 'runner') {
            z.stagger = 0.45;
            const e = this.events;
            e.shriek = true;
            e.shriekX = z.x;
            e.shriekY = z.y;
            continue;
          }
          // The rest stop and stare for a beat before they come (not when he's already close).
          if (d > SURROUND_AT) {
            z.alert = 0.35 + (z.variant % 3) * 0.1;
            z.facing = Math.atan2(dy, dx);
            continue;
          }
        }
      } else if (z.hunt > 0) {
        z.hunt -= dt;
        if (z.hunt <= 0 && z.seen) this.pack.lost(z);
      }
      if (this.pack.after(z) && !z.way) sp *= this.pack.heat;
      // Drawn by a bell, or called in and looking for him round the walls.
      const lead = sees ? null : this.tasks.lead(z);
      if (lead) {
        vx = lead.x;
        vy = lead.y;
        if (vx || vy) z.facing = Math.atan2(vy, vx);
      } else if (sees || z.hunt > 0) {
        // Head for Raj (or where he was), and close in from its own side of him so a crowd surrounds.
        let tx = z.lastX;
        let ty = z.lastY;
        const ring = sees && this.pack.place(z, d, this.spot);
        if (ring) {
          tx = this.spot.x;
          ty = this.spot.y;
          sp *= this.spot.k;
        } else if (sees && d < SURROUND_AT && d > reach) {
          const slot = Math.atan2(-dy, -dx) + ((z.variant % 5) - 2) * 0.32;
          tx = this.x + Math.cos(slot) * reach * 0.9;
          ty = this.y + Math.sin(slot) * reach * 0.9;
        }
        const ex = tx - z.x;
        const ey = ty - z.y;
        const el = Math.hypot(ex, ey);
        if (el < 0.3 && !sees) {
          // Got there and he's gone: look round for him, or give up if it was only a noise.
          z.hunt = 0;
          if (z.seen) this.pack.lost(z);
          vx = vy = 0;
        } else {
          // (In its place in the ring it stands, and does not take its eyes off him.)
          const near = ring ? Math.min(1, el / 0.4) : 1;
          vx = (ex / Math.max(el, 0.001)) * near;
          vy = (ey / Math.max(el, 0.001)) * near;
          z.facing = ring && d < SURROUND_AT + 1 ? Math.atan2(dy, dx) : Math.atan2(vy, vx);
          this.pack.face(z);
        }
        if (!sees) sp *= 0.8;
      } else if (this.pack.seek(z, dt, this.spot)) {
        const el = Math.hypot(this.spot.x - z.x, this.spot.y - z.y);
        vx = (this.spot.x - z.x) / Math.max(el, 0.001);
        vy = (this.spot.y - z.y) / Math.max(el, 0.001);
        z.facing = z.wanderA = Math.atan2(vy, vx);
        sp *= 0.7;
      } else if (this.pack.wary(z, dt)) {
        // Something moved over there. It stops, and stares.
        vx = vy = 0;
      } else {
        // Aimless: a few shuffling steps one way, a turn of the head, a while standing swaying,
        // then off again, drifting rather than swinging round to a new heading.
        z.wanderT -= dt;
        if (z.wanderT <= 0) {
          z.idle = !z.idle && this.rng.chance(0.4);
          z.wanderA += this.rng.range(-1.3, 1.3);
          z.wanderT = z.idle ? this.rng.range(1.5, 4) : this.rng.range(1.2, 3);
        }
        vx = Math.cos(z.wanderA);
        vy = Math.sin(z.wanderA);
        z.facing = z.wanderA;
        sp *= z.idle ? 0 : 0.35;
      }
      const ox = z.x;
      const oy = z.y;
      this.slide(z, vx * sp * dt, vy * sp * dt, def.radius);
      // Stuck on a shelf corner: try sidestepping.
      if (Math.abs(z.x - ox) + Math.abs(z.y - oy) < Math.hypot(vx, vy) * sp * dt * 0.2) {
        const side = z.variant % 2 ? 1 : -1;
        this.slide(z, -vy * side * sp * dt, vx * side * sp * dt, def.radius);
      }
    }
    // Keep zombies from stacking on each other.
    for (let i = 0; i < this.zombies.length; i++) {
      const a = this.zombies[i]!;
      if (!a.active || a.down > 0) continue;
      for (let j = i + 1; j < this.zombies.length; j++) {
        const b = this.zombies[j]!;
        if (!b.active || b.down > 0) continue;
        const min = ZOMBIES[a.type].radius + ZOMBIES[b.type].radius;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.001 && d < min) {
          const push = (min - d) / 2;
          this.slide(a, (-dx / d) * push, (-dy / d) * push, ZOMBIES[a.type].radius);
          this.slide(b, (dx / d) * push, (dy / d) * push, ZOMBIES[b.type].radius);
        }
      }
    }
  }

  /** A loud sound at (x, y): zombies within `range` that aren't already chasing go to look. */
  noise(x: number, y: number, range: number): void {
    for (const z of this.zombies) {
      if (!z.active || z.down > 0 || z.hp < 0) continue;
      const d = Math.hypot(z.x - x, z.y - y);
      // The blind one has the ears of two.
      if (z.way === 'ears') {
        this.pack.hears(z, x, y, range * 1.4);
        continue;
      }
      if (d > range) continue;
      if (z.asleep) {
        // A sleeper takes more waking.
        if (d < range * 0.7) this.tasks.rouse(z);
        continue;
      }
      z.lastX = x;
      z.lastY = y;
      z.hunt = Math.max(z.hunt, HUNT_TIME);
    }
  }

  /** True if nothing solid stands on the straight line between two points (walls, shelves, cars). */
  clearLine(x0: number, y0: number, x1: number, y1: number): boolean {
    // (Never quite nothing, so that a line straight along or across divides cleanly.)
    const dx = x1 - x0 || 1e-9;
    const dy = y1 - y0 || 1e-9;
    for (const s of this.shelves) {
      // Low things (counters, sandbags, medians, beds, tables) don't hide anyone.
      if (LOW_KINDS.has(s.kind)) continue;
      const ax = (s.x - x0 - s.hw) / dx;
      const bx = (s.x - x0 + s.hw) / dx;
      const ay = (s.y - y0 - s.hh) / dy;
      const by = (s.y - y0 + s.hh) / dy;
      // How far along the line enters it, and how far along it leaves, going by each axis in turn.
      const from = Math.max(0, Math.min(ax, bx), Math.min(ay, by));
      const to = Math.min(1, Math.max(ax, bx), Math.max(ay, by));
      if (to - from > 1e-6) return false;
    }
    return true;
  }

  private hurt(damage: number): void {
    this.hp = this.assist ? Math.max(1, this.hp - damage) : this.hp - damage;
    this.hurtFrom = this.lastHitBy;
    this.tasks.letGo();
    this.invuln = HURT_INVULN;
    this.events.hurt = true;
    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
      this.events.done = 'down';
    }
  }

  private updateCrates(dt: number): void {
    for (const c of this.crates) {
      if (!c.active) continue;
      const near = Math.hypot(c.x - this.x, c.y - this.y) < 1.15;
      c.search = near ? c.search + dt / SEARCH_TIME : Math.max(0, c.search - dt);
      if (c.search < 1) continue;
      c.active = false;
      this.collect(c);
    }
  }

  /** What was in a box is Raj's: he found it himself, or Sheru brought it to him (`at`). */
  collect(c: Crate, at: { x: number; y: number } = c): void {
    // There is always a bolt or a stone to be had among it.
    this.pack.stones = Math.min(STONE.most, this.pack.stones + 1);
    const e = this.events;
    e.loot = c.kind;
    e.lootAmount = c.amount;
    e.lootX = at.x;
    e.lootY = at.y;
    if (c.kind === 'scrap') this.scrap += c.amount;
    else if (c.kind === 'med') this.hp = Math.min(MAX_HP, this.hp + 35);
    else if (c.kind === 'clue') this.clues++;
    else if (c.kind === 'pistol') {
      this.hasPistol = true;
      this.mag = PISTOL.mag;
    } else if (c.kind === 'ammo') this.ammo += c.amount;
    else this.found++;
  }

  /**
   * Sheru has zombie `i` by the leg and hangs on for `hold` seconds. The lighter ones are hurt by it and
   * may go down; one with a guard up has to drop it.
   */
  dogBite(i: number, fromX: number, fromY: number, hold: number, power = 1): void {
    const z = this.zombies[i];
    if (!z || !z.active || z.down > 0 || z.enter) return;
    this.interfere(i, fromX, fromY, hold, power > 1 ? 1.1 : 0.15);
    this.pack.grabbed(z, hold);
    if (power <= 1 && (z.way || z.type === 'brute')) return;
    this.tasks.rouse(z);
    z.hp -= power;
    const e = this.events;
    e.hitX = z.x;
    e.hitY = z.y;
    if (z.hp <= 0 || power > 1) {
      e.hits++;
      e.dogHits++;
    }
    if (z.hp > 0) return;
    z.down = 0.0001;
    z.fall = z.x >= fromX ? 1 : -1;
    this.kills++;
    e.kills++;
    e.dogKills++;
    this.pack.fell(z);
  }

  /** The ring of light as it leaves him: everything dead within `range` is thrown back and reels for `reel` seconds. */
  dazzle(x: number, y: number, range: number, reel: number, push = 1.6): void {
    this.zombies.forEach((z, i) => {
      const d = Math.hypot(z.x - x, z.y - y);
      if (!z.active || z.down > 0 || z.asleep || z.by || d > range) return;
      this.interfere(i, x, y, reel, push * (1 - (0.6 * d) / range));
      this.pack.grabbed(z, reel);
    });
  }

  /** Raj's wounds close a little. */
  mend(hp: number): void {
    if (this.alive) this.hp = Math.min(MAX_HP, this.hp + hp);
  }
}
