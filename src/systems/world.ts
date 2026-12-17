import { BALANCE as B } from '../data/balance';
import { ObstacleKind, OBSTACLES, POTHOLE_KINDS, POTHOLES_ONLY, ZOMBIE_KINDS, type ObstacleMix } from '../data/obstacles';
import type { AbilityKind, VehicleDef } from '../data/vehicles';
import { Rng } from '../core/rng';
import { boxesOverlap, laneCenter, obstacleHalfH, obstacleHalfW } from './collision';
import { rowIntervalAt, speedAt } from './difficulty';
import { nextMilestone } from './scoring';
import { createRow, Spawner } from './spawner';
import { districtAt, FARE, FORK, GHOST_STEP, type ForkSide } from './freeRun';
import { addNoise, breakPart, CLING, clingDrag, directorMul, fadeNoise, moraleCharge, NOISE, PART_FX, zombieMul, type Part } from './roadTrip';

export interface Obstacle {
  active: boolean;
  kind: ObstacleKind;
  /** Centre across the road, metres from the left road edge. */
  x: number;
  /** Centre along the road, metres from the start. */
  y: number;
  variant: number;
  hit: boolean;
  /** True once the player has driven past it (near miss already checked). */
  passed: boolean;
  /** Speed as a fraction of the player's speed (see ObstacleDef.motion). */
  motion: number;
  /** Zombies: seconds since knocked down (0 = still standing). */
  down: number;
  /** Zombies: which way it fell (-1 left, 1 right). */
  fall: number;
  /** Zombies: where the blow landed across the body (-1 hit on its left edge … 1 its right), which
   * sets how far it is thrown sideways and how it spins. */
  push?: number;
  /** Zombies: how hard it was hit, from the speed at the moment of impact (about 0.6 to 1.8). */
  force?: number;
  /** Moved off the road by an ability: 1 shoved aside, 2 scurried off at a horn blast. */
  cleared: 0 | 1 | 2;
}

export interface Coin {
  active: boolean;
  x: number;
  y: number;
  /** A fuel can instead of a coin (Story Mode). */
  fuel: boolean;
  /** A power-up instead of a coin (Free Run). */
  power: PowerKind | null;
  /** A taxi fare waving at the kerb (1), or the fare's drop-off across the road (2). */
  fare?: 0 | 1 | 2;
  /** Word hunt: a floating letter to collect. */
  letter?: string;
}

/**
 * Free Run power-ups. Magnet pulls coins in, shield takes one hit, double pays two coins for one,
 * nitro is a burst of speed that smashes through anything, and a chest is a pile of coins.
 */
export type PowerKind = 'magnet' | 'shield' | 'double' | 'nitro' | 'chest';
export const POWER_TIME: Record<'magnet' | 'double' | 'nitro', number> = { magnet: 9, double: 10, nitro: 4 };
/** Coins in a chest. */
export const CHEST_COINS = 30;

/** Story Mode rules. Free Run uses none of them. */
export interface RunRules {
  /** Fuel runs down with distance; empty tank ends the run. */
  fuel: boolean;
  /** Ram bar level 0..3. */
  ram: number;
  /** Roof gun level 0..3 (0 = none). */
  gun: number;
  /** Extra tank size, 1 = standard. */
  tank: number;
  /** Braking speed factor relative to the normal brake (lower brakes harder). */
  brake?: number;
  /** Extra pickup reach for scrap and fuel cans, metres. */
  magnet?: number;
  /** The run ends well when the distance reaches this (a campaign leg), metres. */
  goal?: number;
  /** Tank level at the start, 0..1. */
  startFuel?: number;
  /** Power-ups appear on the road (Free Run). */
  powerups?: boolean;
  /** Road grip, 1 dry; lower stretches lane changes (wet or snowy cities). */
  grip?: number;
  /** Free Run: the city whose named districts the run passes through. */
  city?: string;
  /** Free Run: the road forks now and then into a market lane or a flyover. */
  forks?: boolean;
  /** Free Run: autos and cabs can pick up fares. */
  fares?: boolean;
  /** Free Run: today's word hunt letter to hide somewhere on this run. */
  letter?: string;
  /** A city's road event, repeating along the run. */
  event?: { kind: ObstacleKind; every: number; len: number; text: string };
  /** Story road trip: noise, the pacing director, clingers and part damage. */
  road?: boolean;
  /** Parts already broken when the drive starts. */
  parts?: Part[];
  /** Noise at the start (after a loud stop). */
  noise?: number;
  /** Family morale 0..100: changes how fast the ability charges. */
  morale?: number;
  /** Story assist: the SUV keeps its last dent and its last drop of fuel, so a drive can't be lost. */
  assist?: boolean;
}

/** Ride abilities: how long each lasts, and how the bar fills. */
export const ABILITY = {
  time: { jugaad: 1.6, wheelie: 1.2, shove: 2.4, horn: 0.6 } as Record<AbilityKind, number>,
  /** Metres of driving that fill the bar. */
  fillMetres: 320,
  /** Each near miss tops it up by this much. */
  nearMiss: 0.06,
  /** The bar starts a run this full. */
  start: 0.5,
  /** How far ahead a horn blast reaches, metres. */
  hornRange: 38,
};

/** What a horn blast sends off the road. */
const HORN_KINDS: ReadonlySet<ObstacleKind> = new Set([ObstacleKind.Jaywalker, ObstacleKind.Cow, ObstacleKind.Cyclist, ObstacleKind.Biker, ObstacleKind.DeliveryBike, ObstacleKind.Handcart]);
/** What a shove barges aside. */
const SHOVE_KINDS: ReadonlySet<ObstacleKind> = new Set([
  ObstacleKind.StoppedCar, ObstacleKind.Wreck, ObstacleKind.Handcart, ObstacleKind.Barricade, ObstacleKind.Roadworks,
  ObstacleKind.Taxi, ObstacleKind.YellowCab, ObstacleKind.BlackCab, ObstacleKind.Cow,
]);
/** Light clutter a heavy ride ploughs through. */
const PLOUGH_KINDS: ReadonlySet<ObstacleKind> = new Set([ObstacleKind.Handcart, ObstacleKind.Barricade, ObstacleKind.Roadworks]);
/** What passes under a wheelie. */
const WHEELIE_KINDS: ReadonlySet<ObstacleKind> = new Set([...POTHOLE_KINDS, ObstacleKind.SteamVent, ObstacleKind.SpeedBreaker]);

export const FREE_RULES: RunRules = { fuel: false, ram: 0, gun: 0, tank: 1, powerups: true };

/** Coins sit 2.2 m apart in a trail. */
const COIN_GAP = 2.2;
const COIN_POOL = 40;
/** Metres behind the ride an obstacle is kept before it is recycled. */
export const BEHIND_KEEP = 20;
const COIN_R = 0.45;

/** Things that happened during the last update, for sound and effects. Cleared by the reader. */
export interface WorldEvents {
  hit: boolean;
  crash: boolean;
  laneChange: number;
  hitX: number;
  hitY: number;
  /** Side the hit came from: -1 left, 1 right, 0 head-on. */
  hitFrom: number;
  /** Near miss this step: 0 = none, otherwise the new combo count. */
  nearMiss: number;
  nearMissPoints: number;
  nearMissX: number;
  nearMissY: number;
  /** Milestone distance reached this step, or 0. */
  milestone: number;
  /** Coins picked up this step. */
  coins: number;
  /** Drove over a speed breaker this step. */
  bump: boolean;
  /** Zombies knocked down by ramming this step. */
  rams: number;
  ramX: number;
  /** Where the last ram struck across the nose: -1 the left corner, 0 dead centre, +1 the right. */
  ramOff: number;
  ramY: number;
  /** Roof gun fired this step at (shotX, shotY). */
  shot: boolean;
  shotX: number;
  shotY: number;
  /** Picked up a fuel can this step. */
  fuel: boolean;
  /** Reached the end of a campaign leg this step. */
  arrived: boolean;
  /** Power-up picked up this step, and the shield breaking. */
  power: PowerKind | null;
  shieldPop: boolean;
  /** A city road event started this step: its message. */
  cityEvent: string | null;
  /** The ride's ability went off this step. */
  ability: AbilityKind | null;
  /** The ability bar just filled. */
  abilityReady: boolean;
  /** Jugaad turned a knock into a scrape, and things shoved, ploughed or scattered this step. */
  scrape: boolean;
  shoved: number;
  ploughed: number;
  scattered: number;
  /** Entered a named district this step. */
  district: string | null;
  /** A fork is coming up, or the road just split (which way the player went). */
  forkAhead: boolean;
  fork: ForkSide | null;
  forkEnd: boolean;
  /** Fares: picked one up, dropped one off (coins paid), or ran out of time. */
  farePicked: boolean;
  farePaid: number;
  fareLost: boolean;
  /** Picked up the word hunt letter this step. */
  letter: string | null;
  /** A zombie grabbed on; zombies scraped or shaken off; a part that broke. */
  clung: boolean;
  unclung: number;
  partBroken: Part | null;
}

export type EndReason = 'wreck' | 'fuel' | 'arrived';

/** All game logic for a run. No DOM or drawing, so it can be unit tested. */
/** Wrecks and parked cars a zombie hanging on can be scraped off against. */
const SCRAPE_KINDS = new Set<ObstacleKind>([ObstacleKind.Wreck, ObstacleKind.StoppedCar, ObstacleKind.Barricade]);

export class World {
  readonly obstacles: Obstacle[] = [];
  readonly events: WorldEvents = {
    hit: false, crash: false, laneChange: 0, hitX: 0, hitY: 0, hitFrom: 0,
    nearMiss: 0, nearMissPoints: 0, nearMissX: 0, nearMissY: 0, milestone: 0, coins: 0, bump: false,
    rams: 0, ramX: 0, ramOff: 0, ramY: 0, shot: false, shotX: 0, shotY: 0, fuel: false, arrived: false, power: null, shieldPop: false, cityEvent: null,
    ability: null, abilityReady: false, scrape: false, shoved: 0, ploughed: 0, scattered: 0,
    district: null, forkAhead: false, fork: null, forkEnd: false, farePicked: false, farePaid: 0, fareLost: false, letter: null,
    clung: false, unclung: 0, partBroken: null,
  };
  rules: RunRules = FREE_RULES;
  /** Tank level 0..1 (Story Mode). */
  fuel = 1;
  /** Bumper wear toward the next dent, 0..1. */
  ramWear = 0;
  /** Zombies knocked down this run. */
  kills = 0;
  endReason: EndReason = 'wreck';
  private gunT = 0;
  readonly coins: Coin[] = [];
  /** Coins earned this run (pickups times the vehicle's coin bonus). */
  coinCount = 0;
  private coinRaw = 0;

  t = 0;
  /** Distance travelled; the player's centre is at this y. */
  dist = 0;
  prevDist = 0;
  speed: number = B.startSpeed;
  lanePos: number = B.startLane;
  prevLanePos: number = B.startLane;
  targetLane: number = B.startLane;
  dents = 0;
  invuln = 0;
  alive = true;
  /** Seconds since the final crash. */
  crashT = 0;
  bonus = 0;
  combo = 0;
  comboTimer = 0;
  nearMisses = 0;
  bestCombo = 0;
  /** Metres of road the camera shows ahead of the player. The 3D view sees further than the 2D one. */
  viewAhead: number = B.visibleMeters - B.playerOffset;

  private speedMul = 1;
  /** Set by the player: -1 brake, 0 cruise, +1 accelerate. */
  throttle = 0;
  /** Current throttle multiplier, easing toward the target. */
  throttleMul = 1;
  private boostAcc = 0;
  private nextRowY = 0;
  private nextMilestoneAt = 0;
  private readonly row = createRow();
  private lastRowY = 0;
  private lastRowMask = 0;
  private readonly rng: Rng;
  private spawner: Spawner;
  private readonly coinRng = new Rng(1);
  laneCount: number;
  vehicle: VehicleDef;
  /** Chance that the gap between two rows gets a coin trail. */
  coinRate = 0.45;
  /** Seconds left of a coin rush: every safe gap gets a trail (a spilled supply truck, a power-up). */
  rushT = 0;
  /** Seconds left on each timed power-up, the shield, and the power-ups picked up this run. */
  powerT = { magnet: 0, double: 0, nitro: 0 };
  shield = false;
  powersTaken = 0;
  /** Distance driven before the first dent, or -1 while there has been none. */
  firstDentAt = -1;
  /** Metres until the next power-up may appear. */
  private nextPowerAt = 0;
  /** Ability bar 0..1, and seconds left while it is going. */
  charge = ABILITY.start;
  abilityT = 0;
  abilitiesUsed = 0;
  /** The district the run is in (-1 before the first step). */
  districtIndex = -1;
  /** The side of a fork the player took, while the road is split. */
  fork: ForkSide | null = null;
  private forkAt = Infinity;
  private forkEndAt = 0;
  private forkWarned = false;
  /** The fare on board: where the drop-off is and seconds left on the meter. */
  fare: { dropY: number; timeLeft: number; time: number } | null = null;
  faresDone = 0;
  private nextFareAt = Infinity;
  /** Where the word hunt letter appears (Infinity once placed or when there is none). */
  private letterAt = Infinity;
  /** Lane position every GHOST_STEP metres of this run, for the ghost of a best run. */
  readonly track: number[] = [];
  /** Story road trip: noise 0..1, zombies hanging on, broken parts, metres since the last dent. */
  noise = 0;
  clingers = 0;
  parts: Part[] = [];
  private clawT = 0;
  private edgeT = 0;
  private lastDentAt = 0;
  private readonly roadRng = new Rng(7);

  constructor(vehicle: VehicleDef, seed: number, laneCount: number = B.laneCount, mix: ObstacleMix = POTHOLES_ONLY) {
    this.vehicle = vehicle;
    this.laneCount = laneCount;
    for (let i = 0; i < B.obstaclePool; i++) {
      this.obstacles.push({ active: false, kind: ObstacleKind.SmallPothole, x: 0, y: 0, variant: 0, hit: false, passed: false, motion: 0, down: 0, fall: 1, cleared: 0 });
    }
    for (let i = 0; i < COIN_POOL; i++) this.coins.push({ active: false, x: 0, y: 0, fuel: false, power: null, fare: 0 });
    this.rng = new Rng(seed);
    this.spawner = new Spawner(this.rng, laneCount, vehicle.width, vehicle.laneChangeTime, mix);
    this.reset(seed);
  }

  /** Switches map rules (lanes and obstacles) and vehicle. Takes effect from the next reset. */
  configure(vehicle: VehicleDef, laneCount: number, mix: ObstacleMix, rules: RunRules = FREE_RULES): void {
    this.rules = rules;
    this.vehicle = vehicle;
    this.laneCount = laneCount;
    this.spawner = new Spawner(this.rng, laneCount, vehicle.width, this.laneTime, mix);
  }

  /** Seconds for one lane change on this road: slower when grip is low. */
  get laneTime(): number {
    const flat = this.parts.includes('tyre') ? PART_FX.tyreSteer : 1;
    if (this.vehicle.allWeather) return this.vehicle.laneChangeTime * flat;
    return (this.vehicle.laneChangeTime / Math.max(0.5, this.rules.grip ?? 1)) * flat;
  }

  /** Metres at which the next city road event starts, and the current one ends. */
  private nextEventAt = Infinity;
  private eventEndAt = 0;

  /** Road width in metres. */
  get roadWidth(): number {
    return this.laneCount * B.laneWidth;
  }

  /** Distance plus near-miss bonus. */
  get score(): number {
    return Math.floor(this.dist) + this.bonus;
  }

  /** Starts a coin rush for `sec` seconds. */
  rush(sec: number): void {
    this.rushT = Math.max(this.rushT, sec);
  }

  reset(seed: number): void {
    this.rushT = 0;
    this.powerT = { magnet: 0, double: 0, nitro: 0 };
    this.shield = false;
    this.powersTaken = 0;
    this.firstDentAt = -1;
    this.nextPowerAt = 180;
    this.charge = ABILITY.start;
    this.abilityT = 0;
    this.abilitiesUsed = 0;
    this.districtIndex = -1;
    this.fork = null;
    this.forkAt = this.rules.forks ? FORK.first : Infinity;
    this.forkEndAt = 0;
    this.forkWarned = false;
    this.fare = null;
    this.faresDone = 0;
    this.nextFareAt = this.rules.fares && FARE.rides.includes(this.vehicle.id) ? 220 : Infinity;
    this.track.length = 0;
    this.letterAt = this.rules.letter ? this.coinRng.range(350, 900) : Infinity;
    this.noise = this.rules.noise ?? 0;
    this.clingers = 0;
    this.parts = [...(this.rules.parts ?? [])];
    this.clawT = 0;
    this.edgeT = 0;
    this.lastDentAt = 0;
    this.roadRng.reset(seed ^ 0x2545f491);
    this.spawner.specialMul = 1;
    this.runCoinMul = 1;
    this.rng.reset(seed);
    this.coinRng.reset(seed ^ 0x5bd1e995);
    for (const o of this.obstacles) o.active = false;
    for (const c of this.coins) c.active = false;
    this.coinCount = 0;
    this.coinRaw = 0;
    this.t = 0;
    this.dist = this.prevDist = 0;
    this.speed = B.startSpeed * this.vehicle.speedMul;
    this.speedMul = 1;
    this.throttle = 0;
    this.throttleMul = 1;
    this.boostAcc = 0;
    const start = Math.min(B.startLane, this.laneCount - 1);
    this.lanePos = this.prevLanePos = this.targetLane = start;
    this.spawner.reset(start);
    this.dents = this.vehicle.dents;
    this.invuln = 0;
    this.alive = true;
    this.crashT = 0;
    this.bonus = this.combo = this.comboTimer = this.nearMisses = this.bestCombo = 0;
    this.fuel = Math.max(0.05, Math.min(1, this.rules.startFuel ?? 1));
    this.ramWear = 0;
    this.kills = 0;
    this.gunT = 1.5;
    this.endReason = 'wreck';
    this.nextRowY = B.startSpeed * B.firstRowDelay + this.spawnAhead();
    this.lastRowY = this.nextRowY - 12;
    this.lastRowMask = 1 << start;
    this.nextMilestoneAt = nextMilestone(0);
    this.nextEventAt = this.rules.event ? this.rules.event.every : Infinity;
    this.spawner.surge = null;
    this.clearEvents();
  }

  clearEvents(): void {
    const e = this.events;
    e.hit = e.crash = false;
    e.laneChange = e.nearMiss = e.nearMissPoints = e.milestone = e.coins = 0;
    e.bump = e.shot = e.fuel = e.arrived = e.shieldPop = false;
    e.power = null;
    e.cityEvent = null;
    e.rams = 0;
    e.ability = null;
    e.abilityReady = e.scrape = false;
    e.shoved = e.ploughed = e.scattered = 0;
    e.district = null;
    e.fork = null;
    e.forkAhead = e.forkEnd = e.farePicked = e.fareLost = false;
    e.farePaid = 0;
    e.letter = null;
    e.clung = false;
    e.unclung = 0;
    e.partBroken = null;
  }

  /** Metres ahead of the player where new rows appear (just off the top of the screen). */
  spawnAhead(): number {
    return this.viewAhead + 4;
  }

  steer(dir: -1 | 1): void {
    if (!this.alive) return;
    const next = Math.min(this.laneCount - 1, Math.max(0, this.targetLane + dir));
    if (next !== this.targetLane) {
      this.targetLane = next;
      this.events.laneChange = dir;
    }
  }

  /** Coin trail chance multiplier from the district and the fork. */
  private runCoinMul = 1;

  /** Districts, forks, fares and the ghost track, once per step. */
  private runFree(dt: number): void {
    const r = this.rules;
    while (this.track.length * GHOST_STEP <= this.dist && this.track.length < 3000) this.track.push(this.lanePos);
    let busy = 1;
    let coins = 1;
    if (r.city) {
      const d = districtAt(r.city, this.dist);
      if (d) {
        if (d.index !== this.districtIndex) {
          this.districtIndex = d.index;
          this.events.district = d.district.name;
        }
        busy = d.district.busy;
        coins = d.district.coins;
      }
    }
    if (r.forks) {
      if (!this.forkWarned && this.dist >= this.forkAt - FORK.warn) {
        this.forkWarned = true;
        this.events.forkAhead = true;
      }
      if (this.fork === null && this.dist >= this.forkAt) {
        // Left half of the road takes the market lane, right half the flyover.
        this.fork = this.lanePos < (this.laneCount - 1) / 2 ? 'market' : 'flyover';
        this.forkEndAt = this.forkAt + FORK.len;
        this.forkAt += FORK.every;
        this.forkWarned = false;
        this.events.fork = this.fork;
      } else if (this.fork !== null && this.dist >= this.forkEndAt) {
        this.fork = null;
        this.events.forkEnd = true;
      }
      if (this.fork) {
        busy *= FORK[this.fork].busy;
        coins *= FORK[this.fork].coins;
      }
    }
    this.spawner.specialMul = busy;
    this.runCoinMul = coins;
    if (this.fare) {
      this.fare.timeLeft -= dt;
      this.fare.time += dt;
      if (this.dist >= this.fare.dropY) {
        const pay = FARE.pay + Math.floor(Math.max(0, this.fare.timeLeft) * FARE.perSecond);
        this.coinRaw += pay;
        this.coinCount = Math.floor(this.coinRaw * this.vehicle.coinMul);
        this.events.farePaid = pay;
        this.faresDone++;
        this.endFare();
      } else if (this.fare.timeLeft <= 0) {
        this.events.fareLost = true;
        this.endFare();
      }
    }
  }

  private endFare(): void {
    this.fare = null;
    for (const c of this.coins) if (c.active && c.fare === 2) c.active = false;
    this.nextFareAt = this.dist + this.coinRng.range(FARE.gap[0], FARE.gap[1]);
  }

  private startFare(): void {
    const trip = this.coinRng.range(FARE.trip[0], FARE.trip[1]);
    const dropY = this.dist + trip;
    this.fare = { dropY, timeLeft: trip * FARE.secPerMetre + 4, time: 0 };
    this.events.farePicked = true;
    this.nextFareAt = Infinity;
    const c = this.coins.find((k) => !k.active);
    if (c) Object.assign(c, { active: true, x: this.roadWidth / 2, y: dropY, fuel: false, power: null, fare: 2, letter: undefined });
  }

  /** The ride's ability, if the bar is full. Returns true when it went off. */
  useAbility(): boolean {
    if (!this.alive || this.charge < 1 || this.abilityT > 0) return false;
    const k = this.vehicle.ability;
    this.charge = 0;
    this.abilityT = ABILITY.time[k];
    this.abilitiesUsed++;
    this.events.ability = k;
    if (k === 'horn') this.hornBlast();
    if (this.rules.road) {
      this.noise = addNoise(this.noise, k === 'horn' ? NOISE.horn : NOISE.shove);
      // A shove throws everyone hanging on into the road.
      if (k === 'shove' && this.clingers > 0) this.unclingAll();
    }
    return true;
  }

  /** The ability going right now, or null. */
  get activeAbility(): AbilityKind | null {
    return this.abilityT > 0 ? this.vehicle.ability : null;
  }

  /** People, cows, cyclists and carts ahead scurry off the road. */
  private hornBlast(): void {
    const range = ABILITY.hornRange;
    for (const o of this.obstacles) {
      if (!o.active || o.hit || o.passed || !HORN_KINDS.has(o.kind)) continue;
      const ahead = o.y - this.dist;
      if (ahead < 0 || ahead > range) continue;
      this.clear(o, 2);
      this.events.scattered++;
    }
  }

  /** Takes an obstacle out of play, to be drawn moving off the road. */
  private clear(o: Obstacle, how: 1 | 2): void {
    o.hit = true;
    o.passed = true;
    o.cleared = how;
  }

  /** Slow scroll behind the title screen and countdown. */
  attract(dt: number, speed = 5): void {
    this.prevDist = this.dist;
    this.prevLanePos = this.lanePos;
    this.dist += speed * dt;
  }

  update(dt: number): void {
    this.prevDist = this.dist;
    this.prevLanePos = this.lanePos;
    if (!this.alive) {
      // Skid to a stop after the crash.
      this.crashT += dt;
      this.speed = Math.max(0, this.speed - B.crashDecel * dt);
      this.dist += this.speed * dt;
      this.moveTraffic(dt);
      return;
    }

    this.t += dt;
    if (this.rushT > 0) this.rushT -= dt;
    if (this.speedMul < 1) this.speedMul = Math.min(1, this.speedMul + ((1 - B.hitSlowdown) * dt) / B.hitRecoverTime);
    const base = speedAt(this.t) * this.vehicle.speedMul;
    // Analog: a half-pressed trigger gives half the boost or half the braking.
    const th = Math.max(-1, Math.min(1, this.throttle));
    const want = th > 0 ? 1 + (B.boostMul - 1) * th : th < 0 ? 1 + (B.brakeMul * (this.rules.brake ?? 1) - 1) * -th : 1;
    const dm = B.throttleRate * dt;
    this.throttleMul += Math.max(-dm * 1.6, Math.min(dm, want - this.throttleMul));
    for (const k of ['magnet', 'double', 'nitro'] as const) if (this.powerT[k] > 0) this.powerT[k] = Math.max(0, this.powerT[k] - dt);
    this.speed = base * this.speedMul * this.throttleMul * (this.powerT.nitro > 0 ? 1.35 : 1) * (this.fork ? FORK[this.fork].speed : 1) * clingDrag(this.clingers);
    this.dist += this.speed * dt;
    this.runFree(dt);
    if (this.abilityT > 0) this.abilityT = Math.max(0, this.abilityT - dt);
    else if (this.charge < 1) {
      this.charge = Math.min(1, this.charge + (this.speed * dt * this.vehicle.chargeMul * moraleCharge(this.rules.morale ?? 60)) / ABILITY.fillMetres);
      if (this.charge >= 1) this.events.abilityReady = true;
    }
    if (this.rules.goal && this.dist >= this.rules.goal) {
      // Made it to the end of the leg: brake to a stop.
      this.alive = false;
      this.endReason = 'arrived';
      this.events.arrived = true;
      return;
    }
    if (this.rules.fuel) {
      this.fuel -= ((this.speed * dt) / (B.fuelRange * this.rules.tank)) * (this.parts.includes('radiator') ? PART_FX.radiatorFuel : 1);
      if (this.rules.assist) this.fuel = Math.max(0.04, this.fuel);
      if (this.fuel <= 0) {
        // Out of fuel: coast to a stop.
        this.fuel = 0;
        this.alive = false;
        this.endReason = 'fuel';
        this.events.crash = true;
        return;
      }
    }
    if (this.throttleMul > 1.01) {
      this.boostAcc += this.speed * dt * B.boostPoints * ((this.throttleMul - 1) / (B.boostMul - 1));
      const whole = Math.floor(this.boostAcc);
      this.bonus += whole;
      this.boostAcc -= whole;
    }
    if (this.invuln > 0) this.invuln -= dt;
    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    const ev = this.rules.event;
    if (ev && this.dist >= this.nextEventAt) {
      this.spawner.surge = ev.kind;
      this.eventEndAt = this.dist + ev.len;
      this.nextEventAt += ev.every;
      this.events.cityEvent = ev.text;
    } else if (this.spawner.surge !== null && this.dist >= this.eventEndAt) this.spawner.surge = null;
    if (this.dist >= this.nextMilestoneAt) {
      this.events.milestone = this.nextMilestoneAt;
      this.nextMilestoneAt = nextMilestone(this.nextMilestoneAt);
    }

    if (this.rules.road) this.roadTrip(dt);

    // Steering: move toward the target lane at a fixed rate.
    const step = dt / this.laneTime;
    const d = this.targetLane - this.lanePos;
    this.lanePos = Math.abs(d) <= step ? this.targetLane : this.lanePos + Math.sign(d) * step;

    this.moveTraffic(dt);

    // Spawn rows ahead, spaced by time at the current base speed.
    while (this.nextRowY < this.dist + this.spawnAhead()) {
      const interval = rowIntervalAt(this.t);
      const ahead = this.nextRowY - this.dist;
      // Clear road for the last stretch of a leg.
      if (this.rules.goal && this.nextRowY > this.rules.goal - 25) {
        this.nextRowY += interval * base;
        continue;
      }
      this.spawner.next(this.row, this.t, base, interval, ahead);
      for (let k = 0; k < this.row.count; k++) {
        const o = this.take();
        if (!o) break;
        o.kind = this.row.kind[k]!;
        o.motion = OBSTACLES[o.kind].motion;
        o.x = this.row.x[k]!;
        o.y = this.nextRowY + this.row.dy[k]!;
        // Oncoming traffic starts further up the road and meets the player at the row.
        if (o.motion < 0) o.y += -o.motion * ahead;
        o.variant = this.row.variant[k]!;
        o.hit = false;
        o.passed = false;
        o.down = 0;
        o.fall = 1;
        o.push = 0;
        o.force = 1;
        o.cleared = 0;
      }
      this.layCoins(this.lastRowY, this.nextRowY, this.lastRowMask & this.row.freeMask & ~this.row.blockedMask);
      this.lastRowY = this.nextRowY;
      this.lastRowMask = this.row.freeMask & ~this.row.blockedMask;
      this.nextRowY += interval * base;
    }

    // Recycle obstacles behind the player, check hits and near misses.
    const px = laneCenter(this.lanePos);
    const phw = (this.vehicle.width * B.hitboxScale) / 2;
    const phh = (this.vehicle.length * B.hitboxScale) / 2;
    for (const c of this.coins) {
      if (!c.active) continue;
      if (c.fare === 2) continue;
      if (c.y < this.dist - 6) {
        c.active = false;
        continue;
      }
      // The magnet power-up reaches every lane for coins (not power-ups).
      const reach = (this.rules.magnet ?? 0) + (this.powerT.magnet > 0 && !c.power ? 4 : 0);
      if (boxesOverlap(px, this.dist, phw + 0.15 + reach, phh + reach * 0.5, c.x, c.y, COIN_R, COIN_R)) {
        c.active = false;
        if (c.fare === 1) {
          if (!this.fare) this.startFare();
          continue;
        }
        if (c.letter) {
          this.events.letter = c.letter;
          c.letter = undefined;
          continue;
        }
        if (c.power) {
          this.takePower(c.power);
          continue;
        }
        if (c.fuel) {
          this.fuel = Math.min(1, this.fuel + B.fuelCan / this.rules.tank);
          this.events.fuel = true;
          continue;
        }
        this.coinRaw += this.powerT.double > 0 ? 2 : 1;
        this.coinCount = Math.floor(this.coinRaw * this.vehicle.coinMul);
        this.events.coins++;
      }
    }
    if (this.rules.gun > 0) this.fireGun(dt, px);
    for (const o of this.obstacles) {
      if (!o.active) continue;
      // Kept until well behind the ride, so people knocked down or scattered stay in view while
      // they are on screen (portrait phones see the most road behind).
      if (o.y < this.dist - BEHIND_KEEP) {
        o.active = false;
        continue;
      }
      if (o.down > 0) continue;
      const ohw = obstacleHalfW(o.kind);
      const ohh = obstacleHalfH(o.kind);
      if (OBSTACLES[o.kind].effect === 'slow') {
        // Speed breaker: a jolt and a slowdown, never a dent. A wheelie hops it cleanly.
        if (!o.hit && Math.abs(o.y - this.dist) < ohh + phh * 0.3 && this.activeAbility === 'wheelie') {
          o.hit = true;
          o.passed = true;
          continue;
        }
        if (!o.hit && Math.abs(o.y - this.dist) < ohh + phh * 0.3) {
          o.hit = true;
          o.passed = true;
          // Braking for it means a gentle roll over; hitting it fast costs speed.
          if (this.throttleMul > 0.8) this.speedMul = Math.min(this.speedMul, 0.72);
          this.events.bump = true;
        }
        continue;
      }
      if (!o.passed && !o.hit && o.y + ohh < this.dist - phh) {
        o.passed = true;
        const gap = Math.abs(o.x - px) - (ohw + phw);
        if (gap >= 0 && gap < B.nearMissGap) {
          this.nearMiss(o.x, o.y);
          // Brushing past a wreck scrapes off a zombie hanging on that side.
          if (this.clingers > 0 && SCRAPE_KINDS.has(o.kind)) this.unclingOne();
        }
      }
      if (o.hit || o.passed) continue;
      if (OBSTACLES[o.kind].effect === 'ram') {
        // Zombies get knocked down even while the vehicle is flashing after a hit.
        if (boxesOverlap(px, this.dist, phw, phh, o.x, o.y, ohw, ohh)) this.ram(o, px);
        continue;
      }
      if (this.invuln > 0 && this.powerT.nitro <= 0) continue;
      if (boxesOverlap(px, this.dist, phw, phh, o.x, o.y, ohw, ohh)) {
        if (this.powerT.nitro > 0) {
          // Nitro: straight through, knocking it aside.
          o.hit = true;
          this.events.bump = true;
          continue;
        }
        const act = this.activeAbility;
        if (act === 'wheelie' && WHEELIE_KINDS.has(o.kind)) {
          // Front wheel up: it passes underneath.
          o.hit = true;
          o.passed = true;
          continue;
        }
        if (act === 'shove' && SHOVE_KINDS.has(o.kind)) {
          this.clear(o, 1);
          this.speedMul = Math.min(this.speedMul, 0.85);
          this.events.shoved++;
          this.events.bump = true;
          continue;
        }
        if (this.vehicle.plough && PLOUGH_KINDS.has(o.kind)) {
          // Heavy rides plough light clutter aside: a jolt and some speed, no dent.
          this.clear(o, 1);
          this.speedMul = Math.min(this.speedMul, 0.8);
          this.events.ploughed++;
          this.events.bump = true;
          continue;
        }
        // Tough vehicles roll through potholes with just a jolt.
        const shrug =
          POTHOLE_KINDS.has(o.kind) && (this.vehicle.shrugAll || (this.vehicle.shrugSmall && o.kind !== ObstacleKind.LargePothole));
        if (shrug) {
          o.hit = true;
          this.events.bump = true;
          continue;
        }
        o.hit = true;
        // Mostly-ahead hits count as head-on; a clip from the side shoves the body away.
        const side = o.x - px;
        if (act === 'jugaad') {
          // Squeezed through: a scrape and lost speed, no dent.
          this.speedMul = Math.min(this.speedMul, 0.7);
          this.events.scrape = true;
          this.events.hitX = px;
          this.events.hitY = this.dist;
          this.events.hitFrom = Math.abs(side) > 0.35 ? Math.sign(side) : 0;
          continue;
        }
        this.dent(px, Math.abs(side) > 0.35 ? Math.sign(side) : 0);
      }
    }
  }

  private dent(px: number, from = 0): void {
    if (this.shield) {
      this.shield = false;
      this.invuln = B.invulnTime;
      this.events.shieldPop = true;
      this.events.bump = true;
      return;
    }
    if (this.firstDentAt < 0) this.firstDentAt = this.dist;
    if (!(this.rules.assist && this.dents <= 1)) this.dents--;
    if (this.rules.road) {
      this.noise = addNoise(this.noise, NOISE.dent);
      this.lastDentAt = this.dist;
      const p = breakPart(this.parts, this.roadRng.next(), this.roadRng.next());
      if (p) {
        this.parts.push(p);
        this.events.partBroken = p;
      }
    }
    this.invuln = B.invulnTime;
    this.speedMul = B.hitSlowdown;
    this.combo = 0;
    this.events.hit = true;
    this.events.hitX = px;
    this.events.hitFrom = from;
    this.events.hitY = this.dist;
    if (this.dents <= 0) {
      this.dents = 0;
      this.alive = false;
      this.endReason = 'wreck';
      this.events.crash = true;
    }
  }

  private knockDown(o: Obstacle, side: number, push = side * 0.5, force = 1): void {
    o.hit = true;
    o.passed = true;
    o.down = 0.0001;
    o.fall = side;
    o.push = Math.max(-1, Math.min(1, push));
    o.force = force;
    const n = o.kind === ObstacleKind.Horde ? 3 : 1;
    this.kills += n;
    this.bonus += B.zombiePoints * n;
  }

  /** Ramming zombies knocks them aside; the bumper wears and every so often that costs a dent. */
  private ram(o: Obstacle, px: number): void {
    const n = o.kind === ObstacleKind.Horde ? 3 : 1;
    if (this.rules.road) this.noise = addNoise(this.noise, NOISE.ram * n);
    if (this.rules.road && n === 1 && this.clingers < CLING.max && this.activeAbility !== 'shove' && this.roadRng.chance(CLING.chance)) {
      // It grabs a door handle instead of going under.
      o.hit = true;
      o.passed = true;
      o.active = false;
      this.clingers++;
      this.clawT = CLING.clawEvery;
      this.events.clung = true;
      this.speedMul = Math.min(this.speedMul, 0.9);
      return;
    }
    // Struck off-centre, it is thrown out to that side and spun; head-on, it goes straight ahead.
    // Faster rams throw it further.
    const off = (o.x - px) / 1.1;
    this.knockDown(o, o.x < px ? -1 : 1, off, Math.max(0.6, Math.min(1.8, (this.speed * this.speedMul) / B.startSpeed)));
    this.speedMul = Math.min(this.speedMul, n > 1 ? 0.7 : 0.86);
    this.events.rams += n;
    this.events.ramX = o.x;
    this.events.ramOff = Math.max(-1, Math.min(1, off));
    this.events.ramY = o.y;
    this.ramWear += n / (B.ramHits[Math.min(4, this.rules.ram)] ?? 3);
    if (this.ramWear >= 1 && this.invuln <= 0) {
      this.ramWear -= 1;
      this.dent(px);
    }
    this.ramWear = Math.min(this.ramWear, 0.99);
  }

  /** The roof gun picks off the nearest standing zombie ahead, near the player's lane. */
  private fireGun(dt: number, px: number): void {
    this.gunT -= dt;
    if (this.gunT > 0) return;
    let best: Obstacle | null = null;
    for (const o of this.obstacles) {
      if (!o.active || o.down > 0 || !ZOMBIE_KINDS.has(o.kind)) continue;
      const ahead = o.y - this.dist;
      if (ahead < 6 || ahead > B.gunRange || Math.abs(o.x - px) > B.laneWidth * 1.2) continue;
      if (!best || o.y < best.y) best = o;
    }
    if (!best) return;
    this.gunT = B.gunCooldown[Math.min(3, this.rules.gun)] ?? 2;
    if (this.rules.road) this.noise = addNoise(this.noise, NOISE.shot);
    // A shot drops it where it stands: little throw, falls away from the gun.
    this.knockDown(best, best.variant & 1 ? -1 : 1, (best.variant & 1 ? -1 : 1) * 0.2, 0.25);
    this.events.shot = true;
    this.events.shotX = best.x;
    this.events.shotY = best.y;
  }

  /** Moving traffic drives at a fraction of the player's speed, so where it meets the player is fixed. */
  private moveTraffic(dt: number): void {
    for (const o of this.obstacles) {
      if (!o.active) continue;
      if (o.motion !== 0) o.y += o.motion * this.speed * dt;
      if (o.down > 0) o.down += dt;
    }
  }

  /** Lays a short coin trail between two rows, in a lane that is safe at both ends. */
  private layCoins(fromY: number, toY: number, lanes: number): void {
    if (lanes !== 0 && fromY >= this.letterAt && this.rules.letter) {
      // The word hunt letter floats in a safe lane, once per run.
      const c = this.coins.find((k) => !k.active);
      if (c) {
        const lane = Math.log2(lanes & -lanes);
        Object.assign(c, { active: true, x: laneCenter(lane), y: (fromY + toY) / 2, fuel: false, power: null, fare: 0, letter: this.rules.letter });
        this.letterAt = Infinity;
        return;
      }
    }
    if (lanes !== 0 && !this.fare && fromY >= this.nextFareAt) {
      // A fare waves from the kerb: the outermost safe lane.
      const c = this.coins.find((k) => !k.active);
      if (c) {
        const lane = lanes & (1 << (this.laneCount - 1)) ? this.laneCount - 1 : lanes & 1 ? 0 : Math.log2(lanes & -lanes);
        Object.assign(c, { active: true, x: laneCenter(lane), y: (fromY + toY) / 2, fuel: false, power: null, fare: 1, letter: undefined });
        this.nextFareAt = fromY + this.coinRng.range(FARE.gap[0], FARE.gap[1]);
        return;
      }
    }
    if (lanes === 0 || (this.rushT <= 0 && !this.coinRng.chance(Math.min(0.95, this.coinRate * this.runCoinMul)))) return;
    const picks: number[] = [];
    for (let l = 0; l < this.laneCount; l++) if (lanes & (1 << l)) picks.push(l);
    const lane = picks[this.coinRng.int(0, picks.length)]!;
    if (this.rules.powerups && this.rushT <= 0 && fromY >= this.nextPowerAt) {
      // About one power-up every 250 to 400 m; one in eight is a chest.
      const c = this.coins.find((k) => !k.active);
      if (!c) return;
      this.nextPowerAt = fromY + this.coinRng.range(250, 400);
      const kinds: PowerKind[] = ['magnet', 'shield', 'double', 'nitro', 'magnet', 'double', 'shield'];
      c.active = true;
      c.fuel = false;
      c.fare = 0;
      c.letter = undefined;
      c.power = this.coinRng.chance(0.125) ? 'chest' : kinds[this.coinRng.int(0, kinds.length)]!;
      c.x = laneCenter(lane);
      c.y = (fromY + toY) / 2;
      return;
    }
    if (this.rules.fuel && this.rushT <= 0 && this.coinRng.chance(B.fuelCanRate / this.coinRate)) {
      // A lone fuel can in the middle of the safe gap.
      const c = this.coins.find((k) => !k.active);
      if (!c) return;
      c.active = true;
      c.fuel = true;
      c.fare = 0;
      c.letter = undefined;
      c.power = null;
      c.x = laneCenter(lane);
      c.y = (fromY + toY) / 2;
      return;
    }
    const y0 = fromY + 2.6;
    const y1 = toY - 2.6;
    const n = Math.min(6, Math.floor((y1 - y0) / COIN_GAP) + 1);
    if (n < 2) return;
    const x = laneCenter(lane);
    for (let i = 0; i < n; i++) {
      const c = this.coins.find((k) => !k.active);
      if (!c) return;
      c.active = true;
      c.fuel = false;
      c.fare = 0;
      c.letter = undefined;
      c.power = null;
      c.x = x;
      c.y = y0 + i * COIN_GAP;
    }
  }

  private takePower(k: PowerKind): void {
    this.powersTaken++;
    this.events.power = k;
    if (k === 'chest') {
      this.coinRaw += CHEST_COINS * (this.powerT.double > 0 ? 2 : 1);
      this.coinCount = Math.floor(this.coinRaw * this.vehicle.coinMul);
      this.events.coins += CHEST_COINS;
    } else if (k === 'shield') this.shield = true;
    else this.powerT[k] = POWER_TIME[k] * this.vehicle.powerMul;
  }

  /** Noise, the pacing director and the zombies hanging on, once a step on a Story drive. */
  private roadTrip(dt: number): void {
    this.noise = fadeNoise(this.noise, dt);
    const dir = directorMul({ dents: this.dents, maxDents: this.vehicle.dents, fuel: this.fuel, clean: this.dist - this.lastDentAt });
    this.spawner.specialMul = zombieMul(dir, this.noise);
    if (this.clingers <= 0) {
      this.edgeT = 0;
      return;
    }
    // Each one claws at the bodywork: bumper wear, and in time a dent.
    this.clawT -= dt;
    if (this.clawT <= 0) {
      this.clawT = CLING.clawEvery / this.clingers;
      this.ramWear += CLING.claw;
      if (this.ramWear >= 1 && this.invuln <= 0) {
        this.ramWear -= 1;
        this.dent(laneCenter(this.lanePos));
      }
      this.ramWear = Math.min(this.ramWear, 0.99);
    }
    // Hugging the kerb in the outside lane scrapes one off against the rail.
    const edge = this.lanePos === this.targetLane && (this.targetLane === 0 || this.targetLane === this.laneCount - 1);
    this.edgeT = edge ? this.edgeT + dt : 0;
    if (this.edgeT >= CLING.scrapeTime) {
      this.edgeT = 0;
      this.unclingOne();
    }
  }

  private unclingOne(): void {
    if (this.clingers <= 0) return;
    this.clingers--;
    this.kills++;
    this.bonus += B.zombiePoints;
    this.events.unclung++;
    this.events.scrape = true;
    this.events.hitX = laneCenter(this.lanePos);
    this.events.hitY = this.dist;
    this.events.hitFrom = this.lanePos < this.laneCount / 2 ? -1 : 1;
  }

  private unclingAll(): void {
    while (this.clingers > 0) this.unclingOne();
  }

  private nearMiss(x: number, y: number): void {
    this.combo++;
    this.comboTimer = B.comboWindow;
    this.nearMisses++;
    if (this.abilityT <= 0 && this.charge < 1) {
      this.charge = Math.min(1, this.charge + ABILITY.nearMiss * this.vehicle.chargeMul);
      if (this.charge >= 1) this.events.abilityReady = true;
    }
    if (this.combo > this.bestCombo) this.bestCombo = this.combo;
    const pts = B.nearMissPoints * this.combo * this.vehicle.nearMissMul;
    this.bonus += pts;
    const e = this.events;
    e.nearMiss = this.combo;
    e.nearMissPoints = pts;
    e.nearMissX = x;
    e.nearMissY = y;
  }

  private take(): Obstacle | undefined {
    for (const o of this.obstacles) {
      if (!o.active) {
        o.active = true;
        return o;
      }
    }
    return undefined;
  }
}
